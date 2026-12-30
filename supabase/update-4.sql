-- The long reading tables for groups. Run once on a project that was set up before 31 December 2026. Safe to run again.
begin;
-- Safe to run more than once. The four long tables: up to six readers, one comic, one conversation.
create table if not exists public.group_tables (id smallint primary key, name text not null, seats smallint not null default 6 check (seats between 2 and 6));
insert into public.group_tables (id, name) values (0, 'Lamplight Table'), (1, 'Atlas Table'), (2, 'Inkwell Table'), (3, 'Evening Table') on conflict (id) do update set name = excluded.name;
-- A group exists while somebody sits at its table. When the last one leaves, it goes, and its conversation with it.
create table if not exists public.reading_groups (
  id uuid primary key default gen_random_uuid(),
  table_id smallint not null unique references public.group_tables (id),
  comic_id text references public.comics (id) on delete set null,
  reading boolean not null default false,                       -- a session is going on
  lead_id uuid references public.profiles (id) on delete set null, -- whoever turns the page for all
  turned smallint not null default 0 check (turned between 0 and 400),
  started_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.group_members (
  group_id uuid not null references public.reading_groups (id) on delete cascade,
  user_id uuid not null unique references public.profiles (id) on delete cascade, -- one person, one chair
  seat smallint not null check (seat between 0 and 5),
  turned smallint not null default 0 check (turned between 0 and 400), open boolean not null default false, -- the comic is open in front of them
  joined_at timestamptz not null default clock_timestamp(), seen_at timestamptz not null default now(),
  primary key (group_id, user_id), unique (group_id, seat)
);
create table if not exists public.group_messages (
  id uuid primary key, group_id uuid not null references public.reading_groups (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade, sender_name text not null,
  body text not null check (char_length(btrim(body)) between 1 and 280), created_at timestamptz not null default clock_timestamp()
);
create index if not exists group_messages_group on public.group_messages (group_id, created_at desc);
create index if not exists group_messages_sender on public.group_messages (sender_id);

create or replace function private.my_group() returns uuid language sql stable security definer set search_path = '' as $$ select group_id from public.group_members where user_id = auth.uid() $$;
-- After somebody has gone: an empty group is over, and a group without its page turner gets the one who has sat there longest.
create or replace function private.mend_groups() returns void language sql security definer set search_path = '' as $$
  delete from public.reading_groups g where not exists (select 1 from public.group_members m where m.group_id = g.id);
  update public.reading_groups g set lead_id = (select m.user_id from public.group_members m where m.group_id = g.id order by m.joined_at limit 1), updated_at = now()
    where g.lead_id is null or not exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = g.lead_id) $$;
create or replace function private.sweep_groups() returns void language plpgsql security definer set search_path = '' as $$
begin delete from public.group_members where seen_at < now() - interval '75 seconds'; if found then perform private.mend_groups(); end if; end $$;

create or replace function public.join_group(p_table int, p_seat int default null) returns public.group_members language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); g public.reading_groups; m public.group_members; n int; s int;
begin
  perform private.limit_to('group', 20, interval '10 minutes'); if (select hidden from public.user_preferences where user_id = me) then raise exception 'hidden'; end if;
  perform pg_advisory_xact_lock(4712); perform private.sweep_groups(); -- one at a time, so the last chair goes to one person
  select seats into n from public.group_tables where id = p_table; if n is null then raise exception 'no_table'; end if;
  select * into g from public.reading_groups where table_id = p_table;
  select * into m from public.group_members where user_id = me; if m.group_id = g.id then update public.group_members set seen_at = now() where user_id = me returning * into m; return m; end if;
  if g.id is not null then
    if exists (select 1 from public.group_members q where q.group_id = g.id and private.walled(me, q.user_id)) then raise exception 'closed'; end if;
    if (select count(*) from public.group_members where group_id = g.id) >= n then raise exception 'full'; end if;
  end if;
  delete from public.group_members where user_id = me; delete from public.reading_sessions where user_id = me; -- nobody is in two chairs
  if g.id is null then insert into public.reading_groups (table_id, lead_id) values (p_table, me) returning * into g; end if;
  select q into s from generate_series(0, n - 1) q where not exists (select 1 from public.group_members x where x.group_id = g.id and x.seat = q) order by (q = coalesce(p_seat, -1)) desc, q limit 1;
  insert into public.group_members (group_id, user_id, seat) values (g.id, me, s) returning * into m; perform private.mend_groups(); return m;
