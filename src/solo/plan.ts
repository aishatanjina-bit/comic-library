import { ARM, SEATS } from '../cafe/plan'
import { WALL, bayZ } from '../library/plan'
/* Sofas, window seats and armchairs: where you sit, where your body is, and where somebody stands who looks at you. The order is the number in the database. */
export interface Solo { id: string; name: string; /** One of the café's own seats, with a table for the cup. */ cafe: boolean; eye: { x: number; y: number; z: number; yaw: number; pitch: number }; body: { x: number; y: number; z: number; ry: number }; stand: { x: number; z: number }; /** Something to click on; the café has its own. */ hit?: [number, number, number, number, number, number]; /** The seat beside this one, on the same sofa, bench or table. */ beside?: number; /** The other end: only offered when somebody already sits at this one. */ other?: boolean }
const PI = Math.PI, X = WALL - 0.06 - 0.55
const cafe = (id: string, name: string, dy: number, stand: { x: number; z: number }): Solo => { const s = SEATS.find(q => q.id === id)!; return { id, name, cafe: true, eye: { x: s.x, y: s.eye, z: s.z, yaw: s.yaw, pitch: s.pitch }, body: { x: s.x, y: dy, z: s.z, ry: s.yaw + PI }, stand } }
const sofa = (id: string, name: string, bay: number, off: number): Solo => { const z = bayZ(bay); return { id, name, cafe: false, eye: { x: X - 0.1, y: 1.14, z: z + off, yaw: PI / 2 - Math.sign(off) * 0.28, pitch: -0.03 }, body: { x: X + 0.02, y: -0.06, z: z + off, ry: -PI / 2 }, stand: { x: X - 2.2, z: z + off * 2.4 }, hit: [1.0, 0.95, 2.1, X, 0.47, z] } }
/** The other end of a sofa, a bench or a table. The furniture is the same; only the place on it is another. */
const end = (id: string, name: string, x: number, z: number, y: number, eye: number, yaw: number, stand: { x: number; z: number }): Solo => ({ id, name, cafe: false, eye: { x, y: eye, z, yaw, pitch: -0.12 }, body: { x, y, z, ry: yaw + PI }, stand, other: true })
const wing = (id: string, name: string, bay: number, off: number): Solo => { const { hit: _, ...s } = sofa(id, name, bay, off); return { ...s, other: true } }
const LIST: Solo[] = [
  cafe('window', 'Window seat', 0.0, { x: 9.8, z: -33.4 }), cafe('sofa', 'Leather sofa', -0.06, { x: 9.6, z: -33.9 }), cafe('round', 'Round table seat', 0.0, { x: 7.9, z: -36.9 }),
  { id: 'armchair', name: 'Armchair', cafe: false, eye: { x: ARM.x + 0.1, y: 1.12, z: ARM.z, yaw: -PI / 2, pitch: -0.08 }, body: { x: ARM.x, y: -0.06, z: ARM.z, ry: PI / 2 }, stand: { x: 9.6, z: -33.9 }, hit: [0.95, 1, 0.95, ARM.x, 0.5, ARM.z] },
  sofa('featured', 'Sofa by Featured Comics', 8.5, 0.42), sofa('arrivals', 'Sofa by New Arrivals', 10.5, -0.42), sofa('popular', 'Sofa by Popular Comics', 12.5, 0.42),
  end('window-2', 'Window seat, other end', 11.72, -33.5, 0, 1.2, 1.62, { x: 9.8, z: -33.4 }), end('sofa-2', 'Leather sofa, other end', 8.85, -31.72, -0.06, 1.1, -0.04, { x: 9.4, z: -33.9 }), end('round-2', 'Round table, other chair', 8.5, -37.9, 0, 1.2, 0.08, { x: 7.0, z: -37.2 }),
  wing('featured-2', 'Sofa by Featured Comics, other end', 8.5, -0.42), wing('arrivals-2', 'Sofa by New Arrivals, other end', 10.5, 0.42), wing('popular-2', 'Sofa by Popular Comics, other end', 12.5, -0.42),
]
/** Which two belong together. The database has the same list. */
const PAIRS = [[0, 7], [1, 8], [2, 9], [4, 10], [5, 11], [6, 12]]
export const SOLO: Solo[] = LIST.map((s, i) => { const p = PAIRS.find(q => q.includes(i)); return p ? { ...s, beside: p[0] === i ? p[1] : p[0] } : s })
export const soloOf = (id: string) => SOLO.findIndex(s => s.id === id)
