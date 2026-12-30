import { useSyncExternalStore } from 'react'
import { address, call, online, publicKey, sb } from '../backend/client'
import { onIdentity, whoIs } from '../backend/identity'
import { library } from '../backend/presence'
import { fetchReader, isBlocked, live, readerOf, setPrivacy } from '../live/store'
import type { Reader } from '../live/types'
import type { RealtimeChannel } from '@supabase/supabase-js'
/* The long tables: up to six readers, one comic, one conversation. The database decides who gets which chair, who turns the page
   for all, and who may read what is said. A chair only counts while its reader is really in the building. */
export const LONG = ['Lamplight Table', 'Atlas Table', 'Inkwell Table', 'Evening Table'], SEATS = 6
export interface Member { id: string; seat: number; turned: number; open: boolean; me: boolean; who: Reader }
export interface Group { table: number; id: string; comic: string; reading: boolean; lead: string; turned: number; since: string | null; members: Member[] }
export interface Said { id: string; from: string; name: string; text: string; me: boolean; at?: string }
export interface GroupState { /** wait: not known yet. off: this library has no long tables to share. */ state: 'wait' | 'on' | 'off'; groups: (Group | null)[]; mine: { table: number; id: string } | null; said: Said[]; unread: number; open: boolean; busy: boolean; note: string }
interface GRow { id: string; table_id: number; comic_id: string | null; reading: boolean; lead_id: string | null; turned: number; started_at: string | null }
interface MRow { group_id: string; user_id: string; seat: number; turned: number; open: boolean; got: number }
interface SRow { id: string; group_id: string; sender_id: string; sender_name: string; body: string; created_at: string }
let state: GroupState = { state: online ? 'wait' : 'off', groups: [null, null, null, null], mine: null, said: [], unread: 0, open: false, busy: false, note: '' }
const subs = new Set<() => void>(), put = (p: Partial<GroupState>) => { state = { ...state, ...p }; subs.forEach(f => f()) }
export const useGroups = () => useSyncExternalStore(f => { subs.add(f); boot(); return () => { subs.delete(f) } }, () => state)
export const groups = () => state
/** Told whenever somebody at a table says something, so that the others can look up. */
export const ears = new Set<(table: number, id: string) => void>()

