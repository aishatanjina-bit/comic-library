import { useSyncExternalStore } from 'react'
import { BOOKS } from '../data/books'
import { RoomTransport } from './room'
import { SampleTransport } from './sample'
import type { LiveTransport, Packet, Reaction, Reader, Session, Slip, Status, TransportEvents } from './types'
import { TABLES } from './types'
import { online } from '../backend/client'
import { onIdentity, saveCard } from '../backend/identity'
import { SupabaseTransport } from './supabase'
/* One place that knows who sits where. It merges every transport, keeps a table free for
   newcomers, and gives the screens a single snapshot to draw. */
export interface Burst { id: number; r: Reaction; x: number }
export interface Msg { id: string; text: string; me: boolean; /** When it was written, by the database's clock, in UTC. Not known until the database has it. */ at?: string; r?: Reaction | null; mineR?: Reaction | null }
/** A private conversation. Nothing starts until somebody asks and the other says yes. */
export interface Talk { id: string; /** Which conversation with this person. The next one starts empty, under another id. */ cid?: string; who: Reader; state: 'asked' | 'incoming' | 'open' | 'declined' | 'ended'; seat: 'asked' | 'incoming' | null; msgs: Msg[]; unread: number }
export interface Privacy { status: Status; hush: boolean; hidden: boolean; asks: boolean; seats: boolean; blocked: { rid: string; name: string }[] }
export interface LiveState { talks: Talk[]; talk: string | null; beside: string | null; privacy: Privacy; me: Reader; sessions: Session[]; mine: Session | null; watching: string | null; slips: Slip[]; bursts: Burst[]; connected: boolean; note: string; full: boolean }
const read = <T,>(k: string): Partial<T> => { try { return JSON.parse(localStorage.getItem(k) ?? '{}') as Partial<T> ?? {} } catch { return {} } }, keep = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode */ } }
const WHO = 'comic-library-reader', PRIVACY = 'comic-library-privacy'
function whoAmI(): Reader { const w = read<Reader>(WHO), rid = w.rid || Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join(''); if (!w.rid) keep(WHO, { ...w, rid }); return { id: 'me', name: w.name ?? '', avatar: w.avatar ?? 5, bio: w.bio, rid } }
let state: LiveState = { talks: [], talk: null, beside: null, me: whoAmI(), privacy: { status: 'chat', hush: false, hidden: false, asks: true, seats: true, blocked: [], ...read<Privacy>(PRIVACY) }, sessions: [], mine: null, watching: null, slips: [], bursts: [], connected: false, note: '', full: false }
const subs = new Set<() => void>(), put = (p: Partial<LiveState>) => { state = { ...state, ...p }; subs.forEach(f => f()) }
export const useLive = () => useSyncExternalStore(f => { subs.add(f); boot(); return () => { subs.delete(f) } }, () => state)
export const live = () => state

