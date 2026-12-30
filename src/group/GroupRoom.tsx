import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { catalogued } from '../backend/progress'
import { whoIs } from '../backend/identity'
import { online } from '../backend/client'
import { BOOKS, leavesOf, pagesOf, type Book } from '../data/books'
import { Cover } from '../library/Cover'
import { Portrait } from '../live/bits'
import { Card, Profile } from '../live/People'
import { introduce, openTalk, useLive } from '../live/store'
import { AVATARS, type Reader } from '../live/types'
import { fullTime, sentAt } from '../live/when'
import { useWriting } from '../live/writing'
import type { HallStage, TableSpot } from '../three/HallStage'
import { Answered, Asking, AskCard, LeaveCard, TableCard } from './Host'
import { ask, closeTable, coverChat, ears, finish, handOver, join, leave, LONG, onPage, openChat, quietNote, redraw, SEATS, speak, start, unask, useGroups, type Group, type Member } from './store'
/* Reading at the long tables: who sits where, one comic for everybody, and talk that stays at the table. */
interface Props { hall: RefObject<HallStage | null>; screen: string; table: number; phase: string; ready: boolean; book: Book | null; turned: number; spots: RefObject<((s: TableSpot[]) => void) | null>; onTable(i: number): void; onHall(): void; onRead(b: Book): void; onPageTo(p: number): void; onCloseBook(): void; onRoom(top: number, side: number): void; onBeside(on: boolean): void }
const EASE = [0.23, 1, 0.32, 1] as const, bookOf = (id: string) => BOOKS.find(b => b.id === id) ?? null
const at = (b: Book | null, turned: number) => !b || turned <= 0 ? 'At the cover' : turned >= leavesOf(b) ? 'Finished' : `Page ${Math.min(pagesOf(b), Math.max(1, turned * 2 - 1))}`
const LiveReading = () => <span className="live live-reading"><i />LIVE READING</span>
const count = (g: Group | null) => `${g?.members.length ?? 0}/${SEATS}`
const nameOf = (m: Member) => m.me ? 'You' : m.who.name

/* ---------- over the tables ---------- */
function Tags({ groups, spots, onTable }: { groups: (Group | null)[]; spots: Props['spots']; onTable(i: number): void }) {
  const el = useRef<(HTMLButtonElement | null)[]>([]), [near, setNear] = useState(-1), [over, setOver] = useState(-1), was = useRef(-1), show = over >= 0 ? over : near
  useEffect(() => {
    spots.current = l => {
      let best = -1, d = 5.8; l.forEach((p, i) => { const e = el.current[i]; if (!e) return; const half = e.offsetWidth / 2 + 6; e.style.transform = `translate(${Math.max(half, Math.min(innerWidth - half, p.x)).toFixed(1)}px,${Math.max(150, p.y).toFixed(1)}px) translate(-50%,-100%)`; const o = p.seen ? Math.min(1, p.far - 2, (17 - p.far) / 4) : 0; e.style.opacity = o.toFixed(2); e.style.visibility = o > 0.05 ? 'visible' : 'hidden'; if (o > 0.4 && p.far < d) { d = p.far; best = i } })
      if (best !== was.current) { was.current = best; setNear(best) }
    }; return () => { spots.current = null }
  }, [spots])
  return <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.8 } }}>{LONG.map((t, i) => {
    const g = groups[i], b = g ? bookOf(g.comic) : null, open = show === i && !!g, full = g?.members.length === SEATS
    return <button key={t} ref={e => { el.current[i] = e }} className="seat-tag group-tag" data-open={open} style={{ visibility: 'hidden', zIndex: open ? 7 : 6 }} onClick={() => onTable(i)} onPointerEnter={e => e.pointerType === 'mouse' && setOver(i)} onPointerLeave={() => setOver(-1)} onFocus={() => setOver(i)} onBlur={() => setOver(-1)}
      aria-label={`${t}, group table. ${count(g)} seats taken${full ? ', full' : ''}${g?.reading ? `. Live reading${b ? `: ${b.title}` : ''}` : ''}`}>
      {open ? <span className="seat-card"><span className="min-w-0"><b>{t}</b><span className="seat-status">{g.reading ? <LiveReading /> : null}<span>{count(g)}{full ? ', full' : ''}</span></span>{b && <span lang={b.lang} className="seat-book">{b.title}</span>}<span className="faces">{g.members.map(m => <Portrait key={m.id} avatar={m.who.avatar} w={30} h={38} />)}</span></span>{b && <Cover b={b} className="seat-cover" />}</span>
        : <span className="seat-mark">{g?.reading && <LiveReading />}<span>{g ? count(g) : `Group table, ${count(g)}`}</span></span>}
    </button>
  })}</motion.div>
}

