import { forwardRef, useEffect, useId, useImperativeHandle, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import { motion } from 'framer-motion'
import { paperGrain } from '../art/pages'
import { rng } from '../art/kit'
import { InkField } from './ink'

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/* ---------- the pen ---------- */
export class PenCtl {
  x = 0; y = 0; lift = 1; pen: HTMLElement | null = null; shade: HTMLElement | null = null; svgAngle = 38
  to(x: number, y: number, lift: number) { this.x = x; this.y = y; this.lift = lift; if (this.pen) this.pen.style.transform = `translate3d(${x}px,${y - lift * 5}px,0) rotate(${this.svgAngle - lift * 2.5}deg)`; if (this.shade) { this.shade.style.transform = `translate3d(${x + 5 + lift * 9}px,${y + 3 + lift * 7}px,0) rotate(${this.svgAngle + 9}deg)`; this.shade.style.opacity = String(0.5 - Math.min(0.28, lift * 0.14)) } }
}
export function Pen({ ctl }: { ctl: PenCtl }) {
  const id = useId()
  return <>
    <div ref={e => { ctl.shade = e }} className="pen pen-shade" aria-hidden="true"><svg viewBox="-20 -340 40 344"><path d="M0 0L-7-34-11-60-14-110-13-250-9-326Q0-338 9-326L13-250 14-110 11-60 7-34Z" /></svg></div>
    <div ref={e => { ctl.pen = e }} className="pen" aria-hidden="true">
      <svg viewBox="-20 -340 40 344">
        <defs>
          <linearGradient id={id + 'b'}><stop offset="0" stopColor="#2c0610" /><stop offset=".22" stopColor="#8f2234" /><stop offset=".34" stopColor="#e8909a" /><stop offset=".42" stopColor="#8a1c2e" /><stop offset=".78" stopColor="#4c0d1a" /><stop offset="1" stopColor="#1e040a" /></linearGradient>
          <linearGradient id={id + 'g'}><stop offset="0" stopColor="#6e4715" /><stop offset=".3" stopColor="#ffe9ac" /><stop offset=".5" stopColor="#d9a441" /><stop offset="1" stopColor="#6a4210" /></linearGradient>
          <linearGradient id={id + 'k'}><stop offset="0" stopColor="#0d0908" /><stop offset=".3" stopColor="#6a5c56" /><stop offset=".45" stopColor="#221917" /><stop offset="1" stopColor="#0a0605" /></linearGradient>
        </defs>
        <path d="M0 0C-2-9-8-22-8-38L-7-48H7L8-38C8-22 2-9 0 0Z" fill={`url(#${id}g)`} /><path d="M0-2V-27" stroke="#4a2c0a" strokeWidth=".9" /><circle cy="-28.5" r="1.9" fill="#3a2008" />
        <path d="M-8-46H8L11-92H-11Z" fill={`url(#${id}k)`} /><path d="M-11.6-92H11.6L12-101H-12Z" fill={`url(#${id}g)`} />
        <path d="M-12-101H12Q14.5-180 13.5-250H-13.5Q-14.5-180-12-101Z" fill={`url(#${id}b)`} /><path d="M-13.8-250H13.8V-256H-13.8ZM-13.8-259H13.8V-262H-13.8Z" fill={`url(#${id}g)`} />
        <path d="M-13.4-262H13.4L10-322Q0-331-10-322Z" fill={`url(#${id}b)`} /><path d="M-10-322Q0-331 10-322L8-330Q0-338-8-330Z" fill={`url(#${id}g)`} />
      </svg>
    </div>
  </>
}

/* ---------- handwriting field ---------- */
export interface InkHandle { field: HTMLTextAreaElement; ink: InkField; offset(sheet: HTMLElement): { x: number; y: number } }
export const Ink = forwardRef<InkHandle, { id: string; label: string; value: string; onChange(v: string): void; max: number; single?: boolean; hint?: string; ready: boolean; sheet: RefObject<HTMLDivElement | null>; pen: PenCtl; onFocusChange?(f: boolean): void; describedBy?: string }>(function Ink({ id, label, value, onChange, max, single, hint, ready, sheet, pen, onFocusChange, describedBy }, ref) {
  const box = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null), mirror = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), ink = useRef<InkField>(null!), first = useRef(true)
  const offset = (s: HTMLElement) => { let x = 0, y = 0, e: HTMLElement | null = box.current; while (e && e !== s) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent as HTMLElement | null } return { x, y } }
  useEffect(() => { const k = new InkField(box.current!, field.current!, mirror.current!, cv.current!, n => { const s = sheet.current; if (!s) return; const o = offset(s); pen.to(o.x + n.x, o.y + n.y, n.lift) }, calm()); ink.current = k; return () => k.dispose() }, [])
  useEffect(() => { ink.current.set(value, first.current); first.current = false }, [value])
  useEffect(() => { if (ready) ink.current.set(value, true) }, [ready])
  useImperativeHandle(ref, () => ({ get field() { return field.current! }, get ink() { return ink.current }, offset }))
  return <div ref={box} className={`ink ${single ? 'ink-title' : 'ink-body'}`}>
    <div ref={mirror} className="ink-type ink-mirror" aria-hidden="true" />
    {hint && !value && <span className="ink-hint" aria-hidden="true">{hint}</span>}
    <canvas ref={cv} aria-hidden="true" />
    <textarea ref={field} id={id} aria-label={label} aria-describedby={describedBy} className="ink-type" rows={1} value={value} maxLength={max} spellCheck autoComplete="off"
      onChange={e => onChange(single ? e.target.value.replace(/\n/g, ' ') : e.target.value)}
      onKeyDown={e => { if (single && e.key === 'Enter') { e.preventDefault(); (sheet.current?.querySelector('.ink-body textarea') as HTMLElement | null)?.focus() } }}
      onSelect={() => ink.current?.wake()}
      onFocus={() => { const s = sheet.current; if (s) { const o = offset(s); ink.current.pick(pen.x - o.x, pen.y - o.y) } ink.current.focused = true; ink.current.wake(); onFocusChange?.(true) }}
      onBlur={() => { ink.current.focused = false; onFocusChange?.(false) }} />
  </div>
})

