/* Where the tables of the Ground Floor stand: x, z, and for the lounge a turn. */
export const LOUNGE: [number, number, number][] = [[-4.1, -25.4, 0.32], [4.1, -25.4, -0.32], [-4.1, -30.4, 0.32], [4.1, -30.4, -0.32], [-4.1, -35.4, 0.32], [4.1, -35.4, -0.32]]
export const GRAND_TABLES: [number, number][] = [[-3.9, -13.4], [3.9, -13.4], [-3.9, -19.2], [3.9, -19.2]]
export const DESK = { x: -4.2, z: -7.4 }, BOARD = { x: 4.4, z: -7.4 }
/** The six chairs of a long table: three on each side, pushed back a little by whoever sat there last. x, z, and the way the chair faces. */
const jig = (i: number, k: number) => (Math.sin(i * 12.9898) * 43758.5453 % 1) * k
export function groupSeat(table: number, seat: number): { x: number; z: number; yaw: number } { const [x, z] = GRAND_TABLES[table], s = seat < 3 ? -1 : 1, n = table * 6 + seat + 1; return { x: x + s * (1.02 + Math.abs(jig(n, 0.14))), z: z + (seat % 3 - 1) * 1.42 + jig(n + 7, 0.05), yaw: -s * Math.PI / 2 + jig(n + 3, 0.28) } }
/** The two chairs of a round table: 0 behind it, 1 at its side. */
export function roundSeat(table: number, chair: number): { x: number; z: number } { const [x, z, turn] = LOUNGE[table], lx = chair ? Math.sign(x) * -0.95 : 0, lz = chair ? 0.1 : -0.93; return { x: x + lx * Math.cos(turn) + lz * Math.sin(turn), z: z - lx * Math.sin(turn) + lz * Math.cos(turn) } }
