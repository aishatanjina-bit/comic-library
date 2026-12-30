/* The coffee corner in numbers: two bays at the back of the Ground Floor, against the right-hand wall.
   `bar` is a frame whose x runs along the counter (towards the front doors) and whose z is the distance from the wall. */
export const WALLX = 12.2, NEAR = -31.0, FAR = -39.9, BAR_Z = -37.65
export const bar = (x: number, z: number): [number, number] => [WALLX - z, BAR_Z + x]
export interface Seat { id: string; name: string; x: number; z: number; eye: number; yaw: number; pitch: number; cup: [number, number, number]; /** Room for a plate beside it. */ plate: [number, number, number] }
export interface CafeTable { x: number; z: number; chairs: { x: number; z: number; ry: number }[] }
const PI = Math.PI
/** Small round tables, 62 cm across. */
export const TABLES: CafeTable[] = [
  { x: 10.93, z: -32.35, chairs: [{ x: 10.22, z: -32.42, ry: PI / 2 + 0.12 }] },
  { x: 10.93, z: -34.3, chairs: [{ x: 10.2, z: -34.22, ry: PI / 2 - 0.2 }] },
  { x: 8.72, z: -34.3, chairs: [{ x: 8.12, z: -33.92, ry: 2.55 }, { x: 9.28, z: -34.72, ry: -0.92 }] },
  { x: 8.55, z: -38.55, chairs: [{ x: 8.5, z: -37.86, ry: PI + 0.1 }, { x: 8.68, z: -39.24, ry: -0.16 }] },
]
export const SOFA = { x: 9.35, z: -31.55 }, LOW = { x: 9.05, z: -32.62 }, ARM = { x: 7.98, z: -32.5 }
/** Where you can sit down with your cup. */
export const SEATS: Seat[] = [
  { id: 'window', name: 'Window table', x: 11.72, z: -34.36, eye: 1.2, yaw: 1.72, pitch: -0.16, cup: [11.03, 0.752, -34.42], plate: [10.87, 0.752, -34.28] },
  { id: 'sofa', name: 'Leather sofa', x: 9.55, z: -31.72, eye: 1.1, yaw: 0.06, pitch: -0.13, cup: [9.27, 0.43, -32.42], plate: [9.085, 0.43, -32.41] },
  { id: 'round', name: 'Round table', x: 8.62, z: -39.2, eye: 1.2, yaw: -2.52, pitch: -0.14, cup: [8.68, 0.752, -38.68], plate: [8.53, 0.752, -38.572] },
]
/** Standing at the counter, and where the finished cup is put down. */
export const COUNTER = { x: 9.02, z: -37.1, yaw: -1.6, pitch: -0.13 }, PICKUP: [number, number, number] = [10.34, 1.0505, -37.7]
/** x, z, width, depth of what you cannot walk through (with a little room for shoulders). */
export const BLOCKS: [number, number, number, number][] = [
  ...TABLES.map((t): [number, number, number, number] => [t.x, t.z, 0.86, 0.86]), ...TABLES.flatMap(t => t.chairs.map((c): [number, number, number, number] => [c.x, c.z, 0.56, 0.56])),
  [SOFA.x, SOFA.z + 0.1, 2.3, 1.3], [LOW.x, LOW.z, 1.0, 1.0], [ARM.x, ARM.z, 1.0, 1.0], [11.9, -33.1, 1.0, 3.9], [11.1, BAR_Z, 2.8, 4.4],
]
/** Printed things share one sheet, drawn when the page loads: [x, y, w, h] on 2048 x 2048. */
export const SHEET = 2048, PRINT = {
  board: [0, 0, 2048, 640], stand: [0, 660, 420, 640], menu: [440, 660, 300, 420], bagA: [760, 660, 220, 320], bagB: [1000, 660, 220, 320], bagC: [1240, 660, 220, 320], dial: [1480, 660, 160, 160], dial2: [1660, 660, 160, 160], screen: [1480, 840, 420, 280], logo: [760, 1000, 220, 220], news: [440, 1320, 520, 700], news2: [980, 1320, 520, 700], jar: [1000, 1000, 220, 140], keys: [1240, 1000, 200, 60], sleeve: [0, 1320, 420, 160], receipt: [1920, 660, 110, 300],
  tag6: [1000, 1160, 240, 130], tag0: [1520, 1320, 240, 130], tag1: [1780, 1320, 240, 130], tag2: [1520, 1470, 240, 130], tag3: [1780, 1470, 240, 130], tag4: [1520, 1620, 240, 130], tag5: [1780, 1620, 240, 130], spinesA: [0, 1500, 420, 260], spinesB: [0, 1780, 420, 260], artA: [1520, 1770, 200, 270], artB: [1740, 1770, 200, 270],
} as const
export type Print = keyof typeof PRINT
