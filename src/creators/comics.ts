import { useSyncExternalStore } from 'react'
import { assets, auth, db, keep, read } from './account'
import { online } from '../backend/client'
import { keepPlace } from '../backend/progress'
import * as remote from './remote'
/* A creator's comics. Drafts are private (data/users/<id>/lists/drafts). Sending one for review copies it to
   submissions/<id>, which the creator and the library can read. Only the library writes reviews/<id> and
   published/<comic>, so nobody can approve their own comic. Pictures are kept as asset ids. */
export type Status = 'draft' | 'submitted' | 'changes' | 'published'
export interface Work { id: string; title: string; desc: string; dept: string; format: string; language: string; age: string; cover: string; pages: string[]; chapters?: remote.Chapter[]; at: number; sent?: number }
export interface Verdict { status: 'changes' | 'published' | 'removed'; note: string; at: number }
export interface Item extends Work { status: Status; note: string; decided: number }
export interface Live extends Work { pen: string; by: string; count?: number }
export interface Reading { [comic: string]: { p: number; n: number; at: number } }
export interface Waiting { uid: string; pen: string; work: Work }
export interface Shelf { status: 'idle' | 'loading' | 'ready' | 'error'; items: Item[]; reads: Reading[]; waiting: Waiting[]; stats?: remote.Stat[] }
export const MAX_PAGES = 60, MAX_MB = 20, TYPES = ['image/jpeg', 'image/png', 'image/webp']
const D = 'comic-library-drafts', t = (v: unknown, n: number) => typeof v === 'string' ? v.slice(0, n) : '', ref = (v: unknown) => typeof v === 'string' && /^(local:)?[\w-]{1,64}$/.test(v) ? v : ''
export const cleanWork = (id: string, v: unknown): Work | null => { const o = v as Partial<Work> | null | undefined; if (!o || typeof o !== 'object') return null; return { id, title: t(o.title, 80), desc: t(o.desc, 400), dept: t(o.dept, 40), format: t(o.format, 40), language: t(o.language, 40), age: t(o.age, 20), cover: ref(o.cover), pages: Array.isArray(o.pages) ? o.pages.map(ref).filter(Boolean).slice(0, MAX_PAGES) : [], at: Number(o.at) || 0, sent: Number(o.sent) || undefined } }
export const blank = (): Work => ({ id: Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join(''), title: '', desc: '', dept: '', format: '', language: '', age: '', cover: '', pages: [], at: Date.now() })
let state: Shelf = { status: 'idle', items: [], reads: [], waiting: [] }, whose = ''; const subs = new Set<() => void>(), put = (p: Partial<Shelf>) => { state = { ...state, ...p }; subs.forEach(f => f()) }
export const useShelf = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => state)
const mine = () => `data/users/${auth().uid}/lists/drafts`
export async function refresh() {
  const { uid, cloud, owner } = auth(); if (whose !== uid) { whose = uid; put({ items: [], reads: [], waiting: [] }) } if (state.status !== 'ready') put({ status: 'loading' })
  try {
    if (online) { if (!cloud) return put({ status: 'error' }); return put({ status: 'ready', reads: [], ...await remote.shelf() }) }
    if (!cloud || !db) { const d = read<Record<string, unknown>>(D) ?? {}; return put({ status: 'ready', items: order(Object.entries(d).flatMap(([id, w]) => { const c = cleanWork(id, w); return c ? [{ ...c, status: 'draft' as const, note: '', decided: 0 }] : [] })) }) }
    const [dr, su, re, rd] = await Promise.all([db.collection(mine()).get(), db.doc('submissions/' + uid).get(), db.doc('reviews/' + uid).get(), db.collection('reads').get()]), R = (re.exists ? re.data() : {}) as Record<string, Verdict | null>, items = new Map<string, Item>()
    for (const [id, w] of Object.entries(su.exists ? su.data() ?? {} : {})) { const c = id === 'pen' ? null : cleanWork(id, w); if (!c) continue; const v = R[id], late = !v || v.at < (c.sent ?? 0); items.set(id, { ...c, status: late ? 'submitted' : v.status === 'published' ? 'published' : 'changes', note: late ? '' : t(v?.note, 600), decided: late ? 0 : v!.at }) }
    for (const s of dr.docs) { const c = cleanWork(s.id, s.data()), o = items.get(s.id); if (c && !o) items.set(s.id, { ...c, status: 'draft', note: '', decided: 0 }); else if (c && o?.status === 'changes') items.set(s.id, { ...o, ...c, sent: o.sent }) }
    let waiting: Waiting[] = []
    if (owner) { const [all, done] = await Promise.all([db.collection('submissions').get(), db.collection('reviews').get()]), V = new Map(done.docs.map(s => [s.id, (s.data() ?? {}) as Record<string, Verdict | null>])); waiting = all.docs.flatMap(s => { const o = s.data() ?? {}; return Object.entries(o).flatMap(([id, w]) => { const c = id === 'pen' ? null : cleanWork(id, w), v = V.get(s.id)?.[id]; return c && (!v || v.at < (c.sent ?? 0)) ? [{ uid: s.id, pen: t(o.pen, 40) || 'A creator', work: c }] : [] }) }).sort((a, b) => (a.work.sent ?? 0) - (b.work.sent ?? 0)) }
    put({ status: 'ready', items: order([...items.values()]), reads: rd.docs.map(s => (s.data() ?? {}) as Reading), waiting })
  } catch { put({ status: 'error' }) }
}
const order = (l: Item[]) => l.sort((a, b) => b.at - a.at)
export async function saveDraft(w: Work) { const c = { ...w, at: Date.now() }; if (online) await remote.save(w); else if (db && auth().cloud) await db.doc(`${mine()}/${w.id}`).set(strip(c)); else keep(D, { ...(read<object>(D) ?? {}), [w.id]: c }); await refresh() }
const strip = (w: Work) => Object.fromEntries(Object.entries(w).filter(([, v]) => v !== undefined))
/** What still has to be filled in before a comic can be sent. */
export const missing = (w: Work) => [!w.title.trim() && 'a title', !w.desc.trim() && 'a description', !w.dept && 'a department', !w.format && 'a format', !w.language && 'a language', !w.age && 'an age rating', !w.cover && 'a cover', w.pages.length < 2 && 'at least two pages'].filter(Boolean) as string[]
export async function submit(w: Work) {
  if (online) { await remote.submit(w); return refresh() }
  if (!db || !auth().cloud) throw new Error('offline'); const uid = auth().uid, r = db.doc('submissions/' + uid), s = await r.get(), c = strip({ ...w, at: Date.now(), sent: Date.now() }), pen = auth().account!.pen
  if (s.exists) await r.update({ [w.id]: c, pen }); else await r.set({ [w.id]: c, pen }); await db.doc(`${mine()}/${w.id}`).delete().catch(() => { }); await refresh()
}
/** Take a comic back before anyone has decided. It becomes a draft again. */
export async function withdraw(w: Work) { if (online) { await remote.withdraw(w.id); return refresh() } await db!.doc(`${mine()}/${w.id}`).set(strip({ ...cleanWork(w.id, w)!, sent: undefined })); await db!.doc('submissions/' + auth().uid).update({ [w.id]: null }); await refresh() }
export async function discard(w: Work) { if (online) { await remote.discard(w); return refresh() } if (db && auth().cloud) await db.doc(`${mine()}/${w.id}`).delete(); else { const d = read<Record<string, unknown>>(D) ?? {}; delete d[w.id]; keep(D, d) } for (const p of [w.cover, ...w.pages]) void drop(p); await refresh() }
/** The library's decision. Only the owner of the page may write here. */
export async function decide(x: Waiting, status: 'changes' | 'published', note: string) {
  if (online) { await remote.decide(x.work.id, status, note); return refresh() }
  if (status === 'published') await db!.doc('published/' + x.work.id).set(strip({ ...x.work, pen: x.pen, by: x.uid } as Live)); const r = db!.doc('reviews/' + x.uid), s = await r.get(), v = { [x.work.id]: { status, note: note.trim().slice(0, 600), at: Date.now() } }
  if (s.exists) await r.update(v); else await r.set(v); await refresh()
}
export const comicOf = async (id: string): Promise<Live | null> => online ? remote.comic(id) : (await published()).find(x => x.id === id) ?? null
export async function published(): Promise<Live[]> { if (online) return remote.published(); if (!db) return []; const s = await db.collection('published').get(); return s.docs.flatMap(d => { const o = d.data(), w = cleanWork(d.id, o); return w ? [{ ...w, pen: t(o!.pen, 40), by: t(o!.by, 80) }] : [] }).sort((a, b) => b.at - a.at) }
/** One line per reader and comic: how far they have read. */
export async function markRead(id: string, p: number, n: number) { if (online) return keepPlace(id, p, n); const { uid, cloud } = auth(); if (!db || !cloud) return; const r = db.doc('reads/' + uid), s = await r.get(), old = (s.data() as Reading | undefined)?.[id]; if (old && old.p >= p) return; const v = { [id]: { p, n, at: Date.now() } }; if (s.exists) await r.update(v); else await r.set(v) }
export const statsOf = (id: string, reads: Reading[]) => { const l = reads.map(r => r[id]).filter(q => q && q.n > 0); return { readers: l.length, finished: l.filter(q => q.p >= q.n).length, share: l.length ? l.reduce((a, q) => a + Math.min(1, q.p / q.n), 0) / l.length : 0, last: Math.max(0, ...l.map(q => q.at)) } }
/* ---------- pictures ---------- */
const idb = () => new Promise<IDBDatabase>((ok, no) => { const q = indexedDB.open('comic-library-pages', 1); q.onupgradeneeded = () => q.result.createObjectStore('p'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error) })
const tx = async <T,>(m: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => { const d = await idb(); return new Promise<T>((ok, no) => { const q = f(d.transaction('p', m).objectStore('p')); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error) }) }
const urls = new Map<string, Promise<string>>()
export const urlOf = (r: string): Promise<string> => { if (!r) return Promise.resolve(''); if (online && !r.startsWith('local:')) return remote.urlOf(r); if (!r.startsWith('local:')) return Promise.resolve('/_blob/' + r); let u = urls.get(r); if (!u) { u = tx('readonly', s => s.get(r) as IDBRequest<Blob | undefined>).then(b => b ? URL.createObjectURL(b) : '').catch(() => ''); urls.set(r, u) } return u }
const drop = async (r: string) => { try { if (r.startsWith('local:')) await tx('readwrite', s => s.delete(r)); else if (r) await assets?.delete(r) } catch { /* it may be gone already */ } }
/** Make a page a sensible size, then store it. */
export async function addPicture(f: File): Promise<string> {
  if (!TYPES.includes(f.type)) throw new Error('type'); if (f.size > MAX_MB * 1048576) throw new Error('size'); let bm: ImageBitmap; try { bm = await createImageBitmap(f) } catch { throw new Error('broken') }
  const k = Math.min(1, 1600 / bm.width, 8000 / bm.height), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bm.width * k)); c.height = Math.max(1, Math.round(bm.height * k)); const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(bm, 0, 0, c.width, c.height); bm.close()
  const b = await new Promise<Blob | null>(ok => c.toBlob(ok, 'image/jpeg', 0.88)); if (!b) throw new Error('broken'); if (online) return remote.upload(b); if (assets) return (await assets.upload(b)).id
  if (auth().cloud) throw new Error('store'); const id = 'local:' + crypto.randomUUID(); await tx('readwrite', s => s.put(b, id)); return id
}
