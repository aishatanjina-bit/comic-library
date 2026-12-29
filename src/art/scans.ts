import { BOOKS, type Book } from '../data/books'
/* Real comics, whose pages come from the maker's own file. Nothing is drawn over them.
   Page pictures are fetched one by one as the book is read, and let go again soon after. */
export type Size = 'm' | 'l'
/** Pixels across an ordinary page picture. */
export const M_WIDTH = 1080
const dir = (b: Book) => `${import.meta.env.BASE_URL}${b.scan!.dir}`, REAL = BOOKS.filter(b => b.scan), by = new Map(REAL.map(b => [b.id, b]))
const picture = async (src: string) => { const i = new Image(); i.decoding = 'async'; i.src = src; await i.decode(); return i }
/** Which picture belongs to a side: the cover is the first, the back cover the last. */
export const pictureOf = (b: Book, side: number | 'in' | 'back') => side === 0 ? 1 : side === 'back' ? b.scan!.pages + 2 : side === 'in' || side > b.scan!.pages ? null : side + 1
const kept = new Map<string, Promise<HTMLImageElement>>(), here = new Map<string, HTMLImageElement>()
export function getPicture(b: Book, n: number, size: Size): Promise<HTMLImageElement> {
  const k = `${b.id}/${size}/${n}`; let p = kept.get(k); if (p) { kept.delete(k); kept.set(k, p); return p }
  p = picture(`${dir(b)}/${size}/${String(n).padStart(3, '0')}.webp`).then(i => { if (kept.has(k)) here.set(k, i); return i }); kept.set(k, p); p.catch(() => { kept.delete(k) })
  while (kept.size > 14) { const old = kept.keys().next().value!; kept.delete(old); here.delete(old) } return p
}
export const pictureNow = (b: Book, n: number) => here.get(`${b.id}/l/${n}`) ?? here.get(`${b.id}/m/${n}`)
/** The book is closed: give back the memory. */
export const letGo = () => { kept.clear(); here.clear() }
/* ---------- covers, for the shelf, the walls and the search ---------- */
const small = new Map<string, HTMLImageElement>(), sharp = new Map<string, HTMLImageElement>(), wait = new Map<string, Promise<void>>()
export const scansReady = Promise.all(REAL.map(b => picture(`${dir(b)}/cover.webp`).then(i => { small.set(b.id, i) }).catch(() => { }))).then(() => { })
export const scanned = (id: string) => by.get(id)
export const coverNow = (id: string) => sharp.get(id) ?? small.get(id)
export const coverSharp = (id: string) => sharp.has(id)
export function needCover(id: string): Promise<void> { const b = by.get(id); if (!b || sharp.has(id)) return Promise.resolve(); let p = wait.get(id); if (!p) { p = picture(`${dir(b)}/m/001.webp`).then(i => { sharp.set(id, i) }).catch(() => { }).finally(() => { wait.delete(id) }); wait.set(id, p) } return p }
