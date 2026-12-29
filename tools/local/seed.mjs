/* Writes supabase/migrations/*_seed.sql from the catalogue in the code, so the two never disagree. */
import { createServer } from 'vite'; import fs from 'node:fs'
const v = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' }), { CATALOGUE } = await v.ssrLoadModule('/src/library/catalogue.ts'), { pagesOf } = await v.ssrLoadModule('/src/data/books.ts'), { TABLES } = await v.ssrLoadModule('/src/live/types.ts'), { DRINKS } = await v.ssrLoadModule('/src/cafe/prints.ts'), q = s => "'" + String(s).replace(/'/g, "''") + "'"
fs.writeFileSync('supabase/migrations/20261229000004_seed.sql', `-- Made by tools/local/seed.mjs from the catalogue. Safe to run again.
insert into public.comics (id, title, author, description, department, format, language, age, page_count) values
${CATALOGUE.filter(e => !e.book.scan).map(e => `(${[e.book.id, e.book.title, e.book.author, e.book.desc, e.dept.id, e.format, e.language, e.age].map(q).join(', ')}, ${pagesOf(e.book)})`).join(',\n')}
on conflict (id) do update set title = excluded.title, author = excluded.author, description = excluded.description, department = excluded.department, format = excluded.format, language = excluded.language, age = excluded.age, page_count = excluded.page_count;
insert into public.reading_tables (id, name) values ${TABLES.map((t, i) => `(${i}, ${q(t)})`).join(', ')} on conflict (id) do update set name = excluded.name;
insert into public.menu_items (id, name, note, category, sort) values
${DRINKS.map((d, i) => `(${[d.id, d.name, d.note, d.id === 'tea' ? 'Tea' : 'Coffee'].map(q).join(', ')}, ${i})`).join(',\n')}
on conflict (id) do nothing;
`); console.log(CATALOGUE.length, 'comics'); await v.close()
