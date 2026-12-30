import { fullTime, sentAt } from './when'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { BOOKS, leavesOf, pagesOf, type Book } from '../data/books'
import { entryOf, shelfCode, FLOORS } from '../library/catalogue'
import type { TableSpot } from '../three/HallStage'
import { Cover } from '../library/Cover'
import { STATUS, TABLES, statusOf, tableNo, type Reader, type Reaction, type Session, type Status, type TableStatus } from './types'
import { answer, askSeat, block, clearNote, dropSeat, endTalk, giveSeat, introduce, leaveSeat, openTalk, reactTo, sayHello, sendAway, setPrivacy, unblock, useLive, write, type Talk } from './store'
import { Glyph, Portrait, REACTIONS } from './bits'
import { online } from '../backend/client'
import { useWriting } from './writing'
import { answerPair, askPair, unaskPair, usePair } from '../pair/store'
import { useSolo } from '../solo/store'
import { SOLO } from '../solo/plan'
import { isNear } from './near'
/* Finding the other readers: who sits where, what they share, and a quiet way to say hello. */
const bookOf = (id: string) => BOOKS.find(b => b.id === id)
const EASE = [0.23, 1, 0.32, 1] as const
export const where = (s: Session) => s.turned <= 0 ? 'At the cover' : (b => s.turned >= leavesOf(b) ? 'Finished' : `Page ${Math.min(pagesOf(b), Math.max(1, s.turned * 2 - 1))} of ${pagesOf(b)}`)(BOOKS.find(b => b.id === s.book))
/** How many of the two chairs are taken. */
export const pairOf = (s: Session | null) => `${s ? s.guest ? 2 : 1 : 0}/2`
/** Am I close enough to speak to them? Looked at twice a second, because both of us may be walking. */
export function useNear(id: string) { const [v, set] = useState(() => !online || isNear(id)); useEffect(() => { if (!online) return; const f = () => set(isNear(id)); f(); const t = setInterval(f, 500); return () => clearInterval(t) }, [id]); return v }
/** What stands in the way of reading together with somebody who sits: nothing (''), or the reason. undefined: they do not sit in a seat for two. */
function useSeatBeside(who: Reader): string | undefined {
  const L = useLive(), S = useSolo(), P = usePair(), n = who.name; if (!online) return undefined
  const s = L.sessions.find(q => q.reader.id === who.id && !q.mine), i = S.seats.findIndex(q => q?.id === who.id && !q.me); if (!s && i < 0) return undefined; if (P.pair) return P.pair.other.id === who.id ? undefined : 'You are already reading together with somebody.'
  if (s) { if (s.guest) return `${n} is reading together with somebody.`; if (s.status === 'quiet') return `${n} is reading quietly.`; if (!s.seats || statusOf(s) === 'away') return `${n} would rather keep reading alone.`; const o = L.sessions.find(q => q.table === s.table && q !== s); return !o || o.mine ? L.mine && !o?.mine ? 'Get up first, then walk over.' : '' : `The seat beside ${n} is taken.` }
  if (S.seats[i]!.with) return `${n} is reading together with somebody.`; const b = SOLO[i].beside; if (b === undefined) return 'There is no seat beside this one.'; if (S.mine !== null && S.mine !== b) return 'Get up first, then walk over.'; return !S.seats[b] || S.seats[b]!.me ? '' : `The seat beside ${n} is taken.`
}
/** The question itself, for every card that shows somebody in a seat. */
export function ReadTogether({ who, plaque }: { who: Reader; plaque?: boolean }) {
  const why = useSeatBeside(who), P = usePair(), near = useNear(who.id), c = plaque ? 'plaque t-ui' : 'link t-ui font-semibold'; if (why === undefined) return null
  return P.sent?.who.id === who.id ? <button className={c} onClick={unaskPair}>Waiting for a yes. Cancel</button> : <button className={c} disabled={!!why || !near || P.busy || !!P.sent} onClick={() => void askPair(who)}>Read Together</button>
}
export function WhyNot({ who }: { who: Reader }) { const why = useSeatBeside(who), near = useNear(who.id); return why || !near ? <>{!near ? `Walk up to ${who.name} to speak to them.` : why}</> : null }
export const Dot = ({ st }: { st: TableStatus }) => <i className={`dot dot-${st}`} aria-hidden="true" />
const Sample = () => <span className="sample">Sample reader</span>

