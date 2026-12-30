-- Update 7. Paste all of it into the Supabase SQL Editor and run it once. Running it again does no harm.
-- It contains update 6, so it does not matter whether that one was run. No visitor, message, note, comic or order is changed or removed.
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
-- Safe to run more than once. One visitor, one place: a single list says who sits where, for round tables, sofas and long tables alike.
-- Reading together, saying hello and the long tables all ask that list. Nothing that visitors wrote is changed or removed.

/* ---------- every seat there is, and which one is beside it ---------- */
create table if not exists private.seats (key text primary key, kind text not null check (kind in ('round', 'solo', 'long')), n smallint not null, chair smallint not null default 0, x real not null, z real not null, beside text);
insert into private.seats (key, kind, n, chair, x, z, beside)
  select 'round:' || t.n || ':' || c.chair, 'round', t.n, c.chair, t.x + c.lx * sign(t.x) * cos(t.turn) + c.lz * sin(t.turn), t.z - c.lx * sign(t.x) * sin(t.turn) + c.lz * cos(t.turn), 'round:' || t.n || ':' || (1 - c.chair)
    from (values (0, -4.1, -25.4, 0.32), (1, 4.1, -25.4, -0.32), (2, -4.1, -30.4, 0.32), (3, 4.1, -30.4, -0.32), (4, -4.1, -35.4, 0.32), (5, 4.1, -35.4, -0.32)) t(n, x, z, turn), (values (0, 0, -0.93), (1, -0.95, 0.1)) c(chair, lx, lz)
  union all select 'long:' || t.n || ':' || s, 'long', t.n, s, t.x + case when s < 3 then -1.1 else 1.1 end, t.z + (s % 3 - 1) * 1.42, null from (values (0, -3.9, -13.4), (1, 3.9, -13.4), (2, -3.9, -19.2), (3, 3.9, -19.2)) t(n, x, z), generate_series(0, 5) s
  -- window, leather sofa, café table, armchair, and the three sofas by the shelves; from 7 on the other end of the same sofa, bench or table
  union all select 'solo:' || q.n, 'solo', q.n, 0, q.x, q.z, 'solo:' || q.b from (values (0, 11.72, -34.36, 7), (1, 9.55, -31.72, 8), (2, 8.62, -39.2, 9), (3, 7.98, -32.5, null), (4, 11.61, -7.38, 10), (5, 11.61, -17.42, 11), (6, 11.61, -25.78, 12), (7, 11.72, -33.5, 0), (8, 8.85, -31.72, 1), (9, 8.5, -37.9, 2), (10, 11.61, -8.22, 4), (11, 11.61, -16.58, 5), (12, 11.61, -26.62, 6)) q(n, x, z, b)
  on conflict (key) do update set x = excluded.x, z = excluded.z, beside = excluded.beside;

/* ---------- two people, one comic ---------- */
create table if not exists public.reading_pairs (
  id uuid primary key default gen_random_uuid(), a uuid not null references public.profiles (id) on delete cascade, b uuid not null references public.profiles (id) on delete cascade,
  comic_id text references public.comics (id) on delete set null, turned smallint not null default 0 check (turned between 0 and 400),
  version int not null default 0, turned_by uuid references public.profiles (id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), check (a <> b)
);
create index if not exists reading_pairs_a on public.reading_pairs (a); create index if not exists reading_pairs_b on public.reading_pairs (b);
/* ---------- who sits where: the only place that says so. The other tables show it. ---------- */
create table if not exists private.sitting (
  user_id uuid primary key references public.profiles (id) on delete cascade,      -- one person, one seat
  seat text not null unique references private.seats (key),                        -- one seat, one person
  session uuid not null default gen_random_uuid(), pair_id uuid references public.reading_pairs (id) on delete set null,
  since timestamptz not null default now(), seen_at timestamptz not null default now(),
  constraint read_with_one_or_with_the_table check (pair_id is null or seat not like 'long:%')
);
create index if not exists sitting_pair on private.sitting (pair_id) where pair_id is not null; create index if not exists sitting_seen on private.sitting (seen_at);
-- Where somebody was a moment ago. Never shown to anybody; only asked whether two people are close enough to speak.
create table if not exists private.whereabouts (user_id uuid primary key references public.profiles (id) on delete cascade, floor smallint not null, x real not null, z real not null, seen_at timestamptz not null default now());
revoke all on private.seats, private.sitting, private.whereabouts from public, anon, authenticated;

/* ---------- the tables that show it ---------- */
alter table public.reading_sessions add column if not exists chair smallint not null default 0;
alter table public.reading_sessions drop constraint if exists one_reader_a_table, drop constraint if exists reading_sessions_chair_check, drop constraint if exists reading_sessions_turned_check;
alter table public.reading_sessions add constraint reading_sessions_chair_check check (chair in (0, 1)), add constraint reading_sessions_turned_check check (turned between 0 and 400); -- long comics have more than seven leaves
create unique index if not exists one_reader_a_chair on public.reading_sessions (table_id, chair);
alter table public.quiet_seats add column if not exists with_id uuid references public.profiles (id) on delete set null;
-- The comic of a long table, for the people at it. What the hall sees of it is in reading_groups, and empty when somebody there keeps it private.
create table if not exists public.group_books (group_id uuid primary key references public.reading_groups (id) on delete cascade, comic_id text references public.comics (id) on delete set null, turned smallint not null default 0 check (turned between 0 and 400), updated_at timestamptz not null default now());
insert into public.group_books (group_id, comic_id, turned) select id, comic_id, turned from public.reading_groups on conflict do nothing;

