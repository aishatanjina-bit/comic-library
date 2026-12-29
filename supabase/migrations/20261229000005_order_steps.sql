-- Safe to run more than once.
-- An order moves on as the barista works: its owner may take it forward (never back), or give it up. Staff keep their own page.
create or replace function public.order_step(p_id uuid, p_status text) returns boolean language plpgsql security definer set search_path = '' as $$
declare l text[] := array['received', 'preparing', 'ready', 'completed', 'cancelled'];
begin
  if p_status is null or not p_status = any (l) then raise exception 'bad_status'; end if;
  update public.coffee_orders set status = p_status where id = p_id and user_id = auth.uid() and status in ('received', 'preparing', 'ready') and array_position(l, p_status) > array_position(l, status);
  return found;
end $$;
revoke execute on function public.order_step(uuid, text) from public, anon; grant execute on function public.order_step(uuid, text) to authenticated;
-- A chair whose reader has vanished without a word is free again after 50 seconds (their page says so every 20).
create or replace function private.sweep() returns void language sql security definer set search_path = '' as $$ delete from public.reading_sessions where seen_at < now() - interval '50 seconds' $$;
-- Someone whose connection was gone for a moment keeps their chair, if it is still theirs: first the sign of life, then the sweeping.
create or replace function public.keep_seat() returns boolean language plpgsql security definer set search_path = '' as $$ declare ok boolean; begin update public.reading_sessions set seen_at = now() where user_id = auth.uid(); ok := found; perform private.sweep(); return ok; end $$;
