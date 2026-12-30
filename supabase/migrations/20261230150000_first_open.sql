-- The first open from Viz Pick Dev: a new player prints first, and gives a name and a password after the first
-- batch. Until then the account is a guest, with a made-up name and password. And the batches a new book starts
-- with always give at least one spare to swap. Nothing changes for the players from before.
alter table game.players
  add column guest boolean not null default false,                       -- has not given a name yet
  add column starter int not null default 0 check (starter >= 0);        -- how many of the starting batches are not printed yet

-- as before, with guest and starter. ~ and 12 letters is a name the phone made up (src/net/api.ts)
create or replace function public.create_player(p_id uuid, p_name text, p_tz text) returns void language plpgsql security definer set search_path = '' as $$
declare zone text := coalesce((select name from pg_catalog.pg_timezone_names where name = p_tz), 'UTC');
begin
  -- someone making accounts by the hundred is not a coworker
  if (select count(*) from game.players where created_at > now() - interval '1 hour') >= 60 then
    perform game.fail('Too many new players right now. Try again in an hour.');
  end if;
  insert into game.players (id, name, tz, start_day, last_day, waiting, starter, guest)
    select p_id, btrim(p_name), zone, (now() at time zone zone)::date, (now() at time zone zone)::date, start_batches, start_batches, p_name ~ '^~[0-9a-f]{12}$' from game.rules;
exception
  when unique_violation then perform game.fail('That name is taken. Try another one.');
  when check_violation then perform game.fail('A name is 1 to 14 letters.');
end $$;

-- as before. with a name of their own nobody is a guest any more
create or replace function public.rename_me(p_name text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players := game.enter();
begin
  update game.players set name = btrim(p_name), guest = false where id = me.id;
  return jsonb_build_object('state', game.state(me.id));
exception
  when unique_violation then perform game.fail('That name is taken. Try another one.');
  when check_violation then perform game.fail('A name is 1 to 14 letters.');
end $$;

-- if the batch on the printer would leave this player without a spare, one label becomes one they have, or the
-- same as another in the batch. it keeps its rarity, so the odds stay the same, and a special one is never
-- taken. the lowest rarity goes first
create function game.ensure_spare(p uuid) returns void language plpgsql set search_path = '' as $$
declare b game.batches; k int; same smallint;
begin
  select x.* into b from game.batches x join game.players q on q.batch = x.id where q.id = p;
  if exists (select 1 from game.copies where player = p group by label having sum(n) > 1 and sum(n) filter (where not game.is_special(misprint)) > 0)
    or exists (select 1 from game.copies where player = p and n > 0 and label = any (b.labels))
    or (select count(distinct l) < count(*) from unnest(b.labels) l) then return; end if;
  for k in select o from unnest(b.labels, b.misprints) with ordinality t (l, v, o) join game.labels g on g.id = l
    where not game.is_special(v) order by g.rarity, o loop
    select g.id into same from game.labels g
      where g.id <> b.labels[k] and g.rarity = (select rarity from game.labels where id = b.labels[k])
        and (g.id = any (b.labels) or exists (select 1 from game.copies c where c.player = p and c.label = g.id and c.n > 0))
      order by random() limit 1;
    if same is not null then update game.batches set labels[k] = same where id = b.id; return; end if;
  end loop;
end $$;
revoke all on function game.ensure_spare(uuid) from public;

-- as before, and the last starting batch makes sure there is a spare
create or replace function public.print_label(p_req uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players := game.enter(); b game.batches; k int; is_new boolean;
begin
  if me.last_req = p_req then return jsonb_build_object('state', game.state(me.id), 'got', me.last_got); end if;
  if not game.printing(me.id) then
    if me.waiting < 1 then perform game.fail('No batch is waiting. The next one comes at midnight.'); end if;
    update game.players set waiting = waiting - 1, free_waiting = greatest(0, free_waiting - 1) where id = me.id;
    perform game.new_batch(me.id, case when me.free_waiting > 0 then 'free' else 'daily' end);
    if me.free_waiting = 0 and me.starter > 0 then
      update game.players set starter = starter - 1 where id = me.id;
      if me.starter = 1 then perform game.ensure_spare(me.id); end if;
    end if;
    perform game.take_free(me.id);
  end if;
  select x.* into b from game.batches x join game.players q on q.batch = x.id where q.id = me.id;
  k := b.printed + 1;
  is_new := game.add_copy(me.id, b.labels[k], b.misprints[k]);
  perform game.add_find(me.id, b.labels[k], b.misprints[k]);
  update game.batches set printed = k, fresh = fresh || is_new where id = b.id;
  return game.keep(me.id, p_req, jsonb_build_object('id', b.labels[k], 'v', b.misprints[k], 'isNew', is_new));
end $$;

-- as before, with guest and starter
create or replace function game.state(p uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'name', me.name, 'start', me.start_day - date '1970-01-01', 'lastDay', me.last_day - date '1970-01-01',
    -- when the next free batch comes, for the countdown
    'nextAt', (extract(epoch from (me.last_day + 1)::timestamp at time zone me.tz) * 1000)::bigint,
    'waiting', me.waiting, 'streak', me.streak, 'owed', me.owed, 'dry', me.dry, 'swaps', me.swaps, 'done', me.done, 'dev', me.dev, 'guest', me.guest, 'starter', me.starter,
    'batch', (select jsonb_build_object('no', b.id, 'out', b.printed, 'isNew', to_jsonb(b.fresh),
        'labels', (select jsonb_agg(case when o <= b.printed then jsonb_build_object('id', b.labels[o], 'v', b.misprints[o]) end order by o)
                   from generate_series(1, array_length(b.labels, 1)) o))
      from game.batches b where b.id = me.batch),
    'have', coalesce((select jsonb_object_agg(label, ns) from (
        select c.label, (select jsonb_agg(coalesce(x.n, 0) order by v) from generate_series(0, (select misprints from game.rules)) v
          left join game.copies x on x.player = p and x.label = c.label and x.misprint = v) as ns
        from (select distinct label from game.copies where player = p and n > 0) c) t), '{}'),
    -- label -> the day of the first copy
    'days', coalesce((select jsonb_object_agg(label, d - date '1970-01-01') from (
        select label, min(got_on) as d from game.copies where player = p group by label having sum(n) > 0 and min(got_on) is not null) t), '{}'),
    -- the special ones, the oldest first. from is only there after a swap
    'finds', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', f.label, 'v', f.misprint,
        'day', f.day - date '1970-01-01', 'from', f.from_name)) order by f.got_at, f.id) from game.finds f where f.player = p and game.is_special(f.misprint)), '[]'),
    'freshFind', me.fresh_find and exists (select 1 from game.finds f where f.player = p and game.is_special(f.misprint)),
    'offer', (select jsonb_build_object('id', a_label, 'v', a_misprint, 'code', code) from game.swaps where a = p and status = 'open'),
    'asked', (select game.deal(s, p) from game.swaps s where s.a = p and s.status = 'agreed'),
    'pending', (select game.deal(s, p) from game.swaps s where s.b = p and s.status = 'agreed'),
    'news', (select game.deal(s, p) || jsonb_build_object('isNew', s.b_new) from game.swaps s
      where s.b = p and s.status = 'done' and not s.b_seen order by s.done_at, s.id limit 1))
  from game.players me where me.id = p
$$;
