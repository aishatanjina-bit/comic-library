import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { online } from '../backend/client'
import { whoIs } from '../backend/identity'
import { BOOKS, chapterOf, leavesOf, pagesOf, type Book } from '../data/books'
import { Cover } from '../library/Cover'
import { ComicCard } from '../group/GroupRoom'
import { Portrait } from '../live/bits'
import { BookCard, Hello, Pair, Profile, ReadTogether, useNear, WhyNot } from '../live/People'
import { leavingPair, usePair } from '../pair/store'
import { openTalk, useLive } from '../live/store'
import type { Session } from '../live/types'
import type { HallStage, TableSpot } from '../three/HallStage'
import { SOLO } from './plan'
import { hush, reading as report, refresh, rise, setShut, sit, useSolo, type SoloSeat } from './store'
/* Sofas, window seats and armchairs. Walk past and you see what somebody reads; look closer and you see how far they are; and nobody ends up in anybody's reading. */
interface Props { hall: RefObject<HallStage | null>; screen: string; /** The seat I am looking at or sitting in. */ seat: number; sitting: number | null; phase: string; ready: boolean; book: Book | null; turned: number; spots: RefObject<((s: TableSpot[]) => void) | null>; onSeat(i: number): void; onUp(): void; onHall(): void; onRead(b: Book): void; onBrowse(): void; onShelf(id: string): void; onRoom(top: number, side: number): void }
const bookOf = (id: string) => BOOKS.find(b => b.id === id) ?? null
export const spotIn = (b: Book, turned: number) => turned <= 0 ? 'At the cover' : turned >= leavesOf(b) ? 'Finished' : `Page ${Math.min(pagesOf(b), Math.max(1, turned * 2 - 1))} of ${pagesOf(b)}`
const chapterAt = (b: Book, turned: number) => turned <= 0 || turned >= leavesOf(b) ? '' : chapterOf(b, Math.min(pagesOf(b), turned * 2 - 1))
const Reading = () => <span className="seat-status"><i className="dot dot-chat" aria-hidden="true" />Currently reading</span>
const since = (at: string | null) => { const m = at ? Math.floor((Date.now() - Date.parse(at)) / 6e4) : 0; return m < 1 ? '' : m < 60 ? `for ${m} ${m === 1 ? 'minute' : 'minutes'}` : `for ${Math.floor(m / 60)} h ${m % 60} min` }