/** A chair in the lounge: every table has two. */
const chairOf = (s: Session) => s.table * 2 + (s.chair ?? 0)
/* On the real site there are no invented readers: the sample transport is never opened. */
const sample = new SampleTransport(), cloud = online ? new SupabaseTransport() : null, room: RoomTransport | SupabaseTransport = cloud ?? new RoomTransport(), known = new Map<LiveTransport, Session[]>(); let booted = false, n = 0
const via = (id: string): LiveTransport => known.get(sample)?.some(s => s.id === id) ? sample : room
function merge() {
  const real = known.get(room) ?? [], mine = state.mine, taken = new Map<number, Session>(), byAge = [...(mine ? [mine] : []), ...real].sort((a, b) => a.since - b.since || (a.id < b.id ? -1 : 1))
  for (const s of byAge) if (!taken.has(chairOf(s)) && !(cloud && mine && s !== mine && s.id === mine.id)) taken.set(chairOf(s), s)
  if (cloud && mine) taken.set(chairOf(mine), mine) // the database has already decided whose chair it is
  // two people reached for the same chair: the later one moves along
  if (!cloud && mine && taken.get(chairOf(mine)) !== mine) { const free = TABLES.findIndex((_, i) => !taken.has(i * 2)); if (free < 0) { put({ note: 'Someone sat down first, and every table is taken.' }); return stop() } state = { ...state, mine: { ...mine, table: free }, note: `Someone sat down first, so you are now at the ${TABLES[free]}.` }; tellRoom(); taken.set(free * 2, state.mine!) }
  // sample readers give up their seats so that one table is always open
  for (const s of known.get(sample) ?? []) if (!taken.has(chairOf(s)) && (taken.size < TABLES.length - 1 || s.id === state.watching)) taken.set(chairOf(s), s)
  if (!cloud && state.mine?.guest && !state.mine.guest.sample && !real.some(q => q.id === state.mine!.guest!.id) && !room.has(state.mine.guest.id)) { state = { ...state, mine: { ...state.mine, guest: null } }; tellRoom() } // they left the page
  const m = state.mine; if (m) taken.set(chairOf(m), { ...m, mine: true, viewers: room.viewersOf(m.id) })
  put({ sessions: [...taken.values()].sort((a, b) => chairOf(a) - chairOf(b)), full: taken.size >= TABLES.length * (cloud ? 2 : 1) })
}
const on = (t: LiveTransport): TransportEvents => ({
  sessions: l => { known.set(t, l.filter(s => s.hush || BOOKS.some(b => b.id === s.book))); merge() },
  slip: (id, s) => { if (id === state.watching || id === state.mine?.id) put({ slips: [...state.slips, s].slice(-30) }) },
  react: (id, r) => { if (id === state.watching || id === state.mine?.id) burst(r) },
  packet: (from, p) => hear(t, from, p),
})
function burst(r: Reaction) { const b = { id: ++n, r, x: Math.random() }; put({ bursts: [...state.bursts, b].slice(-14) }); setTimeout(() => put({ bursts: state.bursts.filter(q => q.id !== b.id) }), 2600) }
function boot() {
  if (booted) return; booted = true; if (!cloud) { void sample.open(on(sample)); void room.open(on(room)).then(ok => { put({ connected: ok }); if (state.me.name) room.introduce(state.me) }); return }
  cloud.extra({
    me: (me, p) => put({ me, privacy: p }), link: connected => put({ connected }), trouble: note => put({ note }),
    seated: (s, moved, elsewhere) => { const m = state.mine; if (!m) return; if (!s) { state = { ...state, mine: null, note: elsewhere ? 'You are reading in another tab, so this chair is free again.' : 'Every table is taken right now. Try again when somebody leaves.' }; if (!elsewhere) room.publish(null); return merge() } state = { ...state, mine: { ...m, id: s.id, table: s.table, chair: s.chair, guest: s.guest }, ...(moved && { note: `Someone sat down first, so you are now at the ${TABLES[s.table]}.` }) }; merge() },
    restore: (l, all) => put({ talks: [...l.map(t => { const o = find(t.who.id); return { id: t.who.id, ...t, seat: t.seat ?? (all ? null : o?.seat ?? null), unread: state.talk === t.who.id ? 0 : t.unread } }), ...state.talks.filter(t => !l.some(q => q.who.id === t.id) && !(all && (t.state === 'open' || t.state === 'incoming')))] }),
    thread: (to, cid) => { const t = find(to); if (t && !t.cid) talkWith(t.who, { cid }) },
    own: (to, cid, m) => { const t = find(to); if (!t || t.cid && t.cid !== cid) return; const o = t.msgs.find(q => q.id === m.id); if (!o) talkWith(t.who, { cid, ...add(t, { ...m, me: true }) }); else if (!o.at && m.at) talkWith(t.who, { msgs: inOrder(t.msgs.map(q => q === o ? { ...o, at: m.at } : q)) }) },
    slips: (id, l) => { if (id === state.watching || id === state.mine?.id) put({ slips: [...l, ...state.slips.filter(s => !l.some(q => q.id === s.id || q.me && s.me && q.text === s.text))].slice(-30) }) },
  }); onIdentity(() => { state = { ...state, mine: null, watching: null, beside: null, talks: [], talk: null, slips: [] }; merge() }); void cloud.open(on(cloud))
}
/** What the others may see of my seat: nothing at all while I am hidden. */
/** Whether I am hidden, the database minds by itself, and my chair stays mine. A page without it has no other way than to keep silent. */
const tellRoom = () => { if (cloud) { if (state.mine) room.publish(state.mine) } else room.publish(state.privacy.hidden ? null : state.mine) }

