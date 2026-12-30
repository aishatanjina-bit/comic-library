import * as THREE from 'three'
import { loadPerson, Person } from './person'
/* A reader at a table: a real-looking person holding the comic they are reading. */
export interface FigureState { paused: boolean; live: boolean }
const S = 1.2, HIP = new THREE.Vector3(0, 0.665, -0.02), W = 0.27, H = 0.378
export class Figure {
  group = new THREE.Group(); book = new THREE.Group(); private person: Person | null = null; private leaf = new THREE.Group(); private front: THREE.MeshStandardMaterial; private cloth: THREE.MeshStandardMaterial; private mats: THREE.Material[] = []; private geos: THREE.BufferGeometry[] = []; private dead = false
  private k: number; private wait: number; private flip = 1; private glance = 0; private look = 0; private nextLook = 5; private still = false
  turns = 0 // set to ask for a page turn
  /** Look up at somebody for a moment: radians to the left of straight ahead. */
  attend(aside: number, secs = 2.6) { this.to = Math.max(-0.95, Math.min(0.95, aside)); this.look = 1; this.nextLook = secs } private to = 0; private aside = 0
  /** Whom this reader may look at now and then. */
  others: number[] = []
  constructor(avatar: number, seed: number) {
    this.k = seed * 2.7; this.wait = 2 + seed * 1.3; const M = (o: THREE.MeshStandardMaterialParameters) => { const m = new THREE.MeshStandardMaterial(o); this.mats.push(m); return m }, add = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], p: THREE.Object3D, x: number, y: number, z: number) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); this.geos.push(g) }
    this.book.position.set(0, 1.185, 0.53); this.book.rotation.x = 0.24; this.group.add(this.book); this.cloth = M({ roughness: 0.6 }); this.front = M({ roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.12 }); const paper = M({ color: '#e6d6b0', roughness: 0.9, side: THREE.DoubleSide })
    for (const s of [1, -1]) { const h = new THREE.Group(); h.rotation.y = s * 0.26; this.book.add(h); const c = this.cloth; add(new THREE.BoxGeometry(W, H, 0.008), s > 0 ? [c, c, c, c, this.front, c] : c, h, s * W / 2, 0, 0); add(new THREE.BoxGeometry(W * 0.96, H * 0.965, 0.012), paper, h, s * W * 0.485, 0, -0.01) }
    const lp = new THREE.PlaneGeometry(W * 0.95, H * 0.96, 10, 1); this.leaf.position.z = -0.018; add(lp, paper, this.leaf, W * 0.475, 0, 0); this.book.add(this.leaf); this.leaf.visible = false; this.group.visible = false // until the reader has arrived
    loadPerson(avatar).then(k => { if (this.dead) return; const p = this.person = new Person(k); p.mesh.scale.setScalar(S); p.mesh.position.copy(HIP); this.group.add(p.mesh); this.still = false; this.group.visible = true }).catch(() => { this.group.visible = true; /* the open comic still shows that the seat is taken */ })
  }
  dressed = false
  /** A comic in a plain wrapper, for readers who keep it to themselves. */
  plain() { this.dressed = true; this.front.map = this.front.emissiveMap = null; this.front.color.set('#5b4a3a'); this.front.emissiveIntensity = 0; this.front.needsUpdate = true; this.cloth.color.set('#5b4a3a') }
  cover(map: THREE.Texture, color: string) { this.dressed = true; this.front.color.set('#ffffff'); this.front.emissiveIntensity = 0.12; this.front.map = this.front.emissiveMap = map; this.front.needsUpdate = true; this.cloth.color.set(color) }
  /** A point on the book, given in half-widths and half-heights, as the person's hands see it. */
  private grip(x: number, y: number, z: number) { return new THREE.Vector3(x, y, z).applyEuler(this.book.rotation).add(this.book.position).sub(HIP).divideScalar(S) }
  update(t: number, dt: number, s: FigureState, calm: boolean) {
    if (calm && this.still) return
    const q = calm ? 0 : t + this.k; if (calm) { this.leaf.visible = false; this.flip = 1 } else {
      if ((this.nextLook -= dt) < 0) { this.look = this.look ? 0 : 1; this.to = this.look && this.others.length && Math.random() < 0.7 ? this.others[Math.floor(Math.random() * this.others.length)] : 0; this.nextLook = this.look ? 1.9 : 7 + this.k * 7 % 7 } this.glance += ((s.paused ? 1 : this.look) - this.glance) * (1 - Math.exp(-dt * 3.2)); this.aside += (this.to - this.aside) * (1 - Math.exp(-dt * 2.8))
      if (this.flip >= 1 && !s.paused && (this.turns > 0 || (this.wait -= dt) < 0)) { this.flip = 0; this.turns = Math.max(0, this.turns - 1); this.wait = 8 + this.k * 13 % 7 } if (this.flip < 1) this.flip = Math.min(1, this.flip + dt / 1.9)
    }
    // the right hand carries the page across, then goes back to the edge of the book
    const f = this.flip, e = Math.min(1, Math.max(0, (f - 0.12) / 0.5)), a = e * e * (3 - 2 * e), th = Math.PI - 0.26 - (Math.PI - 0.52) * a, back = Math.min(1, Math.max(0, (f - 0.62) / 0.38)), away = f >= 1 ? 0 : Math.min(1, f / 0.12) * (1 - back * back * (3 - 2 * back)); this.leaf.visible = f > 0.1 && f < 0.64; this.leaf.rotation.y = th
    this.book.position.y = (s.paused ? 1.15 : 1.185) + Math.sin(q * 1.4) * 0.002; const L = this.grip(W * 0.97 + 0.065, -H * 0.33, -0.055), R0 = this.grip(-W * 0.97 - 0.065, -H * 0.33, -0.055), R1 = this.grip(Math.cos(th) * W * 0.8 - 0.05, -H * 0.36, -Math.sin(th) * W * 0.8 - 0.1), b = q % 4.9
    this.person?.pose({ aside: calm ? 0 : this.aside, gaze: this.glance, blink: calm ? 0 : b < 0.18 ? Math.sin(b / 0.18 * Math.PI) : 0, breath: Math.sin(q * 1.4), sway: calm ? 0 : Math.sin(q * 0.41) * 0.5 + Math.sin(q * 0.17) * 0.5, turn: away * Math.cos(th) * -1 * (away > 0 ? 1 : 0), hands: [L, R0.lerp(R1, away)] }); if (this.person) this.still = true
  }
  dispose() { this.dead = true; this.geos.forEach(g => g.dispose()); this.mats.forEach(m => m.dispose()) }
}
