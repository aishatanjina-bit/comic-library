-- Hosts, join requests and private tables for the long reading tables. Run once, after update-4. Safe to run again.
begin;
-- Safe to run more than once. Every long table has a host: whoever sat down first. The host says who may join, unless the table is open.
alter table public.reading_groups add column if not exists host_id uuid references public.profiles (id) on delete set null, add column if not exists cohost_id uuid references public.profiles (id) on delete set null, add column if not exists open boolean not null default false;
create index if not exists reading_groups_host on public.reading_groups (host_id);
-- One line for each visitor and table: asking, invited, let in, turned down, sent away, or free to come back after a lost connection.
create table if not exists public.group_requests (
  id uuid primary key default gen_random_uuid(), group_id uuid not null references public.reading_groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade, note text not null default '' check (char_length(note) <= 140),
  state text not null check (state in ('asked', 'invited', 'yes', 'no', 'full', 'removed', 'back')), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (group_id, user_id)
);
create index if not exists group_requests_user on public.group_requests (user_id);
create or replace function private.hosts_group(g uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.reading_groups where id = g and host_id = auth.uid()) $$;
-- The group I host, or an error.
create or replace function private.need_host() returns public.reading_groups language plpgsql security definer set search_path = '' as $$
declare g public.reading_groups; begin select * into g from public.reading_groups where id = private.my_group() and host_id = private.need_user() for update; if g.id is null then raise exception 'not_host'; end if; return g; end $$;
-- Chairs taken, and chairs promised a moment ago to somebody who is on the way.
create or replace function private.chairs(g uuid, me uuid) returns int language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.group_members where group_id = g)::int + (select count(*) from public.group_requests r where r.group_id = g and r.state = 'yes' and r.user_id is distinct from me and r.updated_at > now() - interval '90 seconds')::int $$;
create or replace function private.note_request(g uuid, who uuid, s text, n text default null) returns void language sql security definer set search_path = '' as $$
  insert into public.group_requests (group_id, user_id, state, note) values (g, who, s, coalesce(n, '')) on conflict (group_id, user_id) do update set state = excluded.state, note = coalesce(n, public.group_requests.note), updated_at = clock_timestamp() $$;
-- After somebody has gone: an empty group is over. A group without its host gets the co-host, else whoever has sat there longest; the same for the page turner, after the host.
create or replace function private.mend_groups() returns void language sql security definer set search_path = '' as $$
  delete from public.reading_groups g where not exists (select 1 from public.group_members m where m.group_id = g.id);
  update public.reading_groups g set host_id = coalesce((select m.user_id from public.group_members m where m.group_id = g.id and m.user_id = g.cohost_id), (select m.user_id from public.group_members m where m.group_id = g.id order by m.joined_at limit 1)), updated_at = now()
    where g.host_id is null or not exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = g.host_id);
  update public.reading_groups g set cohost_id = null, updated_at = now() where g.cohost_id is not null and (g.cohost_id = g.host_id or not exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = g.cohost_id));
  update public.reading_groups g set lead_id = g.host_id, updated_at = now() where g.lead_id is null or not exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = g.lead_id) $$;
select private.mend_groups();
-- Whoever fell silent has lost the connection, not the friendship: they may come back without asking.
create or replace function private.sweep_groups() returns void language plpgsql security definer set search_path = '' as $$
declare q record; n int := 0; begin for q in delete from public.group_members where seen_at < now() - interval '75 seconds' returning group_id, user_id loop perform private.note_request(q.group_id, q.user_id, 'back'); n := n + 1; end loop; if n > 0 then perform private.mend_groups(); end if; end $$;

