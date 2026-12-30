-- The whole database in one go. Run once on an empty project.
begin;
-- The Comic Library: tables.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 24),
  avatar smallint not null default 5 check (avatar between 0 and 5),
  bio text not null default '' check (char_length(bio) <= 120),
  created_at timestamptz not null default now()
);
create table public.admins (user_id uuid primary key references auth.users (id) on delete cascade);
create table public.user_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  status text not null default 'chat' check (status in ('chat', 'quiet', 'away')),
  hush boolean not null default false,
  hidden boolean not null default false,
  asks boolean not null default true,
  seats boolean not null default true,
  updated_at timestamptz not null default now()
);
create table public.blocks (
  blocker uuid not null references public.profiles (id) on delete cascade,
  blocked uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked), check (blocker <> blocked)
);
create table public.creator_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  pen text not null check (char_length(btrim(pen)) between 1 and 40),
  bio text not null default '' check (char_length(bio) <= 240),
  created_at timestamptz not null default now()
);

-- Comics on the shelves. The library's own are drawn by the site itself, so they have no page files.
create table public.comics (
  id text primary key check (id ~ '^[a-z0-9-]{1,64}$'),
  source text not null default 'library' check (source in ('library', 'creator')),
  creator_id uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  author text not null default '',
  description text not null default '' check (char_length(description) <= 600),
  department text not null default '', format text not null default '', language text not null default '', age text not null default '',
  cover_path text,
  page_count smallint not null default 0,
  published boolean not null default true,
  published_at timestamptz not null default now()
);
create index comics_creator on public.comics (creator_id) where creator_id is not null;
create table public.comic_chapters (
  id bigint generated always as identity primary key,
  comic_id text not null references public.comics (id) on delete cascade,
  n smallint not null, title text not null default '' check (char_length(title) <= 80),
  unique (comic_id, n)
);
create table public.comic_pages (
  id bigint generated always as identity primary key,
  comic_id text not null references public.comics (id) on delete cascade,
  chapter_id bigint not null references public.comic_chapters (id) on delete cascade,
  n smallint not null, path text not null,
  unique (comic_id, n)
);
create index comic_pages_path on public.comic_pages (path);
create index comic_pages_chapter on public.comic_pages (chapter_id);

-- A creator's working copy, and the library's answer to it.
create table public.comic_submissions (
  id text primary key check (id ~ '^[a-z0-9-]{1,64}$'),
  creator_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null default '' check (char_length(title) <= 80),
  description text not null default '' check (char_length(description) <= 400),
  department text not null default '' check (char_length(department) <= 40),
  format text not null default '' check (char_length(format) <= 40),
  language text not null default '' check (char_length(language) <= 40),
  age text not null default '' check (char_length(age) <= 20),
  cover_path text not null default '',
  pages jsonb not null default '[]' check (jsonb_typeof(pages) = 'array' and jsonb_array_length(pages) <= 60),
  chapters jsonb not null default '[]' check (jsonb_typeof(chapters) = 'array' and jsonb_array_length(chapters) <= 60),
  status text not null default 'draft' check (status in ('draft', 'submitted', 'changes', 'published')),
  note text not null default '' check (char_length(note) <= 600),
  updated_at timestamptz not null default now(), sent_at timestamptz, decided_at timestamptz
);
create index submissions_creator on public.comic_submissions (creator_id);
create index submissions_waiting on public.comic_submissions (sent_at) where status = 'submitted';
create table public.submission_decisions (
  id bigint generated always as identity primary key,
  submission_id text not null references public.comic_submissions (id) on delete cascade,
  decided_by uuid references public.profiles (id) on delete set null,
  status text not null, note text not null default '', created_at timestamptz not null default now()
);
create index decisions_submission on public.submission_decisions (submission_id);

-- Readers' handwritten notes on a comic.
create table public.reviews (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  comic_id text not null references public.comics (id) on delete cascade,
  stars smallint not null default 0 check (stars between 0 and 5),
  title text not null default '' check (char_length(title) <= 48),
  body text not null check (char_length(btrim(body)) between 1 and 320),
  updated_at timestamptz not null default now(),
  primary key (user_id, comic_id)
);
create index reviews_comic on public.reviews (comic_id);
create table public.reading_progress (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  comic_id text not null references public.comics (id) on delete cascade,
  page smallint not null check (page >= 0), pages smallint not null check (pages between 1 and 200),
  updated_at timestamptz not null default now(),
  primary key (user_id, comic_id), check (page <= pages)
);
create index progress_comic on public.reading_progress (comic_id);

create table public.reading_tables (id smallint primary key, name text not null, floor smallint not null default 0);
-- One row while somebody sits at a table. Kept alive by a heartbeat; stale rows are swept away.
create table public.reading_sessions (
  id uuid primary key default gen_random_uuid(),
  table_id smallint not null references public.reading_tables (id),
  user_id uuid not null references public.profiles (id) on delete cascade,
  guest_id uuid references public.profiles (id) on delete set null,
  comic_id text references public.comics (id) on delete set null, -- empty when the reader keeps it private
  turned smallint not null default 0 check (turned between 0 and 7),
  live boolean not null default true, paused boolean not null default false, chat boolean not null default true,
  mode text not null default 'silent' check (mode in ('silent', 'video')),
  status text not null default 'chat' check (status in ('chat', 'quiet', 'away')),
  hush boolean not null default false, asks boolean not null default true, seats boolean not null default true,
  started_at timestamptz not null default now(), seen_at timestamptz not null default now(),
  constraint one_reader_a_table unique (table_id), constraint one_table_a_reader unique (user_id)
);
create index sessions_guest on public.reading_sessions (guest_id) where guest_id is not null;
create table public.seat_requests (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.reading_sessions (id) on delete cascade,
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid not null references public.profiles (id) on delete cascade,
  state text not null default 'asked' check (state in ('asked', 'yes', 'no', 'left')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (session_id, from_id)
);
create index seat_requests_from on public.seat_requests (from_id);
create index seat_requests_to on public.seat_requests (to_id);

-- Private conversations: nothing opens until the other reader says yes.
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  a uuid not null references public.profiles (id) on delete cascade,
  b uuid not null references public.profiles (id) on delete cascade,
  asked_by uuid not null references public.profiles (id) on delete cascade,
  state text not null default 'asked' check (state in ('asked', 'open', 'declined', 'ended')),
  read_a timestamptz not null default now(), read_b timestamptz not null default now(),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (a < b), unique (a, b)
);
create index conversations_b on public.conversations (b);
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 280),
  reaction text check (reaction in ('heart', 'star', 'laugh', 'gasp')),
  created_at timestamptz not null default clock_timestamp()
);
create index messages_conversation on public.messages (conversation_id, created_at desc);
create index messages_sender on public.messages (sender_id);
-- Notes passed around a public reading table.
create table public.room_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.reading_sessions (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  sender_name text not null, body text not null check (char_length(btrim(body)) between 1 and 140),
  created_at timestamptz not null default clock_timestamp()
);
create index room_messages_session on public.room_messages (session_id, created_at desc);
create index room_messages_sender on public.room_messages (sender_id);

