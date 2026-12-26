-- ---------------------------------------------------------------------------
-- Viz Pick Web: the database and the rules.
--
-- Everything lives in the schema "game", which the web API does not show. A phone can only call
-- the functions in "public" at the end of this file. They roll the labels, move them between
-- books and check every step, so nobody can edit their own book.
--
-- Each of those functions locks the player's row first (game.enter), so two taps, or two phones
-- on one account, take turns. A swap locks both players, always in the same order, and then the swap.
-- ---------------------------------------------------------------------------
create schema game;
revoke all on schema game from public;

-- the numbers to tune. src/config/data.ts has the same ones for the texts; tests/db.test.ts compares them
create table game.rules (
  one boolean primary key default true check (one),
  batch_size int not null,
  odds numeric[] not null,             -- out of 100, commons first
  legendary_after int not null,
  max_waiting int not null,
  misprints int not null,              -- how many kinds, without the clean print
  misprint_odds numeric not null,
  reprint_cost int not null,
  reprint_choose_max int not null
);

create table game.labels (
  id smallint primary key,
  set_no smallint not null,            -- place in SETS
  rarity smallint not null check (rarity between 0 and 4)
);

create table game.players (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 14),
  -- a player's day starts at their own midnight. last_day only ever moves forward
  tz text not null default 'UTC',
  start_day date not null,
  last_day date not null,
  waiting int not null default 1 check (waiting >= 0),
  dry int not null default 0,          -- batches in a row without a legendary
  batch bigint,                        -- the one on the printer, or the last one
  swaps int not null default 0,
  done jsonb not null default '{}',    -- set -> how many labels it had when it was celebrated
  dev boolean not null default false,
  dev_tries int not null default 0,
  -- the last thing this player did, so a repeat after a lost answer gives the same answer
  last_req uuid,
  last_got jsonb,
  created_at timestamptz not null default now()
);
create unique index players_name on game.players (lower(name));

create table game.copies (
  player uuid not null references game.players (id) on delete cascade,
  label smallint not null references game.labels (id),
  misprint smallint not null check (misprint >= 0),
  n int not null check (n >= 0),
  primary key (player, label, misprint)
);

create table game.batches (
  id bigint generated always as identity primary key,
  player uuid not null references game.players (id) on delete cascade,
  kind text not null check (kind in ('daily', 'extra', 'show')),
  labels smallint[] not null,
  misprints smallint[] not null,
  fresh boolean[] not null default '{}',
  printed int not null default 0,
  created_at timestamptz not null default now()
);
create index batches_player on game.batches (player);
alter table game.players add foreign key (batch) references game.batches (id) on delete set null;
create index players_batch on game.players (batch);

create table game.reprints (
  id bigint generated always as identity primary key,
  player uuid not null references game.players (id) on delete cascade,
  used jsonb not null,
  label smallint not null references game.labels (id),
  misprint smallint not null,
  created_at timestamptz not null default now()
);
create index reprints_player on game.reprints (player);

-- a = who offers, b = who scans the code and says yes. nothing moves until a confirms
create table game.swaps (
  id bigint generated always as identity primary key,
  code text not null,
  a uuid not null references game.players (id) on delete cascade,
  a_label smallint not null references game.labels (id),
  a_misprint smallint not null,
  b uuid references game.players (id) on delete cascade,
  b_label smallint references game.labels (id),
  b_misprint smallint,
  status text not null default 'open' check (status in ('open', 'agreed', 'done', 'cancelled')),
  b_new boolean,
  b_seen boolean not null default false,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  check (a <> b),
  check (status not in ('agreed', 'done') or (b is not null and b_label is not null and b_misprint is not null))
);
create unique index swaps_code on game.swaps (code) where status in ('open', 'agreed');
create unique index swaps_a on game.swaps (a) where status in ('open', 'agreed');
create unique index swaps_b on game.swaps (b) where status = 'agreed';
create index swaps_b_all on game.swaps (b);
create index swaps_a_all on game.swaps (a);

-- things only the owner sets, by hand: dev_code = the SHA-256 of the dev options code
create table game.secrets (key text primary key, value text not null);

