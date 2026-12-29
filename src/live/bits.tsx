import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, animate, motion } from 'framer-motion'
import { drawSide, needSide, type Side } from '../art/pages'
import { need } from '../art/paintings'
import { leavesOf, pagesOf, type Book } from '../data/books'
import { AVATARS, type Reaction, type Slip } from './types'
import { base } from './person'
import { react, say, useLive } from './store'

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const Portrait = ({ avatar, w = 96, h = 120, className = '' }: { avatar: number; w?: number; h?: number; className?: string }) => <img src={`${base()}${avatar}-face.jpg`} width={w} height={h} alt={AVATARS[avatar] ?? AVATARS[0]} className={className} draggable={false} />

/* ---------- the open comic visitors watch ---------- */
const cache = new Map<string, HTMLCanvasElement>()
function art(b: Book, s: Side) { if (b.scan) return drawSide(b, s, 1); const k = b.id + s; let c = cache.get(k); if (!c) { c = drawSide(b, s, 0.8); if (cache.size > 26) cache.delete(cache.keys().next().value!); cache.set(k, c) } return c }
const inner = (b: Book, n: number): Side => n > pagesOf(b) ? 'in' : n, L = (b: Book, n: number): Side | null => n <= 0 ? null : n === 1 ? 'in' : n >= leavesOf(b) ? 'back' : inner(b, (n - 1) * 2), R = (b: Book, n: number): Side | null => n <= 0 ? 0 : n >= leavesOf(b) ? null : n === leavesOf(b) - 1 ? 'in' : inner(b, n * 2 - 1)
function Page({ book, side, cls }: { book: Book; side: Side | null; cls: string }) {
  const r = useRef<HTMLCanvasElement>(null); useEffect(() => { if (side === null) return; let on = true; const go = () => { if (!on) return; const a = art(book, side), c = r.current!; c.width = a.width; c.height = a.height; c.getContext('2d')!.drawImage(a, 0, 0) }; if (side === 0) void need([book.id], 2500).then(go); else void needSide(book, side).then(go); return () => { on = false } }, [book, side])
  return <canvas ref={r} className={`pg ${cls}`} style={{ visibility: side === null ? 'hidden' : 'visible' }} aria-hidden="true" />
}
/** A two-page spread that turns whenever the reader turns. */
export function Spread({ book, turned }: { book: Book; turned: number }) {
  const [v, set] = useState({ a: turned, b: turned }), leaf = useRef<HTMLDivElement>(null)
  useEffect(() => { set(o => o.b === turned ? o : { a: o.b, b: turned }) }, [turned])
  const on = v.a !== v.b, fwd = v.b > v.a
  useEffect(() => { if (!on) return; if (calm()) { set({ a: v.b, b: v.b }); return } const c = animate(leaf.current!, { rotateY: fwd ? [0, -180] : [-180, 0] }, { duration: 1.05, ease: [0.5, 0.05, 0.3, 1] }); let live = true; void c.then(() => { if (live) set(o => o.b === v.b ? { a: v.b, b: v.b } : o) }); return () => { live = false; c.stop() } }, [v.a, v.b])
  return <div className="spread" key={book.id} style={book.scan && { height: `calc(var(--pw) * ${book.scan.page})` }}>
    <Page book={book} side={on && fwd ? L(book, v.a) : L(book, v.b)} cls="pg-l" /><Page book={book} side={on && !fwd ? R(book, v.a) : R(book, v.b)} cls="pg-r" />
    {on && <div ref={leaf} className="leaf" style={{ transform: `rotateY(${fwd ? 0 : -180}deg)` }}><Page book={book} side={fwd ? R(book, v.a) : R(book, v.b)} cls="pg-r leaf-f" /><Page book={book} side={fwd ? L(book, v.b) : L(book, v.a)} cls="pg-l leaf-b" /></div>}
  </div>
}

