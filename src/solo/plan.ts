import { ARM, SEATS } from '../cafe/plan'
import { WALL, bayZ } from '../library/plan'
/* The seats for one: where you sit, where your body is, and where somebody stands who looks at you. The order is the number in the database. */
export interface Solo { id: string; name: string; /** One of the café's own seats, with a table for the cup. */ cafe: boolean; eye: { x: number; y: number; z: number; yaw: number; pitch: number }; body: { x: number; y: number; z: number; ry: number }; stand: { x: number; z: number }; /** Something to click on; the café has its own. */ hit?: [number, number, number, number, number, number] }
const PI = Math.PI, X = WALL - 0.06 - 0.55
const cafe = (id: string, name: string, dy: number, stand: { x: number; z: number }): Solo => { const s = SEATS.find(q => q.id === id)!; return { id, name, cafe: true, eye: { x: s.x, y: s.eye, z: s.z, yaw: s.yaw, pitch: s.pitch }, body: { x: s.x, y: dy, z: s.z, ry: s.yaw + PI }, stand } }
const sofa = (id: string, name: string, bay: number, off: number): Solo => { const z = bayZ(bay); return { id, name, cafe: false, eye: { x: X - 0.1, y: 1.14, z: z + off, yaw: PI / 2 - Math.sign(off) * 0.28, pitch: -0.03 }, body: { x: X + 0.02, y: -0.06, z: z + off, ry: -PI / 2 }, stand: { x: X - 2.2, z: z + off * 2.4 }, hit: [1.0, 0.95, 2.1, X, 0.47, z] } }
export const SOLO: Solo[] = [
  cafe('window', 'Window seat', 0.0, { x: 9.8, z: -33.4 }), cafe('sofa', 'Leather sofa', -0.06, { x: 9.6, z: -33.9 }), cafe('round', 'Round table seat', 0.0, { x: 7.9, z: -36.9 }),
  { id: 'armchair', name: 'Armchair', cafe: false, eye: { x: ARM.x + 0.1, y: 1.12, z: ARM.z, yaw: -PI / 2, pitch: -0.08 }, body: { x: ARM.x, y: -0.06, z: ARM.z, ry: PI / 2 }, stand: { x: 9.6, z: -33.9 }, hit: [0.95, 1, 0.95, ARM.x, 0.5, ARM.z] },
  sofa('featured', 'Sofa by Featured Comics', 8.5, 0.42), sofa('arrivals', 'Sofa by New Arrivals', 10.5, -0.42), sofa('popular', 'Sofa by Popular Comics', 12.5, 0.42),
]
export const soloOf = (id: string) => SOLO.findIndex(s => s.id === id)
