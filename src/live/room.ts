import type { LiveTransport, Packet, Reaction, Reader, Session, Status, TransportEvents } from './types'
import { Letters } from './letters'
import { AVATARS, TABLES } from './types'
/* Real people, right now: everyone who has this page open. Carried by the Claude artifact
   "room" channel, which behaves like a WebSocket with presence. Nothing is stored.
   Private messages travel on the same channel, so each is locked with a key only the two readers share. */
interface Peer { peer: string; sameTab: boolean; kind: string; presence: Record<string, unknown> }
interface Msg { peer: string; sameTab: boolean; data?: unknown }
interface Room { emit(t: string, d: unknown): Promise<void>; on(t: string, f: (m: Msg) => void, e?: (x: unknown) => void): () => void; presence(p: Record<string, unknown>): Promise<void>; onPeers(f: (c: { peers: readonly Peer[] }) => void, e?: (x: unknown) => void): () => void }
const str = (v: unknown, n: number) => typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n) : '', int = (v: unknown, a: number, b: number) => Math.max(a, Math.min(b, Math.floor(Number(v) || 0)))
const KINDS: Reaction[] = ['heart', 'star', 'laugh', 'gasp']
const STATES: Status[] = ['chat', 'quiet', 'away']
/** Only well-formed packets get through, whatever was in the envelope. */
function clean(v: unknown): Packet | null {
  const d = (v ?? {}) as Record<string, unknown>, text = str(d.text, 280), id = str(d.id, 40)
  switch (d.k) { case 'ask': return text ? { k: 'ask', text } : null; case 'msg': return text && id ? { k: 'msg', id, text } : null; case 'react': return id ? { k: 'react', id, r: KINDS.includes(d.r as Reaction) ? d.r as Reaction : null } : null; case 'yes': case 'no': case 'sit': case 'seat-yes': case 'seat-no': case 'leave': case 'end': return { k: d.k }; default: return null }
}
export class RoomTransport implements LiveTransport {
  readonly kind = 'room'; me: string | null = null; private r: Room | null = null; private peers: readonly Peer[] = []; private off: (() => void)[] = []; private seat: Session | null = null; private last = new Map<string, number>(); private want: Record<string, unknown> = {}; private letters = new Letters()
  async open(on: TransportEvents) {
    const claude = (window as unknown as { claude?: { use(n: string): Promise<unknown> } }).claude; if (!claude) return false
    try {
      const r = await claude.use('room') as Room | null; if (!r) return false; this.r = r; const quiet = () => { /* the page simply carries on alone */ }
      this.off.push(r.onPeers(c => { this.peers = c.peers; this.me = c.peers.find(p => p.sameTab)?.peer ?? this.me; on.sessions(c.peers.filter(p => !p.sameTab && p.kind === 'viewer').map(p => this.read(p)).filter((s): s is Session => !!s)) }, quiet))
      const calm = (m: Msg) => { const t = Date.now(); if (t - (this.last.get(m.peer) ?? 0) < 250) return false; this.last.set(m.peer, t); return true }
      this.off.push(r.on('chat', m => { if (m.sameTab || !calm(m)) return; const d = (m.data ?? {}) as Record<string, unknown>, text = str(d.text, 140), to = str(d.to, 80); const host = m.peer === to; if (text && this.open_(to)) on.slip(to === this.me ? this.seat?.id ?? to : to, { id: m.peer + Date.now(), from: str(d.from, 24) || 'A reader', text, host }) }, quiet))
      this.off.push(r.on('react', m => { if (m.sameTab || !calm(m)) return; const d = (m.data ?? {}) as Record<string, unknown>, k = d.kind as Reaction, to = str(d.to, 80); if (KINDS.includes(k)) on.react(to === this.me ? this.seat?.id ?? to : to, k, false) }, quiet))
      const slow = new Map<string, number[]>()
      this.off.push(r.on('dm', m => { if (m.sameTab) return; const d = (m.data ?? {}) as Record<string, unknown>, from = this.card(m.peer); if (str(d.to, 80) !== this.me || !from || !from.key) return
        const t = Date.now(), l = (slow.get(m.peer) ?? []).filter(q => t - q < 10000); if (l.length > 14) return; l.push(t); slow.set(m.peer, l) // nobody can flood a reader
        void this.letters.open(from.key, str(d.iv, 40), str(d.ct, 2400)).then(q => { const k = clean(q); if (k) on.packet(from.reader, k) }) }, quiet))
      void this.letters.key().then(key => { if (key) this.set({ key }) })
      if (Object.keys(this.want).length) void r.presence(this.want).catch(quiet); return true
    } catch { return false }
  }
  private card(id: string): { reader: Reader; key: string } | null { const p = this.peers.find(q => q.peer === id); if (!p) return null; const c = (p.presence.card ?? {}) as Record<string, unknown>, s = (p.presence.seat ?? {}) as Record<string, unknown>; return { reader: { id, name: str(c.name, 24) || str(s.name, 24) || 'A reader', avatar: int(c.avatar ?? s.avatar, 0, AVATARS.length - 1), bio: str(c.bio, 120) || undefined, rid: str(c.rid, 40) || id }, key: str(p.presence.key, 200) } }
  introduce(me: Reader) { this.set({ card: { name: me.name, avatar: me.avatar, bio: me.bio ?? '', rid: me.rid ?? '' } }) }
  async tell(id: string, p: Packet) { const key = this.card(id)?.key; if (!this.r || !key) return false; try { const l = await this.letters.seal(key, p); if (!l) return false; await this.r.emit('dm', { to: id, ...l }); return true } catch { return false } }
  /** Notes only reach a table whose host allows them. */
  private open_(to: string) { return to === this.me ? !!this.seat?.chat && this.seat.live : !!this.peers.map(p => this.read(p)).find(s => s?.id === to)?.chat }
  private read(p: Peer): Session | null {
    const s = p.presence.seat as Record<string, unknown> | null | undefined; if (!s || typeof s !== 'object') return null
    return { id: p.peer, table: int(s.table, 0, TABLES.length - 1), reader: this.card(p.peer)!.reader, book: s.hush === true ? '' : str(s.book, 60), turned: int(s.turned, 0, 7), live: s.live === true, paused: s.paused === true, mode: s.mode === 'video' ? 'video' : 'silent', chat: s.chat === true, viewers: this.viewersOf(p.peer), since: Number(s.since) || 0, status: STATES.includes(s.status as Status) ? s.status as Status : 'chat', hush: s.hush === true, asks: s.asks !== false, seats: s.seats !== false, guest: this.guest(s.guest) }
  }
  private guest(v: unknown): Reader | null { const g = v as Record<string, unknown> | null; return g && typeof g === 'object' ? { id: str(g.id, 80), name: str(g.name, 24) || 'A reader', avatar: int(g.avatar, 0, AVATARS.length - 1) } : null }
  has(id: string) { return this.peers.some(p => p.peer === id) }
  viewersOf(id: string) { const k = id === 'me' || id === this.seat?.id ? this.me ?? id : id; return this.peers.filter(p => p.presence.watch === k).length }
  private set(p: Record<string, unknown>) { Object.assign(this.want, p); void this.r?.presence(p).catch(() => { }) }
  /** A comic that is not shared never leaves this device, and neither does the page. */
  publish(s: Session | null) { this.seat = s; this.set({ seat: s && { table: s.table, name: s.reader.name, avatar: s.reader.avatar, book: s.hush ? '' : s.book, turned: s.hush ? 0 : s.turned, status: s.status, hush: s.hush, asks: s.asks, seats: s.seats, guest: s.guest && { id: s.guest.id === 'me' ? this.me : s.guest.id, name: s.guest.name, avatar: s.guest.avatar }, live: s.live && !s.hush, paused: s.paused, mode: s.mode, chat: s.chat, since: s.since } }) }
  watch(id: string | null) { this.set({ watch: id }) }
  private to(id: string) { return id === this.seat?.id ? this.me : id }
  async say(id: string, text: string, from: string) { if (!this.r) return true; try { await this.r.emit('chat', { to: this.to(id), text, from }); return true } catch { return false } }
  async react(id: string, kind: Reaction) { if (!this.r) return true; try { await this.r.emit('react', { to: this.to(id), kind }); return true } catch { return false } }
  close() { this.off.forEach(f => f()) }
}
