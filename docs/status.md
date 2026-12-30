# What is real, and what is not

Checked on 29 December 2026 with several browsers against the project's own migrations on PostgreSQL 16 and a local stand-in for Supabase's web service. **Not yet checked on a hosted Supabase project or on Vercel.**

## Working
| Part | How |
| --- | --- |
| Guests and members | Supabase Auth. Signing up keeps the guest's id, messages and orders |
| Who is here | Realtime Presence. One person with several tabs counts once; closed tabs, lost connections, ten idle minutes or two minutes in the background take them out. Somebody in a seat stays while they look at another tab, for up to half an hour |
| Seeing each other walk | Realtime broadcast, at most four times a second, never stored |
| Reading tables | `reading_sessions`: two chairs at every table, each with its own reader, decided by the database. Page turns, reading together, automatic clean-up |
| Private messages | `conversations`, `messages`: nothing opens before a yes. History, unread marks, reactions, blocking |
| Notes at a table | `room_messages`, kept until the reader closes the book |
| Quiet Reading, Open to Chat, hiding | `user_preferences`, enforced in the database too |
| Readers' notes, ratings, reading progress | `reviews`, `reading_progress`. The invented ratings are gone |
| Creator Studio | Drafts, chapters, uploads to a private bucket, review by an admin, publishing, statistics |
| Coffee | Menu, orders with quantities and instructions, live status, staff page at `#/staff/orders` |
| The glass case | Croissants, pains au chocolat, muffins, cookies, cinnamon buns and baguettes, one count for everybody |

## Not finished
- **Published creator comics open on their own page**, not yet as a book on the 3D shelves.
- **The library's own 55 comics are drawn by the site.** The database holds their details, not page files.
- **Camera reading**: the picture stays on the reader's own device. Sending it needs a video service.
- **Email letters** use Supabase's templates.
- **No reporting or moderation page** beyond blocking a reader.
- **No real kitchen** receives the orders, and the site says so.
- Position and orientation are what each browser says they are. A cheater could stand in a wall, or claim to be near somebody; they cannot read, sit, write or publish as somebody else.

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

**Going in** (12.6 s, "Skip" at any moment): the photographed doors open inwards while the visitor walks up to them, the camera goes through without stopping, looks up, and the doors close behind you. **Going out**: on foot from wherever the visitor is, by the stairs or the lift from upstairs, to the spot inside the doors, then the way in backwards at twice the speed (about 7 s). It takes about 9 s from the doors, 21 s from the far end and 47 s from the third floor; "Skip" shortens it. The whole way is walked even when moving about is set to be instant. The others see the visitor get up and walk to the doors; the seat, open questions, the reading and presence are given up together when the visitor is outside (`gone` in `App.tsx`, `leaveHall`). If the page closes halfway, everything is given back at once. The photograph waits, unseen and idle, for the whole visit, so the way out never loads anything. One camera leads both, in the metres of the hall (`HallStage.comeIn`, `leaving`, `goOut`); the photograph is drawn from the same place, so the hall is always exactly behind its doorway.

The garden seen from the doors has no photograph of its own: `garden.webp` is composed of the owner's photographs (path, hedges, lawn and leaves) and can be replaced by a real one with the path in the same place.

| What | Where |
|---|---|
| Depths, the walk, the doors and the shader | `src/arrival/scene.ts` (runs in `worker.ts`, so it stays smooth while the library loads) |
| The screen: first picture, loading percentage, "Go to the entrance" | `src/arrival/Arrival.tsx` |
| The garden, seen from the doors | `src/three/garden.ts` |
| The way out passes the same places as the way in, backwards and without the pauses; both silent | `doorway` in `src/three/HallStage.ts` |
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

Whoever sits down first is the host. Nobody else sits down without the host's yes or an invitation, whether the table is called private or open: "open" only tells the hall that company is welcome. The host can answer, remove, name a co-host, hand the table on, and end the reading or the whole session. If the host leaves, closes the page or loses the connection, the co-host takes over at once and the next one becomes co-host. If host and co-host vanish together, the shared reading ends, whoever has sat there longest is host, and the others keep their chairs, their page and the talk. Without a co-host it is whoever has sat there longest, and the reading goes on. Questions are rows in `group_requests` that only the asker and the host can read; every rule is checked in the database (`20261230000010_group_hosts.sql`). Screens: `src/group/Host.tsx`. Accounts have no usernames, so the name after the @ is made from the display name and a number that belongs to the visitor (`handleOf`).