end $$;
create or replace function public.leave_group() returns void language plpgsql security definer set search_path = '' as $$
begin perform pg_advisory_xact_lock(4712); delete from public.group_members where user_id = private.need_user(); if found then perform private.mend_groups(); end if; end $$;
-- A sign of life, with the page I am on.
create or replace function public.keep_group(p_turned int default null, p_open boolean default null) returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); ok boolean;
begin update public.group_members set seen_at = now(), turned = case when p_turned is null then turned else least(greatest(p_turned, 0), 400) end, open = coalesce(p_open, open) where user_id = me; ok := found; perform private.sweep_groups(); return ok; end $$;
create or replace function public.start_group(p_comic text) returns public.reading_groups language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); g public.reading_groups;
begin
  perform private.limit_to('group_start', 12, interval '10 minutes'); if not exists (select 1 from public.comics where id = p_comic and published) then raise exception 'no_comic'; end if;
  select * into g from public.reading_groups where id = private.my_group() for update; if g.id is null then raise exception 'no_seat'; end if;
  if g.reading and g.lead_id <> me then raise exception 'reading'; end if; -- nobody takes the book out of the others' hands
  update public.group_members set turned = 0, open = false where group_id = g.id; update public.reading_groups set comic_id = p_comic, reading = true, lead_id = me, turned = 0, started_at = now(), updated_at = now() where id = g.id returning * into g; return g;
end $$;
create or replace function public.turn_group(p_turned int) returns boolean language plpgsql security definer set search_path = '' as $$
begin update public.reading_groups set turned = least(greatest(p_turned, 0), 400), updated_at = now() where id = private.my_group() and lead_id = private.need_user() and reading; return found; end $$;
create or replace function public.lead_group(p_to uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin update public.reading_groups g set lead_id = p_to, updated_at = now() where g.id = private.my_group() and g.lead_id = private.need_user() and exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = p_to); return found; end $$;
create or replace function public.end_group() returns boolean language plpgsql security definer set search_path = '' as $$
begin update public.reading_groups set reading = false, updated_at = now() where id = private.my_group() and lead_id = private.need_user() and reading; return found; end $$;
create or replace function public.say_group(p_id uuid, p_text text) returns timestamptz language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); g uuid := private.my_group(); t timestamptz;
begin
  if g is null then raise exception 'no_seat'; end if; perform private.limit_to('group_say', 30, interval '1 minute');
  insert into public.group_messages (id, group_id, sender_id, sender_name, body) values (p_id, g, me, coalesce(nullif((select name from public.profiles where id = me), ''), 'A reader'), left(btrim(p_text), 280)) returning created_at into t; return t;
end $$;
-- Sitting down at a small table gives back a chair at a long one.
create or replace function private.one_chair() returns trigger language plpgsql security definer set search_path = '' as $$ begin delete from public.group_members where user_id = new.user_id; if found then perform private.mend_groups(); end if; return new; end $$;
drop trigger if exists one_chair on public.reading_sessions; create trigger one_chair after insert on public.reading_sessions for each row execute function private.one_chair();

-- Everybody sees who sits where; only those at the table read what is said there. Nothing is written except through the functions above.
alter table public.group_tables enable row level security; alter table public.reading_groups enable row level security; alter table public.group_members enable row level security; alter table public.group_messages enable row level security;
revoke all on public.group_tables, public.reading_groups, public.group_members, public.group_messages from anon, authenticated; grant select on public.group_tables, public.reading_groups, public.group_members, public.group_messages to authenticated;
drop policy if exists "long tables" on public.group_tables; create policy "long tables" on public.group_tables for select to authenticated using (true);
drop policy if exists "groups in the hall" on public.reading_groups; create policy "groups in the hall" on public.reading_groups for select to authenticated using (true);
drop policy if exists "who sits at the long tables" on public.group_members; create policy "who sits at the long tables" on public.group_members for select to authenticated using (true);
drop policy if exists "the talk at my table" on public.group_messages; create policy "the talk at my table" on public.group_messages for select to authenticated using (group_id = (select private.my_group()));
do $$ declare f text; begin
  foreach f in array array['join_group(int, int)', 'leave_group()', 'keep_group(int, boolean)', 'start_group(text)', 'turn_group(int)', 'lead_group(uuid)', 'end_group()', 'say_group(uuid, text)'] loop execute format('revoke execute on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f); end loop;
  foreach f in array array['reading_groups', 'group_members', 'group_messages'] loop if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = f) then execute format('alter publication supabase_realtime add table public.%I', f); end if; end loop;
end $$;
grant usage on schema private to authenticated; revoke execute on function private.mend_groups(), private.sweep_groups(), private.one_chair(), private.my_group() from public, anon, authenticated; grant execute on function private.my_group() to authenticated;
-- "is writing": passed on at once and never stored. Only to the people at the table, or to the other of the two.
create or replace function private.my_talk_topic(t text) returns boolean language sql stable security definer set search_path = '' as $$
  select t = 'group:' || private.my_group()::text or t like 'talk:%' and exists (select 1 from public.conversations c where 'talk:' || c.id::text = t and c.state = 'open' and auth.uid() in (c.a, c.b)) $$;
revoke execute on function private.my_talk_topic(text) from public, anon; grant execute on function private.my_talk_topic(text) to authenticated;
drop policy if exists "hear who is writing" on realtime.messages; create policy "hear who is writing" on realtime.messages for select to authenticated using (extension in ('broadcast', 'presence') and private.my_talk_topic((select realtime.topic())));
drop policy if exists "say that I am writing" on realtime.messages; create policy "say that I am writing" on realtime.messages for insert to authenticated with check (extension in ('broadcast', 'presence') and private.my_talk_topic((select realtime.topic())));
notify pgrst, 'reload schema';
commit;
