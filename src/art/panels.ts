import heads from './panels.json'
import { heightOf } from './layout'
/* The painted panels inside the comics: twelve to a story, four to a file, fetched when a book is opened. */
export interface Placed { name: string; x: number; top: number; r: number }
const at = heads as unknown as Record<string, [string, number, number, number][][]>, files = new Map<string, HTMLImageElement>(), wait = new Map<string, Promise<void>>(), KEEP = 15
export const PANEL_W = 884
export function needPanel(id: string, i: number): Promise<void> {
  const k = `${id}-${Math.floor(i / 4)}`; if (!at[id] || files.has(k)) return Promise.resolve(); let p = wait.get(k)
  if (!p) { p = (async () => { for (let n = 0; n < 2; n++) try { const m = new Image(); m.src = `${import.meta.env.BASE_URL}pages/${k}.webp`; await m.decode(); if (files.size >= KEEP) files.delete(files.keys().next().value!); files.set(k, m); break } catch { await new Promise(r => setTimeout(r, 600)) } wait.delete(k) })(); wait.set(k, p) } return p
}
/** Paint one panel into w by h, and say where the heads are. */
export function drawPanel(c: CanvasRenderingContext2D, id: string, i: number, w: number, h: number): Placed[] {
  const m = files.get(`${id}-${Math.floor(i / 4)}`); if (m) { let y = 0; for (let j = Math.floor(i / 4) * 4; j < i; j++) y += heightOf(j); c.drawImage(m, 0, y + 1, PANEL_W, heightOf(i) - 2, 0, 0, w, h) } else { c.fillStyle = '#cfc4ae'; c.fillRect(0, 0, w, h) }
  return (at[id]?.[i] ?? []).map(([name, x, t, r]) => ({ name, x: x * w, top: t * h, r: r * w }))
}