type Seat = Pick<Session, 'table' | 'reader' | 'book' | 'turned' | 'live' | 'paused' | 'mode' | 'chat'>
const terms = (): Pick<Session, 'status' | 'hush' | 'asks' | 'seats'> => { const p = state.privacy; return { status: p.status, hush: p.hush, asks: p.asks, seats: p.seats } }
let callers = 0
export function sit(s: Seat) {
  introduce({ name: s.reader.name, avatar: s.reader.avatar }); state = { ...state, mine: { ...s, ...terms(), guest: null, id: room.me ?? 'me', viewers: 0, since: Date.now(), mine: true }, slips: [], note: '' }; tellRoom(); merge()
  // the prototype sends one pretend visitor per sitting, so that asking for a chair can be seen from the owner's side
  if (cloud) return; const n0 = ++callers; setTimeout(() => { const m = state.mine; if (n0 === callers && m && !m.guest && m.seats && m.status !== 'away' && !state.privacy.hidden) sample.visit() }, 45000)
}
export function change(p: Partial<Pick<Session, 'book' | 'turned' | 'paused' | 'chat' | 'live' | 'mode' | 'guest'>>) { if (!state.mine) return; state = { ...state, mine: { ...state.mine, ...p } }; tellRoom(); merge() }
export function stop() { const g = state.mine?.guest; if (g && !cloud) void tell(g.id, { k: 'leave' }); state = { ...state, mine: null, slips: [] }; room.publish(null); merge() }
/** Somebody said yes: the database has sat me down beside them already. */
export function beSeated(id: string, table: number, chair: number, book: string, guest: Reader) { if (!cloud || state.mine) return; const o = state.sessions.find(s => s.reader.id === guest.id); state = { ...state, mine: { id, table, chair, book, guest, reader: { ...state.me, id: 'me' }, turned: 0, live: o?.live ?? false, paused: false, mode: 'silent', chat: o?.chat ?? false, ...terms(), viewers: 0, since: Date.now(), mine: true }, slips: [], note: '' }; cloud.adopt(id, state.mine!); merge() }

/** Out of the hall: the chair, the reading, whoever I was following and the open letter all end together. */
export function depart() { if (state.watching || state.beside) { if (state.beside) leaveSeat(); else watch(null) } if (state.mine) stop(); if (state.talk) put({ talk: null }) }

/* ---------- who I am, and what I let others see ---------- */
export function introduce(p: Partial<Reader>) { const me = { ...state.me, ...p, name: (p.name ?? state.me.name) || 'A reader' }; keep(WHO, { name: me.name, avatar: me.avatar, bio: me.bio, rid: me.rid }); put({ me }); if (cloud) void saveCard({ name: p.name === undefined ? undefined : p.name, avatar: p.avatar, bio: p.bio }).then(() => room.introduce(me)).catch(() => put({ note: 'Your card could not be saved.' })); else room.introduce(me) }
/** Another face, without a word about the name. */
export function dress(avatar: number) { put({ me: { ...state.me, avatar } }); void saveCard({ avatar }).then(() => room.introduce(state.me)).catch(() => { }) }
export function setPrivacy(p: Partial<Privacy>) { const privacy = { ...state.privacy, ...p }; if (cloud) void cloud.prefs(p).catch(() => put({ note: 'Your choice could not be saved. Check your connection.' })); else keep(PRIVACY, privacy); state = { ...state, privacy }; if (state.mine) state = { ...state, mine: { ...state.mine, ...terms() } }; tellRoom(); merge() }
export const isBlocked = (r: Reader) => state.privacy.blocked.some(b => b.rid === (r.rid ?? r.id))
export function block(r: Reader) { if (cloud) void cloud.block(r.id, true).catch(() => put({ note: 'The block could not be saved.' })); if (!isBlocked(r)) setPrivacy({ blocked: [...state.privacy.blocked, { rid: r.rid ?? r.id, name: r.name }] }); if (state.mine?.guest?.id === r.id) { if (!cloud) void tell(r.id, { k: 'leave' }); change({ guest: null }) } if (state.beside === r.id) leaveSeat(); if (state.talks.some(t => t.id === r.id && t.state !== 'ended')) void tell(r.id, { k: 'end' }); put({ talks: state.talks.filter(t => t.id !== r.id), talk: state.talk === r.id ? null : state.talk }) }
export const unblock = (rid: string) => { if (cloud) void cloud.block(rid, false).catch(() => put({ note: 'That could not be saved.' })); setPrivacy({ blocked: state.privacy.blocked.filter(b => b.rid !== rid) }) }

