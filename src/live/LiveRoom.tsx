import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { catalogued } from '../backend/progress'
import { BOOKS, type Book } from '../data/books'
import type { HallStage, TableSpot } from '../three/HallStage'
import { PaperBack } from '../notes/parts'
import { AVATARS, STATUS, TABLES, type Mode, type Session } from './types'
import { change, clearNote, leaveSeat, live, openTalk, sit, stop, useLive, watch } from './store'
import { Bursts, Cameo, Live, Portrait, Reactions, Slips, Spread, Watching } from './bits'
import { leavingPair, usePair } from '../pair/store'
import { BookCard, Callers, Pair, PrivacyCard, Profile, ReaderPanel, SeatTags, TalkPanel } from './People'
import { Cover } from '../library/Cover'
import { online } from '../backend/client'
import { called, whoIs } from '../backend/identity'
import { closeMedia, openMedia, type MediaProblem } from './media'

interface Props { /** The comic open in my hands. */ book: Book | null; turned: number; hall: RefObject<HallStage | null>; screen: string; table: number; phase: string; ready: boolean; spots: RefObject<((s: TableSpot[]) => void) | null>; onTable(i: number): void; onHall(): void; onRead(b: Book, host: boolean): void; onCloseBook(): void; onRoom(top: number, side: number): void; onShelf(id: string): void }
const EASE = [0.23, 1, 0.32, 1] as const, SEAT = 'comic-library-seat'
const bookOf = (id: string) => BOOKS.find(b => b.id === id) as Book
const load = <T,>(st: () => Storage, k: string): T | null => { try { return JSON.parse(st().getItem(k) ?? 'null') as T } catch { return null } }
const save = (st: () => Storage, k: string, v: unknown) => { try { if (v === null) st().removeItem(k); else st().setItem(k, JSON.stringify(v)) } catch { /* private mode */ } }
const visit = () => sessionStorage
interface Plan { name: string; avatar: number; book: string; mode: Mode; live: boolean; chat: boolean }
/** Allowing the camera reloads the page, so a half-made plan is kept for a moment. */
export const pendingSeat = () => { const p = load<{ table: number; at: number; plan: Plan }>(visit, SEAT); return p && Date.now() - p.at < 120000 ? p : null }
const PROBLEM: Record<MediaProblem, string> = { refused: 'The camera was not allowed, so visitors see your character instead.', missing: 'No camera was found, so visitors see your character instead.', unavailable: 'The camera is not available here, so visitors see your character instead.' }