create table public.menu_items (
  id text primary key, name text not null, note text not null default '', category text not null default 'Coffee',
  available boolean not null default true, sort smallint not null default 0
);
create sequence private.order_no start 1001;
create table public.coffee_orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  user_id uuid not null references public.profiles (id) on delete cascade,
  instructions text not null default '' check (char_length(instructions) <= 240),
  status text not null default 'received' check (status in ('received', 'preparing', 'ready', 'completed', 'cancelled')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index orders_user on public.coffee_orders (user_id, created_at desc);
create index orders_open on public.coffee_orders (created_at) where status in ('received', 'preparing', 'ready');
create table public.coffee_order_items (
  order_id uuid not null references public.coffee_orders (id) on delete cascade,
  item_id text not null references public.menu_items (id), name text not null,
  quantity smallint not null check (quantity between 1 and 20), primary key (order_id, item_id)
);
create index order_items_item on public.coffee_order_items (item_id);

create table private.hits (user_id uuid not null, kind text not null, at timestamptz not null default clock_timestamp());
create index hits_recent on private.hits (user_id, kind, at);
-- Everything that needs more than "this row is mine" goes through a function that checks it.
create function private.limit_to(k text, most int, during interval) returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from private.hits where user_id = auth.uid() and kind = k and at < clock_timestamp() - during;
  if (select count(*) from private.hits where user_id = auth.uid() and kind = k) >= most then raise exception 'slow_down' using errcode = 'P0001', hint = 'Too many at once. Wait a little and try again.'; end if;
  insert into private.hits (user_id, kind) values (auth.uid(), k);
end $$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.admins where user_id = (select auth.uid())) $$;
create function public.is_creator() returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.creator_profiles where user_id = (select auth.uid())) $$;
-- A guest walks in without an account; a member has signed up.
create function public.is_member() returns boolean language sql stable set search_path = '' as $$ select (select auth.uid()) is not null and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false $$;
create function private.need_user() returns uuid language plpgsql stable set search_path = '' as $$ begin if auth.uid() is null then raise exception 'sign_in' using errcode = '42501'; end if; return auth.uid(); end $$;
create function private.walled(x uuid, y uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.blocks where (blocker = x and blocked = y) or (blocker = y and blocked = x)) $$;

create function private.new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name, avatar) values (new.id, left(coalesce(new.raw_user_meta_data ->> 'name', ''), 24), floor(random() * 6)) on conflict do nothing;
  insert into public.user_preferences (user_id) values (new.id) on conflict do nothing; return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.new_user();
create function private.touch() returns trigger language plpgsql set search_path = '' as $$ begin new.updated_at := now(); return new; end $$;
create trigger touch before update on public.user_preferences for each row execute function private.touch();
create trigger touch before insert or update on public.reviews for each row execute function private.touch();
create trigger touch before insert or update on public.reading_progress for each row execute function private.touch();
create trigger touch before update on public.coffee_orders for each row execute function private.touch();
create trigger touch before update on public.seat_requests for each row execute function private.touch();

/* ---------- reading tables ---------- */
create function private.sweep() returns void language sql security definer set search_path = '' as $$ delete from public.reading_sessions where seen_at < now() - interval '75 seconds' $$;
create function public.take_seat(p_table int, p_comic text, p_turned int, p_live boolean, p_paused boolean, p_chat boolean, p_mode text) returns public.reading_sessions language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); p public.user_preferences; s public.reading_sessions; t int;
begin
  perform private.limit_to('seat', 20, interval '10 minutes'); perform private.sweep(); select * into p from public.user_preferences where user_id = me;
  if p.hidden then raise exception 'hidden'; end if; delete from public.reading_sessions where user_id = me; perform pg_advisory_xact_lock(4711); -- one chair, one person
  t := p_table; if exists (select 1 from public.reading_sessions where table_id = t) then select r.id into t from public.reading_tables r where not exists (select 1 from public.reading_sessions q where q.table_id = r.id) order by r.id limit 1; end if;
  if t is null then raise exception 'full'; end if;
  insert into public.reading_sessions (table_id, user_id, comic_id, turned, live, paused, chat, mode, status, hush, asks, seats)
  values (t, me, case when p.hush then null else p_comic end, case when p.hush then 0 else p_turned end, p_live and not p.hush, p_paused, p_chat, p_mode, p.status, p.hush, p.asks, p.seats) returning * into s; return s;
end $$;
create function public.update_seat(p_comic text, p_turned int, p_live boolean, p_paused boolean, p_chat boolean, p_mode text) returns public.reading_sessions language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); p public.user_preferences; s public.reading_sessions;
begin
  select * into p from public.user_preferences where user_id = me;
  update public.reading_sessions set comic_id = case when p.hush then null else p_comic end, turned = case when p.hush then 0 else p_turned end, live = p_live and not p.hush, paused = p_paused, chat = p_chat, mode = p_mode, status = p.status, hush = p.hush, asks = p.asks, seats = p.seats, seen_at = now() where user_id = me returning * into s; return s;
end $$;
create function public.keep_seat() returns boolean language plpgsql security definer set search_path = '' as $$ begin perform private.sweep(); update public.reading_sessions set seen_at = now() where user_id = private.need_user(); return found; end $$;
create function public.leave_seat() returns void language sql security definer set search_path = '' as $$ delete from public.reading_sessions where user_id = auth.uid() $$;
create function public.ask_seat(p_to uuid) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); s public.reading_sessions;
begin
  perform private.limit_to('ask_seat', 12, interval '10 minutes'); perform private.sweep(); select * into s from public.reading_sessions where user_id = p_to;
  if s.id is null then return 'gone'; end if; if me = p_to or s.guest_id is not null or not s.seats or s.status = 'away' or private.walled(me, p_to) then return 'no'; end if;
  insert into public.seat_requests (session_id, from_id, to_id) values (s.id, me, p_to) on conflict (session_id, from_id) do update set state = 'asked'; return 'asked';
end $$;
create function public.answer_seat(p_from uuid, p_yes boolean) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); s public.reading_sessions; r public.seat_requests;
begin
  select * into s from public.reading_sessions where user_id = me for update; if s.id is null then return 'gone'; end if;
  select * into r from public.seat_requests where session_id = s.id and from_id = p_from and state = 'asked'; if r.id is null then return 'gone'; end if;
  if p_yes and s.guest_id is null then update public.reading_sessions set guest_id = p_from where id = s.id; update public.seat_requests set state = 'yes' where id = r.id; perform private.open_talk(p_from, me); return 'yes'; end if;
  update public.seat_requests set state = 'no' where id = r.id; return 'no';
end $$;
-- Either of the two may end reading together.
create function public.part_seat(p_other uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user();
begin
  update public.seat_requests set state = 'left' where state in ('yes', 'asked') and ((from_id = me and to_id = p_other) or (from_id = p_other and to_id = me));
  update public.reading_sessions set guest_id = null where (user_id = me and guest_id = p_other) or (user_id = p_other and guest_id = me);
end $$;
create function public.pass_note(p_session uuid, p_text text) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); s public.reading_sessions; i uuid;
begin
  perform private.limit_to('note', 12, interval '1 minute'); select * into s from public.reading_sessions where id = p_session;
  if s.id is null or not s.live or not s.chat or private.walled(me, s.user_id) then raise exception 'closed'; end if;
  insert into public.room_messages (session_id, sender_id, sender_name, body) values (s.id, me, coalesce(nullif((select name from public.profiles where id = me), ''), 'A reader'), left(btrim(p_text), 140)) returning id into i; return i;
end $$;

/* ---------- private conversations ---------- */
create function private.open_talk(x uuid, y uuid) returns void language sql security definer set search_path = '' as $$
  insert into public.conversations (a, b, asked_by, state) values (least(x, y), greatest(x, y), x, 'open') on conflict (a, b) do update set state = 'open', updated_at = now() $$;
