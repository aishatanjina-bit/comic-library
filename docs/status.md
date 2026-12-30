# What is real, and what is not

Checked on 29 December 2026 with several browsers against the project's own migrations on PostgreSQL 16 and a local stand-in for Supabase's web service. **Not yet checked on a hosted Supabase project or on Vercel.**

## Working
| Part | How |
| --- | --- |
| Guests and members | Supabase Auth. Signing up keeps the guest's id, messages and orders |
| Who is here | Realtime Presence. One person with several tabs counts once; closed tabs, lost connections, ten idle minutes or two minutes in the background take them out |
| Seeing each other walk | Realtime broadcast, at most four times a second, never stored |
| Reading tables | `reading_sessions`: one chair, one reader, decided by the database. Page turns, reading together, automatic clean-up |
| Private messages | `conversations`, `messages`: nothing opens before a yes. History, unread marks, reactions, blocking |
| Notes at a table | `room_messages`, kept until the reader closes the book |
| Quiet Reading, Open to Chat, hiding | `user_preferences`, enforced in the database too |
| Readers' notes, ratings, reading progress | `reviews`, `reading_progress`. The invented ratings are gone |
| Creator Studio | Drafts, chapters, uploads to a private bucket, review by an admin, publishing, statistics |
| Coffee | Menu, orders with quantities and instructions, live status, staff page at `#/staff/orders` |

## Not finished
- **Published creator comics open on their own page**, not yet as a book on the 3D shelves.
- **The library's own 55 comics are drawn by the site.** The database holds their details, not page files.
- **Camera reading**: the picture stays on the reader's own device. Sending it needs a video service.
- **Email letters** use Supabase's templates.
- **No reporting or moderation page** beyond blocking a reader.
- **No real kitchen** receives the orders, and the site says so.
- Position and orientation are what each browser says they are. A cheater could stand in a wall; they cannot read, sit, write or publish as somebody else.

## After the first release

Run `supabase/update-2.sql` once in the SQL Editor on a project that was set up before 30 December 2026. New projects get everything from `setup.sql`.

| What | Where |
|---|---|
| One place per visitor: seat, position and cup come from the visitor's own Presence entry; a seat row only counts while its owner confirms it | `src/backend/presence.ts`, `src/live/supabase.ts` |
| Leaving | `leaveLibrary` in `src/App.tsx` |
| Orders move on by themselves (`order_step`) | `src/cafe/orders.ts` |
| Conversations with an id of their own, messages with a recipient | `20261229000006_conversations.sql` |
| Private book notes | `src/backend/notes.ts`, `src/notes/Journal.tsx`, `src/creators/MyNotes.tsx` |

One browser is one visitor, however many tabs are open. To meet yourself, use a second browser, a private window or a phone. Two private windows of the same browser share one visitor too.


## Published comics by other people

| What | Where |
|---|---|
| The record: title, maker, license, shelf and collection | `src/data/books.ts` (`scan`, `rights`), `src/library/catalogue.ts` |
| The original PDF, untouched | `public/comics/<id>/original.pdf` |
| Page pictures in two sizes, made from it | `public/comics/<id>/m` and `/l`, by `tools/pages_from_pdf.py` |
| Fetching pages as they are read | `src/art/scans.ts` |
| The same 3D reader, with as many leaves as the book needs, zoom, and the maker's own colours | `src/three/BookStage.ts` |
| About This Comic | `src/library/About.tsx` |
| Database row, and reading tables that count past seven turns | `supabase/update-3.sql` (run once on a project from before) |

The files are part of the website, not of Supabase Storage: its bucket takes pictures up to 8 MB from creators. Until `update-3.sql` has run, a published comic can be read, but its place is not kept and it cannot be chosen at a reading table.

## The outside of the library

The first screen is a photograph of the outside (made with ChatGPT by the site's owner), laid out in depth so that the eye can walk up the path. It stops before the steps, where the title and "Enter the library" stand.

**Going in** (12.6 s, "Skip" at any moment): the photographed doors open inwards, the camera walks through them, looks up, and the doors close behind you. **Going out** (about 16 s): on foot to the doors, they swing out into the garden, down the path, and a slow look back while they close. One camera leads both, in the metres of the hall (`HallStage.comeIn`, `goOut`); the photograph is drawn from the same place, so the hall is always exactly behind its doorway.

The garden seen from the doors has no photograph of its own: `garden.webp` is composed of the owner's photographs (path, hedges, lawn and leaves) and can be replaced by a real one with the path in the same place.

| What | Where |
|---|---|
| Depths, the walk, the doors and the shader | `src/arrival/scene.ts` (runs in `worker.ts`, so it stays smooth while the library loads) |
| The screen: first picture, loading percentage, "Go to the entrance" | `src/arrival/Arrival.tsx` |
| The garden, seen from the doors | `src/three/garden.ts` |
| The way out is the way in, backwards; both silent | `doorway` in `src/three/HallStage.ts` |
| Pictures: `-first` as taken, `-front` trees, lamps, benches, sign, `-back` what is behind them, `-mask`, `path` | `public/arrival` |

Not shown when the address leads to a shelf, floor, table, the café or a page (`#...`). With reduced motion it is a still picture and you are inside at once.

## Reading together at the long tables

Run `supabase/update-4.sql` once. Until then the four long tables say that they are not open for group reading, and nothing else changes.

| What | Where |
|---|---|
| Up to six chairs, one comic, one page turner, one conversation; everything decided by the database | `20261230000009_reading_groups.sql` |
| Chairs, heartbeat, leaving, messages | `src/group/store.ts` |
| Screens at the table | `src/group/GroupRoom.tsx` |
| People, comic and brass card in the hall | `src/group/tables.ts` |
| "is writing", at long tables and in private talks | `src/live/writing.ts` |

### Hosts

Run `supabase/update-5.sql` once, after `update-4.sql`. Until then anybody sits down where there is a free seat, as before.

Whoever sits down first is the host. A new table is private: visitors ask, or are invited. The host can open it to everyone, answer, remove, name a co-host, hand the table on, and end the reading or the whole session. If the host leaves, closes the page or loses the connection, the co-host takes over, else whoever has sat there longest. Questions are rows in `group_requests` that only the asker and the host can read; every rule is checked in the database (`20261230000010_group_hosts.sql`). Screens: `src/group/Host.tsx`. Accounts have no usernames, so the name after the @ is made from the display name and a number that belongs to the visitor (`handleOf`).

What is said at a long table is kept while somebody sits there and deleted when the last reader leaves. Only those at the table can read it.

## Seats for one

Run `supabase/update-6.sql` once. Until then you can sit on the sofas and at the café's seats, but nobody sees what you read.

Seven seats: the café's window seat, leather sofa, round table and armchair, and the three sofas under the picture walls (`src/solo/plan.ts`). Others see the reader's name and character, the comic, its chapter if it has any, and the page. **Private** shows only that the seat is taken: the database keeps who it is in the private schema (`private.quiet_readers`), sends a closed row to everybody else, and the visitor leaves the list of who is here for as long as they sit there. The figure in a private seat belongs to the seat, not to the person. Nobody joins a reading here; *Ask to read together* starts an ordinary private conversation that the reader may refuse.

Chapters are only shown where the comic has them. Of the library's comics that is *The Potion of Flight*, whose episodes were taken from the printed book.
