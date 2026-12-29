/* The building in numbers. Metres; the front doors are at z = 0 and the hall runs towards -z.
   Everything that needs to know where something is (geometry, walking, map, lifts) reads it here. */
import { BLOCKS } from '../cafe/plan'
export const FY: number[] = [0, 5.8, 10.8, 15.8], TOP = 20.6
export const AX = 7, WALL = 12.2, FRONT = -0.8, Z0 = -3.2, BW = 4.6, ZB = Z0 - BW * 8 /* -40 */, ZS = -42.6, ZL = -47.6, ZE = -50.6
export const COL = 7.28, LIFT_X = 9.6, EYE = 1.68
export const bayZ = (bay: number) => Z0 - BW * ((bay % 8) + 0.5)
export const FRONT_W = 3.3
/** Centre of a bookcase and the way it faces. */
export function bayAt(floor: number, bay: number): { x: number; y: number; z: number; nx: number; nz: number; w: number } {
  const y = FY[floor]; if (bay >= 16) return { x: (bay - 17.5) * FRONT_W, y, z: FRONT, nx: 0, nz: -1, w: FRONT_W }
  const s = bay < 8 ? -1 : 1; return { x: s * WALL, y, z: bayZ(bay), nx: -s, nz: 0, w: BW }
}
/** Six tables of the Live Reading Lounge: x, z, turn. */
export const LOUNGE: [number, number, number][] = [[-4.1, -25.4, 0.32], [4.1, -25.4, -0.32], [-4.1, -30.4, 0.32], [4.1, -30.4, -0.32], [-4.1, -35.4, 0.32], [4.1, -35.4, -0.32]]
export const GRAND_TABLES: [number, number][] = [[-3.9, -13.4], [3.9, -13.4], [-3.9, -19.2], [3.9, -19.2]]
export const DESK = { x: -4.2, z: -7.4 }, BOARD = { x: 4.4, z: -7.4 }
export interface Place { id: string; name: string; floor: number; x: number; z: number }
/** Places on the Ground Floor that are not departments. */
export const PLACES: Place[] = [
  { id: 'reception', name: 'Reception', floor: 0, x: DESK.x, z: DESK.z }, { id: 'directory', name: 'Floor Directory', floor: 0, x: BOARD.x, z: BOARD.z },
  { id: 'featured', name: 'Featured Comics', floor: 0, x: WALL, z: bayZ(8.5) }, { id: 'arrivals', name: 'New Arrivals', floor: 0, x: WALL, z: bayZ(10.5) }, { id: 'popular', name: 'Popular Comics', floor: 0, x: WALL, z: bayZ(12.5) },
  { id: 'cafe', name: 'Chapter & Coffee Corner', floor: 0, x: WALL, z: bayZ(14.5) }, { id: 'lounge', name: 'Live Reading Lounge', floor: 0, x: 0, z: -30.4 }, { id: 'tables', name: 'Grand Reading Tables', floor: 0, x: 0, z: -16 },
]
/* ---------- where feet may go ---------- */
type R = [number, number, number, number] // x0, x1, z0 (far), z1 (near)
const IN = AX + 0.75, OUT = WALL - 1.05
const FREE: R[][] = [
  [[-OUT, OUT, ZS + 0.5, FRONT - 0.6]],
  ...[1, 2, 3].map((): R[] => [[-OUT, -IN, ZS + 0.5, FRONT - 1], [IN, OUT, ZS + 0.5, FRONT - 1], [-OUT, OUT, ZS + 0.5, ZB - 0.55], [-OUT, OUT, Z0 + 0.55, FRONT - 1]]),
]
const box = (x: number, z: number, w: number, d: number): R => [x - w / 2, x + w / 2, z - d / 2, z + d / 2]
const SOLID: R[] = [...[0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap(i => [-1, 1].map(s => box(s * COL, Z0 - BW * i, 1.5, 1.5))), ...LOUNGE.map(([x, z]) => box(x, z, 3, 3.2)), ...GRAND_TABLES.map(([x, z]) => box(x, z, 3.7, 5.2)), box(DESK.x, DESK.z, 4.9, 2.7), box(-3.4, -22.35, 0.9, 0.9), box(3.4, -22.35, 0.9, 0.9), box(BOARD.x, BOARD.z, 2.4, 1.3), ...BLOCKS.map(b => box(...b))]
const SOLID_UP: R[] = [...[0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap(i => [-1, 1].map(s => box(s * COL, Z0 - BW * i, 1.3, 1.3)))]
const inside = (r: R, x: number, z: number) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3]
export const canStand = (floor: number, x: number, z: number) => FREE[floor].some(r => inside(r, x, z)) && !(floor ? SOLID_UP : SOLID).some(r => inside(r, x, z))
/** Move, sliding along whatever is in the way. */
export function slide(floor: number, x: number, z: number, dx: number, dz: number): [number, number] {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12)); for (let i = 0; i < n; i++) { const a = dx / n, b = dz / n; if (canStand(floor, x + a, z + b)) { x += a; z += b } else if (canStand(floor, x + a, z)) x += a; else if (canStand(floor, x, z + b)) z += b; else break } return [x, z]
}
export function nearestStand(floor: number, x: number, z: number): [number, number] { if (canStand(floor, x, z)) return [x, z]; for (let r = 0.2; r < 9; r += 0.2) for (let a = 0; a < 24; a++) { const X = x + Math.cos(a / 24 * 6.283) * r, Z = z + Math.sin(a / 24 * 6.283) * r; if (canStand(floor, X, Z)) return [X, Z] } return [0, -5] }
/** Shortest walk between two spots on one floor, around furniture and railings. */
export function walk(floor: number, a: [number, number], b: [number, number]): [number, number][] {
  const S = 0.4, key = (i: number, j: number) => (i + 40) * 200 + j, at = (i: number, j: number): [number, number] => [i * S, -j * S], ok = new Map<number, boolean>(), free = (i: number, j: number) => { const k = key(i, j); let v = ok.get(k); if (v === undefined) { const [x, z] = at(i, j); v = canStand(floor, x, z); ok.set(k, v) } return v }
  const snap = (p: [number, number]) => { const [x, z] = nearestStand(floor, ...p), i0 = Math.round(x / S), j0 = Math.round(-z / S); for (let r = 0; r < 8; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (free(i0 + i, j0 + j)) return [i0 + i, j0 + j] as const; return [i0, j0] as const }
  const A = snap(a), B = snap(b), best = new Map<number, number>([[key(...A), 0]]), from = new Map<number, readonly [number, number]>(), heap: [number, number, number][] = [[0, ...A]]
  const h = (i: number, j: number) => Math.hypot(i - B[0], j - B[1])
  while (heap.length) {
    let m = 0; for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[m][0]) m = i
    const [, i, j] = heap[m]; heap[m] = heap[heap.length - 1]; heap.pop(); if (i === B[0] && j === B[1]) break; const g = best.get(key(i, j))!
    for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) { if (!p && !q || !free(i + p, j + q) || (p && q && !(free(i + p, j) && free(i, j + q)))) continue; const n = g + Math.hypot(p, q), k = key(i + p, j + q); if (n < (best.get(k) ?? 1e9)) { best.set(k, n); from.set(k, [i, j]); heap.push([n + h(i + p, j + q), i + p, j + q]) } }
  }
  const out: [number, number][] = []; let c: readonly [number, number] | undefined = B; while (c && !(c[0] === A[0] && c[1] === A[1])) { out.push(at(c[0], c[1])); c = from.get(key(c[0], c[1])) } out.push(at(A[0], A[1])); out.reverse()
  // pull the string tight
  const clear = (p: [number, number], q: [number, number]) => { const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.2); for (let i = 1; i < n; i++) if (!canStand(floor, p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n)) return false; return true }
  const t: [number, number][] = [out[0]]; let i = 0; while (i < out.length - 1) { let j = out.length - 1; while (j > i + 1 && !clear(out[i], out[j])) j--; t.push(out[j]); i = j } return t
}
