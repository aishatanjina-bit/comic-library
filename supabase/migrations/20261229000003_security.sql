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