/* ---------- questions: pending, then accepted, declined, cancelled or expired ---------- */
alter table public.seat_requests alter column session_id drop not null, drop constraint if exists seat_requests_session_id_from_id_key, drop constraint if exists seat_requests_state_check;
alter table public.seat_requests add column if not exists seat text, add column if not exists hold text, add column if not exists expires_at timestamptz;
update public.seat_requests set state = case state when 'asked' then 'expired' when 'yes' then 'accepted' when 'no' then 'declined' else 'cancelled' end where state in ('asked', 'yes', 'no', 'left');
alter table public.seat_requests alter column state set default 'pending', add constraint seat_requests_state_check check (state in ('pending', 'accepted', 'declined', 'cancelled', 'expired'));
create unique index if not exists one_hold_a_seat on public.seat_requests (hold) where state = 'pending' and hold is not null;
create unique index if not exists one_question_each on public.seat_requests (from_id) where state = 'pending';
alter table public.group_requests drop constraint if exists group_requests_state_check;
update public.group_requests set state = case state when 'asked' then 'pending' when 'yes' then 'accepted' else 'declined' end where state in ('asked', 'yes', 'no');
alter table public.group_requests add constraint group_requests_state_check check (state in ('pending', 'accepted', 'declined', 'cancelled', 'expired', 'invited', 'full', 'removed', 'back'));

/* ---------- getting up ---------- */
-- Everything about seats happens one at a time. This is always the first thing a function does, so two of them never wait for each other.
create or replace function private.one_at_a_time() returns void language sql security definer set search_path = '' as $$ select pg_advisory_xact_lock(4712) $$;
-- Whom somebody reads with, as far as the hall may know.
create or replace function private.with_me(who uuid) returns uuid language sql stable security definer set search_path = '' as $$
  select o.user_id from private.sitting m join private.sitting o on o.pair_id = m.pair_id and o.user_id <> m.user_id join public.user_preferences p on p.user_id = o.user_id
    where m.user_id = who and not p.hidden and not exists (select 1 from public.quiet_seats q where 'solo:' || q.seat_id = o.seat and q.closed) $$;
create or replace function private.show_with(who uuid) returns void language sql security definer set search_path = '' as $$
  update public.reading_sessions set guest_id = private.with_me(who) where user_id = who and guest_id is distinct from private.with_me(who);
  update public.quiet_seats set with_id = private.with_me(who) where reader_id = who and with_id is distinct from private.with_me(who) $$;
create or replace function private.part(p uuid) returns void language plpgsql security definer set search_path = '' as $$
declare l uuid[]; w uuid; begin select array_agg(user_id) into l from private.sitting where pair_id = p; delete from public.reading_pairs where id = p; foreach w in array coalesce(l, '{}') loop perform private.show_with(w); end loop; end $$;
-- What the hall sees of a long table's comic: nothing, while somebody at it hides theirs.
create or replace function private.face_group(g uuid) returns void language sql security definer set search_path = '' as $$
  update public.reading_groups r set comic_id = f.c, turned = f.t, updated_at = now() from (select case when h.shut then null else b.comic_id end c, case when h.shut then 0 else b.turned end t from public.group_books b,
    (select exists (select 1 from public.group_members m join public.user_preferences p on p.user_id = m.user_id where m.group_id = g and p.hush) shut) h where b.group_id = g) f where r.id = g and (r.comic_id, r.turned) is distinct from (f.c, f.t) $$;
-- After somebody has gone. The co-host takes over from the host, and the next one becomes co-host. Without a co-host it is whoever has sat there longest.
-- If host and co-host have both gone, reading together is over; the others keep their chairs, their own page and the talk at the table.
create or replace function private.mend_groups() returns void language plpgsql security definer set search_path = '' as $$
declare g public.reading_groups; h uuid; c uuid; all_gone boolean; l uuid[];
begin
  delete from public.reading_groups q where not exists (select 1 from public.group_members m where m.group_id = q.id);
  for g in select * from public.reading_groups order by table_id loop
    select array_agg(user_id order by joined_at, user_id) into l from public.group_members where group_id = g.id; all_gone := false; h := g.host_id; c := g.cohost_id;
    if h is null or not h = any (l) then
      if c = any (l) then h := c; c := (select u from unnest(l) with ordinality t(u, i) where u <> h order by i limit 1);
      else all_gone := c is not null; h := l[1]; c := case when all_gone then l[2] end; end if;
    elsif c is not null and (c = h or not c = any (l)) then c := (select u from unnest(l) with ordinality t(u, i) where u <> h order by i limit 1); end if;
    update public.reading_groups set host_id = h, cohost_id = c, lead_id = case when lead_id = any (l) and not all_gone then lead_id else h end, reading = reading and not all_gone, updated_at = now() where id = g.id
      and (host_id, cohost_id, lead_id, reading) is distinct from (h, c, case when lead_id = any (l) and not all_gone then lead_id else h end, reading and not all_gone);
    perform private.face_group(g.id);
  end loop;
end $$;
create or replace function private.note_request(g uuid, who uuid, s text, n text default null) returns void language sql security definer set search_path = '' as $$
  insert into public.group_requests (group_id, user_id, state, note) values (g, who, s, coalesce(n, '')) on conflict (group_id, user_id) do update set state = excluded.state, note = coalesce(n, public.group_requests.note), updated_at = clock_timestamp() $$;
-- Somebody gives up their seat, whichever kind it is. Whoever read with them goes on alone, in their own seat.
create or replace function private.get_up(who uuid, p_back boolean default false, p_mend boolean default true) returns void language plpgsql security definer set search_path = '' as $$
declare s private.sitting; g uuid;
begin
  delete from private.sitting where user_id = who returning * into s; if s.user_id is null then return; end if;
  if s.pair_id is not null then perform private.part(s.pair_id); end if;
  update public.seat_requests set state = 'cancelled' where state = 'pending' and (to_id = who or from_id = who and hold is null); -- the question was about this seat
  if s.seat like 'round:%' then delete from public.reading_sessions where user_id = who;
  elsif s.seat like 'solo:%' then delete from public.quiet_seats where 'solo:' || seat_id = s.seat;
  else delete from public.group_members where user_id = who returning group_id into g; if g is not null and p_back then perform private.note_request(g, who, 'back'); end if; if p_mend then perform private.mend_groups(); end if; end if;
