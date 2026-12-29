import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { AX, BW, COL, FRONT, FRONT_W, FY, LIFT_X, TOP, WALL, Z0, ZB, ZE, ZL, ZS, bayZ } from '../library/plan'
/* The stone and iron of the hall. No textures and no DOM here, so the light bake can load the same geometry. */
export type Mat = 'iron' | 'paint' | 'gold' | 'key' | 'plaster' | 'wood' | 'back' | 'floor' | 'aisle' | 'parquet' | 'step' | 'rail' | 'brass' | 'globe' | 'glass' | 'black' | 'cabin' | 'table' | 'leather' | 'marble'
export const ALBEDO: Record<Mat, [number, number, number]> = { table: [0.13, 0.055, 0.03], leather: [0.05, 0.09, 0.06], marble: [0.68, 0.65, 0.6], iron: [0.05, 0.05, 0.055], paint: [0.66, 0.61, 0.52], gold: [0.6, 0.42, 0.16], key: [0.42, 0.33, 0.17], plaster: [0.74, 0.69, 0.6], wood: [0.2, 0.115, 0.065], back: [0.08, 0.048, 0.03], floor: [0.6, 0.57, 0.52], aisle: [0.36, 0.35, 0.33], parquet: [0.3, 0.17, 0.09], step: [0.66, 0.62, 0.55], rail: [0.22, 0.1, 0.05], brass: [0.5, 0.35, 0.15], globe: [0.9, 0.85, 0.75], glass: [0, 0, 0], black: [0.04, 0.04, 0.04], cabin: [0.3, 0.15, 0.08] }
export interface Inst { mat: Mat; geo: THREE.BufferGeometry; at: THREE.Matrix4[]; tag?: string }
export interface Row { m: THREE.Matrix4; x: number; y: number; w: number; h: number; floor: number; bay: number; show: boolean }
export interface Shell { solid: Map<Mat, THREE.BufferGeometry>; inst: Inst[]; rows: Row[]; lamps: { p: [number, number, number]; k: number }[] }
type P3 = [number, number, number]
const M4 = (x = 0, y = 0, z = 0, ry = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, s, s))
/** Uvs in metres, projected along the face normal, so every texture keeps its real size. */
export function metric(g0: THREE.BufferGeometry, off = 0) {
  const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2); g.computeBoundingBox(); const b = g.boundingBox!, d = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z], long = d.indexOf(Math.max(...d))
  for (let i = 0; i < p.count; i += 3) { const a = [0, 0, 0]; for (let j = 0; j < 3; j++) { a[0] += n.getX(i + j); a[1] += n.getY(i + j); a[2] += n.getZ(i + j) } const q = a.map(Math.abs), k = q.indexOf(Math.max(...q)), ax = [0, 1, 2].filter(t => t !== k), V = ax.includes(long) ? long : ax[1], U = ax.find(t => t !== V)!; for (let j = 0; j < 3; j++) { const v = [p.getX(i + j), p.getY(i + j), p.getZ(i + j)]; uv[(i + j) * 2] = v[U] + off; uv[(i + j) * 2 + 1] = v[V] + off * 1.7 } }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g
}
export class Parts {
  l = new Map<Mat, THREE.BufferGeometry[]>()
  add(m: Mat, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, ry = 0, off = 0) { const q = metric(g.index ? g.toNonIndexed() : g.clone(), off); q.applyMatrix4(M4(x, y, z, ry)); const a = this.l.get(m); if (a) a.push(q); else this.l.set(m, [q]) }
  raw(m: Mat, g: THREE.BufferGeometry) { const a = this.l.get(m); if (a) a.push(g); else this.l.set(m, [g]) }
  box(m: Mat, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) { this.add(m, new THREE.BoxGeometry(w, h, d), x, y, z, ry, x * 0.37 + y * 0.61 + z * 0.23) }
  lathe(m: Mat, prof: number[], x: number, y: number, z: number, seg = 16) { const v: THREE.Vector2[] = []; for (let i = 0; i < prof.length; i += 2) v.push(new THREE.Vector2(prof[i], prof[i + 1])); this.add(m, new THREE.LatheGeometry(v, seg), x, y, z) }
  /** Run a moulding profile (offset, height) from p to q; `o` points out of the wall. */
  run(m: Mat, prof: number[], p: P3, q: P3, o: P3, scale = 1) {
    const P = new THREE.Vector3(...p), Q = new THREE.Vector3(...q), O = new THREE.Vector3(...o), len = P.distanceTo(Q), dir = Q.clone().sub(P).normalize(), up = new THREE.Vector3(0, 1, 0), pos: number[] = [], nor: number[] = [], uv: number[] = []; let acc = 0
    for (let i = 0; i + 3 < prof.length; i += 2) {
      const [a, b, c, d] = prof.slice(i, i + 4).map(v => v * scale), n = O.clone().multiplyScalar(d - b).addScaledVector(up, -(c - a)); if (n.lengthSq() < 1e-9) continue; n.normalize(); const L = Math.hypot(c - a, d - b)
      const A = P.clone().addScaledVector(O, a).addScaledVector(up, b), B = P.clone().addScaledVector(O, c).addScaledVector(up, d), A2 = A.clone().addScaledVector(dir, len), B2 = B.clone().addScaledVector(dir, len)
      const flip = dir.clone().cross(B.clone().sub(A)).dot(n) < 0, t = flip ? [A, B, A2, A2, B, B2] : [A, A2, B, A2, B2, B], w = flip ? [[0, 0], [0, L], [len, 0], [len, 0], [0, L], [len, L]] : [[0, 0], [len, 0], [0, L], [len, 0], [len, L], [0, L]]
      t.forEach((v, k) => { pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); uv.push(w[k][0], w[k][1] + acc) }); acc += L
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); this.raw(m, g)
  }
  merged() { return new Map([...this.l].map(([k, v]) => [k, mergeGeometries(v)!])) }
}
/** A round shaft with twenty concave flutes and a slight swelling. */
function shaft(r: number, h: number, small: boolean) {
  const N = small ? 40 : 60, R = 5, pos: number[] = [], idx: number[] = [], nor: number[] = [], uv: number[] = [], rad = (a: number, t: number) => { const f = Math.abs(Math.sin(a * 10)), end = Math.min(1, t * 14, (1 - t) * 14); return r * (1 - 0.14 * t * t) * (1 - 0.075 * Math.pow(f, 0.7) * end) }
  const T = [0, 0.05, 0.35, 0.7, 0.95, 1]; for (let j = 0; j <= R; j++) for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, t = T[j], q = rad(a, t), e = 0.01, d = (rad(a + e, t) - rad(a - e, t)) / (2 * e); pos.push(Math.cos(a) * q, t * h, Math.sin(a) * q); const nx = Math.cos(a) * q + Math.sin(a) * d, nz = Math.sin(a) * q - Math.cos(a) * d, l = Math.hypot(nx, nz); nor.push(nx / l, 0.02, nz / l); uv.push(i / N * 1.6, t * h) }
  for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g.toNonIndexed()
}
/** One curling acanthus leaf. */
function leaf(w: number, h: number, curl: number) {
  const pos: number[] = [], idx: number[] = [], S = 7; for (let j = 0; j <= S; j++) { const t = j / S, ww = w * Math.sin(Math.min(1, 0.25 + t * 0.95) * Math.PI) ** 0.6 * (1 - 0.18 * (j % 2)), a = t * t * curl, y = h * (t - 0.12 * t * t * curl), z = h * 0.34 * a * a * 0.5 + 0.02 * t; for (const s of [-1, -0.45, 0, 0.45, 1]) pos.push(s * ww / 2, y - Math.abs(s) * 0.03 * t - (t > 0.85 ? h * 0.12 : 0), z - Math.abs(s) * 0.018 + (s === 0 ? -0.012 : 0)) }
  for (let j = 0; j < S; j++) for (let i = 0; i < 4; i++) { const a = j * 5 + i; idx.push(a, a + 1, a + 5, a + 1, a + 6, a + 5) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g
}
function capital(r: number, h: number, gold: Parts, stone: Parts, y: number) {
  stone.lathe('paint', [r * 0.86, 0, r * 0.9, h * 0.06, r * 0.84, h * 0.1, r * 0.86, h * 0.5, r * 1.12, h * 0.82, r * 1.25, h * 0.9], 0, y, 0, 24)
  for (let k = 0; k < 2; k++) for (let i = 0; i < 8; i++) { const a = (i + k * 0.5) / 8 * Math.PI * 2, q = r * (0.9 + k * 0.05); stone.add('paint', leaf(r * 0.62, h * (0.5 + k * 0.28), 1.1), Math.sin(a) * q, y + h * 0.1, Math.cos(a) * q, a) }
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, q = r * 1.28; const v = new THREE.TorusGeometry(h * 0.1, h * 0.035, 5, 10); gold.add('gold', v, Math.sin(a) * q, y + h * 0.8, Math.cos(a) * q, a + Math.PI / 2) }
  stone.box('paint', r * 2.55, h * 0.1, r * 2.55, 0, y + h * 0.95, 0); gold.box('gold', r * 2.62, h * 0.025, r * 2.62, 0, y + h * 0.885, 0); for (let i = 0; i < 4; i++) gold.add('gold', new THREE.SphereGeometry(h * 0.075, 6, 5), Math.sin(i * Math.PI / 2) * r * 1.27, y + h * 0.94, Math.cos(i * Math.PI / 2) * r * 1.27)
}
/** A metre of wrought iron: palmette, scrolls and rosettes. */
function ironwork(small: boolean) {
  const P = new Parts(), tube = (pts: number[], r = 0.011) => { const v: THREE.Vector3[] = []; for (let i = 0; i < pts.length; i += 2) v.push(new THREE.Vector3(pts[i], pts[i + 1], 0)); const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v), small ? 5 : 7, r, 3); P.add('iron', g) }
  for (const y of [0.035, 0.15, 0.86, 0.96]) P.box('iron', 1, 0.022, 0.026, 0, y, 0); for (const x of [-0.5, 0]) P.box('iron', x ? 0.022 : 0.016, 0.95, 0.022, x, 0.5, 0)
  for (const c of [-0.25, 0.25]) {
    for (const a of [-1, 1]) { tube([c, 0.17, c + a * 0.05, 0.42, c + a * 0.14, 0.6, c + a * 0.19, 0.55, c + a * 0.155, 0.5]); tube([c, 0.17, c + a * 0.09, 0.3, c + a * 0.19, 0.38, c + a * 0.225, 0.31, c + a * 0.17, 0.28]); tube([c, 0.17, c + a * 0.025, 0.5, c + a * 0.075, 0.74, c + a * 0.115, 0.72]); if (!small) { tube([c + a * 0.24, 0.16, c + a * 0.13, 0.19, c + a * 0.17, 0.245, c + a * 0.21, 0.215]); tube([c + a * 0.24, 0.85, c + a * 0.16, 0.8, c + a * 0.2, 0.71, c + a * 0.235, 0.75]) } }
    tube([c, 0.17, c, 0.8], 0.013); P.add('gold', new THREE.OctahedronGeometry(0.024), c, 0.8, 0); P.add('gold', new THREE.OctahedronGeometry(0.03), c, 0.2, 0.01)
  }
  for (let i = 0; i < 7; i++) { const x = -0.43 + i * 0.143; P.add('iron', new THREE.TorusGeometry(0.034, 0.007, 3, 7), x, 0.092, 0); P.add('iron', new THREE.TorusGeometry(0.03, 0.007, 3, 7), x, 0.91, 0) } return P.merged()
}
const CORNICE = [0, 0, 0.05, 0, 0.05, 0.05, 0.09, 0.08, 0.09, 0.13, 0.15, 0.17, 0.21, 0.19, 0.21, 0.25, 0.27, 0.29, 0.29, 0.33, 0.29, 0.37, 0, 0.37]
const CASE = [0, 0, 0.03, 0.01, 0.03, 0.05, 0.08, 0.08, 0.13, 0.1, 0.13, 0.15, 0.17, 0.18, 0.17, 0.22, 0, 0.22]
/** Shelf heights. `show` are the two at eye level, where comics also stand face out. */
export const ROWS = { low: [0.12, 0.56], show: [1.0, 1.6], high: [2.2, 2.7] }
function bookcase(W: number) {
  const P = new Parts(), D = 0.46, half = W / 2, inner = half - 0.12, rows: [number, number, number, number, boolean][] = []
  P.box('back', W, 3.5, 0.03, 0, 1.75, 0.015); for (const x of [-half + 0.06, half - 0.06]) { P.box('wood', 0.16, 3.4, D + 0.03, x, 1.7, D / 2); P.box('wood', 0.09, 2.9, 0.02, x, 1.7, D + 0.035); P.box('brass', 0.12, 0.03, 0.03, x, 3.2, D + 0.045) }
  P.box('wood', W, 0.1, D + 0.05, 0, 0.05, D / 2); P.box('wood', W, 0.4, D + 0.02, 0, 3.52, D / 2); P.run('wood', CASE, [-half, 3.7, D], [half, 3.7, D], [0, 0, 1]); P.box('wood', W, 0.03, D + 0.17, 0, 3.92, D / 2 + 0.085)
  for (const s of [-1, 1]) P.box('wood', 0.07, 3.22, D, s * 1.15, 1.71, D / 2)
  for (const [y, h, show] of [[ROWS.low[0], 0.41, 0], [ROWS.low[1], 0.41, 0], [ROWS.show[0], 0.565, 1], [ROWS.show[1], 0.565, 1], [ROWS.high[0], 0.465, 0], [ROWS.high[1], 0.56, 0]] as const) for (const [a, b] of [[-inner, -1.185], [-1.115, 1.115], [1.185, inner]]) { P.box('wood', b - a, 0.034, D - 0.03, (a + b) / 2, y - 0.017, D / 2 + 0.005); P.box('wood', b - a, 0.052, 0.022, (a + b) / 2, y - 0.024, D - 0.015); P.box('brass', b - a, 0.012, 0.006, (a + b) / 2, y - 0.024, D - 0.002); rows.push([a + 0.005, b - 0.005, y, h, !!show]) }
  return { parts: P.merged(), rows }
}
export function buildShell(small: boolean): Shell {
  const S = new Parts(), inst: Inst[] = [], rows: Row[] = [], lamps: Shell['lamps'] = [], put = (parts: Map<Mat, THREE.BufferGeometry>, at: THREE.Matrix4[], tag?: string) => { if (at.length) for (const [mat, geo] of parts) inst.push({ mat, geo, at, tag }) }
  const edges = Array.from({ length: 9 }, (_, i) => Z0 - BW * i)
  /* floors */
  S.box('floor', WALL * 2, 0.1, FRONT - ZE, 0, -0.05, (ZE + FRONT) / 2); { const g = new THREE.PlaneGeometry(3.2, 39).rotateX(-Math.PI / 2); S.add('aisle', g, 0, 0.004, -20.5) }
  for (const y of FY.slice(1)) {
    for (const s of [-1, 1]) { S.box('parquet', WALL - AX, 0.02, -ZS + FRONT, s * (WALL + AX) / 2, y - 0.01, (ZS + FRONT) / 2); S.box('plaster', WALL - AX, 0.26, -ZS + FRONT, s * (WALL + AX) / 2, y - 0.15, (ZS + FRONT) / 2) }
    S.box('parquet', AX * 2, 0.02, ZB - ZS, 0, y - 0.01, (ZB + ZS) / 2); S.box('plaster', AX * 2, 0.26, ZB - ZS, 0, y - 0.15, (ZB + ZS) / 2)
    S.box('parquet', AX * 2, 0.02, FRONT - Z0, 0, y - 0.01, (FRONT + Z0) / 2); S.box('plaster', AX * 2, 0.26, FRONT - Z0, 0, y - 0.15, (FRONT + Z0) / 2)
  }
  /* piers below, fluted columns above */
  { const P = new Parts(), r = 0.27; P.box('paint', 0.98, 0.22, 0.98, 0, 0.11, 0); P.box('paint', 0.86, 0.12, 0.86, 0, 0.28, 0); P.box('paint', 0.76, 0.66, 0.76, 0, 0.67, 0); P.box('paint', 0.9, 0.1, 0.9, 0, 1.05, 0); P.box('paint', 0.8, 0.07, 0.8, 0, 1.13, 0); P.box('gold', 0.81, 0.02, 0.81, 0, 1.175, 0)
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, x = Math.sin(a), z = Math.cos(a); P.box('paint', 0.5, 0.42, 0.03, x * 0.385, 0.67, z * 0.385, a); P.add('gold', new THREE.TorusGeometry(0.1, 0.014, 6, 20), x * 0.405, 0.67, z * 0.405, a); P.add('paint', new THREE.SphereGeometry(0.07, 10, 6), x * 0.4, 0.67, z * 0.4) }
    P.box('paint', 0.6, 2.75, 0.6, 0, 2.55, 0); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; for (let k = -2; k <= 2; k++) { const u = k * 0.1; P.box('paint', 0.045, 2.35, 0.03, Math.cos(a) * u + Math.sin(a) * 0.31, 2.55, -Math.sin(a) * u + Math.cos(a) * 0.31, a) } }
    P.box('gold', 0.66, 0.03, 0.66, 0, 3.86, 0); const c = new Parts(); capital(0.31, 0.56, P, c, 3.9); for (const [m, l] of c.l) l.forEach(g => P.raw(m, g)); P.box('paint', 0.78, 0.16, 0.78, 0, 4.54, 0); P.box('paint', 0.66, 0.9, 0.66, 0, 5.0, 0); P.box('gold', 0.7, 0.025, 0.7, 0, 4.7, 0)
    put(P.merged(), edges.flatMap(z => [-1, 1].map(s => M4(s * COL, 0, z))))
    const U = new Parts(), H = 5; U.box('paint', 0.66, 0.12, 0.66, 0, 0.06, 0); U.box('paint', 0.56, 0.78, 0.56, 0, 0.5, 0); U.box('paint', 0.66, 0.1, 0.66, 0, 0.94, 0); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; U.box('paint', 0.36, 0.56, 0.02, Math.sin(a) * 0.285, 0.5, Math.cos(a) * 0.285, a); U.add('gold', new THREE.SphereGeometry(0.035, 8, 6), Math.sin(a) * 0.3, 0.5, Math.cos(a) * 0.3) }
    U.lathe('paint', [r * 1.24, 0, r * 1.24, 0.05, r * 1.14, 0.08, r * 1.05, 0.1, r * 1.16, 0.14, r * 1.16, 0.17, r * 1.02, 0.2], 0, 0.99, 0, 32); U.raw('paint', shaft(r, 2.35, small).applyMatrix4(M4(0, 1.18, 0))); U.lathe('gold', [r * 0.9, 0, r * 0.98, 0.02, r * 0.9, 0.045], 0, 3.46, 0, 32)
    const c2 = new Parts(); capital(r, 0.48, U, c2, 3.52); for (const [m, l] of c2.l) l.forEach(g => U.raw(m, g)); U.box('paint', 0.7, 0.12, 0.7, 0, 4.06, 0); U.box('paint', 0.56, H - 4.1, 0.56, 0, (H + 4.1) / 2, 0); U.box('gold', 0.61, 0.022, 0.61, 0, 4.16, 0)
    put(U.merged(), FY.slice(1).flatMap(y => edges.flatMap(z => [-1, 1].map(s => M4(s * COL, y, z))))) }
  /* arches and entablatures */
  { const arch = (H: number, spring: number, rise: number) => { const w = BW - 0.56, P = new Parts(), s = new THREE.Shape(), h = w / 2, c = new THREE.EllipseCurve(0, spring, h, rise, 0, Math.PI); s.moveTo(-h, H); s.lineTo(-h, spring); c.getPoints(24).reverse().forEach(p => s.lineTo(p.x, p.y)); s.lineTo(h, H); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: false }); g.translate(0, 0, -0.18); P.add('paint', g)
      for (const z of [-0.2, 0.2]) { const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c.getPoints(24).map(p => new THREE.Vector3(p.x * 0.985, p.y, z))), 20, 0.028, 4); P.add('gold', t); const t2 = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c.getPoints(24).map(p => new THREE.Vector3(p.x * 0.985, p.y + 0.09, z * 0.93))), 20, 0.03, 4); P.add('paint', t2) }
      P.box('paint', 0.3, 0.42, 0.5, 0, spring + rise + 0.1, 0); P.box('paint', 0.22, 0.3, 0.56, 0, spring + rise + 0.1, 0); P.add('gold', new THREE.SphereGeometry(0.06, 10, 8), 0, spring + rise + 0.1, 0.29); return P.merged() }
    const mids = Array.from({ length: 8 }, (_, i) => bayZ(i)); put(arch(5.55, 4.6, 0.55), mids.flatMap(z => [-1, 1].map(s => M4(s * COL, 0, z, -s * Math.PI / 2)))); put(arch(4.76, 4.05, 0.42), FY.slice(1).flatMap(y => mids.flatMap(z => [-1, 1].map(s => M4(s * COL, y, z, -s * Math.PI / 2))))) }
  const band = (y: number, p: [number, number], q: [number, number], o: P3) => { // floor edge: egg-and-dart, Greek key, lip
    const at = (k: [number, number], yy: number, d = 0): P3 => [k[0] + o[0] * d, yy, k[1] + o[2] * d]; S.run('paint', [0, 0, 0.05, 0.01, 0.05, 0.05, 0.1, 0.09, 0.1, 0.13, 0, 0.13], at(p, y - 0.5), at(q, y - 0.5), o); S.run('key', [0.05, 0, 0.05, 0.22], at(p, y - 0.37), at(q, y - 0.37), o); S.run('paint', [0.05, 0, 0.1, 0.02, 0.13, 0.05, 0.17, 0.07, 0.17, 0.12, 0, 0.12, 0, 0.16], at(p, y - 0.15), at(q, y - 0.15), o); S.run('gold', [0.052, 0, 0.066, 0.01, 0.052, 0.02], at(p, y - 0.385), at(q, y - 0.385), o) }
  const panels: THREE.Matrix4[] = [], handrail = (p: P3, q: P3) => { const P = new THREE.Vector3(...p), Q = new THREE.Vector3(...q), L = P.distanceTo(Q), g = new THREE.BoxGeometry(L, 0.05, 0.12), g2 = new THREE.BoxGeometry(L, 0.03, 0.07), m = new THREE.Matrix4().makeBasis(Q.clone().sub(P).normalize(), new THREE.Vector3(0, 1, 0), new THREE.Vector3().crossVectors(Q.clone().sub(P).normalize(), new THREE.Vector3(0, 1, 0)).normalize()); for (const [k, dy, mt] of [[g, 0.03, 'rail'], [g2, 0.065, 'rail']] as const) { const u = metric(k.toNonIndexed(), p[0] + p[2]); u.applyMatrix4(m); u.translate((P.x + Q.x) / 2, (P.y + Q.y) / 2 + dy, (P.z + Q.z) / 2); S.raw(mt, u) } }
  const railing = (y: number, x0: number, z0: number, x1: number, z1: number) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1)), k = L / n, a = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; panels.push(M4(x0 + (x1 - x0) * t, y + 0.02, z0 + (z1 - z0) * t, a).multiply(new THREE.Matrix4().makeScale(k, 1, 1))) } handrail([x0, y + 1, z0], [x1, y + 1, z1]) }
  for (const y of FY.slice(1)) {
    for (const s of [-1, 1]) { band(y, [s * (AX + 0.05), Z0], [s * (AX + 0.05), ZB], [-s, 0, 0]); for (let i = 0; i < 8; i++) railing(y, s * AX, edges[i] - 0.33, s * AX, edges[i + 1] + 0.33) }
    band(y, [-AX, ZB], [AX, ZB], [0, 0, 1]); railing(y, -AX + 0.05, ZB, AX - 0.05, ZB); band(y, [-AX, Z0], [AX, Z0], [0, 0, -1]); railing(y, -AX + 0.05, Z0, AX - 0.05, Z0); band(y, [-AX, ZS], [AX, ZS], [0, 0, -1])
    for (const s of [-1, 1]) { railing(y, s * 4.9, ZS, s * (AX - 0.05), ZS); railing(y, s * 2.05, ZS, s * 2.4, ZS) }
  }
  railing(FY[3], -2.05, ZS, 2.05, ZS)
  /* gallery ceilings and walls */
  for (let f = 0; f < 4; f++) {
    const y = FY[f], top = f < 3 ? FY[f + 1] - 0.28 : TOP
    for (const s of [-1, 1]) {
      for (const z of edges) { S.box('paint', WALL - COL, 0.26, 0.34, s * (WALL + COL) / 2, top - 0.13, z); S.box('gold', WALL - COL - 0.3, 0.018, 0.36, s * (WALL + COL) / 2, top - 0.27, z) }
      for (const z of [...Array(8).keys()].map(bayZ)) { S.run('plaster', [0, 0, 0.05, 0.02, 0.09, 0.08, 0.16, 0.11, 0.16, 0.16], [s * WALL, top - 0.16, z + BW / 2], [s * WALL, top - 0.16, z - BW / 2], [-s, 0, 0]); S.run('plaster', [0, 0, 0.05, 0.02, 0.09, 0.08, 0.16, 0.11, 0.16, 0.16], [s * (COL + 0.18), top - 0.16, z + BW / 2], [s * (COL + 0.18), top - 0.16, z - BW / 2], [s, 0, 0]) }
      S.box('plaster', 0.1, top - y, FRONT - ZS, s * (WALL + 0.05), (y + top) / 2, (ZS + FRONT) / 2); S.box('wood', 0.03, 0.24, -Z0 + FRONT - 0.1, s * (WALL - 0.02), y + 0.12, (FRONT + Z0) / 2)
    }
  }
  for (const s of [-1, 1]) S.box('plaster', WALL - COL, 0.1, -ZS + FRONT, s * (WALL + COL) / 2, TOP + 0.05, (ZS + FRONT) / 2)
  /* crown, cove and skylight */
  const CX = 4.7, CY = 24.4
  for (const s of [-1, 1]) {
    const o: P3 = [-s, 0, 0], x = s * (AX + 0.1); S.run('paint', [0, 0, 0.04, 0, 0.04, 0.16, 0.08, 0.2, 0.08, 0.5, 0.12, 0.52], [x, TOP - 0.55, FRONT], [x, TOP - 0.55, ZE], o); S.run('key', [0.1, 0, 0.1, 0.24], [x, TOP - 0.05, FRONT], [x, TOP - 0.05, ZE], o); S.run('paint', CORNICE, [x, TOP + 0.2, FRONT], [x, TOP + 0.2, ZE], o, 1.25); S.run('gold', [0.3, 0, 0.33, 0.012, 0.3, 0.03], [x, TOP + 0.44, FRONT], [x, TOP + 0.44, ZE], o)
    const cove: number[] = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI / 2; cove.push((1 - Math.cos(a)) * (AX + 0.1 - CX), 0.6 + Math.sin(a) * (CY - TOP - 0.6)) } S.run('plaster', cove, [x, TOP, FRONT], [x, TOP, ZE], o)
    for (let i = 0; i < edges.length + 2; i++) { const z = i < 9 ? edges[i] : [ZS - 2, ZE + 0.6][i - 9]; if (z === undefined) continue; for (const [r, m, dz] of [[0.13, 'plaster', 0], [0.035, 'gold', 0.17], [0.035, 'gold', -0.17]] as const) { const pts: THREE.Vector3[] = []; for (let k = 0; k <= 12; k++) { const a = k / 12 * Math.PI / 2; pts.push(new THREE.Vector3(s * (AX + 0.1 - (1 - Math.cos(a)) * (AX + 0.1 - CX) - 0.05), TOP + 0.62 + Math.sin(a) * (CY - TOP - 0.66), z + dz)) } S.add(m, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, r, 6)) } S.lathe('gold', [0, -0.5, 0.05, -0.42, 0.11, -0.25, 0.07, -0.12, 0.14, -0.02, 0.16, 0.06], s * CX, CY - 0.12, z, 12) }
  }
  { const beam = (x0: number, z0: number, x1: number, z1: number, w: number) => { const horiz = z0 === z1, L = Math.abs(horiz ? x1 - x0 : z1 - z0), x = (x0 + x1) / 2, z = (z0 + z1) / 2; const b = (m: Mat, W: number, h: number, y: number) => S.box(m, horiz ? L : W, h, horiz ? W : L, x, y, z); b('plaster', w, 0.34, CY + 0.05); b('gold', w + 0.07, 0.035, CY + 0.12); b('gold', w * 0.45, 0.05, CY - 0.14) }
    for (const x of [-CX, -1.75, 1.75, CX]) beam(x, FRONT, x, ZE, Math.abs(x) === CX ? 0.42 : 0.3); const zs = [FRONT + 0.1, ...edges, ZS - 2, ZE + 0.1]; for (const z of zs) beam(-CX, z, CX, z, 0.3)
    const g = new THREE.PlaneGeometry(CX * 2, -ZE + FRONT).rotateX(Math.PI / 2); S.add('glass', g, 0, CY + 0.24, (ZE + FRONT) / 2)
    for (let i = 0; i < zs.length - 1; i++) { S.box('iron', CX * 2, 0.04, 0.035, 0, CY + 0.2, (zs[i] + zs[i + 1]) / 2); for (const x of [-3.2, 0, 3.2]) S.box('iron', 0.035, 0.04, Math.abs(zs[i] - zs[i + 1]), x, CY + 0.2, (zs[i] + zs[i + 1]) / 2) } }
  /* front wall */
  { const w = new THREE.Shape(); w.moveTo(-WALL, 0); w.lineTo(WALL, 0); w.lineTo(WALL, CY + 0.4); w.lineTo(-WALL, CY + 0.4); w.closePath(); const h = new THREE.Path(), R = 2.2; h.moveTo(-R, 0); h.lineTo(-R, 4.3); h.absarc(0, 4.3, R, Math.PI, 0, true); h.lineTo(R, 0); h.closePath(); w.holes.push(h); S.add('plaster', new THREE.ShapeGeometry(w, 24).rotateY(Math.PI), 0, 0, FRONT - 0.02) }
  { const t = (r: number, d: number, m: Mat, z: number) => { const s = new THREE.Shape(), o = 2.2 + r; s.moveTo(-o, 0); s.lineTo(-o, 4.3); s.absarc(0, 4.3, o, Math.PI, 0, true); s.lineTo(o, 0); s.closePath(); const q = new THREE.Path(), i = 2.2; q.moveTo(-i, 0); q.lineTo(-i, 4.3); q.absarc(0, 4.3, i, Math.PI, 0, true); q.lineTo(i, 0); s.holes.push(q); S.add(m, new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 24 }), 0, 0, z - d) }; t(0.42, 0.14, 'wood', FRONT); t(0.12, 0.2, 'brass', FRONT) }
  /* far end: stair hall, lifts, great window */
  for (const s of [-1, 1]) { const op = new THREE.Shape(); op.moveTo(0, 0); op.lineTo(WALL - AX, 0); op.lineTo(WALL - AX, TOP + 0.1); op.lineTo(0, TOP + 0.1); op.closePath(); for (const y of FY) { const c = LIFT_X - AX, q = new THREE.Path(); q.moveTo(c - 0.95, y); q.lineTo(c - 0.95, y + 2.6); q.lineTo(c + 0.95, y + 2.6); q.lineTo(c + 0.95, y); q.closePath(); op.holes.push(q) } const g = new THREE.ShapeGeometry(op); if (s < 0) { g.scale(-1, 1, 1); const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a) } g.computeVertexNormals() } S.add('paint', g, s * AX, 0, ZS)
    S.box('plaster', 0.12, CY, ZS - ZE, s * (AX + 0.06), CY / 2, (ZS + ZE) / 2)
    for (const y of FY) { const x = s * LIFT_X; for (const k of [-1, 1]) { S.box('brass', 0.16, 2.72, 0.14, x + k * 1.03, y + 1.36, ZS + 0.05); S.box('wood', 0.22, 2.9, 0.1, x + k * 1.22, y + 1.45, ZS + 0.04) } S.box('brass', 2.22, 0.16, 0.14, x, y + 2.68, ZS + 0.05); S.box('wood', 2.66, 0.62, 0.12, x, y + 3.1, ZS + 0.05); S.run('wood', CASE, [x - 1.4, y + 3.4, ZS + 0.1], [x + 1.4, y + 3.4, ZS + 0.1], [0, 0, 1]) }
    // shaft
    S.box('black', 0.05, TOP, 2.3, s * (LIFT_X - 1.15), TOP / 2, ZS - 1.2); S.box('black', 0.05, TOP, 2.3, s * (LIFT_X + 1.15), TOP / 2, ZS - 1.2); S.box('black', 2.3, TOP, 0.05, s * LIFT_X, TOP / 2, ZS - 2.35); for (const y of FY.slice(1)) S.box('brass', 1.9, 0.06, 0.03, s * LIFT_X, y - 0.03, ZS - 0.02) }
  { const w = new THREE.Shape(); w.moveTo(-AX, 0); w.lineTo(AX, 0); w.lineTo(AX, CY + 0.4); w.lineTo(-AX, CY + 0.4); w.closePath(); const R = 2.7, h = new THREE.Path(); h.moveTo(-R, 9.2); h.lineTo(-R, 18.6); h.absarc(0, 18.6, R, Math.PI, 0, true); h.lineTo(R, 9.2); h.closePath(); w.holes.push(h); S.add('plaster', new THREE.ShapeGeometry(w, 24), 0, 0, ZE)
    const gl = new THREE.PlaneGeometry(R * 2, 12.6); S.add('glass', gl, 0, 15.3, ZE - 0.12); for (let i = -2; i <= 2; i++) S.box('iron', 0.05, 12.4, 0.06, i * 0.9, 15.3, ZE - 0.06); for (let i = 0; i < 9; i++) S.box('iron', R * 2, 0.05, 0.05, 0, 10 + i * 1.3, ZE - 0.06)
    const arc = (r: number, k: number, m: Mat) => { const p: THREE.Vector3[] = [new THREE.Vector3(-r, 9.1, 0)]; for (let i = 0; i <= 20; i++) { const a = Math.PI - i / 20 * Math.PI; p.push(new THREE.Vector3(Math.cos(a) * r, 18.6 + Math.sin(a) * r, 0)) } p.push(new THREE.Vector3(r, 9.1, 0)); S.add(m, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, false, 'catmullrom', 0.1), 70, k, 6), 0, 0, ZE + 0.04) }; arc(R + 0.16, 0.13, 'paint'); arc(R + 0.02, 0.04, 'gold'); arc(R + 0.36, 0.05, 'gold'); S.box('paint', R * 2 + 1, 0.22, 0.3, 0, 9.05, ZE + 0.12)
    for (const s of [-1, 1]) for (const y of [2.4, 8, 13]) { S.box('paint', 2.4, 3.6, 0.05, s * 5.2, y + 1.6, ZE + 0.03); S.box('plaster', 2.1, 3.3, 0.06, s * 5.2, y + 1.6, ZE + 0.04) } }
  /* the grand staircase: one flight up to a landing, two back to the gallery, three storeys high */
  const steps: THREE.Matrix4[] = [], stepsN: THREE.Matrix4[] = [], bal: THREE.Matrix4[] = []
  for (let f = 0; f < 3; f++) {
    const y0 = FY[f], H = FY[f + 1] - y0, n = H > 5.5 ? 17 : 15, rise = H / 2 / n, run = (ZS - ZL) / n, yl = y0 + H / 2
    for (let i = 0; i < n; i++) { steps.push(new THREE.Matrix4().makeTranslation(0, y0 + (i + 1) * rise, ZS - (i + 0.5) * run).multiply(new THREE.Matrix4().makeScale(4, rise, run))); for (const s of [-1, 1]) stepsN.push(new THREE.Matrix4().makeTranslation(s * 3.65, yl + (i + 1) * rise, ZL + (i + 0.5) * run).multiply(new THREE.Matrix4().makeScale(2.4, rise, run))) }
    S.box('step', 9.8, 0.12, ZL - ZE, 0, yl - 0.06, (ZL + ZE) / 2); S.box('plaster', 9.8, 0.24, ZL - ZE, 0, yl - 0.24, (ZL + ZE) / 2); band(yl, [-4.9, ZL], [4.9, ZL], [0, 0, 1])
    const slope = Math.atan2(H / 2, ZS - ZL), Ls = Math.hypot(H / 2, ZS - ZL), slab = (x: number, w: number, dir: number, yb: number) => { const g = new THREE.BoxGeometry(w, 0.16, Ls).toNonIndexed(); metric(g); g.rotateX(dir * slope); g.translate(x, yb + H / 4 - 0.15, (ZS + ZL) / 2); S.raw('plaster', g); for (const k of [-1, 1]) { const b = new THREE.BoxGeometry(0.09, 0.42, Ls + 0.1).toNonIndexed(); metric(b); b.rotateX(dir * slope); b.translate(x + k * (w / 2 + 0.04), yb + H / 4 - 0.02, (ZS + ZL) / 2); S.raw('paint', b); const q = new THREE.BoxGeometry(0.1, 0.035, Ls + 0.1).toNonIndexed(); metric(q); q.rotateX(dir * slope); q.translate(x + k * (w / 2 + 0.04), yb + H / 4 + 0.13, (ZS + ZL) / 2); S.raw('gold', q) } }
    slab(0, 4, 1, y0); for (const s of [-1, 1]) slab(s * 3.65, 2.4, -1, yl)
    const flight = (x: number, z1: number, y1: number, z2: number, y2: number) => { const m = Math.round(Math.abs(z2 - z1) / 0.17); for (let i = 0; i <= m; i++) { const t = i / m; bal.push(M4(x, y1 + (y2 - y1) * t + 0.12, z1 + (z2 - z1) * t)) } handrail([x, y1 + 1.0, z1], [x, y2 + 1.0, z2]) }
    for (const s of [-1, 1]) { flight(s * 2.04, ZS, y0, ZL, yl); flight(s * 2.41, ZL, yl, ZS, y0 + H); flight(s * 4.89, ZL, yl, ZS, y0 + H); for (const [x, z, y] of [[2.04, ZS + 0.12, y0], [2.2, ZL - 0.05, yl], [4.89, ZL - 0.05, yl], [4.89, ZS + 0.08, y0 + H], [2.41, ZS + 0.08, y0 + H]]) { S.box('paint', 0.24, 1.1, 0.24, s * x, y + 0.55, z); S.box('gold', 0.28, 0.03, 0.28, s * x, y + 1.1, z); S.add('gold', new THREE.SphereGeometry(0.1, 14, 10), s * x, y + 1.24, z) } railing(yl, s * 4.89, ZL - 0.1, s * 4.89, ZE + 0.1) }
    for (const s of [-1, 1]) if (!f) S.lathe('paint', [0.3, 0, 0.3, 0.12, 0.22, 0.2, 0.2, 0.3, 0.17, yl - 0.75, 0.26, yl - 0.55, 0.3, yl - 0.4], s * 4.6, 0, ZL - 0.4, 20)
  }
  { const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(); g.translate(0, -0.5, 0); const nose = new THREE.BoxGeometry(1.012, 0.2, 1.1).toNonIndexed(); nose.translate(0, -0.1, 0.03), nose; for (const [at, flip] of [[steps, 1], [stepsN, -1]] as const) { const a = metric(g.clone()), b = metric(nose.clone().applyMatrix4(new THREE.Matrix4().makeScale(1, 1, 1))); if (flip < 0) b.translate(0, 0, -0.06); inst.push({ mat: 'step', geo: mergeGeometries([a, b])!, at, tag: 'steps' }) }
    const b = new Parts(), t = (pts: number[]) => { const v: THREE.Vector3[] = []; for (let i = 0; i < pts.length; i += 2) v.push(new THREE.Vector3(0, pts[i + 1], pts[i])); b.add('iron', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v), small ? 4 : 6, 0.009, 3)) }; b.box('iron', 0.018, 0.94, 0.018, 0, 0.45, 0); t([0, 0.18, 0.06, 0.32, 0.03, 0.44, 0, 0.4]); t([0, 0.72, -0.06, 0.58, -0.03, 0.46, 0, 0.5]); b.add('gold', new THREE.OctahedronGeometry(0.026), 0, 0.45, 0); put(b.merged(), bal, 'iron') }
  put(ironwork(small), panels, 'iron')
  /* bookcases */
  const cases = (W: number, at: { m: THREE.Matrix4; f: number; b: number }[]) => { const c = bookcase(W); put(c.parts, at.map(a => a.m), 'case'); for (const a of at) for (const [x0, x1, y, h, show] of c.rows) rows.push({ m: a.m.clone().multiply(M4(x0, y, 0)), x: x0, y, w: x1 - x0, h, floor: a.f, bay: a.b, show }) }
  const side = (f: number, b: number) => ({ m: M4((b < 8 ? -1 : 1) * WALL, FY[f], bayZ(b), b < 8 ? Math.PI / 2 : -Math.PI / 2), f, b }), front = (f: number, b: number) => ({ m: M4((b - 17.5) * FRONT_W, FY[f], FRONT - 0.02, Math.PI), f, b }), all: ReturnType<typeof side>[] = []
  for (let f = 0; f < 4; f++) for (let b = 0; b < 16; b++) if (f || b < 8) all.push(side(f, b)); cases(BW, all); cases(FRONT_W, [1, 2, 3].flatMap(f => [16, 17, 18, 19].map(b => front(f, b))))
  /* lamps: twin globes on the piers, a globe under each gallery ceiling, three chandeliers */
  { const g = new Parts(); g.lathe('brass', [0.11, 0, 0.12, 0.03, 0.05, 0.05], 0, -0.02, 0, 14); g.box('brass', 0.05, 0.34, 0.05, 0, 0, 0.02); for (const s of [-1, 1]) { g.add('brass', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0.03), new THREE.Vector3(s * 0.1, -0.08, 0.18), new THREE.Vector3(s * 0.19, 0.02, 0.24)]), 8, 0.014, 6)); g.lathe('brass', [0.02, -0.04, 0.07, 0, 0.075, 0.03], s * 0.19, 0.03, 0.24, 12); g.add('globe', new THREE.SphereGeometry(0.115, 14, 10), s * 0.19, 0.16, 0.24) } const at: THREE.Matrix4[] = []; for (const z of edges) for (const s of [-1, 1]) { at.push(M4(s * (COL - 0.33), 2.75, z, -s * Math.PI / 2)); lamps.push({ p: [s * (COL - 0.62), 2.95, z], k: 1.5 }) } for (const y of FY.slice(1)) for (const x of [-1.6, 1.6]) { at.push(M4(x, y - 0.75, ZB + 0.02, 0)); lamps.push({ p: [x, y - 0.55, ZB + 0.35], k: 1.3 }) } for (const y of [2.9, 8.3, 13.3]) for (const s of [-1, 1]) { at.push(M4(s * 3.9, y + 2.15, ZE + 0.1, 0)); lamps.push({ p: [s * 3.9, y + 2.35, ZE + 0.55], k: 3.4 }); at.push(M4(s * (AX - 0.03), y - 0.6, ZL + 1.4, -s * Math.PI / 2)); lamps.push({ p: [s * (AX - 0.45), y - 0.4, ZL + 1.4], k: 2.6 }) } put(g.merged(), at)
    const c = new Parts(); c.lathe('brass', [0.12, 0, 0.13, -0.03, 0.03, -0.05, 0.02, -0.42, 0.09, -0.45, 0.1, -0.48], 0, 0, 0, 14); c.add('globe', new THREE.SphereGeometry(0.17, 14, 10).scale(1, 0.85, 1), 0, -0.6, 0); const ca: THREE.Matrix4[] = []; for (let f = 0; f < 4; f++) for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { const y = (f < 3 ? FY[f + 1] - 0.28 : TOP) - (f ? 0 : 0.7); if (!f) S.box('brass', 0.03, 0.72, 0.03, s * 9.7, y + 0.35, bayZ(i)); ca.push(M4(s * 9.7, y, bayZ(i))); lamps.push({ p: [s * 9.7, y - 0.75, bayZ(i)], k: 3.6 }) } for (let f = 0; f < 4; f++) for (const s of [-1, 1]) { const y = (f < 3 ? FY[f + 1] - 0.28 : TOP) - (f ? 0 : 0.7); if (!f) S.box('brass', 0.03, 0.72, 0.03, s * LIFT_X, y + 0.35, ZS + 1.1); ca.push(M4(s * LIFT_X, y, ZS + 1.1)); lamps.push({ p: [s * LIFT_X, y - 0.75, ZS + 1.1], k: 3.2 }) } put(c.merged(), ca)
    const h = new Parts(), R = 1.15; h.add('brass', new THREE.TorusGeometry(R, 0.035, 8, 48).rotateX(Math.PI / 2)); h.add('brass', new THREE.TorusGeometry(R * 0.55, 0.03, 8, 36).rotateX(Math.PI / 2), 0, 0.7, 0); h.lathe('brass', [0, -0.62, 0.06, -0.55, 0.14, -0.36, 0.06, -0.16, 0.12, 0.05, 0.2, 0.2, 0.07, 0.4, 0.05, 0.7, 0.1, 0.9, 0.03, 1.2, 0.02, 1.5], 0, 0, 0, 20); h.box('brass', 0.025, 13, 0.025, 0, 7.6, 0); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, u = i < 10 ? R : R * 0.55, b = i < 10 ? i / 10 * Math.PI * 2 : (i - 10) / 6 * Math.PI * 2, y = i < 10 ? 0 : 0.7; void a; const x = Math.cos(b) * u, z = Math.sin(b) * u; h.add('brass', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(x * 0.1, y - 0.1, z * 0.1), new THREE.Vector3(x * 0.5, y - 0.28, z * 0.5), new THREE.Vector3(x, y, z)]), 8, 0.013, 5)); h.lathe('brass', [0.01, -0.02, 0.055, 0.02, 0.06, 0.05], x, y + 0.02, z, 10); h.add('globe', new THREE.SphereGeometry(0.095, 10, 8), x, y + 0.14, z) } const ha: THREE.Matrix4[] = []; for (const z of CHANDELIERS) { ha.push(M4(0, 9.2, z)); lamps.push({ p: [0, 9.6, z], k: 9 }) } put(h.merged(), ha) }
  // picture lights along the framed covers, and up the stairs
  for (const b of [8, 10, 12]) for (const k of [-1.1, 1.1]) lamps.push({ p: [WALL - 1.25, 3.55, bayZ(b) - BW / 2 + k], k: 3.4 })
  for (const y of [4.6, 9.4, 14.4]) lamps.push({ p: [0, y, ZE + 1.7], k: 4 })
  return { solid: S.merged(), inst, rows, lamps }
}
export const CHANDELIERS = [Z0 - BW * 2, Z0 - BW * 4, Z0 - BW * 6]
