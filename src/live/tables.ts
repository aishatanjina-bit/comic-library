import { framed } from '../art/pages'
import * as THREE from 'three'
import type { Hall } from '../three/hall'
import { tex, glow } from '../three/textures'
import { BOOKS } from '../data/books'
import { online } from '../backend/client'
import { Figure } from './figure'
import { loadPerson } from './person'
import type { Session } from './types'
import { LOUNGE } from '../library/plan'
import { lit, litTree } from '../three/light'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Parts, type Mat as Stuff } from '../three/shell'
import { place, stand } from '../three/models'
import { lampShades, readingLamp } from '../three/furnish'

const TOP = 0.757, china = lit(new THREE.MeshStandardMaterial({ color: '#efe9dd', roughness: 0.18 }))
type Mat = Stuff

export interface Table { group: THREE.Group; hit: THREE.Mesh; face: THREE.Vector3; at: THREE.Vector3; fig: Figure | null; two: Figure | null; twoKey: string; side: number; /** Behind the table, and at its side: two readers who need not know each other. */ s: Session | null; s2: Session | null; key: string; lit: number; lamp: THREE.MeshStandardMaterial; top: THREE.Mesh }
/** Six desks in the Live Reading Lounge, each with a lamp that wakes when somebody sits down. */
export class Tables {
  list: Table[] = []; light = new THREE.PointLight('#ffb765', 0, 7, 1.7); private maps = new Map<string, THREE.Texture>()
  constructor(private hall: Hall, private calm: boolean) {
    const pool = tex(glow([[0, 'rgba(255,214,150,.8)'], [0.35, 'rgba(255,196,130,.3)'], [1, 'rgba(255,180,110,0)']])), M = hall.grand.mats, tops: THREE.Matrix4[] = [], chairs: THREE.Matrix4[] = []
    LOUNGE.forEach(([x, z, turn], i) => {
      const g = new THREE.Group(), s = Math.sign(x), F = new Parts(); g.position.set(x, 0, z); g.rotation.y = turn; hall.scene.add(g); g.updateMatrixWorld(true); const at = (m: THREE.Matrix4) => m.premultiply(g.matrixWorld)
      // a round mahogany table, the reader's chair behind it and a free one at its side
      tops.push(at(place(0, 0, 0, i * 1.1, [0.9, 0.757, 0.9]))); chairs.push(at(place(0, 0, -0.98, 0)), at(place(s * -1.0, 0, 0.1, s * Math.PI / 2 + 0.1)))
      readingLamp(F, s * 0.3, TOP, 0.12, 0.25 * s); const inks: Mat[] = ['leather', 'table']; [0.022, 0.016].forEach((h, j) => { F.add(inks[j], new RoundedBoxGeometry(0.19, h, 0.27, 1, 0.003), s * -0.36, TOP + 0.012 + j * 0.02, -0.08, 0.3 + j * 0.35) }); const w: Mat = 'marble'
      F.lathe(w, [0, 0, 0.03, 0, 0.036, 0.004, 0.068, 0.012, 0.075, 0.016, 0.073, 0.018, 0.03, 0.008, 0, 0.007], s * 0.02, TOP, 0.36, 30); F.lathe(w, [0, 0.006, 0.022, 0.006, 0.03, 0.02, 0.038, 0.045, 0.041, 0.068, 0.039, 0.068, 0.035, 0.045, 0.025, 0.018, 0, 0.014], s * 0.02, TOP, 0.36, 30)
      for (const [k, geo] of F.merged()) { const q = new THREE.Mesh(geo, k === 'marble' ? china : M[k]); q.castShadow = q.receiveShadow = true; g.add(q) }
      const lamp = lampShades(g, [[s * 0.3, TOP, 0.12, 0.25 * s]]), top = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.75).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: pool, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); top.position.set(s * 0.22, TOP + 0.003, 0.08); g.add(top)
      const hit = new THREE.Mesh(new THREE.BoxGeometry(2, 1.7, 2), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(0, 0.85, -0.3); hit.userData.table = i; g.add(hit); g.updateMatrixWorld(true)
      this.list.push({ group: g, hit, face: new THREE.Vector3(0, 0, 1).transformDirection(g.matrixWorld), at: new THREE.Vector3(0, 0, -0.35).applyMatrix4(g.matrixWorld), fig: null, two: null, twoKey: '', side: s, s: null, s2: null, key: '', lit: 0, lamp, top })
    }); hall.scene.add(this.light); void stand(hall.scene, 'round', tops, 0.6).then(q => this.late(q)); void stand(hall.scene, 'chair', chairs, 0.85).then(q => this.late(q)); for (let i = 0; i < 4; i++) void loadPerson(i).catch(() => { }) // on their way while the doors open
  }
  env: THREE.Texture | null = null; private arrived: THREE.Object3D[] = []
  private late(o: THREE.Object3D) { this.arrived.push(o); if (this.env) this.tint(o) }
  private tint(o: THREE.Object3D) { o.traverse(q => { const m = (q as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m?.isMeshStandardMaterial) m.envMap = this.env }) }
  /** Desks and readers take their light from the hall. People load late, so this runs again. */
  /** Where somebody who sits reading has put their cup. */
  cupOf(id: string) { for (const t of this.list) { const me = t.s?.reader.id === id, two = t.s2?.reader.id === id || !online && t.s?.guest?.id === id; if (me || two) { t.group.updateMatrixWorld(); return { p: new THREE.Vector3(t.side * -0.3, TOP + 0.0065, two ? 0.24 : -0.2).applyMatrix4(t.group.matrixWorld), yaw: 0.6, laid: true } } } return null }
  relight(g?: THREE.Object3D) { for (const q of g ? [g] : this.list.map(t => t.group)) litTree(q, this.env); this.arrived.forEach(o => this.tint(o)) }
  private map(id: string) { let t = this.maps.get(id); if (!t) { const b = BOOKS.find(q => q.id === id), cv = this.hall.cover(id); t = tex(b ? framed(b, cv) : cv); this.maps.set(id, t) } return t }
  /** Seat, move and dismiss readers to match the room. */
  set(sessions: Session[]) {
    this.list.forEach((t, i) => {
      const s = sessions.find(q => q.table === i && !q.chair) ?? null, s2 = sessions.find(q => q.table === i && q.chair === 1) ?? null, key = s ? s.id + s.reader.avatar : ''
      if (key !== t.key) { if (t.fig) { t.group.remove(t.fig.group); t.fig.dispose(); t.fig = null } if (s) { t.fig = new Figure(s.reader.avatar, i + 1); t.fig.group.position.z = -0.93; t.fig.group.scale.setScalar(1 / 1.2); t.group.add(t.fig.group); this.relight(t.group) } t.key = key; this.hall.lights.sun.shadow.needsUpdate = true }
      const g = s2 ? { id: s2.id, avatar: s2.reader.avatar } : online ? null : s?.guest ?? null, k2 = g ? g.id + g.avatar : ''
      if (k2 !== t.twoKey) { if (t.two) { t.group.remove(t.two.group); t.two.dispose(); t.two = null } if (g) { const f = new Figure(g.avatar, i + 9), a = t.side * Math.PI / 2 + 0.1; t.two = f; f.group.scale.setScalar(1 / 1.2); f.group.position.set(t.side * -0.95, 0, 0.1); f.group.rotation.y = a; t.group.add(f.group); this.relight(t.group) } t.twoKey = k2; this.hall.lights.sun.shadow.needsUpdate = true }
      const own = s2 ?? s, was = s2 ? t.s2 : t.s // the second reader has a comic of their own, or the first one's
      if (s && t.fig && s.hush && !t.s?.hush) t.fig.plain(); if (own && t.two && (k2 && (was?.book !== own.book || was?.id !== own.id) || !t.two.dressed)) { const b = BOOKS.find(q => q.id === own.book); if (b) t.two.cover(this.map(b.id), b.c[0]); else t.two.plain() }
      if (s && t.fig && !s.hush && (t.s?.hush || t.s?.book !== s.book || t.s?.id !== s.id)) { const m = this.map(s.book), b = BOOKS.find(q => q.id === s.book); if (m && b) t.fig.cover(m, b.c[0]) }
      if (s && t.s && t.fig && s.turned !== t.s.turned) t.fig.turns = 1; if (s2 && t.s2 && t.two && s2.turned !== t.s2.turned) t.two.turns = 1; t.s = s; t.s2 = s2
    })
  }
  update(time: number, dt: number, focus: number) {
    this.list.forEach((t, i) => {
      const s = t.s, s2 = t.s2 ?? s, shine = (q: Session | null) => !q ? 0 : q.paused ? 0.35 : q.live ? 1 : 0.62, want = Math.max(shine(s), shine(t.s2)); t.lit += (want - t.lit) * (this.calm ? 1 : 1 - Math.exp(-dt * 2.6)); const l = t.lit, f = 1
      t.lamp.emissiveIntensity = 0.12 + l * 0.3; (t.top.material as THREE.MeshBasicMaterial).opacity = l * 0.3 * f
      t.two?.update(time, dt, { paused: !!s2?.paused, live: !!s2?.live }, this.calm); t.fig?.update(time, dt, { paused: !!s?.paused, live: !!s?.live }, this.calm)
    })
    const t = this.list[focus]; this.light.intensity += ((t ? 0.6 + t.lit * 1.6 : 0) - this.light.intensity) * (1 - Math.exp(-dt * 3)); if (t) this.light.position.copy(t.at).addScaledVector(t.face, 1.5).setY(2.35)
  }
}