create function public.say_hello(p_to uuid, p_id uuid, p_text text) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); p public.user_preferences; c public.conversations; body text := left(btrim(p_text), 140);
begin
  if me = p_to or body = '' then return 'no'; end if; perform private.limit_to('hello', 10, interval '10 minutes');
  select * into p from public.user_preferences where user_id = p_to; if p.user_id is null then return 'gone'; end if;
  select * into c from public.conversations where a = least(me, p_to) and b = greatest(me, p_to) for update;
  if private.walled(me, p_to) then return 'no'; end if;
  if c.state = 'open' then insert into public.messages (id, conversation_id, sender_id, body) values (p_id, c.id, me, body); update public.conversations set updated_at = now() where id = c.id; return 'open'; end if;
  if c.state = 'asked' and c.asked_by = p_to then insert into public.messages (id, conversation_id, sender_id, body) values (p_id, c.id, me, body); update public.conversations set state = 'open', updated_at = now() where id = c.id; return 'open'; end if;
  if not p.asks or p.status = 'away' then return 'no'; end if;
  if c.state = 'declined' and c.asked_by = me and c.updated_at > now() - interval '1 hour' then return 'no'; end if;
  if c.id is null then insert into public.conversations (a, b, asked_by) values (least(me, p_to), greatest(me, p_to), me) returning * into c;
  elsif c.state <> 'asked' then update public.conversations set state = 'asked', asked_by = me, updated_at = now() where id = c.id; end if;
  if (select count(*) from public.messages where conversation_id = c.id and sender_id = me and created_at > c.updated_at - interval '1 second') < 3 then insert into public.messages (id, conversation_id, sender_id, body) values (p_id, c.id, me, body); end if; return 'asked';
end $$;
create function private.my_talk(p_other uuid) returns public.conversations language sql stable security definer set search_path = '' as $$ select * from public.conversations where a = least(auth.uid(), p_other) and b = greatest(auth.uid(), p_other) $$;
create function public.answer_hello(p_from uuid, p_yes boolean) returns boolean language plpgsql security definer set search_path = '' as $$
begin update public.conversations set state = case when p_yes then 'open' else 'declined' end, updated_at = now() where id = (private.my_talk(p_from)).id and state = 'asked' and asked_by = p_from; return found; end $$;
create function public.send_message(p_to uuid, p_id uuid, p_text text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); c public.conversations := private.my_talk(p_to);
begin
  if c.id is null or c.state <> 'open' or private.walled(me, p_to) then raise exception 'closed'; end if; perform private.limit_to('message', 30, interval '1 minute');
  insert into public.messages (id, conversation_id, sender_id, body) values (p_id, c.id, me, left(btrim(p_text), 280)); update public.conversations set updated_at = now() where id = c.id;
end $$;
create function public.react_message(p_id uuid, p_reaction text) returns void language sql security definer set search_path = '' as $$
  update public.messages m set reaction = p_reaction from public.conversations c where m.id = p_id and c.id = m.conversation_id and m.sender_id <> auth.uid() and auth.uid() in (c.a, c.b) $$;
create function public.mark_read(p_other uuid) returns void language sql security definer set search_path = '' as $$
  update public.conversations set read_a = case when a = auth.uid() then clock_timestamp() else read_a end, read_b = case when b = auth.uid() then clock_timestamp() else read_b end where a = least(auth.uid(), p_other) and b = greatest(auth.uid(), p_other) $$;
create function public.end_talk(p_other uuid) returns void language sql security definer set search_path = '' as $$
  update public.conversations set state = 'ended', updated_at = now() where a = least(auth.uid(), p_other) and b = greatest(auth.uid(), p_other) and state in ('asked', 'open') $$;

/* ---------- the coffee counter ---------- */
create function public.place_order(p_items jsonb, p_note text default '') returns public.coffee_orders language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); o public.coffee_orders; n int;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30 then raise exception 'empty'; end if; perform private.limit_to('order', 5, interval '10 minutes');
  select count(*) into n from jsonb_to_recordset(p_items) as i(id text, quantity int) join public.menu_items m on m.id = i.id and m.available where i.quantity between 1 and 20;
  if n <> jsonb_array_length(p_items) then raise exception 'unavailable'; end if;
  insert into public.coffee_orders (number, user_id, instructions) values ('CC-' || nextval('private.order_no'), me, left(btrim(coalesce(p_note, '')), 240)) returning * into o;
  insert into public.coffee_order_items (order_id, item_id, name, quantity) select o.id, m.id, m.name, i.quantity from jsonb_to_recordset(p_items) as i(id text, quantity int) join public.menu_items m on m.id = i.id; return o;
end $$;
create function public.cancel_order(p_id uuid) returns boolean language plpgsql security definer set search_path = '' as $$ begin update public.coffee_orders set status = 'cancelled' where id = p_id and user_id = auth.uid() and status = 'received'; return found; end $$;
create function public.set_order_status(p_id uuid, p_status text) returns void language plpgsql security definer set search_path = '' as $$ begin if not public.is_admin() then raise exception 'not_allowed' using errcode = '42501'; end if; update public.coffee_orders set status = p_status where id = p_id; end $$;

/* ---------- publishing ---------- */
create function public.submit_comic(p_id text) returns void language plpgsql security definer set search_path = '' as $$
declare s public.comic_submissions; me uuid := private.need_user();
begin
  select * into s from public.comic_submissions where id = p_id and creator_id = me for update;
  if s.id is null or s.status not in ('draft', 'changes') or not public.is_creator() then raise exception 'not_allowed' using errcode = '42501'; end if; perform private.limit_to('submit', 10, interval '1 day');
  if btrim(s.title) = '' or btrim(s.description) = '' or s.department = '' or s.format = '' or s.language = '' or s.age = '' or s.cover_path = '' or jsonb_array_length(s.pages) < 2 then raise exception 'incomplete'; end if;
  if exists (select 1 from (select s.cover_path as p union all select jsonb_array_elements_text(s.pages)) q where split_part(p, '/', 1) <> me::text or not exists (select 1 from storage.objects o where o.bucket_id = 'comics' and o.name = p)) then raise exception 'missing_file'; end if;
  update public.comic_submissions set status = 'submitted', sent_at = now(), updated_at = now(), note = '' where id = p_id;