/* ---------- a small card by the seat ---------- */
function Tags({ seats, spots, onSeat }: { seats: (SoloSeat | null)[]; spots: Props['spots']; onSeat(i: number): void }) {
  const el = useRef<(HTMLButtonElement | null)[]>([]), [near, setNear] = useState(-1), [over, setOver] = useState(-1), was = useRef(-1), taken = useRef(seats), show = over >= 0 ? over : near; taken.current = seats
  useEffect(() => {
    spots.current = l => { let best = -1, d = 4.6; l.forEach((p, i) => { const e = el.current[i]; if (!e) return; const half = e.offsetWidth / 2 + 6, far = taken.current[i] ? 13 : 5.5; e.style.transform = `translate(${Math.max(half, Math.min(innerWidth - half, p.x)).toFixed(1)}px,${Math.max(150, p.y).toFixed(1)}px) translate(-50%,-100%)`; const o = p.seen ? Math.min(1, (p.far - 1.2) * 2, (far - p.far) / 2) : 0; e.style.opacity = Math.max(0, o).toFixed(2); e.style.visibility = o > 0.05 ? 'visible' : 'hidden'; if (o > 0.4 && p.far < d) { d = p.far; best = i } }); if (best !== was.current) { was.current = best; setNear(best) } }
    return () => { spots.current = null }
  }, [spots])
  return <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.8 } }}>{SOLO.map((p, i) => {
    const s = seats[i], mate = p.beside === undefined ? null : seats[p.beside], b = s?.comic ? bookOf(s.comic) : null, open = show === i && !!s && !s.closed, name = s?.me ? 'You' : s?.who?.name ?? 'A reader', ch = b && chapterAt(b, s!.turned)
    if (p.other && !s && !mate) return null // the other end of an empty sofa needs no sign of its own
    return <button key={p.id} ref={e => { el.current[i] = e }} className="seat-tag solo-tag" data-open={open} style={{ visibility: 'hidden', zIndex: open ? 7 : 6 }} onClick={() => onSeat(i)} onPointerEnter={e => e.pointerType === 'mouse' && setOver(i)} onPointerLeave={() => setOver(-1)} onFocus={() => setOver(i)} onBlur={() => setOver(-1)}
      aria-label={!s ? `${p.name}, free. Sit down` : s.closed ? `${p.name}, taken` : `${p.name}. ${name}${b ? `, currently reading ${b.title}, ${spotIn(b, s.turned)}` : ''}`}>
      {open ? <span className="seat-card">{b && <Cover b={b} className="seat-cover" />}<span className="min-w-0"><b>{name}{s.with && ` and ${s.with.id === whoIs().uid ? 'you' : s.with.name}`}</b>{b ? <Reading /> : <span className="seat-status">Choosing a comic</span>}{b && <><span lang={b.lang} className="seat-book">{b.title}</span><small>{ch && <>{ch}<br /></>}{spotIn(b, s.turned)}</small></>}</span></span>
        : <span className="seat-mark">{s ? <i className={`dot ${s.closed || !b ? 'dot-quiet' : 'dot-chat'}`} aria-hidden="true" /> : <i className="dot dot-seat" aria-hidden="true" />}<span>{!s ? p.name : s.closed ? 'Taken' : b ? 'Reading' : 'Taken'}</span></span>}
    </button>
  })}</motion.div>
}

/** Public or private, in plain words, always at hand while I sit. */
const Privacy = ({ shut, hidden }: { shut: boolean; hidden: boolean }) => hidden ? <span className="t-ui lit">Private, as in your privacy settings</span> : <span className="solo-privacy" role="radiogroup" aria-label="Who sees what I read"><button role="radio" aria-checked={!shut} className="link" onClick={() => setShut(false)}>Public</button><button role="radio" aria-checked={shut} className="link" onClick={() => setShut(true)}>Private</button></span>

