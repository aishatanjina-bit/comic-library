import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { PHOTOS, frame, run, type Doorway, type Heard, type Said } from './scene'

const AT = import.meta.env.BASE_URL + 'arrival/', still = matchMedia('(prefers-reduced-motion: reduce)').matches
const which = () => innerWidth / innerHeight <= 0.9 ? 'tall' as const : 'wide' as const
/** The first screen: the library from its garden. When the rooms are ready you walk up the path, and the doors in the photograph become the doors of the entrance. */
export function Arrival({ load, ready, failed, doorway, wake, onDone }: { load: number; ready: boolean; failed: boolean; doorway: () => Doorway | null; /** The entrance is about to be seen. */ wake: () => void; onDone: () => void }) {
  const [photo] = useState(which), box = useRef<HTMLDivElement>(null), say = useRef<(m: Said) => void>(() => { }), [shown, setShown] = useState(false), [flat, setFlat] = useState(still), [seen, setSeen] = useState(false), [there, setThere] = useState(false), cb = useRef({ doorway, wake, onDone }); cb.current = { doorway, wake, onDone }
  useEffect(() => {
    if (still) return; const c = document.createElement('canvas'); c.className = 'absolute inset-0 h-full w-full'; box.current!.append(c); let worker: Worker | null = null, off = false
    const heard = (h: Heard) => { if (off) return; if (h.is === 'shown') setShown(true); else if (h.is === 'near') cb.current.wake(); else if (h.is === 'there') setThere(true); else { setFlat(true); setShown(false) } }
    const size = () => ({ w: innerWidth, h: innerHeight, dpr: Math.min(devicePixelRatio || 1, innerWidth < 900 ? 2 : 1.5) }), start = (canvas: OffscreenCanvas): Said => ({ do: 'start', canvas, photo, from: new URL(AT, location.href).href, small: photo === 'wide' && Math.max(innerWidth, innerHeight) * devicePixelRatio < 1300, ...size() })
    try {
      if (!('transferControlToOffscreen' in c) || typeof OffscreenCanvas === 'undefined') throw 0
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }); worker.onmessage = e => heard(e.data as Heard); worker.onerror = () => heard({ is: 'failed' }); const w = worker, o = c.transferControlToOffscreen(); w.postMessage(start(o), [o]); say.current = m => w.postMessage(m)
    } catch { const f = run(heard); void f(start(c as unknown as OffscreenCanvas)); say.current = m => { void f(m) } }
    const f = () => { say.current({ do: 'size', ...size() }); setTimeout(() => say.current({ do: 'end', end: cb.current.doorway() }), 120) }; addEventListener('resize', f)
    return () => { off = true; removeEventListener('resize', f); say.current({ do: 'stop' }); say.current = () => { }; setTimeout(() => worker?.terminate(), 50); c.remove() }
  }, [photo])
  // first the whole view, for a moment, even when everything is quick
  useEffect(() => { if (!seen && (shown || flat)) { const a = setTimeout(() => setSeen(true), 1700); return () => clearTimeout(a) } }, [shown, flat, seen])
  useEffect(() => { if (failed) return cb.current.onDone(); if (!ready || !seen) return; if (flat) { cb.current.wake(); const a = setTimeout(() => cb.current.onDone(), 300); return () => clearTimeout(a) } say.current({ do: 'go', end: cb.current.doorway() }) }, [ready, seen, flat, failed])
  useEffect(() => { if (there) cb.current.onDone() }, [there])
  const [, again] = useState(0); useEffect(() => { const f = () => again(n => n + 1); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [])
  const p = PHOTOS[photo], v = frame(p, innerWidth, innerHeight)
  return (
    <motion.section key="arrival" aria-label="The Comic Library, seen from its garden" className="absolute inset-0 z-30 overflow-hidden bg-ink" exit={{ opacity: 0, transition: { duration: 1.5, ease: [0.45, 0, 0.55, 1] } }}>
      <img src={`${AT}${photo}-first.webp`} width={p.w} height={p.h} alt="A limestone library with columns, arched windows full of books and dark walnut doors, at the end of a stone path between trees, benches and lamps" className="absolute max-w-none" style={{ left: v.ox, top: v.oy, width: p.w * v.s, height: p.h * v.s }} fetchPriority="high" draggable={false} />
      <div ref={box} className="absolute inset-0 transition-opacity duration-700" style={{ opacity: shown ? 1 : 0 }} />
      <div className="arrival-foot">
        <p className="t-ui m-0 tabular-nums" role="status" style={{ opacity: ready ? 0 : 1, transition: 'opacity .6s' }}>{`Opening the library, ${Math.round(load * 100)}%`}</p>
        {ready && !there && <button className="link t-ui" onClick={() => { cb.current.wake(); setTimeout(() => cb.current.onDone(), 60) }}>Go to the entrance</button>}
      </div>
    </motion.section>)
}
