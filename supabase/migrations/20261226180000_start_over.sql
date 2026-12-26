-- run by hand in the SQL editor on 2026-12-26, so the server's migration list does not have it. running it again is safe
-- an empty book. it gives no new batch, or starting over would be a way to get free labels
create or replace function public.start_over() returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players := game.enter();
begin
  if exists (select 1 from game.swaps where status = 'agreed' and me.id in (a, b)) then perform game.fail('Finish or cancel your open swap first.'); end if;
  update game.swaps set status = 'cancelled' where a = me.id and status = 'open';
  update game.swaps set b_seen = true where b = me.id and status = 'done';
  delete from game.copies where player = me.id;
  update game.players set start_day = last_day, batch = null, swaps = 0, done = '{}' where id = me.id;
  return jsonb_build_object('state', game.state(me.id));
end $$;
revoke execute on function public.start_over() from public, anon;
grant execute on function public.start_over() to authenticated;
