import * as THREE from 'three'
import { rng, type Ctx } from '../art/kit'
import { about, paint } from '../art/paintings'
import { css, down, faceOf, hash, hex, jacket, lum, mark, PUBLISHERS, setFont, type Jacket } from '../art/jacket'
import { seriesOf, type Series } from '../library/stock'
import { jacketOf } from '../art/pages'
import { bayAt } from '../library/plan'
import { bayInfo, onBay, DEPARTMENTS } from '../library/catalogue'
import { ROWS, type Row } from './shell'
import { lit } from './light'
import { canvas, tex } from './textures'
/* A bookshop's worth of comics. Every spine belongs to one series and one volume, with its own size, lettering, picture and publisher. */
export type Kind = 'paperback' | 'manga' | 'hardcover' | 'collected' | 'picture'
export const FORMAT: Record<Kind, string> = { paperback: 'Paperback comic', manga: 'Manga volume', hardcover: 'Hardcover graphic novel', collected: 'Collected edition', picture: 'Illustrated edition' }
export interface Look { kind: Kind; w: number; h: number; d: number; form: number; face: string; pub: number; fin: number }
const looks = new Map<string, Look>()
export function look(s: Series): Look {
  let l = looks.get(s.id); if (l) return l; const r = rng(hash(s.id)), manga = s.dept === 'manga-east-asian' || s.vols > 9 && r() < 0.4, kids = s.dept === 'kids-family', kind: Kind = manga && s.vols > 1 ? 'manga' : kids ? (r() < 0.7 ? 'picture' : 'hardcover') : s.vols === 1 ? (r() < 0.6 ? 'hardcover' : 'paperback') : s.vols > 5 && r() < 0.35 ? 'collected' : r() < 0.3 ? 'hardcover' : 'paperback'
  const [w0, w1, h0, h1] = { paperback: [0.052, 0.076, 0.405, 0.49], manga: [0.054, 0.064, 0.37, 0.415], hardcover: [0.06, 0.084, 0.43, 0.52], collected: [0.08, 0.1, 0.45, 0.525], picture: [0.05, 0.068, 0.4, 0.51] }[kind]
  l = { kind, w: w0 + r() * (w1 - w0), h: h0 + r() * (h1 - h0), d: 0.2 + r() * 0.07, form: r() * 7 | 0, face: faceOf(s.id, s.dept, s.book.lang), pub: hash(s.id) % 8, fin: kind === 'hardcover' ? 0.55 + r() * 0.2 : r() < 0.35 ? 0.6 : 0.24 + r() * 0.16 }; looks.set(s.id, l); return l
}
export const publisher = (s: Series) => PUBLISHERS[look(s).pub]
/** Paint one spine into a rectangle. The title always gets the largest share of it. */
export function drawSpine(c: Ctx, x: number, y: number, w: number, h: number, s: Series, vol: number, plain = false) {
  const L = look(s), A = about(s.id), mode = A?.mode ?? 'P', r = rng(hash(s.id) + vol * 77), many = s.vols > 1, step = many && L.form % 2 === 0 ? (vol % 3 - 1) * 9 : 0, back = hex(s.back), ink0 = hex(s.ink), cx = w / 2, up = !s.book.lang && hash(s.id) % 5 < 3
  let form = L.form; if (mode === 'L' && form < 4) form = form % 2 ? 5 : 4; if (mode === 'O' && form === 0) form = 2; if (plain && (form === 5 || form === 4)) form = 0
  let B = back.map(v => v + step), I = ink0; if (Math.abs(lum(B) - lum(I)) < 78) I = lum(B) < 128 ? [255, 246, 226] : [27, 21, 18]
  c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip(); c.fillStyle = css(B); c.fillRect(0, 0, w, h)
  const emblem = (py: number, ph: number) => { const ar = ph / w * (560 / 784), sw = mode === 'P' ? 0.76 : 0.6, sh = sw * ar, sy = Math.min(1 - sh, Math.max(0, (mode === 'P' ? 0.6 : 0.72) - sh / 2)); paint(c, s.id, mode === 'L' ? 0.1 + 0.3 * ((vol * 0.37) % 1) : 0.5 - sw / 2, sy, sw, sh, 0, py, w, ph) }
  if (form === 5) { const sw = w / h * 1.4, p = 0.06 + 0.72 * ((hash(s.id) % 7) / 7 * 0.6 + (many ? (vol - 1) / s.vols * 0.4 : 0.2)); paint(c, s.id, Math.min(1 - sw, p), 0, sw, 1, 0, 0, w, h); const g = A!.top; I = g < 0.52 ? (lum(ink0) > 150 ? ink0 : [255, 246, 226]) : lum(ink0) < 90 ? ink0 : [27, 21, 18]; const t = g < 0.52 ? [8, 8, 14] : [255, 252, 244], q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, css(t, 0.42)); q.addColorStop(0.62, css(t, 0.36)); q.addColorStop(1, css(t, 0.5)); c.fillStyle = q; c.fillRect(0, 0, w, h) }
  const U = Math.min(w, h * 0.135) // thick books keep the same small print
  const num = (yy: number, col: string, px = U * 0.66) => { const f = L.kind === 'manga' ? '400 Bebas Neue' : L.face.includes('Bangla') || L.face.includes('Special') ? '600 Oswald' : L.face; setFont(c, f, px); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(String(vol), cx, yy + px * 0.05, w * 0.84) }
  const foot = (col: string) => { if (s.book.scan) return; mark(c, L.pub, cx, h - U * 0.52, U * 0.17, col); if (w > 34) { setFont(c, '600 Figtree', U * 0.135); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(publisher(s).toUpperCase(), cx, h - U * 0.19, w * 0.88) } }
  const af = /Playfair|Cormorant|Cinzel|Yeseva|Gloock|DM Serif|Abril/.test(L.face) ? '700 Cormorant Garamond' : L.face.includes('Bangla') ? L.face : '600 Figtree', m = h * 0.032, end = h - U * 0.82
  /** Title, then author, sharing the space from a to b. */
  const words = (a: number, b: number, col: string, col2 = col, first = false) => { const n = b - a; if (first) { const u = down(c, s.author, af, cx, a, n * 0.32, U * 0.62, col2, true); down(c, s.title, L.face, cx, a + u + U * 0.34, n - u - U * 0.4, w, col, up); return } const u = down(c, s.title, L.face, cx, a, n * (s.title.length > 13 ? 0.71 : 0.62), w, col, up), rest = a + u + U * 0.34, k = b - rest; down(c, s.author, af, cx, rest + Math.max(0, 0), k, U * 0.62, col2, L.form % 2 === 1) }
  const i = css(I), bk = css(B)
  if (form === 0) { let t = m; if (many) { num(t + U * 0.34, i); t += U * 0.82 } words(t, end, i); foot(i) }
  else if (form === 1) { const n = many ? U * 0.8 : 0; words(m, end - n, i, i, true); if (many) num(end - U * 0.36, i, U * 0.6); foot(i) }
  else if (form === 2) { const e = U * 1.12, n = many ? U * 0.78 : 0, top = m; const zone = end - n - top - e - U * 0.3, u = down(c, s.title, L.face, cx, top, zone * 0.66, w, i, up), py = top + u + U * 0.2; emblem(py, e); down(c, s.author, af, cx, py + e + U * 0.2, end - n - py - e - U * 0.24, U * 0.62, i); if (many) num(end - U * 0.34, i, U * 0.6); foot(i) }
  else if (form === 3 || form === 6 && mode !== 'L') { const cut = h * (form === 3 ? 0.66 : 0.62); c.fillStyle = i; c.fillRect(0, cut, w, h - cut); down(c, s.title, L.face, cx, m, cut - m * 2, w, i, up); const n = many ? U * 0.74 : 0; down(c, s.author, af, cx, cut + U * 0.26, end - n - cut - U * 0.3, U * 0.64, bk); if (many) num(end - U * 0.3, bk, U * 0.62); foot(bk) }
  else if (form === 5) { let t = m; if (many) { num(t + U * 0.34, i); t += U * 0.82 } words(t, end, i); foot(i) }
  else { const e = Math.min(h * 0.27, U * 2.1); emblem(0, e); c.fillStyle = i; c.fillRect(0, e, w, Math.max(1, h * 0.004)); const n = many ? U * 0.78 : 0; words(e + U * 0.24, end - n, i); if (many) num(end - U * 0.34, i, U * 0.62); foot(i) }
  // bands on the bound volumes, creases on the paperbacks, scuffed heads and tails
  if (L.kind === 'collected' && !plain) { c.fillStyle = css(I, 0.75); for (const q of [0.012, 0.985]) c.fillRect(0, h * q, w, Math.max(1, h * 0.004)) }
  if (L.kind !== 'hardcover' && L.kind !== 'collected' && r() < 0.45) { c.fillStyle = 'rgba(255,250,235,.22)'; const q = w * (r() < 0.5 ? 0.1 + r() * 0.08 : 0.82 + r() * 0.08); c.fillRect(q, h * r() * 0.3, Math.max(0.7, w * 0.012), h * (0.3 + r() * 0.4)) }
  c.fillStyle = 'rgba(250,242,222,.5)'; for (let k = 0; k < 10; k++) { const e = r() < 0.5, l = r() * h * 0.022; c.fillRect(e ? 0 : w - w * 0.03, r() < 0.5 ? r() * h * 0.04 : h - r() * h * 0.04, w * 0.03, l) } c.fillRect(0, 0, w, Math.max(0.6, h * 0.0016))
  const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(10,5,2,.6)'); g.addColorStop(0.05, 'rgba(10,5,2,.16)'); g.addColorStop(0.16, 'rgba(255,255,255,.07)'); g.addColorStop(0.3, 'rgba(255,255,255,0)'); g.addColorStop(0.88, 'rgba(0,0,0,0)'); g.addColorStop(0.95, 'rgba(10,5,2,.2)'); g.addColorStop(1, 'rgba(10,5,2,.66)'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.restore()
}
const WORDS = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen']
export const jacketFor = (s: Series, vol: number): Jacket => { const L = look(s); return s.reads && vol === 1 ? jacketOf(s.book) : { id: s.id, dept: s.dept, title: s.title, author: s.author, back: s.back, ink: s.ink, lang: s.book.lang, pub: L.pub, line: s.book.lang ? undefined : s.vols > 1 ? `Volume ${WORDS[vol - 1] ?? vol}` : hash(s.id) % 3 ? FORMAT[L.kind] : undefined } }
/** A front cover as a canvas, W pixels across. */
export const frontCover = (s: Series, vol: number, W: number) => canvas(W, Math.round(W * 1.4), c => { jacket(c, W, Math.round(W * 1.4), jacketFor(s, vol)) })
/* ---------- arranging them ---------- */
export interface Vol { s: Series; vol: number; x: number; y: number; w: number; h: number; d: number; lean: number; bay: number; show: boolean; front: boolean; m: THREE.Matrix4 }
export interface Bay { vols: Vol[]; faces: Vol[]; reads: { id: string; x: number; y: number }[]; count: Record<string, number> }
const OTHERS: Record<number, string[]> = { 0: ['kids-family', 'comedy-life'], 1: ['manga-east-asian', 'superhero-western'], 2: ['fantasy-adventure', 'scifi-cyberpunk', 'mystery-thriller', 'horror-supernatural'], 3: ['romance-drama', 'folklore-mythology'] }
export const FULL = 2.22, READ_W = 0.382
/** How many books a full-width shelf holds, and how many of them face you. */
function quota(floor: number, bay: number): [number, number, number, number] { const I = bayInfo(floor, bay); if (!I) return [18, 24, 3, 4]; if (I.dept.id === 'manga-east-asian') return [22, 28, 3, 3]; if (I.dept.id === 'kids-family') return [15, 20, 3, 4]; if (I.sub === 'Creator Originals') return [8, 12, 4, 5]; if (I.dept.id === 'special-collections') return [10, 15, 4, 5]; return [18, 24, 3, 4] }
/** Fill one bay the way a bookseller would: series together, volumes in order, some covers turned out, one or two books leaning. */
export function stockBay(rows: Row[], floor: number, bay: number): Bay {
  const I = bayInfo(floor, bay), R = rng(floor * 100 + bay * 7 + 5), pool = (I ? [I.dept.id] : OTHERS[floor]).flatMap(seriesOf), here = onBay(floor, bay).map(e => e.book.id), out: Bay = { vols: [], faces: [], reads: [], count: {} }, A = bayAt(floor, bay), W = new THREE.Matrix4().makeRotationY(Math.atan2(A.nx, A.nz)).setPosition(A.x, A.y, A.z), used = new Set<string>(), faced = new Set<string>(); let bag: Series[] = []
  const next = () => { if (!bag.length) { bag = [...pool]; for (let i = bag.length; i > 1;) { const j = R() * i-- | 0;[bag[i], bag[j]] = [bag[j], bag[i]] } } return bag.pop()! }, T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z), [lo, hi, f0, f1] = quota(floor, bay)
  const order = [...rows].sort((a, b) => +b.show - +a.show || Math.abs(a.x + a.w / 2) - Math.abs(b.x + b.w / 2))
  for (const row of order) {
    const wide = row.w > 1.5, mine = row.show && wide ? here.filter((_, i) => (i < 2 ? ROWS.show[1] : ROWS.show[0]) === row.y) : [], share = row.w / FULL, F = wide ? Math.max(mine.length, f0 + (R() < 0.4 ? f1 - f0 : 0)) : row.w > 0.7 ? 1 : 0, N = Math.max(F, Math.round((lo + R() * (hi - lo) * 0.7) * share))
    // covers turned to the front
    const turned: { s: Series; read?: string; w: number; h: number }[] = []; const other = F - mine.length; for (let k = 0; k < other; k++) { let s = next(); for (let q = 0; q < 40 && (s.reads || faced.has(s.id)); q++) s = next(); faced.add(s.id); const L = look(s), h = Math.min(L.h, row.h * 0.94); turned.push({ s, w: h / 1.4, h }) }
    mine.forEach((id, k) => turned.splice(Math.min(turned.length, mine.length === 1 ? Math.floor(F / 2) : 1 + k * 2 - (F < 4 && k ? 1 : 0)), 0, { s: pool.find(q => q.id === id)!, read: id, w: READ_W, h: 0.534 }))
    const segs: { s: Series; vol: number; w: number; h: number; lean: number }[][] = Array.from({ length: F + 1 }, () => []); let left = N - F; const lens = segs.map(() => 0); for (let k = 0; k < left; k++) { let b = 0; for (let j = 1; j < lens.length; j++) if (lens[j] + (j * 0.31 + bay * 0.17) % 0.9 < lens[b] + (b * 0.31 + bay * 0.17) % 0.9) b = j; lens[b]++ } if (F > 1 && left > 6) for (let j = 1; j < lens.length; j++) { const mv = R() * 3 | 0; if (lens[j - 1] > mv + 1) { lens[j - 1] -= mv; lens[j] += mv } }
    segs.forEach((g, j) => { // whole runs, in order
      let first = j > 0; while (g.length < lens[j]) { const room = lens[j] - g.length; let s = first && turned[j - 1].s.vols > 1 && !turned[j - 1].read && R() < 0.6 ? turned[j - 1].s : next(), v = 1, n = 1; for (let q = 0; q < 60; q++) { n = Math.min(room, s.vols, R() < 0.4 ? 1 : 2 + (R() * (row.show ? 3 : 4) | 0)); v = first && s === turned[j - 1].s ? 2 : 1 + (R() * (s.vols - n + 1) | 0); n = Math.min(n, s.vols - v + 1); const near = segs.flat(), clash = (k: number) => near.some(z => z.s === s && z.vol === k); if (!Array.from({ length: n }, (_, k) => clash(v + k)).some(Boolean) && (q > 30 || !used.has(s.id + v) && !used.has(s.id + (v + n - 1)))) break; s = next(); first = false } first = false
        const L = look(s), k = Math.min(1, row.h * 0.95 / L.h); for (let q = 0; q < n; q++, v++) { used.add(s.id + v); g.push({ s, vol: v, h: L.h * k, w: L.w * k * (0.93 + ((v * 37) % 10) / 70), lean: 0 }) } } })
    // make it fit: a little thinner or thicker, never crushed
    const fixed = turned.reduce((a, t) => a + t.w + 0.014, 0.012), sum = () => segs.flat().reduce((a, q) => a + q.w + 0.0016, 0), slack = wide ? 0.09 : 0.03; while (sum() * 0.74 > row.w - fixed - slack && segs.some(g => g.length)) segs.reduce((a, b) => b.length > a.length ? b : a).pop()
    const q = Math.min(1.24, Math.max(0.74, (row.w - fixed - slack) / Math.max(0.01, sum()))); segs.flat().forEach(b => { b.w *= q }); let spare = row.w - fixed - sum(); const leans = segs.filter(g => g.length > 2).sort(() => R() - 0.5).slice(0, wide ? 1 + (R() < 0.45 ? 1 : 0) : R() < 0.3 ? 1 : 0); for (const g of leans) { const b = g[g.length - 1], a = Math.min(0.06 + R() * 0.07, (spare - 0.01) / b.h); if (a > 0.035) { b.lean = a; spare -= a * b.h } }
    const gap = Math.max(0, spare) / (F + 1); let x = row.x + 0.004
    segs.forEach((g, j) => { for (const b of g) { const L = look(b.s), z = 0.418 - L.d - R() * 0.012, m = W.clone().multiply(T(x + (b.lean ? b.lean * b.h : 0) + b.w / 2, row.y + Math.sin(b.lean) * b.w / 2, 0)); if (b.lean) m.multiply(new THREE.Matrix4().makeRotationZ(b.lean)); m.multiply(T(0, 0, z)); const take = b.w + b.lean * b.h; out.vols.push({ s: b.s, vol: b.vol, x: x + take / 2, y: row.y, w: b.w, h: b.h, d: L.d, lean: b.lean, bay, show: row.show, front: false, m }); x += take + 0.0016 } x += gap
      const t = turned[j]; if (t) { x += 0.007; const cx = x + t.w / 2; if (t.read) out.reads.push({ id: t.read, x: cx, y: row.y }); else { const d = look(t.s).w * 0.8; out.faces.push({ s: t.s, vol: 1, x: cx, y: row.y, w: t.w, h: t.h, d, lean: 0, bay, show: row.show, front: true, m: W.clone().multiply(T(cx, row.y + 0.002, 0.412 - d)).multiply(new THREE.Matrix4().makeRotationX(-0.075)) }) } x += t.w + 0.007 } })
    if (wide) out.count[row.y] = segs.flat().length + F
  }
  return out
}
type Rect = [number, number, number, number]
export const key = (v: Vol) => v.s.id + '#' + v.vol
/** Pack spines into one sheet. Returns where each went. */
export function atlas(list: Vol[], size: number, px: number) {
  const at = new Map<string, Rect>(), jobs: (() => void)[] = []; let x = 0, y = 0; const cv = canvas(size, 16, () => { }), place: [number, number, number, Series, number][] = []
  for (const v of list) { const id = key(v); if (at.has(id)) continue; const w = Math.max(8, Math.ceil(px * v.w / v.h)); if (x + w + 2 > size) { x = 0; y += px + 2 } at.set(id, [x, y, w, px]); place.push([x, y, w, v.s, v.vol]); x += w + 2 }
  const H = Math.min(size, y + px + 2); cv.height = H; const c = cv.getContext('2d')!; for (const [X, Y, w, s, vol] of place) if (Y + px <= H) jobs.push(() => drawSpine(c, X, Y, w, px, s, vol)); for (const [k, r] of [...at]) if (r[1] + px > H) at.delete(k); for (const [k, r] of [...at]) at.set(k, [(r[0] + 0.5) / size, 1 - (r[1] + r[3] - 0.5) / H, (r[2] - 1) / size, (r[3] - 1) / H])
  return { cv, at, jobs }
}
/** The same for front covers. */
export function coverAtlas(list: Vol[], size: number, W: number) {
  const ids = [...new Map(list.map(v => [key(v), v])).values()], cols = Math.floor(size / (W + 2)), h = Math.round(W * 1.4), rows = Math.min(Math.floor(size / (h + 2)), Math.max(1, Math.ceil(ids.length / cols))), H = rows * (h + 2), cv = canvas(cols * (W + 2), H, () => { }), c = cv.getContext('2d')!, at = new Map<string, Rect>(), jobs: (() => void)[] = [], CW = cv.width
  ids.forEach((v, i) => { const k = i % (cols * rows), x = k % cols * (W + 2), y = Math.floor(k / cols) * (h + 2); at.set(key(v), [(x + 0.5) / CW, 1 - (y + h - 0.5) / H, (W - 1) / CW, (h - 1) / H]); if (i < cols * rows) jobs.push(() => { c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, W, h); c.clip(); jacket(c, W, h, jacketFor(v.s, v.vol)); c.restore() }) }); return { cv, at, jobs }
}
/** The strip that stands in for books on floors you are only looking across at. */
export const farRows = (size = 2048) => canvas(size, size / 2, c => { c.scale(size / 2048, size / 2048); c.fillStyle = '#120a06'; c.fillRect(0, 0, 2048, 1024); const R = rng(9), all = DEPARTMENTS.flatMap(d => seriesOf(d.id)); for (let k = 0; k < 4; k++) { let x = 0; while (x < 2040) { const s = all[R() * all.length | 0], L = look(s); if (R() < 0.27) { const h = 245 * L.h / 0.54, w = h / 1.4; c.save(); c.translate(x + 3, (k + 1) * 256 - h); jacket(c, w, h, jacketFor(s, 1)); c.restore(); x += w + 6; continue } const n = 1 + (R() * Math.min(3, s.vols) | 0), h = 245 * L.h / 0.54, w = L.w * 460; for (let i = 0; i < n; i++) { drawSpine(c, x, (k + 1) * 256 - h, w, h, s, i + 1, true); x += w } if (R() < 0.1) x += 8 } const g = c.createLinearGradient(0, k * 256, 0, k * 256 + 70); g.addColorStop(0, 'rgba(8,4,2,.7)'); g.addColorStop(1, 'rgba(8,4,2,0)'); c.fillStyle = g; c.fillRect(0, k * 256, 2048, 70) } })
/* ---------- the solid book ---------- */
class Faces { pos: number[] = []; nor: number[] = []; uv: number[] = []; part: number[] = []; ao: number[] = []
  quad(p: number[][], n: number[][], t: number[][], k: number, o: number[]) { for (const i of [0, 1, 2, 0, 2, 3]) this.tri(p[i], n[i], t[i], k, o[i]) }
  tri(p: number[], n: number[], t: number[], k: number, o: number) { this.pos.push(...p); this.nor.push(...n); this.uv.push(...t); this.part.push(k); this.ao.push(o) }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('part', new THREE.Float32BufferAttribute(this.part, 1)); g.setAttribute('ao', new THREE.Float32BufferAttribute(this.ao, 1)); return g } }