end $$;
-- Whoever has fallen silent has left, whoever asked and went away does not ask any more, and no question waits for ever.
create or replace function private.sweep() returns void language plpgsql security definer set search_path = '' as $$
declare w uuid; n int := 0;
begin
  if not (exists (select 1 from private.sitting where seen_at < now() - interval '45 seconds') or exists (select 1 from public.seat_requests where state = 'pending') or exists (select 1 from public.group_requests where state in ('pending', 'accepted'))) then return; end if;
  for w in select user_id from private.sitting where seen_at < now() - interval '45 seconds' loop perform private.get_up(w, true, false); n := n + 1; end loop; if n > 0 then perform private.mend_groups(); end if; -- all of them first, then the tables
  update public.seat_requests r set state = 'expired' where state = 'pending' and expires_at <= clock_timestamp();
  update public.seat_requests r set state = 'cancelled' where state = 'pending' and hold is not null and not exists (select 1 from private.whereabouts a where a.user_id = r.from_id and a.seen_at > now() - interval '50 seconds');
  update public.group_requests set state = 'expired', updated_at = clock_timestamp() where state = 'pending' and updated_at < now() - interval '5 minutes' or state = 'accepted' and updated_at < now() - interval '10 minutes';
end $$;
create or replace function private.sweep_groups() returns void language sql security definer set search_path = '' as $$ select private.sweep() $$;
create or replace function private.sweep_quiet() returns void language sql security definer set search_path = '' as $$ select private.sweep() $$;
create or replace function private.rise_quiet(who uuid) returns void language plpgsql security definer set search_path = '' as $$ begin if exists (select 1 from private.sitting where user_id = who and seat like 'solo:%') then perform private.get_up(who); end if; end $$;
-- Is this seat free for me? One that is held for somebody who has just asked is not.
create or replace function private.is_free(p_seat text, me uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from private.sitting where seat = p_seat and user_id <> me) and not exists (select 1 from public.seat_requests where hold = p_seat and state = 'pending' and from_id <> me and expires_at > clock_timestamp()) $$;
-- Sit down. False if the seat is not free. Any other seat is given up in the same moment.
create or replace function private.take(who uuid, p_seat text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.sitting where user_id = who and seat = p_seat) then update private.sitting set seen_at = now() where user_id = who; return true; end if; -- already in it: nothing changes, not even whom I read with
  if not private.is_free(p_seat, who) then return false; end if; perform private.get_up(who);
  insert into private.sitting (user_id, seat) values (who, p_seat); update public.seat_requests set state = 'cancelled' where from_id = who and state = 'pending'; return true;
end $$;
-- Seats taken before this list existed.
do $$ begin
  insert into private.sitting (user_id, seat, session, seen_at) select user_id, 'round:' || table_id || ':' || chair, id, seen_at from public.reading_sessions on conflict do nothing;
  insert into private.sitting (user_id, seat, seen_at) select m.user_id, 'long:' || g.table_id || ':' || m.seat, m.seen_at from public.group_members m join public.reading_groups g on g.id = m.group_id on conflict do nothing;
  insert into private.sitting (user_id, seat, seen_at) select user_id, 'solo:' || seat_id, seen_at from private.quiet_readers on conflict do nothing;
end $$;
drop trigger if exists one_chair on public.reading_sessions; drop trigger if exists one_quiet_chair on public.reading_sessions; drop trigger if exists one_quiet_chair on public.group_members; -- the list does this now

/* ---------- how close two people are ---------- */
create or replace function private.spot_of(who uuid, out floor int, out x real, out z real) language sql stable security definer set search_path = '' as $$
  select f, px, pz from (select 0 f, s.x px, s.z pz, 0 o from private.sitting t join private.seats s on s.key = t.seat where t.user_id = who union all select w.floor, w.x, w.z, 1 from private.whereabouts w where w.user_id = who and w.seen_at > now() - interval '60 seconds') q order by o limit 1 $$;
-- 4.6 m is what the site asks for; the rest makes up for a step taken since the last word.
create or replace function private.close_to(m uuid, o uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.floor = q.floor and sqrt((p.x - q.x) ^ 2 + (p.z - q.z) ^ 2) <= 5.8 from private.spot_of(m) p, private.spot_of(o) q), false) $$;
create or replace function public.here(p_floor int, p_x real, p_z real) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); begin
  perform private.one_at_a_time(); insert into private.whereabouts (user_id, floor, x, z) values (me, least(greatest(p_floor, 0), 3), p_x, p_z) on conflict (user_id) do update set floor = excluded.floor, x = excluded.x, z = excluded.z, seen_at = now();
  delete from private.whereabouts where seen_at < now() - interval '10 minutes'; perform private.sweep(); end $$;
create or replace function public.leave_library() returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); begin perform private.one_at_a_time(); delete from private.whereabouts where user_id = me; perform private.get_up(me); update public.seat_requests set state = 'cancelled' where from_id = me and state = 'pending';
  update public.group_requests set state = 'cancelled', updated_at = clock_timestamp() where user_id = me and state in ('pending', 'accepted', 'invited'); end $$;
-- Which seat is mine, for a page that has lost sight of it.
create or replace function public.my_place() returns table (kind text, n int, chair int, session uuid) language sql stable security definer set search_path = '' as $$
  select s.kind, s.n::int, s.chair::int, t.session from private.sitting t join private.seats s on s.key = t.seat where t.user_id = (select auth.uid()) $$;

