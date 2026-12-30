-- Two updates from Viz Pick Dev: the free batch for 3 days in a row, and the date on every label.
-- Nothing in a book changes: every label, spare, batch and swap stays as it is.

-- ---- the numbers ----
alter table game.rules add column streak_days int not null default 3;
alter table game.rules add column free_best int not null default 2;      -- the best rarity in a free batch

-- a book from before this: its last day was the first in a row
alter table game.players
  add column streak int not null default 1 check (streak >= 1),          -- days in a row, 1 to streak_days
  add column free_waiting int not null default 0 check (free_waiting >= 0),  -- how many of the waiting batches are free ones. they are printed first
  add column owed boolean not null default false;                        -- a free batch without room among the waiting ones
alter table game.batches drop constraint batches_kind_check;
alter table game.batches add constraint batches_kind_check check (kind in ('daily', 'extra', 'show', 'special', 'free'));

-- ---- the date on a label ----
-- the day the first of these copies came. a row stays when its copies leave, and one copy of a label always
-- stays, so the first day of a label is the earliest of its rows
alter table game.copies add column got_on date;

-- the labels from before: every batch, reprint and swap was logged, so their days are known. only what came
-- after the book was last started over counts. anything else gets the first day of the book
with came as (
  select b.player, b.labels[k] as label, b.misprints[k] as misprint, b.created_at as at from game.batches b, generate_series(1, b.printed) k
  union all select player, label, misprint, created_at from game.reprints
  union all select a, b_label, b_misprint, done_at from game.swaps where status = 'done'
  union all select b, a_label, a_misprint, done_at from game.swaps where status = 'done'
), days as (
  select c.player, c.label, c.misprint, min((c.at at time zone p.tz)::date) as d from came c join game.players p on p.id = c.player
  where (c.at at time zone p.tz)::date >= p.start_day group by 1, 2, 3
)
update game.copies x set got_on = coalesce((select d from days where days.player = x.player and days.label = x.label and days.misprint = x.misprint), p.start_day)
  from game.players p where p.id = x.player;

create or replace function game.add_copy(p uuid, l smallint, v smallint) returns boolean language plpgsql set search_path = '' as $$
declare is_new boolean := game.total(p, l) = 0;
begin
  insert into game.copies (player, label, misprint, n, got_on)
    select p, l, v, 1, (now() at time zone tz)::date from game.players where id = p
    on conflict (player, label, misprint) do update set n = game.copies.n + 1;
  return is_new;
end $$;

-- ---- days in a row ----
-- the free batch joins the waiting ones, as soon as there is room
create function game.take_free(p uuid) returns void language sql set search_path = '' as $$
  update game.players set owed = false, waiting = waiting + 1, free_waiting = free_waiting + 1
    where id = p and owed and waiting < (select max_waiting from game.rules)
$$;
revoke all on function game.take_free(uuid) from public;

-- as before, and it counts the days in a row. after a missed day it starts again at 1
create or replace function game.enter() returns game.players language plpgsql set search_path = '' as $$
declare me game.players; ru game.rules; today date;
begin
  select * into me from game.players where id = auth.uid() for update;
  if not found then raise exception using errcode = 'PT401', message = 'Please sign in again.'; end if;
  today := (now() at time zone me.tz)::date;
  if today > me.last_day then
    select * into ru from game.rules;
    update game.players p set last_day = today,
      waiting = greatest(p.waiting, least(ru.max_waiting, p.waiting + (today - p.last_day))),
      streak = case when today = p.last_day + 1 then p.streak % ru.streak_days + 1 else 1 end
      where p.id = me.id returning * into me;
    if me.streak = ru.streak_days then
      update game.players set owed = true where id = me.id;
      perform game.take_free(me.id);
      select * into me from game.players where id = me.id;
    end if;
  end if;
  return me;
end $$;