end $$;
create function public.withdraw_comic(p_id text) returns void language sql security definer set search_path = '' as $$ update public.comic_submissions set status = 'draft', updated_at = now() where id = p_id and creator_id = auth.uid() and status = 'submitted' $$;
create function public.decide_submission(p_id text, p_status text, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare s public.comic_submissions; k int; ch jsonb; cid bigint; at_page int; next_page int; many int;
begin
  if not public.is_admin() then raise exception 'not_allowed' using errcode = '42501'; end if; if p_status not in ('changes', 'published') then raise exception 'bad_status'; end if;
  select * into s from public.comic_submissions where id = p_id and status = 'submitted' for update; if s.id is null then raise exception 'gone'; end if;
  update public.comic_submissions set status = p_status, note = left(btrim(coalesce(p_note, '')), 600), decided_at = now() where id = p_id;
  insert into public.submission_decisions (submission_id, decided_by, status, note) values (p_id, auth.uid(), p_status, left(coalesce(p_note, ''), 600)); if p_status <> 'published' then return; end if;
  many := jsonb_array_length(s.pages);
  insert into public.comics (id, source, creator_id, title, author, description, department, format, language, age, cover_path, page_count)
  values (s.id, 'creator', s.creator_id, s.title, (select pen from public.creator_profiles where user_id = s.creator_id), s.description, s.department, s.format, s.language, s.age, s.cover_path, many);
  -- chapters are [{ "title": "...", "from": 1 }]; without any, the whole comic is one
  ch := case when jsonb_array_length(s.chapters) = 0 then '[{"title":"","from":1}]'::jsonb else s.chapters end; if (ch -> 0 ->> 'from')::int > 1 then ch := '[{"title":"","from":1}]'::jsonb || ch; end if;
  for k in 0 .. jsonb_array_length(ch) - 1 loop
    at_page := greatest(1, (ch -> k ->> 'from')::int); next_page := coalesce((ch -> (k + 1) ->> 'from')::int, many + 1);
    insert into public.comic_chapters (comic_id, n, title) values (s.id, k + 1, left(coalesce(ch -> k ->> 'title', ''), 80)) returning id into cid;
    insert into public.comic_pages (comic_id, chapter_id, n, path) select s.id, cid, i, s.pages ->> (i - 1) from generate_series(at_page, least(next_page - 1, many)) i;
  end loop;
end $$;
-- How far people read, without saying who.
create function public.creator_stats() returns table (comic_id text, readers bigint, finished bigint, share numeric, last timestamptz) language sql stable security definer set search_path = '' as $$
  select c.id, count(p.user_id), count(*) filter (where p.page >= p.pages), coalesce(avg(p.page::numeric / p.pages), 0), max(p.updated_at) from public.comics c left join public.reading_progress p on p.comic_id = c.id where c.creator_id = auth.uid() group by c.id $$;

-- Only signed-in visitors (guests included) may call these; nobody may call the private ones.
revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on all functions in schema public to authenticated;
grant execute on function public.is_admin(), public.is_creator(), public.is_member() to anon;
-- Real ratings and readers for each comic, counted from what people actually did.
create function public.comic_stats() returns table (comic_id text, rating numeric, ratings bigint, readers bigint) language sql stable security definer set search_path = '' as $$
  select c.id, round(coalesce((select avg(nullif(r.stars, 0)) from public.reviews r where r.comic_id = c.id), 0), 1), (select count(*) from public.reviews r where r.comic_id = c.id and r.stars > 0), (select count(*) from public.reading_progress p where p.comic_id = c.id) from public.comics c where c.published $$;
revoke execute on function public.comic_stats() from public, anon; grant execute on function public.comic_stats() to authenticated;
-- Row Level Security: closed unless a line below opens it.
do $$ declare t text; begin for t in select tablename from pg_tables where schemaname = 'public' loop execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from anon, authenticated', t); end loop; end $$;

grant select on public.comics, public.comic_chapters, public.comic_pages, public.reviews, public.reading_tables, public.menu_items to anon, authenticated;
create policy "published comics" on public.comics for select to anon, authenticated using (published or (select public.is_admin()));
create policy "chapters of published comics" on public.comic_chapters for select to anon, authenticated using (exists (select 1 from public.comics c where c.id = comic_id));
create policy "pages of published comics" on public.comic_pages for select to anon, authenticated using (exists (select 1 from public.comics c where c.id = comic_id));
create policy "everyone reads notes" on public.reviews for select to anon, authenticated using (true);
create policy "tables" on public.reading_tables for select to anon, authenticated using (true);
create policy "menu" on public.menu_items for select to anon, authenticated using (true);
grant update (available) on public.menu_items to authenticated;
create policy "admins manage the menu" on public.menu_items for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- the card others may see: name, face and introduction
grant select on public.profiles to authenticated; grant update (name, avatar, bio) on public.profiles to authenticated;
create policy "reader cards" on public.profiles for select to authenticated using (true);
create policy "my card" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
grant select, update (status, hush, hidden, asks, seats) on public.user_preferences to authenticated;
create policy "my preferences" on public.user_preferences for select to authenticated using (user_id = (select auth.uid()));
create policy "change my preferences" on public.user_preferences for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, delete on public.blocks to authenticated;
create policy "my blocks" on public.blocks for all to authenticated using (blocker = (select auth.uid())) with check (blocker = (select auth.uid()));
grant select on public.admins to authenticated;
create policy "am I an admin" on public.admins for select to authenticated using (user_id = (select auth.uid()));

grant select, insert (user_id, pen, bio), update (pen, bio) on public.creator_profiles to authenticated;
create policy "pen names" on public.creator_profiles for select to authenticated using (true);
create policy "members become creators" on public.creator_profiles for insert to authenticated with check (user_id = (select auth.uid()) and (select public.is_member()));
create policy "my pen name" on public.creator_profiles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, delete, insert (id, creator_id, title, description, department, format, language, age, cover_path, pages, chapters, updated_at), update (title, description, department, format, language, age, cover_path, pages, chapters, updated_at) on public.comic_submissions to authenticated;
create policy "my comics, or all for the library" on public.comic_submissions for select to authenticated using (creator_id = (select auth.uid()) or ((select public.is_admin()) and status <> 'draft'));
create policy "creators start drafts" on public.comic_submissions for insert to authenticated with check (creator_id = (select auth.uid()) and status = 'draft' and (select public.is_creator()));
create policy "edit before review" on public.comic_submissions for update to authenticated using (creator_id = (select auth.uid()) and status in ('draft', 'changes')) with check (creator_id = (select auth.uid()) and status in ('draft', 'changes'));
create policy "delete a draft" on public.comic_submissions for delete to authenticated using (creator_id = (select auth.uid()) and status in ('draft', 'changes'));
grant select on public.submission_decisions to authenticated;
create policy "decisions about my comics" on public.submission_decisions for select to authenticated using ((select public.is_admin()) or exists (select 1 from public.comic_submissions s where s.id = submission_id and s.creator_id = (select auth.uid())));

grant insert, update, delete on public.reviews to authenticated;
create policy "write my note" on public.reviews for insert to authenticated with check (user_id = (select auth.uid()));
create policy "change my note" on public.reviews for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "remove my note" on public.reviews for delete to authenticated using (user_id = (select auth.uid()));
grant select, insert, update on public.reading_progress to authenticated;
create policy "my progress" on public.reading_progress for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select on public.reading_sessions, public.seat_requests, public.conversations, public.messages, public.room_messages, public.coffee_orders, public.coffee_order_items to authenticated;
create policy "who sits where" on public.reading_sessions for select to authenticated using (true);
create policy "my chair requests" on public.seat_requests for select to authenticated using ((select auth.uid()) in (from_id, to_id));
create policy "my conversations" on public.conversations for select to authenticated using ((select auth.uid()) in (a, b));
create policy "messages between the two of us" on public.messages for select to authenticated using (exists (select 1 from public.conversations c where c.id = conversation_id and (select auth.uid()) in (c.a, c.b)));
create policy "notes at a live table" on public.room_messages for select to authenticated using (exists (select 1 from public.reading_sessions s where s.id = session_id and (s.live or s.user_id = (select auth.uid()))));
create policy "my orders" on public.coffee_orders for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "what I ordered" on public.coffee_order_items for select to authenticated using (exists (select 1 from public.coffee_orders o where o.id = order_id and (o.user_id = (select auth.uid()) or (select public.is_admin()))));

-- Pictures. One private bucket: your own folder, plus the pages of published comics.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('comics', 'comics', false, 8388608, array['image/jpeg', 'image/png', 'image/webp']) on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
create function private.on_show(p text) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.comics where cover_path = p and published) or exists (select 1 from public.comic_pages g join public.comics c on c.id = g.comic_id where g.path = p and c.published) $$;
create function private.under_review(p text) returns boolean language sql stable security definer set search_path = '' as $$ select public.is_admin() and exists (select 1 from public.comic_submissions s where s.creator_id::text = split_part(p, '/', 1) and s.status <> 'draft' and (s.cover_path = p or s.pages ? p)) $$;
create function private.waiting(p text) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.comic_submissions s where s.status = 'submitted' and s.creator_id::text = split_part(p, '/', 1) and (s.cover_path = p or s.pages ? p)) $$;
create index comics_cover on public.comics (cover_path) where cover_path is not null;
grant usage on schema private to anon, authenticated; revoke execute on function private.on_show(text), private.under_review(text), private.waiting(text) from public; grant execute on function private.on_show(text), private.under_review(text), private.waiting(text) to anon, authenticated;
create policy "see comic pictures" on storage.objects for select to anon, authenticated using (bucket_id = 'comics' and ((storage.foldername(name))[1] = (select auth.uid())::text or private.on_show(name) or private.under_review(name)));
create policy "creators upload to their folder" on storage.objects for insert to authenticated with check (bucket_id = 'comics' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_creator()) and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$');
create policy "remove my unpublished pictures" on storage.objects for delete to authenticated using (bucket_id = 'comics' and (storage.foldername(name))[1] = (select auth.uid())::text and not private.on_show(name) and not private.waiting(name));

