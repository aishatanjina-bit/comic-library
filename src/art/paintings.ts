import list from './paintings.json'
import { coverNow, coverSharp, needCover, scanned, scansReady } from './scans'
/* The pictures on the covers. One small sheet holds all of them; the full pictures, six to a file, come when a shelf is close or a comic is in your hands. */
type Row = [id: string, mode: 'L' | 'O' | 'P', top: number, foot: number, page: number, cell: number, tone?: string]
const at = new Map((list as unknown as Row[]).map((r, i) => [r[0], { i, mode: r[1], top: r[2], foot: r[3], page: r[4], cell: r[5], tone: r[6] }])), W = 128, H = 180, COLS = 16
const url = (n: string) => `${import.meta.env.BASE_URL}art/${n}.webp`, full = new Map<string, HTMLCanvasElement>(), wait = new Map<number, Promise<void>>(), FW = 560, FH = 784; let sheet: HTMLImageElement | null = null
const get = async (n: string) => { const m = new Image(); m.src = url(n); await m.decode(); return m }
export const paintingsReady = Promise.all([get('sheet').then(m => { sheet = m }).catch(() => { }), scansReady])
export const about = (id: string) => { const b = scanned(id); return b ? { i: -1, mode: 'P' as const, top: 0.6, foot: 0.6, page: -1, cell: 0, tone: b.c[0] } : at.get(id) }
/** Cloth and spine colour, taken from the picture. */
export const toneOf = (id: string) => about(id)?.tone
export const isFull = (id: string) => full.has(id) || coverSharp(id)
/** Fetch the full pictures, or give up after a while and carry on with the small ones. */
export function need(ids: string[], ms = 5000): Promise<void> {
  const all = Promise.all([Promise.all(ids.map(needCover)), ...[...new Set(ids.filter(i => at.has(i) && !full.has(i)).map(i => at.get(i)!.page))].map(n => { let p = wait.get(n); if (!p) { p = get('p' + n).then(m => { for (const [id, a] of at) if (a.page === n) { const c = document.createElement('canvas'); c.width = FW; c.height = FH; c.getContext('2d')!.drawImage(m, a.cell % 3 * FW, Math.floor(a.cell / 3) * FH, FW, FH, 0, 0, FW, FH); full.delete(id); full.set(id, c) } while (full.size > 60) full.delete(full.keys().next().value!) }).catch(() => { }).finally(() => { wait.delete(n) }); wait.set(n, p) } return p })]); return Promise.race([all.then(() => { }), new Promise<void>(r => setTimeout(r, ms))])
}
/** Draw part of a picture, given in 0..1 of its width and height. */
export function paint(c: CanvasRenderingContext2D, id: string, sx: number, sy: number, sw: number, sh: number, x: number, y: number, w: number, h: number) {
  const a = at.get(id), f = full.get(id) ?? (scanned(id) && coverNow(id)); if (f) { c.drawImage(f, sx * f.width, sy * f.height, sw * f.width, sh * f.height, x, y, w, h); return true }
  if (!a || !sheet) return false; const X = a.i % COLS * W, Y = Math.floor(a.i / COLS) * H, e = 0.8; c.drawImage(sheet, X + e + sx * (W - 2 * e), Y + e + sy * (H - 2 * e), sw * (W - 2 * e), sh * (H - 2 * e), x, y, w, h); return true
}