/* ---------- round tables: two chairs, each for anybody ---------- */
create or replace function private.show_round(who uuid, p_comic text, p_turned int, p_live boolean, p_paused boolean, p_chat boolean, p_mode text) returns public.reading_sessions language plpgsql security definer set search_path = '' as $$
declare p public.user_preferences; t private.sitting; s private.seats; r public.reading_sessions;
begin
  select * into t from private.sitting where user_id = who and seat like 'round:%'; if t.user_id is null then return null; end if; select * into s from private.seats where key = t.seat; select * into p from public.user_preferences where user_id = who;
  if p.hidden then -- the chair is still mine; only nobody is told
    delete from public.reading_sessions where user_id = who; r.id := t.session; r.table_id := s.n; r.chair := s.chair; r.user_id := who; r.turned := 0; r.live := false; r.paused := p_paused; r.chat := p_chat; r.mode := p_mode; r.status := p.status; r.hush := true; r.asks := p.asks; r.seats := p.seats; r.started_at := t.since; r.seen_at := now(); return r; end if;
  insert into public.reading_sessions as q (id, table_id, chair, user_id, guest_id, comic_id, turned, live, paused, chat, mode, status, hush, asks, seats, started_at)
    values (t.session, s.n, s.chair, who, private.with_me(who), case when p.hush then null else p_comic end, case when p.hush then 0 else p_turned end, p_live and not p.hush, p_paused, p_chat, p_mode, p.status, p.hush, p.asks, p.seats, t.since)
    on conflict (id) do update set guest_id = excluded.guest_id, comic_id = excluded.comic_id, turned = excluded.turned, live = excluded.live, paused = excluded.paused, chat = excluded.chat, mode = excluded.mode, status = excluded.status, hush = excluded.hush, asks = excluded.asks, seats = excluded.seats, seen_at = now() returning * into r; return r;
end $$;
drop function if exists public.take_seat(int, text, int, boolean, boolean, boolean, text);
create or replace function public.take_seat(p_table int, p_comic text, p_turned int, p_live boolean, p_paused boolean, p_chat boolean, p_mode text, p_chair int default null) returns public.reading_sessions language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); k text;
begin
  perform private.limit_to('seat', 20, interval '10 minutes'); perform private.one_at_a_time(); perform private.sweep();
  -- the chair asked for, else the other one at that table, else a table of one's own
  select s.key into k from private.seats s where s.kind = 'round' and private.is_free(s.key, me) order by (s.n = p_table and s.chair = coalesce(p_chair, 0)) desc, s.n = p_table desc, exists (select 1 from private.sitting q where q.seat = s.beside and q.user_id <> me), s.n, s.chair limit 1;
  if k is null then raise exception 'full'; end if; perform private.take(me, k); return private.show_round(me, p_comic, p_turned, p_live, p_paused, p_chat, p_mode);
end $$;
create or replace function public.update_seat(p_comic text, p_turned int, p_live boolean, p_paused boolean, p_chat boolean, p_mode text) returns public.reading_sessions language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); begin perform private.one_at_a_time(); update private.sitting set seen_at = now() where user_id = me and seat like 'round:%'; return private.show_round(me, p_comic, p_turned, p_live, p_paused, p_chat, p_mode); end $$;
create or replace function public.keep_seat() returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); ok boolean; begin perform private.one_at_a_time(); update private.sitting set seen_at = now() where user_id = me and seat like 'round:%'; ok := found; perform private.sweep(); return ok; end $$;
drop function if exists public.leave_seat();
create or replace function public.leave_seat(p_id uuid default null) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); begin perform private.one_at_a_time(); if exists (select 1 from private.sitting where user_id = me and seat like 'round:%' and session = coalesce(p_id, session)) then perform private.get_up(me); end if; end $$;

/* ---------- sofas, window seats, armchairs ---------- */
create or replace function private.show_quiet(p_seat int, me uuid, p_comic text, p_turned int, p_private boolean) returns boolean language plpgsql security definer set search_path = '' as $$
declare p public.user_preferences; shut boolean; c text; w uuid;
begin
  select * into p from public.user_preferences where user_id = me; shut := coalesce(p_private, false) or coalesce(p.hidden, false); select id into c from public.comics where id = p_comic and published and not shut and not coalesce(p.hush, false); w := case when shut then null else private.with_me(me) end;
  insert into public.quiet_seats as s (seat_id, closed, reader_id, with_id, comic_id, turned, started_at) values (p_seat, shut, case when shut then null else me end, w, c, case when c is null then 0 else least(greatest(coalesce(p_turned, 0), 0), 400) end, case when c is null then null else now() end)
    on conflict (seat_id) do update set closed = excluded.closed, reader_id = excluded.reader_id, with_id = excluded.with_id, comic_id = excluded.comic_id, turned = excluded.turned, started_at = case when s.comic_id = excluded.comic_id then s.started_at else excluded.started_at end, updated_at = now()
    where (s.closed, s.reader_id, s.with_id, s.comic_id, s.turned) is distinct from (excluded.closed, excluded.reader_id, excluded.with_id, excluded.comic_id, excluded.turned);
  perform private.show_with(o.user_id) from private.sitting m join private.sitting o on o.pair_id = m.pair_id and o.user_id <> me where m.user_id = me; return shut;
end $$;
create or replace function public.take_quiet(p_seat int, p_private boolean default false) returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user();
begin
  perform private.limit_to('quiet', 30, interval '10 minutes'); perform private.one_at_a_time(); perform private.sweep(); if not exists (select 1 from private.seats where key = 'solo:' || p_seat) then raise exception 'no_seat'; end if;
  if not private.take(me, 'solo:' || p_seat) then raise exception 'taken'; end if; return private.show_quiet(p_seat, me, null, 0, p_private);
