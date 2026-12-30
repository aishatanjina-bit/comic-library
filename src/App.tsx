import { AccountMenu, Go, PEN } from './creators/bits'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { HallStage, type Spot, type TableSpot, type Trip, type View } from './three/HallStage'
import { BookStage } from './three/BookStage'
import { BOOKS, leavesOf, pagesOf, type Book } from './data/books'
import { Arrival, type Front } from './arrival/Arrival'
import { AboutComic } from './library/About'
import { DEPARTMENTS, FLOORS, bayInfo, entryOf, inDept, onBay, shelfCode, type Entry, type Query } from './library/catalogue'
import { PLACES, WALL, ZB, canStand } from './library/plan'
import { Facts, FindCard, FloorBar, I, Icon, LiftPanel, MapPanel, SearchPanel, Settings, baysOn, bayWithComics, type Prefs } from './library/Guide'
import type { Series } from './library/stock'
import { FORMAT, frontCover, look, publisher } from './three/spines'
import { need } from './art/paintings'
import { pageText } from './art/pages'
import { fontsReady } from './fonts'
import { Afterword, ReadersNotes } from './notes/Afterword'
import { useNotes } from './notes/store'
import { Journal } from './notes/Journal'
import { onAsked, useBookNotes, wanted } from './backend/notes'
import { LiveRoom, pendingSeat } from './live/LiveRoom'
import { change, depart, live as room, useLive } from './live/store'
import { TABLES } from './live/types'
import { CafePanel } from './cafe/CafePanel'
import { SEATS } from './cafe/plan'
import type { Drink } from './cafe/prints'
import { IDLE_STATUS, type Status } from './cafe/cafe'
import { advance, placeOrder } from './cafe/orders'
import { buy, foodOf, putBack as backInCase, type Food } from './cafe/pastry'
import { library } from './backend/presence'
import { online } from './backend/client'
import { leaveHall } from './backend/place'
import { keepPlace, reached, startProgress } from './backend/progress'
import { Company } from './live/Company'
import { GroupRoom } from './group/GroupRoom'
import { PairRoom } from './pair/PairRoom'
import { SoloRoom } from './solo/SoloRoom'
import { SOLO, soloOf } from './solo/plan'
import { solo as quietSeats, useSolo } from './solo/store'
import { groups, LONG, useGroups } from './group/store'
startProgress()