/* ---------- reactions ---------- */
const ICON: Record<Reaction, { label: string; d: string; fill?: boolean }> = {
  heart: { label: 'Love it', fill: true, d: 'M12 20C5 15 3 11.500 3 8.500 3 6 5 4 7.400 4 9.300 4 11 5 12 6.800 13 5 14.700 4 16.600 4 19 4 21 6 21 8.500 21 11.500 19 15 12 20Z' },
  star: { label: 'Wonderful', fill: true, d: 'M12 3L14.600 9 21 9.600 16.200 13.900 17.600 20.300 12 17 6.400 20.300 7.800 13.900 3 9.600 9.400 9Z' },
  laugh: { label: 'Funny', d: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M8 10c.300-1 1.700-1 2 0M14 10c.300-1 1.700-1 2 0M7.500 13.500h9c-.600 5-8.400 5-9 0Z' },
  gasp: { label: 'Oh!', d: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M9 9.500v.600M15 9.500v.600M12 13.500a2 2.500 0 1 0 0 4 2 2.500 0 0 0 0-4' },
}
export const REACTIONS: Reaction[] = ['heart', 'star', 'laugh', 'gasp']
export const Glyph = ({ r, s = 24 }: { r: Reaction; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill={ICON[r].fill ? '#e0ab4c' : 'none'} stroke="#f3ead8" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON[r].d} /></svg>
export const Reactions = () => <div role="group" aria-label="React" className="flex justify-center">{(Object.keys(ICON) as Reaction[]).map(r => <button key={r} className="react" aria-label={ICON[r].label} title={ICON[r].label} onClick={() => react(r)}><Glyph r={r} /></button>)}</div>
export function Bursts() {
  const { bursts } = useLive()
  return <div className="pointer-events-none absolute inset-x-0 bottom-0 h-0" aria-hidden="true"><AnimatePresence>{bursts.map(b => <motion.div key={b.id} className="absolute bottom-20" style={{ left: `${36 + b.x * 28}%` }} initial={{ opacity: 0, y: 0, scale: 0.5 }} animate={{ opacity: [0, 1, 1, 0], y: -innerHeight * 0.5, x: [0, (b.x - 0.5) * 70, (0.5 - b.x) * 50], scale: 1.25 }} transition={{ duration: 2.5, ease: 'easeOut' }}><Glyph r={b.r} s={32} /></motion.div>)}</AnimatePresence></div>
}

/* ---------- notes passed across the table ---------- */
const tilt = (id: string) => ((id.charCodeAt(id.length - 1) * 7) % 5 - 2) * 0.7
export function Slips({ open, from, max = 4 }: { open: boolean; from: string; max?: number }) {
  const { slips, note } = useLive(), [t, setT] = useState(''), shown: Slip[] = slips.slice(-max)
  return <section aria-label="Notes passed around the table" className="slips">
    <div role="log" aria-live="polite" className="flex flex-col items-start gap-2"><AnimatePresence initial={false} mode="popLayout">{open && shown.map(s => <motion.p layout key={s.id} className={`slip ${s.me ? 'slip-me' : ''}`} initial={{ opacity: 0, x: s.me ? -30 : 50, rotate: tilt(s.id) * 3 }} animate={{ opacity: 1, x: 0, rotate: tilt(s.id) }} exit={{ opacity: 0, transition: { duration: 0.25 } }} transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1] }}><b>{s.from}{s.host ? ', reading' : ''}</b><span>{s.text}</span></motion.p>)}</AnimatePresence></div>
    {open ? <form className="slip-form" onSubmit={e => { e.preventDefault(); void say(t, from); setT('') }}><label className="sr-only" htmlFor="slip-in">Pass a note</label><input id="slip-in" value={t} maxLength={140} placeholder="A note for the whole table" autoComplete="off" onChange={e => setT(e.target.value)} /><button className="quill-link" disabled={!t.trim()}>Pass</button></form> : <p className="t-ui m-0 text-[#cdc4b4]">Notes are put away for this reading.</p>}
    {note && <p role="status" className="t-ui m-0 mt-1 max-w-[30ch]">{note}</p>}
  </section>
}
export const Live = ({ paused }: { paused?: boolean }) => <span className={`live ${paused ? 'live-off' : ''}`}><i />{paused ? 'Paused' : 'Live'}</span>
export const Watching = ({ n }: { n: number }) => <span className="inline-flex items-center gap-1 tabular-nums"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M2.500 12C5 7.500 8.300 5.500 12 5.500S19 7.500 21.500 12C19 16.500 15.700 18.500 12 18.500S5 16.500 2.500 12Z" /><circle cx="12" cy="12" r="2.800" /></svg>{n}<span className="sr-only"> watching</span></span>
/** An oval keepsake frame for video, in place of a call window. */
export function Cameo({ stream, avatar, caption, camera = true }: { stream?: MediaStream | null; avatar: number; caption: string; camera?: boolean }) {
  const v = useRef<HTMLVideoElement>(null); useEffect(() => { if (v.current) v.current.srcObject = stream ?? null }, [stream, camera])
  return <figure className="cameo"><div className="cameo-frame">{stream && camera && stream.getVideoTracks().length ? <video ref={v} autoPlay muted playsInline aria-label="Your camera preview" /> : <Portrait avatar={avatar} w={132} h={164} className="cameo-sway" />}</div><figcaption>{caption}</figcaption></figure>
}