const G = new Map<string, GRow>(), M = new Map<string, MRow>(); let ch: RealtimeChannel | null = null, run = 0, beat = 0, token = '', line: Promise<unknown> = Promise.resolve(), booted = false, page = { turned: 0, open: false }, sentPage = '', pageT = 0
const then = <T,>(f: () => Promise<T>) => { const p = line.then(f, f); line = p.catch(() => { }); return p }
const met = new Set<string>()
function push() {
  const uid = whoIs().uid, list: (Group | null)[] = [null, null, null, null]
  for (const g of G.values()) {
    const members = [...M.values()].filter(m => m.group_id === g.id && here(m)).sort((a, b) => a.seat - b.seat).map(m => { if (!met.has(m.user_id)) { met.add(m.user_id); void fetchReader(m.user_id).then(() => push()).catch(() => met.delete(m.user_id)) } return { id: m.user_id, seat: m.seat, turned: m.turned, open: m.open, me: m.user_id === uid, who: m.user_id === uid ? { ...live().me, id: uid, rid: uid } : readerOf(m.user_id)! } })
    if (members.length) list[g.table_id] = { table: g.table_id, id: g.id, comic: g.comic_id ?? '', reading: g.reading, lead: g.lead_id ?? '', turned: g.turned, since: g.started_at, members }
  }
  put({ groups: list })
}
/** The row says who took the chair, Presence says whether they are in the building. A chair taken this moment gets a few seconds. */
function here(m: MRow) { if (m.user_id === whoIs().uid) return !!state.mine || library.elsewhere.has(m.group_id); if (!library.synced) return true; const p = library.people.get(m.user_id); if (p && (p.seat === undefined || p.seat === m.group_id)) return true; const age = Date.now() - m.got; if (age < 5000) { setTimeout(push, 5100 - age); return true } return false }
function boot() {
  if (booted || !sb) return; booted = true; sb.auth.onAuthStateChange((_, s) => { token = s?.access_token ?? '' }); void sb.auth.getSession().then(r => { token = r.data.session?.access_token ?? '' })
  library.on(() => { if (state.state === 'on') push() }); onIdentity(() => { drop(); put({ mine: null, said: [], unread: 0, open: false }); void begin() })
  addEventListener('pagehide', () => { if (state.mine && token) void fetch(`${address}/rest/v1/rpc/leave_group`, { method: 'POST', keepalive: true, headers: { apikey: publicKey, authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: '{}' }).catch(() => { }) })
  addEventListener('pageshow', e => { if (e.persisted && state.mine) void again() })
  library.onNap(asleep => { if (!state.mine) return; if (asleep) { clearInterval(beat); library.set({ seat: '' }); void then(() => call('leave_group')).catch(() => { }) } else void again() })
}
async function begin() {
  const r = ++run; if (ch) void sb!.removeChannel(ch); ch = null; G.clear(); M.clear(); const t = await sb!.from('group_tables').select('id').limit(1); if (r !== run) return
  if (t.error) { if (/does not exist|find the table|PGRST205|42P01/.test(t.error.message + t.error.code)) return put({ state: 'off' }); setTimeout(() => { if (r === run) void begin() }, 5000); return }
  const c = ch = sb!.channel('long tables:' + whoIs().uid), hear = <T extends object>(table: string, f: (n: T, kind: string, o: Partial<T>) => void) => c.on('postgres_changes', { event: '*', schema: 'public', table }, p => { if (r === run) f(p.new as T, p.eventType, p.old as Partial<T>) })
  hear<GRow>('reading_groups', (n, k, o) => { if (k === 'DELETE') G.delete(o.id!); else G.set(n.id, n); push() })
  hear<MRow>('group_members', (n, k, o) => { if (k === 'DELETE') { const m = M.get(o.user_id!); if (m && m.group_id === o.group_id) M.delete(o.user_id!); if (o.user_id === whoIs().uid && o.group_id === state.mine?.id) lost() } else { const was = M.get(n.user_id); M.set(n.user_id, { ...n, got: was?.group_id === n.group_id ? was.got : Date.now() }) } push() })
  hear<SRow>('group_messages', (n, k) => { if (k === 'INSERT') heard(n) })
  c.subscribe(s => { if (r !== run) return; if (s === 'SUBSCRIBED') void catchUp(r); else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') setTimeout(() => { if (r === run && c.state !== 'joined') void begin() }, 6000) })
}
async function catchUp(r: number) {
  const [g, m] = await Promise.all([sb!.from('reading_groups').select('*'), sb!.from('group_members').select('*')]); if (r !== run) return; if (g.error || m.error) { setTimeout(() => { if (r === run) void catchUp(r) }, 5000); return }
  G.clear(); M.clear(); for (const x of (g.data ?? []) as GRow[]) G.set(x.id, x); for (const x of (m.data ?? []) as MRow[]) M.set(x.user_id, { ...x, got: 0 }); put({ state: 'on' }); push()
  if (state.mine) { if (M.get(whoIs().uid)?.group_id === state.mine.id) void talk(state.mine.id); else lost() } else if (M.has(whoIs().uid)) { // left over from a page that ended badly, unless another tab of mine sits there
    for (let i = 0; i < 16 && !library.synced; i++) await new Promise(f => setTimeout(f, 250)); const row = M.get(whoIs().uid); if (r === run && !state.mine && row && !library.elsewhere.has(row.group_id)) void then(() => state.mine ? Promise.resolve() : call('leave_group')).catch(() => { })
  }
}
const order = (l: Said[]) => l.map((m, i) => ({ m, i, t: m.at ? Date.parse(m.at) : Infinity })).sort((a, b) => a.t === b.t ? a.i - b.i : a.t - b.t).map(q => q.m).slice(-120)
const words = (n: SRow): Said => ({ id: n.id, from: n.sender_id, name: readerOf(n.sender_id)?.name ?? n.sender_name, text: n.body, me: n.sender_id === whoIs().uid, at: n.created_at })
const muted = (id: string) => { const w = readerOf(id); return !!w && isBlocked(w) }
function heard(n: SRow) {
  if (n.group_id !== state.mine?.id || n.sender_id !== whoIs().uid && muted(n.sender_id)) return; const o = state.said.find(q => q.id === n.id), me = n.sender_id === whoIs().uid
  put({ said: order(o ? state.said.map(q => q === o ? words(n) : q) : [...state.said, words(n)]), unread: o || me || state.open ? state.unread : state.unread + 1 }); if (!me && !o) ears.forEach(f => f(state.mine!.table, n.sender_id))
}
/** What was said at this table since the group came together. */
async function talk(id: string) { const { data } = await sb!.from('group_messages').select('*').eq('group_id', id).order('created_at', { ascending: false }).limit(120); if (state.mine?.id !== id || !data) return; const l = (data as SRow[]).filter(n => !muted(n.sender_id)).map(words); put({ said: order([...l, ...state.said.filter(s => !l.some(q => q.id === s.id))]) }) }

/* ---------- my chair ---------- */
function drop() { clearInterval(beat); clearTimeout(pageT); library.set({ seat: '' }); sentPage = '' }
const REFUSED: Record<string, string> = { full: 'This table is full. All six chairs are taken.', closed: 'You cannot join this table.', slow_down: 'That was a lot at once. Wait a little and try again.' }
/** Take a chair: the one asked for if it is still free, else the next. Says whether there was one. */
export async function join(table: number, seat?: number): Promise<boolean> {
  if (state.busy) return false; put({ busy: true, note: '' }); if (live().privacy.hidden) setPrivacy({ hidden: false })
  try {
    let m: MRow | null = null; for (let i = 0; !m; i++) try { m = await then(() => call<MRow>('join_group', { p_table: table, p_seat: seat ?? null })) } catch (e) { if (i < 4 && /hidden/.test(String((e as Error).message))) { await new Promise(f => setTimeout(f, 400)); continue } throw e }
    if (!G.has(m.group_id)) { const { data } = await sb!.from('reading_groups').select('*').eq('id', m.group_id).maybeSingle(); if (data) G.set(m.group_id, data as GRow) }
    M.set(m.user_id, { ...m, got: Date.now() }); page = { turned: 0, open: false }; sentPage = ''; state = { ...state, mine: { table, id: m.group_id }, said: [], unread: 0, open: false, busy: false }; library.set({ seat: m.group_id }); clearInterval(beat)
    beat = window.setInterval(() => { if (state.mine) call<boolean>('keep_group', { p_turned: page.turned, p_open: page.open }).then(ok => { if (!ok) lost() }).catch(() => { }) }, 20e3); push(); void talk(m.group_id); return true
  } catch (e) { const k = Object.keys(REFUSED).find(q => String((e as Error).message).includes(q)); put({ busy: false, note: k ? REFUSED[k] : 'The chair could not be taken. Check your connection and try again.' }); return false }
}
export function leave() { if (!state.mine) return; const uid = whoIs().uid; drop(); M.delete(uid); put({ mine: null, said: [], unread: 0, open: false, note: '' }); push(); void then(() => state.mine ? Promise.resolve() : call('leave_group')).catch(() => { }) }
/** My chair has gone: I was away too long, or I sat down in another tab. */
let losing = 0
function lost() { clearTimeout(losing); losing = window.setTimeout(() => { const row = M.get(whoIs().uid); if (!state.mine || row?.group_id === state.mine.id) return; if (row) { drop(); put({ mine: null, said: [], unread: 0, open: false, note: 'You are sitting somewhere else in another tab, so this chair is free again.' }); push() } else void again() }, 700) }
async function again() { const t = state.mine?.table; if (t === undefined) return; const said = state.said, id = state.mine!.id, seat = M.get(whoIs().uid)?.seat; if (await join(t, seat)) { if (state.mine?.id === id) put({ said: order([...said, ...state.said.filter(s => !said.some(q => q.id === s.id))]) }) } else { drop(); put({ mine: null, said: [], open: false }); push() } }

/* ---------- reading together ---------- */
const group = () => state.mine ? state.groups[state.mine.table] : null
/** Where I am in the comic. The page turner's own page is everybody's page. */
export function onPage(turned: number, open: boolean) {
  if (!state.mine) return; page = { turned, open }; const uid = whoIs().uid, me = M.get(uid); if (me && (me.turned !== turned || me.open !== open)) { M.set(uid, { ...me, turned, open }); push() }
  clearTimeout(pageT); pageT = window.setTimeout(() => { const k = turned + ' ' + open, g = group(); if (k === sentPage || !g) return; sentPage = k; void then(async () => { await call('keep_group', { p_turned: turned, p_open: open }); if (open && turned > 0 && g.reading && g.lead === uid && g.turned !== turned) await call('turn_group', { p_turned: turned }) }).catch(() => { sentPage = '' }) }, 160)
}
const act = async (f: () => Promise<unknown>, sorry: string) => { put({ note: '' }); try { return await then(f) !== false } catch (e) { put({ note: /slow_down/.test(String((e as Error).message)) ? REFUSED.slow_down : /reading/.test(String((e as Error).message)) ? 'A reading is already going on. The page turner can choose another comic.' : sorry }); return false } }
export const start = (comic: string) => act(async () => { const g = await call<GRow>('start_group', { p_comic: comic }); if (g?.id) { G.set(g.id, g); sentPage = ''; push() } }, 'The reading could not be started. Try again in a moment.')
export const finish = () => act(() => call('end_group'), 'The reading could not be ended. Try again in a moment.')
export const handOver = (id: string) => act(() => call('lead_group', { p_to: id }), 'That did not work. Try again in a moment.')
export function openChat(on: boolean) { put({ open: on, ...(on && { unread: 0 }) }) }
export async function speak(text: string) {
  const t = text.trim().slice(0, 280), g = state.mine; if (!t || !g) return; const id = crypto.randomUUID(); put({ said: [...state.said, { id, from: whoIs().uid, name: 'You', text: t, me: true }], note: '' })
  try { const at = await call<string>('say_group', { p_id: id, p_text: t }); put({ said: order(state.said.map(s => s.id === id ? { ...s, at } : s)) }) } catch (e) { put({ said: state.said.filter(s => s.id !== id), note: /slow_down/.test(String((e as Error).message)) ? 'Slow down a little. That message was not sent.' : 'That message was not sent. Try again in a moment.' }) }
}
/** My own name or face has changed. */
export const redraw = () => { if (state.mine) push() }
export const quietNote = () => { if (state.note) put({ note: '' }) }