/* ---------- small marks over the tables ---------- */
/** One mark per table. It opens into a card only for the table you are close to, point at or tab to. */
export function SeatTags({ sessions, spots, onTable }: { sessions: Session[]; spots: RefObject<((s: TableSpot[]) => void) | null>; onTable(i: number): void }) {
  const el = useRef<(HTMLButtonElement | null)[]>([]), [near, setNear] = useState(-1), [over, setOver] = useState(-1), was = useRef(-1), show = over >= 0 ? over : near
  useEffect(() => {
    spots.current = l => {
      let best = -1, d = 5.4; l.forEach((p, i) => { const e = el.current[i]; if (!e) return; e.style.transform = `translate(${(p.far < 7 ? Math.max(e.offsetWidth / 2 + 6, Math.min(innerWidth - e.offsetWidth / 2 - 6, p.x)) : Math.max(20, Math.min(innerWidth - 20, p.x))).toFixed(1)}px,${Math.max(150, p.y).toFixed(1)}px) translate(-50%,-100%)`; const o = p.seen ? Math.min(1, (p.far - 2) / 1, (19 - p.far) / 4) : 0; e.style.opacity = o.toFixed(2); e.style.visibility = o > 0.05 ? 'visible' : 'hidden'; e.dataset.far = p.far > 10 ? 'yes' : 'no'; if (o > 0.4 && p.far < d) { d = p.far; best = i } })
      if (best !== was.current) { was.current = best; setNear(best) }
    }; return () => { spots.current = null }
  }, [spots])
  return <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.8 } }}>{TABLES.map((t, i) => {
    const two = sessions.filter(q => q.table === i), s = two.find(q => q.mine) ?? two[0] ?? null, s2 = two.find(q => q !== s), taken = online ? `${two.length}/2` : pairOf(s), st = statusOf(s), b = s && !s.hush ? bookOf(s.book) : null, open = show === i && !!s
    return <button key={t} ref={e => { el.current[i] = e }} className="seat-tag" data-open={open} style={{ visibility: 'hidden', zIndex: open ? 7 : 6 }} onClick={() => onTable(i)} onPointerEnter={e => e.pointerType === 'mouse' && setOver(i)} onPointerLeave={() => setOver(-1)} onFocus={() => setOver(i)} onBlur={() => setOver(-1)}
      aria-label={s ? `${tableNo(i)}. ${s.mine ? 'You' : s.reader.name}. ${STATUS[st]}. ${b ? `Reading ${b.title}` : 'The comic is not shared'}` : `${tableNo(i)}. ${taken} seats taken. ${STATUS.seat}`}>
      {open && s ? <span className="seat-card">
        <Portrait avatar={s.reader.avatar} w={52} h={64} /><span className="min-w-0">
          <b>{s.mine ? 'You' : s.reader.name}{s2 && ` and ${s2.mine ? 'you' : s2.reader.name}`}</b><span className="seat-status"><Dot st={st} />{STATUS[st]}</span>
          <span lang={b?.lang} className="seat-book">{b ? b.title : 'Comic not shared'}</span><small>{tableNo(i)}, {taken}{s.reader.sample ? ', sample reader' : ''}</small></span>{b && <Cover b={b} className="seat-cover" />}</span>
        : <span className="seat-mark"><Dot st={st} /><span>{STATUS[st]}, {taken}</span></span>}
    </button>
  })}</motion.div>
}

