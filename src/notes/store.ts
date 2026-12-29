import { useSyncExternalStore } from 'react'
import { online, sb } from '../backend/client'
import { onIdentity, whoIs } from '../backend/identity'
export interface Note { stars: number; title: string; text: string; at: number }
export const LIMIT = 320, TITLE_LIMIT = 48
type Notes = Record<string, Note>
export interface NoteState { status: 'loading' | 'shared' | 'local'; me: string | null; readers: Record<string, Notes>; local: Notes; slow: boolean }

/* One document per reader at notes/<reader id>, holding that reader's note for each comic.
   Everyone can read them; only the writer can change their own. Without the shared store
   (local preview, signed out, view-only) notes stay in this browser. */
interface Snap { id: string; exists: boolean; data(): Record<string, unknown> | undefined; metadata: { fromCache: boolean } }
interface Ref { get(): Promise<Snap>; set(d: object): Promise<void>; update(d: object): Promise<void> }
interface DB { doc(p: string): Ref; collection(p: string): { onSnapshot(n: (s: { docs: Snap[]; metadata: { fromCache: boolean } }) => void, e?: (e: unknown) => void): () => void } }
const KEY = 'comic-library-notes', DRAFT = 'comic-library-draft-'
const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? '') as T } catch { return d } }
const write = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode */ } }
const clean = (v: unknown): Note | null => { const n = v as Partial<Note> | null; return n && typeof n === 'object' && typeof n.text === 'string' && n.text.trim() ? { stars: Math.max(0, Math.min(5, Math.round(Number(n.stars) || 0))), title: String(n.title ?? '').slice(0, TITLE_LIMIT), text: n.text.slice(0, LIMIT), at: Number(n.at) || 0 } : null }
const cleanAll = (o: Record<string, unknown> | undefined) => { const out: Notes = {}; for (const [k, v] of Object.entries(o ?? {})) { const n = clean(v); if (n) out[k] = n } return out }

let state: NoteState = { status: 'loading', me: null, readers: {}, local: cleanAll(read(KEY, {})), slow: false }, db: DB | null = null
const subs = new Set<() => void>(), put = (p: Partial<NoteState>) => { state = { ...state, ...p }; subs.forEach(f => f()) }
let booted = false
async function boot() {
  if (booted) return; booted = true
  if (online) { // one row for each reader and comic; new notes arrive by themselves
    const get = async () => { const { data, error } = await sb!.from('reviews').select('user_id,comic_id,stars,title,body,updated_at').order('updated_at', { ascending: false }).limit(1000); if (error) return put({ slow: true, status: state.status === 'loading' ? 'local' : state.status }); const readers: NoteState['readers'] = {}; for (const r of data) (readers[r.user_id] ??= {})[r.comic_id] = { stars: r.stars, title: r.title, text: r.body, at: Date.parse(r.updated_at) }; put({ readers, me: whoIs().uid, status: 'shared', slow: false }) }
    let t = 0; sb!.channel('notes').on('postgres_changes', { event: '*', schema: 'public', table: 'reviews' }, () => { clearTimeout(t); t = window.setTimeout(() => void get(), 400) }).subscribe(); onIdentity(() => { write(KEY, null); put({ local: {} }); void get() }); return
  }
  const claude = (window as unknown as { claude?: { use(n: string): Promise<unknown> } }).claude
  if (!claude) return put({ status: 'local' })
  try {
    const [d, u] = await Promise.all([claude.use('db'), claude.use('user')]) as [DB | null, { id(): Promise<string | null> } | null]
    if (!d) return put({ status: 'local' })
    const me = await u?.id() ?? null; db = d; const late = setTimeout(() => put({ slow: true }), 10000)
    d.collection('notes').onSnapshot(s => { if (!s.metadata.fromCache) clearTimeout(late); const readers: NoteState['readers'] = {}; for (const x of s.docs) readers[x.id] = cleanAll(x.data()); put({ readers, me, status: me ? 'shared' : 'local', ...(s.metadata.fromCache ? {} : { slow: false }) }) }, () => { clearTimeout(late); put({ status: 'local', slow: false }) })
  } catch { put({ status: 'local' }) }
}
export function useNotes() { return useSyncExternalStore(f => { subs.add(f); void boot(); return () => { subs.delete(f) } }, () => state) }
export const myNote = (s: NoteState, book: string): Note | undefined => (s.me ? s.readers[s.me]?.[book] : undefined) ?? s.local[book]
export const otherNotes = (s: NoteState, book: string) => Object.entries(s.readers).filter(([id, n]) => id !== s.me && n[book]).map(([id, n]) => ({ id, note: n[book] })).sort((a, b) => b.note.at - a.note.at)

const keep = (book: string, n: Note | null) => { const local = { ...state.local }; if (n) local[book] = n; else delete local[book]; write(KEY, local); put({ local }) }
/** Save a note. Resolves true when other readers can see it. */
export async function saveNote(book: string, n: Note): Promise<boolean> {
  if (online) { const { uid } = whoIs(); if (!uid) return false; const { error } = await sb!.from('reviews').upsert({ user_id: uid, comic_id: book, stars: n.stars, title: n.title.slice(0, TITLE_LIMIT), body: n.text.slice(0, LIMIT) }); if (error) { console.warn('Note not saved', error.message); return false } put({ me: uid, status: 'shared', readers: { ...state.readers, [uid]: { ...state.readers[uid], [book]: n } } }); return true }
  keep(book, n)
  if (!db || !state.me) return false
  try { const ref = db.doc('notes/' + state.me), s = await ref.get(); if (s.exists) await ref.update({ [book]: n }); else await ref.set({ [book]: n }); return true } catch { return false }
}
export async function deleteNote(book: string): Promise<boolean> {
  if (online) { const { uid } = whoIs(), { error } = await sb!.from('reviews').delete().eq('user_id', uid).eq('comic_id', book); if (error) return false; const mine = { ...state.readers[uid] }; delete mine[book]; put({ readers: { ...state.readers, [uid]: mine } }); return true }
  const shared = !!(state.me && state.readers[state.me]?.[book])
  if (shared) { try { await db!.doc('notes/' + state.me).update({ [book]: null }) } catch { return false } }
  keep(book, null); return true
}
export const getDraft = (book: string) => read<Partial<Note> | null>(DRAFT + book, null)
export const setDraft = (book: string, n: Partial<Note> | null) => write(DRAFT + book, n)
