import { rng } from '../art/kit'
/* Handwriting. The real <textarea> stays on top with invisible text. A hidden mirror with
   identical type gives the exact place of every character; this class inks them one by one
   and reports where the nib is, taken from the ink of the letter being formed. */
export interface Nib { x: number; y: number; lift: number; writing: boolean }
interface Unit { s: string; at: number; x: number; top: number; w: number; h: number; p: number; wet: number }
interface Run { text: string; a: number; b: number; x: number; base: number; seed: number }
const INKC = '#1c2346', WET = '#070a20', PAD = 26
const seg = 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null
const split = (t: string) => seg ? [...seg.segment(t)].map(g => g.segment) : [...t]

const shapes = new Map<string, [number, number][]>()
/** Top and bottom of the ink in 14 columns across a letter, in em from the baseline. */
function shapeOf(s: string, family: string) {
  const k = s; let v = shapes.get(k); if (v) return v
  const E = 44, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true })!; x.font = `${E}px ${family}`; const w = Math.max(4, Math.ceil(x.measureText(s).width)); c.width = w; c.height = E * 2.4; x.font = `${E}px ${family}`; x.lineWidth = 1.5; x.fillText(s, 0, E * 1.5); x.strokeText(s, 0, E * 1.5)
  const d = x.getImageData(0, 0, c.width, c.height).data; v = []; let last: [number, number] = [-0.2, 0]
  for (let i = 0; i < 14; i++) { const X = Math.min(w - 1, Math.floor((i + 0.5) / 14 * w)); let a = -1, b = -1; for (let y = 0; y < c.height; y++) if (d[(y * c.width + X) * 4 + 3] > 60) { if (a < 0) a = y; b = y } if (a >= 0) last = [(a - E * 1.5) / E, (b - E * 1.5) / E]; v.push(last) }
  if (shapes.size > 400) shapes.clear(); shapes.set(k, v); return v
}
let fleck: HTMLCanvasElement | null = null
function flecks() { if (fleck) return fleck; fleck = document.createElement('canvas'); fleck.width = fleck.height = 128; const c = fleck.getContext('2d')!, r = rng(31); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(0,0,0,${r() * 0.3})`; c.fillRect(r() * 128, r() * 128, 1 + r() * 1.6, 1 + r()) } return fleck }

export class InkField {
  private units: Unit[] = []; private runs: Run[] = []; private ghosts: { s: string; x: number; base: number; life: number }[] = []
  private c: CanvasRenderingContext2D; private value = ''; private raf = 0; private last = 0; private asc = 0; private size = 30; private family = 'cursive'; private W = 0; private H = 0; private dpr = 1
  private nib = { x: 0, y: 0, lift: 1 }; private phase = 0; private idle = 0; private ro: ResizeObserver; focused = false; private wasEnd = { x: 0, y: 0 }
  constructor(private box: HTMLElement, private field: HTMLTextAreaElement, private mirror: HTMLElement, private canvas: HTMLCanvasElement, private onNib: (n: Nib) => void, private calm: boolean) {
    this.c = canvas.getContext('2d')!; this.ro = new ResizeObserver(() => { this.measure(); this.wake() }); this.ro.observe(box)
  }
  dispose() { cancelAnimationFrame(this.raf); this.ro.disconnect() }
  /** Text changed. `instant` inks it at once (a saved note being edited). */
  set(value: string, instant = false) {
    const old = this.units, nu = split(value); let a = 0, b = 0
    while (a < old.length && a < nu.length && old[a].s === nu[a]) a++
    while (b < old.length - a && b < nu.length - a && old[old.length - 1 - b].s === nu[nu.length - 1 - b]) b++
    if (!this.calm && !instant) for (const u of old.slice(a, old.length - b)) if (u.p > 0.5 && u.s.trim() && this.ghosts.length < 60) this.ghosts.push({ s: u.s, x: u.x, base: u.top + this.asc, life: 1 })
    const now = instant || this.calm ? 1 : 0; let at = 0
    this.units = nu.map((s, i) => { const o = i < a ? old[i] : i >= nu.length - b ? old[old.length - (nu.length - i)] : null, u: Unit = { s, at, x: 0, top: 0, w: 0, h: 0, p: o ? o.p : now, wet: o ? o.wet : 0 }; at += s.length; return u })
    this.value = value; this.measure(); this.wake()
  }
  private measure() {
    const cs = getComputedStyle(this.field); this.size = parseFloat(cs.fontSize); this.family = cs.fontFamily; this.mirror.textContent = this.value + '\u200b'
    this.field.style.height = this.mirror.offsetHeight + 'px'
    const W = this.box.offsetWidth, H = this.box.offsetHeight, dpr = Math.min(devicePixelRatio || 1, 2.5); if (W !== this.W || H !== this.H || dpr !== this.dpr) { this.W = W; this.H = H; this.dpr = dpr; this.canvas.width = (W + 2 * PAD) * dpr; this.canvas.height = (H + 2 * PAD) * dpr; Object.assign(this.canvas.style, { width: W + 2 * PAD + 'px', height: H + 2 * PAD + 'px', left: -PAD + 'px', top: -PAD + 'px' }) }
    this.c.font = `${this.size}px ${this.family}`; this.asc = this.c.measureText('x').fontBoundingBoxAscent
    const o = this.box.getBoundingClientRect(), k = o.width ? W / o.width : 1, n = this.mirror.firstChild as Text, g = document.createRange(); this.runs = []; let run: Run | null = null, line = 0, ly = -1e9
    this.units.forEach((u, i) => {
      g.setStart(n, u.at); g.setEnd(n, u.at + u.s.length); const rs = g.getClientRects(), q = rs[rs.length - 1]; if (!q) return; u.x = (q.left - o.left) * k; u.top = (q.top - o.top) * k; u.w = q.width * k; u.h = q.height * k
      if (!u.s.trim()) { run = null; return } if (Math.abs(u.top - ly) > 4) { run = null; ly = u.top; line++ }
      if (run && run.b === i) { run.text += u.s; run.b = i + 1 } else { run = { text: u.s, a: i, b: i + 1, x: u.x, base: u.top + this.asc, seed: line * 31 + Math.round(u.x / 40) }; this.runs.push(run) }
    })
  }
  /** Take the pen from where it is lying. */
  pick(x: number, y: number) { this.nib = { x, y, lift: 1.4 } }
  /** Where a character offset sits, on the baseline. */
  private place(off: number) { const n = this.mirror.firstChild as Text, o = this.box.getBoundingClientRect(), k = o.width ? this.W / o.width : 1, g = document.createRange(), i = Math.min(off, this.value.length); g.setStart(n, i); g.setEnd(n, Math.min(i + 1, n.length)); const rs = g.getClientRects(); const q = rs[rs.length - 1] ?? g.getBoundingClientRect(); return { x: (q.left - o.left) * k, y: (q.top - o.top) * k + this.asc } }
  /** End of the last line, for the closing flourish. */
  end() { return this.value ? this.place(this.value.length) : this.wasEnd }
  bottom() { return Math.max(this.asc, ...this.runs.map(r => r.base)) }
  get busy() { return this.units.some(u => u.p < 1) }
  wake() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick) } }
  private tick = (t: number) => {
    const dt = Math.min(0.05, (t - this.last) / 1000); this.last = t; this.raf = 0; const moving = this.step(dt); if (moving || this.focused) this.raf = requestAnimationFrame(this.tick)
  }
  /** Advance the pen by dt. */
  step(dt: number) {
    let i = this.units.findIndex(u => u.p < 1), left = 0; for (const u of this.units) if (u.p < 1) left++
    let budget = dt * (12 + left * 1.7); this.phase += dt
    while (i >= 0 && i < this.units.length && budget > 0) { const u = this.units[i]; if (u.p >= 1) { i++; continue } const cost = u.s.trim() ? 1 : 0.35, d = Math.min(budget / cost, 1 - u.p); u.p += d; budget -= d * cost; if (u.p >= 0.9999) { u.p = 1; u.wet = 1; if (budget > 0) i++ } }
    let wet = false; for (const u of this.units) if (u.wet > 0) { u.wet = Math.max(0, u.wet - dt / 1.7); wet = true } for (const g of this.ghosts) g.life -= dt / 0.28; const hadGhosts = this.ghosts.length > 0; this.ghosts = this.ghosts.filter(g => g.life > 0)
    // nib
    const u = i >= 0 ? this.units[i] : undefined, writing = !!u && u.p < 1; let tx: number, ty: number, lift: number
    if (writing && u!.s.trim()) { const col = shapeOf(u!.s, this.family), [a, b] = col[Math.min(13, Math.floor(u!.p * 14))], z = 0.5 + 0.5 * Math.sin(u!.p * 15 + u!.at); tx = u!.x + u!.w * u!.p; ty = u!.top + this.asc + (a + (b - a) * z) * this.size; lift = 0 }
    else { const p = u ? { x: u.x + u.w * u.p, y: u.top + this.asc } : this.place(this.field.selectionEnd ?? this.value.length); tx = p.x; ty = p.y; lift = u ? 0.4 : 1 }
    const far = Math.hypot(tx - this.nib.x, ty - this.nib.y), f = this.calm ? 1 : 1 - Math.exp(-dt * (writing ? (far > this.size * 2 ? 26 : 48) : 15)); this.nib.x += (tx - this.nib.x) * f; this.nib.y += (ty - this.nib.y) * f; const wantLift = far > this.size * 1.6 ? 1.6 : lift; this.nib.lift += (wantLift - this.nib.lift) * (this.calm ? 1 : 1 - Math.exp(-dt * 18)); this.idle = writing ? 0 : this.idle + dt
    if (this.focused || writing) this.onNib({ x: this.nib.x, y: this.nib.y, lift: this.nib.lift + (this.calm || writing ? 0 : 0.25 * Math.sin(this.phase * 2.2)), writing })
    this.draw(); this.wasEnd = { x: this.nib.x, y: this.nib.y }; return writing || wet || hadGhosts || far > 0.5
  }
  private draw() {
    const c = this.c, d = this.dpr; c.setTransform(d, 0, 0, d, PAD * d, PAD * d); c.clearRect(-PAD, -PAD, this.W + 2 * PAD, this.H + 2 * PAD); c.font = `${this.size}px ${this.family}`; c.textBaseline = 'alphabetic'; c.lineJoin = 'round'
    for (const r of this.runs) {
      const us = this.units.slice(r.a, r.b); if (us.every(u => u.p <= 0)) continue
      const q = rng(r.seed), jy = (q() - 0.5) * this.size * 0.07, rot = (q() - 0.5) * 0.018, weight = 0.3 + q() * 0.35
      const clip = (amount: (u: Unit) => number) => { const p = new Path2D(), e = this.size; us.forEach((u, i) => { const k = amount(u); if (k <= 0) return; const l = u.x - (i ? 0 : e * 0.5), rt = k >= 1 ? u.x + u.w + (i === us.length - 1 ? e * 0.6 : 0.5) : u.x + u.w * k, t = u.top - e * 0.6, b = u.top + u.h + e * 0.6, s = k >= 1 ? 0 : e * 0.1; p.moveTo(l, t); p.lineTo(rt + s, t); p.lineTo(rt - s, b); p.lineTo(l, b); p.closePath() }); return p }
      const text = (col: string, lw: number) => { c.translate(r.x, r.base + jy); c.rotate(rot); c.fillStyle = c.strokeStyle = col; c.lineWidth = lw; c.fillText(r.text, 0, 0); c.strokeText(r.text, 0, 0) }
      c.save(); if (us.some(u => u.p < 1)) c.clip(clip(u => u.p)); text(INKC, weight); c.restore()
      const w = Math.max(...us.map(u => u.p < 1 && u.p > 0 ? 1 : u.wet)); if (w > 0.02) { c.save(); c.clip(clip(u => u.p < 1 ? u.p : u.wet > 0.02 ? 1 : 0)); c.globalAlpha = w * 0.85; text(WET, weight + 0.55); c.restore() }
    }
    for (const g of this.ghosts) { c.globalAlpha = Math.max(0, g.life) * 0.7; c.fillStyle = INKC; c.fillText(g.s, g.x, g.base) } c.globalAlpha = 1
    c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = c.createPattern(flecks(), 'repeat')!; c.fillRect(-PAD, -PAD, this.W + 2 * PAD, this.H + 2 * PAD); c.restore()
  }
}