/* ---------- standing at somebody's table ---------- */
export function ReaderPanel({ s, beside, onBeside, onSit, onFollow, onBook, onProfile }: { s: Session; /** Whoever sits in the other chair, on their own or together with them. */ beside: Session | null; onBeside(): void; /** The other chair is free, and I may just sit down. */ onSit?(): void; onFollow(): void; onBook(): void; onProfile(): void }) {
  const L = useLive(), b = s.hush ? null : bookOf(s.book) ?? null, st = statusOf(s), t = L.talks.find(q => q.id === s.reader.id), [hello, setHello] = useState(false), first = s.reader.name, together = L.beside === s.reader.id
  const why = useSeatBeside(s.reader), near = useNear(s.reader.id), canAsk = s.asks && st !== 'away', canSit = !s.guest && s.seats && st !== 'away'
  return <><div className="reader">
    {b ? <button className="reader-cover" onClick={onBook} aria-label={`About ${b.title}`}><Cover b={b} /></button> : <span className="cover-hush" aria-hidden="true" />}
    <div className="min-w-0">
      <div className="reader-head"><Portrait avatar={s.reader.avatar} w={58} h={72} />{beside ? <button className="reader-other" onClick={onBeside} aria-label={`${beside.reader.name}, at the same table`} title={beside.reader.name}><Portrait avatar={beside.reader.avatar} w={58} h={72} className="reader-second" /></button> : s.guest && <Portrait avatar={s.guest.avatar} w={58} h={72} className="reader-second" />}
        <div className="min-w-0"><h2 className="t-dept m-0 font-serif font-bold text-[#f3ead8] [overflow-wrap:anywhere]">{first}{s.guest && <span className="reader-and"> and {s.guest.id === 'me' ? 'you' : s.guest.name}</span>}</h2>
          <p className="t-ui m-0 reader-line"><span className="seat-status"><Dot st={st} />{STATUS[st]}</span><span>{TABLES[s.table]}, {tableNo(s.table)}</span><span className="tabular-nums">{online ? beside ? '2/2' : '1/2' : pairOf(s)} seats taken</span>{s.reader.sample && <Sample />}</p></div></div>
      <p className="t-body mt-2 mb-3">{b ? <><span lang={b.lang} className="font-semibold">{b.title}</span><br />{s.paused ? 'Taking a break' : where(s)}</> : 'This reader keeps the comic private.'}</p>
      <div className="reader-actions">
        {t && t.state !== 'declined' ? <button className="plaque t-ui" onClick={() => openTalk(t.id)}>{t.state === 'asked' ? 'Hello sent' : 'Open messages'}</button> : <button className="plaque t-ui" disabled={!canAsk || !near} onClick={() => { clearNote(); setHello(true) }}>Say Hello</button>}
        {online ? <><ReadTogether who={s.reader} />{onSit && <button className="link t-ui font-semibold" onClick={onSit}>Sit and read</button>}</> : together ? <button className="link t-ui font-semibold" onClick={() => leaveSeat()}>Leave the table</button> : t?.seat === 'asked' ? <button className="link t-ui font-semibold" onClick={() => dropSeat(s.reader.id)}>Waiting for a yes. Cancel</button> : <button className="link t-ui font-semibold" disabled={!canSit} onClick={() => { clearNote(); void askSeat(s.reader) }}>Read Together</button>}
        {b && <button className="link t-ui font-semibold" onClick={onBook}>View Book</button>}
        <button className="link t-ui font-semibold" onClick={onProfile}>View Profile</button>
        {s.live && b && <button className="link t-ui font-semibold" onClick={onFollow}>Follow along</button>}
      </div>
      {online ? (why || !canAsk || !near) && <p className="t-ui mt-1 mb-0 text-[#cdc4b4]">{!canAsk && st !== 'away' ? `${first} is not taking messages.` : <WhyNot who={s.reader} />}</p> : !canAsk || !canSit ? <p className="t-ui mt-1 mb-0 text-[#cdc4b4]">{!canAsk ? st === 'away' ? `${first} is away from the table.` : `${first} is not taking messages.` : s.guest ? 'Both chairs at this table are taken.' : `${first} would like to keep the table.`}</p> : st === 'quiet' ? <p className="t-ui mt-1 mb-0 text-[#cdc4b4]">A hello waits until {first} looks up from the page.</p> : null}
    </div></div>
    <AnimatePresence>{hello && <Hello key="hello" who={s.reader} onClose={() => setHello(false)} />}</AnimatePresence></>
}