-- Presence and movement travel on one private channel. Nothing here is stored.
create policy "hear the library" on realtime.messages for select to authenticated using ((select realtime.topic()) = 'library' and extension in ('broadcast', 'presence'));
create policy "be in the library" on realtime.messages for insert to authenticated with check ((select realtime.topic()) = 'library' and extension in ('broadcast', 'presence'));

-- Live updates. Row Level Security is applied to every one of these before it is sent.
alter publication supabase_realtime add table public.reading_sessions, public.seat_requests, public.conversations, public.messages, public.room_messages, public.coffee_orders, public.menu_items, public.reviews;
-- Made by tools/local/seed.mjs from the catalogue. Safe to run again.
insert into public.comics (id, title, author, description, department, format, language, age, page_count) values
('moon-kite', 'Milo and the Moon Kite', 'Tilda Marrow', 'The moon has caught a cold and cannot rise. Milo has a kite, a very long string and a plan.', 'kids-family', 'Graphic Novel', 'English', 'All ages', 10),
('sneezed-stars', 'The Elephant Who Sneezed Stars', 'Oba Finch', 'Every time Bolo sneezes, a star pops out. It is wonderful, until the whole savanna needs to sleep.', 'kids-family', 'Traditional Comic', 'English', 'All ages', 10),
('tortoise-hare', 'The Tortoise and the Hare', 'Aesop, retold by Ines Calloway', 'The oldest race in the world, run once more by someone very quick and someone very steady.', 'kids-family', 'Traditional Comic', 'English', 'All ages', 10),
('captain-button', 'Captain Button''s Bathtub', 'Pim Oyster', 'A cat who hates water sets sail in a bathtub, which turns out to be a very good way to stop hating water.', 'comedy-life', 'Traditional Comic', 'English', 'All ages', 10),
('lion-mouse', 'The Lion and the Mouse', 'Aesop, retold by Ines Calloway', 'A small promise made to a very large animal, and the night it was kept.', 'kids-family', 'Traditional Comic', 'English', 'All ages', 10),
('selfish-giant', 'The Selfish Giant', 'Oscar Wilde, retold by Ansel Reed', 'A giant builds a wall around his garden, and winter decides to stay inside it.', 'folklore-mythology', 'Graphic Novel', 'English', 'All ages', 10),
('dragon-cartographer', 'The Last Dragon Cartographer', 'Rowan Thistle', 'Iva draws maps of places nobody returns from. The latest one is asleep, and it has wings.', 'fantasy-adventure', 'Graphic Novel', 'English', '10+', 10),
('ember-gate', 'Ember of the Ninth Gate', 'Saoirse Vale', 'Eight gates have closed. Ember, lamplighter, has one match left and a door that knows her name.', 'fantasy-adventure', 'Graphic Novel', 'English', '13+', 10),
('clockwork-sky', 'The Clockwork Sky', 'Bertrand Coyle', 'The sky has to be wound every morning. Today the key is missing, and so is the sunrise.', 'fantasy-adventure', 'Graphic Novel', 'English', '10+', 10),
('tuntuni', 'টুনটুনি আর রাজার ধন', 'লোককথা, নতুন করে লেখা', 'ছোট্ট এক টুনটুনি রাজার একটা মোহর কুড়িয়ে পেল। তারপর রাজবাড়ির কারও আর শান্তি রইল না। A folk tale of a tiny bird, one gold coin and a very cross king.', 'special-collections', 'Traditional Comic', 'Bangla', 'All ages', 10),
('bagh-mama', 'সুন্দরবনের বাঘ মামা', 'নীলয় দত্ত', 'বাঘ মামার ভীষণ দাঁতব্যথা, কিন্তু কাউকে বলতে লজ্জা পাচ্ছে। The fiercest tiger in the Sundarbans has a toothache, and only a honey collector’s daughter is brave enough to look.', 'special-collections', 'Traditional Comic', 'Bangla', 'All ages', 10),
('bhuter-pathshala', 'ভূতের পাঠশালা', 'রুমানা কবির', 'মাঝরাতে পুরোনো স্কুলে ক্লাস বসে। ছাত্ররা সবাই ভূত, আর তারা মানুষকে ভীষণ ভয় পায়। At midnight the old schoolhouse fills with ghosts, all of them terrified of humans.', 'horror-supernatural', 'Traditional Comic', 'Bangla', '7+', 10),
('midnight-train', 'The Midnight Train to Nowhere', 'Harlan Voss', 'Six passengers, five tickets, and a clock that has said midnight for three hours.', 'mystery-thriller', 'Graphic Novel', 'English', '13+', 10),
('lighthouse-cipher', 'The Lighthouse Cipher', 'Maren Holt', 'The lamp at Gull Point is blinking a message. The keeper has been dead for forty years.', 'mystery-thriller', 'Graphic Novel', 'English', '10+', 10),
('stole-silence', 'Who Stole the Silence?', 'Edie Quill', 'The quietest library in the city has become impossibly loud. Inspector Merle suspects a book.', 'mystery-thriller', 'Graphic Novel', 'English', '10+', 10),
('fox-rain', 'The Fox Who Married the Rain', 'Old tale, retold by Junko Arai', 'When the sun shines and it rains at once, somewhere a fox is getting married. This is the first time it happened.', 'folklore-mythology', 'Graphic Novel', 'English', 'All ages', 10),
('anansi', 'Anansi and the Pot of Wisdom', 'Akan tale, retold by Kwame Adusei', 'Anansi owns all the wisdom in the world. Now he only has to hide it from everybody, including his son.', 'folklore-mythology', 'Traditional Comic', 'English', 'All ages', 10),
('behula', 'Behula''s River', 'Bengali legend, retold by Mitali Sen', 'A bride sets out on a raft to argue with the gods. From the old songs of the Bengal delta.', 'folklore-mythology', 'Graphic Novel', 'English', '10+', 10),
('sakura-signal', 'Sakura Signal', 'Haru Mizuno', 'Tokyo. A repair robot keeps one broken traffic light working, because a girl once said thank you.', 'manga-east-asian', 'Manga', 'English', '10+', 10),
('chat-montmartre', 'The Cat of Rue Lepic', 'Odile Marchand', 'Paris, by rooftop. A cat with three homes and three names is invited to all three dinners at once.', 'comedy-life', 'Graphic Novel', 'English', 'All ages', 10),
('baobab-radio', 'Baobab Radio', 'Awa Ndiaye', 'Outside Dakar, a girl builds a radio station inside a hollow baobab. The first caller is the tree.', 'special-collections', 'Graphic Novel', 'English', 'All ages', 10),
('gravity-girl', 'The Girl Who Fixed Gravity', 'Zadie Orrin', 'One Tuesday the whole town begins to float. Only the plumber’s daughter has the right spanner.', 'scifi-cyberpunk', 'Graphic Novel', 'English', '7+', 10),
('chander-dakghar', 'চাঁদের ডাকঘর', 'তানিয়া সেনগুপ্ত', 'চাঁদে একটাই ডাকঘর, আর একজনই ডাকপিয়ন, একটা পুরোনো রোবট। The Moon has one post office and one postman, an old robot with a letter nobody has claimed.', 'scifi-cyberpunk', 'Graphic Novel', 'Bangla', 'All ages', 10),
('rust-radio', 'Rust and the Radio Star', 'Callum Bray', 'A scrapyard robot hears a star singing on a broken radio, and sets out to sing back.', 'scifi-cyberpunk', 'Graphic Novel', 'English', 'All ages', 10),
('number-nine', 'The Polite Ghost of Number Nine', 'Harriet Lowe', 'The ghost at Number Nine has excellent manners. That is exactly why nobody has noticed him for eighty years.', 'horror-supernatural', 'Graphic Novel', 'English', '7+', 10),
('nishir-dak', 'নিশির ডাক', 'লোকবিশ্বাস থেকে, লেখা: অরিন্দম পাল', 'রাতে কেউ একবার ডাকলে সাড়া দিতে নেই। কিন্তু ঝুমু তিনবার গুনতে ভুলে গেল। In Bengal, they say never to answer a voice at night until it calls three times. Jhumu loses count.', 'horror-supernatural', 'Traditional Comic', 'Bangla', '7+', 10),
('lantern-stay', 'The Lantern That Stayed Lit', 'Morag Fell', 'Every lamp on the moor goes out at midnight, except one. A boy goes to find out who is keeping it.', 'horror-supernatural', 'Graphic Novel', 'English', '10+', 10),
('comet-club', 'Comet Club!', 'Ren Takagi', 'The worst running club in the prefecture has one member, one coach and one very fast rival.', 'manga-east-asian', 'Manga', 'English', 'All ages', 10),
('letters-pear', 'Letters Under the Pear Tree', 'Mio Hanazawa', 'Yuna leaves a letter to nobody in a hollow tree. The next morning, somebody has answered.', 'manga-east-asian', 'Manga', 'English', '10+', 10),
('night-noodle', 'The Last Noodle Cart', 'Shigeo Ando', 'After midnight, a former bodyguard sells noodles to people who cannot sleep.', 'manga-east-asian', 'Manga', 'English', '13+', 10),
('rent-day', 'Two Kettles', 'Kanae Mori', 'Two women in their thirties share a flat, a wall and exactly nothing else, until the kettle breaks.', 'manga-east-asian', 'Manga', 'English', '13+', 10),
('gate-seoul', 'The Lift to Floor Zero', 'Seo Ha-jin', 'A delivery rider presses a lift button that was not there yesterday.', 'manga-east-asian', 'Webtoon', 'English', '13+', 10),
('jade-kite', 'The Jade Kite', 'Lin Yuehua', 'In old Suzhou, a kite maker is ordered to build a kite big enough to carry an emperor’s complaint to heaven.', 'manga-east-asian', 'Manhua', 'English', 'All ages', 10),
('captain-lantern', 'Captain Lantern', 'Dee Marlowe', 'By day she reads gas meters. By night she is the only hero on the 14 bus.', 'superhero-western', 'Traditional Comic', 'English', '10+', 10),
('spare-parts', 'Zine for a Broken Bicycle', 'Juno Park-Reyes', 'Twelve small panels about a bicycle, a break-up and a borrowed spanner.', 'superhero-western', 'Traditional Comic', 'English', '13+', 10),
('salt-house', 'The Salt House', 'Ewan Strachan', 'Three generations, one house by the sea, and a tide that comes a little higher every year.', 'superhero-western', 'Graphic Novel', 'English', '10+', 10),
('dust-devil', 'Sundown at Dry Creek', 'Hank Delacroix', 'The fastest hand in the territory has not drawn a gun in twenty years. She draws horses.', 'superhero-western', 'Traditional Comic', 'English', '10+', 10),
('pigeon-post', 'The Wizard of Bus Stop Nine', 'Farida Osei', 'There is a door between two bus stops. It opens for anyone who has just missed the bus.', 'fantasy-adventure', 'Graphic Novel', 'English', '7+', 10),
('neon-monsoon', 'Neon Monsoon', 'Arjun Vaidya', 'In New Mumbai, 2091, memory is currency. A pickpocket steals one that wants to go home.', 'scifi-cyberpunk', 'Webtoon', 'English', '13+', 10),
('yesterday-key', 'The Clockmaker’s Second Yesterday', 'Ottilie Brandt', 'She can go back one day, once. She has already used it, and cannot remember why.', 'scifi-cyberpunk', 'Graphic Novel', 'English', '10+', 10),
('monster-lodger', 'Under the Bed, Second Class', 'Barnaby Tuck', 'The monster under Priya’s bed has a complaint, and it is about her.', 'horror-supernatural', 'Graphic Novel', 'English', '7+', 10),
('bakery-seven', 'Sept minutes jusqu’à la boulangerie', 'Colette Amar', 'Une boulangerie, un livreur maladroit et une phrase à dire. A short love story in French about a shy delivery man and one sentence he keeps failing to say.', 'romance-drama', 'Graphic Novel', 'French', 'All ages', 10),
('jam-jars', 'Nine Jars of Plum Jam', 'Danica Vuković', 'Grandmother left nine jars of jam and nine relatives who are not speaking to each other.', 'romance-drama', 'Graphic Novel', 'English', '10+', 10),
('bench-park', 'El banco del kilómetro cuatro', 'Mateo Salcedo', 'Dos desconocidos comparten un banco cada jueves. A quiet story in Spanish about two strangers, one bench and a lot of Thursdays.', 'romance-drama', 'Graphic Novel', 'Spanish', 'All ages', 10),
('blue-coat', 'My Father’s Blue Coat', 'Ngozi Adeyemi', 'The coat is much too big. That is not the reason she cannot wear it yet.', 'romance-drama', 'Graphic Novel', 'English', '10+', 10),
('empty-cup', 'The Master of the Empty Cup', 'Wei Dong', 'A proud young fighter climbs three thousand steps to learn the last technique. The master hands him a broom.', 'action-martial', 'Manhua', 'English', '10+', 10),
('shield-maiden', 'Sigrun Holds the Bridge', 'Torunn Aas', 'One warrior, one bridge, one hundred raiders, and a very long conversation.', 'action-martial', 'Graphic Novel', 'English', '13+', 10),
('extra-time', 'রানা, গোল দে!', 'সাইফ হায়দার', 'পাড়ার ফাইনাল, শেষ মিনিট, আর গোলকিপারের চশমা হারিয়ে গেছে। The neighbourhood final, the last minute, and the goalkeeper has lost his glasses.', 'action-martial', 'Traditional Comic', 'Bangla', 'All ages', 10),
('why-sky', 'Why Is the Sky Blue at Lunchtime?', 'Dr. Imogen Pell', 'A real explanation of why the sky is blue by day and red at sunset, with a sandwich.', 'educational', 'Graphic Novel', 'English', '7+', 10),
('ink-1971', 'কালির মিছিল', 'নাসরিন আখতার', '১৯৫২ সালের ফেব্রুয়ারি, ঢাকা। ভাষার জন্য এক কিশোরী পোস্টার লেখে। Dhaka, February 1952: a girl paints posters for the right to her own language. A story set during the Language Movement.', 'educational', 'Graphic Novel', 'Bangla', '10+', 10),
('ada-engine', 'Ada and the Engine', 'Philippa Crane', 'The true story of Ada Lovelace, who saw what a calculating machine might one day become.', 'educational', 'Graphic Novel', 'English', '10+', 10),
('fraction-pizza', 'The Case of the Missing Quarter', 'Oskar Lind', 'Someone has eaten part of the pizza. Detective Half and Inspector Third work out how much.', 'educational', 'Traditional Comic', 'English', '7+', 10),
('ink-spill', 'The Drawing That Drew Back', 'Library Studio', 'An artist rubs out a mistake. The mistake objects. A sample of what a creator could publish here.', 'special-collections', 'Webtoon', 'English', 'All ages', 10),
('rare-moth', 'The Parrot Who Ate a Library', 'Anonymous, about 1911', 'A facsimile in the style of an old penny comic: a parrot, a very dry book and a dangerous education.', 'special-collections', 'Traditional Comic', 'English', 'All ages', 10),
('wrong-wedding', 'The Wrong Wedding', 'Priyanka Rao', 'Dev has eaten three plates, danced twice and given a speech. It is not his cousin’s wedding.', 'comedy-life', 'Webtoon', 'English', 'All ages', 10)
on conflict (id) do update set title = excluded.title, author = excluded.author, description = excluded.description, department = excluded.department, format = excluded.format, language = excluded.language, age = excluded.age, page_count = excluded.page_count;
insert into public.reading_tables (id, name) values (0, 'Doorway Table'), (1, 'Classics Table'), (2, 'Dragon Table'), (3, 'Detective Table'), (4, 'Storyteller Table'), (5, 'Traveller Table') on conflict (id) do update set name = excluded.name;
insert into public.menu_items (id, name, note, category, sort) values
('espresso', 'Espresso', 'Two shots, short and dark', 'Coffee', 0),
('americano', 'Americano', 'Espresso let down with hot water', 'Coffee', 1),
('cappuccino', 'Cappuccino', 'Equal parts coffee, milk and foam', 'Coffee', 2),
('latte', 'Latte', 'Mostly milk, softly foamed', 'Coffee', 3),
('mocha', 'Mocha', 'Latte with dark chocolate', 'Coffee', 4),
('tea', 'Tea', 'Sylhet black, in the pot', 'Tea', 5)
on conflict (id) do nothing;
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
-- Safe to run more than once.
-- 1. Every message names its recipient as well as its sender. The database works it out from the conversation; nobody can claim another.
alter table public.messages add column if not exists recipient_id uuid references public.profiles (id) on delete cascade;
update public.messages m set recipient_id = case when m.sender_id = c.a then c.b else c.a end from public.conversations c where c.id = m.conversation_id and m.recipient_id is null;
alter table public.messages alter column recipient_id set not null;
create index if not exists messages_recipient on public.messages (recipient_id);
create or replace function private.address_message() returns trigger language plpgsql security definer set search_path = '' as $$
declare c public.conversations;
begin
  select * into c from public.conversations where id = new.conversation_id; if c.id is null or new.sender_id not in (c.a, c.b) then raise exception 'not_in_conversation'; end if;
  new.recipient_id := case when new.sender_id = c.a then c.b else c.a end; return new;
