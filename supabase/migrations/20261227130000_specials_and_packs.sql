-- run by hand in the SQL editor, so the server's migration list does not have it. a second run stops at
-- the check below and changes nothing: it is all or nothing
begin;
do $$ begin
  if to_regclass('game.finds') is not null then raise exception 'This was already done. Nothing was changed.'; end if;
end $$;

-- Today's rules of Viz Pick Dev for Viz Pick Web: a new book starts with 3 batches and up to 5 wait,
-- a reprint takes 5 spares, and special prints (PRINTS in src/config/data.ts) in place of misprints.

-- ---- the numbers ----
alter table game.rules add column start_batches int not null default 3;
-- special prints: the chance of each kind for one label, the first one is kind 1. misprints = how many kinds
alter table game.rules alter column misprint_odds type numeric[]
  using array[0, 0, 1 / 300.0, 1 / 300.0, 1 / 500.0, 1 / 500.0];
-- these kinds are only for labels with the two-block code: commons and uncommons
alter table game.rules add column misprint_code_only int[] not null default '{6}';
update game.rules set misprints = 6, max_waiting = 5, reprint_cost = 5;

-- ---- the Specials page ----
-- one row for each special copy: who has it, since when, and from whom if it was a swap. a swap moves
-- the row to the other player, and an emptied book takes its rows along
create table game.finds (
  id bigint generated always as identity primary key,
  player uuid not null,
  label smallint not null,
  misprint smallint not null check (misprint > 0),
  day date not null,
  from_name text,
  got_at timestamptz not null default clock_timestamp(),
  foreign key (player, label, misprint) references game.copies (player, label, misprint) on delete cascade
);
create index finds_copy on game.finds (player, label, misprint);
alter table game.finds enable row level security;
alter table game.players add column fresh_find boolean not null default false;   -- one came since Specials was open

-- the ones from before there was a list. every book is one day old, so the day is known
insert into game.finds (player, label, misprint, day)
  select c.player, c.label, c.misprint, p.start_day from game.copies c join game.players p on p.id = c.player, generate_series(1, c.n)
  where c.misprint > 0;
update game.players set fresh_find = true where id in (select player from game.finds);

-- a new special copy, after add_copy
create function game.add_find(p uuid, l smallint, v smallint) returns void language sql set search_path = '' as $$
  insert into game.finds (player, label, misprint, day) select p, l, v, last_day from game.players where id = p and v > 0;
  update game.players set fresh_find = true where id = p and v > 0;
$$;

-- ---- days ----
-- as before, but a book that has more than the limit keeps them
create or replace function game.enter() returns game.players language plpgsql set search_path = '' as $$
declare me game.players; today date;
begin
  select * into me from game.players where id = auth.uid() for update;
  if not found then raise exception using errcode = 'PT401', message = 'Please sign in again.'; end if;
  today := (now() at time zone me.tz)::date;
  if today > me.last_day then
    update game.players p set last_day = today,
      waiting = greatest(p.waiting, least((select max_waiting from game.rules), p.waiting + (today - p.last_day)))
      where p.id = me.id returning * into me;
  end if;
  return me;
end $$;

create or replace function public.create_player(p_id uuid, p_name text, p_tz text) returns void language plpgsql security definer set search_path = '' as $$
declare zone text := coalesce((select name from pg_catalog.pg_timezone_names where name = p_tz), 'UTC');
begin
  -- someone making accounts by the hundred is not a coworker
  if (select count(*) from game.players where created_at > now() - interval '1 hour') >= 60 then
    perform game.fail('Too many new players right now. Try again in an hour.');
  end if;
  insert into game.players (id, name, tz, start_day, last_day, waiting)
    values (p_id, btrim(p_name), zone, (now() at time zone zone)::date, (now() at time zone zone)::date, (select start_batches from game.rules));
exception
  when unique_violation then perform game.fail('That name is taken. Try another one.');
  when check_violation then perform game.fail('A name is 1 to 14 letters.');
end $$;

