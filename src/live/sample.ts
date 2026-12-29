import type { LiveTransport, Packet, Reaction, Reader, Session, Slip, TransportEvents } from './types'
/* Four invented readers who turn pages, so the room is not empty while prototyping.
   Delete this file and its line in store.ts for production. */
interface Script { s: Session; pace: number; talk: [string, string][]; reply: string[]; says: string[] }
const T0 = Date.now(), mk = (id: string, table: number, name: string, bio: string, avatar: number, book: string, turned: number, viewers: number, o: Partial<Session> = {}): Session => ({ id: 'sample-' + id, table, reader: { id: 'sample-' + id, rid: 'sample-' + id, name, bio, avatar, sample: true }, book, turned, live: true, paused: false, mode: 'silent', chat: true, viewers, since: T0 - 6e5, status: 'chat', hush: false, asks: true, seats: true, guest: null, ...o })
const CAST: Script[] = [
  { s: mk('mira', 0, 'inkwell_mira', 'Reads the last page first, then pretends to be surprised.', 0, 'dragon-cartographer', 3, 7), pace: 11, talk: [['opal', 'The dragon asking about his good side!'], ['fen', 'I would absolutely draw him from the left.'], ['inkwell_mira', 'Next page is my favourite.'], ['opal', 'No spoilers please'], ['reed', 'Just sat down. What did I miss?']], reply: ['Glad you found this table.', 'Shh, here comes the good bit.'], says: ['Hello! I am at the part with the map. Do you like dragon stories?', 'I always read the last page first. Then I act surprised.', 'There is a chair here if you want to read this one with me.', 'Ha! That is exactly what I thought.'] },
  { s: mk('mitu', 3, 'mitu_reads', 'রাতের বেলা জোরে জোরে পড়তে ভালো লাগে।', 2, 'tuntuni', 4, 12, { mode: 'video', guest: { id: 'sample-farhan', name: 'farhan', avatar: 5, sample: true } }), pace: 13, talk: [['farhan', 'টুনটুনির সাহস আছে!'], ['mitu_reads', 'এবার রানিমার পালা।'], ['joya', 'আমার দাদি এই গল্পটা বলতেন।'], ['farhan', 'হাহাহা, উড়ে গেল!']], reply: ['এসো এসো, বসো।', 'পরের পাতাটা দেখো!'], says: ['হ্যালো! আমরা দুজনে টুনটুনির গল্পটা পড়ছি।', 'ছোটবেলায় দাদির মুখে শুনেছি এই গল্প।', 'তোমার প্রিয় কমিক কোনটা?', 'হাহা, ঠিক বলেছ!'] },
  { s: mk('bertrand', 4, 'grandpa_ode', 'Has read every book on this side of the hall. Twice.', 3, 'fox-rain', 2, 4, { status: 'quiet' }), pace: 16, talk: [['wren', 'I love how slowly you turn the pages.'], ['grandpa_ode', 'The rain is in no hurry.'], ['ila', 'It is raining here too.']], reply: ['Pull up a chair.', 'Take your time. I do.'], says: ['Good day. Sorry for the wait, I wanted to finish the page.', 'I have read this one eleven times. The rain never gets old.', 'Quite so.', 'You have good taste. Now, back to my fox.'] },
  { s: mk('tomas', 5, 'tomas.turns', 'Quiet, but will nod if you nod first.', 1, 'chat-montmartre', 2, 0, { live: false, chat: false, status: 'away', hush: true, book: '', asks: false, seats: false }), pace: 15, talk: [], reply: [], says: [] },
]
const OPAL: Script = { s: mk('opal', 0, 'opal', 'Always looking for a second chair.', 4, 'moon-kite', 1, 0), pace: 99, talk: [], reply: [], says: ['Thank you! This is a lovely lamp.', 'Tell me when you want to turn the page.', 'I did not see that coming.', 'What are you reading after this?'] }
export class SampleTransport implements LiveTransport {
  readonly kind = 'sample'; private on!: TransportEvents; private timers: number[] = []; private at: string | null = null; private n = 0; private line = 0
  async open(on: TransportEvents) {
    this.on = on; this.push()
    for (const c of CAST) this.timers.push(window.setInterval(() => { c.s = { ...c.s, turned: c.s.turned >= 6 ? 1 : c.s.turned + 1 }; this.push() }, c.pace * 1000))
    this.timers.push(window.setInterval(() => { const c = CAST[Math.random() * 3 | 0]; c.s = { ...c.s, viewers: Math.max(2, Math.min(18, c.s.viewers + (Math.random() < 0.5 ? -1 : 1))) }; this.push() }, 9000))
    this.timers.push(window.setInterval(() => { const c = CAST.find(q => q.s.id === this.at); if (!c || !c.talk.length) return; if (Math.random() < 0.6) this.on.react(c.s.id, (['heart', 'star', 'laugh', 'gasp'] as Reaction[])[Math.random() * 4 | 0], false); if (this.line < c.talk.length && Math.random() < 0.62) this.slip(c, ...c.talk[this.line++]) }, 3600)); return true
  }
  private slip(c: Script, from: string, text: string) { this.on.slip(c.s.id, { id: 's' + ++this.n, from, text, host: from === c.s.reader.name } satisfies Slip) }
  private push() { this.on.sessions(CAST.map(c => ({ ...c.s, viewers: c.s.viewers + (this.at === c.s.id ? 1 : 0) }))) }
  publish() { /* sample readers do not see you */ }
  watch(id: string | null) { this.at = id; this.line = 0; this.push(); const c = CAST.find(q => q.s.id === id); if (c?.talk.length) window.setTimeout(() => { if (this.at === id) this.slip(c, ...c.talk[this.line++]) }, 1400) }
  async say(id: string) { const c = CAST.find(q => q.s.id === id); if (c?.reply.length) { const r = c.reply[this.n % c.reply.length]; window.setTimeout(() => { if (this.at === id) this.slip(c, c.s.reader.name, r) }, 1900) } return true }
  async react() { return true }
  introduce() { /* sample readers do not see you */ }
  /** A pretend conversation, so the prototype can be tried alone. The screens say so. */
  async tell(id: string, p: Packet) {
    const c = CAST.find(q => q.s.id === id) ?? (id === OPAL.s.id ? OPAL : null); if (!c) return false; const from: Reader = c.s.reader, later = (ms: number, q: Packet) => { this.timers.push(window.setTimeout(() => this.on.packet(from, q), ms)) }, quiet = c.s.status === 'quiet', line = () => c.says[Math.min(this.said.set(id, (this.said.get(id) ?? -1) + 1).get(id)!, c.says.length - 1)]
    if (p.k === 'ask') { later(quiet ? 9000 : 2600, { k: 'yes' }); later(quiet ? 11000 : 5200, { k: 'msg', id: 'r' + ++this.n, text: line() }) }
    if (p.k === 'msg') { if (Math.random() < 0.4) later(1300, { k: 'react', id: p.id, r: (['heart', 'laugh', 'star'] as Reaction[])[this.n % 3] }); later(2600 + Math.random() * 2200, { k: 'msg', id: 'r' + ++this.n, text: line() }) }
    if (p.k === 'sit') later(3200, { k: c.s.guest ? 'seat-no' : 'seat-yes' })
    if (p.k === 'leave' || p.k === 'seat-no') this.seatFor(id, null); return true
  }
  private said = new Map<string, number>()
  /** Seat you in the free chair at a sample table. */
  seatFor(id: string, guest: Reader | null) { const c = CAST.find(q => q.s.id === id); if (c && !(c.s.guest?.sample && !guest)) { c.s = { ...c.s, guest }; this.push() } }
  /** One sample reader comes by to ask for the free chair, so the owner's side can be tried too. */
  visit() { this.on.packet(OPAL.s.reader, { k: 'sit' }) }
  close() { this.timers.forEach(clearInterval) }
}
