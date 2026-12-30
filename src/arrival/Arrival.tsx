import { useEffect, useRef, useState, type RefObject } from 'react'
import { motion } from 'framer-motion'
import { PHOTOS, frame, run, which, type Doorway, type From, type Heard, type Said } from './scene'

const AT = import.meta.env.BASE_URL + 'arrival/', still = matchMedia('(prefers-reduced-motion: reduce)').matches
/** What the hall tells the photograph on the way in and out. */
export interface Front { /** The photograph can open its doors; without it, the visitor is simply inside. */ live: boolean; door(at: Doorway | null, open: number): void }
interface Props { from: From; load: number; ready: boolean; failed: boolean; doorway: () => Doorway | null; front: RefObject<Front>; /** Standing before the doors. */ onThere: () => void }

/** The outside of the library: seen from its garden first, then from before the steps, where the title stands; its doors open onto the hall. A phone turned on its side gets the other photograph. */
export function Arrival(p: Props) {
  const now = () => which(innerWidth / innerHeight).name, [photo, set] = useState(now)
  useEffect(() => { const f = () => set(now()); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [])
  return <motion.section aria-label="The Comic Library, seen from its garden" className="absolute inset-0 overflow-hidden" exit={{ opacity: 0, transition: { duration: still ? 0.3 : 0.6 } }}><Outside key={photo} photo={photo} {...p} /></motion.section>
}

function Outside({ photo, from, load, ready, failed, doorway, front, onThere }: Props & { photo: 'wide' | 'tall' }) {
  const box = useRef<HTMLDivElement>(null), say = useRef<(m: Said) => void>(() => { }), [shown, setShown] = useState(false), [flat, setFlat] = useState(still), [seen, setSeen] = useState(false), cb = useRef({ doorway, onThere, from }); cb.current = { doorway, onThere, from }
  useEffect(() => {
    const F = front.current; F.live = false; if (still) return; const c = document.createElement('canvas'); c.className = 'absolute inset-0 h-full w-full'; box.current!.append(c); let worker: Worker | null = null, off = false
    const heard = (h: Heard) => { if (off) return; if (h.is === 'shown') { F.live = true; setShown(true) } else if (h.is === 'there') cb.current.onThere(); else { F.live = false; setFlat(true); setShown(false) } }
    const size = () => ({ w: innerWidth, h: innerHeight, dpr: Math.min(devicePixelRatio || 1, innerWidth < 900 ? 2 : 1.5) }), start = (canvas: OffscreenCanvas): Said => ({ do: 'start', canvas, photo, from: cb.current.from, pics: new URL(AT, location.href).href, small: photo === 'wide' && Math.max(innerWidth, innerHeight) * devicePixelRatio < 1300, ...size() })
    try {
      if (!('transferControlToOffscreen' in c) || typeof OffscreenCanvas === 'undefined') throw 0
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }); worker.onmessage = e => heard(e.data as Heard); worker.onerror = () => heard({ is: 'failed' }); const w = worker, o = c.transferControlToOffscreen(); w.postMessage(start(o), [o]); say.current = m => w.postMessage(m)
    } catch { const f = run(heard); void f(start(c as unknown as OffscreenCanvas)); say.current = m => { void f(m) } }
    F.door = (at, open) => say.current({ do: 'door', at, open })
    const f = () => { say.current({ do: 'size', ...size() }); setTimeout(() => say.current({ do: 'end', end: cb.current.doorway() }), 120) }; addEventListener('resize', f)
    return () => { off = true; F.live = false; F.door = () => { }; removeEventListener('resize', f); say.current({ do: 'stop' }); say.current = () => { }; setTimeout(() => worker?.terminate(), 50); c.remove() }
  }, [photo, front])
  // first the whole view, for a moment, even when everything is quick
  useEffect(() => { if (!seen && (shown || flat)) { const a = setTimeout(() => setSeen(true), from === 'garden' ? 1700 : 0); return () => clearTimeout(a) } }, [shown, flat, seen, from])
  useEffect(() => { if (failed || (flat && ready && seen)) return cb.current.onThere(); if (!ready) return; say.current({ do: 'end', end: cb.current.doorway() }); if (seen) say.current({ do: 'go' }) }, [ready, seen, flat, failed])
  const [, again] = useState(0); useEffect(() => { const f = () => again(n => n + 1); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [])
  const p = PHOTOS[photo], v = frame(p, innerWidth, innerHeight), [gone, setGone] = useState(from !== 'garden')
  useEffect(() => { if (flat) setGone(false); else if (shown) { const a = setTimeout(() => setGone(true), 800); return () => clearTimeout(a) } }, [flat, shown])
  return <>
    {!gone && <img src={`${AT}${photo}-first.webp`} width={p.w} height={p.h} alt="A limestone library with columns, arched windows full of books and dark walnut doors, at the end of a stone path between trees, benches and lamps" className="absolute max-w-none" style={{ left: v.ox, top: v.oy, width: p.w * v.s, height: p.h * v.s }} fetchPriority="high" draggable={false} />}
    <div ref={box} className="absolute inset-0" style={{ opacity: shown ? 1 : 0, transition: from === 'inside' ? 'none' : 'opacity .7s' }} />
    {from === 'garden' && <div className="arrival-foot">
      <p className="t-ui m-0 tabular-nums" role="status" style={{ opacity: ready ? 0 : 1, transition: 'opacity .6s' }}>{`Opening the library, ${Math.round(load * 100)}%`}</p>
      {ready && !flat && <button className="link t-ui" onClick={() => { say.current({ do: 'go' }); say.current({ do: 'hurry' }) }}>Go to the entrance</button>}
    </div>}
  </>
}