end $$;
drop trigger if exists address_message on public.messages;
create trigger address_message before insert on public.messages for each row execute function private.address_message();
drop policy if exists "messages between the two of us" on public.messages;
create policy "messages between the two of us" on public.messages for select to authenticated using ((select auth.uid()) in (sender_id, recipient_id));
-- 2. A conversation that is over stays over. Two people have at most one going at a time; the next hello starts a new one, with an id of its own.
alter table public.conversations drop constraint if exists conversations_a_b_key;
create unique index if not exists conversations_active on public.conversations (a, b) where state in ('asked', 'open');
create index if not exists conversations_pair on public.conversations (a, b, updated_at desc);
create or replace function private.my_talk(p_other uuid) returns public.conversations language sql stable security definer set search_path = '' as $$
  select * from public.conversations where a = least(auth.uid(), p_other) and b = greatest(auth.uid(), p_other) order by state in ('asked', 'open') desc, updated_at desc limit 1 $$;
create or replace function private.open_talk(x uuid, y uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(least(x, y)::text || greatest(x, y)::text, 0));
  update public.conversations set state = 'open', updated_at = now() where a = least(x, y) and b = greatest(x, y) and state in ('asked', 'open');
  if not found then insert into public.conversations (a, b, asked_by, state) values (least(x, y), greatest(x, y), x, 'open'); end if;
