import { useEffect, useRef } from 'react'
import type { Book } from '../data/books'
import { drawSide } from '../art/pages'
import { need } from '../art/paintings'
/* The picture is fetched, the lettering is set here. Covers wait until they are on screen and take turns. */
const done = new Map<string, HTMLCanvasElement>(), queue: (() => void)[] = []; let busy = false
const pump = () => { const f = queue.shift(); if (!f) { busy = false; return } f(); setTimeout(pump, 6) }
export function Cover({ b, className = 'cover-art' }: { b: Book; className?: string }) {
  const r = useRef<HTMLCanvasElement>(null)
  useEffect(() => { const c = r.current!; let off = false; const paint = () => { if (off) return; let a = done.get(b.id); if (!a) { a = drawSide(b, 0, 0.34); done.set(b.id, a) } c.width = a.width; c.height = a.height; c.getContext('2d')!.drawImage(a, 0, 0); c.dataset.ready = '1' }; delete c.dataset.ready; if (done.has(b.id)) { paint(); return } const o = new IntersectionObserver(l => { if (l.some(e => e.isIntersecting)) { o.disconnect(); void need([b.id]).then(() => { queue.push(paint); if (!busy) { busy = true; pump() } }) } }, { rootMargin: '160px' }); o.observe(c); return () => { off = true; o.disconnect() } }, [b])
  return <canvas ref={r} className={className} role="img" aria-label={`Cover of ${b.title}`} width={340} height={476} />
}