-- no table can be reached from the web API: the schema is closed, and so is every table in it
alter table game.rules enable row level security;
alter table game.labels enable row level security;
alter table game.players enable row level security;
alter table game.copies enable row level security;
alter table game.batches enable row level security;
alter table game.reprints enable row level security;
alter table game.swaps enable row level security;
alter table game.secrets enable row level security;

-- ---- helpers ----

create function game.fail(msg text) returns void language plpgsql set search_path = '' as $$
begin raise exception using errcode = 'P0001', message = msg; end $$;

-- the player who is calling, locked, with the batches of the days since the last visit
create function game.enter() returns game.players language plpgsql set search_path = '' as $$
declare me game.players; today date;
begin
  select * into me from game.players where id = auth.uid() for update;
  if not found then raise exception using errcode = 'PT401', message = 'Please sign in again.'; end if;
  today := (now() at time zone me.tz)::date;
  if today > me.last_day then
    update game.players p set last_day = today,
      waiting = least((select max_waiting from game.rules), p.waiting + (today - p.last_day))
      where p.id = me.id returning * into me;
  end if;
  return me;
end $$;

create function game.total(p uuid, l smallint) returns int language sql stable set search_path = '' as
$$ select coalesce(sum(n), 0)::int from game.copies where player = p and label = l $$;

-- how many of this exact copy can leave the book: one of the label always stays, and one that is
-- promised in an agreed swap is not free
create function game.free(p uuid, l smallint, v smallint) returns int language sql stable set search_path = '' as $$
  with promised as (
    select case when a = p then a_label else b_label end as label, case when a = p then a_misprint else b_misprint end as misprint
    from game.swaps where status = 'agreed' and p in (a, b))
  select greatest(0, least(
    coalesce((select n from game.copies where player = p and label = l and misprint = v), 0)
      - (select count(*) from promised where label = l and misprint = v),
    game.total(p, l) - 1 - (select count(*) from promised where label = l)))::int
$$;

-- true = new for the book
create function game.add_copy(p uuid, l smallint, v smallint) returns boolean language plpgsql set search_path = '' as $$
declare is_new boolean := game.total(p, l) = 0;
begin
  insert into game.copies (player, label, misprint, n) values (p, l, v, 1)
    on conflict (player, label, misprint) do update set n = game.copies.n + 1;
  return is_new;
end $$;

-- an open offer for something that is no longer a spare goes away
create function game.tidy_offer(p uuid) returns void language sql set search_path = '' as $$
  update game.swaps set status = 'cancelled' where a = p and status = 'open' and game.free(p, a_label, a_misprint) < 1
$$;

create function game.roll_misprint() returns smallint language sql volatile set search_path = '' as $$
  select (case when random() < misprint_odds then 1 + floor(random() * misprints) else 0 end)::smallint from game.rules
$$;
create function game.roll_label(r int) returns smallint language sql volatile set search_path = '' as $$
  select id from game.labels where rarity = r order by random() limit 1
$$;

-- puts a new batch on the printer. every label rolls on its own, all commons is rolled again, and
-- too many batches without a legendary turn one label into one. a show pack has one legendary,
-- always last and clean, and leaves the bad luck count alone
create function game.new_batch(p uuid, p_kind text) returns void language plpgsql set search_path = '' as $$
declare
  ru game.rules; rs int[]; x numeric; r int; top int; bad int; new_id bigint;
begin
  select * into ru from game.rules;
  top := array_length(ru.odds, 1) - 1;
  loop
    rs := '{}';
    for k in 1..ru.batch_size loop
      x := random() * 100; r := 0;
      while r < top and x >= ru.odds[r + 1] loop x := x - ru.odds[r + 1]; r := r + 1; end loop;
      rs := rs || r;
    end loop;
    exit when exists (select 1 from unnest(rs) q where q > 0);
  end loop;
  if p_kind = 'show' then
    rs := array(select least(q, top - 1) from unnest(rs) with ordinality t (q, o) order by o);
    rs[ru.batch_size] := top;
  else
    select dry into bad from game.players where id = p;
    if not top = any (rs) and bad >= ru.legendary_after then rs[1 + floor(random() * ru.batch_size)::int] := top; end if;
    update game.players set dry = case when top = any (rs) then 0 else dry + 1 end where id = p;
  end if;
  insert into game.batches (player, kind, labels, misprints)
    select p, p_kind, array_agg(game.roll_label(q) order by o),
      array_agg(case when p_kind = 'show' and o = ru.batch_size then 0::smallint else game.roll_misprint() end order by o)
    from unnest(rs) with ordinality t (q, o)
    returning id into new_id;
  update game.players set batch = new_id where id = p;
