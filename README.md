# The Comic Library

React, TypeScript, Tailwind CSS, Framer Motion and Three.js.

    npm install
    npm run dev      # local preview
    npm run build    # type-check and build to dist/

## The real website

With `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` set, everything live runs on Supabase. Without them the same code is the older Claude artifact version.

- `docs/deploy.md`: putting it online, step by step. `docs/status.md`: what works and what does not yet.
- `supabase/migrations/`: tables, functions, Row Level Security, catalogue. `supabase/setup.sql` is all of it in one file (`bash supabase/build-setup.sh`).
- `src/backend/`: the connection, who you are, who is here. `src/live/supabase.ts`: tables and conversations. `src/live/crowd.ts`: other visitors in 3D. `src/creators/remote.ts`: publishing. `src/cafe/orders.ts`: coffee.
- `tests/backend.test.mjs`: 68 checks with several visitors at once.

## The rest

- `src/data/books.ts`: the readable comics. Each story is 12 lines: `scene | characters | caption | speaker: line`.
- `src/art/kit.ts`: the drawing kit for people, animals, props and backgrounds.
- `src/art/pages.ts`: covers, panels, speech balloons and page layout.
- `src/library/catalogue.ts`: floors, departments, the one shelf each comic lives on, catalogue details, and the search engine.
- `src/library/plan.ts`: the building in metres. Walking, the map, the lifts and the geometry all read it.
- `src/library/stock.ts`: 128 invented series that fill the shelves. They have covers and spines but no pages.
- `src/library/Guide.tsx`, `FloorPlan.tsx`: search, filters, map, floor bar, lift panel, settings and the book finder.
- `src/three/shell.ts`: stone, iron and bookcases, without textures. `grand.ts`: materials, signs, furniture and books. `spines.ts`: paints and arranges every volume. `lift.ts`: the two lifts. `light.ts`: reads the baked daylight.
- `src/three/hall.ts`: the front doors. `HallStage.ts`: camera, walking, journeys between floors, pointer and touch.
- `tools/`: `textures.py` makes the marble, wood and iron. After changing `shell.ts`, bake the light again: bundle and run `export.ts`, then `bake.c`, then `pack_light.py`. The commands are at the top of `bake.c`.
- `src/three/BookStage.ts`: the reader. Each sheet of paper is bent every frame.
- `src/three/desk.ts`: the writing desk shown when a comic ends.
- `src/notes/ink.ts`: handwriting. Inks the text of a real textarea character by character and places the nib.
- `src/notes/`: pen, paper, envelope and readers' notes. `store.ts` saves notes to the Claude artifact database, or to this browser when that is not available.
- `src/live/`: the Live Reading Room. `tables.ts` draws the desks, `person.ts` and `figure.ts` seat and animate the readers, `store.ts` decides who sits where, `sample.ts` holds the invented readers, `room.ts` carries real people.
- `src/App.tsx`: interface.

To use real comics, return your own page image from `drawSide()` in `src/art/pages.ts`.
All covers, stories and author names are samples.

The seated readers in `public/people/` come from the Microsoft Rocketbox avatar library, used under the MIT licence (`public/people/LICENSE.txt`). Keep that file with the project.

## Covers and shelves

`tools/paint_covers.py` paints the picture on every front cover and `tools/pack_covers.py` packs them into `public/art`; `tools/covers.txt` says which picture each comic gets. The lettering is live type set in `src/art/jacket.ts`. `src/three/spines.ts` makes the spines and arranges each shelf.
Silhouettes used in the cover pictures come from game-icons.net by Lorc, Delapouite and contributors, licensed CC BY 3.0.

## Photographed surfaces and furniture

The woods, marbles, plaster, stone and leather, the furniture and objects in `public/models/`, and the daylight outside the doors
come from [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com). All of it is CC0 (public domain).
The front doors were recorded by [Kenney](https://kenney.nl), the quiet of the hall by leonelmail on Freesound (both CC0).
`tools/photo_textures.py` grades and tiles the surfaces; `tools/models.mjs` shrinks the models.

## Pictures inside the comics and people in the hall

- Panels in `public/pages/` were rendered and painted for this project. The actors and recorded movement (`public/people/moves.json`) come from Microsoft Rocketbox (MIT).
- Lion, tiger, elephant and crocodile models by Animal Animator (CC BY). Robot based on NASA's Robonaut 2 model. Hare, cat, spider, dragon and airship from OpenGameArt (CC0). Backgrounds and props from Poly Haven (CC0).
- `src/live/visitors.ts` moves the other visitors on the ground floor. They are scenery, not real people, and are left out on phones.

## Reading tables

Real visitors appear through the page's live room (topics `chat`, `react` and `dm`). Private letters on `dm` are encrypted between the two browsers. Readers marked "Sample reader" are scripted.

## Creator pages

`src/creators/` holds everything outside the 3D library. Routes live behind `#/` so they work on any static host: `#/for-creators`, `#/sign-in?next=`, `#/become-a-creator?next=`, `#/creator/studio` (and `/upload`, `/drafts`, `/submitted`, `/status`, `/published`, `/stats`, plus `/review` for the owner) and `#/comic/<id>`. `src/Root.tsx` chooses between the library and these pages; the library sleeps while a creator page is open.

Data: `data/users/<id>/account` and `.../lists/drafts` (private), `submissions/<id>` (creator and owner), `reviews/<id>` and `published/<comic>` (written by the owner only), `reads/<id>` (how far each reader got). Pictures are stored as assets. To move to another server, replace `account.ts` and `comics.ts`.
