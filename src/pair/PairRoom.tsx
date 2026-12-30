import { useCallback, useEffect, useRef } from 'react'
import { BOOKS, leavesOf, type Book } from '../data/books'
import { beSeated, change, live, useLive } from '../live/store'
import { arrived, turnTo, unaskPair, usePair } from './store'
/* Two people, one comic. Takes me to my seat after a yes, opens the comic, and keeps both of us on the same page. */
interface Props { screen: string; table: number; phase: string; ready: boolean; book: Book | null; turned: number; calm: boolean; /** The sofa or window seat I am in. */ sitting: number | null; onTable(i: number): void; onSeat(i: number): void; onRead(b: Book): void; onLeafTo(n: number): void; onCloseBook(): void }
const bookOf = (id: string) => BOOKS.find(b => b.id === id) ?? null
export function PairRoom({ screen, table, phase, ready, book, turned, calm, sitting, onTable, onSeat, onRead, onLeafTo, onCloseBook }: Props) {
  const P = usePair(), L = useLive(), { pair, go } = P, reading = phase === 'reading', here = !!L.mine && screen === 'table' || sitting !== null
  /* the seat that was held for me */
  useEffect(() => {
    if (!go || !pair || !ready || screen === 'gate' || screen === 'entering') return; if (phase !== 'shelf') { if (phase !== 'leaving') onCloseBook(); return }
    if (go.kind === 'solo') { onSeat(go.n); return arrived() } if (go.kind !== 'round') return arrived()
    if (screen !== 'table' || table !== go.n) return onTable(go.n); if (!live().mine) beSeated(go.session, go.n, go.chair, pair.comic || BOOKS[0].id, pair.other); arrived()
  }, [go, pair, ready, screen, table, phase, onTable, onSeat, onCloseBook])
  /* one comic: theirs when they choose, mine when I do */
  const told = useRef(''), opened = useRef(''), key = pair ? pair.id + ' ' + pair.comic : ''
  useEffect(() => {
    if (!pair) { told.current = ''; return } if (go || !here || !ready) return
    if (reading && book) { if (book.id === pair.comic || told.current === key) { if (book.id !== pair.comic) turnTo(0, book.id); told.current = key; return } told.current = key; const b = bookOf(pair.comic); if (b) onRead(b); else turnTo(Math.max(turned, 0), book.id); return }
    if (phase !== 'shelf' || told.current === key && opened.current === pair.id) return; told.current = key; const b = bookOf(pair.comic); if (opened.current !== pair.id && b) { const t = setTimeout(() => { opened.current = pair.id; onRead(b) }, 900); return () => clearTimeout(t) }
  }, [key, book?.id, reading, phase, here, ready, !!go]) // eslint-disable-line
  useEffect(() => { const m = live().mine; if (pair?.comic && m && m.book !== pair.comic) change({ book: pair.comic, turned: 0 }) }, [pair?.comic, !!L.mine]) // eslint-disable-line
  /* one page: whoever turns, turns for both */
  const same = !!pair && here && reading && book?.id === pair.comic, page = useRef(0); page.current = pair?.turned ?? 0
  const now = useRef(turned), wait = useRef(false), target = useRef(-1), settled = useRef(false), timer = useRef(0); now.current = turned
  /** Leaf to where the other one is: at once, or when the comic has had time to open. */
  const goTo = useCallback((ms: number) => {
    clearTimeout(timer.current); target.current = -1; wait.current = ms > 0
    const f = () => { wait.current = false; const t = ms ? Math.max(1, page.current) : page.current; if (now.current === t) { settled.current = true; return } settled.current = false; target.current = t; onLeafTo(t); timer.current = window.setTimeout(() => { target.current = -1; settled.current = true }, 6000) }; if (ms) timer.current = window.setTimeout(f, ms); else f()
  }, [onLeafTo])
  useEffect(() => { clearTimeout(timer.current); target.current = -1; wait.current = false; settled.current = false; if (same) goTo(now.current > 1 ? 0 : calm ? 350 : 2300) }, [same]) // eslint-disable-line
  useEffect(() => {
    if (!same) return
    if (wait.current) { if (turned <= 1) return; clearTimeout(timer.current); wait.current = false; settled.current = true } // leafed on before the comic had found the place
    if (target.current >= 0) { if (turned === target.current) { target.current = -1; clearTimeout(timer.current); settled.current = true } return }
    if (settled.current && turned !== page.current) turnTo(turned)
  }, [turned]) // eslint-disable-line
  useEffect(() => { if (same && !pair!.mine && !wait.current && pair!.turned !== now.current) goTo(0) }, [pair?.version, pair?.mine]) // eslint-disable-line
  return <>
    {screen === 'walk' && P.sent && ready && phase === 'shelf' ? <p role="status" className="order-done t-ui">Waiting for {P.sent.who.name} to say yes. <button className="link t-ui font-semibold" onClick={unaskPair}>Take it back</button></p>
      : P.note && phase !== 'after' && screen !== 'gate' && screen !== 'entering' && <p role="status" className="order-done t-ui">{P.note}</p>}
  </>
}