/* ---------- a name for the table ---------- */
function NameCard({ table, onClose, onDone }: { table: number; onClose(): void; onDone(): void }) {
  const { me } = useLive(), [name, setName] = useState(''), [face, setFace] = useState(me.avatar)
  return <Card label={`Sit down at the ${LONG[table]}`} onClose={onClose}><form onSubmit={e => { e.preventDefault(); introduce({ ...(name.trim() && { name: name.trim() }), avatar: face }); onDone() }}><h3 className="card-title">Who is sitting down?</h3><p className="card-note">The others at the table see your name and your character.</p>
    <label className="field"><span>Your name</span><input value={name} maxLength={24} autoComplete="nickname" onChange={e => setName(e.target.value)} /></label>
    <fieldset className="choices"><legend>Your character</legend><div className="pick-faces">{AVATARS.map((a, i) => <label key={a}><input type="radio" name="group-face" checked={face === i} onChange={() => setFace(i)} aria-label={a} /><Portrait avatar={i} w={64} h={78} /></label>)}</div></fieldset>
    <div className="card-foot"><button className="plaque t-ui">Take the seat</button><button type="button" className="link t-ui" onClick={onClose}>Not now</button></div></form></Card>
}
export function ComicCard({ now, fresh, title = 'A comic for the table', note = 'Everyone at the table gets the same comic. You turn the pages.', go = 'Start reading together', onClose, onPick }: { now: string; fresh: boolean; title?: string; note?: string; go?: string; onClose(): void; onPick(id: string): void }) {
  const l = BOOKS.filter(b => !b.scan || catalogued(b.id)), [v, set] = useState(now || l[0].id), b = bookOf(v)!
  return <Card label={title} onClose={onClose} wide><h3 className="card-title">{title}</h3><p className="card-note">{note}</p><div role="radiogroup" aria-label="Comic" className="pick-rail on-dark">{l.map(q => <label key={q.id} className="pick-book"><input type="radio" name="group-book" checked={v === q.id} onChange={() => set(q.id)} aria-label={`${q.title}, ${q.author}`} /><Cover b={q} /></label>)}</div>
    <p lang={b.lang} className="t-lead m-0 font-serif font-semibold text-[#f3ead8]">{b.title}</p><div className="card-foot"><button className="plaque t-ui" disabled={!fresh && v === now} onClick={() => onPick(v)}>{fresh ? go : 'Read this one'}</button><button className="link t-ui" onClick={onClose}>Not now</button></div></Card>
}

