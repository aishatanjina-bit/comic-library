-- Live reading on the sofas, window seats and armchairs. Run once, after update-5. Safe to run again.
begin;
-- Safe to run more than once. Sofas, window seats and armchairs: one reader each. What everybody may see is one table;
-- who really sits there is another, in the private schema, so a private reader's name is never sent to anybody.
create table if not exists public.quiet_seats (
  seat_id smallint primary key check (seat_id between 0 and 19), closed boolean not null default false,             -- closed: taken, and that is all
  reader_id uuid references public.profiles (id) on delete cascade, comic_id text references public.comics (id) on delete set null,
  turned smallint not null default 0 check (turned between 0 and 400), started_at timestamptz, updated_at timestamptz not null default now(),
  check (not closed or reader_id is null and comic_id is null and started_at is null and turned = 0)
);
create table if not exists private.quiet_readers (seat_id smallint primary key references public.quiet_seats (seat_id) on delete cascade, user_id uuid not null unique references public.profiles (id) on delete cascade, seen_at timestamptz not null default now());
create or replace function private.sweep_quiet() returns void language sql security definer set search_path = '' as $$
  delete from public.quiet_seats s where not exists (select 1 from private.quiet_readers r where r.seat_id = s.seat_id and r.seen_at > now() - interval '55 seconds') $$;
create or replace function private.rise_quiet(who uuid) returns void language sql security definer set search_path = '' as $$ delete from public.quiet_seats where seat_id in (select seat_id from private.quiet_readers where user_id = who) $$;
-- Write what the others may see. `hidden` and "hide my current comic" in my own settings always win.
create or replace function private.show_quiet(p_seat int, me uuid, p_comic text, p_turned int, p_private boolean) returns boolean language plpgsql security definer set search_path = '' as $$
declare p public.user_preferences; shut boolean; c text;
begin
  select * into p from public.user_preferences where user_id = me; shut := coalesce(p_private, false) or coalesce(p.hidden, false); select id into c from public.comics where id = p_comic and published and not shut and not coalesce(p.hush, false);
  insert into public.quiet_seats as s (seat_id, closed, reader_id, comic_id, turned, started_at) values (p_seat, shut, case when shut then null else me end, c, case when c is null then 0 else least(greatest(coalesce(p_turned, 0), 0), 400) end, case when c is null then null else now() end)
    on conflict (seat_id) do update set closed = excluded.closed, reader_id = excluded.reader_id, comic_id = excluded.comic_id, turned = excluded.turned, started_at = case when s.comic_id = excluded.comic_id then s.started_at else excluded.started_at end, updated_at = now()
    where (s.closed, s.reader_id, s.comic_id, s.turned) is distinct from (excluded.closed, excluded.reader_id, excluded.comic_id, excluded.turned); return shut;
end $$;
-- Sit down. Says whether the seat is private.
create or replace function public.take_quiet(p_seat int, p_private boolean default false) returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); shut boolean;
begin
  perform private.limit_to('quiet', 30, interval '10 minutes'); perform pg_advisory_xact_lock(4713); perform private.sweep_quiet();
  if exists (select 1 from private.quiet_readers where seat_id = p_seat and user_id <> me) then raise exception 'taken'; end if;
  perform private.rise_quiet(me); delete from public.reading_sessions where user_id = me; if exists (select 1 from public.group_members where user_id = me) then perform public.leave_group(); end if; -- nobody is in two chairs
  shut := private.show_quiet(p_seat, me, null, 0, p_private); insert into private.quiet_readers (seat_id, user_id) values (p_seat, me); return shut;
end $$;
-- A sign of life, with what I read. False: this seat is not mine any more.
create or replace function public.keep_quiet(p_seat int, p_comic text default null, p_turned int default 0, p_private boolean default false) returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); begin update private.quiet_readers set seen_at = now() where user_id = me and seat_id = p_seat; if not found then return false; end if; perform private.show_quiet(p_seat, me, p_comic, p_turned, p_private); perform private.sweep_quiet(); return true; end $$;
create or replace function public.leave_quiet() returns void language sql security definer set search_path = '' as $$ select private.rise_quiet(private.need_user()) $$;
-- The seats as they are now, without those whose reader has fallen silent.
create or replace function public.quiet_now() returns setof public.quiet_seats language plpgsql security definer set search_path = '' as $$ begin perform private.need_user(); perform private.sweep_quiet(); return query select * from public.quiet_seats; end $$;
create or replace function private.one_quiet_chair() returns trigger language plpgsql security definer set search_path = '' as $$ begin perform private.rise_quiet(new.user_id); return new; end $$;
drop trigger if exists one_quiet_chair on public.reading_sessions; create trigger one_quiet_chair after insert on public.reading_sessions for each row execute function private.one_quiet_chair();
drop trigger if exists one_quiet_chair on public.group_members; create trigger one_quiet_chair after insert on public.group_members for each row execute function private.one_quiet_chair();

alter table public.quiet_seats enable row level security; alter table private.quiet_readers enable row level security; revoke all on public.quiet_seats, private.quiet_readers from anon, authenticated; grant select on public.quiet_seats to authenticated;
drop policy if exists "seats in the hall" on public.quiet_seats; create policy "seats in the hall" on public.quiet_seats for select to authenticated using (true);
do $$ declare f text; begin
  foreach f in array array['take_quiet(int, boolean)', 'keep_quiet(int, text, int, boolean)', 'leave_quiet()', 'quiet_now()'] loop execute format('revoke execute on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f); end loop;
  foreach f in array array['sweep_quiet()', 'rise_quiet(uuid)', 'show_quiet(int, uuid, text, int, boolean)', 'one_quiet_chair()'] loop execute format('revoke execute on function private.%s from public, anon, authenticated', f); end loop;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'quiet_seats') then alter publication supabase_realtime add table public.quiet_seats; end if;
end $$;
notify pgrst, 'reload schema';
commit;