export function LiveRoom({ book, turned, hall, screen, table, phase, ready, spots, onTable, onHall, onRead, onCloseBook, onRoom, onShelf }: Props) {
  const L = useLive(), P = usePair(), [pick, setPick] = useState(''), round = L.sessions.filter(s => s.table === table), at = round.find(s => s.mine) ?? round.find(s => s.id === pick) ?? round[0] ?? null, beside = round.find(s => s !== at) ?? null, freeChair = online && !!at && !at.mine && !beside && !L.mine, mine = L.mine, reading = phase !== 'shelf', here = screen === 'table' && ready && !reading
  const [setup, setSetup] = useState(() => !!pendingSeat()), [picker, setPicker] = useState(false), [notes, setNotes] = useState(false), [seen, setSeen] = useState(0), [ended, setEnded] = useState('')
  const [stream, setStream] = useState<MediaStream | null>(null), [cam, setCam] = useState(true), [mic, setMic] = useState(false), [trouble, setTrouble] = useState<MediaProblem | null>(null), who = L.me.name ? L.me : null, [card, setCard] = useState<'privacy' | { profile: Session['reader'] } | { book: string } | null>(null)
  const watched = L.watching ? L.sessions.find(s => s.id === L.watching) ?? null : null, last = useRef<Session | null>(null); if (watched) last.current = watched
  useEffect(() => { if (ready) hall.current?.seat(L.sessions) }, [L.sessions, ready, hall])
  useEffect(() => { const h = hall.current; if (h) h.hush = setup || picker || !!L.watching || !!card }, [setup, picker, card, L.watching, hall, ready])
  // follow the reader if they change seats; notice when they close the book
  useEffect(() => { if (L.watching && (!watched || !bookOf(watched.book))) /* gone, or the comic is private now */ { setEnded(last.current?.reader.name ?? 'The reader'); watch(null); hall.current?.go({ at: 'table', table, join: false }) } else if (watched && watched.table !== table) onTable(watched.table) }, [L.watching, watched, table, hall, onTable])
  /* One place at a time: the chair is mine only while I am at it. If the library moved me to a free table I follow; if I go anywhere
     else, on foot, by the arrows or through the menu, I have got up, and the chair is free at that moment. Looking about is not leaving. */
  const chair = useRef(mine?.table), end = useCallback(() => { leavingPair(); stop(); setTrouble(null); setNotes(false) }, [])
  useEffect(() => {
    if (!mine) { chair.current = undefined; return } if (screen === 'table' && reading) return; const was = chair.current; chair.current = mine.table
    if (was !== undefined && was !== mine.table && screen === 'table') { if (table !== mine.table) onTable(mine.table) } else if (screen !== 'table' || table !== mine.table) end()
  }, [mine?.table, !!mine, table, screen, reading, onTable, end])
  useEffect(() => { if (!mine) { setStream(null); setPicker(false) } }, [!mine])
  useEffect(() => { if (L.watching && screen !== 'table') { if (live().beside) leaveSeat(); else watch(null) } }, [L.watching, screen])
  useEffect(() => () => closeMedia(stream), [stream])
  useEffect(() => { if (screen !== 'table') { setSetup(false); setEnded('') } }, [screen])
  useEffect(() => { if (notes) setSeen(L.slips.length) }, [notes, L.slips.length])
  useEffect(() => { const narrow = innerWidth < 760; onRoom(mine ? narrow ? mine.mode === 'video' ? 208 : 128 : 58 : 0, mine && !narrow && (mine.mode === 'video' || notes) ? 190 : 0) }, [!!mine, mine?.mode, notes, onRoom])
  const join = (s: Session) => { setEnded(''); watch(s.id); hall.current?.go({ at: 'table', table: s.table, join: true }) }
  const leave = useCallback(() => { if (live().beside) leaveSeat(); watch(null); hall.current?.go({ at: 'table', table, join: false }) }, [hall, table])
  useEffect(() => { if (!L.watching || reading) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); leave() } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true) }, [L.watching, reading, leave])
  const start = async (p: Plan) => {
    setTrouble(null)
    if (p.mode === 'video') { save(visit, SEAT, { table, at: Date.now(), plan: p }); const m = await openMedia(true, false); save(visit, SEAT, null); if (m.stream) { setStream(m.stream); setCam(true); setMic(false) } else setTrouble(m.problem ?? 'unavailable') }
    sit({ table, reader: { id: 'me', name: p.name || (whoIs().uid ? called(whoIs().uid) : 'A reader'), avatar: p.avatar }, book: p.book, turned: 0, live: p.live, paused: false, mode: p.mode, chat: p.chat && p.live }); setSetup(false); setNotes(false); setSeen(0); setTimeout(() => { if (live().mine) onRead(bookOf(live().mine!.book || p.book), true) }, 1500)
  }
  const toggleMic = async () => { if (!stream) return; if (mic) { stream.getAudioTracks().forEach(t => { t.stop(); stream.removeTrack(t) }); setMic(false); return } const m = await openMedia(false, true); if (m.stream) { m.stream.getAudioTracks().forEach(t => stream.addTrack(t)); setMic(true) } else setTrouble(m.problem ?? 'unavailable') }
  const toggleCam = () => { if (!stream) return; stream.getVideoTracks().forEach(t => { t.enabled = !cam }); setCam(!cam) }
  const talk = L.talks.find(t => t.id === L.talk) ?? null, unread = L.talks.reduce((a, t) => a + t.unread, 0), others_ = L.talks.filter(t => t.id !== L.talk && t.state !== 'declined'), closeCard = useCallback(() => setCard(null), [])
  const others = L.sessions.filter(s => s.live).length, fresh = Math.max(0, L.slips.length - seen), myName = mine?.reader.name || who?.name || 'A visitor'

  return <>
    {screen === 'hall' && ready && <SeatTags sessions={L.sessions} spots={spots} onTable={onTable} />}
    {/* standing at a table */}
    <AnimatePresence mode="wait">
      {here && !setup && !L.watching && <motion.section key={'t' + table} aria-label={TABLES[table]} className={`pointer-events-none absolute inset-0 flex flex-col justify-between ${talk ? 'beside-talk' : ''}`} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.6, delay: 0.25 } }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
        <div />
        <div className="flex items-end justify-between gap-2 px-[clamp(.25rem,2vw,2rem)] pt-24 pb-[max(1rem,env(safe-area-inset-bottom))]" style={{ background: 'linear-gradient(transparent, rgba(15, 14, 12,.8) 26%, rgba(15, 14, 12,.94) 60%)' }}>
          <button className="link pointer-events-auto" aria-label="Previous table" onClick={() => onTable(table - 1)}><Chevron /></button>
          <div className="pointer-events-auto min-w-0 text-center">
            {ended && <p role="status" className="t-lead lit m-0 mb-1 font-serif font-semibold">{ended} has closed the book.</p>}{L.note && !ended && <p role="status" className="t-body lit m-0 mb-1">{L.note}</p>}
            {!at ? <><h2 className="t-dept m-0 font-display font-semibold text-[#f3ead8]">{TABLES[table]}</h2><p className="t-ui m-0 mt-1 tabular-nums">0/2 seats taken</p><p className="t-body mx-auto mt-1 mb-3 max-w-[46ch]">{mine ? `This chair is free. You are sitting at the ${TABLES[mine.table]}.` : 'The chair is free and the lamp is ready. Sit down with a comic, quietly or with company.'}</p>{!mine && <button className="plaque t-ui" onClick={() => { clearNote(); setEnded(''); setSetup(true) }}>Sit and read</button>}<button className="link t-ui font-semibold" onClick={() => setCard('privacy')}>Privacy and availability</button></>
              : at.mine ? <><h2 className="t-dept m-0 font-display font-semibold text-[#f3ead8]">Your seat, {TABLES[table]}</h2><p lang={bookOf(at.book)?.lang} className="t-body mt-1 mb-3">{bookOf(at.book)?.title}</p><button className="plaque t-ui" onClick={() => onRead(bookOf(at.book), true)}>Open my book</button>{beside && !P.pair && <button className="link t-ui font-semibold" onClick={() => setCard({ profile: beside.reader })}>{beside.reader.name} sits beside you</button>}</>
                : <ReaderPanel s={at} beside={beside} onBeside={() => setPick(beside!.id)} onSit={freeChair ? () => { clearNote(); setEnded(''); setSetup(true) } : undefined} onFollow={() => join(at)} onBook={() => setCard({ book: at.book })} onProfile={() => setCard({ profile: at.reader })} />}
            <div><button className="link t-ui text-[#cdc4b4]" onClick={onHall}>{at?.mine ? 'Get up' : 'Step back'}</button></div>
          </div>
          <button className="link pointer-events-auto" aria-label="Next table" onClick={() => onTable(table + 1)}><Chevron right /></button>
        </div>
      </motion.section>}
    </AnimatePresence>
    <AnimatePresence>
      {here && setup && (!at || freeChair) && <Setup key="setup" table={table} who={who} onStart={start} onClose={() => { save(visit, SEAT, null); setSetup(false) }} />}
      {here && watched && bookOf(watched.book) && <Watch key="watch" s={watched} me={myName} onLeave={leave} onOpen={() => onRead(bookOf(watched.book), false)} />}
      {picker && mine && <Picker key="pick" now={mine.book} onClose={() => setPicker(false)} onPick={id => { setPicker(false); change({ book: id, turned: 0, paused: false }); if (reading) onRead(bookOf(id), true) }} />}
    </AnimatePresence>
    {/* what the host keeps at hand */}
    <AnimatePresence>{mine && screen !== 'gate' && screen !== 'entering' && !setup && !L.watching && <motion.section key="host" aria-label="Your reading" className={`host${reading ? '' : ' host-low'}`} initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
      <div className="host-row">
        {mine.live && !mine.hush && !L.privacy.hidden ? <><Live paused={mine.paused} /><Watching n={mine.viewers} /></> : <span className="t-ui lit">Reading quietly</span>}
        <button className="link" onClick={() => change({ paused: !mine.paused })}>{mine.paused ? 'Resume' : 'Pause Session'}</button>
        <button className="link" onClick={() => setPicker(true)}>Change Comic</button>
        {mine.live && <button className="link" aria-expanded={notes} onClick={() => setNotes(!notes)}>Notes{fresh && !notes ? ` (${fresh})` : ''}</button>}
        <button className="link" onClick={() => setCard('privacy')}>{STATUS[L.privacy.hidden ? 'away' : L.privacy.status]}{L.privacy.hidden ? ', hidden' : ''}</button>
        {beside && at?.mine && !P.pair && <button className="link" onClick={() => setCard({ profile: beside.reader })}>{beside.reader.name}</button>}
        <button className="link host-end" onClick={() => { end(); if (reading) onCloseBook() }}>End Reading</button>
      </div>{(P.pair || mine.guest) && <Pair s={P.pair ? { ...mine, guest: P.pair.other } : mine} />}
      {notes && mine.live && <div className="host-notes"><button className="link t-ui" aria-pressed={mine.chat} onClick={() => change({ chat: !mine.chat })}>{mine.chat ? 'Stop visitors passing notes' : 'Let visitors pass notes'}</button><Slips open={mine.chat} from={myName} /></div>}
      {mine.mode === 'video' && <div className="host-cam"><Cameo stream={stream} camera={cam} avatar={mine.reader.avatar} caption={trouble ? PROBLEM[trouble] : 'Only you can see this. Visitors see your character.'} />{stream && <div className="flex justify-center"><button className="link t-ui" aria-pressed={cam} onClick={toggleCam}>{cam ? 'Camera off' : 'Camera on'}</button><button className="link t-ui" aria-pressed={mic} onClick={() => void toggleMic()}>{mic ? 'Mic off' : 'Mic on'}</button></div>}</div>}
    </motion.section>}</AnimatePresence>
    {/* messages: held back while somebody reads quietly */}
    {screen !== 'gate' && screen !== 'entering' && ready && <><Callers quiet={(reading && L.privacy.status === 'quiet') || !!setup} book={book?.id ?? null} turned={book ? turned : mine?.turned ?? 0} />
      {!(reading && L.privacy.status === 'quiet') && L.talks.length > 0 && !talk && !L.watching && <button className="talk-open" onClick={() => openTalk((L.talks.find(t => t.unread) ?? L.talks[0]).id)} aria-label={`Messages${unread ? `, ${unread} new` : ''}`}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16v11H11l-4.500 4v-4H4Z" /></svg>{unread > 0 && <b>{unread}</b>}</button>}
      <AnimatePresence>{talk && !(reading && L.privacy.status === 'quiet') && <TalkPanel key={talk.id} t={talk} others={others_} onProfile={() => setCard({ profile: talk.who })} />}</AnimatePresence></>}
    <AnimatePresence>
      {card === 'privacy' && <PrivacyCard key="privacy" onClose={closeCard} />}
      {card && card !== 'privacy' && 'profile' in card && <Profile key="profile" who={card.profile} s={L.sessions.find(q => q.reader.id === card.profile.id) ?? null} onClose={closeCard} onBook={() => { const q = L.sessions.find(q => q.reader.id === card.profile.id); if (q?.book) setCard({ book: q.book }) }} />}
      {card && card !== 'privacy' && 'book' in card && bookOf(card.book) && <BookCard key="book" b={bookOf(card.book)} onClose={closeCard} onOpen={() => { setCard(null); onRead(bookOf(card.book), false) }} onShelf={() => { setCard(null); if (L.watching) leave(); onShelf(card.book) }} />}
    </AnimatePresence>
    {mine?.live && !L.watching && <Bursts />}
    <span className="sr-only" aria-live="polite">{others} live {others === 1 ? 'reading' : 'readings'} in the hall</span>
  </>
}
const Chevron = ({ right }: { right?: boolean }) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={right ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7'} /></svg>

function Watch({ s, me, onLeave, onOpen }: { s: Session; me: string; onLeave(): void; onOpen(): void }) {
  const b = bookOf(s.book)
  return <motion.section aria-label={`${s.reader.name} is reading ${b.title}`} className="watch" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.7, delay: 0.35 } }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
    <header><button className="link t-ui lit flex items-center gap-1 font-semibold" onClick={onLeave}><Chevron />Leave Reading</button><p className="t-ui lit m-0 flex items-center gap-3"><b className="font-semibold">{s.reader.name}</b><Live paused={s.paused} /><Watching n={s.viewers} /></p></header>
    <div className="watch-book"><motion.div initial={{ y: 60, scale: 0.86 }} animate={{ y: 0, scale: 1, opacity: s.paused ? 0.45 : 1 }} transition={{ duration: 0.9, ease: EASE }}><Spread book={b} turned={s.turned} /></motion.div>{s.paused && <p role="status" className="watch-pause t-lead lit font-serif font-semibold">{s.reader.name} has put the book down for a moment.</p>}</div>
    <div className="watch-foot"><Reactions /><button className="link t-ui lit font-semibold" onClick={onOpen}>Open the same comic</button></div>
    {s.guest && <Pair s={s} />}
    <div className="watch-side">{s.mode === 'video' && <Cameo avatar={s.reader.avatar} caption={s.reader.sample ? 'Sample video' : 'Video stays with the reader'} />}<Slips open={s.chat} from={me} max={innerWidth < 760 ? 2 : 4} /></div>
    <Bursts />
  </motion.section>
}