/* ---------- small windows ---------- */
export function Card({ children, label, onClose, wide }: { children: ReactNode; label: string; onClose(): void; wide?: boolean }) {
  const r = useRef<HTMLDivElement>(null), was = useRef<Element | null>(null)
  useEffect(() => { was.current = document.activeElement; (r.current?.querySelector<HTMLElement>('[data-first]') ?? r.current?.querySelector<HTMLElement>('input:not([type=radio]):not([type=checkbox]), textarea, button'))?.focus({ preventScroll: true }); return () => (was.current as HTMLElement | null)?.focus?.({ preventScroll: true }) }, [])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose() } if (e.key === 'Tab') { const f = [...r.current!.querySelectorAll<HTMLElement>('button:not(:disabled), input, textarea, a[href]')]; if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() } } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true) }, [onClose])
  return <motion.div role="dialog" aria-modal="true" aria-label={label} className="card-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.16 } }} onPointerDown={e => e.target === e.currentTarget && onClose()}><motion.div ref={r} className={`card ${wide ? 'card-wide' : ''}`} initial={{ y: 18 }} animate={{ y: 0, transition: { duration: 0.35, ease: EASE } }}>{children}<button className="card-x" aria-label="Close" onClick={onClose}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button></motion.div></motion.div>
}
export function Hello({ who, text = '', onClose }: { who: Reader; text?: string; onClose(): void }) {
  const { me } = useLive(), [name, setName] = useState(me.name), [t, setT] = useState(text)
  return <Card label={`Say hello to ${who.name}`} onClose={onClose}><form onSubmit={e => { e.preventDefault(); if (!t.trim() && !online) return; introduce({ name: name.trim() }); void sayHello(who, t); onClose() }}>
    <h3 className="card-title">Say hello to {who.name}</h3><p className="card-note">{who.sample ? 'This is a sample reader. The replies are written in advance.' : online ? 'The conversation opens only if they say yes. Only the two of you can read it. It is kept so you can both come back to it.' : 'The conversation opens only if they say yes. Only the two of you can read it, and nothing is saved.'}</p>
    <label className="field"><span>Your name</span><input value={name} maxLength={24} autoComplete="nickname" placeholder="A reader" onChange={e => setName(e.target.value)} /></label>
    <label className="field"><span>{online ? 'Message (optional)' : 'Message'}</span><textarea rows={3} value={t} maxLength={140} onChange={e => setT(e.target.value)} /></label>
    <div className="card-foot"><button className="plaque t-ui" disabled={!online && !t.trim()}>Send request</button><button type="button" className="link t-ui" onClick={onClose}>Not now</button></div></form></Card>
}
export function Profile({ who, s, place, onClose, onBook }: { who: Reader; s: Session | null; place?: string; onClose(): void; onBook(): void }) {
  const [hello, setHello] = useState(false), L = useLive(), talk = L.talks.find(t => t.id === who.id && t.state !== 'declined'), b = s && !s.hush ? bookOf(s.book) : null, gone = L.privacy.blocked.some(q => q.rid === (who.rid ?? who.id)), st = statusOf(s), near = useNear(who.id), why = useSeatBeside(who)
  if (hello) return <Hello who={who} onClose={onClose} />
  return <Card label={`${who.name}, profile`} onClose={onClose}><div className="who"><Portrait avatar={who.avatar} w={104} h={130} /><div className="min-w-0"><h3 className="card-title">{who.name}</h3>{who.sample && <Sample />}<p className="card-note">{who.bio || 'No introduction yet.'}</p></div></div>
    <dl className="facts-list"><dt>Status</dt><dd className="seat-status"><Dot st={s ? st : 'away'} />{s ? STATUS[st] : place ? 'Walking about' : 'Not at a table'}</dd>{!s && place && <><dt>Where</dt><dd>{place}</dd></>}{s && <><dt>Seat</dt><dd>{TABLES[s.table]}, {tableNo(s.table)}</dd></>}<dt>Reading</dt><dd>{b ? <button className="inline" lang={b.lang} onClick={onBook}>{b.title}</button> : 'Not shared'}</dd></dl>
    <div className="card-foot">{gone ? <><span className="card-note">Blocked. They cannot write to you or ask for your chair.</span><button className="link t-ui font-semibold" onClick={() => unblock(who.rid ?? who.id)}>Unblock</button></> : <>{online && (talk ? <button className="plaque t-ui" onClick={() => { openTalk(who.id); onClose() }}>Open messages</button> : <button className="plaque t-ui" disabled={!near || !!s && (!s.asks || st === 'away')} onClick={() => { clearNote(); setHello(true) }}>Say Hello</button>)}<ReadTogether who={who} /><button className="link t-ui font-semibold warn" onClick={() => { block(who); onClose() }}>Block this reader</button></>}</div>{online && !gone && (why || !near) && <p className="card-note"><WhyNot who={who} /></p>}</Card>
}
export function BookCard({ b, onClose, onOpen, onShelf }: { b: Book; onClose(): void; onOpen(): void; onShelf(): void }) {
  const e = entryOf(b.id)
  return <Card label={b.title} onClose={onClose} wide><div className="about"><Cover b={b} /><div className="min-w-0"><h3 className="card-title" lang={b.lang}>{b.title}</h3><p className="card-note">{b.author}, {e.year}</p><p lang={b.lang} className="t-body mt-2">{b.desc}</p>
    <dl className="facts-list"><dt>Department</dt><dd>{e.dept.name}, {e.sub}</dd><dt>Shelf</dt><dd>{shelfCode(e.dept.floor, e.bay)}, {FLOORS[e.dept.floor].name}</dd><dt>Format</dt><dd>{e.format}, {e.language}</dd><dt>For</dt><dd>{e.age}</dd>{b.rights && <><dt>License</dt><dd><a href={b.rights.licenseUrl} target="_blank" rel="noopener noreferrer license">{b.rights.short}</a>, copyright {b.rights.copyright}</dd></>}</dl>
    <div className="card-foot"><button className="plaque t-ui" onClick={onOpen}>Open this comic</button><button className="link t-ui font-semibold" onClick={onShelf}>Walk to its shelf</button></div></div></div></Card>
}
const CHOICE: [Status, string][] = [['chat', 'Hellos appear while you read.'], ['quiet', 'Nothing appears while your comic is open. Messages wait for you. Requests to read together are turned down.'], ['away', 'Messages and chair requests are turned down for you.']]
export function PrivacyCard({ onClose }: { onClose(): void }) {
  const { privacy: p, me, connected } = useLive(), [bio, setBio] = useState(me.bio ?? ''), T = ({ on, set, title, note }: { on: boolean; set(v: boolean): void; title: string; note: string }) => <label className="choice"><input type="checkbox" checked={on} onChange={e => set(e.target.checked)} /><span><b>{title}</b>{note}</span></label>
  return <Card label="Privacy and availability" onClose={onClose}><h3 className="card-title">Privacy and availability</h3>
    <fieldset className="choices"><legend>Your availability</legend>{CHOICE.map(([v, note]) => <label key={v} className="choice"><input type="radio" name="availability" checked={p.status === v} onChange={() => setPrivacy({ status: v })} /><span><b><Dot st={v} />{STATUS[v]}</b>{note}</span></label>)}</fieldset>
    <fieldset className="choices"><legend>What others see</legend>{T({ on: p.hush, set: v => setPrivacy({ hush: v }), title: 'Hide my current comic', note: 'The title, cover and page stay on this device.' })}{T({ on: p.hidden, set: v => setPrivacy({ hidden: v }), title: 'Hide that I am here', note: 'Your seat looks free to everyone else.' })}</fieldset>
    <fieldset className="choices"><legend>Who may ask</legend>{T({ on: p.asks, set: v => setPrivacy({ asks: v }), title: 'Allow message requests', note: 'You still say yes or no to each one.' })}{T({ on: p.seats, set: v => setPrivacy({ seats: v }), title: 'Allow requests to read together', note: 'Nobody sits down without your yes.' })}</fieldset>
    <label className="field"><span>About you, on your profile</span><input value={bio} maxLength={120} onChange={e => setBio(e.target.value)} onBlur={() => introduce({ bio: bio.trim() })} /></label>
    {p.blocked.length > 0 && <fieldset className="choices"><legend>Blocked readers</legend>{p.blocked.map(b => <p key={b.rid} className="blocked"><span>{b.name}</span><button className="link t-ui font-semibold" onClick={() => unblock(b.rid)}>Unblock</button></p>)}</fieldset>}
    <p className="card-note">{connected ? 'Connected. Other people with this page open can meet you here.' : online ? 'Not connected right now. Trying again.' : 'No live connection in this view, so only sample readers are here.'}</p></Card>
}