export function SoloRoom({ hall, screen, seat, sitting, phase, ready, book, turned, spots, onSeat, onUp, onHall, onRead, onBrowse, onShelf, onRoom }: Props) {
  const S = useSolo(), L = useLive(), P = usePair(), on = S.state === 'on', [card, setCard] = useState<'comic' | 'hello' | 'who' | 'next' | 'book' | null>(null), shut = useCallback(() => setCard(null), []), [, tick] = useState(0), open = phase === 'reading' || phase === 'after'
  useEffect(() => { if (ready) hall.current?.solos(S.seats.map((s, i) => s && { key: s.closed ? '?' + i : s.id, avatar: s.closed ? (i * 5 + 1) % 6 : s.who?.avatar ?? 5, comic: s.comic, turned: s.turned, me: s.me })) }, [S.seats, ready, hall])
  // the seat is mine while I am in it, and free the moment I get up
  const mine = S.mine; useEffect(() => { if (sitting === mine) return; if (sitting === null) { leavingPair(); rise(); return } if (!on) return; let off = false; void sit(sitting).then(ok => { if (!ok && !off) onUp() }); return () => { off = true } }, [sitting, on]) // eslint-disable-line
  useEffect(() => { if (mine !== null) report(open && book ? book.id : '', open ? turned : 0) }, [mine, open, book, turned])
  useEffect(() => { refresh() }, [L.privacy.hidden, L.privacy.hush, L.me])
  useEffect(() => { const h = hall.current; if (!h || sitting === null && screen !== 'solo') return; h.hush = !!card; return () => { if (card) h.hush = false } }, [card, screen, sitting, hall])
  useEffect(() => { setCard(null) }, [screen, seat]); useEffect(() => { if (screen !== 'walk') return; const t = setTimeout(hush, 7000); return () => clearTimeout(t) }, [screen, S.note])
  useEffect(() => { if (screen !== 'solo') return; const t = setInterval(() => tick(n => n + 1), 30e3); return () => clearInterval(t) }, [screen])
  useEffect(() => { if (sitting === null || !on) return; onRoom(phase === 'shelf' ? 0 : innerWidth < 760 ? 100 : 60, 0); return () => onRoom(0, 0) }, [sitting !== null, on, phase === 'shelf', onRoom]) // eslint-disable-line
  const s = S.seats[seat], b = s?.comic ? bookOf(s.comic) : null, p = SOLO[seat], name = s?.who?.name ?? 'A reader', talk = s?.who ? L.talks.find(t => t.id === s.id && t.state !== 'declined') : undefined, look = screen === 'solo' && sitting === null && ready && phase === 'shelf', mate = p.beside === undefined ? null : S.seats[p.beside], free = p.beside !== undefined && !mate, near = useNear(s?.id ?? ''), next = sitting !== null && SOLO[sitting].beside !== undefined ? S.seats[SOLO[sitting].beside!] : null, both = P.pair ? bookOf(P.pair.comic) : null, ch = b ? chapterAt(b, s!.turned) : '', dur = s ? since(s.since) : ''
  return <>
    {screen === 'walk' && ready && on && <Tags seats={S.seats} spots={spots} onSeat={onSeat} />}
    {screen === 'walk' && ready && S.note && <p role="status" className="order-done t-ui">{S.note}</p>}
    {/* looking at somebody's seat */}
    <AnimatePresence>{look && <motion.section key={'s' + seat} aria-label={p.name} className="pointer-events-none absolute inset-0 flex flex-col justify-end" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.6, delay: 0.25 } }} exit={{ opacity: 0, transition: { duration: 0.2 } }}><div className="flex justify-center px-4 pt-24 pb-[max(1rem,env(safe-area-inset-bottom))]" style={{ background: 'linear-gradient(transparent, rgba(15, 14, 12,.8) 26%, rgba(15, 14, 12,.94) 60%)' }}><div className="pointer-events-auto min-w-0 text-center">
      {!s ? <><h2 className="t-dept m-0 font-display font-semibold text-[#f3ead8]">{p.name}</h2><p className="t-body m-0 mt-1 mb-3">This seat is free.</p><button className="plaque t-ui" onClick={() => onSeat(seat)}>Sit down</button></>
        : s.closed || !s.who ? <><h2 className="t-dept m-0 font-display font-semibold text-[#f3ead8]">{p.name}</h2><p className="t-body m-0 mt-1 mb-3">This seat is taken. The reader keeps to themselves.</p>{free && <button className="plaque t-ui" onClick={() => onSeat(p.beside!)}>Sit beside them</button>}</>
          : <div className="reader solo-reader">{b && <button className="reader-cover" onClick={() => setCard('book')} aria-label={`About ${b.title}`}><Cover b={b} /></button>}<div className="min-w-0"><div className="reader-head"><Portrait avatar={s.who.avatar} w={58} h={72} /><div className="min-w-0"><h2 className="t-dept m-0 font-serif font-bold text-[#f3ead8] [overflow-wrap:anywhere]">{name}</h2><p className="t-ui m-0 reader-line">{b ? <><Reading />{dur && <span>{dur}</span>}</> : <span>Choosing a comic</span>}<span>{p.name}</span>{s.with && <span>Reading together with {s.with.name}</span>}</p></div></div>
            <p className="t-body mt-2 mb-3">{b ? <><span lang={b.lang} className="font-semibold">{b.title}</span><br />{ch && <>{ch}<br /></>}<span className="tabular-nums">{spotIn(b, s.turned)}</span></> : 'No comic is open, or this reader does not share it.'}</p>
            <div className="reader-actions">{b && <button className="plaque t-ui" onClick={() => setCard('book')}>View comic</button>}{talk ? <button className="link t-ui font-semibold" onClick={() => openTalk(talk.id)}>{talk.state === 'asked' ? 'Request sent' : 'Open messages'}</button> : <button className="link t-ui font-semibold" disabled={!near} onClick={() => setCard('hello')}>Say Hello</button>}<ReadTogether who={s.who} />{free && <button className="link t-ui font-semibold" onClick={() => onSeat(p.beside!)}>Sit beside them</button>}<button className="link t-ui font-semibold" onClick={() => setCard('who')}>View Profile</button></div>
            <p className="t-ui mt-1 mb-0 text-[#cdc4b4]"><WhyNot who={s.who} /></p></div></div>}
      <div><button className="link t-ui text-[#cdc4b4]" onClick={onHall}>Step back</button></div></div></div></motion.section>}</AnimatePresence>
    {/* in my own seat */}
    <AnimatePresence>{sitting !== null && ready && (phase === 'shelf' || phase === 'reading') && <motion.section key="mine" aria-label={`Your seat, ${SOLO[sitting].name}`} className={`host group-host${phase === 'shelf' ? ' host-low' : ' held'}`} initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}><div className="host-row"><b className="lit">{SOLO[sitting].name}</b>{on && mine !== null && <><Privacy shut={S.shut} hidden={L.privacy.hidden} /><span className="t-ui lit solo-says" role="status">{S.shut || L.privacy.hidden ? 'Others see only that the seat is taken' : L.privacy.hush ? 'Others see you, but not your comic' : phase === 'reading' ? 'Others see your comic and your page' : 'Others see you, and what you read'}</span></>}{both && phase === 'shelf' && screen === 'cafe' && <button className="link" onClick={() => onRead(both)}>Open the comic</button>}{next?.who && !P.pair && <button className="link" onClick={() => setCard('next')}>{next.who.name}</button>}</div>{P.pair && <Pair s={{ mine: true, reader: { ...L.me, id: 'me' }, guest: P.pair.other, book: P.pair.comic, turned: P.pair.turned, hush: !P.pair.comic } as Session} />}</motion.section>}</AnimatePresence>
    {sitting !== null && ready && phase === 'shelf' && !card && screen === 'solo' && <div className="group-foot"><p className="t-lead lit m-0 font-serif font-semibold">{online ? 'A seat of your own.' : 'A quiet seat.'}</p>{both ? <button className="plaque t-ui" onClick={() => onRead(both)}>Open the comic</button> : <button className="plaque t-ui" onClick={() => setCard('comic')}>Choose a comic</button>}<span className="flex flex-wrap justify-center gap-x-4">{both && <button className="link t-ui font-semibold" onClick={() => setCard('comic')}>Change comic</button>}<button className="link t-ui font-semibold" onClick={onBrowse}>Search the library</button><button className="link t-ui" onClick={onUp}>Get up</button></span></div>}
    <AnimatePresence>
      {card === 'comic' && <ComicCard key="comic" now="" fresh title="Something to read" note={S.shut || L.privacy.hidden || !on ? 'Only you know what you read here.' : 'Others can see which comic you read, and your page.'} go="Start reading" onClose={shut} onPick={id => { setCard(null); setTimeout(() => onRead(bookOf(id)!), 60) }} />}
      {card === 'hello' && s?.who && <Hello key="hello" who={s.who} onClose={shut} />}
      {card === 'who' && s?.who && <Profile key="who" who={s.who} s={null} place={p.name} onClose={shut} onBook={shut} />}
      {card === 'next' && next?.who && <Profile key="next" who={next.who} s={null} place={SOLO[next.seat].name} onClose={shut} onBook={shut} />}
      {card === 'book' && b && <BookCard key="book" b={b} onClose={shut} onOpen={() => { setCard(null); setTimeout(() => onRead(b), 60) }} onShelf={() => { setCard(null); onShelf(b.id) }} />}
    </AnimatePresence>
  </>
}
