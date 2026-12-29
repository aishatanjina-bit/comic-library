import * as THREE from 'three'
import { need } from '../art/paintings'
import { base, loadPerson, Person } from './person'
import { BW, WALL, Z0, bayAt, walk } from '../library/plan'
/* Other people in the hall. They stroll between shelves, stop to look, hold a comic, or talk quietly.
   Their movement was recorded from real people (Microsoft Rocketbox, MIT licence). Desktop only. */
interface Raw { d: number; N: number; bones: [string, number][]; h: number[]; q: string }
export interface Move { d: number; n: number; bones: [string, number, number][]; h: number[]; q: Int16Array }
const DEEP = new THREE.Quaternion(), A = new THREE.Quaternion()
let moves: Promise<Record<string, Move>> | null = null
export const load = () => moves ??= fetch(`${base()}moves.json`).then(r => r.json()).then((j: Record<string, Raw>) => Object.fromEntries(Object.entries(j).map(([k, r]) => { let at = 0; return [k, { d: r.d, n: r.N, h: r.h, q: new Int16Array(Uint8Array.from(atob(r.q), c => c.charCodeAt(0)).buffer), bones: r.bones.map(([b, n]) => { const o = at; at += n * 4; return [b, n, o] as [string, number, number] }) }] })))
export function sampleMove(m: Move, t: number, set: (bone: string, q: THREE.Quaternion) => void): number {
  const f = ((t / m.d) % 1 + 1) % 1 * m.n, i = Math.floor(f), k = f - i, j = (i + 1) % m.n; for (const [b, n, o] of m.bones) { const a = o + (n > 1 ? i * 4 : 0), c = o + (n > 1 ? j * 4 : 0); DEEP.set(m.q[a], m.q[a + 1], m.q[a + 2], m.q[a + 3]).normalize(); if (n > 1) DEEP.slerp(A.set(m.q[c], m.q[c + 1], m.q[c + 2], m.q[c + 3]).normalize(), k); set(b, DEEP) } return (m.h[i] * (1 - k) + m.h[j] * k) / m.h[0]
}
interface One { p: Person; move: string; t: number; mix: number; x: number; z: number; yaw: number; to: number; path: [number, number][]; at: number; wait: number; stay: boolean; walkAs: string; face: number | null; book?: THREE.Group; shade: THREE.Mesh }
const SPEED: Record<string, number> = { walkm: 0.98, walkf: 1.16 }
/** Where people stop, and which way they look. */
const STOPS: [number, number, number | null][] = [1, 3, 5, 8, 10, 12].map(b => { const a = bayAt(0, b); return [a.x + a.nx * 1.75, a.z, Math.atan2(-a.nx, -a.nz)] as [number, number, number | null] })
export class Visitors {
  group = new THREE.Group(); private all: One[] = []; private m: Record<string, Move> | null = null; private i = 0
  constructor(private relight: (o: THREE.Object3D) => void, private cover: (id: string) => HTMLCanvasElement) { void this.arrive().catch(() => { /* the hall is simply emptier */ }) }
  private async arrive() {
    this.m = await load(); const add = async (avatar: number, x: number, z: number, yaw: number, move: string, o: Partial<One> = {}) => {
      const p = new Person(await loadPerson(avatar)), shade = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.95).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob(), color: '#070504', transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); shade.renderOrder = 1; const g = new THREE.Group(); g.add(p.mesh, shade); this.group.add(g); this.relight(g)
      this.all.push({ p, move, t: Math.random() * 4, mix: 1, x, z, yaw, to: yaw, path: [], at: 0, wait: 3 + Math.random() * 5, stay: false, walkAs: 'walkm', face: null, shade, ...o })
    }
    await add(5, 9.9, Z0 - BW * 1.5, 1.57, 'look', { walkAs: 'walkm' }); await add(2, -10.4, Z0 - BW * 3.5, -1.57, 'look', { walkAs: 'walkf', wait: 9 })
    // two friends by the picture wall, and somebody lost in a comic
    await add(4, WALL - 1.72, Z0 - BW * 4.03, 0.42, 'talk', { stay: true }); await add(3, WALL - 1.3, Z0 - BW * 3.8, -2.65, 'listen', { stay: true })
    const book = new THREE.Group(), cover = new THREE.MeshStandardMaterial({ color: '#1b2320', roughness: 0.55 }), page = new THREE.MeshStandardMaterial({ color: '#e9e2d2', roughness: 0.85 })
    for (const k of [-1, 1]) { const h = new THREE.Group(); h.add(new THREE.Mesh(new THREE.BoxGeometry(0.172, 0.262, 0.003), cover), new THREE.Mesh(new THREE.BoxGeometry(0.164, 0.252, 0.006), page)); h.children[0].position.set(k * 0.086, 0, -0.0045); h.children[1].position.set(k * 0.083, 0, 0); h.rotation.y = k * -0.24; book.add(h) } { await need(['sakura-signal'], 9000); const t = new THREE.CanvasTexture(this.cover('sakura-signal')); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const f = new THREE.Mesh(new THREE.PlaneGeometry(0.172, 0.262).rotateY(Math.PI), new THREE.MeshStandardMaterial({ map: t, color: '#b9b4aa', roughness: 0.5 })); f.position.set(-0.086, 0, -0.0062); book.children[0].add(f) } this.group.add(book); this.relight(book); await add(0, -10.5, Z0 - BW * 5.35, 1.25, 'read', { stay: true, book })
  }
  /** Seen only from inside the hall, on the floor they are on. */
  update(dt: number, floor: number, cam: THREE.Vector3) {
    this.group.visible = floor === 0 || cam.y > 5; const M = this.m; if (!M || !this.group.visible) return; dt = Math.min(dt, 0.1)
    for (const o of this.all) {
      const near = Math.hypot(o.x - cam.x, o.z - cam.z) < 1.15 && cam.y < 4
      if (!o.stay) {
        if (o.path.length) {
          const [tx, tz] = o.path[o.at], dx = tx - o.x, dz = tz - o.z, d = Math.hypot(dx, dz), v = near ? 0 : SPEED[o.walkAs] * Math.max(0.25, Math.cos(Math.min(1.4, Math.abs(turn(o.yaw, Math.atan2(dx, dz))))))
          if (d < 0.22) { if (++o.at >= o.path.length) { o.path = []; o.wait = 8 + Math.random() * 14; if (o.face !== null) o.to = o.face; this.change(o, Math.random() < 0.6 ? 'look' : 'stand') } } else { o.to = Math.atan2(dx, dz); o.x += Math.sin(o.yaw) * v * dt; o.z += Math.cos(o.yaw) * v * dt; if (near && o.move !== 'stand') this.change(o, 'stand'); else if (!near && o.move !== o.walkAs) this.change(o, o.walkAs) }
        } else if ((o.wait -= dt) < 0 && !near) { const s = STOPS[(this.i = (this.i * 5 + 3) % 17) % STOPS.length]; if (Math.hypot(s[0] - o.x, s[1] - o.z) > 2 && !this.all.some(q => q !== o && Math.min(Math.hypot(q.x - s[0], q.z - s[1]), ...q.path.slice(-1).map(e => Math.hypot(e[0] - s[0], e[1] - s[1]))) < 1.6)) { const w = walk(0, [o.x, o.z], [s[0], s[1]]); if (w.length) { o.path = w; o.at = 0; o.face = s[2]; this.change(o, o.walkAs) } } else o.wait = 2 }
        o.yaw += turn(o.yaw, o.to) * (1 - Math.exp(-dt * 3.4))
      }
      o.t += dt; o.mix = Math.min(1, o.mix + dt / 0.45); const g = o.p.mesh.parent!; g.position.set(o.x, 0, o.z); g.rotation.y = o.yaw
      if (Math.hypot(o.x - cam.x, o.z - cam.z) > 34) continue; if (o.book) this.read(o); else o.p.play(M[o.move], o.t, o.mix < 1 ? 1 - Math.exp(-dt * 9) : 1, sampleMove)
    }
  }
  /** Standing with an open comic: weight shifts, eyes cross the page, now and then a look at the shelves. */
  private read(o: One) {
    const q = o.t, up = Math.max(0, Math.sin(q * 0.19 + 1) - 0.93) * 14, b = q % 4.3, y = 0.31 + Math.sin(q * 1.3) * 0.004, z = 0.34, s = Math.sin(q * 0.23) * 0.02; o.p.mesh.position.y = o.p.tall - 0.006
    const hand = (k: 1 | -1) => ({ at: new THREE.Vector3(k * 0.165 + s, y - 0.075, z - 0.03), dir: new THREE.Vector3(-k * 0.42, 0.42, 0.8), up: new THREE.Vector3(k * 0.5, 0.82, -0.18), curl: 0.34 })
    o.p.serve({ lean: 0.035, twist: s * 1.4, tilt: Math.sin(q * 0.17) * 0.015, look: [Math.sin(q * 0.8) * 0.05 * (1 - up) + up * 0.5, 0.4 - up * 0.42], nod: Math.sin(q * 0.31), blink: b < 0.17 ? Math.sin(b / 0.17 * Math.PI) : 0, breath: Math.sin(q * 1.3), smile: 0.12, hands: [hand(1), hand(-1)] })
    const g = o.p.mesh.parent!, k = o.book!; g.updateMatrixWorld(); k.position.set(s, y + o.p.tall + 0.01, z + 0.02); g.localToWorld(k.position); k.rotation.set(0.62, o.yaw + Math.PI, 0, 'YXZ')
  }
  private change(o: One, m: string) { o.move = m; o.mix = 0; o.t = m.startsWith('walk') ? 0 : Math.random() * 3 }
}
export const turn = (a: number, b: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d }
let soft: THREE.Texture | null = null
export function blob() { if (soft) return soft; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, q = g.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.35, 'rgba(255,255,255,.62)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return soft = new THREE.CanvasTexture(c) }
