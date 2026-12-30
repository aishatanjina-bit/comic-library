import { useSyncExternalStore } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { address, call, online, publicKey, sb } from '../backend/client'
import { every } from '../backend/clock'
import { onIdentity, whoIs } from '../backend/identity'
import { seatOfMine } from '../backend/place'
import { library } from '../backend/presence'
import { fetchReader, live, readerOf } from '../live/store'
import type { Reader } from '../live/types'
import { SOLO } from './plan'
/* Who sits on the sofas and by the window, and what they read. A private reader's name never leaves the database: the others get a closed
   seat, and this visitor also drops out of the list of who is here. */
export interface SoloSeat { seat: number; closed: boolean; id: string; who: Reader | null; comic: string; turned: number; since: string | null; me: boolean; /** Whom they read together with, in the seat beside. */ with: Reader | null }
export interface SoloState { state: 'wait' | 'on' | 'off'; seats: (SoloSeat | null)[]; mine: number | null; /** Others see only that the seat is taken. */ shut: boolean; note: string }
interface Row { seat_id: number; closed: boolean; reader_id: string | null; comic_id: string | null; turned: number; started_at: string | null; with_id?: string | null; got: number }
const KEY = 'comic-library-seat-private', read = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
let state: SoloState = { state: online ? 'wait' : 'off', seats: SOLO.map(() => null), mine: null, shut: read(), note: '' }
const subs = new Set<() => void>(), put = (p: Partial<SoloState>) => { state = { ...state, ...p }; subs.forEach(f => f()) }
export const useSolo = () => useSyncExternalStore(f => { subs.add(f); boot(); return () => { subs.delete(f) } }, () => state)
export const solo = () => state
const rows = new Map<number, Row>(), met = new Set<string>(); let ch: RealtimeChannel | null = null, run = 0, beat: (() => void) | null = null, token = '', booted = false, asleep = false, now = { comic: '', turned: 0 }, sent = '', due = 0, line: Promise<unknown> = Promise.resolve()
const then = <T,>(f: () => Promise<T>) => { const p = line.then(f, f); line = p.catch(() => { }); return p }, tag = (n: number) => 'solo:' + n
/** My own settings win: hidden is hidden here too. */
const secret = () => state.shut || live().privacy.hidden
/** The row says who took the seat, Presence whether they are still in the building. A private reader is in neither list, so there the database alone knows. */
function here(r: Row) { if (r.closed || !r.reader_id || r.seat_id === state.mine || !library.synced) return true; const p = library.people.get(r.reader_id); if (p && (p.seat === undefined || p.seat === tag(r.seat_id))) return true; const age = Date.now() - r.got; if (age < 5000) { setTimeout(push, 5100 - age); return true } return false }
function push() {
  const uid = whoIs().uid; put({ seats: SOLO.map((_, i) => {
    const r = rows.get(i), me = i === state.mine; if (!r || !here(r) || !me && r.reader_id === uid && !library.elsewhere.has(tag(i))) return null; const id = r.reader_id ?? ''; if (id && !me && !met.has(id)) { met.add(id); void fetchReader(id).then(() => push()).catch(() => met.delete(id)) }
    const w = r.with_id ?? ''; if (w && !met.has(w)) { met.add(w); void fetchReader(w).then(() => push()).catch(() => met.delete(w)) }
    return { seat: i, closed: r.closed, id, with: w ? w === uid ? { ...live().me, id: uid, rid: uid } : readerOf(w) : null, who: me ? { ...live().me, id: uid, rid: uid } : id ? readerOf(id) : null, comic: r.comic_id ?? '', turned: r.turned, since: r.started_at, me }
  }) })
}
function boot() {
  if (booted || !sb) return; booted = true; sb.auth.onAuthStateChange((_, s) => { token = s?.access_token ?? '' }); void sb.auth.getSession().then(r => { token = r.data.session?.access_token ?? '' })
  library.on(() => { if (state.state === 'on') push() }); onIdentity(() => { drop(); put({ mine: null }); void begin() })
  addEventListener('pagehide', () => { if (state.mine !== null && token) void fetch(`${address}/rest/v1/rpc/leave_quiet`, { method: 'POST', keepalive: true, headers: { apikey: publicKey, authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ p_seat: state.mine }) }).catch(() => { }) })
  addEventListener('pageshow', e => { if (e.persisted && state.mine !== null) void again() }); library.onNap(nap => { asleep = nap; if (state.mine === null) return; if (nap) { beat?.(); library.rise('solo'); void then(() => call('leave_quiet')).catch(() => { }) } else void again() })
  setInterval(() => { if (state.state === 'on' && !document.hidden && [...rows.values()].some(r => r.closed && r.seat_id !== state.mine)) void load(run) }, 40e3) // a private reader who has vanished without a word
}
async function begin() {
  const r = ++run; if (ch) void sb!.removeChannel(ch); ch = null; rows.clear(); const t = await sb!.from('quiet_seats').select('seat_id').limit(1); if (r !== run) return
  if (t.error) { if (/does not exist|find the table|PGRST205|42P01/.test(t.error.message + t.error.code)) return put({ state: 'off' }); setTimeout(() => { if (r === run) void begin() }, 5000); return }
  const c = ch = sb!.channel('quiet seats:' + whoIs().uid).on('postgres_changes', { event: '*', schema: 'public', table: 'quiet_seats' }, p => { if (r !== run) return; if (p.eventType === 'DELETE') { const i = (p.old as Partial<Row>).seat_id!; rows.delete(i); if (i === state.mine) lost() } else { const n = p.new as Row, o = rows.get(n.seat_id); rows.set(n.seat_id, { ...n, got: o?.reader_id === n.reader_id ? o.got : Date.now() }) } push() })
  c.subscribe(s => { if (r !== run) return; if (s === 'SUBSCRIBED') void load(r).then(() => { if (state.mine !== null && !rows.has(state.mine)) lost() }); else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') setTimeout(() => { if (r === run && c.state !== 'joined') void begin() }, 6000) })
}
async function load(r: number) {
  try { const l = await call<Row[]>('quiet_now'); if (r !== run) return; const was = new Map(rows); rows.clear(); for (const x of l) rows.set(x.seat_id, { ...x, got: was.get(x.seat_id)?.got ?? 0 }); put({ state: 'on' }); push() } catch { if (r === run && state.state === 'wait') setTimeout(() => { if (r === run) void load(r) }, 5000); return }
  const own = [...rows.values()].find(x => x.reader_id === whoIs().uid); if (own && state.mine === null) { for (let i = 0; i < 16 && !library.synced; i++) await new Promise(f => setTimeout(f, 250)); if (r === run && state.mine === null && !library.elsewhere.has(tag(own.seat_id))) void then(() => state.mine !== null ? Promise.resolve() : call('leave_quiet')).catch(() => { }) }
}
/* ---------- my seat ---------- */
function drop() { beat?.(); beat = null; clearTimeout(due); library.rise('solo'); sent = '' }
const show = (n: number) => { const s = secret(); library.sit('solo', tag(n), s) }
const seated = (n: number, shut: boolean) => { rows.set(n, { seat_id: n, closed: shut, reader_id: shut ? null : whoIs().uid, comic_id: null, turned: 0, started_at: null, got: Date.now() }); now = { comic: '', turned: 0 }; sent = ''; state = { ...state, mine: n }; show(n); beat?.(); beat = every(15e3, () => { void send().then(ok => { if (!ok) lost() }).catch(() => { }) }); push() }
/** Somebody said yes: the database has sat me down beside them already. */
export function beSeated(n: number) { if (state.mine === null) { seated(n, secret()); tell() } }
const send = async () => { const n = state.mine; if (n === null) return true; const k = [now.comic, now.turned, secret()].join(); const ok = await call<boolean>('keep_quiet', { p_seat: n, p_comic: now.comic || null, p_turned: now.turned, p_private: secret() }); if (ok) sent = k; return ok }
/** Take a seat. Says whether it was free. The seats still work without the database, only nobody sees it. */
export async function sit(n: number): Promise<boolean> {
  put({ note: '' }); if (state.state !== 'on') return true; const s = secret(); if (s) library.set({ veil: true }) // gone from sight before the first step, not after the last
  try { const shut = await then(() => call<boolean>('take_quiet', { p_seat: n, p_private: s })); seated(n, shut); return true }
  catch (e) { library.set({ veil: false }); put({ note: /taken/.test(String((e as Error).message)) ? 'Somebody has just sat down there.' : /slow_down/.test(String((e as Error).message)) ? 'That was a lot at once. Wait a little and try again.' : 'The seat could not be taken. Check your connection and try again.' }); return false }
}
export function rise() { const n = state.mine; if (n === null) return; drop(); rows.delete(n); put({ mine: null }); push(); void then(() => state.mine !== null ? Promise.resolve() : call('leave_quiet', { p_seat: n })).catch(() => { }) }
let losing = 0
function lost() { if (asleep) return; clearTimeout(losing); losing = window.setTimeout(() => { if (state.mine === null || rows.has(state.mine) && rows.get(state.mine)!.got > Date.now() - 600) return; void seatOfMine().then(p => { if (state.mine === null || p?.kind === 'solo' && p.n === state.mine) return; if (p) { drop(); put({ mine: null, note: 'You are sitting somewhere else in another tab.' }); push() } else void again() }).catch(() => { }) }, 700) }
async function again() { const n = state.mine; if (n === null) return; const keep = now; if (await sit(n)) { now = keep; sent = ''; tell() } else { drop(); put({ mine: null }); push() } }
function tell() { clearTimeout(due); due = window.setTimeout(() => { if (state.mine === null || sent === [now.comic, now.turned, secret()].join()) return; void then(send).then(ok => { if (!ok) lost() }).catch(() => { sent = '' }) }, 180) }
/** The comic in my hands, or '' when it is closed. */
export function reading(comic: string, turned: number) { if (state.mine === null) return; now = { comic, turned }; tell() }
/** Public or private, from this moment on, and for the next seat too. */
export function setShut(shut: boolean) { try { localStorage.setItem(KEY, shut ? '1' : '0') } catch { /* private mode */ } put({ shut }); if (state.mine !== null) { const n = state.mine; show(n); const r = rows.get(n); if (r) rows.set(n, { ...r, closed: secret(), reader_id: secret() ? null : whoIs().uid, ...(secret() && { comic_id: null, turned: 0, started_at: null }) }); push(); tell() } }
export const refresh = () => { if (state.mine !== null) { show(state.mine); push(); tell() } }
export const hush = () => { if (state.note) put({ note: '' }) }
