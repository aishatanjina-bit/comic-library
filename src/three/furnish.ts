import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Mat, Parts } from './shell'
import { BW, DESK, GRAND_TABLES, WALL, Z0, bayZ } from '../library/plan'
import { place, stand } from './models'
import { lit } from './light'
/* Tables, desks and the things people leave on them. */
type B = (m: Mat, w: number, h: number, d: number, x: number, y: number, z: number, r?: number) => void
export const soft = (F: Parts): B => (m, w, h, d, x, y, z, r = 0.006) => F.add(m, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), x, y, z, 0, x * 0.37 + y * 0.61 + z * 0.23)
/** A turned leg, waxed and slightly worn at the foot. */
const LEG = [0, 0, 0.026, 0, 0.032, 0.012, 0.034, 0.05, 0.026, 0.075, 0.022, 0.09, 0.03, 0.105, 0.03, 0.115, 0.024, 0.13, 0.03, 0.24, 0.039, 0.38, 0.041, 0.44, 0.036, 0.49, 0.026, 0.52, 0.036, 0.53, 0.036, 0.545, 0.028, 0.555]
export function leg(F: Parts, m: Mat, x: number, z: number, h = 0.62) { const k = h / 0.62; F.lathe(m, LEG.map((v, i) => i % 2 ? v * k : v), x, 0, z, 22); soft(F)(m, 0.085, 0.1, 0.085, x, h - 0.02, z, 0.004) }

/** The dimness under something large and flat, `r` metres soft at the edge. */
export function shade(parent: THREE.Object3D, x: number, z: number, w: number, d: number, k: number, r = 0.5, y = 0.003) {
  const W = w + r, D = d + r, px = 40, c = document.createElement('canvas'); c.width = Math.ceil(W * px); c.height = Math.ceil(D * px); const g = c.getContext('2d')!, im = g.createImageData(c.width, c.height), e = (t: number) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u) }
  for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) { const X = Math.min(i + 0.5, c.width - i - 0.5) / px / r, Y = Math.min(j + 0.5, c.height - j - 0.5) / px / r, o = (j * c.width + i) * 4, v = 255 * e(X) * e(Y); im.data[o] = im.data[o + 1] = im.data[o + 2] = v; im.data[o + 3] = 255 } g.putImageData(im, 0, 0)
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#070504', alphaMap: new THREE.CanvasTexture(c), transparent: true, opacity: k, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.position.set(x, y, z); m.renderOrder = 1; parent.add(m)
}
/* ---------- brass reading lamp with a green cased-glass shade ---------- */
const glassM = () => lit(new THREE.MeshPhysicalMaterial({ color: '#0f3d27', emissive: '#2c7a46', emissiveIntensity: 0.32, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 })), innerM = () => new THREE.MeshBasicMaterial({ color: new THREE.Color(2.3, 1.9, 1.3), side: THREE.BackSide })
export function readingLamp(F: Parts, x: number, y: number, z: number, ry = 0) {
  F.lathe('brass', [0, 0, 0.085, 0, 0.09, 0.006, 0.088, 0.014, 0.07, 0.02, 0.066, 0.026, 0.036, 0.034, 0.016, 0.05, 0.012, 0.07, 0.017, 0.078, 0.012, 0.086, 0.0085, 0.11, 0.0085, 0.3, 0.014, 0.31, 0.014, 0.32, 0.007, 0.33, 0.007, 0.372, 0.012, 0.378, 0.004, 0.392, 0, 0.394], x, y, z, 28)
  F.add('brass', new THREE.CylinderGeometry(0.0045, 0.0045, 0.25, 8).rotateZ(Math.PI / 2), x, y + 0.362, z, ry)
}
const SHADE = (() => { // half a tube with closed, rounded ends
  const N = 22, K = 14, L = 0.135, R = 0.062, pos: number[] = [], idx: number[] = []; for (let j = 0; j <= N; j++) { const t = j / N * 2 - 1, e = Math.abs(t) > 0.72 ? Math.sqrt(Math.max(0, 1 - ((Math.abs(t) - 0.72) / 0.28) ** 2)) * 0.55 + 0.45 : 1; for (let i = 0; i <= K; i++) { const a = -1.75 + i / K * 3.5; pos.push(t * L, Math.cos(a) * R * e, Math.sin(a) * R * 1.12 * (0.7 + 0.3 * e)) } }
  for (let j = 0; j < N; j++) for (let i = 0; i < K; i++) { const a = j * (K + 1) + i, b = a + K + 1; idx.push(a, a + 1, b, b, a + 1, b + 1) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); return g
})()
export function lampShades(parent: THREE.Object3D, at: [number, number, number, number][]) {
  const outer = glassM(); for (const m of [outer, innerM()]) { const im = new THREE.InstancedMesh(SHADE, m, at.length); at.forEach(([x, y, z, r], i) => im.setMatrixAt(i, place(x, y + 0.335, z, r))); im.computeBoundingSphere(); parent.add(im) } return outer
}

