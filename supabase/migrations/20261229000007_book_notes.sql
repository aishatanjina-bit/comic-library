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