end $$;
create or replace function public.keep_quiet(p_seat int, p_comic text default null, p_turned int default 0, p_private boolean default false) returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); begin perform private.one_at_a_time(); update private.sitting set seen_at = now() where user_id = me and seat = 'solo:' || p_seat; if not found then perform private.sweep(); return false; end if; perform private.show_quiet(p_seat, me, p_comic, p_turned, p_private); perform private.sweep(); return true; end $$;
drop function if exists public.leave_quiet();
create or replace function public.leave_quiet(p_seat int default null) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); begin perform private.one_at_a_time(); if exists (select 1 from private.sitting where user_id = me and seat like 'solo:%' and (p_seat is null or seat = 'solo:' || p_seat)) then perform private.get_up(me); end if; end $$;
create or replace function public.quiet_now() returns setof public.quiet_seats language plpgsql security definer set search_path = '' as $$ begin perform private.need_user(); perform private.one_at_a_time(); perform private.sweep(); return query select * from public.quiet_seats; end $$;

/* ---------- reading together ---------- */
drop function if exists public.ask_seat(uuid); drop function if exists public.answer_seat(uuid, boolean); drop function if exists public.part_seat(uuid);
-- Ask somebody who sits to read together: standing beside them with a free seat next to theirs, or already sitting in that seat. Says 'asked', or why not.
create or replace function public.ask_pair(p_to uuid) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); mine private.sitting; yours private.sitting; p public.user_preferences; b text; k text;
begin
  if me = p_to then return 'no'; end if; perform private.limit_to('ask_pair', 12, interval '10 minutes'); perform private.one_at_a_time(); perform private.sweep();
  select * into yours from private.sitting where user_id = p_to; if yours.user_id is null then return 'gone'; end if; select * into mine from private.sitting where user_id = me;
  if yours.seat like 'long:%' or mine.seat like 'long:%' then return 'group'; end if; if (select hidden from public.user_preferences where user_id = me) then return 'hidden'; end if;
  if mine.pair_id is not null then return 'busy_me'; end if; if yours.pair_id is not null then return 'busy'; end if;
  select * into p from public.user_preferences where user_id = p_to; if p.status in ('quiet', 'away') or not p.seats or p.hidden or private.walled(me, p_to) or exists (select 1 from public.quiet_seats where 'solo:' || seat_id = yours.seat and closed) then return 'no'; end if; -- not told why
  if not private.close_to(me, p_to) then return 'far'; end if; select beside into b from private.seats where key = yours.seat; if b is null then return 'none'; end if;
  if mine.user_id is not null and mine.seat <> b then return 'stand'; end if;
  if exists (select 1 from public.seat_requests where from_id = me and to_id = p_to and state = 'pending') then return 'asked'; end if;
  if mine.user_id is null then if exists (select 1 from private.sitting where seat = b) then return 'taken'; end if; if not private.is_free(b, me) then return 'held'; end if; k := b; end if;
  update public.seat_requests set state = 'cancelled' where from_id = me and state = 'pending'; insert into public.seat_requests (from_id, to_id, seat, hold, expires_at) values (me, p_to, yours.seat, k, clock_timestamp() + interval '90 seconds'); return 'asked';
end $$;
create or replace function public.cancel_pair() returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); begin perform private.one_at_a_time(); update public.seat_requests set state = 'cancelled' where from_id = me and state = 'pending'; end $$;
-- Yes or no. With a yes, the one who asked sits down in the seat that was held, and both have the same comic from that moment. All or nothing.
create or replace function public.answer_pair(p_id uuid, p_yes boolean, p_comic text default null, p_turned int default 0) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); r public.seat_requests; mine private.sitting; theirs private.sitting; s private.seats; c text; q uuid; l public.reading_sessions;
begin
  perform private.one_at_a_time(); perform private.sweep(); select * into r from public.seat_requests where id = p_id and to_id = me; if r.id is null or r.state <> 'pending' then return 'gone'; end if;
  if not p_yes then update public.seat_requests set state = 'declined' where id = r.id; return 'no'; end if;
  select * into mine from private.sitting where user_id = me; select * into theirs from private.sitting where user_id = r.from_id;
  if mine.seat is distinct from r.seat or mine.pair_id is not null or theirs.pair_id is not null or theirs.seat like 'long:%' or private.walled(me, r.from_id) or r.hold is null and theirs.seat is distinct from (select beside from private.seats where key = mine.seat) then update public.seat_requests set state = 'cancelled' where id = r.id; return 'gone'; end if;
  if r.hold is not null and theirs.seat is distinct from r.hold then if not private.is_free(r.hold, r.from_id) then update public.seat_requests set state = 'cancelled' where id = r.id; return 'taken'; end if; end if;
  update public.seat_requests set state = 'accepted' where id = r.id; if r.hold is not null and theirs.seat is distinct from r.hold then perform private.take(r.from_id, r.hold); end if;
  select id into c from public.comics where id = p_comic and published; select * into s from private.seats where key = coalesce(r.hold, theirs.seat);
  insert into public.reading_pairs (a, b, comic_id, turned, turned_by) values (me, r.from_id, c, case when c is null then 0 else least(greatest(coalesce(p_turned, 0), 0), 400) end, me) returning id into q; update private.sitting set pair_id = q where user_id in (me, r.from_id);
  if r.hold is not null then if s.kind = 'round' then select * into l from public.reading_sessions where user_id = me; perform private.show_round(r.from_id, c, 0, coalesce(l.live, false), false, coalesce(l.chat, false), 'silent'); else perform private.show_quiet(s.n, r.from_id, c, 0, false); end if; end if;
  perform private.show_with(me); perform private.show_with(r.from_id);
  update public.group_requests set state = 'cancelled', updated_at = clock_timestamp() where user_id in (me, r.from_id) and state in ('pending', 'accepted', 'invited'); return 'yes'; -- one way of reading at a time
