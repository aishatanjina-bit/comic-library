import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { PHOTOS, frame, run, which, type Eye, type From, type Heard, type Said } from './scene'

const AT = import.meta.env.BASE_URL + 'arrival/', still = matchMedia('(prefers-reduced-motion: reduce)').matches
/** What the hall tells the photograph on the way in and out. */
export interface Front { /** The photograph can open its doors; without it, the visitor is simply inside. */ live: boolean; /** It could not be shown at all, so there is nothing to wait for. */ flat?: boolean; eye(at: Eye | null, open: number): void }
interface Props { from: From; load: number; ready: boolean; failed: boolean; front: RefObject<Front>; /** The visitor is inside. The outside waits, unseen and without any work, so that leaving need not wait for it. */ away: boolean; /** Standing before the doors. */ onThere: () => void }

/** The outside of the library: seen from its garden first, then from before the steps, where the title stands; its doors open onto the hall. A phone turned on its side gets the other photograph. */
export function Arrival(p: Props) {
  const now = () => which(innerWidth / innerHeight).name, [photo, set] = useState(now), [take, retake] = useState(0), lost = useCallback(() => retake(n => n + 1), [])
  useEffect(() => { const f = () => set(now()); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [])
  return <section aria-label="The Comic Library, seen from its garden" aria-hidden={p.away || undefined} className="absolute inset-0 overflow-hidden" style={{ opacity: p.away ? 0 : 1, visibility: p.away ? 'hidden' : 'visible', transition: p.away ? `opacity ${still ? 0.3 : 0.6}s, visibility 0s ${still ? 0.3 : 0.6}s` : 'none' }}><Outside key={photo + take} photo={photo} {...p} onLost={lost} /></section>
}

function Outside({ photo, from, load, ready, failed, front, onThere, onLost }: Props & { photo: 'wide' | 'tall'; onLost(): void }) {
  const box = useRef<HTMLDivElement>(null), say = useRef<(m: Said) => void>(() => { }), [shown, setShown] = useState(false), [flat, setFlat] = useState(still), [seen, setSeen] = useState(false), cb = useRef({ onThere, from }); cb.current = { onThere, from }
  useEffect(() => {
    const F = front.current; F.live = F.flat = false; if (still) return; const c = document.createElement('canvas'); c.className = 'absolute inset-0 h-full w-full'; box.current!.append(c); let worker: Worker | null = null, off = false
    const heard = (h: Heard) => { if (off) return; if (h.is === 'shown') { F.live = true; setShown(true) } else if (h.is === 'there') cb.current.onThere(); else if (h.is === 'lost') onLost(); else { F.live = false; F.flat = true; setFlat(true); setShown(false) } }
    const size = () => ({ w: innerWidth, h: innerHeight, dpr: Math.min(devicePixelRatio || 1, innerWidth < 900 ? 2 : 1.5) }), start = (canvas: OffscreenCanvas): Said => ({ do: 'start', canvas, photo, from: cb.current.from, pics: new URL(AT, location.href).href, small: photo === 'wide' && Math.max(innerWidth, innerHeight) * devicePixelRatio < 1300, ...size() })
    try {
      if (!('transferControlToOffscreen' in c) || typeof OffscreenCanvas === 'undefined') throw 0
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }); worker.onmessage = e => heard(e.data as Heard); worker.onerror = () => heard({ is: 'failed' }); const w = worker, o = c.transferControlToOffscreen(); w.postMessage(start(o), [o]); say.current = m => w.postMessage(m)
    } catch { const f = run(heard); void f(start(c as unknown as OffscreenCanvas)); say.current = m => { void f(m) } }
    F.eye = (at, open) => say.current({ do: 'eye', at, open })
    const f = () => { say.current({ do: 'size', ...size() }) }; addEventListener('resize', f)
    return () => { off = true; F.live = false; F.eye = () => { }; removeEventListener('resize', f); say.current({ do: 'stop' }); say.current = () => { }; setTimeout(() => worker?.terminate(), 50); c.remove() }
  }, [photo, front, onLost])
  // first the whole view, for a moment, even when everything is quick
  useEffect(() => { if (!seen && (shown || flat)) { const a = setTimeout(() => setSeen(true), from === 'garden' ? 1700 : 0); return () => clearTimeout(a) } }, [shown, flat, seen, from])
  useEffect(() => { if (failed || (flat && ready && seen)) return cb.current.onThere(); if (ready && seen) say.current({ do: 'go' }) }, [ready, seen, flat, failed])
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
