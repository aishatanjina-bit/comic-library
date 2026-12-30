import * as THREE from 'three'
import type { Visitor } from '../backend/presence'
import { loadPerson, Person, type Hold } from './person'
import { blob, load, sampleMove, turn, type Move } from './visitors'
import { EYE } from '../library/plan'
/* The other people in the building. Every figure here is a real visitor, standing where they stand and walking when they walk. */
interface One { v: Visitor; p: Person | null; g: THREE.Group; x: number; y: number; z: number; yaw: number; speed: number; move: string; t: number; mix: number; seen: number; arm: Hold | null; /** The figure that has been given a pose. */ posed?: Person | null }
export interface Tag { id: string; x: number; y: number; far: number }
const WOMAN = new Set([0, 2, 4])
export class Crowd {
  group = new THREE.Group(); private all = new Map<string, One>(); private m: Record<string, Move> | null = null; private asked = false; private v = new THREE.Vector3()
  constructor(private relight: (o: THREE.Object3D) => void, private most: number, private calm: boolean) { }
  /** Who is here, leaving out those who sit at a table: they are drawn in their chairs. */
  set(list: Visitor[]) { const ids = new Set(list.map(v => v.id)); for (const [id, o] of this.all) if (!ids.has(id)) { this.group.remove(o.g); this.all.delete(id) } for (const v of list) { const o = this.all.get(v.id); if (o) { if (o.v.avatar !== v.avatar) this.dress(o, v.avatar); o.v = v } else this.enter(v) } }
  private enter(v: Visitor) { const g = new THREE.Group(), o: One = { v, p: null, g, x: v.x, y: v.y - EYE, z: v.z, yaw: v.yaw + Math.PI, speed: 0, move: 'stand', t: Math.random() * 5, mix: 1, seen: 0, arm: null }; g.visible = false; this.all.set(v.id, o); this.group.add(g); if (!this.asked) { this.asked = true; load().then(m => { this.m = m }).catch(() => { this.asked = false }) } this.dress(o, v.avatar) }
  private dress(o: One, a: number) {
    void loadPerson(a).then(k => { if (this.all.get(o.v.id) !== o) return; o.g.clear(); const p = o.p = new Person(k); o.arm = Person.holding(k); const s = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.95).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob(), color: '#070504', transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); s.position.y = 0.01; s.renderOrder = 1; o.g.add(p.mesh, s); this.relight(o.g) }).catch(() => { /* the next visit may find it */ })
  }
  /** Two people at one counter or shelf stand side by side, not inside each other. Their own positions are left alone. */
  private apart(o: One): [number, number] { let i = 0; for (const q of this.all.values()) if (q !== o && q.v.id < o.v.id && Math.hypot(q.v.x - o.v.x, q.v.z - o.v.z) < 0.45 && Math.abs(q.v.y - o.v.y) < 1) i++; if (!i) return [o.v.x, o.v.z]; const s = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.62; return [o.v.x + Math.cos(o.v.yaw) * s, o.v.z - Math.sin(o.v.yaw) * s] }
  update(dt: number, cam: THREE.Vector3) {
    const M = this.m; if (!M || !this.all.size) return; dt = Math.min(dt, 0.1); const near = [...this.all.values()].map(o => [o, Math.hypot(o.x - cam.x, (o.y + EYE - cam.y) * 2.5, o.z - cam.z)] as const).sort((a, b) => a[1] - b[1])
    near.forEach(([o, far], i) => {
      const v = o.v, [vx, vz] = this.apart(o), ty = v.y - EYE, d = Math.hypot(vx - o.x, vz - o.z), jump = d > 7 || Math.abs(ty - o.y) > 3.5, k = jump ? 1 : 1 - Math.exp(-dt * 4.2), ox = o.x, oz = o.z; o.x += (vx - o.x) * k; o.z += (vz - o.z) * k; o.y += (ty - o.y) * k; o.seen += dt
      const go = jump ? 0 : Math.hypot(o.x - ox, o.z - oz) / Math.max(dt, 0.001); o.speed += (go - o.speed) * (1 - Math.exp(-dt * 6)); const walking = o.speed > 0.16, face = walking && d > 0.12 ? Math.atan2(vx - o.x, vz - o.z) : v.yaw + Math.PI; o.yaw += turn(o.yaw, face) * (1 - Math.exp(-dt * 5))
      const want = walking ? WOMAN.has(v.avatar) ? 'walkf' : 'walkm' : 'stand'; if (o.move !== want) { o.move = want; o.mix = 0; if (walking) o.t = 0 }
      const show = i < this.most && far < 60 && far > 0.55 && !!o.p; o.g.visible = show; o.g.position.set(o.x, o.y, o.z); o.g.rotation.y = o.yaw; if (!show) return
      o.t += dt * (walking ? Math.max(0.5, Math.min(2.2, o.speed / 1.15)) : this.calm ? 0.2 : 1); o.mix = Math.min(1, o.mix + dt / 0.45); if (far < 34 || o.posed !== o.p) { o.posed = o.p; o.p!.play(M[o.move], o.t, o.mix < 1 ? 1 - Math.exp(-dt * 9) : 1, sampleMove) } if (o.arm && (v.cup.cup || v.cup.food)) o.p!.lay(o.arm)
    })
  }
  /** Where somebody carries their cup, from the hand itself, or null if they cannot be seen. */
  hand = (id: string) => { const o = this.all.get(id); return o?.g.visible && o.p && o.arm ? { p: o.p.cupIn(o.arm), yaw: o.yaw + 0.35 } : null }
  /** Where names go on the screen. */
  tags(cam: THREE.PerspectiveCamera, w: number, h: number): Tag[] { const out: Tag[] = []; for (const o of this.all.values()) { if (!o.g.visible) continue; const v = this.v.set(o.x, o.y + 1.98, o.z), far = v.distanceTo(cam.position); if (far > 16 || Math.abs(o.y + EYE - cam.position.y) > 2.5) continue; v.project(cam); if (v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1) out.push({ id: o.v.id, x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, far }) } return out }
}