-- as before, and a free batch has the normal odds without the best colours. it leaves the bad luck count alone
create or replace function game.new_batch(p uuid, p_kind text) returns void language plpgsql set search_path = '' as $$
declare
  ru game.rules; odds numeric[]; rs int[]; vs smallint[]; x numeric; r int; k0 int; top int; bad int; new_id bigint;
begin
  select * into ru from game.rules;
  top := array_length(ru.odds, 1) - 1;
  odds := array(select case when p_kind = 'free' and o - 1 > ru.free_best then 0 else q end from unnest(ru.odds) with ordinality t (q, o) order by o);
  loop
    rs := '{}';
    for k in 1..ru.batch_size loop
      x := random() * (select sum(q) from unnest(odds) q); r := 0;
      while r < top and x >= odds[r + 1] loop x := x - odds[r + 1]; r := r + 1; end loop;
      rs := rs || r;
    end loop;
    exit when exists (select 1 from unnest(rs) q where q > 0);
  end loop;
  if p_kind = 'show' then
    rs := array(select least(q, top - 1) from unnest(rs) with ordinality t (q, o) order by o);
    rs[ru.batch_size] := top;
  elsif p_kind not in ('special', 'free') then
    select dry into bad from game.players where id = p;
    if not top = any (rs) and bad >= ru.legendary_after then rs[1 + floor(random() * ru.batch_size)::int] := top; end if;
    update game.players set dry = case when top = any (rs) then 0 else dry + 1 end where id = p;
  end if;
  vs := array(select game.roll_special(q) from unnest(rs) with ordinality t (q, o) order by o);
  if p_kind = 'show' then vs[ru.batch_size] := 0; end if;
  if p_kind = 'special' then
    k0 := 1 + floor(random() * ru.batch_size)::int;
    vs[k0] := (select v from generate_series(1, ru.misprints) v where game.fits(rs[k0], v) and game.is_special(v) order by random() limit 1);
  end if;
  insert into game.batches (player, kind, labels, misprints)
    select p, p_kind, array_agg(game.roll_label(q) order by o), vs from unnest(rs) with ordinality t (q, o)
    returning id into new_id;
  update game.players set batch = new_id where id = p;
end $$;

-- as before, with the free batches first
create or replace function public.print_label(p_req uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players := game.enter(); b game.batches; k int; is_new boolean;
begin
  if me.last_req = p_req then return jsonb_build_object('state', game.state(me.id), 'got', me.last_got); end if;
  if not game.printing(me.id) then
    if me.waiting < 1 then perform game.fail('No batch is waiting. The next one comes at midnight.'); end if;
    update game.players set waiting = waiting - 1, free_waiting = greatest(0, free_waiting - 1) where id = me.id;
    perform game.new_batch(me.id, case when me.free_waiting > 0 then 'free' else 'daily' end);
    perform game.take_free(me.id);
  end if;
  select x.* into b from game.batches x join game.players q on q.batch = x.id where q.id = me.id;
  k := b.printed + 1;
  is_new := game.add_copy(me.id, b.labels[k], b.misprints[k]);
  perform game.add_find(me.id, b.labels[k], b.misprints[k]);
  update game.batches set printed = k, fresh = fresh || is_new where id = b.id;
  return game.keep(me.id, p_req, jsonb_build_object('id', b.labels[k], 'v', b.misprints[k], 'isNew', is_new));
end $$;

-- as before, with streak, owed and days
create or replace function game.state(p uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'name', me.name, 'start', me.start_day - date '1970-01-01', 'lastDay', me.last_day - date '1970-01-01',
    -- when the next free batch comes, for the countdown
    'nextAt', (extract(epoch from (me.last_day + 1)::timestamp at time zone me.tz) * 1000)::bigint,
    'waiting', me.waiting, 'streak', me.streak, 'owed', me.owed, 'dry', me.dry, 'swaps', me.swaps, 'done', me.done, 'dev', me.dev,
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
