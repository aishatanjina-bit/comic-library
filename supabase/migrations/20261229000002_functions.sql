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
