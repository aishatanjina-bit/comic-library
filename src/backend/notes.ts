import { useSyncExternalStore } from 'react'
import { sb } from './client'
import { onIdentity, whoIs } from './identity'
/* My own notes, book by book. Every row carries my id and the database shows it to nobody else.
   What is being written is also kept in this browser until the database has confirmed it, so nothing is lost on a bad line. */
export interface BookNote { id: string; bookId: string; title: string; content: string; page: number | null; created: number; updated: number }
export type Saving = 'saving' | 'saved' | 'failed'
interface State { status: 'loading' | 'ready' | 'failed'; list: BookNote[]; saving: Record<string, Saving> }
let state: State = { status: 'loading', list: [], saving: {} }, owner = '', began = false; const subs = new Set<() => void>(), put = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach(f => f()) }
interface Row { id: string; book_id: string; title: string; content: string; page_number: number | null; created_at: string; updated_at: string }
const read = (r: Row): BookNote => ({ id: r.id, bookId: r.book_id, title: r.title, content: r.content, page: r.page_number, created: Date.parse(r.created_at), updated: Date.parse(r.updated_at) })
const stored = new Set<string>(), timers = new Map<string, number>(), lines = new Map<string, Promise<unknown>>()
const KEY = () => 'comic-library-unsaved-notes:' + owner, unsaved = (): Record<string, BookNote> => { try { return JSON.parse(localStorage.getItem(KEY()) ?? '{}') as Record<string, BookNote> } catch { return {} } }, hold = (n: BookNote | null, id: string) => { try { const u = unsaved(); if (n) u[id] = n; else delete u[id]; localStorage.setItem(KEY(), JSON.stringify(u)) } catch { /* private mode */ } }
const mark = (id: string, s: Saving) => put({ saving: { ...state.saving, [id]: s } }), same = (a: BookNote, b: BookNote) => a.title === b.title && a.content === b.content && a.page === b.page
/** Fetch everything of mine. Also run when the journal is opened, so that notes from another device are there. */
export async function loadNotes() {
  const me = owner; if (!sb || !me) return; const { data, error } = await sb.from('book_notes').select('*').eq('user_id', me).order('created_at', { ascending: false }).limit(1000); if (me !== owner) return
  if (error) { console.warn('Notes could not be fetched:', error.message); return put({ status: state.status === 'ready' ? 'ready' : 'failed' }) }
  const rows = (data as Row[]).map(read), mine = unsaved(); stored.clear(); rows.forEach(n => stored.add(n.id)); const list = rows.map(n => mine[n.id] ?? n), fresh = Object.values(mine).filter(n => !stored.has(n.id)); put({ status: 'ready', list: [...fresh, ...list].sort((a, b) => b.created - a.created) }); for (const n of Object.values(mine)) send(n.id, 0)
}
function begin() { if (began || !sb) return; began = true; onIdentity(m => { timers.forEach(t => clearTimeout(t)); timers.clear(); lines.clear(); stored.clear(); owner = m.uid; put({ status: 'loading', list: [], saving: {} }); void loadNotes() }); addEventListener('online', () => { for (const id of Object.keys(unsaved())) send(id, 0) }) }
export const useBookNotes = () => useSyncExternalStore(f => { subs.add(f); begin(); return () => { subs.delete(f) } }, () => state)
export const newNote = (bookId: string, page: number | null): BookNote => ({ id: crypto.randomUUID(), bookId, title: '', content: '', page, created: Date.now(), updated: Date.now() })
/** Change a note, or write a new one. It is saved a moment after you stop writing. */
export function writeNote(n: BookNote) { if (!owner) return; const v = { ...n, title: n.title.slice(0, 120), content: n.content.slice(0, 8000), updated: Date.now() }; hold(v, v.id); put({ list: state.list.some(q => q.id === v.id) ? state.list.map(q => q.id === v.id ? v : q) : [v, ...state.list] }); mark(v.id, 'saving'); send(v.id, 800) }
/** Do not wait any longer. */
export const flushNote = (id: string) => { if (timers.has(id)) send(id, 0) }
function send(id: string, after: number) { clearTimeout(timers.get(id)); timers.set(id, window.setTimeout(() => { timers.delete(id); lines.set(id, (lines.get(id) ?? Promise.resolve()).then(() => store(id)).catch(() => { })) }, after)) }
async function store(id: string) {
  const me = owner, n = state.list.find(q => q.id === id); if (!n || !sb || !me || me !== whoIs().uid) return; mark(id, 'saving')
  const body = { title: n.title, content: n.content, page_number: n.page }, { data, error } = stored.has(id) ? await sb.from('book_notes').update(body).eq('id', id).select('id') : await sb.from('book_notes').insert({ id, user_id: me, book_id: n.bookId, ...body }).select('id'); if (me !== owner) return
  if (error || !data?.length) { console.warn('Note not saved:', error?.message ?? 'it is gone'); mark(id, 'failed'); if (!error && stored.delete(id) || /Failed to fetch|NetworkError|Load failed/i.test(error?.message ?? '')) send(id, 6000); return }
  stored.add(id); const now = state.list.find(q => q.id === id); if (now && same(now, n)) { hold(null, id); mark(id, 'saved') }
}
export async function dropNote(id: string): Promise<boolean> {
  const n = state.list.find(q => q.id === id); if (!n || !sb) return true; clearTimeout(timers.get(id)); timers.delete(id); await lines.get(id); put({ list: state.list.filter(q => q.id !== id) }); hold(null, id); if (!stored.has(id)) return true
  const { error } = await sb.from('book_notes').delete().eq('id', id); if (error) { put({ list: [n, ...state.list].sort((a, b) => b.created - a.created) }); return false } stored.delete(id); return true
}
/* ---------- from My Notes back into a book ---------- */
let want: { id: string; page: number | null; note: string } | null = null; const ears = new Set<() => void>()
export const askFor = (id: string, page: number | null, note: string) => { want = { id, page, note }; ears.forEach(f => f()) }
export const wanted = () => { const w = want; want = null; return w }
export const onAsked = (f: () => void) => { ears.add(f); return () => { ears.delete(f) } }
