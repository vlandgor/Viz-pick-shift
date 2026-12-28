-- Changing the phone's clock or time zone gives nothing. The day always came from the server's clock, but
-- a phone set to a time zone further east got its next batch some hours early. Now a book keeps its zone
-- until the phone has been in another one for 2 days. Nobody loses a batch: on a trip it comes at
-- midnight at home

-- the zone the phone says it is in, when that isn't the book's zone, and since when
alter table game.players add column new_tz text, add column new_tz_at timestamptz;

create function game.see_zone(p uuid, p_tz text) returns void language plpgsql set search_path = '' as $$
declare me game.players;
begin
  select * into me from game.players where id = p for update;
  if not found then return; end if;
  if p_tz = me.tz then
    if me.new_tz is not null then update game.players set new_tz = null, new_tz_at = null where id = p; end if;
    return;
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then return; end if;
  -- the same time under another name, or 2 days there
  if now() at time zone p_tz = now() at time zone me.tz or (me.new_tz = p_tz and me.new_tz_at <= now() - interval '2 days') then
    update game.players set tz = p_tz, new_tz = null, new_tz_at = null where id = p;
  elsif me.new_tz is distinct from p_tz then
    update game.players set new_tz = p_tz, new_tz_at = now() where id = p;
  end if;
end $$;
revoke all on function game.see_zone(uuid, text) from public;

-- now = the server's clock, so the countdown doesn't need the phone's
create or replace function public.my_game(p_tz text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players;
begin
  if p_tz is not null then perform game.see_zone(auth.uid(), p_tz); end if;
  me := game.enter();
  return jsonb_build_object('state', game.state(me.id), 'now', (extract(epoch from now()) * 1000)::bigint);
end $$;

-- as before, with nextAt
create or replace function game.state(p uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'name', me.name, 'start', me.start_day - date '1970-01-01', 'lastDay', me.last_day - date '1970-01-01',
    -- when the next free batch comes, for the countdown
    'nextAt', (extract(epoch from (me.last_day + 1)::timestamp at time zone me.tz) * 1000)::bigint,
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
        'day', f.day - date '1970-01-01', 'from', f.from_name)) order by f.got_at, f.id) from game.finds f where f.player = p and game.is_special(f.misprint)), '[]'),
    'freshFind', me.fresh_find and exists (select 1 from game.finds f where f.player = p and game.is_special(f.misprint)),
    'offer', (select jsonb_build_object('id', a_label, 'v', a_misprint, 'code', code) from game.swaps where a = p and status = 'open'),
    'asked', (select game.deal(s, p) from game.swaps s where s.a = p and s.status = 'agreed'),
    'pending', (select game.deal(s, p) from game.swaps s where s.b = p and s.status = 'agreed'),
    'news', (select game.deal(s, p) || jsonb_build_object('isNew', s.b_new) from game.swaps s
      where s.b = p and s.status = 'done' and not s.b_seen order by s.done_at, s.id limit 1))
  from game.players me where me.id = p
$$;