end $$;
create or replace function public.say_hello(p_to uuid, p_id uuid, p_text text) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); p public.user_preferences; c public.conversations; body text := left(btrim(p_text), 140);
begin
  if me = p_to or body = '' then return 'no'; end if; perform private.limit_to('hello', 10, interval '10 minutes');
  select * into p from public.user_preferences where user_id = p_to; if p.user_id is null then return 'gone'; end if; if private.walled(me, p_to) then return 'no'; end if;
  perform pg_advisory_xact_lock(hashtextextended(least(me, p_to)::text || greatest(me, p_to)::text, 0));
  -- left lying for half a day, it is over
  update public.conversations set state = 'ended' where a = least(me, p_to) and b = greatest(me, p_to) and state in ('asked', 'open') and updated_at < now() - interval '12 hours';
  c := private.my_talk(p_to);
  if c.state = 'open' then insert into public.messages (id, conversation_id, sender_id, body) values (p_id, c.id, me, body); update public.conversations set updated_at = now() where id = c.id; return 'open'; end if;
  if c.state = 'asked' and c.asked_by = p_to then insert into public.messages (id, conversation_id, sender_id, body) values (p_id, c.id, me, body); update public.conversations set state = 'open', updated_at = now() where id = c.id; return 'open'; end if;
  if not p.asks or p.status = 'away' then return 'no'; end if;
  if c.state = 'declined' and c.asked_by = me and c.updated_at > now() - interval '1 hour' then return 'no'; end if;
  if c.id is null or c.state <> 'asked' then insert into public.conversations (a, b, asked_by) values (least(me, p_to), greatest(me, p_to), me) returning * into c; end if;
  if (select count(*) from public.messages where conversation_id = c.id and sender_id = me) < 3 then insert into public.messages (id, conversation_id, sender_id, body) values (p_id, c.id, me, body); end if; return 'asked';
end $$;
-- The sender says which conversation is meant. If that one is over, the message is refused instead of landing in another.
drop function if exists public.send_message(uuid, uuid, text);
create or replace function public.send_message(p_to uuid, p_id uuid, p_text text, p_conversation uuid default null) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); c public.conversations := private.my_talk(p_to);
begin
  if c.id is null or c.state <> 'open' or c.id <> coalesce(p_conversation, c.id) or private.walled(me, p_to) then raise exception 'closed'; end if; perform private.limit_to('message', 30, interval '1 minute');
  insert into public.messages (id, conversation_id, sender_id, body) values (p_id, c.id, me, left(btrim(p_text), 280)); update public.conversations set updated_at = now() where id = c.id;
end $$;
revoke execute on function public.send_message(uuid, uuid, text, uuid) from public, anon; grant execute on function public.send_message(uuid, uuid, text, uuid) to authenticated;
create or replace function public.mark_read(p_other uuid) returns void language sql security definer set search_path = '' as $$
  update public.conversations set read_a = case when a = auth.uid() then clock_timestamp() else read_a end, read_b = case when b = auth.uid() then clock_timestamp() else read_b end where a = least(auth.uid(), p_other) and b = greatest(auth.uid(), p_other) and state in ('asked', 'open') $$;
-- the visitors of the routing check
delete from auth.users u using public.profiles p where p.id = u.id and u.is_anonymous and p.name like 'Routing check _';
notify pgrst, 'reload schema';
-- Safe to run more than once. Private notes that a reader keeps for themselves, one book at a time.
-- (public.reviews is something else: one public note per book, read by everybody.)
create table if not exists public.book_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  book_id text not null check (char_length(book_id) between 1 and 80),
  title text not null default '' check (char_length(title) <= 120),
  content text not null default '' check (char_length(content) <= 8000),
  page_number smallint check (page_number between 1 and 2000),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists book_notes_mine on public.book_notes (user_id, book_id, created_at desc);
