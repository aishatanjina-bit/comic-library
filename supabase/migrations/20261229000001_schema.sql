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