end $$;
-- Either of the two turns the page. Whoever is first wins; the other is handed the page as it now is.
create or replace function public.turn_pair(p_version int, p_turned int, p_comic text default null) returns public.reading_pairs language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); r public.reading_pairs; k uuid := (select pair_id from private.sitting where user_id = auth.uid()); c text;
begin
  if k is null then raise exception 'no_pair'; end if; if p_comic is not null then select id into c from public.comics where id = p_comic and published; if c is null then raise exception 'no_comic'; end if; end if;
  update public.reading_pairs set comic_id = coalesce(c, comic_id), turned = least(greatest(p_turned, 0), 400), version = version + 1, turned_by = me, updated_at = now() where id = k and version = p_version returning * into r;
  if r.id is null then select * into r from public.reading_pairs where id = k; end if; return r;
end $$;

/* ---------- long tables ---------- */
create or replace function private.chairs(g uuid, me uuid) returns int language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.group_members where group_id = g)::int + (select count(*) from public.group_requests r where r.group_id = g and r.state = 'accepted' and r.user_id is distinct from me and r.updated_at > now() - interval '90 seconds')::int $$;
create or replace function private.need_host() returns public.reading_groups language plpgsql security definer set search_path = '' as $$
declare g public.reading_groups; begin perform private.one_at_a_time(); select * into g from public.reading_groups where id = private.my_group() and host_id = private.need_user() for update; if g.id is null then raise exception 'not_host'; end if; return g; end $$;
create or replace function private.reads_with_one(who uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from private.sitting where user_id = who and pair_id is not null) $$;
create or replace function public.join_group(p_table int, p_seat int default null) returns public.group_members language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); g public.reading_groups; m public.group_members; n int; s int; r public.group_requests;
begin
  perform private.limit_to('group', 20, interval '10 minutes'); perform private.one_at_a_time(); if (select hidden from public.user_preferences where user_id = me) then raise exception 'hidden'; end if; perform private.sweep();
  select seats into n from public.group_tables where id = p_table; if n is null then raise exception 'no_table'; end if; select * into g from public.reading_groups where table_id = p_table;
  select * into m from public.group_members where user_id = me; if m.group_id = g.id then update private.sitting set seen_at = now() where user_id = me; return m; end if;
  if private.reads_with_one(me) then raise exception 'together'; end if;
  if g.id is not null then -- nobody sits down at somebody's table without the host's yes, open or not
    if exists (select 1 from public.group_members q where q.group_id = g.id and private.walled(me, q.user_id)) then raise exception 'closed'; end if; if private.chairs(g.id, me) >= n then raise exception 'full'; end if;
    select * into r from public.group_requests where group_id = g.id and user_id = me; if not coalesce(r.state in ('accepted', 'invited') or r.state = 'back' and r.updated_at > now() - interval '10 minutes', false) then raise exception 'ask'; end if;
  end if;
  perform private.get_up(me); if g.id is null then insert into public.reading_groups (table_id, lead_id, host_id) values (p_table, me, me) returning * into g; insert into public.group_books (group_id) values (g.id); end if;
  select q into s from generate_series(0, n - 1) q where private.is_free('long:' || p_table || ':' || q, me) order by (q = coalesce(p_seat, -1)) desc, q limit 1; if s is null or not private.take(me, 'long:' || p_table || ':' || s) then raise exception 'full'; end if;
  insert into public.group_members (group_id, user_id, seat) values (g.id, me, s) returning * into m; delete from public.group_requests where user_id = me and state not in ('removed');
  if (select count(*) from public.group_members where group_id = g.id) >= n then update public.group_requests set state = 'full', updated_at = clock_timestamp() where group_id = g.id and state = 'pending'; end if; perform private.mend_groups(); return m;
end $$;
drop function if exists public.leave_group(boolean); drop function if exists public.leave_group();
create or replace function public.leave_group(p_back boolean default false, p_group uuid default null) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); begin perform private.one_at_a_time(); if exists (select 1 from public.group_members where user_id = me and group_id = coalesce(p_group, group_id)) then perform private.get_up(me, p_back); end if; end $$;
create or replace function public.keep_group(p_turned int default null, p_open boolean default null) returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); ok boolean; h boolean; t int; o boolean;
begin
  perform private.one_at_a_time(); update private.sitting set seen_at = now() where user_id = me and seat like 'long:%'; ok := found; select hush into h from public.user_preferences where user_id = me; t := case when h then 0 else least(greatest(p_turned, 0), 400) end; o := case when h then false else p_open end;
  if p_turned is not null or h then update public.group_members set turned = coalesce(t, turned), open = coalesce(o, open) where user_id = me and (turned, open) is distinct from (coalesce(t, turned), coalesce(o, open)); end if; perform private.sweep(); return ok;
end $$;
create or replace function public.ask_group(p_table int, p_note text default '') returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); g public.reading_groups; r public.group_requests;
begin
  perform private.one_at_a_time(); if (select hidden from public.user_preferences where user_id = me) then raise exception 'hidden'; end if; perform private.sweep(); if private.reads_with_one(me) then raise exception 'together'; end if; select * into g from public.reading_groups where table_id = p_table; if g.id is null then return 'open'; end if;
  if exists (select 1 from public.group_members q where q.group_id = g.id and private.walled(me, q.user_id)) then raise exception 'closed'; end if; if private.chairs(g.id, me) >= (select seats from public.group_tables where id = p_table) then raise exception 'full'; end if;
  select * into r from public.group_requests where group_id = g.id and user_id = me; if r.state in ('accepted', 'invited') or r.state = 'back' and r.updated_at > now() - interval '10 minutes' then return 'open'; end if; if r.state = 'pending' then return 'asked'; end if;
  if (select status in ('quiet', 'away') from public.user_preferences where user_id = g.host_id) then raise exception 'quiet'; end if; if r.state = 'declined' and r.updated_at > now() - interval '3 minutes' then raise exception 'declined'; end if; -- a no is a no, at least for a while
  perform private.limit_to('group_ask', 8, interval '10 minutes'); perform private.note_request(g.id, me, 'pending', left(btrim(coalesce(p_note, '')), 140)); return 'asked';
