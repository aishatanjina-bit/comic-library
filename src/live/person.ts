import * as THREE from 'three'
import type { Move } from './visitors'
/* Realistic readers from the Microsoft Rocketbox library (MIT licence, public/people/LICENSE.txt),
   packed small for the web. Each one keeps its skeleton, so the pose is worked out here: seated,
   both hands on the comic, eyes on the page. */
interface Bone { n: string; p: number; x: [number, number, number]; q: [number, number, number, number] }
interface Pack { bones: Bone[]; count: number; parts: [number, number, number]; index: string; pos: string; nor: string; uv: string; si: string; sw: string }
export interface Kit { geo: THREE.BufferGeometry; mats: THREE.Material[]; bones: Bone[]; order: number[] }
const kits = new Map<number, Promise<Kit>>(), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion()
const bytes = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer
const up = '../people/', here = import.meta.url
/** Folder of the packed people, found from the script's own address so it works wherever the site is hosted. */
export const base = () => import.meta.env.DEV ? '/people/' : new URL(up, here).href

async function load(id: number): Promise<Kit> {
  const p = await (await fetch(`${base()}${id}.json`)).json() as Pack, L = new THREE.TextureLoader()
  const img = async (n: string, srgb: boolean) => { const t = await L.loadAsync(`${base()}${id}-${n}`); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t }
  const [body, head, bn, hn, hair] = await Promise.all([img('body.jpg', true), img('head.jpg', true), img('body-n.jpg', false), img('head-n.jpg', false), img('hair.webp', true)])
  const g = new THREE.BufferGeometry(), I = new Int16Array(bytes(p.pos)), f = Float32Array.from(I, v => v / 10000), uv = Float32Array.from(new Uint16Array(bytes(p.uv)), v => v / 65535)
  g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(new Int8Array(bytes(p.nor)), v => v / 127), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(bytes(p.si)), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(bytes(p.sw)), 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(p.index)), 1))
  let at = 0; p.parts.forEach((n, i) => { g.addGroup(at, n, i); at += n })
  const std = (map: THREE.Texture, normalMap: THREE.Texture | null, roughness: number, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ map, normalMap, roughness, envMapIntensity: 0.55, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.035, ...o })
  const mats = [std(body, bn, 0.82), std(head, hn, 0.58), std(hair, null, 0.62, { alphaTest: 0.42, side: THREE.DoubleSide })]
  // parents first
  const order: number[] = [], seen = new Set<number>(), go = (i: number) => { if (i < 0 || seen.has(i)) return; go(p.bones[i].p); seen.add(i); order.push(i) }; p.bones.forEach((_, i) => go(i))
  return { geo: g, mats, bones: p.bones, order }
}
export const loadPerson = (id: number) => { let k = kits.get(id); if (!k) { k = load(id); k.catch(() => kits.delete(id)); kits.set(id, k) } return k }

