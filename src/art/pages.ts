import { rng, INK, type Ctx } from './kit'
import { hash, jacket } from './jacket'
import { about, paint, toneOf } from './paintings'
import { MARGIN, PH, PW, beatsOnPage, panelsOn } from './layout'
import { drawPanel, needPanel } from './panels'
import { entryOf } from '../library/catalogue'
import { BOOKS, FONTS, PAGES, pagesOf, parseBeat, type Book } from '../data/books'
import { coverNow, getPicture, needCover, pictureNow, pictureOf } from './scans'

export { PW, PH, beatsOnPage }
const END: Record<string, [string, string]> = { en: ['The End', 'Put this one back where you found it. The others are waiting.'], bn: ['সমাপ্ত', 'বইটি তাকে ফিরিয়ে রাখো। আরও অনেক গল্প অপেক্ষা করছে।'], fr: ['Fin', 'Remets ce livre à sa place. Les autres attendent.'], es: ['Fin', 'Devuelve este libro a su sitio. Los demás esperan.'] }
const bn = (b: Book) => b.lang === 'bn'
const seedOf = (b: Book) => BOOKS.indexOf(b) * 97 + 11
/** Text of one page, for screen readers. */
export function pageText(b: Book, page: number): string {
  if (page === 0) return `Front cover. ${b.title}, ${b.author}.`
  if (b.scan) return page > b.scan.pages ? 'Back cover.' : `Page ${page} of ${b.title}. The words are part of the picture.`
  if (page === 1) return `Title page. ${b.title}, ${b.author}.`
  if (page === PAGES) return END[b.lang ?? 'en'][0]
  if (page > PAGES) return 'Back cover.'
  return beatsOnPage(page).map(i => { const t = parseBeat(b.beats[i]); return `${t.caption} ${t.line}` }).join(' ')
}

let grain: HTMLCanvasElement | null = null
export function paperGrain() {
  if (grain) return grain
  grain = document.createElement('canvas'); grain.width = grain.height = 256
  const g = grain.getContext('2d')!, d = g.createImageData(256, 256), r = rng(5)
  for (let i = 0; i < d.data.length; i += 4) { const v = 226 + r() * 29; d.data[i] = v; d.data[i + 1] = v - 2; d.data[i + 2] = v - 6; d.data[i + 3] = 255 }
  g.putImageData(d, 0, 0); g.strokeStyle = 'rgba(120,80,40,.10)'
  for (let i = 0; i < 70; i++) { const x = r() * 256, y = r() * 256; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + r() * 20 - 10, y + r() * 14, x + r() * 30 - 15, y + r() * 24 - 12); g.stroke() }
  return grain
}
function finish(c: Ctx, amt = 0.75) {
  c.save(); c.globalCompositeOperation = 'multiply'; c.globalAlpha = amt; c.fillStyle = c.createPattern(paperGrain(), 'repeat')!; c.fillRect(0, 0, PW, PH); c.restore()
}
function aged(c: Ctx) {
  c.fillStyle = '#f7ecd2'; c.fillRect(0, 0, PW, PH)
  const g = c.createRadialGradient(PW / 2, PH / 2, PH * 0.35, PW / 2, PH / 2, PH * 0.78); g.addColorStop(0, 'rgba(190,140,70,0)'); g.addColorStop(1, 'rgba(170,110,50,.33)'); c.fillStyle = g; c.fillRect(0, 0, PW, PH)
}
function wrap(c: Ctx, text: string, max: number) {
  const out: string[] = []; let l = ''
  for (const w of text.split(' ')) { const n = l ? l + ' ' + w : w; if (l && c.measureText(n).width > max) { out.push(l); l = w } else l = n }
  if (l) out.push(l); return out
}
/** Break into balanced lines: narrowest width that keeps the line count. */
function balance(c: Ctx, text: string, max: number) {
  const n = wrap(c, text, max).length; let lo = max / Math.max(1, n), hi = max
  for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (wrap(c, text, m).length > n || wrap(c, text, m).some(l => c.measureText(l).width > m)) lo = m; else hi = m }
  return wrap(c, text, hi)
}
const body = (b: Book, s: number) => bn(b) ? `${s * 0.98}px "Tiro Bangla", serif` : `${s}px "Patrick Hand", "Tiro Bangla", cursive`