-- ---- printing ----
-- can a label of this rarity be this kind of special?
create function game.fits(r int, v int) returns boolean language sql stable set search_path = '' as $$
  select misprint_odds[v] > 0 and (r < 2 or not v = any (misprint_code_only)) from game.rules
$$;
-- pure luck: almost always 0, a clean print
create function game.roll_special(r int) returns smallint language plpgsql volatile set search_path = '' as $$
declare ru game.rules; x numeric := random();
begin
  select * into ru from game.rules;
  for v in 1..ru.misprints loop
    if game.fits(r, v) then
      if x < ru.misprint_odds[v] then return v; end if;
      x := x - ru.misprint_odds[v];
    end if;
  end loop;
  return 0;
end $$;

-- as before, with special prints. a special pack is a normal mix where one label is special, every kind
-- as likely as the others. like the show pack it leaves the bad luck count alone
create or replace function game.new_batch(p uuid, p_kind text) returns void language plpgsql set search_path = '' as $$
declare
  ru game.rules; rs int[]; vs smallint[]; x numeric; r int; k0 int; top int; bad int; new_id bigint;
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
  elsif p_kind <> 'special' then
    select dry into bad from game.players where id = p;
    if not top = any (rs) and bad >= ru.legendary_after then rs[1 + floor(random() * ru.batch_size)::int] := top; end if;
    update game.players set dry = case when top = any (rs) then 0 else dry + 1 end where id = p;
  end if;
  vs := array(select game.roll_special(q) from unnest(rs) with ordinality t (q, o) order by o);
  if p_kind = 'show' then vs[ru.batch_size] := 0; end if;
  if p_kind = 'special' then
    k0 := 1 + floor(random() * ru.batch_size)::int;
    vs[k0] := (select v from generate_series(1, ru.misprints) v where game.fits(rs[k0], v) order by random() limit 1);
  end if;
  insert into game.batches (player, kind, labels, misprints)
    select p, p_kind, array_agg(game.roll_label(q) order by o), vs from unnest(rs) with ordinality t (q, o)
    returning id into new_id;
  update game.players set batch = new_id where id = p;
end $$;

