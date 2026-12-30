import { useSyncExternalStore } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { call, online, sb } from '../backend/client'
import { onIdentity, whoIs } from '../backend/identity'
import { seatOfMine, tellPlace, type Place } from '../backend/place'
import { fetchReader, isBlocked, live, readerOf } from '../live/store'
import type { Reader } from '../live/types'
import { solo } from '../solo/store'
/* Read Together: two people in two seats side by side, with one comic and one page. The question, the seat that is held for it, and the
   page are all kept by the database; this only shows them. It has nothing to do with private messages, which go on or end by themselves. */
export interface Pair { id: string; other: Reader; comic: string; turned: number; version: number; /** Who turned last. */ mine: boolean }
export interface Wish { id: string; who: Reader; until: number }
export interface PairState { pair: Pair | null; /** Those who ask me. */ asks: Wish[]; /** What I have asked. */ sent: Wish | null; /** Where to sit down, now that somebody said yes. */ go: Place | null; busy: boolean; note: string }
interface PRow { id: string; a: string; b: string; comic_id: string | null; turned: number; version: number; turned_by: string | null }
interface QRow { id: string; from_id: string; to_id: string; state: 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired'; hold: string | null; expires_at: string }
let state: PairState = { pair: null, asks: [], sent: null, go: null, busy: false, note: '' }
const subs = new Set<() => void>(), put = (p: Partial<PairState>) => { state = { ...state, ...p }; subs.forEach(f => f()) }
export const usePair = () => useSyncExternalStore(f => { subs.add(f); boot(); return () => { subs.delete(f) } }, () => state)
export const pairing = () => state
let booted = false, run = 0, ch: RealtimeChannel | null = null, noteT = 0
const tellMe = (note: string) => { put({ note }); clearTimeout(noteT); if (note) noteT = window.setTimeout(() => put({ note: '' }), 7000) }
export const hushNote = () => { if (state.note) put({ note: '' }) }
function boot() { if (booted || !sb) return; booted = true; onIdentity(() => { put({ pair: null, asks: [], sent: null, go: null }); void begin() }); setInterval(() => { const t = Date.now(); if (state.asks.some(a => a.until < t)) put({ asks: state.asks.filter(a => a.until >= t) }); if (state.sent && state.sent.until < t) { const { who } = state.sent; put({ sent: null }); tellMe(`${who.name} has not answered. You can ask again.`) } }, 1000) }
async function begin() {
  const r = ++run, uid = whoIs().uid; if (ch) void sb!.removeChannel(ch); const c = ch = sb!.channel('reading together:' + uid).on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'reading_pairs' }, p => { if (r === run && (p.old as Partial<PRow>).id === state.pair?.id) parted() }) // the end of a pair carries nothing but its id
  for (const k of ['a', 'b']) c.on('postgres_changes', { event: '*', schema: 'public', table: 'reading_pairs', filter: `${k}=eq.${uid}` }, p => { if (r === run && p.eventType !== 'DELETE') void took(p.new as PRow) })
  for (const k of ['from_id', 'to_id']) c.on('postgres_changes', { event: '*', schema: 'public', table: 'seat_requests', filter: `${k}=eq.${uid}` }, p => { if (r === run && p.eventType !== 'DELETE') void asked(p.new as QRow) })
  c.subscribe(s => { if (r !== run) return; if (s === 'SUBSCRIBED') void catchUp(r); else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') setTimeout(() => { if (r === run && c.state !== 'joined') void begin() }, 6000) })
}
async function catchUp(r = run) {
  const [p, q] = await Promise.all([sb!.from('reading_pairs').select('*'), sb!.from('seat_requests').select('*').eq('state', 'pending')]); if (r !== run || p.error || q.error) return
  const row = (p.data as PRow[])[0]; if (row) await took(row); else if (state.pair) parted(); const l = q.data as QRow[]; for (const x of l) await asked(x); put({ asks: state.asks.filter(a => l.some(x => x.id === a.id)), sent: state.sent && l.some(x => x.id === state.sent!.id) ? state.sent : null })
}
const card = async (id: string) => await fetchReader(id).catch(() => null) ?? readerOf(id)!
async function took(n: PRow) {
  const uid = whoIs().uid, id = n.a === uid ? n.b : n.a, o = state.pair; if (o?.id === n.id && n.version <= o.version) return; const other = o?.id === n.id ? o.other : await card(id); if (state.pair?.id === n.id && n.version <= state.pair.version) return
  if (o?.id !== n.id && state.sent) { const p = await seatOfMine().catch(() => null); if (p && !(p.kind === 'round' && live().mine?.id === p.session) && !(p.kind === 'solo' && solo().mine === p.n)) put({ go: p }) } // the seat that was held while I waited
  put({ pair: { id: n.id, other, comic: n.comic_id ?? '', turned: n.turned, version: n.version, mine: n.turned_by === uid }, sent: null })
}
export const arrived = () => put({ go: null })
function parted() { const o = state.pair; put({ pair: null }); if (o && !leaving && (live().mine || solo().mine !== null)) tellMe(`${o.other.name} has left. You can go on reading.`) }
async function asked(n: QRow) {
  const uid = whoIs().uid, until = Date.parse(n.expires_at)
  if (n.from_id === uid) {
    if (n.state === 'pending') { if (state.sent?.id !== n.id) { const who = await card(n.to_id); put({ sent: { id: n.id, who, until } }) } return }
    if (state.sent?.id !== n.id) return; const { who } = state.sent; if (n.state === 'accepted') return // the pair itself arrives in a moment, and takes me to my seat
    put({ sent: null }); if (n.state === 'declined') tellMe(`${who.name} would rather keep reading alone for now.`); else if (n.state === 'cancelled' && !back) tellMe(`${who.name} is not there any more.`); back = false; return
  }
  if (n.state !== 'pending') { if (state.asks.some(a => a.id === n.id)) put({ asks: state.asks.filter(a => a.id !== n.id) }); return }
  if (state.asks.some(a => a.id === n.id)) return; const who = await card(n.from_id); if (isBlocked(who)) return void call('answer_pair', { p_id: n.id, p_yes: false }).catch(() => { }); put({ asks: [...state.asks.filter(a => a.id !== n.id), { id: n.id, who, until }] })
}
/* ---------- asking and answering ---------- */
const WHY: Record<string, (n: string) => string> = {
  far: n => `Walk up to ${n} first. You can ask when you are close.`, gone: n => `${n} is not sitting any more.`, no: n => `${n} would rather keep reading alone for now.`, taken: n => `The seat beside ${n} is taken.`, held: n => `Somebody else has just asked ${n}. Try again in a minute.`, busy: n => `${n} is already reading together with somebody.`,
  busy_me: () => 'You are already reading together with somebody.', group: () => 'At a long table everybody reads together. Reading in twos is for the other seats.', none: () => 'There is no seat beside this one.', stand: n => `Get up first, then walk over to ${n}.`, hidden: () => 'Nobody can see you right now. Turn off "Hide that I am here" to ask.',
}
let back = false
export async function askPair(who: Reader) {
  if (!online || state.busy || state.sent) return; put({ busy: true, note: '' }); back = false
  try { await tellPlace(); const r = await call<string>('ask_pair', { p_to: who.id }); if (r !== 'asked') tellMe(WHY[r]?.(who.name) ?? 'That did not work. Try again in a moment.'); else { if (!pairing().sent) put({ sent: { id: '', who, until: Date.now() + 9e4 } }); const { data } = await sb!.from('seat_requests').select('*').eq('state', 'pending').eq('from_id', whoIs().uid).maybeSingle(); if (data && pairing().sent) put({ sent: { id: (data as QRow).id, who, until: Date.parse((data as QRow).expires_at) } }); else if (pairing().sent?.id === '') void catchUp() } }
  catch (e) { tellMe(/slow_down/.test(String((e as Error).message)) ? 'That was a lot at once. Wait a little and try again.' : 'Your request could not be delivered.') } finally { put({ busy: false }) }
}
export function unaskPair() { if (!state.sent) return; back = true; put({ sent: null }); void call('cancel_pair').catch(() => { }) }
/** Yes or no. The comic in my hands becomes the comic of both. */
export async function answerPair(id: string, yes: boolean, comic = '', turned = 0) {
  const a = state.asks.find(q => q.id === id); if (!a) return; put({ asks: state.asks.filter(q => q.id !== id) })
  try { const r = await call<string>('answer_pair', { p_id: id, p_yes: yes, p_comic: comic || null, p_turned: turned }); if (yes && r !== 'yes') tellMe(r === 'taken' ? 'The seat beside you is taken now.' : `${a.who.name} is not waiting any more.`); else if (yes) void catchUp() } catch { tellMe('That did not reach them. Try again in a moment.'); void catchUp() }
}
/* ---------- the page ---------- */
let turning = false, want: { turned: number; comic?: string } | null = null
/** I have turned the page, or taken another comic. If the other was faster, theirs counts and mine is forgotten. */
export function turnTo(turned: number, comic?: string) { if (!state.pair) return; want = { turned, comic }; if (!turning) void send() }
async function send() {
  turning = true
  while (want && state.pair) {
    const w = want, p = state.pair; want = null
    try {
      const r = await call<PRow>('turn_pair', { p_version: p.version, p_turned: w.turned, p_comic: w.comic ?? null }), won = r.version === p.version + 1 && r.turned_by === whoIs().uid && r.turned === w.turned; if (!won) want = null
      if (state.pair?.id === r.id && r.version > state.pair.version) put({ pair: { ...state.pair, comic: r.comic_id ?? '', turned: r.turned, version: r.version, mine: won } }); else if (!won && state.pair?.id === r.id) put({ pair: { ...state.pair, mine: false } })
    } catch (e) { if (/no_pair/.test(String((e as Error).message))) { want = null; parted(); break } await new Promise(f => setTimeout(f, 1500)); want ??= w }
  } turning = false
}
/** I am about to get up myself, so nobody needs to tell me that we have parted. */
let leaving = false
export function leavingPair() { leaving = true; if (state.sent) unaskPair(); if (state.pair) put({ pair: null }); setTimeout(() => { leaving = false }, 3000) }