const X = V(1, 0, 0), rx = (a: number) => Q().setFromAxisAngle(X, a), basis = (f: THREE.Vector3, side: THREE.Vector3) => { const F = f.clone().normalize(), N = F.clone().cross(side).normalize(), S = N.clone().cross(F); return new THREE.Matrix4().makeBasis(F, S, N) }
export interface Reading { gaze: number; blink: number; breath: number; sway: number; turn: number; hands: [THREE.Vector3, THREE.Vector3] }
/** Where a cup is carried: metres from the ground between the feet, as the person sees it (their right is -x). */
export const HOLD = V(-0.2, 1.07, 0.37)
/** The right hand round a cup whose middle is at `p` (measured from the hips). */
export const gripAt = (p: THREE.Vector3): Hand => ({ at: p.clone().add(V(-0.056, 0.012, -0.098)), dir: V(0.45, -0.02, 0.95).normalize(), up: V(0.12, 1.07, 0.05).normalize(), curl: 0.8 })
export interface Hand { at: THREE.Vector3; dir: THREE.Vector3; up: THREE.Vector3; curl: number }
export interface Serving { lean: number; twist: number; tilt: number; look: [number, number]; nod: number; blink: number; breath: number; smile: number; hands: [Hand, Hand] }
/** One seated reader. Positions are in metres, measured from the hips. */
export class Person {
  private set0 = false; mesh: THREE.SkinnedMesh; readonly tall: number; private B: Bone[]; private order: number[]; private bones: THREE.Bone[]; private id = new Map<string, number>(); private x: THREE.Vector3[]; private bq: THREE.Quaternion[]; private P: THREE.Vector3[]; private R: THREE.Quaternion[]; private over = new Map<number, THREE.Quaternion>(); private shift = new Map<number, THREE.Vector3>()
  constructor(k: Kit) {
    this.B = k.bones; this.order = k.order; this.tall = k.bones.find(b => b.n === 'Pelvis')?.x[1] ?? 0.92; this.x = k.bones.map(b => V(...b.x)); this.bq = k.bones.map(b => new THREE.Quaternion(...b.q)); this.P = this.x.map(v => v.clone()); this.R = this.x.map(() => Q()); k.bones.forEach((b, i) => this.id.set(b.n, i))
    this.bones = k.bones.map(() => new THREE.Bone()); k.bones.forEach((b, i) => { if (b.p >= 0) this.bones[b.p].add(this.bones[i]) })
    const inv = k.bones.map((_, i) => new THREE.Matrix4().compose(this.x[i], this.bq[i], V(1, 1, 1)).invert()); this.mesh = new THREE.SkinnedMesh(k.geo, k.mats); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true
    for (const i of k.order) if (k.bones[i].p < 0) this.mesh.add(this.bones[i]); this.mesh.bind(new THREE.Skeleton(this.bones, inv), new THREE.Matrix4())
  }
  /** A second layer of cloth over part of the body, moving with it. `keep` picks the corners, by where they are when standing. */
  overlay(k: Kit, keep: (x: number, y: number, z: number, nz: number) => boolean, out: number, mat: THREE.Material) {
    const g = k.geo, P = g.attributes.position, N = g.attributes.normal, ix = g.index!, n = g.groups[0].count, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, arm = new Set(k.bones.map((b, i) => /Arm|arm|Hand|Finger|Clavicle/.test(b.n) ? i : -1)), ok = (i: number) => { let a = 0; for (let j = 0; j < 4; j++) if (arm.has(si.getComponent(i, j))) a += sw.getComponent(i, j); return a < 0.55 && keep(P.getX(i), P.getY(i), P.getZ(i), N.getZ(i)) }, idx: number[] = []
    for (let i = 0; i < n; i += 3) { const t = [0, 1, 2].map(j => ix.getX(i + j)); if (t.every(ok)) idx.push(...t) } const q = new THREE.BufferGeometry(), pos = new Float32Array(P.count * 3), uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { const y = P.getY(i), o = out * (1 + Math.max(0, 1 - y) * 1.4); pos.set([P.getX(i) + N.getX(i) * o, y + N.getY(i) * out * 0.4, P.getZ(i) + N.getZ(i) * o], i * 3); uv.set([P.getX(i), y], i * 2) }
    q.setAttribute('position', new THREE.BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); for (const a of ['normal', 'skinIndex', 'skinWeight']) q.setAttribute(a, g.attributes[a]); q.setIndex(idx); const m = new THREE.SkinnedMesh(q, mat); m.frustumCulled = false; m.bind(this.mesh.skeleton, new THREE.Matrix4()); this.mesh.add(m); return m
  }
  /** How the right arm lies while it holds a cup in front of the chest, as turns of its bones. */
  static holding(k: Kit) { const p = new Person(k), m = new Map<string, THREE.Quaternion>(), at = HOLD.clone(); at.y -= p.tall; p.serve({ lean: 0, twist: 0, tilt: 0, look: [0, 0], nod: 0, blink: 0, breath: 0, smile: 0, hands: [{ at: V(0.24, -0.1, 0.06), dir: V(0, -1, 0.1), up: V(-1, 0, 0), curl: 0.3 }, gripAt(at)] }); p.B.forEach((b, i) => { if (/^R_(UpperArm|Forearm|Hand|Finger)/.test(b.n)) m.set(b.n, p.bones[i].quaternion.clone()) }); return m }
  /** Lay some bones over whatever the body is doing. */
  lay(m: Map<string, THREE.Quaternion>) { for (const [n, q] of m) { const i = this.id.get(n); if (i !== undefined) this.bones[i].quaternion.copy(q) } }
  /** Only the right hand and forearm: what you see of yourself when you carry something. */
  static forearm(k: Kit) {
    const g = k.geo, ix = g.index!, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, on = new Set(k.bones.map((b, i) => /^R_(Forearm|ForeTwist|Hand|Finger)/i.test(b.n) ? i : -1)), idx: number[] = [], ok = (i: number) => { let a = 0; for (let j = 0; j < 4; j++) if (on.has(si.getComponent(i, j))) a += sw.getComponent(i, j); return a > 0.5 }
    for (let i = 0; i < g.groups[0].count; i += 3) { const t = [0, 1, 2].map(j => ix.getX(i + j)); if (t.every(ok)) idx.push(...t) } const q = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) q.setAttribute(n, a); q.setIndex(idx); q.addGroup(0, idx.length, 0); return new Person({ ...k, geo: q, mats: [k.mats[0]] })
  }
  private i(n: string) { return this.id.get(n) ?? -1 }
  private set(n: string, q: THREE.Quaternion) { const i = this.i(n); if (i >= 0) this.over.set(i, q) }
  private move(n: string, v: THREE.Vector3) { const i = this.i(n); if (i >= 0) this.shift.set(i, v) }
  private solve() { for (const i of this.order) { const p = this.B[i].p, o = this.over.get(i); if (p < 0) { this.R[i].copy(o ?? Q()); this.P[i].set(0, 0, 0) } else { this.R[i].copy(o ?? this.R[p]); this.P[i].copy(this.x[i]).sub(this.x[p]); const s = this.shift.get(i); if (s) this.P[i].add(s); this.P[i].applyQuaternion(this.R[p]).add(this.P[p]) } } }
  private aim(from: string, to: string, dir: THREE.Vector3, parent: THREE.Quaternion) { const d0 = this.x[this.i(to)].clone().sub(this.x[this.i(from)]).applyQuaternion(parent).normalize(); const q = Q().setFromUnitVectors(d0, dir.clone().normalize()).multiply(parent); this.set(from, q); return q }
  private arm(s: 1 | -1, wrist: THREE.Vector3, F: THREE.Vector3, S: THREE.Vector3, curl: number) {
    const k = s > 0 ? 'L_' : 'R_', U = this.i(k + 'UpperArm'), f = this.i(k + 'Forearm'), h = this.i(k + 'Hand'), sh = this.P[U], a = this.x[f].distanceTo(this.x[U]), b = this.x[h].distanceTo(this.x[f]), d = wrist.clone().sub(sh), L = Math.min(d.length(), (a + b) * 0.995); d.normalize()
    const c = (a * a + L * L - b * b) / (2 * L), r = Math.sqrt(Math.max(0, a * a - c * c)), pole = V(s * 0.62, -1, -0.12); pole.addScaledVector(d, -pole.dot(d)).normalize(); const E = sh.clone().addScaledVector(d, c).addScaledVector(pole, r), T = sh.clone().addScaledVector(d, L)
    const qu = this.aim(k + 'UpperArm', k + 'Forearm', E.clone().sub(sh), this.R[this.B[U].p]), qf = this.aim(k + 'Forearm', k + 'Hand', T.sub(E), qu); void qf
    const f0 = this.x[this.i(k + 'Finger2')].clone().sub(this.x[h]), s0 = this.x[this.i(k + 'Finger1')].clone().sub(this.x[this.i(k + 'Finger4')]), q = Q().setFromRotationMatrix(basis(F, S).multiply(basis(f0, s0).transpose())); this.set(k + 'Hand', q)
    const ax = S.clone().normalize(); for (let j = 1; j <= 4; j++) { let g = q; for (const [e, w] of [['', 0.55], ['1', 0.95], ['2', 0.7]] as const) { g = Q().setFromAxisAngle(ax, s * -curl * w * (1 + (j - 1) * 0.06)).multiply(g); this.set(k + 'Finger' + j + e, g) } }
    const th = Q().setFromAxisAngle(F.clone().normalize(), s * -0.35); let g = th.multiply(q); this.set(k + 'Finger0', g); g = Q().setFromAxisAngle(ax, s * 0.12).multiply(g); this.set(k + 'Finger01', g)
  }
  /** Standing, working with both hands. Hand positions are measured from the hips. */
  serve(r: Serving) {
    this.over.clear(); this.shift.clear(); const t = (k: number, lean = 0) => Q().setFromEuler(new THREE.Euler(lean, r.twist * k, r.tilt * k, 'YXZ')), b = r.breath * 0.012; this.set('Root', Q()); this.set('Pelvis', t(0.15, r.lean * 0.3)); this.set('Spine', t(0.35, r.lean * 0.5)); this.set('Spine1', t(0.65, r.lean * 0.8 + b * 0.5)); this.set('Spine2', t(1, r.lean + b))
    this.set('Neck', Q().setFromEuler(new THREE.Euler(r.look[1] * 0.45 + r.lean * 0.6, r.twist + r.look[0] * 0.45, 0, 'YXZ'))); this.set('Head', Q().setFromEuler(new THREE.Euler(r.look[1] * 0.85 + r.lean * 0.3, r.twist + r.look[0] * 0.85, r.nod * 0.04, 'YXZ'))); const eye = Q().setFromEuler(new THREE.Euler(r.look[1] * 1.0, r.twist + r.look[0], 0, 'YXZ')); this.set('LEye', eye); this.set('REye', eye)
    const lid = 0.0014 + 0.0075 * r.blink + Math.max(0, r.look[1]) * 0.004; for (const s of ['L', 'R']) { this.move(s + 'EyeBlinkTop', V(0, -lid, 0.0004)); this.move(s + 'EyeBlinkBottom', V(0, 0.0012 * r.blink, 0)); this.move(s + 'MouthCorner', V((s === 'L' ? 1 : -1) * (0.0016 + r.smile * 0.0062), 0.002 + r.smile * 0.0078, -0.0014 * r.smile)); this.move(s + 'Cheek', V(0, 0.001 + r.smile * 0.0036, 0.0008)) }
    for (const s of [1, -1]) { const k = s > 0 ? 'L_' : 'R_', q = this.aim(k + 'Thigh', k + 'Calf', V(s * 0.05, -1, 0.02), Q()); this.aim(k + 'Calf', k + 'Foot', V(s * 0.02, -1, -0.05), q); this.set(k + 'Foot', Q()) }
    this.solve(); for (const s of [1, -1] as const) { const h = r.hands[s > 0 ? 0 : 1]; this.arm(s, h.at, h.dir, h.up, h.curl) } this.solve(); this.write()
  }
  pose(r: Reading) {
    this.over.clear(); this.shift.clear(); const g = r.gaze, lean = 0.1 + r.breath * 0.012
    this.set('Root', Q()); this.set('Pelvis', rx(-0.06)); this.set('Spine', rx(0.02)); this.set('Spine1', rx(lean * 0.6)); this.set('Spine2', rx(lean + r.breath * 0.012))
    const yaw = Q().setFromEuler(new THREE.Euler(0, r.sway * 0.12 + r.turn * 0.05, r.sway * 0.03)); this.set('Neck', rx(0.2 - g * 0.12).multiply(yaw)); this.set('Head', rx(0.37 - g * 0.33).premultiply(Q().setFromEuler(new THREE.Euler(0, r.sway * 0.2 + r.turn * 0.1, r.sway * 0.05))))
    const head = 0.37 - g * 0.33, eye = rx(head + 0.27 * (1 - g) + 0.03).premultiply(Q().setFromEuler(new THREE.Euler(0, r.sway * 0.32, 0))); this.set('LEye', eye); this.set('REye', eye)
    const lid = 0.0032 * (1 - g) + 0.0085 * r.blink; for (const s of ['L', 'R']) { this.move(s + 'EyeBlinkTop', V(0, -lid, 0.0004)); this.move(s + 'EyeBlinkBottom', V(0, 0.0012 * r.blink, 0)); this.move(s + 'MouthCorner', V(s === 'L' ? 0.0022 : -0.0022, 0.0034, -0.0004)); this.move(s + 'Cheek', V(0, 0.0012, 0.0006)); this.move(s + 'InnerEyebrow', V(0, 0.0022, 0)); this.move(s + 'OuterEyebrow', V(0, 0.0008, 0)) }
    for (const s of [1, -1]) { const k = s > 0 ? 'L_' : 'R_', q = this.aim(k + 'Thigh', k + 'Calf', V(s * 0.16, -0.05, 1), Q()); this.aim(k + 'Calf', k + 'Foot', V(s * 0.03, -1, 0.06), q); this.set(k + 'Foot', Q()) }
    this.solve(); for (const s of [1, -1] as const) this.arm(s, r.hands[s > 0 ? 0 : 1], s < 0 && r.turn > 0.02 ? V(0.55, 0.2, 0.8) : V(-s * 0.78, 0.42, 0.42), V(s * 0.45, 0.88, -0.1), s < 0 && r.turn > 0.02 ? 0.3 : 0.42); this.solve()
    this.write()
  }
  /** Recorded movement. `ease` below 1 blends from the last pose. */
  play(m: Move, t: number, ease: number, read: (m: Move, t: number, set: (b: string, q: THREE.Quaternion) => void) => number): number {
    if (!this.set0) { this.set0 = true; this.bones.forEach((b, i) => { const p = this.B[i].p; if (p < 0) return; b.position.copy(this.x[i]).sub(this.x[p]).applyQuaternion(this.bq[p].clone().invert()) }) }
    const h = read(m, t, (b, q) => { const i = this.id.get(b); if (i === undefined) return; if (ease < 1) this.bones[i].quaternion.slerp(q, ease); else this.bones[i].quaternion.copy(q) }); const r = this.order[0]; this.bones[r].position.set(0, this.x[r].y * h, 0); return h
  }
  private write() {
    const inv = Q(); for (const i of this.order) { const b = this.bones[i], p = this.B[i].p, q = this.R[i].clone().multiply(this.bq[i]); if (p < 0) { b.quaternion.copy(q); b.position.copy(this.P[i]) } else { inv.copy(this.R[p]).multiply(this.bq[p]).invert(); b.quaternion.copy(inv).multiply(q); b.position.copy(this.P[i]).sub(this.P[p]).applyQuaternion(inv) } }
  }
}
