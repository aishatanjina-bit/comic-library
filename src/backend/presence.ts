import type { RealtimeChannel } from '@supabase/supabase-js'
import { sb } from './client'
import { onIdentity, whoIs, type Me } from './identity'
/* Everybody in the building, right now. Who is here travels as Realtime Presence, and every step as a broadcast.
   Neither is written to the database. A closed tab or a lost connection takes a visitor out of the list by itself. */
export interface Spot { floor: number; x: number; y: number; z: number; yaw: number }
export interface Visitor extends Spot { id: string; tab: string; name: string; avatar: number; area: string; inside: boolean; watch: string; at: number }
type Meta = Partial<Visitor> & { p?: number[] } // Supabase allows ten fields in one presence, so the place is a single list
const from = (p: unknown): Spot => { const [floor, x, y, z, yaw] = Array.isArray(p) ? p : []; return spot({ floor, x, y, z, yaw }) }
const TAB = crypto.randomUUID().slice(0, 8), IDLE = 10 * 60e3, AWAY = 2 * 60e3
const str = (v: unknown, n: number) => typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n) : '', num = (v: unknown, a: number, b: number) => Math.max(a, Math.min(b, Number(v) || 0))
const spot = (d: Record<string, unknown>): Spot => ({ floor: Math.round(num(d.floor, 0, 3)), x: num(d.x, -14, 14), y: num(d.y, 0, 22), z: num(d.z, -52, 6), yaw: num(d.yaw, -1e4, 1e4) })
class Library {
  people = new Map<string, Visitor>(); joined = false
  private ch: RealtimeChannel | null = null; private want = { inside: false, area: '', watch: '', hidden: false }; private here: Spot = { floor: 0, x: 0, y: 1.68, z: 0, yaw: 0 }; private sent: Spot | null = null; private tracked = ''; private asleep = false; private touched = Date.now(); private left = 0
  private subs = new Set<() => void>(); private ears = new Set<(to: string, kind: string, from: string) => void>(); private last = new Map<string, number>(); private timer = 0; private again = 0; private started = false
  start() {
    if (this.started || !sb) return; this.started = true; onIdentity(m => this.join(m)); const awake = () => { this.touched = Date.now(); if (this.asleep) { this.asleep = false; this.tell(true) } }
    for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) addEventListener(e, awake, { passive: true }); document.addEventListener('visibilitychange', () => { this.left = document.hidden ? Date.now() : 0; if (!document.hidden) awake() })
    addEventListener('pagehide', () => { void this.ch?.untrack() }); addEventListener('pageshow', e => { if (e.persisted) this.tell(true) }); setInterval(() => { if (!this.asleep && (Date.now() - this.touched > IDLE || this.left && Date.now() - this.left > AWAY)) { this.asleep = true; this.tracked = ''; void this.ch?.untrack() } }, 5000)
  }
  private join(m: Me) {
    if (this.ch) void sb!.removeChannel(this.ch); this.people.clear(); this.tracked = ''; this.joined = false; this.say(); const ch = this.ch = sb!.channel('library', { config: { private: true, broadcast: { self: false }, presence: { key: m.uid } } })
    ch.on('presence', { event: 'sync' }, () => this.sync(ch.presenceState() as Record<string, Meta[]>)).on('broadcast', { event: 'move' }, ({ payload: d }) => this.moved(d ?? {})).on('broadcast', { event: 'react' }, ({ payload: d }) => { const who = str(d?.u, 40), t = Date.now(); if (!this.people.has(who) || t - (this.last.get(who) ?? 0) < 250) return; this.last.set(who, t); this.ears.forEach(f => f(str(d.to, 40), str(d.kind, 10), who)) })
    ch.subscribe((s, e) => { if (ch !== this.ch) return; this.joined = s === 'SUBSCRIBED'; if (this.joined) { this.tracked = ''; this.tell(true) } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') { if (e) console.warn('Library channel:', e.message); clearTimeout(this.again); this.again = window.setTimeout(() => { if (ch === this.ch && !this.joined && whoIs().uid) this.join(whoIs()) }, 6000) } this.say() })
  }
  /** One person may have several tabs open. Only the tab they used last stands in the hall. */
  private sync(all: Record<string, Meta[]>) {
    const me = whoIs().uid, seen = new Set<string>(); for (const [id, l] of Object.entries(all)) { if (id === me) continue; const m = [...l].sort((a, b) => +!!b.inside - +!!a.inside || (b.at ?? 0) - (a.at ?? 0))[0]; if (!m) continue; seen.add(id); const o = this.people.get(id), fresh = !o || o.tab !== m.tab
      this.people.set(id, { ...(fresh || (m.at ?? 0) > o.at ? from(m.p) : { floor: o.floor, x: o.x, y: o.y, z: o.z, yaw: o.yaw }), id, tab: str(m.tab, 8), name: str(m.name, 24) || 'A reader', avatar: Math.round(num(m.avatar, 0, 5)), area: str(m.area, 60), inside: m.inside === true, watch: str(m.watch, 40), at: Math.max(o && !fresh ? o.at : 0, Number(m.at) || 0) }); if (!o) setTimeout(() => this.step(true), 200 + Math.random() * 900) }
    for (const id of this.people.keys()) if (!seen.has(id)) this.people.delete(id); this.say()
  }
  private moved(d: Record<string, unknown>) { const p = this.people.get(str(d.u, 40)); if (!p || p.tab !== str(d.t, 8)) return; Object.assign(p, spot(d), { at: Number(d.at) || p.at }) }
  private say() { this.subs.forEach(f => f()) }
  on(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f) } }
  hear(f: (to: string, kind: string, from: string) => void) { this.ears.add(f) }
  react(to: string, kind: string) { void this.ch?.send({ type: 'broadcast', event: 'react', payload: { u: whoIs().uid, to, kind } }) }
  /** What others may know about me. */
  set(p: Partial<typeof this.want>) { const o = JSON.stringify(this.want); Object.assign(this.want, p); if (JSON.stringify(this.want) !== o) this.tell() }
  /** Called from the hall a few times a second with where I am. */
  walk(s: Spot) { this.here = s; this.step(false) }
  private step(force: boolean) {
    const n = this.people.size, t = performance.now(), o = this.sent, h = this.here; if (!this.joined || !n || !this.want.inside || this.want.hidden || this.asleep) return; const gap = Math.max(250, n * 80) // more people, fewer updates each
    if (!force && (t - this.timer < gap || o && o.floor === h.floor && Math.hypot(o.x - h.x, o.z - h.z, o.y - h.y) < 0.04 && Math.abs(o.yaw - h.yaw) < 0.05)) return
    this.timer = t; this.sent = { ...h }; const r = (v: number) => Math.round(v * 100) / 100; void this.ch!.send({ type: 'broadcast', event: 'move', payload: { u: whoIs().uid, t: TAB, floor: h.floor, x: r(h.x), y: r(h.y), z: r(h.z), yaw: r(h.yaw), at: Date.now() } })
  }
  private due = 0
  tell(now = false) { clearTimeout(this.due); this.due = window.setTimeout(() => { if (!this.joined || !this.ch || this.asleep) return; const m = whoIs(), w = this.want; if (w.hidden) { if (this.tracked) { this.tracked = ''; void this.ch.untrack() } return } const k = JSON.stringify([w, m.name, m.avatar, m.uid]); if (k === this.tracked && !now) return; this.tracked = k; const h = this.here, r = (v: number) => Math.round(v * 100) / 100; void this.ch.track({ tab: TAB, name: m.name, avatar: m.avatar, area: w.area, inside: w.inside, watch: w.watch, p: [h.floor, r(h.x), r(h.y), r(h.z), r(h.yaw)], at: Date.now() }) }, now ? 0 : 400) }
  watching(session: string) { let n = this.want.watch === session ? 1 : 0; for (const p of this.people.values()) if (p.watch === session) n++; return n }
}
export const library = new Library()