/* ---------- paper ---------- */
let grain = ''
function edge() { const r = rng(44), p: string[] = [], n = 26, j = () => (r() ** 2 * 2.6).toFixed(1); for (let i = 0; i < n; i++) p.push(`${i / n * 100}% ${j()}px`); for (let i = 0; i < n; i++) p.push(`calc(100% - ${j()}px) ${i / n * 100}%`); for (let i = 0; i < n; i++) p.push(`${100 - i / n * 100}% calc(100% - ${j()}px)`); for (let i = 0; i < n; i++) p.push(`${j()}px ${100 - i / n * 100}%`); return `polygon(${p.join(',')})` }
export function PaperBack() {
  const style = useMemo(() => { if (!grain) grain = paperGrain().toDataURL('image/jpeg', 0.8); return { clipPath: edge(), backgroundImage: `radial-gradient(ellipse at 42% 36%, rgba(255,250,232,.55), rgba(255,244,214,0) 46%, rgba(146,92,38,.34) 118%), url(${grain})` } }, [])
  return <><div className="sheet-shadow" aria-hidden="true" /><div className="sheet-back" style={style} aria-hidden="true" /></>
}

/* ---------- stars ---------- */
const STAR = 'M12.2 2.4C13.4 5.2 14.2 7.1 15 9.1 17.6 9.2 19.9 9.4 22.3 9.8 20.4 11.7 18.7 13.1 16.9 14.6 17.4 17 18.1 19.2 18.6 21.7 16.3 20.5 14.2 19.2 12 17.8 9.9 19.3 7.8 20.6 5.5 21.8 6 19.3 6.6 17 7.2 14.7 5.3 13.1 3.5 11.6 1.7 9.9 4.2 9.5 6.5 9.3 9 9.2 9.9 7 10.9 4.9 12.2 2.4Z'
export function Stars({ n, size = 18 }: { n: number; size?: number }) { return n ? <span role="img" aria-label={`${n} out of 5 stars`} className="inline-flex gap-0.5 align-middle">{[1, 2, 3, 4, 5].map(i => <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} fill={i <= n ? '#c08a2c' : 'none'} stroke={i <= n ? '#7a4d12' : '#8a6a48'} strokeWidth="1.2" strokeLinejoin="round" /></svg>)}</span> : null }
export function StarInput({ value, onChange }: { value: number; onChange(n: number): void }) {
  return <fieldset className="stars"><legend className="sr-only">Your rating, 1 to 5 stars</legend>
    {[1, 2, 3, 4, 5].map(i => <label key={i} title={`${i} ${i > 1 ? 'stars' : 'star'}`}><input type="radio" name="stars" value={i} checked={value === i} onChange={() => onChange(i)} aria-label={`${i} ${i > 1 ? 'stars' : 'star'}`} />
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} fill="none" stroke="#5a3a24" strokeWidth="1.1" strokeLinejoin="round" opacity=".7" />
        <motion.path d={STAR} fill="#c8932f" stroke="#7a4d12" strokeWidth="1.3" strokeLinejoin="round" initial={false} animate={{ pathLength: i <= value ? 1 : 0, fillOpacity: i <= value ? 0.92 : 0, opacity: i <= value ? 1 : 0 }} transition={{ duration: 0.42, delay: i <= value ? (i - 1) * 0.07 : 0, ease: 'easeOut' }} /></svg></label>)}
  </fieldset>
}