create or replace function public.join_group(p_table int, p_seat int default null) returns public.group_members language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); g public.reading_groups; m public.group_members; n int; s int; r text;
begin
  perform private.limit_to('group', 20, interval '10 minutes'); if (select hidden from public.user_preferences where user_id = me) then raise exception 'hidden'; end if;
  perform pg_advisory_xact_lock(4712); perform private.sweep_groups(); -- one at a time, so the last chair goes to one person
  select seats into n from public.group_tables where id = p_table; if n is null then raise exception 'no_table'; end if;
  select * into g from public.reading_groups where table_id = p_table;
  select * into m from public.group_members where user_id = me; if m.group_id = g.id then update public.group_members set seen_at = now() where user_id = me returning * into m; return m; end if;
  if g.id is not null then
    if exists (select 1 from public.group_members q where q.group_id = g.id and private.walled(me, q.user_id)) then raise exception 'closed'; end if;
    if private.chairs(g.id, me) >= n then raise exception 'full'; end if;
    select state into r from public.group_requests where group_id = g.id and user_id = me;
    if not (coalesce(r in ('yes', 'invited', 'back'), false) or g.open and r is distinct from 'removed') then raise exception 'ask'; end if;
  end if;
  delete from public.group_members where user_id = me; delete from public.reading_sessions where user_id = me; -- nobody is in two chairs
  if g.id is null then insert into public.reading_groups (table_id, lead_id, host_id) values (p_table, me, me) returning * into g; end if;
  select q into s from generate_series(0, n - 1) q where not exists (select 1 from public.group_members x where x.group_id = g.id and x.seat = q) order by (q = coalesce(p_seat, -1)) desc, q limit 1;
  insert into public.group_members (group_id, user_id, seat) values (g.id, me, s) returning * into m; delete from public.group_requests where user_id = me and state in ('asked', 'yes', 'invited', 'back', 'no', 'full');
  if (select count(*) from public.group_members where group_id = g.id) >= n then update public.group_requests set state = 'full', updated_at = clock_timestamp() where group_id = g.id and state = 'asked'; end if; -- nobody waits for a chair that is not there
  perform private.mend_groups(); return m;
end $$;
drop function if exists public.leave_group();
-- p_back: only away for a while, and welcome back.
create or replace function public.leave_group(p_back boolean default false) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); g uuid; begin perform pg_advisory_xact_lock(4712); delete from public.group_members where user_id = me returning group_id into g; if g is not null then if p_back then perform private.note_request(g, me, 'back'); end if; perform private.mend_groups(); end if; end $$;

-- Asking for a chair. Says 'asked', or 'open' when no question is needed.
create or replace function public.ask_group(p_table int, p_note text default '') returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); g public.reading_groups; r public.group_requests;
begin
  if (select hidden from public.user_preferences where user_id = me) then raise exception 'hidden'; end if; perform pg_advisory_xact_lock(4712); perform private.sweep_groups(); select * into g from public.reading_groups where table_id = p_table; if g.id is null then return 'open'; end if;
  if exists (select 1 from public.group_members q where q.group_id = g.id and private.walled(me, q.user_id)) then raise exception 'closed'; end if;
  if private.chairs(g.id, me) >= (select seats from public.group_tables where id = p_table) then raise exception 'full'; end if;
  select * into r from public.group_requests where group_id = g.id and user_id = me; if r.state in ('yes', 'invited', 'back') or g.open and r.state is distinct from 'removed' then return 'open'; end if;
  if r.state = 'no' and r.updated_at > now() - interval '3 minutes' then raise exception 'declined'; end if; -- a no is a no, at least for a while
  perform private.limit_to('group_ask', 8, interval '10 minutes'); perform private.note_request(g.id, me, 'asked', left(btrim(coalesce(p_note, '')), 140)); return 'asked';
end $$;
-- Taking a question back, or saying no to an invitation or a chair.
create or replace function public.drop_request(p_group uuid default null) returns void language sql security definer set search_path = '' as $$ delete from public.group_requests where user_id = private.need_user() and state in ('asked', 'invited', 'yes') and (p_group is null or group_id = p_group) $$;
create or replace function public.answer_group(p_user uuid, p_yes boolean) returns boolean language plpgsql security definer set search_path = '' as $$
declare g public.reading_groups; begin perform pg_advisory_xact_lock(4712); g := private.need_host(); if not exists (select 1 from public.group_requests where group_id = g.id and user_id = p_user and state = 'asked') then return false; end if;
  if p_yes and private.chairs(g.id, p_user) >= (select seats from public.group_tables where id = g.table_id) then raise exception 'full'; end if; perform private.note_request(g.id, p_user, case when p_yes then 'yes' else 'no' end); return true; end $$;
