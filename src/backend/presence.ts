import type { RealtimeChannel } from '@supabase/supabase-js'
import { sb } from './client'
import { every } from './clock'
import { called, hashOf, onIdentity, whoIs, type Me } from './identity'
/* Everybody in the building, right now. Who is here travels as Realtime Presence, and every step as a broadcast.
   Neither is written to the database. A closed tab or a lost connection takes a visitor out of the list by itself. */
export interface Spot { floor: number; x: number; y: number; z: number; yaw: number }
/** What somebody has from the café. `drink` counts the drinks and then the food, and is what `state` is about; `cup` and `food` are what they hold meanwhile, 0 for nothing. */
export interface CupNote { drink: number; state: 'none' | 'hold' | 'put' | 'brew' | 'ready'; cup: number; food: number }
const CUP = ['none', 'hold', 'put', 'brew', 'ready'] as const, NOCUP: CupNote = { drink: 0, state: 'none', cup: 0, food: 0 }
/** `seat` is the sitting this visitor is in at this moment, or ''. A chair in the database only counts while its owner says the same here. */
export interface Visitor extends Spot { id: string; tab: string; name: string; avatar: number; area: string; inside: boolean; watch: string; seat?: string; cup: CupNote; at: number }
type Meta = Partial<Visitor> & { p?: number[] } // Supabase allows ten fields in one presence, so the place is a single list
const cupFrom = (p: unknown): CupNote => { const [, , , , , d, s, c, f] = Array.isArray(p) ? p : [], drink = Math.round(num(d, 0, 20)), state = CUP[Math.round(num(s, 0, 4))], food = Math.round(num(f, 0, 9)); return { drink, state, cup: Math.round(num(c, 0, 9)) || (state === 'hold' && !food ? drink : 0), food } }
const from = (p: unknown): Spot => { const [floor, x, y, z, yaw] = Array.isArray(p) ? p : []; return spot({ floor, x, y, z, yaw }) }
/** In place of a seat: this one has got up and is walking to the doors. */
export const OUT = '-'
const TAB = crypto.randomUUID().slice(0, 8), IDLE = 10 * 60e3, SEATED = 30 * 60e3, AWAY = 2 * 60e3
const str = (v: unknown, n: number) => typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n) : '', num = (v: unknown, a: number, b: number) => Math.max(a, Math.min(b, Number(v) || 0))
const spot = (d: Record<string, unknown>): Spot => ({ floor: Math.round(num(d.floor, 0, 3)), x: num(d.x, -14, 14), y: num(d.y, 0, 22), z: num(d.z, -52, 6), yaw: num(d.yaw, -1e4, 1e4) })
class Library {
  people = new Map<string, Visitor>(); joined = false
  /** True once the list of who is here has arrived. */
  synced = false
  /** Sittings that my other tabs or devices say they are in. */
  elsewhere = new Set<string>()
  /** How many other tabs or devices of mine are in the building. */
  twins = 0
  private ch: RealtimeChannel | null = null; private want = { inside: false, area: '', watch: '', seat: '', cup: NOCUP, hidden: false, /** In a private seat: here, but not to be seen. */ veil: false }; private here: Spot = { floor: 0, x: 0, y: 1.68, z: 0, yaw: 0 }; private sent: Spot | null = null; private tracked = ''; private asleep = false; private touched = Date.now(); private left = 0
  private subs = new Set<() => void>(); private ears = new Set<(to: string, kind: string, from: string) => void>(); private last = new Map<string, number>(); private timer = 0; private again = 0; private started = false
  start() {
    if (this.started || !sb) return; this.started = true; onIdentity(m => this.join(m)); const awake = () => { this.touched = Date.now(); if (this.asleep) { this.asleep = false; this.tell(true); this.naps.forEach(f => f(false)) } }
    for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) addEventListener(e, awake, { passive: true }); document.addEventListener('visibilitychange', () => { this.left = document.hidden ? Date.now() : 0; if (!document.hidden) awake() })
    addEventListener('pagehide', () => { void this.ch?.untrack() }); addEventListener('pageshow', e => { if (e.persisted) this.tell(true) }); addEventListener('online', () => { this.quiet = 15 }); every(5000, () => { this.listen(); this.pulse(); const seated = !!this.sitting; if (!this.asleep && (Date.now() - this.touched > (seated ? SEATED : IDLE) || !seated && this.left && Date.now() - this.left > AWAY)) /* somebody in a seat keeps it while they look at another tab */ { this.asleep = true; this.tracked = ''; void this.ch?.untrack(); this.naps.forEach(f => f(true)) } })
  }
  /** My own entry must come back to me in the list of who is here. If it does not, this connection hears nothing, however well it looks: start it again. */
  private told = 0; private quiet = 0
  private listen() {
    const m = whoIs(); if (!m.uid || this.asleep || document.hidden || !navigator.onLine) { this.quiet = 0; return } const deaf = this.joined ? !!this.tracked && Date.now() - this.told > 6000 && !this.ch?.presenceState()[m.uid] : true
    if (!deaf) { this.quiet = 0; return } this.quiet += 5; if (this.quiet >= (this.joined ? 5 : 20)) { this.quiet = 0; this.join(m) }
  }
  /** A sign of life now and then, also from people who stand still. Whoever falls silent (a dead battery, a tunnel) is taken out long before
      the server notices. The more people, the rarer the signs, to stay within what the plan allows. */
  private heard = new Map<string, { at: number; t: number }>()
  private beat() { return Math.max(15e3, this.people.size * 1500) }
  private hush() { return this.beat() * 2.4 }
  private pulse() {
    if (performance.now() - this.timer > this.beat()) this.step(true); let gone = false; for (const id of this.people.keys()) { const w = this.heard.get(id); if (w && Date.now() - w.t > this.hush()) { this.people.delete(id); gone = true } } if (gone) this.say()
  }
  private naps = new Set<(asleep: boolean) => void>()
  /** Called when I have been away too long to count as here, and when I am back. */
  onNap(f: (asleep: boolean) => void) { this.naps.add(f) }
  private join(m: Me) {
    if (this.ch) void sb!.removeChannel(this.ch); this.people.clear(); this.tracked = ''; this.joined = this.synced = false; this.elsewhere.clear(); this.say(); const ch = this.ch = sb!.channel('library', { config: { private: true, broadcast: { self: false }, presence: { key: m.uid } } })
    ch.on('presence', { event: 'sync' }, () => this.sync(ch.presenceState() as Record<string, Meta[]>)).on('broadcast', { event: 'move' }, ({ payload: d }) => this.moved(d ?? {})).on('broadcast', { event: 'react' }, ({ payload: d }) => { const who = str(d?.u, 40), t = Date.now(); if (!this.people.has(who) || t - (this.last.get(who) ?? 0) < 250) return; this.last.set(who, t); this.ears.forEach(f => f(str(d.to, 40), str(d.kind, 10), who)) })
    ch.subscribe((s, e) => { if (ch !== this.ch) return; this.joined = s === 'SUBSCRIBED'; if (!this.joined) this.synced = false; if (this.joined) { this.tracked = ''; this.tell(true) } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') { if (e) console.warn('Library channel:', e.message); clearTimeout(this.again); this.again = window.setTimeout(() => { if (ch === this.ch && !this.joined && whoIs().uid) this.join(whoIs()) }, 6000) } this.say() })
  }
  /** One person may have several tabs open, and a dropped connection can leave an old entry behind for a while.
      The newest entry of each tab counts, and of those the one that sits, else the one used last. So nobody is in two places. */
  private sync(all: Record<string, Meta[]>) {
    const me = whoIs().uid, seen = new Set<string>(); this.synced = true; this.elsewhere.clear(); this.twins = 0; for (const [id, all_] of Object.entries(all)) { const tabs = new Map<string, Meta>(); for (const q of all_) { const k = String(q.tab), o = tabs.get(k); if (!o || (q.at ?? 0) >= (o.at ?? 0)) tabs.set(k, q) } if (id === me) { for (const [k, q] of tabs) { if (k !== TAB && q.inside) this.twins++; if (k !== TAB && q.seat) this.elsewhere.add(String(q.seat)) } continue } const m = [...tabs.values()].sort((a, b) => +!!b.seat - +!!a.seat || +!!b.inside - +!!a.inside || (b.at ?? 0) - (a.at ?? 0))[0]; if (!m) continue; const w = this.heard.get(id), v = Number(m.at) || 0; if (!w || w.at !== v) this.heard.set(id, { at: v, t: Date.now() }); else if (Date.now() - w.t > this.hush()) continue; seen.add(id); const o = this.people.get(id), fresh = !o || o.tab !== m.tab
      this.people.set(id, { ...(fresh || (m.at ?? 0) > o.at ? from(m.p) : { floor: o.floor, x: o.x, y: o.y, z: o.z, yaw: o.yaw }), id, tab: str(m.tab, 8), name: called(id, str(m.name, 24)), avatar: Math.round(num(m.avatar, 0, 5)), area: str(m.area, 60), inside: m.inside === true, watch: str(m.watch, 40), seat: typeof m.seat === 'string' ? str(m.seat, 40) : undefined, cup: cupFrom(m.p), at: Math.max(o && !fresh ? o.at : 0, Number(m.at) || 0) }); if (!o) setTimeout(() => this.step(true), 200 + Math.random() * 900) }
    for (const id of this.people.keys()) if (!seen.has(id)) this.people.delete(id); this.say()
  }
  private moved(d: Record<string, unknown>) { const p = this.people.get(str(d.u, 40)); if (!p) { if (this.heard.has(str(d.u, 40)) && this.ch) { this.heard.delete(str(d.u, 40)); this.sync(this.ch.presenceState() as Record<string, Meta[]>) } return } if (p.tab !== str(d.t, 8) || (Number(d.at) || 0) < p.at) return; // an old step never undoes a newer one
    Object.assign(p, spot(d), { at: Number(d.at) || p.at }); const w = this.heard.get(p.id); if (w) w.t = Date.now() }
  private say() { this.subs.forEach(f => f()) }
  on(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f) } }
  hear(f: (to: string, kind: string, from: string) => void) { this.ears.add(f) }
  react(to: string, kind: string) { void this.ch?.send({ type: 'broadcast', event: 'react', payload: { u: whoIs().uid, to, kind } }) }
  /** What others may know about me. */
  set(p: Partial<typeof this.want>) { const o = JSON.stringify(this.want); Object.assign(this.want, p); if (JSON.stringify(this.want) !== o) this.tell(p.seat !== undefined || p.inside !== undefined || p.veil !== undefined || p.cup !== undefined) }
  /** Called from the hall a few times a second with where I am. */
  /** Which of the three kinds of seats I am in. Only the one that seated me may say that I got up, so a change of settings at one never clears another. */
  sitting: { kind: 'round' | 'long' | 'solo'; id: string } | null = null
  sit(kind: 'round' | 'long' | 'solo', id: string, veil = false) { this.sitting = { kind, id }; this.set({ seat: veil ? '' : id, veil }) }
  rise(kind: 'round' | 'long' | 'solo') { if (this.sitting && this.sitting.kind !== kind) return; this.sitting = null; this.set({ seat: '', veil: false }) }
  /** On my way out. The others see me get up and walk to the doors; the seat itself is given back when I am through them, so nobody is put in it meanwhile. */
  goOut() { this.set({ seat: OUT, veil: false }) }
  /** Where I am, as the others are told. */
  get spot() { return this.here }
  walk(s: Spot) { this.here = s; this.step(false) }
  private step(force: boolean) {
    const n = this.people.size, t = performance.now(), o = this.sent, h = this.here; if (!this.joined || !n || !this.want.inside || this.want.hidden || this.want.veil || this.asleep) return; const gap = Math.max(250, n * 80) // more people, fewer updates each
    if (!force && (t - this.timer < gap || o && o.floor === h.floor && Math.hypot(o.x - h.x, o.z - h.z, o.y - h.y) < 0.04 && Math.abs(o.yaw - h.yaw) < 0.05)) return
    this.timer = t; this.sent = { ...h }; const r = (v: number) => Math.round(v * 100) / 100; void this.ch!.send({ type: 'broadcast', event: 'move', payload: { u: whoIs().uid, t: TAB, floor: h.floor, x: r(h.x), y: r(h.y), z: r(h.z), yaw: r(h.yaw), at: Date.now() } })
  }
  private due = 0
  tell(now = false) { clearTimeout(this.due); this.due = window.setTimeout(() => { if (!this.joined || !this.ch || this.asleep) return; const m = whoIs(), w = this.want; if (w.hidden || w.veil || !w.inside) { if (this.tracked) { this.tracked = ''; void this.ch.untrack() } return } const k = JSON.stringify([w, m.name, m.avatar, m.uid]); if (k === this.tracked && !now) return; this.tracked = k; this.told = Date.now(); const h = this.here, c = w.cup, r = (v: number) => Math.round(v * 100) / 100; void this.ch.track({ tab: TAB, name: called(m.uid, m.name), avatar: m.avatar, area: w.area, inside: w.inside, watch: w.watch, seat: w.seat, p: [h.floor, r(h.x), r(h.y), r(h.z), r(h.yaw), c.drink, CUP.indexOf(c.state), c.cup, c.food], at: Date.now() }) }, now ? 0 : 400) }
  /** A free place to stand near x, z: not where somebody else is. Everyone starts looking in a direction of their own, so two people arriving together part ways. */
  room(floor: number, x: number, z: number, ok: (x: number, z: number) => boolean): [number, number] {
    const h = hashOf(whoIs().uid || TAB), taken = [...this.people.values()].filter(p => p.inside && p.floor === floor), free = (X: number, Z: number, gap: number) => ok(X, Z) && !taken.some(p => Math.hypot(p.x - X, p.z - Z) < gap)
    for (const gap of [1.1, 0.7]) for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { const a = ((h % 9 + i) % 9) / 9 * 6.283 + r * 0.35, d = 0.75 + r * 0.8 + (h >>> 8) % 40 / 100, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d * 0.8; if (free(X, Z, gap)) return [X, Z] } return [x, z]
  }
  /** Two people can come in at the same moment, before either knows of the other, and pick the same spot. Then one of them, always the same one, makes room. */
  crowding(s: Spot) { const me = whoIs().uid; for (const p of this.people.values()) if (p.inside && !p.seat && p.floor === s.floor && p.id < me && Math.hypot(p.x - s.x, p.z - s.z) < 0.65) return true; return false }
  /** A face nobody here is wearing, for a guest who has not chosen one. */
  face(now: number, before: Set<string>) { const l = [...this.people.values()].filter(p => p.inside), on = new Set(l.map(p => p.avatar)), me = whoIs().uid; return l.some(p => p.avatar === now && (before.has(p.id) || p.id < me)) ? [0, 1, 2, 3, 4, 5].find(i => !on.has(i)) ?? now : now }
  watching(session: string) { let n = this.want.watch === session ? 1 : 0; for (const p of this.people.values()) if (p.watch === session) n++; return n }
}
export const library = new Library()
