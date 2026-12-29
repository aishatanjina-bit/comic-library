import { CATALOGUE } from '../library/catalogue'
import { call, online, sb } from './client'
import { onIdentity, whoIs } from './identity'
/* How far you have read, and what everybody's reading adds up to. */
const mine = new Map<string, { page: number; pages: number }>()
export const reached = (id: string) => mine.get(id)
/** Real comics that the database knows. Until it does, one cannot be shared at a reading table or have its place kept there. */
const listed = new Set<string>()
export const catalogued = (id: string) => !online || listed.has(id)
export function startProgress() {
  if (!online) return; const real = CATALOGUE.filter(e => e.book.scan).map(e => e.book.id); if (real.length) void sb!.from('comics').select('id').in('id', real).then(({ data }) => data?.forEach(r => listed.add(r.id as string))); for (const e of CATALOGUE) { e.rating = 0; e.reads = 0 } // the numbers in the catalogue are samples
  onIdentity(m => { mine.clear(); void sb!.from('reading_progress').select('comic_id,page,pages').eq('user_id', m.uid).then(({ data }) => data?.forEach(r => mine.set(r.comic_id, { page: r.page, pages: r.pages }))); void call<{ comic_id: string; rating: number; readers: number }[]>('comic_stats').then(l => { const by = new Map(l.map(r => [r.comic_id, r])); for (const e of CATALOGUE) { const r = by.get(e.book.id); if (r) { e.rating = +r.rating; e.reads = r.readers } } }).catch(() => { /* counts can wait */ }) })
}
let t = 0
/** Keep the furthest page. */
export function keepPlace(id: string, page: number, pages: number) { const o = mine.get(id); if (!online || !whoIs().uid || page < 1 || o && o.page >= page) return; mine.set(id, { page, pages }); clearTimeout(t); t = window.setTimeout(() => void sb!.from('reading_progress').upsert({ user_id: whoIs().uid, comic_id: id, page, pages }).then(({ error }) => { if (error) { console.warn('Place not kept', error.message); mine.delete(id) } }), 900) }