/** Joinery at once; the photographed pieces walk in when they have arrived (`later`), so nobody waits outside for a vase. */
export function furnish(g: THREE.Group, F: Parts, small: boolean) {
  const b = soft(F), chairs: THREE.Matrix4[] = [], lamps: [number, number, number, number][] = [], jig = (i: number, k: number) => (Math.sin(i * 12.9898) * 43758.5453 % 1) * k; let n = 0
  /* the four long tables */
  for (const [x, z] of GRAND_TABLES) {
    shade(g, x, z, 1.5, 4.4, 0.5, 0.7)
    b('table', 1.42, 0.042, 4.3, x, 0.745, z, 0.012); b('table', 1.36, 0.012, 4.24, x, 0.719, z, 0.004); for (const s of [-1, 1]) { b('table', 0.026, 0.1, 4.0, x + s * 0.6, 0.664, z, 0.003); b('table', 1.17, 0.1, 0.026, x, 0.664, z + s * 2.0, 0.003); b('brass', 0.006, 0.005, 4.0, x + s * 0.6165, 0.625, z, 0.002) }
    for (const s of [-1, 1]) for (const q of [-1.42, 0, 1.42]) { b('leather', 0.44, 0.003, 1.06, x + s * 0.42, 0.7672, z + q, 0.001); for (const [w, d, dx, dz] of [[0.43, 0.004, 0, 0.518], [0.43, 0.004, 0, -0.518], [0.004, 1.04, 0.208, 0], [0.004, 1.04, -0.208, 0]]) b('gold', w, 0.0012, d, x + s * 0.42 + dx, 0.7692, z + q + dz, 0.0004) }
    for (const s of [-1, 1]) for (const q of [-1, 0, 1]) leg(F, 'table', x + s * 0.6, z + q * 1.98, 0.72)
    for (const s of [-1, 1]) for (const q of [-1.42, 0, 1.42]) { n++; chairs.push(place(x + s * (1.02 + Math.abs(jig(n, 0.14))), 0, z + q + jig(n + 7, 0.05), -s * Math.PI / 2 + jig(n + 3, 0.28))) }
    for (const q of [-1.42, 0, 1.42]) { readingLamp(F, x, 0.766, z + q, Math.PI / 2); lamps.push([x, 0.766, z + q, Math.PI / 2]) }
  }
  /* reception: panelled walnut with a marble counter, open to the staff side */
  { const { x, z } = DESK; shade(g, x, z, 3.15, 1.35, 0.85, 0.32); for (const s of [-1, 1]) { const Z = z + s * 0.62; b('table', 3, 0.94, 0.05, x, 0.51, Z - s * 0.025, 0.003); b('table', 3.04, 0.13, 0.05, x, 0.065, Z + s * 0.012, 0.006); b('table', 3.04, 0.026, 0.06, x, 0.142, Z + s * 0.01, 0.01); b('table', 3.04, 0.06, 0.06, x, 0.95, Z + s * 0.008, 0.012); b('table', 3.08, 0.022, 0.08, x, 0.984, Z + s * 0.012, 0.009)
      for (let i = 0; i < 5; i++) { const X = x + (i - 2) * 0.585; b('table', 0.43, 0.6, 0.016, X, 0.545, Z + s * 0.004, 0.012); for (const q of [-1, 1]) { b('table', 0.5, 0.022, 0.022, X, 0.545 + q * 0.335, Z + s * 0.006, 0.008); b('table', 0.022, 0.67, 0.022, X + q * 0.242, 0.545, Z + s * 0.006, 0.008) } } for (let i = 0; i < 6; i++) { b('table', 0.055, 0.76, 0.024, x + (i - 2.5) * 0.585, 0.545, Z + s * 0.01, 0.005) } b('marble', 3.2, 0.036, 0.52, x, 1.013, Z - s * 0.12, 0.012) }
    for (const s of [-1, 1]) { b('table', 0.05, 0.94, 1.2, x + s * 1.5, 0.51, z, 0.003); b('table', 0.05, 0.13, 1.24, x + s * 1.512, 0.065, z, 0.006); b('marble', 0.42, 0.036, 1.26, x + s * 1.39, 1.013, z, 0.012); for (const q of [-1, 1]) { b('table', 0.016, 0.6, 0.4, x + s * 1.528, 0.545, z + q * 0.29, 0.01) } b('table', 0.02, 0.76, 0.06, x + s * 1.53, 0.545, z, 0.005) }
    b('table', 2.8, 0.03, 0.5, x, 0.74, z - 0.32); readingLamp(F, x - 1.05, 1.031, z + 0.5, 0); lamps.push([x - 1.05, 1.031, z + 0.5, 0])
    F.lathe('brass', [0, 0, 0.042, 0, 0.044, 0.006, 0.036, 0.012, 0.037, 0.02, 0.03, 0.038, 0.012, 0.046, 0.006, 0.05, 0.006, 0.058, 0, 0.06], x + 0.42, 1.031, z + 0.56, 26) }
  const M = lampShades(g, lamps), W = WALL - 0.06, wall = [8.5, 10.5, 12.5].map(q => Z0 - BW * ((q % 8) + 0.5) + 0), jobs: Promise<unknown>[] = [stand(g, 'chair', chairs, 0.85)]
  /* under the picture walls: a sofa, side tables and something green */
  const sofas = wall.map(z => place(W - 0.55, 0, z, -Math.PI / 2, 1.06)); jobs.push(stand(g, 'sofa', sofas, 0.85))
  const stands = wall.flatMap(z => [-1, 1].map(s => place(W - 0.4, 0, z + s * 1.42, 0, [1, 0.86, 1]))); jobs.push(stand(g, 'stand', stands, 0.8), stand(g, 'vase', wall.map(z => place(W - 0.4, 0.655, z - 1.42, 0.7, 0.8))))
  jobs.push(stand(g, 'mantel', [place(DESK.x + 1.18, 1.031, DESK.z + 0.52, 0.12), place(W - 0.4, 0.655, wall[0] + 1.42, -Math.PI / 2, 0.8)]), stand(g, 'volumes', [place(DESK.x - 0.4, 1.031, DESK.z - 0.62, Math.PI)]), stand(g, 'stationery', [place(DESK.x - 0.35, 1.105, DESK.z + 0.55, 0.3)]))
  if (!small) jobs.push(stand(g, 'leafy', [place(DESK.x + 1.95, 0, DESK.z + 0.35, 0.4, 1.35), place(DESK.x - 1.95, 0, DESK.z + 0.35, 2.1, 1.3), ...wall.slice(1).map((z, i) => place(W - 0.42, 0.655, z + 1.42, i * 2, 0.62))], 0.8),
    stand(g, 'clock', [place(-5.6, 0, -1.12, Math.PI)], 0.8), stand(g, 'plant', [place(5.6, 0, -1.3, 0.6, 1.25), place(-10.9, 0, bayZ(0) + 2.0, 0, 1.1)], 0.8))
  /* marble heads on pedestals where the lounge begins */
  for (const s of [-1, 1]) { const x = s * 3.4, z = -22.35; shade(g, x, z, 0.5, 0.5, 0.8, 0.25); b('marble', 0.46, 0.09, 0.46, x, 0.045, z, 0.01); b('marble', 0.4, 0.03, 0.4, x, 0.105, z, 0.012); b('marble', 0.34, 0.86, 0.34, x, 0.55, z, 0.006); b('marble', 0.4, 0.03, 0.4, x, 0.995, z, 0.012); b('marble', 0.44, 0.045, 0.44, x, 1.03, z, 0.01) }
  jobs.push(stand(g, 'bust', [place(-3.4, 1.052, -22.35, 0.35, 1.25)]), stand(g, 'horse', [place(3.4, 1.052, -22.35, -0.5, 2.6)]))
  /* two old paintings on the landing of the great stair, lit from above */
  jobs.push(stand(g, 'frame', [place(0, 5.15, -50.52, 0, [3.6, 3.6, 2.5])]))
  return { shades: M, later: Promise.all(jobs.map(j => j.catch(e => console.warn('furniture', e)))) }
}