/* ---------- the talk at the table ---------- */
function Talk({ g, held, aside, writing, tell, onWho }: { g: Group; held: boolean; /** Private messages are open too. */ aside: boolean; writing: string[]; tell(on: boolean): void; onWho(r: Reader): void }) {
  const S = useGroups(), [v, setV] = useState(''), end = useRef<HTMLDivElement>(null), box = useRef<HTMLInputElement>(null), [, tick] = useState(0), names = writing.flatMap(id => g.members.filter(m => m.id === id).map(m => m.who.name))
  useEffect(() => { const i = setInterval(() => tick(n => n + 1), 60e3); return () => clearInterval(i) }, [])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [S.said.length, names.length]); useEffect(() => { if (matchMedia('(pointer: fine)').matches) box.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[role=dialog][aria-modal]')) { e.stopImmediatePropagation(); openChat(false) } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true) }, []); useEffect(() => () => tell(false), [tell])
  return <motion.aside className={`talk${held ? ' reading-talk' : ''}${aside ? ' talk-aside' : ''}`} aria-label={`Table talk, ${LONG[g.table]}`} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0, transition: { duration: 0.35, ease: EASE } }} exit={{ opacity: 0, x: 16, transition: { duration: 0.18 } }}>
    <header><div className="talk-who"><span className="min-w-0"><b>Table talk</b><small>Only the {g.members.length === 1 ? 'people' : g.members.length} at this table can read it</small></span></div><button className="talk-x" aria-label="Close table talk" onClick={() => openChat(false)}><X /></button></header>
    <div className="talk-log" role="log" aria-live="polite">{!S.said.length && <p className="talk-state">Nobody has said anything yet. Talk about the characters, a scene, or how you think it ends.</p>}
      {S.said.map((m, i) => { const prev = S.said[i - 1], head = !m.me && prev?.from !== m.from, who = g.members.find(q => q.id === m.from); return <div key={m.id} className={`msg ${m.me ? 'msg-me' : ''}`}>{head && (who ? <button className="msg-name" onClick={() => onWho(who.who)}><Portrait avatar={who.who.avatar} w={24} h={30} />{who.who.name}</button> : <span className="msg-name">{m.name}</span>)}<p>{m.text}</p>{m.at && <time dateTime={m.at} title={fullTime(m.at)}>{sentAt(m.at)}</time>}</div> })}
      {S.note && <p className="talk-state">{S.note}</p>}<div ref={end} /></div>
    <Writing names={names} />
    <form onSubmit={e => { e.preventDefault(); void speak(v); setV(''); tell(false) }}><label className="sr-only" htmlFor="group-in">Message to the table</label><input id="group-in" ref={box} value={v} maxLength={280} placeholder="Say something to the table" autoComplete="off" onChange={e => { setV(e.target.value); tell(!!e.target.value.trim()) }} /><button className="mini" disabled={!v.trim()}>Send</button></form><footer />
  </motion.aside>
}
export const Writing = ({ names }: { names: string[] }) => <p className="writing" role="status">{names.length > 0 && <>{names.length > 2 ? 'Several readers are' : `${names.join(' and ')} ${names.length > 1 ? 'are' : 'is'}`} writing<i /><i /><i /></>}</p>
const X = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
const Chevron = ({ right }: { right?: boolean }) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={right ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7'} /></svg>

export function GroupRoom({ hall, screen, table, phase, ready, book, turned, spots, onTable, onHall, onRead, onPageTo, onCloseBook, onRoom, onBeside }: Props) {
  const S = useGroups(), L = useLive(), uid = whoIs().uid, mine = S.mine, g = S.groups[table], my = mine ? S.groups[mine.table] : null, reading = phase === 'reading', [card, setCard] = useState<{ sit: number | undefined } | 'comic' | 'table' | 'leave' | { ask: number | undefined } | { who: Reader } | null>(null), shut = useCallback(() => setCard(null), [])
  const seat = my?.members.find(m => m.me)?.seat, lead = my?.lead === uid, boss = S.rules && my?.host === uid, comic = my ? bookOf(my.comic) : null, same = !!book && !!comic && book.id === comic.id && reading, [writing, tell] = useWriting(mine ? 'group:' + mine.id : null), here = screen === 'group' && ready && phase === 'shelf'
  useEffect(() => { if (ready) hall.current?.groups(S.groups.map(q => q && { comic: q.comic, reading: q.reading, members: q.members.map(m => ({ id: m.id, avatar: m.who.avatar, seat: m.seat, turned: m.turned, open: m.open, me: m.me && !!mine })) })) }, [S.groups, ready, hall, mine])
  useEffect(() => { const f = (t: number, id: string) => hall.current?.long?.spoke(t, id); ears.add(f); return () => { ears.delete(f) } }, [hall])
  useEffect(redraw, [L.me])
  // one place at a time: whoever walks away from the table has given up the chair
  useEffect(() => { if (mine && (screen !== 'group' || table !== mine.table)) leave() }, [mine, screen, table])
  const sat = useRef<string | null>(null); useEffect(() => { const h = hall.current; if (!h || screen !== 'group') { sat.current = null; return } const k = mine && seat !== undefined && mine.table === table ? `${table}.${seat}` : ''; if (k === sat.current || sat.current === null && !k) { sat.current = k; return } sat.current = k; h.go({ at: 'group', table, seat: k ? seat! : null }) }, [mine, seat, table, screen, hall])
  useEffect(() => { const h = hall.current; if (h && screen === 'group') h.hush = !!card; return () => { if (h && card) h.hush = false } }, [card, screen, hall, ready])
  useEffect(() => { if (screen !== 'group') { setCard(null); quietNote() } }, [screen])
  /* the same page for everybody: the page turner's own page is the table's, and the others follow it until they leaf away themselves */
  const [follow, setFollow] = useState(true), target = useRef(0), aim = useRef(0), wait = useRef(false), now = useRef(turned); now.current = turned
  /** Leaf to the table's page: at once, or when the comic has had time to open. */
  const goTo = useCallback((leaf: number, ms = 0) => { clearTimeout(aim.current); wait.current = ms > 0; const go = () => { wait.current = false; target.current = 0; if (leaf < 1 || now.current === leaf) return; target.current = leaf; onPageTo(leaf * 2 - 1); aim.current = window.setTimeout(() => { target.current = 0 }, 6000) }; if (ms) aim.current = window.setTimeout(go, ms); else go() }, [onPageTo])
  useEffect(() => { clearTimeout(aim.current); target.current = 0; wait.current = false; if (!same) return; setFollow(true); const t = my!.reading ? my!.turned : 0; if (t > 1 && t < leavesOf(book)) goTo(t, hall.current?.calm ? 300 : 2300) }, [same]) // eslint-disable-line
  const last = useRef(0); useEffect(() => {
    const moved = last.current !== turned; last.current = turned; if (!same || !my) return
    if (wait.current) { if (turned <= 1) return; clearTimeout(aim.current); wait.current = false } // leafed on before the comic had found the place
    if (target.current) { if (turned !== target.current) return; target.current = 0; clearTimeout(aim.current) }
    if (moved && !lead && my.reading && turned > 1) setFollow(turned === my.turned); if (moved) onPage(turned, true)
  }, [turned, same]) // eslint-disable-line
  useEffect(() => { if (same && my && !lead && my.reading && follow && !wait.current && my.turned > 0 && my.turned < leavesOf(book)) goTo(my.turned) }, [my?.turned, my?.reading]) // eslint-disable-line
  useEffect(() => { if (mine) onPage(0, same) }, [same, !!mine]) // eslint-disable-line
  /* private messages lie beside the talk at the table where there is room, and on top of it where there is not; neither closes the other */
  const both = !!L.talk && L.talks.some(t => t.id === L.talk), covered = both && innerWidth < 1100, chat = S.open && !!mine && !!my && !covered; useEffect(() => { coverChat(covered) }, [covered]); useEffect(() => { onBeside(chat && phase !== 'shelf' && innerWidth >= 900) }, [chat, phase, onBeside])
  useEffect(() => { if (mine) { onRoom(phase === 'shelf' ? 0 : innerWidth < 760 ? 138 : lead && chat ? 104 : 64, 0); return () => onRoom(0, 0) } }, [!!mine, phase === 'shelf', lead, chat, onRoom]) // eslint-disable-line
  // my own question at this table, and what became of it
  const mineAsk = S.replies.find(r => r.table === table), waits = mineAsk?.state === 'asked', may = !S.rules || !g || !!mineAsk && ['yes', 'invited', 'back'].includes(mineAsk.state), chairFor = useRef<number | undefined>(undefined), hostName = g?.members.find(m => m.id === g.host)?.who.name ?? 'The host'
  useEffect(() => { if (mineAsk?.state === 'yes' && here && !mine && !card && !S.busy && Date.now() - mineAsk.at < 10 * 60e3) void join(table, chairFor.current) }, [mineAsk?.state, here, !!mine, !!card]) // eslint-disable-line
  const news = S.replies.find(r => r.state === 'invited' || r.state === 'yes'), calls = !!news && phase === 'shelf' && ready && !mine && !(screen === 'group' && table === news.table) && ['walk', 'shelf', 'table', 'cafe', 'group'].includes(screen)
  useEffect(() => { if ((screen === 'gate' || screen === 'entering') && S.replies.length) unask() }, [screen, S.replies.length])
  // the table has another host
  const [fresh, setFresh] = useState(''), hosted = useRef<string | null>(null); useEffect(() => { const k = my ? my.id + my.host : null, was = hosted.current; hosted.current = k; if (!my || !was || was === k || was.slice(0, 36) !== my.id) return; setFresh(boss ? 'You are the host of this table now.' : `${my.members.find(m => m.id === my.host)?.who.name ?? 'Somebody else'} is the host now.`); const t = setTimeout(() => setFresh(''), 7000); return () => clearTimeout(t) }, [my?.id, my?.host]) // eslint-disable-line
  // the reading everybody shared is over, although nobody at the table ended it with a word to me
  const [over_, setOver_] = useState(false), shared = useRef(false); useEffect(() => { const r = !!my?.reading, was = shared.current; shared.current = r; if (!my || !was || r || boss) return; setOver_(true); const t = setTimeout(() => setOver_(false), 7000); return () => clearTimeout(t) }, [my?.id, my?.reading]) // eslint-disable-line
  const getUp = () => { leave(); if (phase !== 'shelf') onCloseBook() }, over = () => { setCard(null); void closeTable().then(ok => { if (ok) getUp() }) }, narrow = innerWidth < 760 && phase !== 'shelf'
  useEffect(() => { if (!boss && (card === 'table' || card === 'leave')) setCard(null) }, [boss, card])
  const take = (s?: number) => { chairFor.current = s; if (!may) { if (!waits) setCard({ ask: s }); return } if (!L.me.name) return setCard({ sit: s }); void join(table, s) }, taken = g?.members.length ?? 0, full = taken >= SEATS, b = g ? bookOf(g.comic) : null
  // a line somebody says while the talk is closed: it shows for a moment, and goes by itself
  const said = S.said.at(-1), [peek, setPeek] = useState<string | null>(null); useEffect(() => { if (!said || said.me || chat || !S.unread) return; setPeek(said.id); const t = setTimeout(() => setPeek(null), 5200); return () => clearTimeout(t) }, [said?.id, chat]) // eslint-disable-line
  const names = writing.flatMap(id => my?.members.filter(m => m.id === id).map(m => m.who.name) ?? []), away = same && !lead && my!.reading && !follow && my!.turned > 0
  return <>
    {screen === 'walk' && ready && S.state === 'on' && <Tags groups={S.groups} spots={spots} onTable={onTable} />}
    {/* beside a table, before sitting down */}
    <AnimatePresence mode="wait">{here && !(mine && mine.table === table) && <motion.section key={'g' + table} aria-label={LONG[table]} className="pointer-events-none absolute inset-0 flex flex-col justify-end" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.6, delay: 0.25 } }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
      <div className="flex items-end justify-between gap-2 px-[clamp(.25rem,2vw,2rem)] pt-20 pb-[max(1rem,env(safe-area-inset-bottom))]" style={{ background: 'linear-gradient(transparent, rgba(15, 14, 12,.8) 26%, rgba(15, 14, 12,.94) 60%)' }}>
        <button className="link pointer-events-auto" aria-label="Previous group table" onClick={() => onTable(table - 1)}><Chevron /></button>
        <div className="pointer-events-auto min-w-0 text-center"><h2 className="t-dept m-0 font-display font-semibold text-[#f3ead8]">{LONG[table]}</h2>
          {S.state === 'on' ? <><p className="t-body m-0 mt-1 flex flex-wrap items-center justify-center gap-x-4">{g?.reading && <LiveReading />}<span className="tabular-nums">{count(g)} seats taken</span>{S.rules && g && <span>{g.open ? 'Open table' : 'Private table'}, hosted by {hostName}</span>}{b && <span><span lang={b.lang} className="font-semibold">{b.title}</span>{g!.reading && `, ${at(b, g!.turned).toLowerCase()}`}</span>}</p>
            <div className="group-seats" role="group" aria-label="Seats">{Array.from({ length: SEATS }, (_, i) => { const m = g?.members.find(q => q.seat === i); return m ? <button key={i} className="group-seat" onClick={() => !m.me && setCard({ who: m.who })} aria-label={`Seat ${i + 1}: ${nameOf(m)}`}><Portrait avatar={m.who.avatar} w={44} h={56} /><span>{nameOf(m)}</span>{S.rules && m.id === g!.host && <small>Host</small>}</button> : <button key={i} className="group-seat free" disabled={S.busy} onClick={() => take(i)} aria-label={`Seat ${i + 1}, free. ${may ? 'Sit here' : 'Ask for it'}`}><i aria-hidden="true" /><span>Free</span></button> })}</div>
            {S.note && <p role="status" className="t-ui m-0 mb-2">{S.note}</p>}
            {S.rules && !g && <p className="t-ui m-0 mb-2 text-[#cdc4b4]">Whoever sits down first is the host and decides who joins.</p>}
            {waits && <p role="status" className="t-ui m-0 mb-2">Waiting for {hostName} to answer. <button className="link t-ui font-semibold" onClick={() => unask(mineAsk!.group)}>Take it back</button></p>}
            {mineAsk?.state === 'no' && !S.note && <p role="status" className="t-ui m-0 mb-2">{hostName} cannot take anyone right now.</p>}{mineAsk?.state === 'invited' && <p role="status" className="t-ui m-0 mb-2">{hostName} has invited you.</p>}
            <button className="plaque t-ui" disabled={full || S.busy || waits} onClick={() => take()}>{full ? 'This table is full' : waits ? 'Request sent' : !may ? 'Ask to join' : S.busy ? 'Pulling out the chair' : g?.reading ? 'Join the reading' : 'Take a seat'}</button></>
            : <p className="t-body mx-auto mt-1 mb-3 max-w-[46ch]" role="status">{S.state === 'wait' ? 'Looking who is here.' : online ? 'This table is not open for group reading yet.' : 'Reading together needs the live library. This is a preview without other people.'}</p>}
          <div><button className="link t-ui text-[#cdc4b4]" onClick={onHall}>Step back</button></div></div>
        <button className="link pointer-events-auto" aria-label="Next group table" onClick={() => onTable(table + 1)}><Chevron right /></button></div></motion.section>}</AnimatePresence>
    {/* in the chair */}
    <AnimatePresence>{mine && my && screen === 'group' && phase !== 'after' && <motion.section key="seated" aria-label={`Your seat, ${LONG[my.table]}`} className={`host group-host${phase === 'shelf' ? ' host-low' : chat && innerWidth >= 900 ? ' beside' : ' held'}`} initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
      <div className="host-row">{my.reading ? <LiveReading /> : <b className="lit">{LONG[my.table]}</b>}<span className="tabular-nums lit" aria-label={`${my.members.length} of ${SEATS} seats taken`}>{count(my)}</span>
        {comic && !same && phase !== 'leaving' && my.reading && <button className="link" onClick={() => onRead(comic)}>Open the comic</button>}
        {(!my.reading || (lead || boss) && !narrow) && <button className="link" onClick={() => setCard('comic')}>{my.reading ? 'Change comic' : 'Start a reading'}</button>}
        <button className="link" aria-expanded={chat} onClick={() => { if (covered) { openTalk(null); openChat(true) } else openChat(!chat) }}>Table talk{S.unread > 0 ? ` (${S.unread})` : ''}</button>
        {boss && <button className="link" onClick={() => setCard('table')}>Your table{S.asks.some(a => a.state === 'asked') ? ` (${S.asks.filter(a => a.state === 'asked').length})` : ''}</button>}
        {my.reading && (S.rules ? boss && !narrow : lead) && <button className="link" onClick={() => void finish()}>End the reading</button>}
        {phase !== 'shelf' && <ul className="group-pages" aria-label="At this table">{my.members.map(m => { const t = `${nameOf(m)}: ${m.open && comic ? at(comic, m.turned) : 'not reading'}`; return <li key={m.id} title={t} aria-label={t} data-off={!m.open || undefined}><Portrait avatar={m.who.avatar} w={26} h={33} /><span aria-hidden="true">{m.open && comic ? m.turned <= 0 ? 'Cover' : m.turned >= leavesOf(comic) ? 'End' : at(comic, m.turned).slice(5) : ''}</span></li> })}</ul>}
        <button className="link host-end" onClick={() => boss && my.members.length > 1 ? setCard('leave') : getUp()}>Leave table</button></div>
      {phase === 'shelf' && <ul className="group-people" aria-label="At this table">{my.members.map(m => <li key={m.id}><button disabled={m.me} onClick={() => setCard({ who: m.who })}><Portrait avatar={m.who.avatar} w={34} h={43} /><span><b>{nameOf(m)}</b><small>{m.open && comic ? at(comic, m.turned) : 'At the table'}{S.rules && m.id === my.host ? ', host' : S.rules && m.id === my.cohost ? ', co-host' : ''}{my.reading && m.id === my.lead ? ', turns the pages' : ''}</small></span></button>{lead && !boss && my.reading && !m.me && <button className="link t-ui" onClick={() => void handOver(m.id)}>Let them turn</button>}</li>)}</ul>}
      {(S.note || fresh || over_) && !chat && !card && <p role="status" className="t-ui lit m-0 pl-2">{S.note || (over_ ? 'The shared reading is over. You can read on by yourself.' : fresh)}</p>}
    </motion.section>}</AnimatePresence>
    {mine && my && here && !card && !chat && <div className="group-foot"><p className="t-lead lit m-0 font-serif font-semibold">{my.reading && comic ? <>{my.members.find(m => m.id === my.lead)?.me ? 'You are' : `${my.members.find(m => m.id === my.lead)?.who.name ?? 'Somebody'} is`} reading <span lang={comic.lang}>{comic.title}</span> with the table.</> : my.members.length > 1 ? 'Choose a comic and read it together.' : S.rules ? 'You are the host. Others ask you for a chair, or you invite them.' : 'You are the first one here. Others can sit down with you at any time.'}</p>{my.reading && comic ? <button className="plaque t-ui" onClick={() => onRead(comic)}>Open the comic</button> : <button className="plaque t-ui" onClick={() => setCard('comic')}>Start a reading</button>}</div>}
    {away && <button className="group-follow link t-ui lit font-semibold" onClick={() => { setFollow(true); goTo(my!.turned) }}>The table is on {at(comic, my!.turned).toLowerCase()}. Go there</button>}
    {boss && <Asking asks={S.asks} full={my!.members.length >= SEATS} lift={L.talks.some(t => t.id !== L.talk && (t.seat === 'incoming' || t.state === 'incoming'))} />}
    <AnimatePresence>{calls && <Answered key="news" r={news!} host={S.groups[news!.table]?.members.find(m => m.id === S.groups[news!.table]!.host)?.who.name ?? 'The host'} onNo={() => unask(news!.group)} onSit={() => { const t = news!.table; onTable(t); void join(t) }} />}</AnimatePresence>
    {mine && !chat && phase !== 'after' && !S.asks.some(a => a.state === 'asked') && <div className="callers group-peek" role="status" aria-live="polite"><AnimatePresence mode="wait">{peek && said && said.id === peek ? <motion.button key={peek} className="caller caller-line" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} onClick={() => { if (covered) openTalk(null); openChat(true) }}><Portrait avatar={my?.members.find(m => m.id === said.from)?.who.avatar ?? 5} w={34} h={42} /><span className="min-w-0"><b>{said.name}</b><span className="caller-text">{said.text}</span></span></motion.button> : names.length > 0 ? <motion.div key="w" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><Writing names={names} /></motion.div> : null}</AnimatePresence></div>}
    <AnimatePresence>{chat && my && phase !== 'after' && <Talk key="talk" g={my} aside={both} held={phase !== 'shelf'} writing={writing} tell={tell} onWho={who => setCard({ who })} />}</AnimatePresence>
    <AnimatePresence>
      {card && typeof card === 'object' && 'sit' in card && <NameCard key="name" table={table} onClose={shut} onDone={() => { const s = card.sit; setCard(null); void join(table, s) }} />}
      {card === 'comic' && my && <ComicCard key="comic" now={my.comic} fresh={!my.reading} onClose={shut} onPick={id => { setCard(null); void start(id).then(ok => { if (ok) onRead(bookOf(id)!) }) }} />}
      {card && typeof card === 'object' && 'ask' in card && <AskCard key="ask" table={table} host={hostName} onClose={shut} onSend={n => { const s = card.ask; setCard(null); void ask(table, n).then(r => { if (r === 'open') void join(table, s) }) }} />}
      {card === 'table' && boss && <TableCard key="table" g={my!} asks={S.asks} onClose={shut} onEnd={over} onComic={() => setCard('comic')} />}
      {card === 'leave' && boss && <LeaveCard key="leave" g={my!} onClose={shut} onEnd={over} onLeave={() => { setCard(null); getUp() }} />}
      {card && typeof card === 'object' && 'who' in card && <Profile key="who" who={card.who} s={null} place={LONG[table]} onClose={shut} onBook={shut} />}
    </AnimatePresence>
  </>
}
