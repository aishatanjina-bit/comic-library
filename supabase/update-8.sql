-- Update 8: the glass case at the coffee corner. Paste into the Supabase SQL Editor and press Run. Needs update 7. Safe to run more than once.
begin;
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
notify pgrst, 'reload schema';
commit;
select 'Update 8 is in place' as result, (select sum(remaining) from public.pastries) as in_the_case;