function panel(c: Ctx, b: Book, i: number, x: number, y: number, w: number, h: number) {
  const t = parseBeat(b.beats[i])
  c.save(); c.translate(x, y)
  const placed = drawPanel(c, b.id, i, w, h)
  const fs = 39, lh = fs * (bn(b) ? 1.32 : 1.12)
  c.font = body(b, fs); c.textBaseline = 'middle'
  let top = 0
  if (t.caption) {
    const L = balance(c, t.caption, w - 90), tw = Math.max(...L.map(l => c.measureText(l).width)), bh = L.length * lh + 26
    c.fillStyle = '#fbf6e9'; c.fillRect(0, 0, tw + 46, bh); c.strokeStyle = INK; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, bh); c.lineTo(tw + 46, bh); c.lineTo(tw + 46, 0); c.stroke()
    c.fillStyle = INK; c.textAlign = 'left'; L.forEach((l, k) => c.fillText(l, 22, 14 + lh * (k + 0.52))); top = bh
  }
  if (t.line) {
    const loud = t.line === t.line.toUpperCase() && /[A-Z]/.test(t.line)
    c.font = loud ? '46px Anton' : body(b, fs + 1); const l2 = loud ? 60 : lh
    const L = balance(c, t.line, Math.min(w * 0.56, 470)), tw = Math.max(...L.map(l => c.measureText(l).width)), bw = tw + 74, bh = L.length * l2 + 44
    const p = placed.find(q => q.name === t.who) ?? { x: w / 2, top: h * 0.6, r: 0 }
    const beside = p.top < top + bh + 34
    const at = (sd: number) => Math.max(bw / 2 + 16, Math.min(w - bw / 2 - 16, p.x + sd * (p.r + 46 + bw / 2)))
    const cost = (sd: number) => { const x = at(sd); return [...placed].reduce((n, q) => n + Math.max(0, bw / 2 + q.r - Math.abs(q.x - x)) * (q === p ? 1.6 : q.top > top + bh + 60 ? 0.1 : 1), 0) }
    const sd = cost(1) <= cost(-1) ? 1 : -1
    let cx = Math.max(bw / 2 + 16, Math.min(w - bw / 2 - 16, p.x + (p.x < w / 2 ? 0.05 : -0.05) * w))
    if (beside) cx = at(sd)
    const cy = beside ? Math.max(top + 16 + bh / 2, p.top + p.r * 0.55) : Math.min(p.top - 40 - bh / 2, h - bh / 2 - 20)
    const tipY = Math.max(cy + bh / 2 + 16, p.top - 4), tx = Math.max(cx - bw * 0.3, Math.min(cx + bw * 0.3, p.x))
    const bubble = new Path2D(); bubble.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, Math.min(bh / 2, 54))
    const tail = new Path2D(); if (beside) { const ex = cx - sd * (bw / 2 - 14); tail.moveTo(ex, cy - 18); tail.quadraticCurveTo(ex - sd * 24, cy, p.x + sd * p.r * 0.95, cy + 8); tail.quadraticCurveTo(ex - sd * 16, cy + 12, ex, cy + 20) } else tail.moveTo(tx - 20, cy + bh / 2 - 6); if (!beside) tail.quadraticCurveTo(tx - 4, (cy + bh / 2 + tipY) / 2, p.x, tipY); if (!beside) tail.quadraticCurveTo(tx + 18, (cy + bh / 2 + tipY) / 2, tx + 22, cy + bh / 2 - 6)
    c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = 5; c.stroke(bubble); c.stroke(tail); c.fillStyle = '#fffaf0'; c.fill(bubble); c.fill(tail)
    c.fillStyle = loud ? '#a3221c' : INK; c.textAlign = 'center'; L.forEach((l, k) => c.fillText(l, cx, cy + (k - (L.length - 1) / 2) * l2 + 2))
  }
  c.strokeStyle = INK; c.lineWidth = 3.5; c.strokeRect(0, 0, w, h); c.restore()
}