end $$;
create or replace function public.drop_request(p_group uuid default null) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); begin perform private.one_at_a_time(); update public.group_requests set state = 'cancelled', updated_at = clock_timestamp() where user_id = me and state in ('pending', 'invited', 'accepted') and (p_group is null or group_id = p_group); end $$;
create or replace function public.answer_group(p_user uuid, p_yes boolean) returns boolean language plpgsql security definer set search_path = '' as $$
declare g public.reading_groups := private.need_host(); begin perform private.sweep(); if not exists (select 1 from public.group_requests where group_id = g.id and user_id = p_user and state = 'pending') then return false; end if;
  if p_yes and private.chairs(g.id, p_user) >= (select seats from public.group_tables where id = g.table_id) then raise exception 'full'; end if; perform private.note_request(g.id, p_user, case when p_yes then 'accepted' else 'declined' end); return true; end $$;
create or replace function public.invite_group(p_user uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare g public.reading_groups; p public.user_preferences; begin perform private.limit_to('group_invite', 12, interval '10 minutes'); g := private.need_host(); select * into p from public.user_preferences where user_id = p_user;
  if p.user_id is null or p.hidden or not p.seats or p.status in ('quiet', 'away') or private.reads_with_one(p_user) or exists (select 1 from public.group_members m where m.group_id = g.id and (m.user_id = p_user or private.walled(p_user, m.user_id))) then return false; end if; -- not told why
  if private.chairs(g.id, p_user) >= (select seats from public.group_tables where id = g.table_id) then raise exception 'full'; end if; perform private.note_request(g.id, p_user, 'invited', ''); return true; end $$;
create or replace function public.remove_member(p_user uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare g public.reading_groups := private.need_host(); begin if p_user = g.host_id or not exists (select 1 from public.group_members where group_id = g.id and user_id = p_user) then return false; end if; perform private.note_request(g.id, p_user, 'removed', ''); perform private.get_up(p_user); return true; end $$;
create or replace function public.cohost_group(p_user uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare g public.reading_groups := private.need_host(); begin if p_user is not null and (p_user = g.host_id or not exists (select 1 from public.group_members where group_id = g.id and user_id = p_user)) then return false; end if; update public.reading_groups set cohost_id = p_user, updated_at = now() where id = g.id; return true; end $$;
create or replace function public.host_group(p_to uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare g public.reading_groups := private.need_host(); begin if p_to = g.host_id or not exists (select 1 from public.group_members where group_id = g.id and user_id = p_to) then return false; end if; update public.reading_groups set host_id = p_to, cohost_id = nullif(cohost_id, p_to), updated_at = now() where id = g.id; return true; end $$;
create or replace function public.open_group(p_open boolean) returns boolean language plpgsql security definer set search_path = '' as $$
declare g public.reading_groups := private.need_host(); begin update public.reading_groups set open = p_open, updated_at = now() where id = g.id; return true; end $$;
create or replace function public.close_group() returns boolean language plpgsql security definer set search_path = '' as $$
declare g public.reading_groups := private.need_host(); begin delete from private.sitting where user_id in (select user_id from public.group_members where group_id = g.id); delete from public.reading_groups where id = g.id; return true; end $$;
create or replace function public.start_group(p_comic text) returns public.reading_groups language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); g public.reading_groups;
begin
  perform private.limit_to('group_start', 12, interval '10 minutes'); perform private.one_at_a_time(); if not exists (select 1 from public.comics where id = p_comic and published) then raise exception 'no_comic'; end if;
  select * into g from public.reading_groups where id = private.my_group(); if g.id is null then raise exception 'no_seat'; end if; if g.reading and me not in (g.lead_id, g.host_id) then raise exception 'reading'; end if; -- nobody takes the book out of the others' hands
  update public.group_members set turned = 0, open = false where group_id = g.id; insert into public.group_books (group_id, comic_id) values (g.id, p_comic) on conflict (group_id) do update set comic_id = excluded.comic_id, turned = 0, updated_at = now();
  update public.reading_groups set reading = true, lead_id = me, turned = 0, started_at = now(), updated_at = now() where id = g.id; perform private.face_group(g.id); select * into g from public.reading_groups where id = g.id; g.comic_id := p_comic; return g;
end $$;
create or replace function public.turn_group(p_turned int) returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); g uuid;
begin perform private.one_at_a_time(); select id into g from public.reading_groups where id = private.my_group() and lead_id = me and reading; if g is null then return false; end if; update public.group_books set turned = least(greatest(p_turned, 0), 400), updated_at = now() where group_id = g; perform private.face_group(g); return true; end $$;
create or replace function public.lead_group(p_to uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin perform private.one_at_a_time(); update public.reading_groups g set lead_id = p_to, updated_at = now() where g.id = private.my_group() and private.need_user() in (g.lead_id, g.host_id) and exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = p_to); return found; end $$;
create or replace function public.end_group() returns boolean language plpgsql security definer set search_path = '' as $$
begin perform private.one_at_a_time(); update public.reading_groups set reading = false, updated_at = now() where id = private.my_group() and host_id = private.need_user() and reading; return found; end $$;

/* ---------- saying hello: walk up to somebody first; words are welcome but not needed ---------- */
create or replace function public.say_hello(p_to uuid, p_id uuid, p_text text) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); p public.user_preferences; c public.conversations; body text := left(btrim(coalesce(p_text, '')), 140);
begin
  if me = p_to then return 'no'; end if; perform private.limit_to('hello', 10, interval '10 minutes');
  select * into p from public.user_preferences where user_id = p_to; if p.user_id is null then return 'gone'; end if; if private.walled(me, p_to) then return 'no'; end if;
  perform pg_advisory_xact_lock(hashtextextended(least(me, p_to)::text || greatest(me, p_to)::text, 0));
  -- left lying for half a day, it is over; a hello that nobody answered, after an hour
  update public.conversations set state = 'ended' where a = least(me, p_to) and b = greatest(me, p_to) and (state in ('asked', 'open') and updated_at < now() - interval '12 hours' or state = 'asked' and updated_at < now() - interval '1 hour'); c := private.my_talk(p_to);
  if c.state = 'open' or c.state = 'asked' and c.asked_by = p_to then if body <> '' then insert into public.messages (id, conversation_id, sender_id, body) values (p_id, c.id, me, body); end if; update public.conversations set state = 'open', updated_at = now() where id = c.id; return 'open'; end if;
  if not p.asks or p.status = 'away' then return 'no'; end if; if c.state = 'declined' and c.asked_by = me and c.updated_at > now() - interval '1 hour' then return 'no'; end if;
  if c.id is null or c.state <> 'asked' then if p.hidden or not private.close_to(me, p_to) then return 'far'; end if; insert into public.conversations (a, b, asked_by) values (least(me, p_to), greatest(me, p_to), me) returning * into c; end if;
  if body <> '' and (select count(*) from public.messages where conversation_id = c.id and sender_id = me) < 3 then insert into public.messages (id, conversation_id, sender_id, body) values (p_id, c.id, me, body); end if; return 'asked';
end $$;

/* ---------- privacy, kept by the database itself ---------- */
-- A choice counts at once, everywhere, whatever the page does next. It never touches the seat.
create or replace function private.privacy_changed() returns trigger language plpgsql security definer set search_path = '' as $$
declare me uuid := new.user_id;
begin
  if (new.status, new.hush, new.hidden, new.asks, new.seats) is not distinct from (old.status, old.hush, old.hidden, old.asks, old.seats) then return null; end if; perform private.one_at_a_time();
  if new.hidden then delete from public.reading_sessions where user_id = me; update public.quiet_seats set closed = true, reader_id = null, with_id = null, comic_id = null, started_at = null, turned = 0 where reader_id = me; end if;
  update public.reading_sessions set status = new.status, asks = new.asks, seats = new.seats, hush = new.hush, comic_id = case when new.hush then null else comic_id end, turned = case when new.hush then 0 else turned end, live = live and not new.hush where user_id = me;
  if new.hush then update public.quiet_seats set comic_id = null, started_at = null, turned = 0 where reader_id = me; update public.group_members set turned = 0, open = false where user_id = me; end if; perform private.face_group(group_id) from public.group_members where user_id = me;
  if new.hidden or not new.seats or new.status in ('quiet', 'away') then update public.seat_requests set state = 'declined' where to_id = me and state = 'pending'; end if;
  perform private.show_with(o.user_id) from private.sitting m join private.sitting o on o.pair_id = m.pair_id and o.user_id <> me where m.user_id = me; return null;
end $$;
drop trigger if exists privacy_changed on public.user_preferences; create trigger privacy_changed after update on public.user_preferences for each row execute function private.privacy_changed();
-- A block ends what the two have with each other, and nothing else. Both keep their seats, and a table they share goes on.
create or replace function private.blocked_now() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.one_at_a_time(); perform private.part(m.pair_id) from private.sitting m join private.sitting o on o.pair_id = m.pair_id where m.user_id = new.blocker and o.user_id = new.blocked;
  update public.seat_requests set state = 'cancelled' where state = 'pending' and (from_id = new.blocker and to_id = new.blocked or from_id = new.blocked and to_id = new.blocker);
  update public.conversations set state = 'ended', updated_at = now() where a = least(new.blocker, new.blocked) and b = greatest(new.blocker, new.blocked) and state in ('asked', 'open'); return null;
end $$;
drop trigger if exists blocked_now on public.blocks; create trigger blocked_now after insert on public.blocks for each row execute function private.blocked_now();

/* ---------- who may read what ---------- */
alter table public.reading_pairs enable row level security; alter table public.group_books enable row level security; revoke all on public.reading_pairs, public.group_books from anon, authenticated; grant select on public.reading_pairs, public.group_books to authenticated;
drop policy if exists "the two of us" on public.reading_pairs; create policy "the two of us" on public.reading_pairs for select to authenticated using ((select auth.uid()) in (a, b));
drop policy if exists "the comic at my table" on public.group_books; create policy "the comic at my table" on public.group_books for select to authenticated using (group_id = (select private.my_group()));
do $$ declare f record; t text; begin
  for f in select p.oid::regprocedure::text sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('here', 'leave_library', 'my_place', 'take_seat', 'update_seat', 'keep_seat', 'leave_seat', 'take_quiet', 'keep_quiet', 'leave_quiet', 'quiet_now', 'ask_pair', 'cancel_pair', 'answer_pair', 'turn_pair', 'join_group', 'leave_group', 'keep_group', 'ask_group', 'drop_request', 'answer_group', 'invite_group', 'remove_member', 'cohost_group', 'host_group', 'open_group', 'close_group', 'start_group', 'turn_group', 'lead_group', 'end_group', 'say_hello')
    loop execute format('revoke execute on function %s from public, anon', f.sig); execute format('grant execute on function %s to authenticated', f.sig); end loop;
  for f in select p.oid::regprocedure::text sig from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname in ('one_at_a_time', 'with_me', 'show_with', 'part', 'face_group', 'mend_groups', 'note_request', 'get_up', 'sweep', 'sweep_groups', 'sweep_quiet', 'rise_quiet', 'is_free', 'take', 'spot_of', 'close_to', 'show_round', 'show_quiet', 'chairs', 'need_host', 'reads_with_one', 'privacy_changed', 'blocked_now')
    loop execute format('revoke execute on function %s from public, anon, authenticated', f.sig); end loop;
  foreach t in array array['reading_pairs', 'group_books'] loop if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then execute format('alter publication supabase_realtime add table public.%I', t); end if; end loop;
end $$;
notify pgrst, 'reload schema';
commit;
select 'Update 7 is in place' as result, (select count(*) from private.seats) as seats;