alter table public.book_notes enable row level security;
revoke all on public.book_notes from anon, authenticated;
grant select, insert, delete on public.book_notes to authenticated; grant update (title, content, page_number) on public.book_notes to authenticated;
drop policy if exists "my own notes" on public.book_notes;
create policy "my own notes" on public.book_notes for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop trigger if exists touch on public.book_notes;
create trigger touch before update on public.book_notes for each row execute function private.touch();
notify pgrst, 'reload schema';
-- Safe to run more than once. Comics by other people: whose they are, on what terms, and where they stand.
alter table public.comics add column if not exists series text not null default '', add column if not exists country text not null default '', add column if not exists section text not null default '',
  add column if not exists collections text[] not null default '{}', add column if not exists license text not null default '', add column if not exists license_url text not null default '',
  add column if not exists source_url text not null default '', add column if not exists copyright text not null default '', add column if not exists file_path text not null default '';
comment on column public.comics.file_path is 'The original file, as an address on this website. Pages lie beside it.';
-- one row, whichever way a visitor finds the book
insert into public.comics (id, title, author, description, department, format, language, age, page_count, series, country, section, collections, license, license_url, source_url, copyright, file_path) values
('potion-of-flight', 'The Potion of Flight', 'David Revoy', 'Pepper is a young witch with more ideas than patience, and Carrot is the cat who has to live with them. Together they brew potions, hunt for ingredients and enter a potion contest. The first eleven episodes of Pepper&Carrot, with a sketchbook at the back.',
 'fantasy-adventure', 'Graphic Novel', 'English', 'All ages', 71, 'Pepper&Carrot', 'France', 'Fantasy Comics', array['Independent Creator Comics', 'Featured Collection'],
 'Creative Commons Attribution 4.0 International (CC BY 4.0)', 'https://creativecommons.org/licenses/by/4.0/', 'https://www.peppercarrot.com/', 'David Revoy', '/comics/potion-of-flight/original.pdf')
on conflict (id) do update set title = excluded.title, author = excluded.author, description = excluded.description, department = excluded.department, format = excluded.format, language = excluded.language, age = excluded.age, page_count = excluded.page_count,
  series = excluded.series, country = excluded.country, section = excluded.section, collections = excluded.collections, license = excluded.license, license_url = excluded.license_url, source_url = excluded.source_url, copyright = excluded.copyright, file_path = excluded.file_path;
-- a reading table counted at most seven turns, which was a whole sample comic
alter table public.reading_sessions drop constraint if exists reading_sessions_turned_check;
alter table public.reading_sessions add constraint reading_sessions_turned_check check (turned between 0 and 400);
notify pgrst, 'reload schema';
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
-- The glass case at the counter. Safe to run more than once. It changes no visitor, message, note, comic or order that is already there.
-- One case for everybody: whoever orders something takes one out of it, and the rest stays.
insert into public.menu_items (id, name, note, category, sort) values
('croissant', 'Croissant', 'All butter, baked this morning', 'Bakery', 10), ('pain', 'Pain au chocolat', 'Two sticks of dark chocolate', 'Bakery', 11), ('muffin', 'Muffin', 'Blueberry or chocolate', 'Bakery', 12),
('cookie', 'Cookie', 'Chocolate chip, still soft', 'Bakery', 13), ('bun', 'Cinnamon bun', 'Rolled by hand, lightly iced', 'Bakery', 14), ('baguette', 'Baguette', 'Cheese, tomato and leaves', 'Bakery', 15)
on conflict (id) do nothing;
create table if not exists public.pastries (
  id text primary key references public.menu_items (id), capacity smallint not null, remaining smallint not null, taken_at timestamptz not null default now(),
  check (remaining between 0 and capacity)
);
insert into public.pastries (id, capacity, remaining) values ('croissant', 7, 7), ('pain', 6, 6), ('muffin', 6, 6), ('cookie', 6, 6), ('bun', 6, 6), ('baguette', 3, 3) on conflict (id) do nothing;

-- A fresh tray comes out ten minutes after the last one of a kind has gone, and every morning.
create or replace function private.fresh_trays() returns void language sql security definer set search_path = '' as $$
  update public.pastries set remaining = capacity where remaining < capacity and (remaining = 0 and taken_at < now() - interval '10 minutes' or (taken_at at time zone 'Asia/Dhaka')::date < (now() at time zone 'Asia/Dhaka')::date)
$$;
create or replace function public.case_now() returns setof public.pastries language plpgsql security definer set search_path = '' as $$ begin perform private.fresh_trays(); return query select * from public.pastries; end $$;

-- One from the case. The row is locked while it is taken, so the last one goes to one person only.
create or replace function public.order_food(p_id text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); o public.coffee_orders; m public.menu_items; n int;
begin
  perform private.limit_to('food', 8, interval '10 minutes'); perform private.fresh_trays();
  select * into m from public.menu_items where id = p_id and available; if not found then raise exception 'unavailable'; end if;
  update public.pastries set remaining = remaining - 1, taken_at = now() where id = p_id and remaining > 0 returning remaining into n; if not found then raise exception 'sold_out'; end if;
  insert into public.coffee_orders (number, user_id) values ('CC-' || nextval('private.order_no'), me) returning * into o;
  insert into public.coffee_order_items (order_id, item_id, name, quantity) values (o.id, m.id, m.name, 1); return jsonb_build_object('id', o.id, 'remaining', n);
end $$;
-- Called off before it was handed over: it goes back into the case.
create or replace function private.back_in_the_case() returns trigger language plpgsql security definer set search_path = '' as $$
begin update public.pastries p set remaining = least(p.capacity, p.remaining + i.quantity) from public.coffee_order_items i where i.order_id = new.id and p.id = i.item_id; return null; end $$;
drop trigger if exists back_in_the_case on public.coffee_orders;
create trigger back_in_the_case after update of status on public.coffee_orders for each row when (new.status = 'cancelled' and old.status in ('received', 'preparing', 'ready')) execute function private.back_in_the_case();
-- Drinks are ordered as before; what lies in the case is only had one at a time, through order_food.
create or replace function public.place_order(p_items jsonb, p_note text default '') returns public.coffee_orders language plpgsql security definer set search_path = '' as $$
declare me uuid := private.need_user(); o public.coffee_orders; n int;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30 then raise exception 'empty'; end if; perform private.limit_to('order', 5, interval '10 minutes');
  select count(*) into n from jsonb_to_recordset(p_items) as i(id text, quantity int) join public.menu_items m on m.id = i.id and m.available and m.category <> 'Bakery' where i.quantity between 1 and 20;
  if n <> jsonb_array_length(p_items) then raise exception 'unavailable'; end if;
  insert into public.coffee_orders (number, user_id, instructions) values ('CC-' || nextval('private.order_no'), me, left(btrim(coalesce(p_note, '')), 240)) returning * into o;
  insert into public.coffee_order_items (order_id, item_id, name, quantity) select o.id, m.id, m.name, i.quantity from jsonb_to_recordset(p_items) as i(id text, quantity int) join public.menu_items m on m.id = i.id; return o;
end $$;

alter table public.pastries enable row level security; revoke all on public.pastries from anon, authenticated; grant select on public.pastries to anon, authenticated;
drop policy if exists "the case" on public.pastries; create policy "the case" on public.pastries for select to anon, authenticated using (true);
revoke execute on function private.fresh_trays(), private.back_in_the_case() from public, anon, authenticated;
revoke execute on function public.order_food(text), public.case_now() from public, anon; grant execute on function public.order_food(text) to authenticated; grant execute on function public.case_now() to anon, authenticated;
do $$ begin if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pastries') then alter publication supabase_realtime add table public.pastries; end if; end $$;
commit;