function titleLines(c: Ctx, b: Book, max: number, size: number) {
  const f = FONTS[b.dept], wt = /Bebas|Anton|DM Serif|Galada/.test(f) ? 400 : 700
  let s = size
  for (; s > 60; s -= 6) { c.font = `${wt} ${s}px "${f}", "Tiro Bangla", serif`; const L = balance(c, b.title, max); if (L.length <= 3 && L.every(l => c.measureText(l).width <= max)) return { L, s, f } }
  return { L: balance(c, b.title, max), s, f }
}
function cover(c: Ctx, b: Book) { if (!about(b.id) || !jacket(c, PW, PH, jacketOf(b))) { c.fillStyle = b.c[0]; c.fillRect(0, 0, PW, PH) } }
/** The cover painting again, small, in a thin frame. */
function vignette(c: Ctx, b: Book, x: number, y: number, w: number, h: number, line: string) {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); const a = about(b.id), k = w / h / (560 / 784), sh = Math.min(1, 1 / k), top = a?.mode === 'P' ? (1 - sh) / 2 : Math.min(1 - sh, 0.24); if (!paint(c, b.id, 0, top, 1, sh, x, y, w, h)) { c.fillStyle = b.c[0]; c.fillRect(x, y, w, h) } c.restore(); c.strokeStyle = line; c.lineWidth = 2; c.strokeRect(x - 12, y - 12, w + 24, h + 24)
}
/** How a readable comic's cover is set. */
export function jacketOf(b: Book) { const q = hexl(b.c[0]); let dept = b.dept, line: string | undefined; try { const e = entryOf(b.id); dept = e.dept.id; line = e.series.length > 2 && !b.lang && e.series !== b.title ? e.series : undefined } catch { /* not catalogued */ } return { id: b.id, dept, title: b.title, author: b.author, back: toneOf(b.id) ?? b.c[0], ink: toneOf(b.id) || q < 128 ? '#fff2d2' : '#22140c', lang: b.lang === 'bn' ? 'bn' : undefined, line, pub: hash(b.id) % 8 } }
const hexl = (h: string) => { const n = parseInt(h.slice(1, 7), 16); return (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 }
const f1 = (b: Book) => bn(b) ? 150 : FONTS[b.dept] === 'Bebas Neue' ? 168 : 122
function backCover(c: Ctx, b: Book) {
  c.fillStyle = b.c[0]; c.fillRect(0, 0, PW, PH); const g = c.createRadialGradient(PW / 2, PH * 0.4, 0, PW / 2, PH * 0.4, PH * 0.8); g.addColorStop(0, 'rgba(255,220,150,.2)'); g.addColorStop(1, 'rgba(10,4,8,.5)'); c.fillStyle = g; c.fillRect(0, 0, PW, PH)
  c.strokeStyle = b.c[1]; c.lineWidth = 5; c.strokeRect(26, 26, PW - 52, PH - 52)
  vignette(c, b, PW / 2 - 250, 200, 500, 500, b.c[1])
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff3d6'; c.font = '600 42px "Cormorant Garamond", "Tiro Bangla", serif'
  balance(c, b.desc, 720).forEach((l, i) => c.fillText(l, PW / 2, 850 + i * 56))
  c.font = '600 30px Cinzel'; c.fillStyle = b.c[1]; c.fillText('The Comic Library', PW / 2, PH - 100); finish(c, 0.4)
}
function endpaper(c: Ctx, b: Book) {
  c.fillStyle = b.c[0]; c.fillRect(0, 0, PW, PH); c.strokeStyle = b.c[1]; c.globalAlpha = 0.34; c.lineWidth = 4
  for (let y = 0; y < 15; y++) for (let x = 0; x < 11; x++) { const X = x * 100 + (y % 2) * 50, Y = y * 100; c.beginPath(); for (let k = 0; k < 4; k++) { const a = k * 1.571; c.moveTo(X, Y); c.quadraticCurveTo(X + Math.cos(a + 0.5) * 34, Y + Math.sin(a + 0.5) * 34, X + Math.cos(a) * 46, Y + Math.sin(a) * 46); c.quadraticCurveTo(X + Math.cos(a - 0.5) * 34, Y + Math.sin(a - 0.5) * 34, X, Y) } c.stroke() }
  c.globalAlpha = 1; finish(c)
}
/** Fetch the pictures one side needs before drawing it. */
export const needSide = async (b: Book, side: Side) => { if (b.scan) { if (side === 0) return needCover(b.id); const n = pictureOf(b, side); if (n) await getPicture(b, n, 'm'); return } if (typeof side === 'number' && side > 1 && side < PAGES) await Promise.all(beatsOnPage(side).map(i => needPanel(b.id, i))) }
/** side: 0 cover, 1..10 pages, 'in' endpapers, 'back' back cover */
export type Side = number | 'in' | 'back'
export function drawSide(b: Book, side: Side, scale = 1): HTMLCanvasElement {
  if (b.scan && side !== 'in') { // the maker's own page, whole, in its own proportions
    const n = pictureOf(b, side), i = side === 0 ? coverNow(b.id) : n ? pictureNow(b, n) : undefined, v = document.createElement('canvas'), W = v.width = Math.round(PW * scale), H = v.height = Math.round(PW * scale * (side === 0 ? b.scan.cover : side === 'back' ? b.scan.back : b.scan.page)), q = v.getContext('2d')!
    q.fillStyle = side === 0 || side === 'back' ? b.c[0] : '#fff'; q.fillRect(0, 0, W, H); q.imageSmoothingQuality = 'high'; if (i) q.drawImage(i, 0, 0, W, H); return v
  }
  const cv = document.createElement('canvas'); cv.width = PW * scale; cv.height = PH * scale
  const c = cv.getContext('2d')!; c.scale(scale, scale)
  if (side === 0) cover(c, b)
  else if (side === 'back') backCover(c, b)
  else if (side === 'in') endpaper(c, b)
  else {
    aged(c)
    c.textAlign = 'center'; c.textBaseline = 'middle'
    if (side === 1) {
      const { L, s } = titleLines(c, b, 760, f1(b) * 0.72), lh = s * (bn(b) ? 1.25 : 1.06)
      c.fillStyle = b.c[0]; L.forEach((l, i) => c.fillText(l, PW / 2, 210 + lh * i))
      const y = 210 + lh * (L.length - 1) + s * 0.5 + 50; c.fillStyle = INK; c.font = bn(b) ? '40px "Tiro Bangla"' : 'italic 600 44px "Cormorant Garamond"'; c.fillText(b.author, PW / 2, y + 20)
      const vy = Math.max(y + 100, 520), vh = Math.min(620, 1170 - vy); vignette(c, b, PW / 2 - vh * 0.42, vy, vh * 0.84, vh, b.c[0])
      c.fillStyle = INK; c.font = '600 28px Cinzel'; c.fillText('The Comic Library', PW / 2, 1250)
    } else if (side === PAGES) {
      c.fillStyle = b.c[0]; c.font = bn(b) ? '130px Galada' : 'italic 700 130px "Cormorant Garamond"'; c.fillText(END[b.lang ?? 'en'][0], PW / 2, 560)
      c.fillStyle = INK; c.font = body(b, 38); balance(c, END[b.lang ?? 'en'][1], 560).forEach((l, i) => c.fillText(l, PW / 2, 710 + i * 54))
    } else {
      for (const [i, y, h] of panelsOn(side)) panel(c, b, i, MARGIN, y, PW - 2 * MARGIN, h)
    }
    c.fillStyle = 'rgba(60,34,20,.85)'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 28px "Cormorant Garamond"'; c.fillText(String(side), PW / 2, PH - 48)
    finish(c)
  }
  return cv
}
/** A cover for things that are cut for our own comics: whole, with a band of its cloth colour above and below if it is less tall. */
export function framed(b: Book, cv: HTMLCanvasElement) { if (!b.scan) return cv; const v = document.createElement('canvas'); v.width = cv.width; v.height = Math.round(cv.width * PH / PW); const c = v.getContext('2d')!; c.fillStyle = b.c[0]; c.fillRect(0, 0, v.width, v.height); c.drawImage(cv, 0, Math.round((v.height - cv.height) / 2)); return v }
