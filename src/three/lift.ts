import * as THREE from 'three'
import { FLOORS } from '../library/catalogue'
import { FY, LIFT_X, ZS } from '../library/plan'
import { Parts, type Mat } from './shell'
import { canvas, tex } from './textures'
/* Two vintage lifts, one at each end of the staircase: brass lattice doors on every floor and one panelled cab each. */
const W = 1.9, H = 2.6, DEPTH = 2.05
function door() { // half a pair: brass frame, lattice, kick plate
  const P = new Parts(), w = W / 2; for (const x of [0.03, w - 0.03]) P.box('brass', 0.06, H, 0.045, x, H / 2, 0); for (const y of [0.03, 0.62, H - 0.05]) P.box('brass', w, y > 2 ? 0.1 : 0.06, 0.045, w / 2, y, 0); P.box('cabin', w - 0.1, 0.52, 0.03, w / 2, 0.33, 0)
  for (let i = 1; i < 7; i++) P.box('brass', 0.011, H - 0.75, 0.014, i * w / 7, 0.62 + (H - 0.75) / 2, 0); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(0.96, 0.01, 0.01).rotateZ(s * 0.33); P.add('brass', g, w / 2, 0.8 + i * 0.32, 0.01) } P.box('brass', 0.03, 0.3, 0.05, w - 0.09, 1.15, 0.03); return P.merged()
}
export class Lift {
  shut = false; cab = new THREE.Group(); inner: THREE.Group[] = []; outer: THREE.Group[][] = []; lamp = new THREE.PointLight('#ffe0b8', 0, 4.2, 1.6); y = 0; open = 0; hits: THREE.Mesh[] = []
  private panel: THREE.CanvasTexture; private dial: THREE.CanvasTexture; private shown = ''
  constructor(parent: THREE.Group, readonly s: number, M: Record<Mat, THREE.Material>, mk: (o: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial) {
    const d = door(), pair = (z: number) => [-1, 1].map(k => { const g = new THREE.Group(); for (const [m, geo] of d) { const q = new THREE.Mesh(geo, M[m]); q.castShadow = false; g.add(q) } g.scale.x = k; g.position.set(k * -W / 2, 0, z); return g })
    // scale -1 mirrors the leaf, so its materials need both sides; the lattice has none to hide
    for (const y of FY) { const L = pair(ZS + 0.02).map((g, i) => { g.position.x = s * LIFT_X + (i ? 1 : -1) * W / 2; g.scale.x = i ? -1 : 1; g.position.y = y; parent.add(g); return g }); this.outer.push(L); const h = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.2, 0.5), new THREE.MeshBasicMaterial({ visible: false })); h.position.set(s * LIFT_X, y + 1.6, ZS + 0.1); h.userData.lift = s; parent.add(h); this.hits.push(h) }
    const C = new Parts(), z = -DEPTH / 2 - 0.12; C.box('parquet', W + 0.2, 0.06, DEPTH, 0, -0.03, z); C.box('cabin', W + 0.2, 0.06, DEPTH, 0, H + 0.12, z); for (const k of [-1, 1]) { C.box('cabin', 0.05, H + 0.12, DEPTH, k * (W / 2 + 0.08), H / 2, z); for (const zz of [-0.62, -1.18, -1.74]) { C.box('cabin', 0.03, 0.72, 0.46, k * (W / 2 + 0.045), 0.5, zz); C.box('cabin', 0.03, 1.35, 0.46, k * (W / 2 + 0.045), 1.72, zz) } C.box('brass', 0.045, 0.045, DEPTH - 0.3, k * (W / 2 - 0.02), 1, z) }
    C.box('cabin', W + 0.2, H + 0.12, 0.05, 0, H / 2, -DEPTH - 0.1); C.box('brass', 1.3, 1.36, 0.03, 0, 1.75, -DEPTH - 0.06); C.box('brass', W, 0.05, 0.05, 0, 1, -DEPTH - 0.03); for (const k of [-1, 1]) C.box('cabin', 0.16, H, 0.06, k * (W / 2 + 0.02), H / 2, -0.12); C.box('cabin', W + 0.2, 0.3, 0.06, 0, H - 0.04, -0.12)
    C.add('globe', new THREE.SphereGeometry(0.16, 18, 12).scale(1, 0.5, 1), 0, H + 0.08, z); C.lathe('brass', [0.2, 0, 0.19, -0.03, 0.14, -0.05], 0, H + 0.1, z, 20)
    for (const [m, g] of C.merged()) { const q = new THREE.Mesh(g, M[m]); this.cab.add(q) }
    const mirror = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 1.28), mk({ color: '#cfd3cf', metalness: 1, roughness: 0.06, envMapIntensity: 0.5 })); mirror.position.set(0, 1.75, -DEPTH - 0.04); this.cab.add(mirror)
    this.panel = tex(canvas(256, 512, () => { })); this.dial = tex(canvas(512, 128, () => { })); const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.6), new THREE.MeshBasicMaterial({ map: this.panel })); pm.position.set(W / 2 + 0.02, 1.42, -0.44); pm.rotation.y = -Math.PI / 2; pm.userData.panel = true; this.cab.add(pm)
    const dm = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.28), new THREE.MeshBasicMaterial({ map: this.dial })); dm.position.set(0, H - 0.05, -0.155); dm.rotation.y = Math.PI; this.cab.add(dm)
    this.inner = pair(0).map((g, i) => { g.position.set((i ? 1 : -1) * W / 2, 0, -0.08); g.scale.x = i ? -1 : 1; this.cab.add(g); return g }); this.lamp.position.set(0, H - 0.25, z); this.cab.add(this.lamp); this.cab.position.set(s * LIFT_X, 0, ZS); parent.add(this.cab); this.show(0, -1)
  }
  /** Light the pressed button and move the needle. */
  show(at: number, pressed: number) {
    const k = at.toFixed(2) + pressed; if (k === this.shown) return; this.shown = k
    const c = (this.panel.image as HTMLCanvasElement).getContext('2d')!, g = c.createLinearGradient(0, 0, 256, 512); g.addColorStop(0, '#c9a45c'); g.addColorStop(0.5, '#8d6a30'); g.addColorStop(1, '#b8924c'); c.fillStyle = g; c.fillRect(0, 0, 256, 512); c.strokeStyle = 'rgba(60,36,10,.7)'; c.lineWidth = 5; c.strokeRect(12, 12, 232, 488); c.textAlign = 'center'; c.textBaseline = 'middle'
    FLOORS.forEach((f, i) => { const y = 430 - i * 116, on = i === pressed; c.beginPath(); c.arc(128, y, 42, 0, 7); c.fillStyle = on ? '#fff0c0' : '#efe6d2'; c.shadowColor = on ? '#ffb040' : 'transparent'; c.shadowBlur = on ? 38 : 0; c.fill(); c.shadowBlur = 0; c.lineWidth = 7; c.strokeStyle = on ? '#ff9a2a' : '#5a3c16'; c.stroke(); c.fillStyle = '#2a1808'; c.font = '600 38px Cinzel'; c.fillText(i ? f.tag : 'G', 128, y + 3) }); this.panel.needsUpdate = true
    const d = (this.dial.image as HTMLCanvasElement).getContext('2d')!; d.fillStyle = '#1a0f08'; d.fillRect(0, 0, 512, 128); d.strokeStyle = '#c9a45c'; d.lineWidth = 5; d.strokeRect(6, 6, 500, 116); d.textAlign = 'center'; d.textBaseline = 'middle'; d.font = '600 44px Cinzel'; FLOORS.forEach((f, i) => { const near = Math.max(0, 1 - Math.abs(at - i) * 1.4); d.fillStyle = near > 0.3 ? `rgba(255,214,130,${0.45 + near * 0.55})` : 'rgba(200,160,90,.4)'; d.fillText(i ? f.tag : 'G', 80 + i * 118, 58) }); d.fillStyle = '#ffb84a'; d.beginPath(); const x = 80 + at * 118; d.moveTo(x, 88); d.lineTo(x - 10, 108); d.lineTo(x + 10, 108); d.fill(); this.dial.needsUpdate = true
  }
  /** `floor` is where the cab stands (it may be between two), `open` 0 to 1. */
  set(y: number, open: number, floor: number) {
    this.y = y; this.open = open; this.cab.position.y = y; const e = open * open * (3 - 2 * open) * (W / 2 - 0.1); this.inner.forEach((g, i) => { g.position.x = (i ? 1 : -1) * (W / 2 + e) }); this.outer.forEach((L, f) => L.forEach((g, i) => { g.position.x = this.s * LIFT_X + (i ? 1 : -1) * (W / 2 + (f === floor ? e : 0)) }))
  }
}