create or replace function public.invite_group(p_user uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare g public.reading_groups; p public.user_preferences; begin perform private.limit_to('group_invite', 12, interval '10 minutes'); perform pg_advisory_xact_lock(4712); g := private.need_host(); select * into p from public.user_preferences where user_id = p_user;
  if p.user_id is null or p.hidden or not p.seats or p.status = 'away' or exists (select 1 from public.group_members m where m.group_id = g.id and (m.user_id = p_user or private.walled(p_user, m.user_id))) then return false; end if; -- not told why
  if private.chairs(g.id, p_user) >= (select seats from public.group_tables where id = g.table_id) then raise exception 'full'; end if; perform private.note_request(g.id, p_user, 'invited', ''); return true; end $$;
create or replace function public.remove_member(p_user uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare g public.reading_groups; begin perform pg_advisory_xact_lock(4712); g := private.need_host(); if p_user = g.host_id then return false; end if; perform private.note_request(g.id, p_user, 'removed', '') where exists (select 1 from public.group_members where group_id = g.id and user_id = p_user);
  delete from public.group_members where group_id = g.id and user_id = p_user; if not found then return false; end if; perform private.mend_groups(); return true; end $$;
create or replace function public.cohost_group(p_user uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare g public.reading_groups := private.need_host(); begin if p_user is not null and (p_user = g.host_id or not exists (select 1 from public.group_members where group_id = g.id and user_id = p_user)) then return false; end if; update public.reading_groups set cohost_id = p_user, updated_at = now() where id = g.id; return true; end $$;
create or replace function public.host_group(p_to uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare g public.reading_groups; begin perform pg_advisory_xact_lock(4712); g := private.need_host(); if p_to = g.host_id or not exists (select 1 from public.group_members where group_id = g.id and user_id = p_to) then return false; end if;
  update public.reading_groups set host_id = p_to, cohost_id = nullif(cohost_id, p_to), updated_at = now() where id = g.id; return true; end $$;
create or replace function public.open_group(p_open boolean) returns boolean language plpgsql security definer set search_path = '' as $$
declare g public.reading_groups; begin perform pg_advisory_xact_lock(4712); g := private.need_host(); update public.reading_groups set open = p_open, updated_at = now() where id = g.id; return true; end $$;
-- Everybody gets up: the session is over.
create or replace function public.close_group() returns boolean language plpgsql security definer set search_path = '' as $$
declare g public.reading_groups; begin perform pg_advisory_xact_lock(4712); g := private.need_host(); delete from public.reading_groups where id = g.id; return true; end $$;

create or replace function public.start_group(p_comic text) returns public.reading_groups language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); g public.reading_groups;
begin
  perform private.limit_to('group_start', 12, interval '10 minutes'); if not exists (select 1 from public.comics where id = p_comic and published) then raise exception 'no_comic'; end if;
  select * into g from public.reading_groups where id = private.my_group() for update; if g.id is null then raise exception 'no_seat'; end if;
  if g.reading and me not in (g.lead_id, g.host_id) then raise exception 'reading'; end if; -- nobody takes the book out of the others' hands
  update public.group_members set turned = 0, open = false where group_id = g.id; update public.reading_groups set comic_id = p_comic, reading = true, lead_id = me, turned = 0, started_at = now(), updated_at = now() where id = g.id returning * into g; return g;
end $$;
create or replace function public.lead_group(p_to uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin update public.reading_groups g set lead_id = p_to, updated_at = now() where g.id = private.my_group() and private.need_user() in (g.lead_id, g.host_id) and exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = p_to); return found; end $$;
create or replace function public.end_group() returns boolean language plpgsql security definer set search_path = '' as $$
begin update public.reading_groups set reading = false, updated_at = now() where id = private.my_group() and host_id = private.need_user() and reading; return found; end $$;

-- A question is read by the one who asked and by the host, nobody else.
alter table public.group_requests enable row level security; revoke all on public.group_requests from anon, authenticated; grant select on public.group_requests to authenticated;
drop policy if exists "my questions, and those at my table" on public.group_requests; create policy "my questions, and those at my table" on public.group_requests for select to authenticated using (user_id = (select auth.uid()) or private.hosts_group(group_id));
do $$ declare f text; begin
  foreach f in array array['join_group(int, int)', 'leave_group(boolean)', 'start_group(text)', 'lead_group(uuid)', 'end_group()', 'ask_group(int, text)', 'drop_request(uuid)', 'answer_group(uuid, boolean)', 'invite_group(uuid)', 'remove_member(uuid)', 'cohost_group(uuid)', 'host_group(uuid)', 'open_group(boolean)', 'close_group()'] loop execute format('revoke execute on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f); end loop;
  foreach f in array array['hosts_group(uuid)', 'need_host()', 'chairs(uuid, uuid)', 'note_request(uuid, uuid, text, text)', 'mend_groups()', 'sweep_groups()'] loop execute format('revoke execute on function private.%s from public, anon, authenticated', f); end loop;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'group_requests') then alter publication supabase_realtime add table public.group_requests; end if;
end $$;
grant execute on function private.hosts_group(uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