/* ---------- conversations ---------- */
/** Requests and new messages, one at a time, at the edge of the screen. */
export function Callers({ quiet, book, turned }: { quiet: boolean; /** The comic open in my hands, and how far I am. */ book: string | null; turned: number }) {
  const { talks, talk, mine } = useLive(), S = useSolo(), P = usePair(), w = P.asks[0] ?? null, own = S.mine !== null ? S.seats[S.mine] : null, t = quiet || w ? null : talks.find(q => q.id !== talk && (q.seat === 'incoming' || q.state === 'incoming')) ?? null, fresh = quiet || t || w ? null : talks.find(q => q.id !== talk && q.state === 'open' && q.unread > 0) ?? null
  return <div className="callers" role="status" aria-live="polite"><AnimatePresence mode="wait">
    {w ? <motion.div key={'w' + w.id} className="caller" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}><Portrait avatar={w.who.avatar} w={46} h={58} /><div className="min-w-0"><p className="m-0"><b>{w.who.name}</b> asks to read with you</p>
      <div className="caller-foot"><button className="mini" onClick={() => void answerPair(w.id, true, book ?? mine?.book ?? own?.comic ?? '', turned)}>Accept</button><button className="link t-ui" onClick={() => void answerPair(w.id, false)}>Not now</button><button className="link t-ui" onClick={() => { void answerPair(w.id, false); block(w.who) }}>Block</button></div></div></motion.div>
      : t ? <motion.div key={t.id + t.seat} className="caller" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}><Portrait avatar={t.who.avatar} w={46} h={58} /><div className="min-w-0"><p className="m-0"><b>{t.who.name}</b> {t.seat === 'incoming' ? 'asks to read with you' : 'says hello'} {t.who.sample && <Sample />}</p>{t.seat !== 'incoming' && t.msgs.length > 0 && <p className="caller-text">{t.msgs[t.msgs.length - 1].text}</p>}
      <div className="caller-foot">{t.seat === 'incoming' ? <><button className="mini" onClick={() => giveSeat(t.id, true)}>Offer the chair</button><button className="link t-ui" onClick={() => giveSeat(t.id, false)}>Not now</button></> : <><button className="mini" onClick={() => answer(t.id, true)}>Accept</button><button className="link t-ui" onClick={() => answer(t.id, false)}>Not now</button></>}<button className="link t-ui" onClick={() => block(t.who)}>Block</button></div></div></motion.div>
      : fresh ? <motion.button key={'f' + fresh.id} className="caller caller-line" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} onClick={() => openTalk(fresh.id)}><Portrait avatar={fresh.who.avatar} w={34} h={42} /><span className="min-w-0"><b>{fresh.who.name}</b><span className="caller-text">{fresh.msgs[fresh.msgs.length - 1]?.text}</span></span></motion.button> : null}
  </AnimatePresence></div>
}
export function TalkPanel({ t, others, onProfile }: { t: Talk; /** My other conversations. Each stays open while I am in this one. */ others: Talk[]; onProfile(): void }) {
  const [, turn] = useState(0); useEffect(() => { const i = setInterval(() => turn(n => n + 1), 60e3); return () => clearInterval(i) }, []) // "today" ends at midnight
  const [v, setV] = useState(''), end = useRef<HTMLDivElement>(null), n = t.msgs.length, box = useRef<HTMLInputElement>(null), open = t.state === 'open', L = useLive(), [writing, tell] = useWriting(open && t.cid ? 'talk:' + t.cid : null)
  useEffect(() => () => tell(false), [tell]); useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [n, t.state]); useEffect(() => { if (open && matchMedia('(pointer: fine)').matches) box.current?.focus({ preventScroll: true }) }, [open])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); openTalk(null) } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true) }, [])
  return <motion.aside className="talk" aria-label={`Messages with ${t.who.name}`} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0, transition: { duration: 0.35, ease: EASE } }} exit={{ opacity: 0, x: 16, transition: { duration: 0.18 } }}>
    <header><button className="talk-who" onClick={onProfile}><Portrait avatar={t.who.avatar} w={42} h={52} /><span className="min-w-0"><b>{t.who.name}</b><small>{t.who.sample ? 'Sample reader, replies are not live' : 'Only the two of you can read this'}</small></span></button><button className="talk-x" aria-label="Close messages" onClick={() => openTalk(null)}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button></header>
    {others.length > 0 && <nav className="talk-others" aria-label="Your other conversations">{others.map(o => <button key={o.id} onClick={() => openTalk(o.id)} title={o.who.name} aria-label={`${o.who.name}${o.unread ? `, ${o.unread} new` : ''}`}><Portrait avatar={o.who.avatar} w={30} h={38} /><span>{o.who.name}{o.unread > 0 && ` (${o.unread})`}</span></button>)}</nav>}
    <div className="talk-log" role="log" aria-live="polite">{t.msgs.map(m => <div key={m.id} className={`msg ${m.me ? 'msg-me' : ''}`}><p>{m.text}</p>{m.at && <time dateTime={m.at} title={fullTime(m.at)}>{sentAt(m.at)}</time>}{m.me ? m.r && <span className="msg-r"><Glyph r={m.r} s={16} /><span className="sr-only">{t.who.name} reacted</span></span> : <span className="msg-rs" data-on={!!m.mineR}>{REACTIONS.map((r: Reaction) => <button key={r} aria-pressed={m.mineR === r} aria-label={`React: ${r}`} onClick={() => reactTo(t.id, m.id, r)}><Glyph r={r} s={16} /></button>)}</span>}</div>)}
      {t.state === 'asked' && <p className="talk-state">Waiting for {t.who.name} to say yes.</p>}{t.state === 'incoming' && <div className="talk-state"><p className="m-0">{t.who.name} would like to talk.</p><button className="mini" onClick={() => answer(t.id, true)}>Accept</button><button className="link t-ui" onClick={() => answer(t.id, false)}>Not now</button></div>}
      {t.state === 'declined' && <p className="talk-state">{t.who.name} would rather not talk now.</p>}{t.state === 'ended' && <p className="talk-state">This conversation has ended.</p>}{L.note && <p className="talk-state">{L.note}</p>}<div ref={end} /></div>
    {open && <p className="writing" role="status">{writing.length > 0 && <>{t.who.name} is writing<i /><i /><i /></>}</p>}
    {open && <form onSubmit={e => { e.preventDefault(); void write(t.id, v); setV(''); tell(false) }}><label className="sr-only" htmlFor="talk-in">Message</label><input id="talk-in" ref={box} value={v} maxLength={280} placeholder="Write a message" autoComplete="off" onChange={e => { setV(e.target.value); tell(!!e.target.value.trim()) }} /><button className="mini" disabled={!v.trim()}>Send</button></form>}
    <footer><button className="link t-ui" onClick={() => endTalk(t.id)}>{t.state === 'asked' ? 'Take it back' : 'End conversation'}</button><button className="link t-ui warn" onClick={() => block(t.who)}>Block</button></footer></motion.aside>
}
/** Both readers at one table, and how far they have come. */
export function Pair({ s }: { s: Session }) { const g = s.guest!; return <div className="pair"><Portrait avatar={s.reader.avatar} w={38} h={48} /><Portrait avatar={g.avatar} w={38} h={48} /><span><b>{s.mine ? 'You' : s.reader.name} and {g.id === 'me' ? 'you' : g.name}</b><small>Reading together, {s.hush ? 'comic not shared' : where(s).toLowerCase()}</small></span>{s.mine && !online && <button className="link t-ui" onClick={sendAway}>Take the chair back</button>}</div> }
