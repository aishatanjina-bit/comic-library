-- Run once on a project that was set up before 30 December 2026. Safe to run again.
begin;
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
commit;