/* ---------- private conversations and the free chair ---------- */
const tell = async (id: string, p: Packet) => (id.startsWith('sample-') ? sample : room).tell(id, p), find = (id: string) => state.talks.find(t => t.id === id)
function talkWith(who: Reader, p: Partial<Talk>) { const o = find(who.id), t: Talk = { id: who.id, state: 'asked', seat: null, msgs: [], unread: 0, ...o, who, ...p }; put({ talks: [t, ...state.talks.filter(q => q.id !== who.id)] }) }
const drop = (id: string) => put({ talks: state.talks.filter(t => t.id !== id) })
/** By the time they were written; one that is still on its way comes last. */
const inOrder = (l: Msg[]) => l.map((m, i) => ({ m, i, t: m.at ? Date.parse(m.at) : Infinity })).sort((a, b) => a.t === b.t ? a.i - b.i : a.t - b.t).map(q => q.m)
const add = (t: Talk, m: Msg, unread = 0): Partial<Talk> => ({ msgs: inOrder([...t.msgs, cloud ? m : { ...m, at: new Date().toISOString() }]).slice(-80), unread: state.talk === t.id ? 0 : t.unread + unread })
/** A hello may come without a word. */
const said = (t: Talk, p: Packet & { k: 'ask' }): Partial<Talk> => p.text ? t.msgs.some(m => m.id === p.id) ? {} : add(t, { id: p.id ?? 'a' + ++n, text: p.text, me: false, at: p.at }, 1) : { msgs: t.msgs, unread: state.talk === t.id ? 0 : t.unread + 1 }
function hear(_t: LiveTransport, from: Reader, p: Packet) {
  if (isBlocked(from)) return // they are not told
  let t = find(from.id); const P = state.privacy, blank: Talk = { id: from.id, who: from, state: 'asked', seat: null, msgs: [], unread: 0 }
  // news of one conversation never touches another with the same person
  if (t && p.c && t.cid && t.cid !== p.c) { if (p.k !== 'ask') return; t = undefined; drop(from.id) }
  if (p.k === 'ask') { if (!P.asks || P.status === 'away') return void tell(from.id, { k: 'no' }); const b = t ?? blank; if (t?.state === 'asked') { talkWith(from, { state: 'open', cid: p.c, ...said(b, p) }); return void tell(from.id, { k: 'yes' }) } return talkWith(from, { state: t?.state === 'open' ? 'open' : 'incoming', cid: p.c, ...said(t && (t.state === 'open' || t.state === 'incoming') ? b : { ...blank, seat: b.seat }, p) }) }
  if (p.k === 'sit') { const m = state.mine; if (!m || m.guest || !P.seats || P.status === 'away' || P.hidden) return void tell(from.id, { k: 'seat-no' }); return talkWith(from, { state: t?.state ?? 'ended', seat: 'incoming', unread: (t?.unread ?? 0) + 1 }) }
  if (!t) return
  if (p.k === 'yes' && t.state === 'asked') talkWith(from, { state: 'open' })
  if (p.k === 'no' && t.state === 'asked') talkWith(from, { state: 'declined' })
  if (p.k === 'msg' && t.state === 'open' && !t.msgs.some(m => m.id === p.id)) { talkWith(from, add(t, { id: p.id, text: p.text, me: false, at: p.at }, 1)); if (state.talk === t.id) cloud?.seen(t.id) }
  if (p.k === 'react') talkWith(from, { msgs: t.msgs.map(m => m.id === p.id && m.me ? { ...m, r: p.r } : m) })
  if (p.k === 'seat-yes' && t.seat === 'asked') { talkWith(from, { seat: null, state: 'open' }); const s = state.sessions.find(q => q.reader.id === from.id); if (s) { put({ beside: from.id }); if (from.sample) sample.seatFor(from.id, { ...state.me, id: 'me' }); watch(s.id) } }
  if (p.k === 'seat-no' && t.seat === 'asked') { talkWith(from, { seat: null }); put({ note: `${from.name} would rather keep the table for now.` }) }
  if (p.k === 'leave') { if (state.mine?.guest?.id === from.id) change({ guest: null }); if (state.beside === from.id) leaveSeat(false) }
  if (p.k === 'end') talkWith(from, { state: 'ended', seat: null })
}
export async function sayHello(who: Reader, text: string) { const m = text.trim().slice(0, 140); if (!m && !cloud) return; const o = find(who.id), id = crypto.randomUUID(), going = o?.state === 'open' || o?.state === 'asked' || o?.state === 'incoming'; talkWith(who, { state: o?.state === 'open' ? 'open' : 'asked', cid: going ? o.cid : undefined, unread: 0, msgs: [...(going ? o.msgs : []), ...(m ? [{ id, text: m, me: true, ...(!cloud && { at: new Date().toISOString() }) }] : [])] }); put({ talk: who.id }); const r = await tell(who.id, { k: 'ask', text: m, id }); if (r === 'far') { put({ talks: state.talks.filter(t => t.id !== who.id), talk: state.talk === who.id ? null : state.talk, note: `Walk up to ${who.name} first. You can say hello when you are close.` }) } else if (!r) { talkWith(who, { state: 'ended' }); put({ note: 'Your message could not be delivered.' }) } }
export function answer(id: string, yes: boolean) { const t = find(id); if (!t) return; void tell(id, { k: yes ? 'yes' : 'no' }); if (yes) { talkWith(t.who, { state: 'open', unread: 0 }); put({ talk: id }) } else put({ talks: state.talks.filter(q => q.id !== id), talk: state.talk === id ? null : state.talk }) }
export async function write(id: string, text: string) { const t = find(id), m = text.trim().slice(0, 280); if (!t || t.state !== 'open' || !m) return; const q = { id: crypto.randomUUID(), text: m, me: true }; talkWith(t.who, add(t, q)); if (!await tell(id, { k: 'msg', id: q.id, text: m, c: t.cid })) { if (cloud) { const w = find(id); if (w) talkWith(w.who, { msgs: w.msgs.filter(x => x.id !== q.id) }); return put({ note: 'That message was not sent. Try again in a moment.' }) } talkWith(t.who, { state: 'ended' }); put({ note: `${t.who.name} has left the library.` }) } }
export function reactTo(id: string, msg: string, r: Reaction) { const t = find(id), m = t?.msgs.find(q => q.id === msg); if (!t || !m || m.me) return; const v = m.mineR === r ? null : r; talkWith(t.who, { msgs: t.msgs.map(q => q.id === msg ? { ...q, mineR: v } : q) }); void tell(id, { k: 'react', id: msg, r: v }) }
export function openTalk(id: string | null) { if (id) cloud?.seen(id); put({ talk: id, talks: state.talks.map(t => t.id === id ? { ...t, unread: 0 } : t) }) }
export function endTalk(id: string) { const t = find(id); if (t && t.state !== 'ended' && t.state !== 'declined') void tell(id, { k: 'end' }); put({ talks: state.talks.filter(q => q.id !== id), talk: state.talk === id ? null : state.talk }) }
/** Ask for the free chair. Nobody sits down before the owner says yes. */
export async function askSeat(who: Reader) { const o = find(who.id); talkWith(who, { state: o?.state ?? 'ended', seat: 'asked' }); if (!await tell(who.id, { k: 'sit' })) { talkWith(who, { seat: null }); put({ note: 'Your request could not be delivered.' }) } }
export function dropSeat(id: string) { const t = find(id); if (t) talkWith(t.who, { seat: null }) }
export function giveSeat(id: string, yes: boolean) { const t = find(id); if (!t || !state.mine) return; void tell(id, { k: yes && !state.mine.guest ? 'seat-yes' : 'seat-no' }); talkWith(t.who, { seat: null, state: yes ? 'open' : t.state, unread: 0 }); if (yes && !state.mine.guest) change({ guest: t.who }) }
export function leaveSeat(say = true) { const id = state.beside; if (!id) return; put({ beside: null }); if (say) void tell(id, { k: 'leave' }); else if (id.startsWith('sample-')) sample.seatFor(id, null); watch(null) }
export function sendAway() { const g = state.mine?.guest; if (!g) return; void tell(g.id, { k: 'leave' }); change({ guest: null }) }
export function watch(id: string | null) { if (state.watching) via(state.watching).watch(null); state = { ...state, watching: id, slips: [], bursts: [], note: '' }; if (id) via(id).watch(id); merge() }
export async function say(text: string, from: string) { const t = text.trim().slice(0, 140), id = state.watching ?? state.mine?.id; if (!t || !id) return; const mine = 'me' + ++n; put({ slips: [...state.slips, { id: mine, from: 'You', text: t, me: true }].slice(-30) }); if (!await via(id).say(id, t, from)) put({ slips: state.slips.filter(s => s.id !== mine), note: cloud ? 'Your note was not passed. Notes may be closed, or you sent several at once.' : 'Your note could not be passed. Only people with Contributor access can write here.' }) }
export function react(r: Reaction) { const id = state.watching ?? state.mine?.id; burst(r); if (id) void via(id).react(id, r) }
export const clearNote = () => put({ note: '' })

/** A person standing in the hall, for the card and a hello. */
export const readerOf = (id: string): Reader | null => cloud ? cloud.card(id) : null
export const fetchReader = (id: string) => cloud ? cloud.profile(id) : Promise.resolve(null)