end $$;

create function game.printing(p uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from game.players me join game.batches b on b.id = me.batch where me.id = p and b.printed < array_length(b.labels, 1))
$$;

-- one side of a swap, as player p sees it
create function game.deal(s game.swaps, p uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('swap', s.id,
    'name', (select name from game.players where id = case when s.a = p then s.b else s.a end),
    'give', case when s.a = p then jsonb_build_object('id', s.a_label, 'v', s.a_misprint) else jsonb_build_object('id', s.b_label, 'v', s.b_misprint) end,
    'get', case when s.a = p then jsonb_build_object('id', s.b_label, 'v', s.b_misprint) else jsonb_build_object('id', s.a_label, 'v', s.a_misprint) end)
$$;

-- everything the phone draws. labels of a batch that are not printed yet are null: no peeking
create function game.state(p uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'name', me.name, 'start', me.start_day - date '1970-01-01', 'lastDay', me.last_day - date '1970-01-01',
    'waiting', me.waiting, 'dry', me.dry, 'swaps', me.swaps, 'done', me.done, 'dev', me.dev,
    'batch', (select jsonb_build_object('no', b.id, 'out', b.printed, 'isNew', to_jsonb(b.fresh),
        'labels', (select jsonb_agg(case when o <= b.printed then jsonb_build_object('id', b.labels[o], 'v', b.misprints[o]) end order by o)
                   from generate_series(1, array_length(b.labels, 1)) o))
      from game.batches b where b.id = me.batch),
    'have', coalesce((select jsonb_object_agg(label, ns) from (
        select c.label, (select jsonb_agg(coalesce(x.n, 0) order by v) from generate_series(0, (select misprints from game.rules)) v
          left join game.copies x on x.player = p and x.label = c.label and x.misprint = v) as ns
        from (select distinct label from game.copies where player = p and n > 0) c) t), '{}'),
    'offer', (select jsonb_build_object('id', a_label, 'v', a_misprint, 'code', code) from game.swaps where a = p and status = 'open'),
    'asked', (select game.deal(s, p) from game.swaps s where s.a = p and s.status = 'agreed'),
    'pending', (select game.deal(s, p) from game.swaps s where s.b = p and s.status = 'agreed'),
    'news', (select game.deal(s, p) || jsonb_build_object('isNew', s.b_new) from game.swaps s
      where s.b = p and s.status = 'done' and not s.b_seen order by s.done_at, s.id limit 1))
  from game.players me where me.id = p
$$;

-- the answer of a function that hands out a label, kept so a repeat gives the same one
create function game.keep(p uuid, req uuid, got jsonb) returns jsonb language plpgsql set search_path = '' as $$
begin
  update game.players set last_req = req, last_got = got where id = p;
  return jsonb_build_object('state', game.state(p), 'got', got);
end $$;

-- ---- what the web API can call ----

-- sign-in is by name, but the sign-in service wants an email. each account has a made-up one that
-- never changes, so a player can change their name
create function public.sign_in_id(p_name text) returns uuid language sql stable security definer set search_path = '' as
$$ select id from game.players where lower(name) = lower(btrim(p_name)) $$;

-- called only by the "join" function, right after it made the account
create function public.create_player(p_id uuid, p_name text, p_tz text) returns void language plpgsql security definer set search_path = '' as $$
declare zone text := coalesce((select name from pg_catalog.pg_timezone_names where name = p_tz), 'UTC');
begin
  -- someone making accounts by the hundred is not a coworker
  if (select count(*) from game.players where created_at > now() - interval '1 hour') >= 60 then
    perform game.fail('Too many new players right now. Try again in an hour.');
  end if;
  insert into game.players (id, name, tz, start_day, last_day)
    values (p_id, btrim(p_name), zone, (now() at time zone zone)::date, (now() at time zone zone)::date);
exception
  when unique_violation then perform game.fail('That name is taken. Try another one.');
  when check_violation then perform game.fail('A name is 1 to 14 letters.');
end $$;

create function public.my_game(p_tz text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players;
begin
  if p_tz is not null and exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then
    update game.players set tz = p_tz where id = auth.uid() and tz <> p_tz;
  end if;
  me := game.enter();
  return jsonb_build_object('state', game.state(me.id));
end $$;

create function public.rename_me(p_name text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players := game.enter();
begin
  update game.players set name = btrim(p_name) where id = me.id;
  return jsonb_build_object('state', game.state(me.id));
exception
  when unique_violation then perform game.fail('That name is taken. Try another one.');
  when check_violation then perform game.fail('A name is 1 to 14 letters.');
end $$;

-- the next label: starts a waiting batch if none is running
create function public.print_label(p_req uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players := game.enter(); b game.batches; k int; is_new boolean;
begin
  if me.last_req = p_req then return jsonb_build_object('state', game.state(me.id), 'got', me.last_got); end if;
  if not game.printing(me.id) then
    if me.waiting < 1 then perform game.fail('No batch is waiting. The next one comes at midnight.'); end if;
    update game.players set waiting = waiting - 1 where id = me.id;
    perform game.new_batch(me.id, 'daily');
  end if;
  select x.* into b from game.batches x join game.players q on q.batch = x.id where q.id = me.id;
  k := b.printed + 1;
  is_new := game.add_copy(me.id, b.labels[k], b.misprints[k]);
  update game.batches set printed = k, fresh = fresh || is_new where id = b.id;
  return game.keep(me.id, p_req, jsonb_build_object('id', b.labels[k], 'v', b.misprints[k], 'isNew', is_new));
end $$;

-- p_tray = [{"id":1,"v":0}, ...], all spares of one colour. p_pick = the label chosen, when there is a choice
create function public.reprint(p_req uuid, p_tray jsonb, p_pick int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me game.players := game.enter(); ru game.rules; r int; kinds int; first smallint; l smallint; v smallint; is_new boolean; c record;
begin
  if me.last_req = p_req then return jsonb_build_object('state', game.state(me.id), 'got', me.last_got); end if;
  select * into ru from game.rules;
  if jsonb_typeof(p_tray) is distinct from 'array' or jsonb_array_length(p_tray) <> ru.reprint_cost then
    perform game.fail('A reprint takes ' || ru.reprint_cost || ' spares.');
  end if;
  select min(x.rarity), count(distinct x.id), min(x.id) into r, kinds, first
    from jsonb_to_recordset(p_tray) t (id smallint, v smallint) join game.labels x on x.id = t.id
    having count(*) = ru.reprint_cost and min(x.rarity) = max(x.rarity);
  if r is null or r >= array_length(ru.odds, 1) - 1 then perform game.fail('Those labels can''t be reprinted together.'); end if;
  -- one at a time: every copy has to be a spare after the ones before it are gone
  for c in select t.id, t.v from jsonb_to_recordset(p_tray) t (id smallint, v smallint) loop
    if game.free(me.id, c.id, c.v) < 1 then perform game.fail('One of those labels isn''t a spare any more.'); end if;
    update game.copies set n = n - 1 where player = me.id and label = c.id and misprint = c.v;
  end loop;
  if kinds = 1 and r + 1 <= ru.reprint_choose_max then
    select n.id into l from game.labels n where n.id = p_pick and n.rarity = r + 1
      and n.set_no = (select set_no from game.labels where id = first);
    if l is null then perform game.fail('Pick a label from the same collection.'); end if;
  else
    l := game.roll_label(r + 1);
  end if;
  v := game.roll_misprint();
  is_new := game.add_copy(me.id, l, v);
  insert into game.reprints (player, used, label, misprint) values (me.id, p_tray, l, v);
  perform game.tidy_offer(me.id);
  return game.keep(me.id, p_req, jsonb_build_object('id', l, 'v', v, 'isNew', is_new));
end $$;

-- step 1: a offers a spare. the code is what the other phone scans or types
create function public.offer_label(p_label int, p_misprint int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players := game.enter(); abc text := '23456789ABCDEFGHJKMNPQRSTVWXYZ'; c text;
begin
  if exists (select 1 from game.swaps where status = 'agreed' and me.id in (a, b)) then perform game.fail('Finish your open swap first.'); end if;
  if game.free(me.id, p_label::smallint, p_misprint::smallint) < 1 then perform game.fail('That label isn''t a spare any more.'); end if;
  update game.swaps set status = 'cancelled' where a = me.id and status = 'open';
  loop
    c := (select string_agg(substr(abc, 1 + floor(random() * length(abc))::int, 1), '') from generate_series(1, 6));
    begin
      insert into game.swaps (code, a, a_label, a_misprint) values (c, me.id, p_label, p_misprint);
      exit;
    exception when unique_violation then null;   -- the code is in use: roll another
    end;
  end loop;
  return jsonb_build_object('state', game.state(me.id));
end $$;

create function public.take_offer_back() returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players := game.enter();
begin
  update game.swaps set status = 'cancelled' where a = me.id and status = 'open';
  return jsonb_build_object('state', game.state(me.id));
end $$;

-- step 2: b reads the code and sees what a offers
create function public.read_offer(p_code text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players := game.enter(); s game.swaps;
begin
  select * into s from game.swaps where code = upper(p_code) and status in ('open', 'agreed');
  if not found then perform game.fail('That code isn''t open any more. Ask them for a new one.'); end if;
  if s.a = me.id then perform game.fail('That''s your own code. Scan the one on their phone.'); end if;
  if s.status = 'agreed' then perform game.fail('Someone already said yes to this one.'); end if;
  if exists (select 1 from game.swaps where status = 'agreed' and me.id in (a, b)) then perform game.fail('Finish or cancel your open swap first.'); end if;
  return jsonb_build_object('state', game.state(me.id), 'offer', jsonb_build_object('swap', s.id,
    'name', (select name from game.players where id = s.a), 'get', jsonb_build_object('id', s.a_label, 'v', s.a_misprint)));
end $$;

-- locks both players of a swap in one fixed order, then the swap
create function game.lock_swap(p_swap bigint, me uuid) returns game.swaps language plpgsql set search_path = '' as $$
declare s game.swaps;
begin
  select * into s from game.swaps where id = p_swap;
  perform 1 from game.players where id in (s.a, s.b, me) order by id for update;
  select * into s from game.swaps where id = p_swap for update;
  return s;
end $$;

-- step 3: b says yes and what they give. nothing moves yet
create function public.say_yes(p_swap bigint, p_label int, p_misprint int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s game.swaps := game.lock_swap(p_swap, auth.uid()); me game.players := game.enter();
begin
  if s.b = me.id and s.status = 'agreed' and s.b_label = p_label and s.b_misprint = p_misprint then
    return jsonb_build_object('state', game.state(me.id));    -- a repeat after a lost answer
  end if;
  if s.id is null or s.status <> 'open' or s.a = me.id then perform game.fail('That offer isn''t open any more.'); end if;
  if exists (select 1 from game.swaps where status = 'agreed' and me.id in (a, b)) then perform game.fail('Finish or cancel your open swap first.'); end if;
  if game.free(me.id, p_label::smallint, p_misprint::smallint) < 1 then perform game.fail('That label isn''t a spare any more.'); end if;
  update game.swaps set status = 'cancelled' where a = me.id and status = 'open';
  update game.swaps set status = 'agreed', b = me.id, b_label = p_label, b_misprint = p_misprint where id = s.id;
  return jsonb_build_object('state', game.state(me.id));
end $$;

-- step 4: a confirms, and both books change together. p_label and p_misprint are what a saw on
-- the screen, so b can't change it at the last moment
create function public.confirm_swap(p_swap bigint, p_label int, p_misprint int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s game.swaps := game.lock_swap(p_swap, auth.uid()); me game.players := game.enter(); a_new boolean; got jsonb;
begin
  got := jsonb_build_object('id', p_label, 'v', p_misprint);
  if s.a = me.id and s.status = 'done' then return jsonb_build_object('state', game.state(me.id), 'got', got || '{"again":true}'); end if;
  if s.id is null or s.a <> me.id or s.status <> 'agreed' or s.b_label <> p_label or s.b_misprint <> p_misprint then
    perform game.fail('This deal has changed. Nothing was swapped.');
  end if;
  update game.copies set n = n - 1 where (player, label, misprint) in ((s.a, s.a_label, s.a_misprint), (s.b, s.b_label, s.b_misprint));
  a_new := game.add_copy(s.a, s.b_label, s.b_misprint);
  update game.swaps set status = 'done', done_at = now(), b_new = game.add_copy(s.b, s.a_label, s.a_misprint) where id = s.id;
  update game.players set swaps = swaps + 1 where id in (s.a, s.b);
  return jsonb_build_object('state', game.state(me.id), 'got', got || jsonb_build_object('isNew', a_new));
end $$;

-- either one walks away. if a says no, the offer is over too, and both keep their label
create function public.cancel_swap(p_swap bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s game.swaps := game.lock_swap(p_swap, auth.uid()); me game.players := game.enter();
begin
  if s.status = 'agreed' and s.b = me.id then
    update game.swaps set status = 'open', b = null, b_label = null, b_misprint = null where id = s.id;
  elsif s.status = 'agreed' and s.a = me.id then
    update game.swaps set status = 'cancelled' where id = s.id;
  end if;
  return jsonb_build_object('state', game.state(me.id));
end $$;

-- b has seen the label they got
create function public.swap_seen(p_swap bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players := game.enter();
begin
  update game.swaps set b_seen = true where id = p_swap and b = me.id and status = 'done';
  return jsonb_build_object('state', game.state(me.id));
end $$;

-- a finished set was celebrated. once for each size it had
create function public.set_finished(p_set int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players := game.enter(); size int;
begin
  select count(*) into size from game.labels where set_no = p_set;
  if size > 0 and not exists (select 1 from game.labels l where l.set_no = p_set and game.total(me.id, l.id) = 0) then
    update game.players set done = done || jsonb_build_object(p_set::text, size) where id = me.id;
  end if;
  return jsonb_build_object('state', game.state(me.id));
end $$;

-- an empty book. it gives no new batch, or starting over would be a way to get free labels
create function public.start_over() returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players := game.enter();
begin
  if exists (select 1 from game.swaps where status = 'agreed' and me.id in (a, b)) then perform game.fail('Finish or cancel your open swap first.'); end if;
  update game.swaps set status = 'cancelled' where a = me.id and status = 'open';
  update game.swaps set b_seen = true where b = me.id and status = 'done';
  delete from game.copies where player = me.id;
  update game.players set start_day = last_day, batch = null, swaps = 0, done = '{}' where id = me.id;
  return jsonb_build_object('state', game.state(me.id));
end $$;

-- dev options: the code turns them on for this player. a few wrong tries and it stays shut
create function public.dev_on(p_code text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players := game.enter(); ok boolean;
begin
  if me.dev_tries >= 10 then perform game.fail('Too many wrong codes.'); end if;
  ok := coalesce(encode(sha256(convert_to(lower(btrim(p_code)), 'UTF8')), 'hex') = (select value from game.secrets where key = 'dev_code'), false);
  update game.players set dev = ok, dev_tries = case when ok then 0 else dev_tries + 1 end where id = me.id;
  return jsonb_build_object('state', game.state(me.id), 'ok', ok);
end $$;

create function public.dev_off() returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players := game.enter();
begin
  update game.players set dev = false where id = me.id;
  return jsonb_build_object('state', game.state(me.id));
end $$;

-- a pack on top of the daily ones
create function public.dev_pack(p_show boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players := game.enter();
begin
  if not me.dev then perform game.fail('The dev options are off.'); end if;
  if game.printing(me.id) then perform game.fail('Finish this batch first, then get another pack.'); end if;
  perform game.new_batch(me.id, case when p_show then 'show' else 'extra' end);
  return jsonb_build_object('state', game.state(me.id));
end $$;

-- ---- who can call what ----
revoke all on all functions in schema game from public;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.sign_in_id(text) to anon, authenticated;
grant execute on function public.create_player(uuid, text, text) to service_role;
grant execute on function
  public.my_game(text), public.rename_me(text), public.print_label(uuid), public.reprint(uuid, jsonb, int),
  public.offer_label(int, int), public.take_offer_back(), public.read_offer(text), public.say_yes(bigint, int, int),
  public.confirm_swap(bigint, int, int), public.cancel_swap(bigint), public.swap_seen(bigint), public.set_finished(int),
  public.start_over(), public.dev_on(text), public.dev_off(), public.dev_pack(boolean)
  to authenticated;