type Screen = 'gate' | 'entering' | 'walk' | 'shelf' | 'table' | 'cafe' | 'group' | 'solo'
/** A comic is in your hands, and not already on its way back to the shelf. */
const HELD = ['preview', 'reading']
type Sheet = 'search' | 'map' | 'lift' | 'settings' | null
const EASE = [0.23, 1, 0.32, 1] as const
const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.5 } }
const rise = (d = 0) => ({ initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.8, delay: d, ease: EASE } })
const touch = matchMedia('(pointer: coarse)').matches
/** #shelf-B04, #floor-2, #reading-room or a department's name. */
const fromHash = (): { floor: number; bay: number } | null => { const h = location.hash.slice(1), m = h.match(/^shelf-([GABC])(\d\d)$/); if (m) { const f = 'GABC'.indexOf(m[1]), b = +m[2] - 1; return bayInfo(f, b) ? { floor: f, bay: b } : null } const d = DEPARTMENTS.find(q => q.id === h); return d ? { floor: d.floor, bay: bayWithComics(d.floor, d.subs[0].bays[0]) } : null }
const hashGroup = () => { const m = location.hash.match(/^#group-table-([1-4])$/); return m ? +m[1] - 1 : null }
const hashFloor = () => { const m = location.hash.match(/^#floor-([0-3])$/); return m ? +m[1] : null }
const mark = (h: string) => { try { history.replaceState(null, '', h || location.pathname + location.search) } catch { /* sandboxed */ } }
/** What the hall says when the pointer is on a lift. */
const LIFT = 'Take the lift'
const PREFS = 'comic-library-moving', prefs = (): Prefs => { try { return { pace: 1, brisk: false, way: 'auto', ...JSON.parse(localStorage.getItem(PREFS) ?? '{}') as Partial<Prefs> } } catch { return { pace: 1, brisk: false, way: 'auto' } } }
/** Where you arrive on each floor: looking out over the atrium. */
const landing = (f: number) => { const p = f ? { floor: f, x: 0, z: ZB - 1.25, yaw: Math.PI, pitch: -0.08 } : HallStage.START; if (!online) return p; const [x, z] = library.room(f, p.x, p.z, (x, z) => canStand(f, x, z)); return { ...p, x, z } }

export default function App() {
  const hallRef = useRef<HTMLCanvasElement>(null), bookRef = useRef<HTMLCanvasElement>(null), rootRef = useRef<HTMLDivElement>(null)
  const hall = useRef<HallStage | null>(null), stage = useRef<BookStage | null>(null)
  const [load, setLoad] = useState(0), [failed, setFailed] = useState(false)
  const [screen, setScreen] = useState<Screen>(() => pendingSeat() || location.hash === '#reading-room' ? 'table' : location.hash === '#coffee' ? 'cafe' : hashGroup() !== null ? 'group' : fromHash() ? 'shelf' : hashFloor() !== null ? 'walk' : 'gate'), [shelf, setShelf] = useState(() => fromHash() ?? { floor: 0, bay: baysOn(0)[0] })
  /** The walk up the garden path, before the entrance; only when the site is opened at its front door. */
  const [arriving, setArriving] = useState(() => screen === 'gate' && !location.hash)
  const [hoverB, setHoverB] = useState<string | null>(null), [hint, setHint] = useState(''), [vol, setVol] = useState<{ s: Series; vol: number; x: number; y: number; h: number } | null>(null), [copy, setCopy] = useState<{ s: Series; vol: number } | null>(null), [near, setNear] = useState<{ dept: string; bay: number } | null>(null), [trip, setTrip] = useState<Trip | null>(null), [sheet, setSheet] = useState<Sheet>(null), [query, setQuery] = useState<Partial<Query>>({}), [find, setFind] = useState<{ e: Entry; stage: 'found' | 'going' | 'there' } | null>(null), [pref, setPref] = useState(prefs), [spot, setSpot] = useState<Spot>({ floor: 0, x: 0, z: -2.6, yaw: 0 })
  const [book, setBook] = useState<Book | null>(null), [phase, setPhase] = useState<'shelf' | 'preview' | 'reading' | 'after' | 'leaving'>('shelf')
  const [turned, setTurned] = useState(0), [side, setSide] = useState<'left' | 'right'>('right'), [bare, setBare] = useState(false)
  const [notes, setNotes] = useState(false), [dusk, setDusk] = useState(false)
  const [cafe, setCafe] = useState<Status>(IDLE_STATUS), [quiet, setQuiet] = useState(false)
  const [table, setTable] = useState(() => pendingSeat()?.table ?? 0), spots = useRef<((s: TableSpot[]) => void) | null>(null), origin = useRef<(() => { x: number; y: number; h: number }) | null>(null), hosting = useRef(false), sessions = useLive().sessions
  const [long, setLong] = useState(() => hashGroup() ?? 0), longSpots = useRef<((s: TableSpot[]) => void) | null>(null), soloSpots = useRef<((s: TableSpot[]) => void) | null>(null), circles = useGroups().groups, [beside, setBeside] = useState(false)
  /** While I walk out, the place I left from. My seat stays mine until I am through the doors. */
  const [outward, setOutward] = useState<Screen | null>(null), room_ = outward ?? screen
  /** A seat for one: looked at, or sat in. The café's own seats belong to the café's screen. */
  const [own1, setOwn1] = useState({ seat: 0, sit: false }), quiet1 = useSolo().seats, sitting = room_ === 'solo' && own1.sit ? own1.seat : room_ === 'cafe' && cafe.seat ? soloOf(cafe.seat) : null
  const [sheets, setSheets] = useState<'loading' | 'ready' | 'failed'>('ready'), [zoom, setZoom] = useState(1); useEffect(() => { if (phase !== 'reading') setSheets('ready') }, [phase])
  const PAGES = pagesOf(book), LAST = leavesOf(book)
  useNotes() // start listening early, so notes are there when a story ends
  const ready = load >= 1, live = useRef({ screen, shelf, phase, book, table, long, own1, pref, find, sheet }); live.current = { screen, shelf, phase, book, table, long, own1, pref, find, sheet }
  useEffect(() => { try { localStorage.setItem(PREFS, JSON.stringify(pref)) } catch { /* private mode */ } if (hall.current) { hall.current.pace = pref.pace; hall.current.brisk = pref.brisk } }, [pref, ready])
  useEffect(() => { if (hall.current) hall.current.still = !!sheet || notes }, [sheet, notes, ready])

  const move = useCallback((v: View, at?: ReturnType<typeof landing>, way = live.current.pref.way) => { setNear(null); setHint(''); setVol(null); hall.current?.go(v, way, at) }, [])
  const goBay = useCallback((floor: number, bay: number) => { const b = bayWithComics(floor, bay); setShelf({ floor, bay: b }); setScreen('shelf'); setSheet(null); move({ at: 'shelf', floor, bay: b }); mark('#shelf-' + shelfCode(floor, b)) }, [move])
  const goDept = useCallback((id: string) => { const d = DEPARTMENTS.find(q => q.id === id)!; goBay(d.floor, d.subs[0].bays[0]) }, [goBay])
  /** The lift's own button stays for a moment after the pointer has left the lift, so that it can be reached, and for as long as the pointer is on it. */
  const [byLift, setByLift] = useState(false), liftOff = useRef(0), liftSeen = useCallback((on: boolean) => { if (on) { clearTimeout(liftOff.current); liftOff.current = 0; setByLift(true) } else liftOff.current ||= window.setTimeout(() => { liftOff.current = 0; setByLift(false) }, 1800) }, [])
  const goFloor = useCallback((f: number, way?: Prefs['way']) => { setScreen('walk'); setSheet(null); setFind(null); hall.current?.point(null); move({ at: 'walk' }, landing(f), way ?? live.current.pref.way); mark(f ? '#floor-' + f : '') }, [move])
  const goHall = useCallback(() => goFloor(0), [goFloor])
  const goTable = useCallback((i: number) => { const n = (i + TABLES.length) % TABLES.length; setTable(n); setScreen('table'); setSheet(null); move({ at: 'table', table: n, join: !!room().watching && room().sessions.find(s => s.id === room().watching)?.table === n }); mark('#reading-room') }, [move])
  /** To one of the four long tables, standing beside it. */
  const goGroup = useCallback((i: number) => { const n = (i + LONG.length) % LONG.length; setLong(n); setScreen('group'); setSheet(null); const m = groups().mine; if (m?.table !== n) move({ at: 'group', table: n, seat: null }); mark('#group-table-' + (n + 1)) }, [move])
  /** To the counter, or to a seat. */
  const goCafe = useCallback((spot = 'counter') => { setScreen('cafe'); setSheet(null); hall.current?.cafe.sit(SEATS.some(q => q.id === spot) ? spot : null); move({ at: 'cafe', spot: SEATS.some(q => q.id === spot) ? spot : hall.current?.cafe.status.stage === 'ready' ? 'cup' : hall.current?.cafe.status.stage === 'making' ? 'watch' : 'counter' }); mark('#coffee') }, [move])
  /** To a sofa, the window or an armchair: down on it if it is free, else a look at whoever reads there. */
  const goSeat = useCallback((i: number) => { const s = SOLO[i], free = !quietSeats().seats[i] || quietSeats().seats[i]!.me; if (free && s.cafe) return goCafe(s.id); setOwn1({ seat: i, sit: free }); setScreen('solo'); setSheet(null); hall.current?.cafe.sit(null); move({ at: 'solo', seat: i, sit: free }); mark('') }, [goCafe, move])
  const goPlace = useCallback((id: string) => {
    if (id === 'lounge') return goTable(0); if (id === 'cafe') return goCafe(); if (id.startsWith('seat:')) return goSeat(soloOf(id.slice(5))); const p = PLACES.find(q => q.id === id)!; setScreen('walk'); setSheet(null); mark('')
    move({ at: 'walk' }, p.x === WALL ? { floor: 0, x: WALL - 4, z: p.z, yaw: -Math.PI / 2, pitch: 0.03 } : id === 'tables' ? { floor: 0, x: 0, z: -11, yaw: 0, pitch: -0.05 } : { floor: 0, x: p.x * 0.7, z: p.z + 3.1, yaw: Math.atan2(-(p.x * 0.3), 3.1), pitch: -0.06 })
  }, [goTable, goCafe, goSeat, move])
  /** The outside is kept once it has been seen, and fetched in a quiet moment when somebody came straight in, so that the way out never waits for it. */
  const [outside, setOutside] = useState(() => screen === 'gate'); useEffect(() => { if (screen === 'gate' || screen === 'entering') return setOutside(true); if (load < 1 || outside) return; const t = setTimeout(() => setOutside(true), 6000); return () => clearTimeout(t) }, [screen, load, outside])
  const [veil, setVeil] = useState(false), front = useRef<Front>({ live: false, eye: () => { } })
  /** Through the doors: only now the chair, the reading, the cup, open questions and my presence are given up, all together. */
  const gone = useCallback(() => { const h = hall.current, c = h?.cafe.status; depart(); library.set({ inside: false, area: '' }); leaveHall(); if (c && c.stage !== 'open') { advance(c.order, 'cancelled'); if (c.dish) backInCase(c.dish) } h?.cafe.clear(); if (h) h.brisk = prefs().brisk; setScreen('gate'); setOutward(null) }, [])
  /** Out through the front doors, the whole way on foot from wherever I am, also when moving about is set to be instant. */
  const leaveLibrary = useCallback(() => {
    const h = hall.current, from = live.current.screen; if (!h || live.current.phase !== 'shelf' || !['walk', 'shelf', 'table', 'cafe', 'group', 'solo'].includes(from)) return
    live.current.screen = 'entering' // a second click finds nobody to send out
    setSheet(null); setFind(null); setNear(null); setHint(''); setVol(null); h.point(null); mark(''); library.goOut(); setOutward(from); setScreen('entering')
    if (h.calm) { h.go({ at: 'gate' }); return gone() } h.brisk = false
    // on foot, by the stairs or by lift, as always, to the spot inside the doors where the way in ended, facing the hall; from there the way in runs backwards
    const w = h.where, p = h.doorstep; if (h.moving || w.floor || Math.hypot(w.x - p.x, w.z - p.z) > 0.6 || Math.cos(w.yaw - p.yaw) < 0.9) h.go({ at: 'walk' }, 'auto', p); let there = 0
    const out = () => {
      if (h.moving) { there = 0; return void setTimeout(out, 30) } if (front.current.live) return h.go({ at: 'exiting' }); there ||= performance.now(); if (performance.now() - there < 4000 && !front.current.flat) return void setTimeout(out, 60)
      setVeil(true); setTimeout(() => { h.go({ at: 'gate' }); gone(); setVeil(false) }, 520) // there is no picture of the outside to go back into
    }; setTimeout(out, 30)
  }, [gone])
  /** One step back: from a shelf or table to the aisle, from the hall to the front doors. */
  const goBack = useCallback(() => {
    if (live.current.phase !== 'shelf') return; const h = hall.current, { screen: s, shelf: q } = live.current; if (!h) return
    if (s === 'cafe') { h.cafe.sit(null); setScreen('walk'); mark(''); return move({ at: 'walk' }, { floor: 0, x: 8.75, z: -36.7, yaw: -1.25, pitch: -0.05 }) }
    if (s === 'solo') { setScreen('walk'); const p = SOLO[live.current.own1.seat].stand; return move({ at: 'walk' }, { floor: 0, x: p.x, z: p.z, yaw: h.where.yaw, pitch: -0.05 }) }
    if (s === 'group') { setScreen('walk'); mark(''); const w = h.where; return move({ at: 'walk' }, { floor: 0, x: 0, z: Math.min(-3, w.z + 1.2), yaw: 0, pitch: -0.05 }) }
    if (s === 'shelf' || s === 'table') { setScreen('walk'); setFind(null); h.point(null); const w = h.where, up = s === 'shelf' && q.floor > 0, sx = w.x < 0 ? -1 : 1; mark(w.floor ? '#floor-' + w.floor : ''); return move({ at: 'walk' }, s === 'shelf' && q.bay >= 16 ? { floor: 3, x: 0, z: -2, yaw: 0, pitch: -0.1 } : up ? { floor: w.floor, x: sx * 8.6, z: w.z, yaw: sx * 0.75, pitch: -0.06 } : { floor: 0, x: s === 'table' ? 0 : sx * 8.8, z: Math.min(-3, w.z + 1.5), yaw: s === 'table' ? 0 : sx * 0.7, pitch: 0.05 }) }
    if (s === 'walk') leaveLibrary()
  }, [move, leaveLibrary])
  const stepBay = useCallback((d: number) => { const { floor, bay } = live.current.shelf, l = baysOn(floor), i = l.indexOf(bay); goBay(floor, l[(i + d + l.length) % l.length]) }, [goBay])
  const offstage = () => ({ x: innerWidth / 2, y: innerHeight * 1.35, h: innerHeight * 0.4 })
  /** Take a comic in your hands, from its shelf or from a picture of it on the page. */
  const hold = useCallback((b: Book, from: { x: number; y: number; h: number }, read: boolean) => {
    const h = hall.current, s = stage.current; if (!h || !s || live.current.phase !== 'shelf') return
    hosting.current = false; h.hover(null); s.hold(b, from, h.hall.cover(b.id)); h.takeOut(b.id); setBook(b); setTurned(0); setSide('right'); setPhase(read ? 'reading' : 'preview')
    setTimeout(() => { if (HELD.includes(live.current.phase)) { h.pause(true); if (read) s.open() } }, read ? h.calm ? 60 : 820 : 700)
  }, [])
  const pick = useCallback((id: string) => { const h = hall.current, b = BOOKS.find(q => q.id === id); if (!h || !b) return; origin.current = null; setFind(null); h.point(null); hold(b, h.rectOf(id), false) }, [hold])
  /** Slide any other volume off the shelf and turn it round to its front cover. */
  const takeVolume = useCallback((v: { s: Series; vol: number; x: number; y: number; h: number }) => {
    const h = hall.current, s = stage.current; if (!h || !s || live.current.phase !== 'shelf') return; setFind(null); h.point(null); void need([v.s.id], 700).then(() => {
      if (live.current.phase !== 'shelf') return; const r = h.stockRect() ?? v, b = v.s.reads ? entryOf(v.s.reads).book : v.s.book; origin.current = () => h.stockRect() ?? r; hosting.current = false; h.hover(null); s.hold(b, r, v.s.reads ? h.hall.cover(b.id) : frontCover(v.s, v.vol, 760), !v.s.reads); h.lend(true); setCopy(v.s.reads ? null : { s: v.s, vol: v.vol }); setBook(b); setTurned(0); setSide('right'); setPhase('preview'); setTimeout(() => { if (HELD.includes(live.current.phase)) h.pause(true) }, 700) })
  }, [])
  const then = useRef<string | null>(null); useEffect(() => { if (phase === 'shelf' && then.current) { const id = then.current; then.current = null; pick(id) } }, [phase, pick])
  const poster = useCallback((id: string) => { const b = BOOKS.find(q => q.id === id); if (!b) return; origin.current = offstage; hold(b, offstage(), false) }, [hold])
  const readFrom = useCallback((b: Book, r: DOMRect) => { origin.current = offstage; setSheet(null); setTimeout(() => hold(b, { x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height }, true), 30) }, [hold])
  const locate = useCallback((e: Entry) => { setSheet(null); hall.current?.point(e.book.id); setFind({ e, stage: 'found' }) }, [])
  const lead = useCallback(() => { const f = live.current.find; if (!f) return; const h = hall.current!, there = live.current.screen === 'shelf' && live.current.shelf.floor === f.e.dept.floor && live.current.shelf.bay === f.e.bay && !h.moving; setFind({ ...f, stage: there || h.calm || h.brisk ? 'there' : 'going' }); if (!there) goBay(f.e.dept.floor, f.e.bay); h.point(f.e.book.id) }, [goBay])
  const onTrip = useCallback((t: Trip | null) => { setTrip(t); if (!t) setFind(f => f && f.stage === 'going' ? { ...f, stage: 'there' } : f) }, [])
  const search = useCallback((q: Partial<Query> = {}) => { setQuery(q); setSheet('search') }, [])
  /** Open a comic straight from a reading table, as its host or to read along. */
  const readAt = useCallback((b: Book, host: boolean) => {
    const h = hall.current, s = stage.current, t = host ? room().mine?.table ?? live.current.table : live.current.table; if (!h || !s || live.current.phase === 'leaving' || live.current.phase === 'after' && !host) return
    if (live.current.phase === 'after') h.hideDesk()
    hosting.current = host; origin.current = () => h.tableRect(t); s.hold(b, h.tableRect(t), h.hall.cover(b.id)); setBook(b); setTurned(0); setSide('right'); setNotes(false); setPhase('reading')
    setTimeout(() => { if (live.current.phase === 'reading') { h.pause(true); s.open() } }, h.calm ? 60 : 820)
  }, [])
  /** The comic of a long table, taken up from the wood. */
  const readGroup = useCallback((b: Book) => {
    const h = hall.current, s = stage.current; if (!h || !s || live.current.phase === 'leaving') return; if (live.current.phase === 'after') h.hideDesk(); const r = () => h.groupRect(live.current.long)
    hosting.current = false; origin.current = r; s.hold(b, r(), h.hall.cover(b.id)); setBook(b); setTurned(0); setSide('right'); setNotes(false); setPhase('reading')
    setTimeout(() => { if (live.current.phase === 'reading') { h.pause(true); s.open() } }, h.calm ? 60 : 820)
  }, []), pageTo = useCallback((p: number) => stage.current?.toPage(p), []), toLeaf = useCallback((n: number) => stage.current?.toLeaf(n), [])
  /** The comic of the two of us, in whichever seats we sit. It may take the place of the one in my hands. */
  const readPair = useCallback((b: Book) => {
    const h = hall.current, s = stage.current; if (!h || !s || live.current.phase === 'leaving') return; if (room().mine) return readAt(b, true); if (live.current.phase === 'after') h.hideDesk()
    hosting.current = false; origin.current = offstage; s.hold(b, offstage(), h.hall.cover(b.id)); setBook(b); setTurned(0); setSide('right'); setNotes(false); setPhase('reading')
    setTimeout(() => { if (live.current.phase === 'reading') { h.pause(true); s.open() } }, h.calm ? 60 : 820)
  }, [readAt])
  const putBack = useCallback(() => {
    const h = hall.current, s = stage.current, b = live.current.book; if (!h || !s || !b || live.current.phase === 'leaving') return
    if (document.fullscreenElement) document.exitFullscreen().catch(() => { })
    setNotes(false); setBare(false); s.bare = false; if (live.current.phase === 'after') h.hideDesk(); setPhase('leaving'); h.pause(false); s.putBack(origin.current ?? (() => h.rectOf(b.id)))
  }, [])

  useEffect(() => {
    let off = false
    ;(async () => {
      await fontsReady; if (off) return
      try {
        const st = new BookStage(bookRef.current!, { onPages: setSheets, onZoom: setZoom, onTurn: (n, s) => { setTurned(n); setSide(s); if (hosting.current && room().mine?.turned !== n) change({ turned: n }) }, onClosed: () => { hall.current?.hideDesk(); hall.current?.pause(false); hall.current?.takeOut(null); hall.current?.lend(false); setVol(null); setCopy(null); setPhase('shelf'); setBook(null) } }); stage.current = st
        const h = new HallStage(hallRef.current!, { onHoverBook: setHoverB, onVolume: (v, pick) => { setVol(v); if (v && pick) takeVolume(v) }, onPickBook: pick, onEntered: () => setScreen('walk'), onPickTable: goTable, onTables: l => spots.current?.(l), onPickGroup: goGroup, onGroups: l => longSpots.current?.(l), onSolos: l => soloSpots.current?.(l), onBack: goBack, onExited: gone, onDoor: (at, open) => front.current.eye(at, open), onSwipe: d => live.current.screen === 'table' ? goTable(live.current.table + d) : live.current.screen === 'group' ? goGroup(live.current.long + d) : stepBay(d), onBay: goBay, onPoster: poster, onLift: () => setSheet('lift'), onStairs: d => goFloor(Math.min(3, Math.max(0, h.floor + d)), 'stairs'), onPlace: p => p === 'directory' ? setSheet('map') : p === 'cafe' || p.startsWith('seat:') ? goPlace(p) : search(), onTrip, onSpot: setSpot, onNear: (dept, bay) => setNear(dept ? { dept, bay } : null), onHint: t => { setHint(t); liftSeen(t === LIFT) } }); hall.current = h; if (online) h.arrival = (f, x, z) => library.room(f, x, z, (x, z) => canStand(f, x, z)); h.pace = live.current.pref.pace; h.brisk = live.current.pref.brisk
        const { screen: sc, shelf: q, table: tb, long: lg } = live.current, start: View = sc === 'group' ? { at: 'group', table: lg, seat: null } : sc === 'shelf' ? { at: 'shelf', ...q } : sc === 'table' ? { at: 'table', table: tb, join: false } : sc === 'cafe' ? { at: 'cafe', spot: 'counter' } : { at: 'gate' }
        await h.init(n => setLoad(Math.min(n, 0.99)), start); if (sc === 'walk') h.place({ at: 'walk' }, landing(hashFloor() ?? 0)); let was: Status = IDLE_STATUS; h.cafe.onStatus = s => { setCafe({ ...s }); if (s.stage !== was.stage || s.drink !== was.drink || s.dish !== was.dish) { if (s.stage === 'making') h.cafeSpot(s.dish ? 'watch-case' : s.drink === 'tea' ? 'watch-tea' : 'watch'); else if (s.stage === 'ready') h.cafeSpot('cup') } if (s.stage === 'making' && s.step && s.step !== 'Coming right up') advance(s.order, 'preparing'); if (s.stage === 'ready') advance(s.order, 'ready'); if (s.stage === 'open' && (s.cup !== 'none' || s.plate)) { advance(s.order, 'completed'); if (was.stage === 'ready' && !s.seat) h.cafeSpot('counter') } was = { ...s } }; h.cafe.restore(); setLoad(1); (window as unknown as { library: unknown }).library = { hall: h, stage: st, people: library }
      } catch (e) { console.error(e); setFailed(true) }
    })()
    return () => { off = true; hall.current?.dispose(); stage.current?.dispose() }
  }, [pick, takeVolume, goBack, goTable, goGroup, goBay, goFloor, stepBay, poster, search, onTrip, goPlace, gone, liftSeen])

  // the story is over: let the back cover close, then let the light in and bring up the writing desk
  useEffect(() => {
    if (phase !== 'reading' || turned !== LAST) return
    const calm = hall.current!.calm, a = setTimeout(() => setDusk(true), calm ? 300 : 2100), b = setTimeout(() => { const h = hall.current!; h.showDesk(h.hall.cover(live.current.book!.id)); h.pause(false); setPhase('after') }, calm ? 350 : 3150), c = setTimeout(() => setDusk(false), calm ? 400 : 3300)
    return () => { clearTimeout(a); clearTimeout(b); if (live.current.phase !== 'after') { clearTimeout(c); setDusk(false) } } // closed before the desk came: it must not come any more
  }, [phase, turned, LAST])
  const backToComic = useCallback(() => { hall.current?.hideDesk(); hall.current?.pause(true); setPhase('reading'); setTurned(leavesOf(live.current.book) - 1); stage.current?.step(-1) }, [])
  const deskRect = useCallback(() => hall.current?.deskRect() ?? null, []), deskView = useCallback((v: 'desk' | 'write', hold: boolean) => hall.current?.deskView(v, hold), [])
  const [journal, setJournal] = useState<string | null>(null), own = useBookNotes().list, wide = !!journal && innerWidth >= 900
  const giveRoom = useCallback((top: number, side: number) => stage.current?.setRoom(top, side), [])
  useEffect(() => { stage.current?.setBeside(wide ? 440 : beside ? 350 : 0) }, [wide, beside, phase]); useEffect(() => { if (phase !== 'reading') setJournal(null) }, [phase])
  // a page chosen in My Notes: come in if need be, take the book and leaf to the place
  useEffect(() => { if (!ready) return; const f = () => { const w = wanted(), b = w && BOOKS.find(q => q.id === w.id), h = hall.current; if (!w || !b || !h) return; setTimeout(() => { if (live.current.phase !== 'shelf') return; if (live.current.screen === 'gate') { setArriving(false); h.place({ at: 'walk' }); setScreen('walk') } h.pause(false); origin.current = offstage; hold(b, offstage(), true); setTimeout(() => { if (live.current.phase !== 'reading') return; if (w.page) stage.current?.toPage(w.page); setJournal(w.note) }, h.calm ? 400 : 2300) }, 350) }; f(); return onAsked(f) }, [ready, hold])
  /** The outside is one photograph from the garden to the doorstep; the hall is only drawn once its doors open. */
  const arrived = useCallback(() => setArriving(false), [])
  useEffect(() => { if (ready && screen === 'gate' && phase === 'shelf') hall.current?.pause(true) }, [ready, screen, phase])
  const enter = () => { if (live.current.screen !== 'gate') return; live.current.screen = 'entering'; setScreen('entering'); const h = hall.current!; h.pause(false); const t0 = performance.now(), go = () => { if (live.current.screen !== 'entering') return; if (!h.calm && front.current.live) h.go({ at: 'entering' }); else if (!h.calm && !front.current.flat && performance.now() - t0 < 4000) setTimeout(go, 60); /* the doors must be there to be seen */ else { h.place({ at: 'walk' }); setScreen('walk') } }; go() }
  const open = (page = 0) => { setPhase('reading'); stage.current?.open(); if (page > 1) setTimeout(() => { if (live.current.phase === 'reading') stage.current?.toPage(page) }, hall.current?.calm ? 200 : 1500) }
  const full = async () => {
    const v = !bare; setBare(v); stage.current?.setBare(v)
    try { if (v) await rootRef.current?.requestFullscreen(); else if (document.fullscreenElement) await document.exitFullscreen() } catch { /* host page may refuse; the enlarged view still applies */ }
  }
  useEffect(() => { const f = () => { if (!document.fullscreenElement) { setBare(false); stage.current?.setBare(false) } }; document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f) }, [])
  useEffect(() => {
    const WALK = ['w', 'a', 's', 'd', 'q', 'e', 'r', 'f', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Shift'], name = (e: KeyboardEvent) => e.key.length === 1 ? e.key.toLowerCase() : e.key
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; if (location.hash.startsWith('#/') || t.closest?.('input, textarea, select, [role=dialog][aria-modal]') || e.metaKey || e.ctrlKey || e.altKey) return
      const { screen: s, phase: p, table: tb } = live.current, h = hall.current, R = e.key === 'ArrowRight', L = e.key === 'ArrowLeft'
      if (p === 'reading') { if (R || e.key === 'PageDown') stage.current?.step(1); else if (L || e.key === 'PageUp') stage.current?.step(-1); else if (e.key === 'Escape') putBack(); else if (e.key === 'f') full(); else if (live.current.book?.scan && (e.key === '+' || e.key === '=')) stage.current?.zoomBy(1.35); else if (live.current.book?.scan && e.key === '-') stage.current?.zoomBy(1 / 1.35); else if (live.current.book?.scan && e.key === '0') stage.current?.zoomTo(1); else return; e.preventDefault(); return }
      if (p === 'after' || notes || live.current.sheet || !h) return
      if (p !== 'shelf') { if (e.key === 'Escape') putBack(); return }
      if (s === 'gate' || s === 'entering') return
      if (e.key === '/') { e.preventDefault(); return search() } if (e.key === 'm') return setSheet('map')
      if (h.moving) { if (e.key === 'Escape') h.skip(); return }
      if (s === 'shelf') { if (R) stepBay(1); else if (L) stepBay(-1); else if (e.key === 'Escape') goBack(); return }
      if (s === 'cafe' || s === 'solo') { if (e.key === 'Escape') goBack(); return }
      if (s === 'group') { if (groups().mine) return; if (R) goGroup(live.current.long + 1); else if (L) goGroup(live.current.long - 1); else if (e.key === 'Escape') goBack(); return }
      if (s === 'table') { if (room().watching) return; if (R) goTable(tb + 1); else if (L) goTable(tb - 1); else if (e.key === 'Escape') goBack(); return }
      if (e.key === '+' || e.key === '=') h.zoomBy(1.2); else if (e.key === '-') h.zoomBy(1 / 1.2); else if (WALK.includes(name(e))) { h.hold(name(e), true); if (e.key !== 'Shift') e.preventDefault() }
    }, up = (e: KeyboardEvent) => hall.current?.hold(name(e), false)
    addEventListener('keydown', k); addEventListener('keyup', up); return () => { removeEventListener('keydown', k); removeEventListener('keyup', up) }
  })

  const place = book ? reached(book.id) : undefined
  useEffect(() => { if (phase === 'reading' && book && !copy && turned > 0) keepPlace(book.id, Math.min(PAGES, turned * 2 - 1), PAGES) }, [phase, book, copy, turned, PAGES])
  const atCafe = spot.floor === 0 && spot.x > 6.2 && spot.z < -30 && spot.z > -40.4, after = phase === 'after', held = phase !== 'shelf', reading = phase === 'reading', here = bayInfo(shelf.floor, shelf.bay)!, nearD = near && DEPARTMENTS.find(d => d.id === near.dept), inside = screen !== 'gate' && screen !== 'entering' && ready && !held, entry = book && entryOf(book.id), code = shelfCode(shelf.floor, shelf.bay), lives = sessions.filter(q => q.live).length
  const pages = turned === 0 ? 'Front cover' : turned === LAST ? 'Back cover' : [turned * 2 - 2, turned * 2 - 1].filter(p => p >= 1 && p <= PAGES)
  const single = stage.current?.portrait
  const label = typeof pages === 'string' ? pages : !pages.length ? 'Endpaper' : single ? (() => { const p = side === 'left' ? turned * 2 - 2 : turned * 2 - 1; return p < 1 || p > PAGES ? 'Endpaper' : `Page ${p} of ${PAGES}` })() : pages.length > 1 ? `Pages ${pages[0]} and ${pages[1]} of ${PAGES}` : `Page ${pages[0]} of ${PAGES}`
  const canBack = turned > 0, canNext = turned < LAST

  const place_ = screen === 'cafe' || screen === 'walk' && atCafe ? 'Chapter & Coffee' : screen === 'table' ? TABLES[table] : screen === 'group' ? LONG[long] : screen === 'solo' ? own1.sit ? SOLO[own1.seat].name : FLOORS[0].name : screen === 'shelf' ? `${here.sub}, ${FLOORS[shelf.floor].name}` : nearD ? `${nearD.short}, ${FLOORS[spot.floor].name}` : FLOORS[spot.floor].name
  /** Something from the glass case: one less for everybody, and then the barista gets it out. */
  const takeFood = async (f: Food) => { const c = hall.current?.cafe; if (!c || c.status.stage !== 'open') return ''; try { const id = await buy(f); if (c.status.stage !== 'open') { if (id) advance(id, 'cancelled'); backInCase(f); return '' } c.offer(f); if (id) c.numbered(id, c.turn); return '' } catch (e) { const m = String((e as Error).message); return /sold_out/.test(m) ? `The last ${foodOf(f)!.name.toLowerCase()} has just gone.` : /slow_down|too_many|limit/.test(m) ? 'That is a lot for one visit. Try again in a few minutes.' : 'The order did not get through. Please try again.' } }
  const coffee = useMemo(() => hall.current?.cafe?.note() ?? null, [cafe.stage, cafe.drink, cafe.cup, cafe.cupOf, cafe.dish, cafe.plate])
  return (
    <MotionConfig reducedMotion="user">
      <div ref={rootRef} className="relative h-full w-full overflow-hidden bg-ink">
        <canvas ref={hallRef} className="absolute inset-0 h-full w-full transition-[filter] duration-700" style={{ transition: after ? 'none' : undefined, filter: held && !after && phase !== 'leaving' ? 'blur(7px) brightness(.36)' : 'none' }} aria-hidden="true" />
        <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 45%, transparent 62%, rgba(12, 11, 10,.3))' }} />
        <motion.div className="pointer-events-none absolute inset-0 bg-ink" initial={false} animate={{ opacity: ready && !veil ? 0 : 1 }} transition={{ duration: veil ? 0.35 : 1.6 }} />

        {/* the way up to it */}
        {outside && <Arrival key="front" away={screen !== 'gate' && screen !== 'entering'} from={arriving ? 'garden' : screen === 'gate' ? 'doors' : 'inside'} load={load} ready={ready} failed={failed} front={front} onThere={arrived} />}

        {/* entrance */}
        <AnimatePresence>
          {screen === 'gate' && !arriving && (
            <motion.main key="gate" className="absolute inset-0 flex flex-col items-center justify-end px-5 pb-[max(5vh,28px)] text-center" style={{ background: 'linear-gradient(transparent 52%, rgba(15, 14, 12,.62) 78%, rgba(15, 14, 12,.84))' }} exit={{ opacity: 0, y: 24, transition: { duration: 0.8 } }}>
              <motion.h1 {...rise(0.1)} className="t-hero m-0 font-display font-medium text-[#f3ead8]" style={{ textShadow: '0 1px 2px rgba(0,0,0,.6), 0 0 22px rgba(0,0,0,.45)' }}>THE COMIC LIBRARY</motion.h1>
              <motion.p {...rise(0.35)} className="t-lead mt-3 mb-6 max-w-[34ch] font-serif font-semibold text-cream sm:max-w-none">“Every Book Holds a World. Every World Has a Story.”</motion.p>
              <motion.div {...rise(0.6)}>{failed ? <p className="t-body m-0 max-w-[40ch]">The library needs WebGL to light its lamps. Turn on hardware acceleration or try another browser.</p> : <button className="plaque t-ui tabular-nums" disabled={!ready} onClick={enter}>{ready ? 'Enter the library' : `Opening the library, ${Math.round(load * 100)}%`}</button>}</motion.div>
            </motion.main>)}
        </AnimatePresence>
        {screen !== 'gate' && failed && <p className="t-body absolute inset-0 m-auto h-fit max-w-[40ch] p-6 text-center">The library needs WebGL to light its lamps. Turn on hardware acceleration or try another browser.</p>}

        {/* where you are, and how to find anything else */}
        <AnimatePresence>
          {inside && !room().watching && (
            <motion.header key="top" {...fade} className="topbar">
              <nav aria-label="Where you are"><ol className="trail"><li><button className="link" onClick={goHall}>Library</button></li><li className={['table', 'group', 'solo'].includes(screen) ? 'wide-only' : undefined}>{screen === 'walk' || trip ? <span aria-current="page">{FLOORS[spot.floor].name}</span> : <button className="link" onClick={() => goFloor(screen === 'table' || screen === 'cafe' || screen === 'group' || screen === 'solo' ? 0 : shelf.floor)}>{FLOORS[screen === 'table' || screen === 'cafe' || screen === 'group' || screen === 'solo' ? 0 : shelf.floor].name}</button>}</li>{!trip && screen === 'shelf' && <><li className="wide-only"><button className="link" onClick={() => goDept(here.dept.id)}>{here.dept.name}</button></li><li className="wide-only">{here.sub}</li><li aria-current="page">Shelf {code}</li></>}{!trip && screen === 'cafe' && <li aria-current="page">Chapter &amp; Coffee</li>}{!trip && screen === 'table' && <li aria-current="page">Live Reading Lounge</li>}{!trip && screen === 'group' && <li aria-current="page">{LONG[long]}</li>}{!trip && screen === 'solo' && <li aria-current="page">{SOLO[own1.seat].name}</li>}{!trip && screen === 'walk' && nearD && <li aria-current="page" className="wide-only">{nearD.name}</li>}</ol></nav>
              <button className="search-box search-open" onClick={() => search()}><Icon d={I.find} /><span>Search comics, authors, genres</span></button>
              <div className="tools"><Go to="/for-creators" className="link t-ui font-semibold for-creators"><Icon d={PEN} /><span>For Creators</span></Go><button className="link" onClick={() => setSheet('map')} aria-label="Library map" title="Library map"><Icon d={I.map} /></button><button className="link" onClick={() => setSheet('settings')} aria-label="Moving around" title="Moving around"><Icon d={I.tune} /></button><AccountMenu /><button className="link t-ui font-semibold for-creators leave" title="Exit Library" onClick={leaveLibrary}><Icon d={I.exit} /><span>Exit Library</span></button></div>
            </motion.header>)}
        </AnimatePresence>
        <AnimatePresence>{screen === 'entering' && !trip && !veil && <motion.button key="skip" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.5, delay: 1.2 } }} exit={{ opacity: 0, transition: { duration: 0.3 } }} className="skip-door link t-ui lit font-semibold" onClick={() => hall.current?.hasten()}>Skip</motion.button>}</AnimatePresence>
        <AnimatePresence>{trip && !held && !find && <motion.div key="trip" {...fade} className="tripline"><p role="status" className="t-lead lit m-0 font-serif font-semibold">{trip.by === 'lift' ? `Taking the lift to ${FLOORS[trip.floor].name}` : trip.by === 'stairs' ? `Taking the stairs to ${FLOORS[trip.floor].name}` : screen === 'shelf' ? `Walking to ${here.dept.short}` : screen === 'entering' ? 'Walking to the doors' : 'Walking there'}</p><button className="link t-ui lit font-semibold" onClick={() => hall.current?.skip()}>Skip</button></motion.div>}</AnimatePresence>

        {/* walking about */}
        <AnimatePresence>
          {screen === 'walk' && inside && !trip && !find && (
            <motion.div key="walk" {...fade} className="walkbar">
              <FloorBar floor={spot.floor} onFloor={goFloor} onDept={goDept} onHall={goHall} onCafe={() => goCafe()} onLounge={() => goTable(sessions.find(q => q.live)?.table ?? 0)} live={lives} onGroups={() => goGroup(Math.max(0, circles.findIndex(q => q?.reading)))} circles={circles.filter(q => q?.reading).length}>
                {byLift ? <div className="near"><button className="plaque t-ui" onPointerEnter={() => liftSeen(true)} onPointerLeave={() => liftSeen(false)} onClick={() => setSheet('lift')}>{LIFT}</button></div> : atCafe && !hint ? <div className="near"><h2 className="t-lead lit m-0 font-serif font-semibold text-[#f3ead8]">Chapter &amp; Coffee</h2><p className="t-body lit m-0">Coffee, tea and something from the oven.</p><button className="plaque t-ui" onClick={() => goCafe()}>{cafe.stage === 'ready' ? 'Collect your order' : cafe.cup === 'holding' || cafe.plate ? 'Find a seat' : 'Go to the counter'}</button></div> : nearD && !hint ? <div className="near"><h2 className="t-lead lit m-0 font-serif font-semibold text-[#f3ead8]">{nearD.name}</h2><p className="t-body lit m-0">{nearD.note} {inDept(nearD.id).length} comics.</p><button className="plaque t-ui" onClick={() => goBay(nearD.floor, near.bay)}>Browse these shelves</button></div> : <p className="t-lead lit m-0 font-serif font-semibold text-[#f3ead8]">{hint || (touch ? 'Drag to look around, tap the floor to walk' : 'Drag to look around, scroll or press W to walk')}</p>}
              </FloorBar>
            </motion.div>)}
        </AnimatePresence>
        {touch && screen === 'walk' && inside && !trip && !find && !sheet && <div className="pads">{([['fwd', I.up, 'Walk forward'], ['back', I.down, 'Walk back']] as const).map(([k, d, t]) => <button key={k} aria-label={t} className="link" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); hall.current?.hold(k, true) }} onPointerUp={() => hall.current?.hold(k, false)} onPointerCancel={() => hall.current?.hold(k, false)} onContextMenu={e => e.preventDefault()}><Icon d={d} /></button>)}</div>}

        {/* the coffee corner */}
        <AnimatePresence>{screen === 'cafe' && inside && !trip && !find && <CafePanel key="cafe" s={cafe} taken={SOLO.filter((q, i) => quiet1[i] && !quiet1[i]!.me).map(q => q.id)} quiet={quiet} onQuiet={v => { setQuiet(v); hall.current?.cafe.sound.set(!v) }} onOrder={(d: Drink) => { const c = hall.current?.cafe; if (!c) return; c.order(d); if (!online) return; const turn = c.turn; void placeOrder(new Map([[d, 1]]), '').then(o => c.numbered(o.id, turn)).catch(e => console.warn('The order was not written down:', (e as Error).message)) }} onHurry={() => hall.current?.cafe.hurry()} onTake={() => hall.current?.cafe.take()} onSip={() => hall.current?.cafe.drinkUp()} onSit={id => soloOf(id) < 0 ? goCafe(id) : goSeat(soloOf(id))} onFood={takeFood} onBite={() => hall.current?.cafe.bite()} onLeave={goBack} onBrowse={() => search()} />}</AnimatePresence>
        {/* a shelf */}
        <AnimatePresence>
          {screen === 'shelf' && inside && !trip && !find && (
            <motion.section key="shelf" {...fade} aria-label={`${here.sub}, ${here.dept.name}`} className="pointer-events-none absolute inset-0 flex flex-col justify-end">
              <div className="flex items-end justify-between gap-2 px-[clamp(.25rem,2vw,2rem)] pt-20 pb-[max(1rem,env(safe-area-inset-bottom))]" style={{ background: 'linear-gradient(transparent, rgba(15, 14, 12,.92) 62%)' }}>
                <button className="link pointer-events-auto" aria-label="Previous shelf" onClick={() => stepBay(-1)}><Icon d={I.left} /></button>
                <AnimatePresence mode="wait">
                  <motion.div key={code} className="min-w-0 text-center" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: 0.4 }}>
                    <h2 className="t-dept short:sr-only m-0 font-display font-semibold text-[#f3ead8]">{here.sub}</h2>
                    <p className="t-body short:sr-only mx-auto mt-1 mb-1 max-w-[56ch]" aria-live="polite">{`${here.dept.name}. ${here.dept.note}`}</p>
                    <div className="flex flex-wrap justify-center">{onBay(shelf.floor, shelf.bay).map(({ book: b }) => <button key={b.id} lang={b.lang} className="link t-ui pointer-events-auto font-semibold" style={hoverB === b.id ? { color: '#fff' } : undefined} onPointerEnter={e => { if (e.pointerType === 'mouse') hall.current?.hover(b.id) }} onPointerLeave={() => hall.current?.hover(null)} onFocus={() => hall.current?.hover(b.id)} onBlur={() => hall.current?.hover(null)} onClick={() => pick(b.id)}>{b.title}</button>)}</div>
                    <button className="link t-ui pointer-events-auto text-[#cdc4b4]" onClick={goBack}>Step back</button>
                  </motion.div>
                </AnimatePresence>
                <button className="link pointer-events-auto" aria-label="Next shelf" onClick={() => stepBay(1)}><Icon d={I.right} /></button>
              </div>
            </motion.section>)}
        </AnimatePresence>
        <AnimatePresence>{find && inside && <FindCard key={find.e.book.id} e={find.e} stage={find.stage} spot={spot} onGo={lead} onSkip={() => hall.current?.skip()} onOpen={() => pick(find.e.book.id)} onClose={() => { setFind(null); hall.current?.point(null) }} />}</AnimatePresence>

        {/* what the pointer is on */}
        {!touch && screen === 'shelf' && inside && !trip && (() => {
          const e = hoverB ? entryOf(hoverB) : null, r = e ? hall.current?.rectOf(e.book.id) : vol; if (!r) return null; const t = e ? { title: e.book.title, lang: e.book.lang, by: e.book.author, more: `${e.genres[0]}, ${e.format.toLowerCase()}` } : { title: vol!.s.title, lang: vol!.s.book.lang, by: vol!.s.author, more: `${here.sub}, ${vol!.s.vols > 1 ? `volume ${vol!.vol} of ${vol!.s.vols}` : FORMAT[look(vol!.s).kind].toLowerCase()}` }, low = r.y + r.h / 2 > innerHeight * 0.68
          return <div key={t.title + (vol?.vol ?? '')} className="tag" aria-hidden="true" style={{ left: Math.min(innerWidth - 130, Math.max(130, r.x)), top: low ? r.y - r.h / 2 - 8 : r.y + r.h / 2 + 10, transform: `translate(-50%, ${low ? '-100%' : '0'})` }}><b lang={t.lang}>{t.title}</b><span lang={t.lang}>{t.by}</span><span>{t.more}</span></div>
        })()}

        <canvas ref={bookRef} className="absolute inset-0 h-full w-full" style={{ pointerEvents: reading ? 'auto' : 'none', visibility: held ? 'visible' : 'hidden', opacity: after ? 0 : 1, transition: 'opacity .5s' }} aria-hidden="true" />

        {/* preview */}
        <AnimatePresence>
          {phase === 'preview' && copy && (
            <motion.section key="copy" role="dialog" aria-label={copy.s.title} className="absolute inset-x-0 bottom-0 top-[50%] flex flex-col justify-start overflow-y-auto px-6 pt-4 pb-6 text-center wide:inset-y-0 wide:left-[52%] wide:right-[6%] wide:justify-center wide:p-0 wide:text-left" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0, transition: { duration: 0.7, delay: 0.4, ease: EASE } }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
              <h2 className="t-title m-0 font-serif font-bold text-[#f3ead8]" style={{ textWrap: 'balance' }}>{copy.s.title}</h2>
              <p className="t-lead mt-2 mb-0 font-serif font-semibold">{copy.s.author}</p>
              <p className="facts mt-4 max-wide:justify-center">{copy.s.vols > 1 && <span>Volume {copy.vol} of {copy.s.vols}</span>}<span>{here.sub}</span><span>{FORMAT[look(copy.s).kind]}</span><span>{publisher(copy.s)}</span></p>
              <p className="t-body mt-4 mb-5 max-w-[46ch] max-wide:mx-auto">This one is a cover to look at. Its pages are not drawn yet, but {onBay(shelf.floor, shelf.bay)[0].book.title} on the same shelves can be read right now.</p>
              <div className="flex flex-wrap items-center gap-2 max-wide:justify-center"><button autoFocus className="plaque t-ui" onClick={() => { then.current = onBay(shelf.floor, shelf.bay)[0].book.id; putBack() }}>Read that one</button><button className="link t-ui font-semibold" onClick={putBack}>Put it back</button></div>
            </motion.section>)}
          {phase === 'preview' && book && entry && (
            <motion.section key="preview" role="dialog" aria-label={book.title} className="absolute inset-x-0 bottom-0 top-[50%] flex flex-col justify-start overflow-y-auto px-6 pt-4 pb-6 text-center wide:inset-y-0 wide:left-[52%] wide:right-[6%] wide:justify-center wide:p-0 wide:text-left" style={book.scan && { justifyContent: innerWidth / innerHeight < 0.95 ? 'flex-start' : 'safe center' }} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0, transition: { duration: 0.7, delay: 0.4, ease: EASE } }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
              <h2 lang={book.lang} className="t-title m-0 font-serif font-bold text-[#f3ead8]" style={{ textWrap: 'balance', lineHeight: book.lang === 'bn' ? 1.3 : undefined }}>{book.title}</h2>
              <p lang={book.lang} className="t-lead mt-2 mb-0 font-serif font-semibold">{book.author}</p>
              <p className="t-body mt-4 mb-2 max-w-[52ch] max-wide:mx-auto">{book.desc}</p>
              <div className="max-wide:[&_.facts]:justify-center"><Facts e={entry} /></div>{book.scan ? <div className="h-4 flex-none" /> : <p className="t-ui mt-2 mb-5 text-[#cdc4b4]">Shelf {entry.shelf}, {FLOORS[entry.dept.floor].name}. {PAGES} pages, a sample comic made for {online ? 'this library' : 'this prototype'}.{place && place.page < PAGES ? ` You stopped at page ${place.page}.` : ''}</p>}
              <div className="flex flex-wrap items-center gap-2 max-wide:justify-center"><button autoFocus className="plaque t-ui" onClick={() => open()}>{book.scan ? 'Read Comic' : 'Open Book'}</button>{book.scan && place && place.page > 1 && place.page < PAGES && <button className="link t-ui font-semibold gold" onClick={() => open(place.page)}>Continue from page {place.page}</button>}<button className="link t-ui font-semibold" onClick={putBack}>{origin.current ? 'Close' : 'Put it back'}</button>{origin.current && <button className="link t-ui font-semibold gold" onClick={() => { putBack(); setTimeout(() => locate(entry), 900) }}>Find on Bookshelf</button>}<button className="link t-ui font-semibold" onClick={() => setNotes(true)}>Readers' notes</button></div>{book.rights && <AboutComic e={entry} />}
            </motion.section>)}
        </AnimatePresence>

        <div style={{ display: outward ? 'none' : 'contents' }}>
        <LiveRoom book={copy || phase !== 'reading' ? null : book} turned={turned} hall={hall} screen={room_ === 'walk' ? 'hall' : room_} table={table} phase={phase} ready={ready && !trip} spots={spots} onTable={goTable} onHall={goBack} onRead={readAt} onCloseBook={putBack} onRoom={giveRoom} onShelf={id => { const e = entryOf(id); goBay(e.dept.floor, e.bay) }} />

        <GroupRoom hall={hall} screen={room_} table={long} phase={phase} ready={ready && !trip} book={book} turned={turned} spots={longSpots} onTable={goGroup} onHall={goBack} onRead={readGroup} onPageTo={pageTo} onCloseBook={putBack} onRoom={giveRoom} onBeside={setBeside} />

        <SoloRoom hall={hall} screen={room_} seat={room_ === 'cafe' && cafe.seat ? soloOf(cafe.seat) : own1.seat} sitting={sitting} phase={phase} ready={ready && !trip} book={copy ? null : book} turned={turned} spots={soloSpots} onSeat={goSeat} onUp={goBack} onHall={goBack} onRead={b => { origin.current = offstage; hold(b, offstage(), true) }} onBrowse={() => search()} onShelf={id => { const e = entryOf(id); goBay(e.dept.floor, e.bay) }} onRoom={giveRoom} />

        <PairRoom screen={room_} table={table} phase={phase} ready={ready && !trip} book={copy ? null : book} turned={turned} calm={!!hall.current?.calm} sitting={sitting} onTable={goTable} onSeat={goSeat} onRead={readPair} onLeafTo={toLeaf} onCloseBook={putBack} />
        </div>
        {online && <Company hall={hall} ready={ready} screen={screen === 'walk' && inside && !trip && !sheet && !find ? 'walk' : screen === 'walk' ? 'busy' : screen} area={place_} cup={coffee} />}
        <AnimatePresence>{inside && !sheet && !find && screen !== 'shelf' && screen !== 'cafe' && cafe.cup === 'holding' && <motion.button key="cup" {...fade} className="cup-done link t-ui font-semibold" onClick={() => hall.current?.cafe.finish()}>Finish {cafe.cupOf === 'tea' ? 'Tea' : 'Coffee'}</motion.button>}</AnimatePresence>
        <AnimatePresence>{inside && !sheet && !find && screen !== 'shelf' && screen !== 'cafe' && cafe.plate && cafe.bites > 0 && <motion.button key="plate" {...fade} className={`cup-done link t-ui font-semibold${cafe.cup === 'holding' ? ' below' : ''}`} onClick={() => hall.current?.cafe.bite()}>Take a Bite</motion.button>}</AnimatePresence>
        <AnimatePresence>
          {sheet === 'search' && <SearchPanel key="search" start={query} onClose={() => setSheet(null)} onRead={readFrom} onFind={locate} />}
          {sheet === 'map' && <MapPanel key="map" spot={spot} start={spot.floor} onClose={() => setSheet(null)} onBayPick={goBay} onDept={goDept} onFloor={goFloor} onPlace={goPlace} />}
          {sheet === 'lift' && <LiftPanel key="lift" floor={spot.floor} onClose={() => setSheet(null)} onPick={f => goFloor(f, 'lift')} />}
          {sheet === 'settings' && <Settings key="settings" v={pref} onChange={setPref} onClose={() => setSheet(null)} />}
        </AnimatePresence>

        {/* after the last page */}
        {after && book && <div className="absolute inset-0" onPointerMove={e => { if (e.pointerType === 'mouse') hall.current?.lookAtPointer(e.clientX, e.clientY) }}><Afterword key={book.id} book={book} rect={deskRect} setView={deskView} onComic={backToComic} onShelf={putBack} onNotes={() => setNotes(true)} /></div>}
        <motion.div className="pointer-events-none absolute inset-0" initial={false} animate={{ opacity: dusk ? 1 : 0 }} transition={{ duration: dusk ? 1 : 1.5, ease: dusk ? 'easeIn' : 'easeOut' }} style={{ background: 'radial-gradient(ellipse at 50% 46%, #fff0c4, #f3b257 34%, #9a4a16 72%, #3a1608)' }} aria-hidden="true" />
        <AnimatePresence>{notes && book && <ReadersNotes book={book} onClose={() => setNotes(false)} />}</AnimatePresence>

        <AnimatePresence>{journal && reading && book && <Journal key={journal + book.id} book={book} page={typeof pages === 'string' ? null : single ? (p => p >= 1 && p <= PAGES ? p : null)(side === 'left' ? turned * 2 - 2 : turned * 2 - 1) : pages[0] ?? null} start={journal} onGo={p => stage.current?.toPage(p)} onClose={() => setJournal(null)} />}</AnimatePresence>

        {/* reader */}
        <AnimatePresence>
          {reading && book && (
            <motion.section key="reader" {...fade} transition={{ duration: 0.5, delay: 0.5 }} aria-label={`Reading ${book.title}`} className="pointer-events-none absolute inset-0">
              <div className={`reader-tools absolute top-1 right-1 flex sm:right-3 ${book.scan ? 'over' : 'sm:top-3'} ${bare && !book.scan ? 'opacity-60' : ''}`} hidden={!!journal && !wide} style={wide ? { right: 452 } : beside ? { right: 362 } : undefined}>
                {book.scan && <><button className="link lit pointer-events-auto" aria-label="Zoom out" title="Zoom out" disabled={zoom <= 1} onClick={() => stage.current?.zoomBy(1 / 1.35)}><Icon d={I.minus} /></button><button className="link lit pointer-events-auto" aria-label="Zoom in" title="Zoom in" disabled={zoom >= 4} onClick={() => stage.current?.zoomBy(1.35)}><Icon d={I.plus} /></button>{zoom > 1 && <button className="link lit t-ui pointer-events-auto font-semibold" title="Fit to screen" onClick={() => stage.current?.zoomTo(1)}>Fit</button>}</>}
                <button className="link lit pointer-events-auto" aria-label={bare ? 'Leave fullscreen' : 'Fullscreen'} title={bare ? 'Leave fullscreen' : 'Fullscreen'} onClick={full}><Icon d={bare ? I.unfull : I.full} /></button>
                <button className="link lit t-ui pointer-events-auto flex items-center gap-1.5 font-semibold" aria-label="Close book" title="Close book" onClick={putBack}>{!bare && 'Close book'}<Icon d={I.close} /></button>
              </div>
              {!bare && <div className={`reader-foot absolute inset-x-0 bottom-0 flex items-center justify-center gap-3 pb-[max(1rem,env(safe-area-inset-bottom))] ${zoom > 1 ? 'over-foot' : ''}`} hidden={!!journal && !wide} style={wide ? { right: 440 } : beside ? { right: 350 } : undefined}>
                <button className="link pointer-events-auto" aria-label="Previous page" disabled={!canBack} onClick={() => stage.current?.step(-1)}><Icon d={I.left} /></button>
                <span className="t-ui min-w-[11.5em] text-center tabular-nums">{label}</span>
                <button className="link pointer-events-auto" aria-label="Next page" disabled={!canNext} onClick={() => stage.current?.step(1)}><Icon d={I.right} /></button>
                {online && !copy && !journal && <span className="reader-notes"><button className="link lit t-ui pointer-events-auto flex items-center gap-1.5 font-semibold" title="Add Note" onClick={() => setJournal('new')}><Icon d={PEN} /><span>Add Note</span></button><button className="link lit t-ui pointer-events-auto flex items-center gap-1.5 font-semibold" title="Notes for This Book" onClick={() => setJournal('list')}><Icon d={I.notes} /><span>My notes</span>{(k => k ? <span>{k}</span> : null)(own.filter(n => n.bookId === book.id && (n.title.trim() || n.content.trim())).length)}</button></span>}
              </div>}
              {book.scan && sheets !== 'ready' && <p role="status" className="sheets t-ui lit pointer-events-auto">{sheets === 'loading' ? 'Fetching this page' : <>This page could not be fetched. <button className="link font-semibold" onClick={() => stage.current?.again()}>Try again</button></>}</p>}
              <p className="sr-only" aria-live="polite" lang={book.lang}>{typeof pages === 'string' ? pageText(book, turned === 0 ? 0 : PAGES + 1) : pages.map(p => pageText(book, p)).join(' ')}</p>
            </motion.section>)}
        </AnimatePresence>
      </div>
    </MotionConfig>
  )
}