/** Seen from the spine: a rounded back, two boards and the page block between them. */
const SPINE = (() => {
  const f = new Faces(), K = 6; for (let i = 0; i < K; i++) { const a = i / K, b = (i + 1) / K, na = [Math.sin((a - 0.5) * 1.1), 0, Math.cos((a - 0.5) * 1.1)], nb = [Math.sin((b - 0.5) * 1.1), 0, Math.cos((b - 0.5) * 1.1)]; for (const [y0, y1, o0, o1] of [[0, 0.1, 0.6, 0.94], [0.1, 1, 0.94, 1]]) f.quad([[a - 0.5, y0, 1], [b - 0.5, y0, 1], [b - 0.5, y1, 1], [a - 0.5, y1, 1]], [na, nb, nb, na], [[a, y0], [b, y0], [b, y1], [a, y1]], 0, [o0, o0, o1, o1]) }
  for (const s of [-1, 1]) { const n = [s, 0, 0], N = [n, n, n, n], z0 = s > 0 ? 1 : 0, z1 = 1 - z0, x = s * 0.5; f.quad([[x, 0, z0], [x, 0, z1], [x, 1, z1], [x, 1, z0]], N, [[0, 0], [0, 0], [0, 0], [0, 0]], 1, [z0 ? 0.5 : 0.12, z1 ? 0.5 : 0.12, z1 ? 0.95 : 0.4, z0 ? 0.95 : 0.4]) }
  const u = [0, 1, 0], U = [u, u, u, u], top = (x0: number, x1: number, y: number, z0: number, z1: number, k: number) => f.quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], U, [[x0, 1], [x1, 1], [x1, 0], [x0, 0]], k, [0.95, 0.95, 0.35, 0.35]); top(-0.44, 0.44, 0.985, 0, 0.97, 2); top(-0.5, -0.43, 1, 0, 1, 1); top(0.43, 0.5, 1, 0, 1, 1); top(-0.43, 0.43, 1, 0.965, 1, 1); return f.done()
})()
/** Seen from the front: rounded fore-edge corners, boards front and back, page edges on three sides. */
export const FRONT = (() => {
  const f = new Faces(), rx = 0.026, ry = 0.0186, P: number[][] = [[-0.5, 0], [0.5 - rx, 0]]; for (let i = 1; i < 5; i++) { const a = -Math.PI / 2 + i / 4 * Math.PI / 2; P.push([0.5 - rx + Math.cos(a) * rx, ry + Math.sin(a) * ry]) } P.push([0.5, 1 - ry]); for (let i = 1; i < 5; i++) { const a = i / 4 * Math.PI / 2; P.push([0.5 - rx + Math.cos(a) * rx, 1 - ry + Math.sin(a) * ry]) } P.push([-0.5, 1])
  const n = [0, 0, 1], o = (y: number) => y < 0.02 ? 0.7 : 1; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; for (const q of [[0, 0.5], a, b]) f.tri([q[0], q[1], 1], n, [q[0] + 0.5, q[1]], 0, o(q[1])); const spine = i === P.length - 1, dx = b[0] - a[0], dy = (b[1] - a[1]) * 1.4, l = Math.hypot(dx, dy) || 1, m = [dy / l, -dx / l, 0], M = [m, m, m, m]; for (const [z0, z1, k] of spine ? [[0, 1, 1]] : [[0, 0.08, 1], [0.08, 0.92, 3], [0.92, 1, 1]]) f.quad([[a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1]], M, [[0, 0], [0, 0], [0, 0], [0, 0]], k, [0.9, 0.55, 0.55, 0.9]) } return f.done()
})()
const FINE = 'diffuseColor *= texture2D( map, vMapUv, -0.7 );'
export function shelve(vols: Vol[], map: THREE.Texture, at: Map<string, Rect>, bright: THREE.Color, front = false) {
  const m = lit(new THREE.MeshStandardMaterial({ map, roughness: 0.4, envMapIntensity: front ? 0.55 : 0.8, color: bright })), prev = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => { prev.call(m, s, r); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 rect; attribute vec4 board; attribute vec2 look; attribute float part, ao; varying float vPart, vAo; varying vec2 vLook; varying vec3 vBoard, vAt;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = rect.xy + uv*rect.zw; vPart=part; vAo=ao; vLook=look; vBoard=board.rgb; vAt=vec3(uv,position.z);').replace('#include <begin_vertex>', '#include <begin_vertex>\nif(part<.5) transformed.z += board.a*cos(position.x*3.0);')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPart, vAo; varying vec2 vLook; varying vec3 vBoard, vAt;').replace('#include <map_fragment>', `${FINE}
      if(vPart>1.5){ float l=fract(sin(floor((vPart>2.5?vAt.z:vAt.x)*46.)*12.98)*4375.5); diffuseColor.rgb=vec3(.80,.74,.60)*(.70+.30*l); } else if(vPart>.5) diffuseColor.rgb=vBoard; diffuseColor.rgb*=vAo*(1.+vLook.y*.32);`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vPart>1.5 ? .92 : vLook.x;') }
  m.customProgramCacheKey = () => 'comics-lit-3'
  const g = (front ? FRONT : SPINE).clone(), rect = new Float32Array(vols.length * 4), board = new Float32Array(vols.length * 4), fin = new Float32Array(vols.length * 2), im = new THREE.InstancedMesh(g, m, vols.length), M = new THREE.Matrix4(), S = new THREE.Matrix4(), c = new THREE.Color()
  const any = [...at.values()][0]; vols.forEach((v, i) => { const L = look(v.s); rect.set(at.get(key(v)) ?? any, i * 4); c.set(v.s.back); fin[i * 2] = L.fin; board.set([c.r, c.g, c.b, front ? 0 : L.kind === 'hardcover' || L.kind === 'collected' ? 0.05 : 0.012], i * 4); im.setMatrixAt(i, M.copy(v.m).multiply(S.makeScale(v.w, v.h, v.d))) }); g.setAttribute('rect', new THREE.InstancedBufferAttribute(rect, 4)); g.setAttribute('board', new THREE.InstancedBufferAttribute(board, 4)); g.setAttribute('look', new THREE.InstancedBufferAttribute(fin, 2)); im.receiveShadow = true; im.castShadow = false; im.computeBoundingSphere(); im.userData.vols = vols; return im
}
export const sheet = (cv: HTMLCanvasElement, aniso: number) => { const t = tex(cv); t.anisotropy = aniso; return t }
/** Read a slightly finer level of the picture than usual, so titles and covers hold together across the hall. */
export const crisp = (m: THREE.Material) => { const prev = m.onBeforeCompile, k = m.customProgramCacheKey(); m.onBeforeCompile = (s, r) => { prev.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', FINE) }; m.customProgramCacheKey = () => k + 'crisp' }
/** Do a list of drawings without holding up the frame. */
export async function inTurn(jobs: (() => void)[], ms: number, stop: () => boolean) { let t = performance.now(); for (const j of jobs) { if (stop()) return false; j(); if (performance.now() - t > ms) { await new Promise(r => setTimeout(r)); t = performance.now() } } return true }
