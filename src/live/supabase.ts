import type { RealtimeChannel } from '@supabase/supabase-js'
import { address, call, publicKey, sb } from '../backend/client'
import { called, onIdentity, whoIs } from '../backend/identity'
import { library } from '../backend/presence'
import type { LiveTransport, Packet, Reaction, Reader, Session, Slip, TransportEvents } from './types'
/* The Live Reading Room on Supabase. Tables, conversations and notes are rows; every change reaches the people allowed
   to see it through Realtime. The database decides who gets a chair and who may write to whom, never the browser. */
export interface Prefs { status: Session['status']; hush: boolean; hidden: boolean; asks: boolean; seats: boolean; blocked: { rid: string; name: string }[] }
export interface OldTalk { cid: string; who: Reader; state: 'asked' | 'incoming' | 'open'; msgs: { id: string; text: string; me: boolean; at?: string; r?: Reaction | null; mineR?: Reaction | null }[]; unread: number; seat: 'asked' | 'incoming' | null }
export interface Extra {
  me(r: Reader, p: Prefs): void
  /** The database gave me this chair, which may not be the one I reached for. null: no chair is left, or I sat down in another tab. */
  seated(s: { id: string; table: number; guest: Reader | null } | null, moved: boolean, elsewhere?: boolean): void
  restore(l: OldTalk[], all: boolean): void
  own(to: string, cid: string, m: { id: string; text: string; at?: string }): void
  /** My hello has become a conversation with an id of its own. */
  thread(to: string, cid: string): void
  slips(session: string, l: Slip[]): void
  trouble(m: string): void
  link(ok: boolean): void
}
interface Row { id: string; table_id: number; user_id: string; guest_id: string | null; comic_id: string | null; turned: number; live: boolean; paused: boolean; chat: boolean; mode: 'silent' | 'video'; status: Session['status']; hush: boolean; asks: boolean; seats: boolean; started_at: string; seen_at: string; got: number; born?: number; early?: boolean }
interface Conv { id: string; a: string; b: string; asked_by: string; state: 'asked' | 'open' | 'declined' | 'ended'; read_a: string; read_b: string; updated_at: string }
interface Message { id: string; conversation_id: string; sender_id: string; recipient_id?: string; body: string; reaction: Reaction | null; created_at: string }
interface Request { id: string; session_id: string; from_id: string; to_id: string; state: 'asked' | 'yes' | 'no' | 'left' }
/** In development only: who sent it, to whom, in which conversation, and who has it now. Never the words. */
const trace = (m: Message, me: string | null, other: string) => { if (import.meta.env.DEV) console.debug('[message]', m.sender_id, '->', m.recipient_id ?? '?', 'conversation', m.conversation_id, 'message', m.id, 'received by', me, 'shown under', other) }
const FRESH = 12 * 3600e3, STALE = 52e3, LOCK = 'comic-library-seat'
export class SupabaseTransport implements LiveTransport {
  readonly kind = 'supabase'; me: string | null = null; private on!: TransportEvents; private x!: Extra; private rows = new Map<string, Row>(); private cards = new Map<string, Reader>(); private convs = new Map<string, Conv>(); private asks = new Map<string, Request>()
  private seat: Session | null = null; private sid: string | null = null; private ch: RealtimeChannel | null = null; private line: Promise<unknown> = Promise.resolve(); private last = ''; private wait = 0; private beat = 0; private run = 0; private again = 0; private token = ''
  extra(x: Extra) { this.x = x }
  async open(on: TransportEvents) {
    this.on = on; library.start(); library.on(() => { this.greet(); this.push() }); library.hear((to, kind) => { if (['heart', 'star', 'laugh', 'gasp'].includes(kind)) this.on.react(to, kind as Reaction, false) })
    setInterval(() => { const t = Date.now(); let gone = false; for (const [k, r] of this.rows) if (t - r.got > STALE) { this.rows.delete(k); gone = true } if (gone) this.push() }, 5000)
    // closing the page gives the chair back at once; if even that is lost, the heartbeat stops and the chair frees itself
    addEventListener('pagehide', () => { if ((this.sid || this.seat) && this.token) void fetch(`${address}/rest/v1/rpc/leave_seat`, { method: 'POST', keepalive: true, headers: { apikey: publicKey, authorization: `Bearer ${this.token}`, 'content-type': 'application/json' }, body: '{}' }).catch(() => { }) })
    addEventListener('pageshow', e => { if (e.persisted && this.seat) { this.sid = null; this.last = ''; this.publish(this.seat) } }); sb!.auth.onAuthStateChange((_, s) => { this.token = s?.access_token ?? '' }); void sb!.auth.getSession().then(r => { this.token = r.data.session?.access_token ?? '' })
    library.onNap(asleep => { if (!this.seat) return; if (asleep) { this.asleep = true; this.rise(); void this.then(() => call('leave_seat')).catch(() => { }) } else { this.asleep = false; this.publish(this.seat) } })
    onIdentity(() => { this.seat = null; this.rise(); void this.begin() }); return true
  }
  private modern: boolean | undefined
  private async begin() {
    const run = ++this.run, uid = this.me = whoIs().uid; clearInterval(this.beat); this.sid = null; this.last = ''; this.rows.clear(); this.convs.clear(); this.asks.clear(); if (this.ch) void sb!.removeChannel(this.ch); this.x.link(false)
    this.modern ??= !(await sb!.from('messages').select('recipient_id').limit(1)).error; if (run !== this.run) return
    // each visitor listens only to rows that carry their own id; the database checks the same again before anything is sent
    const ch = this.ch = sb!.channel('mine:' + uid), hear = <T extends object>(table: string, f: (n: T, kind: string, o: Partial<T>) => void, filter?: string) => ch.on('postgres_changes', { event: '*', schema: 'public', table, ...(filter && { filter }) }, p => { if (run === this.run) f(p.new as T, p.eventType, p.old as Partial<T>) })
    hear<Row>('reading_sessions', (n, k, o) => { if (k === 'DELETE') { this.rows.delete(o.id!); if (o.id === this.sid) this.lost() } else { if (k === 'INSERT') n.early = true; this.took(n) } this.push() })
    for (const c of ['a', 'b']) hear<Conv>('conversations', (n, k) => { if (k !== 'DELETE') void this.conv(n) }, `${c}=eq.${uid}`); for (const c of this.modern ? ['sender_id', 'recipient_id'] : [undefined]) hear<Message>('messages', (n, k) => { if (k !== 'DELETE') void this.message(n, k) }, c && `${c}=eq.${uid}`); for (const c of ['from_id', 'to_id']) hear<Request>('seat_requests', (n, k) => { if (k !== 'DELETE') void this.request(n) }, `${c}=eq.${uid}`)
    hear<{ id: string; session_id: string; sender_id: string; sender_name: string; body: string }>('room_messages', (n, k) => { if (k === 'INSERT' && n.sender_id !== uid) this.on.slip(n.session_id, { id: n.id, from: n.sender_name, text: n.body, host: this.rows.get(n.session_id)?.user_id === n.sender_id }) })
    ch.subscribe((s, e) => { if (run !== this.run) return; if (s === 'SUBSCRIBED') void this.catchUp(run); else { this.x.link(false); if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') { if (e) console.warn('Live updates:', e.message); clearTimeout(this.again); this.again = window.setTimeout(() => { if (run === this.run && ch.state !== 'joined') void this.begin().then(() => { if (this.seat) this.publish(this.seat) }) }, 6000) } } })
  }
  /** Everything as it stands now. Runs after every (re)connection, so nothing said meanwhile is missed. */
  private async catchUp(run: number) {
    try {
      if (this.sid) await call('keep_seat').catch(() => false); const uid = this.me!, [s, c, p, b, q] = await Promise.all([sb!.from('reading_sessions').select('*'), sb!.from('conversations').select('*').in('state', ['asked', 'open']).gt('updated_at', new Date(Date.now() - FRESH).toISOString()).order('updated_at', { ascending: false }).limit(40), sb!.from('user_preferences').select('status,hush,hidden,asks,seats').eq('user_id', uid).maybeSingle(), sb!.from('blocks').select('blocked').eq('blocker', uid), sb!.from('seat_requests').select('*').eq('state', 'asked')])
      for (const r of [s, c, p, b, q]) if (r.error) throw r.error; if (run !== this.run) return
      const rows = (s.data ?? []) as Row[], convs = (c.data ?? []) as Conv[], reqs = (q.data ?? []) as Request[]; await this.meet([uid, ...rows.flatMap(r => [r.user_id, r.guest_id ?? uid]), ...convs.map(v => this.other(v)), ...reqs.flatMap(r => [r.from_id, r.to_id]), ...(b.data ?? []).map(v => v.blocked as string)]); if (run !== this.run) return
      const m = whoIs(); this.x.me({ id: 'me', name: m.name, avatar: m.avatar, bio: m.bio, rid: uid }, { ...(p.data as Omit<Prefs, 'blocked'>), blocked: (b.data ?? []).map(v => ({ rid: v.blocked as string, name: this.cards.get(v.blocked as string)?.name ?? 'A reader' })) }); this.rows.clear(); rows.forEach(r => this.took(r)); convs.forEach(v => this.convs.set(v.id, v)); reqs.forEach(r => this.asks.set(r.id, r)); library.set({ hidden: !!p.data?.hidden })
      this.x.restore(await this.history(convs), true); this.x.link(true); this.push(); void this.tidy(run); if (this.seat && ![...this.rows.values()].some(r => r.user_id === uid && r.id === this.sid)) { this.sid = null; this.last = ''; this.publish(this.seat) }
    } catch (e) { console.warn('Could not load the reading room', e); clearTimeout(this.again); this.again = window.setTimeout(() => { if (run === this.run) void this.catchUp(run) }, 5000) }
  }
  private async history(l: Conv[]): Promise<OldTalk[]> {
    if (!l.length) return []; const uid = this.me!, { data } = await sb!.from('messages').select('*').in('conversation_id', l.map(c => c.id)).order('created_at', { ascending: false }).limit(400), all = ((data ?? []) as Message[]).reverse()
    return l.flatMap(c => { const o = this.other(c), who = this.cards.get(o); if (!who) return []; const mine = all.filter(m => m.conversation_id === c.id), read = Date.parse(uid === c.a ? c.read_a : c.read_b), q = [...this.asks.values()].find(r => r.state === 'asked' && (r.from_id === o || r.to_id === o)); return [{ cid: c.id, who, state: c.state === 'open' ? 'open' as const : c.asked_by === uid ? 'asked' as const : 'incoming' as const, seat: q ? q.from_id === uid ? 'asked' as const : 'incoming' as const : null, unread: mine.filter(m => m.sender_id !== uid && Date.parse(m.created_at) > read).length, msgs: mine.slice(-80).map(m => this.msg(m)) }] })
  }
  private msg(m: Message) { const me = m.sender_id === this.me; return { id: m.id, text: m.body, me, at: m.created_at, ...(me ? { r: m.reaction } : { mineR: m.reaction }) } }
  private other(c: Conv) { return c.a === this.me ? c.b : c.a }
  /** Fetch the cards of people we have not met yet. */
  private async meet(ids: string[], fresh = false) { const l = [...new Set(ids)].filter(i => i && (fresh || !this.cards.has(i))); if (!l.length) return; const { data } = await sb!.from('profiles').select('id,name,avatar,bio').in('id', l); for (const p of data ?? []) this.cards.set(p.id, { id: p.id, rid: p.id, name: called(p.id, p.name), avatar: p.avatar, bio: p.bio || undefined }) }
  card(id: string): Reader { return this.cards.get(id) ?? { id, rid: id, name: library.people.get(id)?.name ?? called(id), avatar: library.people.get(id)?.avatar ?? 5 } }
  async profile(id: string) { await this.meet([id], true); return this.card(id) }
  /** Somebody has changed their name or face since we met. */
  private greet() { const l = [...library.people.values()].filter(p => { const c = this.cards.get(p.id); return c && (c.name !== p.name || c.avatar !== p.avatar) }).map(p => p.id); if (l.length) void this.meet(l, true).then(() => this.push()) }
  /** Is somebody really in this chair? The row says who took it; Presence says whether they are still in it. Both must agree.
      A chair taken this moment is given a few seconds, because the row can arrive before its owner's own word. */
  private sure = new Set<string>()
  private sits(r: Row) {
    if (!library.synced) return this.sure.has(r.id); const p = library.people.get(r.user_id); if (p && (p.seat === undefined || p.seat === r.id)) { this.sure.add(r.id); return true }
    if (this.sure.has(r.id) || !r.early) return false; const age = Date.now() - r.born!; if (age > 5000) return false; setTimeout(() => this.push(), 5100 - age); return true
  }
  /** A chair of mine left over from a page that ended badly is given back, unless another tab or device of mine is in it. */
  private async tidy(run: number) {
    const own = () => [...this.rows.values()].find(r => r.user_id === this.me); if (this.seat || !own()) return; if ((await navigator.locks?.query?.().catch(() => null))?.held?.some(l => l.name === LOCK)) return
    for (let i = 0; i < 12 && !library.synced; i++) await new Promise(r => setTimeout(r, 250)); const r = own(); if (run !== this.run || this.seat || !r || library.elsewhere.has(r.id)) return; this.rows.delete(r.id); this.push(); await this.then(() => this.seat ? Promise.resolve() : call('leave_seat')).catch(() => { })
  }
  private asleep = false; private free: (() => void) | null = null
  private settle(id: string) { this.sid = id; library.set({ seat: id }); if (!this.free) void navigator.locks?.request(LOCK, { mode: 'shared' }, () => new Promise<void>(ok => { this.free = ok })) }
  private rise() { clearInterval(this.beat); clearTimeout(this.wait); const had = this.sid; this.sid = null; this.last = ''; library.set({ seat: '' }); this.free?.(); this.free = null; if (had) this.rows.delete(had) }
  /** I sat down somewhere else, in another tab: this one gets up, instead of fighting over the chair. */
  private yield() { this.rise(); this.seat = null; this.x.seated(null, false, true) }
  private took(r: Row) { r.got = Date.now(); const o = this.rows.get(r.id); r.early = o?.early ?? r.early; r.born = o?.born ?? r.got; this.rows.set(r.id, r); const need = [r.user_id, r.guest_id ?? ''].filter(i => i && !this.cards.has(i)); if (need.length) void this.meet(need).then(() => this.push()); if (r.id === this.sid) this.x.seated({ id: r.id, table: r.table_id, guest: r.guest_id ? this.card(r.guest_id) : null }, false) }
  private lost(after = 800) { if (this.sid) this.rows.delete(this.sid); this.sid = null; if (this.seat && !this.asleep) { this.last = ''; clearTimeout(this.wait); this.wait = window.setTimeout(() => { if (!this.seat || this.sid) return; if ([...this.rows.values()].some(r => r.user_id === this.me)) this.yield(); else this.publish(this.seat) }, after) } }
  private push() {
    if (!this.on) return; const l: Session[] = []; for (const r of this.rows.values()) { if (r.user_id === this.me ? !!this.seat || !library.elsewhere.has(r.id) : !this.sits(r)) continue; const who = this.card(r.user_id); l.push({ id: r.id, table: r.table_id, reader: who, book: r.hush ? '' : r.comic_id ?? '', turned: r.turned, live: r.live, paused: r.paused, mode: r.mode, chat: r.chat, viewers: library.watching(r.id), since: Date.parse(r.started_at) || 0, status: r.status, hush: r.hush || !r.comic_id, asks: r.asks, seats: r.seats, guest: r.guest_id && this.has(r.guest_id) ? this.card(r.guest_id) : null }) }
    this.on.sessions(l)
  }
  /* ---------- my own chair ---------- */
  /** One change at a time, in order. */
  private then<T>(f: () => Promise<T>): Promise<T> { const p = this.line.then(f, f); this.line = p.catch(() => { }); return p }
  publish(s: Session | null) {
    this.seat = s; clearTimeout(this.wait); if (!s) { this.rise(); this.push(); return void this.then(() => this.sid || this.seat ? Promise.resolve() : call('leave_seat')).catch(() => { }) }
    const k = JSON.stringify([s.book, s.turned, s.live, s.paused, s.chat, s.mode, s.status, s.hush, s.asks, s.seats]); if (k === this.last || this.asleep) return; this.last = k; this.wait = window.setTimeout(() => void this.then(() => this.send()).catch(e => { this.last = ''; const full = /full/.test(String(e?.message)); if (full) { this.x.seated(null, true) } else this.x.trouble('Your seat could not be saved. Trying again.'), this.lost(5000) }), this.sid ? 260 : 0)
  }
  private async send() {
    const s = this.seat; if (!s) return; const a = { p_comic: s.hush ? null : s.book, p_turned: s.turned, p_live: s.live, p_paused: s.paused, p_chat: s.chat, p_mode: s.mode }, r = this.sid ? await call<Row | null>('update_seat', a) : null
    if (r?.id && r.id !== this.sid) { this.rows.set(r.id, { ...r, got: Date.now() }); return this.yield() } if (r?.id) return void this.took(r); const n = await call<Row>('take_seat', { p_table: s.table, ...a }); if (!this.seat || this.asleep) return void await call('leave_seat'); this.settle(n.id); this.took(n); this.x.seated({ id: n.id, table: n.table_id, guest: null }, n.table_id !== s.table)
    clearInterval(this.beat); this.beat = window.setInterval(() => { if (this.seat) call<boolean>('keep_seat').then(ok => { if (!ok && this.seat) { this.lost() } }).catch(() => { }) }, 20e3); void this.notes(n.id)
  }
  /* ---------- conversations ---------- */
  private async conv(c: Conv) {
    const o = this.convs.get(c.id), who = this.other(c); if (o && Date.parse(o.updated_at) > Date.parse(c.updated_at)) return; this.convs.set(c.id, c); if (o?.state === c.state && o.asked_by === c.asked_by) return; await this.meet([who]); const from = this.card(who)
    if (c.state === 'asked' && c.asked_by !== this.me) { const [t] = await this.history([c]), m = t?.msgs.filter(q => !q.me).at(-1); if (m) this.on.packet(from, { k: 'ask', text: m.text, id: m.id, c: c.id, at: m.at }) } else if (c.state === 'asked') this.x.thread(who, c.id)
    else if (c.state === 'open') { if (c.asked_by === this.me) this.on.packet(from, { k: 'yes', c: c.id }); this.x.restore(await this.history([c]), false) }
    else if (c.state === 'declined' && c.asked_by === this.me) this.on.packet(from, { k: 'no', c: c.id }); else if (c.state === 'ended') this.on.packet(from, { k: 'end', c: c.id })
  }
  private async message(m: Message, kind: string) {
    let c = this.convs.get(m.conversation_id); if (!c) { const { data } = await sb!.from('conversations').select('*').eq('id', m.conversation_id).maybeSingle(); if (!data) return; c = data as Conv; if (!this.convs.has(c.id)) return this.conv(c) } const who = this.other(c); await this.meet([who])
    if (m.sender_id !== this.me && m.sender_id !== who || m.recipient_id && m.recipient_id !== (m.sender_id === this.me ? who : this.me)) return console.warn('A message that is not ours was left alone'); trace(m, this.me, who)
    if (kind === 'UPDATE') { if (m.sender_id === this.me) this.on.packet(this.card(who), { k: 'react', id: m.id, r: m.reaction, c: c.id }); return }
    if (m.sender_id === this.me) this.x.own(who, c.id, { id: m.id, text: m.body, at: m.created_at }); else this.on.packet(this.card(who), { k: 'msg', id: m.id, text: m.body, c: c.id, at: m.created_at })
  }
  private async request(r: Request) {
    const o = this.asks.get(r.id); this.asks.set(r.id, r); if (o?.state === r.state && r.state !== 'asked') return; const mine = r.from_id === this.me, who = mine ? r.to_id : r.from_id; await this.meet([who]); const from = this.card(who)
    if (r.state === 'asked') { if (!mine) this.on.packet(from, { k: 'sit' }) } else if (r.state === 'left') this.on.packet(from, { k: 'leave' }); else if (mine) this.on.packet(from, { k: r.state === 'yes' ? 'seat-yes' : 'seat-no' })
  }
  async tell(id: string, p: Packet): Promise<boolean> {
    try {
      const say = (k: Packet) => setTimeout(() => this.on.packet(this.card(id), k), 0)
      switch (p.k) {
        case 'ask': { const r = await call<string>('say_hello', { p_to: id, p_id: p.id, p_text: p.text }); if (r === 'gone') return false; if (r === 'open') { const { data } = await sb!.from('conversations').select('*').in('state', ['open']).or(`and(a.eq.${this.me},b.eq.${id}),and(a.eq.${id},b.eq.${this.me})`).limit(1); const c = data?.[0] as Conv | undefined; if (c) { this.convs.set(c.id, c); this.x.restore(await this.history([c]), false) } else say({ k: 'yes' }) } if (r === 'no') say({ k: 'no' }); else if (p.id) void this.stamp(id, p.id); return true }
        case 'yes': case 'no': await call('answer_hello', { p_from: id, p_yes: p.k === 'yes' }); return true
        case 'msg': await call('send_message', { p_to: id, p_id: p.id, p_text: p.text, ...(this.modern && p.c && { p_conversation: p.c }) }); void this.stamp(id, p.id); return true
        case 'react': await call('react_message', { p_id: p.id, p_reaction: p.r }); return true
        case 'sit': { const r = await call<string>('ask_seat', { p_to: id }); if (r === 'gone') return false; if (r === 'no') say({ k: 'seat-no' }); return true }
        case 'seat-yes': case 'seat-no': { const r = await call<string>('answer_seat', { p_from: id, p_yes: p.k === 'seat-yes' }); return p.k === 'seat-no' || r === 'yes' }
        case 'leave': await call('part_seat', { p_other: id }); return true
        case 'end': await call('end_talk', { p_other: id }); return true
      }
    } catch (e) { console.warn('Not delivered', e); return false }
  }
  /** The time the database gave to what I just sent. */
  private async stamp(to: string, id: string) { const { data: m } = await sb!.from('messages').select('id,body,created_at,conversation_id').eq('id', id).maybeSingle(); if (m) this.x.own(to, m.conversation_id, { id, text: m.body, at: m.created_at }) }
  seen(id: string) { void call('mark_read', { p_other: id }).catch(() => { }) }
  /* ---------- what I share ---------- */
  introduce() { library.tell() }
  async prefs(p: Partial<Prefs>) { const { blocked: _, ...v } = p; library.set({ ...(v.hidden !== undefined && { hidden: v.hidden }) }); if (Object.keys(v).length) await this.then(async () => { const { error } = await sb!.from('user_preferences').update(v).eq('user_id', this.me!); if (error) throw error }) }
  async block(id: string, on: boolean) { const { error } = on ? await sb!.from('blocks').upsert({ blocker: this.me!, blocked: id }, { ignoreDuplicates: true }) : await sb!.from('blocks').delete().eq('blocker', this.me!).eq('blocked', id); if (error) throw error }
  /** Is this person in the building? Asked about whoever shares my table. */
  private gone = new Map<string, number>()
  has(id: string) { if (!library.synced || id === this.me || library.people.has(id)) { this.gone.delete(id); return true } const t = this.gone.get(id); if (!t) { this.gone.set(id, Date.now()); setTimeout(() => this.push(), 4100); return true } return Date.now() - t < 4000 }
  viewersOf(id: string) { return library.watching(id) }
  watch(id: string | null) { library.set({ watch: id ?? '' }); if (id) void this.notes(id) }
  /** Notes already passed at this table. */
  private async notes(id: string) { const { data } = await sb!.from('room_messages').select('id,sender_id,sender_name,body').eq('session_id', id).order('created_at', { ascending: false }).limit(30); if (data?.length) this.x.slips(id, data.reverse().map(n => ({ id: n.id, from: n.sender_id === this.me ? 'You' : n.sender_name, text: n.body, me: n.sender_id === this.me, host: this.rows.get(id)?.user_id === n.sender_id }))) }
  async say(id: string, text: string) { try { await call('pass_note', { p_session: id, p_text: text }); return true } catch { return false } }
  async react(id: string, r: Reaction) { library.react(id, r); return true }
  close() { if (this.ch) void sb!.removeChannel(this.ch) }
}