create or replace function public.print_label(p_req uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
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
  perform game.add_find(me.id, b.labels[k], b.misprints[k]);
  update game.batches set printed = k, fresh = fresh || is_new where id = b.id;
  return game.keep(me.id, p_req, jsonb_build_object('id', b.labels[k], 'v', b.misprints[k], 'isNew', is_new));
end $$;

-- as before, but a special label can't go in
create or replace function public.reprint(p_req uuid, p_tray jsonb, p_pick int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me game.players := game.enter(); ru game.rules; r int; kinds int; first smallint; l smallint; v smallint; is_new boolean; c record;
begin
  if me.last_req = p_req then return jsonb_build_object('state', game.state(me.id), 'got', me.last_got); end if;
  select * into ru from game.rules;
  if jsonb_typeof(p_tray) is distinct from 'array' or jsonb_array_length(p_tray) <> ru.reprint_cost then
    perform game.fail('A reprint takes ' || ru.reprint_cost || ' spares.');
  end if;
  select min(x.rarity), count(distinct x.id), min(x.id) into r, kinds, first
    from jsonb_to_recordset(p_tray) t (id smallint, v smallint) join game.labels x on x.id = t.id and t.v = 0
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
  v := game.roll_special(r + 1);
  is_new := game.add_copy(me.id, l, v);
  perform game.add_find(me.id, l, v);
  insert into game.reprints (player, used, label, misprint) values (me.id, p_tray, l, v);
  perform game.tidy_offer(me.id);
  return game.keep(me.id, p_req, jsonb_build_object('id', l, 'v', v, 'isNew', is_new));
end $$;

-- ---- swaps ----
create or replace function public.confirm_swap(p_swap bigint, p_label int, p_misprint int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s game.swaps := game.lock_swap(p_swap, auth.uid()); me game.players := game.enter(); a_new boolean; got jsonb; fa bigint; fb bigint;
begin
  got := jsonb_build_object('id', p_label, 'v', p_misprint);
  if s.a = me.id and s.status = 'done' then return jsonb_build_object('state', game.state(me.id), 'got', got || '{"again":true}'); end if;
  if s.id is null or s.a <> me.id or s.status <> 'agreed' or s.b_label <> p_label or s.b_misprint <> p_misprint then
    perform game.fail('This deal has changed. Nothing was swapped.');
  end if;
  update game.copies set n = n - 1 where (player, label, misprint) in ((s.a, s.a_label, s.a_misprint), (s.b, s.b_label, s.b_misprint));
  a_new := game.add_copy(s.a, s.b_label, s.b_misprint);
  update game.swaps set status = 'done', done_at = now(), b_new = game.add_copy(s.b, s.a_label, s.a_misprint) where id = s.id;
  -- special labels change pages too: the newest one of that kind. both are found before either moves
  select id into fa from game.finds where player = s.a and label = s.a_label and misprint = s.a_misprint order by got_at desc, id desc limit 1;
  select id into fb from game.finds where player = s.b and label = s.b_label and misprint = s.b_misprint order by got_at desc, id desc limit 1;
  update game.finds f set player = x.id, day = (now() at time zone x.tz)::date, got_at = clock_timestamp(), from_name = y.name
    from game.players x, game.players y
    where (f.id = fa and x.id = s.b and y.id = s.a) or (f.id = fb and x.id = s.a and y.id = s.b);
  update game.players set swaps = swaps + 1, fresh_find = fresh_find or case when id = s.a then fb else fa end is not null where id in (s.a, s.b);
  return jsonb_build_object('state', game.state(me.id), 'got', got || jsonb_build_object('isNew', a_new));
end $$;

-- ---- what the phone draws ----
create or replace function game.state(p uuid) returns jsonb language sql stable set search_path = '' as $$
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
    -- the special ones, the oldest first. from is only there after a swap
    'finds', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', f.label, 'v', f.misprint,
        'day', f.day - date '1970-01-01', 'from', f.from_name)) order by f.got_at, f.id) from game.finds f where f.player = p), '[]'),
    'freshFind', me.fresh_find and exists (select 1 from game.finds f where f.player = p),
    'offer', (select jsonb_build_object('id', a_label, 'v', a_misprint, 'code', code) from game.swaps where a = p and status = 'open'),
    'asked', (select game.deal(s, p) from game.swaps s where s.a = p and s.status = 'agreed'),
    'pending', (select game.deal(s, p) from game.swaps s where s.b = p and s.status = 'agreed'),
    'news', (select game.deal(s, p) || jsonb_build_object('isNew', s.b_new) from game.swaps s
      where s.b = p and s.status = 'done' and not s.b_seen order by s.done_at, s.id limit 1))
  from game.players me where me.id = p
$$;

-- Specials was opened: nothing in it is new any more
create function public.finds_seen() returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players := game.enter();
begin
  update game.players set fresh_find = false where id = me.id;
  return jsonb_build_object('state', game.state(me.id));
end $$;

-- ---- dev options ----
alter table game.batches drop constraint batches_kind_check;
alter table game.batches add constraint batches_kind_check check (kind in ('daily', 'extra', 'show', 'special'));

create function public.dev_special_pack() returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players := game.enter();
begin
  if not me.dev then perform game.fail('The dev options are off.'); end if;
  if game.printing(me.id) then perform game.fail('Finish this batch first, then get another pack.'); end if;
  perform game.new_batch(me.id, 'special');
  return jsonb_build_object('state', game.state(me.id));
end $$;

revoke all on all functions in schema game from public;
revoke execute on function public.finds_seen(), public.dev_special_pack() from public, anon;
grant execute on function public.finds_seen(), public.dev_special_pack() to authenticated;

-- ---- once ----
-- whoever joined before today started with 1 batch: here are the other 2
update game.players set waiting = waiting + 2;

commit;