What is said at a long table is kept while somebody sits there and deleted when the last reader leaves. Only those at the table can read it.

## Sofas, window seats and armchairs

Comes with `supabase/update-7.sql`. Until then you can sit there, but nobody sees what you read.

The café's window seat, leather sofa, round table and armchair, and the three sofas under the picture walls (`src/solo/plan.ts`). All but the armchair have a second place at their other end, which is offered when somebody sits at the first. The furniture itself has not changed. Others see the reader's name and character, the comic, its chapter if it has any, and the page. There is no private or public switch at the seat. *Hide my current comic* and *Hide that I am here* in "Privacy and availability" count here too: with the second one others see only that the seat is taken, and the database never sends them who it is.

Chapters are only shown where the comic has them. Of the library's comics that is *The Potion of Flight*, whose episodes were taken from the printed book.

## One visitor, one place

Run `supabase/update-7.sql` once, **before** this version of the site goes live. It contains update 6. It changes no visitor, message, note, comic or order.

`private.sitting` is the only list of who sits where: one row a visitor, one row a seat, for round tables, sofas and long tables alike. `reading_sessions`, `quiet_seats` and `group_members` show it. Every function that seats somebody takes the same lock first, so there is one winner for a seat and nobody is ever in two. A seat is given back when its reader gets up, closes the page, or has been silent for 45 seconds; whoever is in the building notices it for them.

| What | Rule | Where |
|---|---|---|
| Sitting down | Any free chair at a round table, sofa or window, without asking. It starts nothing | `take_seat`, `take_quiet` |
| Saying hello | Only from nearby (4.6 m; the database allows 5.8 m for a step taken meanwhile). Words are optional. Once accepted, the conversation carries over any distance. Several at once, each on its own | `say_hello`, `src/live/near.ts` |
| Read Together | Somebody who sits, asked from nearby with a free seat beside them, or from that seat. The seat is held for 90 seconds; `pending` becomes `accepted`, `declined`, `cancelled` or `expired` | `ask_pair`, `answer_pair`, `cancel_pair` |
| One comic, one page | Either turns. Each turn names the version it saw; the first one wins and the other is handed the page as it is | `turn_pair`, `src/pair` |
| Leaving | Gives back one's own seat. The other one keeps theirs and reads on | `private.get_up` |
| One way of reading at a time | A pair cannot join a long table, nor the other way round. A constraint on `private.sitting` says so too. Private messages are free in both | `ask_pair`, `join_group` |
| Privacy | Quiet, away, hidden comic, hidden, no requests: a trigger applies the choice at once, everywhere, and never touches the seat | `private.privacy_changed` |
| Blocking | Ends what the two have with each other: reading together, questions, their conversation. A table they share goes on | `private.blocked_now` |
| A hidden comic at a long table | The hall sees no title and no page while somebody at the table hides theirs; those at the table do (`group_books`) | `private.face_group` |

Where somebody stands is kept in `private.whereabouts`, a line per visitor that is overwritten, cannot be read by anybody, and is deleted when they leave.

Checks: `tests/backend.test.mjs` and `tests/together.test.mjs`.

## Counting visitors

Vercel Web Analytics, as it comes (`src/main.tsx`), without cookies or anything of our own. One load of the site is one page view; moving about inside it changes only the part after the `#`, which Vercel does not count. A visitor is a hash that Vercel makes from the request and renews every day: any number of visits and refreshes on one day is one visitor, and the same person on two days is two in a longer report. That cannot be changed without tracking people, so it has been left alone.

## The glass case

Run `supabase/update-8.sql` once. Until then the case works, but each page counts for itself. The site may go live before it.

34 things lie in the case, and every one of them can be taken on its own. An order takes one from the count (`order_food`; the row is locked, so the last one goes to one visitor), the barista picks that very one up with the tongs, puts it on a plate and brings it to the counter; the others stay where they are. Everybody else sees the same, and the same number left on the menu. Off the case it is on a plate in the left hand, beside the cup if there is one, and gone in four bites. An order that is called off before it was handed over goes back. A fresh tray comes out ten minutes after the last one of a kind has gone, and every morning (Dhaka time).

The café is one packed model. `tools/cafe_food.mjs` notes which triangles belong to which thing (`src/cafe/pieces.json`); run it again after changing `tools/cafe_build.ts`. `src/cafe/tray.ts` hides and copies them, `src/cafe/pastry.ts` keeps the count, `Cafe.fetch` is the barista's part.