/* ---------- sealing wax ---------- */
const BLOB = 'M60 4C74 2 86 9 96 17 107 25 117 38 116 53 118 68 113 82 103 93 94 105 80 115 65 115 49 118 34 113 23 103 11 94 3 80 4 64 2 48 8 33 19 22 30 11 45 5 60 4Z'
export function Wax({ children, emblem = true }: { children?: ReactNode; emblem?: boolean }) {
  const id = useId()
  return <svg viewBox="0 0 120 120" className="wax" aria-hidden="true">
    <defs><radialGradient id={id + 'w'} cx=".36" cy=".28" r=".85"><stop offset="0" stopColor="#c23b48" /><stop offset=".42" stopColor="#8e1b2a" /><stop offset="1" stopColor="#4a0a14" /></radialGradient><radialGradient id={id + 'i'} cx=".6" cy=".7" r=".8"><stop offset="0" stopColor="#a02635" /><stop offset="1" stopColor="#64101c" /></radialGradient></defs>
    <path d={BLOB} fill={`url(#${id}w)`} /><path d="M20 34C30 18 46 11 62 11 74 11 84 15 92 21" fill="none" stroke="#f3a9a4" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round" />
    {emblem && <g className="wax-press"><circle cx="60" cy="60" r="41" fill={`url(#${id}i)`} /><path d="M29 87A41 41 0 0 0 91 87" fill="none" stroke="#e98a86" strokeOpacity=".5" strokeWidth="1.6" /><path d="M31 31A41 41 0 0 1 89 31" fill="none" stroke="#2c040b" strokeOpacity=".7" strokeWidth="2.4" />{children ?? <g fill="none" strokeLinecap="round" strokeLinejoin="round"><g stroke="#38060f" strokeWidth="3.4" transform="translate(1.2 1.8)"><path d="M60 46C52 39 42 39 35 42V75C42 72 52 72 60 79 68 72 78 72 85 75V42C78 39 68 39 60 46V79" /></g><path stroke="#eda39c" strokeWidth="2.6" d="M60 46C52 39 42 39 35 42V75C42 72 52 72 60 79 68 72 78 72 85 75V42C78 39 68 39 60 46V79" /></g>}</g>}
  </svg>
}
