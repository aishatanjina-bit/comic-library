import { BOOKS, type Book } from '../data/books'
/* Where every comic lives, and everything the search can ask about it.
   One comic has exactly one shelf. Genres, country and format are search filters, not places. */
export type FloorId = 0 | 1 | 2 | 3
export interface Sub { name: string; bays: number[] }
export interface Department { id: string; no?: number; name: string; short: string; floor: FloorId; note: string; subs: Sub[] }
export const FLOORS = [{ name: 'Ground Floor', tag: 'Ground', title: 'The Grand Hall', code: 'G' }, { name: 'Floor 01', tag: '01', title: 'The World of Comics', code: 'A' }, { name: 'Floor 02', tag: '02', title: 'Imagination & Suspense', code: 'B' }, { name: 'Floor 03', tag: '03', title: 'Stories of Life & Heritage', code: 'C' }] as const
const s = (name: string, ...bays: number[]): Sub => ({ name, bays })
/* Bays 0-7 run down the left gallery from the doors, 8-15 down the right, 16-19 across the front on Floor 03. */
export const DEPARTMENTS: Department[] = [
  { id: 'kids-family', name: 'Kids & Family', short: 'Kids & Family', floor: 0, note: 'Gentle, funny stories to read out loud.', subs: [s('Animal Tales', 0, 1), s('Bedtime Stories', 2, 3)] },
  { id: 'comedy-life', name: 'Comedy & Slice of Life', short: 'Comedy & Slice of Life', floor: 0, note: 'Small days, big laughs, wrong weddings.', subs: [s('Comedy', 4, 5), s('Slice of Life', 6, 7)] },
  { id: 'manga-east-asian', no: 1, name: 'Manga & East Asian Comics', short: 'Manga & East Asian', floor: 1, note: 'From Tokyo to Seoul to Suzhou.', subs: [s('Japanese Manga', 0), s('Shonen', 1), s('Shojo', 2), s('Seinen', 3), s('Josei', 4), s('Korean Manhwa', 5), s('Chinese Manhua', 6, 7)] },
  { id: 'superhero-western', no: 2, name: 'Superhero & Western Comics', short: 'Superhero & Western', floor: 1, note: 'Capes, zines, graphic novels and dust.', subs: [s('Superhero Comics', 8, 9), s('Indie Comics', 10, 11), s('Graphic Novels', 12, 13), s('Classic Western Comics', 14, 15)] },
  { id: 'fantasy-adventure', no: 3, name: 'Fantasy & Adventure', short: 'Fantasy & Adventure', floor: 2, note: 'Dragons, gates and doors between bus stops.', subs: [s('Fantasy Comics', 0), s('High Fantasy', 0), s('Urban Fantasy', 1), s('Adventure', 2), s('Dark Fantasy', 3)] },
  { id: 'scifi-cyberpunk', no: 4, name: 'Sci-Fi & Cyberpunk', short: 'Sci-Fi & Cyberpunk', floor: 2, note: 'Robots, rockets and stolen memories.', subs: [s('Space & Galaxy', 4), s('Cyberpunk', 5), s('Robots & AI', 6), s('Time Travel', 7)] },
  { id: 'mystery-thriller', no: 5, name: 'Mystery & Thriller', short: 'Mystery & Thriller', floor: 2, note: 'Somebody in here knows what happened.', subs: [s('Detective', 8, 9), s('Crime', 10), s('Psychological Thriller', 11)] },
  { id: 'horror-supernatural', no: 6, name: 'Horror & Supernatural', short: 'Horror & Supernatural', floor: 2, note: 'Best read slowly, with a lamp on.', subs: [s('Ghost Stories', 12), s('Monsters', 13), s('Paranormal', 14), s('Supernatural', 15)] },
  { id: 'romance-drama', no: 7, name: 'Romance & Drama', short: 'Romance & Drama', floor: 3, note: 'Letters, benches and plum jam.', subs: [s('Romance', 0), s('Family Drama', 1), s('Friendship', 2), s('Emotional Stories', 3)] },
  { id: 'action-martial', no: 8, name: 'Action & Martial Arts', short: 'Action & Martial Arts', floor: 3, note: 'Bridges held, goals scored, tea made.', subs: [s('Martial Arts', 4), s('Warriors', 5), s('Sports Action', 6, 7)] },
  { id: 'educational', no: 9, name: 'Educational & Non-fiction', short: 'Educational', floor: 3, note: 'True things, well drawn.', subs: [s('Science', 8), s('History', 9), s('Biography', 10), s('Learning Comics', 11)] },
  { id: 'folklore-mythology', no: 10, name: 'Folklore & Mythology', short: 'Folklore & Mythology', floor: 3, note: 'Old tales that still have teeth.', subs: [s('World Mythology', 12), s('Legends', 13), s('Fairy Tales', 14), s('Traditional Stories', 15)] },
  { id: 'special-collections', name: 'Special Collections', short: 'Special Collections', floor: 3, note: 'Heritage, originals and rare editions, above the front doors.', subs: [s('Bangladesh & South Asian Heritage', 16), s('World Culture Comics', 17), s('Creator Originals', 18), s('Rare Editions', 19)] },
]
export type Format = 'Manga' | 'Manhwa' | 'Manhua' | 'Webtoon' | 'Graphic Novel' | 'Traditional Comic'
export const FORMATS: Format[] = ['Manga', 'Manhwa', 'Manhua', 'Webtoon', 'Graphic Novel', 'Traditional Comic']
export const AGES = ['All ages', '7+', '10+', '13+', '16+'] as const
export type Age = typeof AGES[number]
export interface Entry { book: Book; dept: Department; sub: string; genres: string[]; series: string; artist: string; creator: string; country: string; language: string; format: Format; age: Age; year: number; rating: number; reads: number; collection?: string; bay: number; shelf: string; place: number }
/* id | department, subcategory | genres | series | illustrator | country | format | age | year | rating | reads | collection */
const T = `
moon-kite|kids-family,Bedtime Stories|Family,Adventure|Milo Stories|Tilda Marrow|United Kingdom|Graphic Novel|All ages|2021|4.7|8420
sneezed-stars|kids-family,Animal Tales|Animals,Comedy|Big Nose Books|Oba Finch|Nigeria|Traditional Comic|All ages|2023|4.6|6110
tortoise-hare|kids-family,Animal Tales|Animals,Folklore|Aesop Retold|Ines Calloway|United Kingdom|Traditional Comic|All ages|2018|4.3|5230
captain-button|comedy-life,Comedy|Comedy,Animals|Bathtub Voyages|Pim Oyster|United Kingdom|Traditional Comic|All ages|2022|4.4|5010
lion-mouse|kids-family,Animal Tales|Animals,Folklore|Aesop Retold|Ines Calloway|United Kingdom|Traditional Comic|All ages|2018|4.5|5870
selfish-giant|folklore-mythology,Fairy Tales|Fantasy,Family|Wilde for Winter|Ansel Reed|Ireland|Graphic Novel|All ages|2019|4.6|4380
dragon-cartographer|fantasy-adventure,High Fantasy|Fantasy,Adventure|The Cartographers|Rowan Thistle|United Kingdom|Graphic Novel|10+|2024|4.9|12980
ember-gate|fantasy-adventure,Dark Fantasy|Fantasy,Drama|The Nine Gates|Saoirse Vale|Ireland|Graphic Novel|13+|2025|4.7|10340
clockwork-sky|fantasy-adventure,Adventure|Adventure,Steampunk|Clockwork Sky|Bertrand Coyle|Canada|Graphic Novel|10+|2022|4.5|7650
tuntuni|special-collections,Bangladesh & South Asian Heritage|Folklore,Animals|Banglar Rupkotha|Shahana Mitra|Bangladesh|Traditional Comic|All ages|2020|4.8|9420
bagh-mama|special-collections,Bangladesh & South Asian Heritage|Folklore,Comedy|Banglar Rupkotha|Niloy Dutta|Bangladesh|Traditional Comic|All ages|2021|4.6|7110
bhuter-pathshala|horror-supernatural,Ghost Stories|Horror,Comedy|Bhuter Pathshala|Rumana Kabir|Bangladesh|Traditional Comic|7+|2023|4.7|8030
midnight-train|mystery-thriller,Psychological Thriller|Mystery,Thriller|Night Lines|Harlan Voss|United States|Graphic Novel|13+|2024|4.6|9150
lighthouse-cipher|mystery-thriller,Detective|Mystery,Adventure|Holt Mysteries|Maren Holt|Norway|Graphic Novel|10+|2022|4.4|6240
stole-silence|mystery-thriller,Crime|Mystery,Comedy|Quill Investigates|Edie Quill|United Kingdom|Graphic Novel|10+|2023|4.5|5980
fox-rain|folklore-mythology,Legends|Folklore,Romance|Old Rain Tales|Junko Arai|Japan|Graphic Novel|All ages|2020|4.7|6890
anansi|folklore-mythology,World Mythology|Folklore,Comedy|Anansi Stories|Kwame Adusei|Ghana|Traditional Comic|All ages|2019|4.6|6420
behula|folklore-mythology,Traditional Stories|Folklore,Drama|River Epics|Shahana Mitra|Bangladesh|Graphic Novel|10+|2021|4.8|7340
sakura-signal|manga-east-asian,Japanese Manga|Drama,Sci-Fi|Sakura Signal|Haru Mizuno|Japan|Manga|10+|2024|4.8|11870
chat-montmartre|comedy-life,Slice of Life|Slice of Life,Animals|Rue Lepic|Odile Marchand|France|Graphic Novel|All ages|2022|4.5|6630
baobab-radio|special-collections,World Culture Comics|Slice of Life,Family|Baobab Radio|Awa Ndiaye|Senegal|Graphic Novel|All ages|2023|4.6|5410
gravity-girl|scifi-cyberpunk,Space & Galaxy|Sci-Fi,Comedy|Tavi Fixes Things|Zadie Orrin|United Kingdom|Graphic Novel|7+|2026|4.7|4920
chander-dakghar|scifi-cyberpunk,Space & Galaxy|Sci-Fi,Family|Tiktik|Tania Sengupta|Bangladesh|Graphic Novel|All ages|2026|4.8|5160
rust-radio|scifi-cyberpunk,Robots & AI|Sci-Fi,Friendship|Rust|Callum Bray|Australia|Graphic Novel|All ages|2025|4.6|5740
number-nine|horror-supernatural,Supernatural|Horror,Comedy|Number Nine|Harriet Lowe|United Kingdom|Graphic Novel|7+|2025|4.7|6980
nishir-dak|horror-supernatural,Ghost Stories|Horror,Folklore|Raater Golpo|Arindam Pal|India|Traditional Comic|7+|2026|4.6|4470
lantern-stay|horror-supernatural,Paranormal|Horror,Drama|Fell Moor|Morag Fell|United Kingdom|Graphic Novel|10+|2025|4.8|6150
comet-club|manga-east-asian,Shonen|Sports,Comedy|Comet Club!|Ren Takagi|Japan|Manga|All ages|2026|4.6|10480
letters-pear|manga-east-asian,Shojo|Romance,Friendship|Pear Tree Letters|Mio Hanazawa|Japan|Manga|10+|2025|4.7|9260
night-noodle|manga-east-asian,Seinen|Slice of Life,Drama|After Midnight|Shigeo Ando|Japan|Manga|13+|2024|4.8|8890
rent-day|manga-east-asian,Josei|Slice of Life,Drama|Two Kettles|Kanae Mori|Japan|Manga|13+|2023|4.6|6020
gate-seoul|manga-east-asian,Korean Manhwa|Fantasy,Drama|Floor Zero|Seo Ha-jin|South Korea|Webtoon|13+|2026|4.8|12240
jade-kite|manga-east-asian,Chinese Manhua|History,Comedy|Suzhou Tales|Lin Yuehua|China|Manhua|All ages|2022|4.5|5290
captain-lantern|superhero-western,Superhero Comics|Superhero,Action|Captain Lantern|Dee Marlowe|United States|Traditional Comic|10+|2024|4.6|11020
spare-parts|superhero-western,Indie Comics|Slice of Life,Comedy|Spare Parts|Juno Park-Reyes|United States|Traditional Comic|13+|2025|4.4|3860
salt-house|superhero-western,Graphic Novels|Drama,Family|The Salt House|Ewan Strachan|United Kingdom|Graphic Novel|10+|2023|4.9|7720
dust-devil|superhero-western,Classic Western Comics|Western,Comedy|Sadie Quick|Hank Delacroix|United States|Traditional Comic|10+|1998|4.3|4210
pigeon-post|fantasy-adventure,Urban Fantasy|Fantasy,Family|Bus Stop Nine|Farida Osei|Ghana|Graphic Novel|7+|2026|4.7|5330
neon-monsoon|scifi-cyberpunk,Cyberpunk|Sci-Fi,Thriller|New Mumbai|Arjun Vaidya|India|Webtoon|13+|2025|4.8|11460
yesterday-key|scifi-cyberpunk,Time Travel|Sci-Fi,Mystery|Eighty Clocks|Ottilie Brandt|Germany|Graphic Novel|10+|2024|4.7|7980
monster-lodger|horror-supernatural,Monsters|Horror,Comedy|Second Class|Barnaby Tuck|United Kingdom|Graphic Novel|7+|2026|4.6|5080
bakery-seven|romance-drama,Romance|Romance,Slice of Life|Rue du Four|Colette Amar|France|Graphic Novel|All ages|2024|4.6|6470
jam-jars|romance-drama,Family Drama|Drama,Family|Nine Jars|Danica Vuković|Serbia|Graphic Novel|10+|2022|4.7|5560
bench-park|romance-drama,Friendship|Friendship,Slice of Life|Kilometre Four|Mateo Salcedo|Spain|Graphic Novel|All ages|2023|4.6|4940
blue-coat|romance-drama,Emotional Stories|Drama,Family|Coats|Ngozi Adeyemi|Nigeria|Graphic Novel|10+|2025|4.9|7010
empty-cup|action-martial,Martial Arts|Action,Philosophy|Three Thousand Steps|Wei Dong|China|Manhua|10+|2021|4.7|8160
shield-maiden|action-martial,Warriors|Action,History|Bridge Songs|Torunn Aas|Norway|Graphic Novel|13+|2023|4.6|6720
extra-time|action-martial,Sports Action|Sports,Comedy|Parar Cup|Saif Haider|Bangladesh|Traditional Comic|All ages|2026|4.7|7880
why-sky|educational,Science|Science,Learning|Lunchtime Science|Imogen Pell|United Kingdom|Graphic Novel|7+|2025|4.7|4650
ink-1971|educational,History|History,Drama|Bhashar Golpo|Nasrin Akhter|Bangladesh|Graphic Novel|10+|2022|4.9|8570
ada-engine|educational,Biography|Biography,Science|Lives in Panels|Philippa Crane|United Kingdom|Graphic Novel|10+|2021|4.6|5120
fraction-pizza|educational,Learning Comics|Learning,Mystery|Half and Third|Oskar Lind|Sweden|Traditional Comic|7+|2024|4.5|4830
ink-spill|special-collections,Creator Originals|Comedy,Fantasy|Studio Sampler|Library Studio|Bangladesh|Webtoon|All ages|2026|4.4|2940
rare-moth|special-collections,Rare Editions|Comedy,Animals|Penny Facsimiles|Anonymous|United Kingdom|Traditional Comic|All ages|1911|4.5|3320
wrong-wedding|comedy-life,Comedy|Comedy,Family|Wrong Places|Priyanka Rao|India|Webtoon|All ages|2025|4.8|10110
potion-of-flight|fantasy-adventure,Fantasy Comics|Fantasy,Comedy|Pepper&Carrot|David Revoy|France|Graphic Novel|All ages|2020|0|0|Independent Creator Comics`
const LANG: Record<string, string> = { bn: 'Bangla', fr: 'French', es: 'Spanish' }
export const shelfCode = (floor: number, bay: number) => FLOORS[floor].code + String(bay + 1).padStart(2, '0')
export const CATALOGUE: Entry[] = (() => {
  const count = new Map<string, number>()
  return T.trim().split('\n').map(l => {
    const [id, place, genres, series, artist, country, format, age, year, rating, reads, collection] = l.split('|'), book = BOOKS.find(b => b.id === id), [d, ...r] = place.split(','), sub = r.join(','), dept = DEPARTMENTS.find(q => q.id === d)
    const S = dept?.subs.find(q => q.name === sub); if (!book || !dept || !S) throw new Error('Catalogue: ' + l)
    const k = d + sub, n = count.get(k) ?? 0; count.set(k, n + 1); const bay = S.bays[Math.min(S.bays.length - 1, Math.floor(n / 2))]
    book.dept = d; return { book, dept, sub, genres: genres.split(','), series, artist, creator: artist, country, language: LANG[book.lang ?? ''] ?? 'English', format: format as Format, age: age as Age, year: +year, rating: +rating, reads: +reads, collection, bay, shelf: shelfCode(dept.floor, bay), place: n }
  })
})()
export const entryOf = (id: string) => CATALOGUE.find(e => e.book.id === id)!
export const inDept = (d: string) => CATALOGUE.filter(e => e.dept.id === d)
export const onBay = (floor: number, bay: number) => CATALOGUE.filter(e => e.dept.floor === floor && e.bay === bay)
export const bayInfo = (floor: number, bay: number) => { for (const d of DEPARTMENTS) if (d.floor === floor) { const l = d.subs.filter(q => q.bays.includes(bay)); if (l.length) return { dept: d, sub: l.map(q => q.name).join(' & ') } } return null }
export const FEATURED = ['potion-of-flight', 'dragon-cartographer', 'salt-house', 'ink-1971', 'gate-seoul'].map(entryOf)
export const ARRIVALS = [...CATALOGUE].sort((a, b) => b.year - a.year || b.reads - a.reads).slice(0, 6)
export const POPULAR = [...CATALOGUE].sort((a, b) => b.reads - a.reads).slice(0, 6)
/** Ways to gather comics that have nothing to do with where they stand. */
export const COLLECTIONS: { name: string; has(e: Entry): boolean }[] = [{ name: 'Featured Collection', has: e => FEATURED.includes(e) }, ...[...new Set(CATALOGUE.map(e => e.collection))].filter(c => c !== undefined).map(name => ({ name, has: (e: Entry) => e.collection === name }))]
export const collectionsOf = (e: Entry) => COLLECTIONS.filter(c => c.has(e)).map(c => c.name)
/* ---------- search ---------- */
export type SortBy = 'relevance' | 'newest' | 'popular' | 'top'
export interface Query { text: string; dept: string; sub: string; collection: string; genre: string[]; country: string[]; language: string[]; format: string[]; age: string[]; from: number; to: number; rating: number; sort: SortBy }
export const YEARS = [Math.min(...CATALOGUE.map(e => e.year)), Math.max(...CATALOGUE.map(e => e.year))] as const
export const EMPTY: Query = { text: '', dept: '', sub: '', collection: '', genre: [], country: [], language: [], format: [], age: [], from: YEARS[0], to: YEARS[1], rating: 0, sort: 'relevance' }
export const options = (k: 'country' | 'language' | 'format' | 'age') => [...new Set(CATALOGUE.map(e => e[k] as string))].sort((a, b) => k === 'age' ? AGES.indexOf(a as Age) - AGES.indexOf(b as Age) : a.localeCompare(b))
export const GENRES = [...new Set(CATALOGUE.flatMap(e => e.genres))].sort()
const fold = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()
const near = (a: string, b: string) => { // one or two slips of the keyboard
  const lim = a.length > 7 ? 2 : a.length > 3 ? 1 : 0; if (!lim || Math.abs(a.length - b.length) > lim) return false
  let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q } return p[b.length] <= lim
}
const EN: Record<string, string> = { tuntuni: 'Tuntuni and the king’s treasure', 'bagh-mama': 'Sundarbans Tiger Uncle Bagh Mama', 'bhuter-pathshala': 'Bhuter Pathshala Ghost school', 'chander-dakghar': 'Chander Dakghar The Moon post office', 'nishir-dak': 'Nishir Dak The Night Call', 'extra-time': 'Rana, Gol De Goal', 'ink-1971': 'Kalir Michhil Procession of Ink', 'bakery-seven': 'Seven minutes to the bakery', 'bench-park': 'The bench at kilometre four' }
const INDEX = CATALOGUE.map(e => ({ e, f: ([[e.book.title, 10], [EN[e.book.id] ?? '', 9], [e.series, 7], [e.book.author, 7], [e.artist, 7], [e.creator, 6], [e.dept.name, 5], [e.sub, 5], [e.genres.join(' '), 5], [e.country, 5], [e.language, 5], [e.format, 4], [e.shelf, 9], [collectionsOf(e).join(' '), 5], [e.book.desc, 1]] as [string, number][]).map(([t, w]) => ({ t: fold(t), w })) }))
function score(row: typeof INDEX[number], words: string[]) {
  let sum = 0
  for (const w of words) { let best = 0; for (const { t, w: k } of row.f) { if (!t) continue; const at = (' ' + t).indexOf(' ' + w); best = Math.max(best, at === 0 ? k * 1.4 : at > 0 ? k * 1.1 : w.length > 2 && t.includes(w) ? k * 0.5 : k > 3 && t.split(' ').some(q => near(w, q)) ? k * 0.4 : 0) } if (!best) return 0; sum += best }
  return sum
}
export function search(q: Query): Entry[] {
  const words = fold(q.text).split(' ').filter(Boolean), any = (l: string[], v: string | string[]) => !l.length || (Array.isArray(v) ? v.some(x => l.includes(x)) : l.includes(v))
  const hits = INDEX.map(r => ({ e: r.e, s: words.length ? score(r, words) : 1 })).filter(({ e, s }) => s > 0 && (!q.dept || e.dept.id === q.dept) && (!q.sub || e.sub === q.sub) && (!q.collection || collectionsOf(e).includes(q.collection)) && any(q.genre, e.genres) && any(q.country, e.country) && any(q.language, e.language) && any(q.format, e.format) && any(q.age, e.age) && e.year >= q.from && e.year <= q.to && e.rating >= q.rating)
  const by = { relevance: (a: Entry, b: Entry) => b.reads - a.reads, newest: (a: Entry, b: Entry) => b.year - a.year, popular: (a: Entry, b: Entry) => b.reads - a.reads, top: (a: Entry, b: Entry) => b.rating - a.rating || b.reads - a.reads }[q.sort]
  return hits.sort((a, b) => (q.sort === 'relevance' ? b.s - a.s : 0) || by(a.e, b.e)).map(h => h.e)
}
export interface Suggestion { text: string; kind: string; id?: string }
/** What the reader is probably typing: titles first, then people, series, places in the catalogue. */
export function suggest(text: string): Suggestion[] {
  const t = fold(text); if (!t) return []
  const all: Suggestion[] = [], seen = new Set<string>(), add = (x: string, kind: string, id?: string, alias = '') => { const k = fold(x); if (!x || seen.has(k + kind)) return; seen.add(k + kind); if ((' ' + k + ' ' + fold(alias)).includes(' ' + t) || (kind === 'Comic' && k.split(' ').some(w => near(t, w)))) all.push({ text: x, kind, id }) }
  for (const e of CATALOGUE) add(e.book.title, 'Comic', e.book.id, EN[e.book.id])
  for (const d of DEPARTMENTS) add(d.name, 'Department')
  for (const d of DEPARTMENTS) for (const q of d.subs) add(q.name, 'Shelf section')
  for (const c of COLLECTIONS) add(c.name, 'Collection')
  for (const g of GENRES) add(g, 'Genre'); for (const c of options('country')) add(c, 'Country'); for (const c of options('language')) add(c, 'Language')
  for (const e of CATALOGUE) { add(e.book.author, 'Author'); if (!e.book.author.includes(e.artist)) add(e.artist, 'Illustrator'); add(e.series, 'Series') }
  return all.sort((a, b) => (fold(b.text).startsWith(t) ? 1 : 0) - (fold(a.text).startsWith(t) ? 1 : 0)).slice(0, 8)
}
export const POPULAR_SEARCHES = ['Dragon', 'Manga', 'Ghost Stories', 'Bangladesh', 'Robots & AI', 'Comedy']
