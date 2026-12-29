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
