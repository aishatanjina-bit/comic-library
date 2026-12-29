// Shared by the picture code: a small seeded random number, the ink colour, and how a cast is described in books.ts.
export type Ctx = CanvasRenderingContext2D
export const INK = '#1c120e'
export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export interface Person {
  skin?: string; hair?: string; style?: 'short' | 'bun' | 'long' | 'bald' | 'curly'
  hat?: 'cap' | 'fedora' | 'crown' | 'turban' | 'goggles' | 'tupi' | 'witch'; hatC?: string
  top: string; low?: string; kind?: 'tunic' | 'coat' | 'dress' | 'sari' | 'robe'; beard?: string; item?: string; trim?: string
}
export interface Beast { c: string; belly?: string; ears?: 'round' | 'point' | 'long' | 'big'; tail?: 'bushy' | 'thin' | 'tuft' | 'short'; mane?: string; stripes?: string; trunk?: boolean; hat?: string }
export type Cast = Record<string, { person?: Person; beast?: Beast; prop?: string; size?: number }>
