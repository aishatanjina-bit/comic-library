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