const Shelf = ({ value, onChange }: { value: string; onChange(id: string): void }) => <div role="radiogroup" aria-label="Comic" className="pick-rail">{BOOKS.filter(b => !b.scan || catalogued(b.id)).map(b => <label key={b.id} className="pick-book"><input type="radio" name="seat-book" checked={value === b.id} onChange={() => onChange(b.id)} aria-label={`${b.title}, ${b.author}`} /><Cover b={b} /></label>)}</div>
const Sheet = ({ children, label, onClose }: { children: React.ReactNode; label: string; onClose(): void }) => {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose() } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true) }, [onClose])
  return <motion.div role="dialog" aria-modal="true" aria-label={label} className="sheet-scroll z-20 bg-[rgba(9,4,2,.5)]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><div className="sheet-wrap"><motion.div className="sheet" initial={{ y: 40, rotate: -1.5 }} animate={{ y: 0, rotate: 0, transition: { duration: 0.6, ease: EASE } }}><PaperBack />{children}</motion.div></div></motion.div>
}
function Picker({ now, onPick, onClose }: { now: string; onPick(id: string): void; onClose(): void }) {
  const [v, set] = useState(now), b = bookOf(v)
  return <Sheet label="Change comic" onClose={onClose}><h2 className="sheet-prompt">Change Comic</h2><Shelf value={v} onChange={set} /><p lang={b.lang} className="seat-title">{b.title}</p><div className="sheet-foot sheet-links"><button className="plaque t-ui" disabled={v === now} onClick={() => onPick(v)}>Read this one</button><button className="quill-link" onClick={onClose}>Keep reading</button></div></Sheet>
}
function Setup({ table, who, onStart, onClose }: { table: number; who: { name: string; avatar: number } | null; onStart(p: Plan): Promise<void>; onClose(): void }) {
  const p0 = useRef(pendingSeat()?.plan).current, [name, setName] = useState(p0?.name ?? who?.name ?? ''), [avatar, setAvatar] = useState(p0?.avatar ?? who?.avatar ?? 0), [book, setBook] = useState(p0?.book ?? BOOKS[0].id), [mode, setMode] = useState<Mode>(p0?.mode ?? 'silent'), [live, setLive] = useState(p0?.live ?? true), [chat, setChat] = useState(p0?.chat ?? true), [busy, setBusy] = useState(false), b = bookOf(book)
  return <Sheet label={`Take a seat at the ${TABLES[table]}`} onClose={onClose}><form onSubmit={e => { e.preventDefault(); if (busy) return; setBusy(true); void onStart({ name: name.trim(), avatar, book, mode, live, chat }) }}>
    <h2 className="sheet-prompt">Take a seat at the {TABLES[table]}</h2>
    <label className="seat-name"><span>Your name at the table</span><input id="seat-name" className="hand" value={name} maxLength={24} autoComplete="nickname" placeholder="A reader" onChange={e => setName(e.target.value)} /></label>
    <fieldset className="seat"><legend>Your character</legend><div className="pick-faces">{AVATARS.map((a, i) => <label key={a}><input type="radio" name="seat-face" checked={avatar === i} onChange={() => setAvatar(i)} aria-label={a} /><Portrait avatar={i} w={64} h={78} /></label>)}</div></fieldset>
    <fieldset className="seat"><legend>Your comic: <span lang={b.lang}>{b.title}</span></legend><Shelf value={book} onChange={setBook} /></fieldset>
    <fieldset className="seat"><legend>How you read</legend>
      <label className="tick"><input type="radio" name="seat-mode" checked={mode === 'silent'} onChange={() => setMode('silent')} /><span><b>Silent reading</b> Visitors see your character at the table. No camera or microphone.</span></label>
      <label className="tick"><input type="radio" name="seat-mode" checked={mode === 'video'} onChange={() => setMode('video')} /><span><b>Video reading</b> Asks for your camera. The microphone stays off until you turn it on. The video stays on your device: visitors see your character.</span></label></fieldset>
    <fieldset className="seat"><legend>Company</legend>
      <label className="tick"><input type="checkbox" checked={live} onChange={e => setLive(e.target.checked)} /><span><b>Read live</b> Anyone in the library can join and see which page you are on.</span></label>
      {live && <label className="tick"><input type="checkbox" checked={chat} onChange={e => setChat(e.target.checked)} /><span><b>Allow notes</b> Visitors can pass you short messages. They disappear when you close the book.</span></label>}</fieldset>
    <div className="sheet-foot sheet-links"><button className="plaque t-ui" disabled={busy}>{busy ? 'Pulling out the chair…' : 'Start Reading'}</button><button type="button" className="quill-link" onClick={onClose}>Not now</button></div>
  </form></Sheet>
}
