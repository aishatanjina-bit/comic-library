import * as THREE from 'three'
import { Builder, type Hall } from './hall'
import { canvas, tex } from './textures'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Parts, type Mat } from './shell'
import { lampShades, readingLamp, soft } from './furnish'
import { loadModel } from './models'
import { paperGrain } from '../art/pages'

export type DeskView = 'desk' | 'write'
export interface DeskRect { x: number; y: number; w: number; tilt: number; nibX: number; nibY: number }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

/** The writing desk that appears when a comic is finished. */
export class Desk {
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60); view: DeskView = 'desk'
  private paper: THREE.Mesh; private pen = new THREE.Group(); private comic: THREE.Mesh; private lamp: THREE.PointLight; private key: THREE.SpotLight; private shade: THREE.MeshStandardMaterial
  private time = 0; private age = 0; private pos = V(0, 7, 8); private look = V(); private calm: boolean

  constructor(hall: Hall, small: boolean, calm: boolean, env: THREE.Texture | null) {
    this.calm = calm; const s = this.scene; s.environment = env; s.environmentIntensity = 0.55; s.background = env; s.backgroundBlurriness = 0.32; s.backgroundIntensity = 0.5; s.backgroundRotation.y = 0.5
    const own = (m: THREE.Material) => { const o = m as THREE.MeshStandardMaterial, q = new THREE.MeshStandardMaterial({ map: o.map, normalMap: o.normalMap, normalScale: o.normalScale, roughnessMap: o.roughnessMap, roughness: o.roughness, metalness: o.metalness, color: o.color }); return q }, G = hall.grand.mats, std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o)
    // everything here is 7.7 times life size: a sheet of paper is 1.62 wide
    const K = 7.7, F = new Parts(), W = new THREE.Group(); W.scale.setScalar(K); s.add(W); const M: Partial<Record<Mat, THREE.Material>> = { table: own(G.table), leather: own(G.leather), brass: own(G.brass), gold: own(G.gold), marble: std({ color: '#efe6d2', roughness: 0.95 }) }, b = soft(F); (M.leather as THREE.MeshStandardMaterial).color.set('#5d7f69'); (M.table as THREE.MeshStandardMaterial).roughness = 1.25
    b('table', 1.9, 0.04, 0.95, 0, -0.021, -0.02, 0.01); b('leather', 0.62, 0.0025, 0.46, 0, 0, 0.015, 0.001); for (const [w, d, x, z] of [[0.6, 0.0025, 0, -0.208], [0.6, 0.0025, 0, 0.238], [0.0025, 0.446, -0.3, 0.015], [0.0025, 0.446, 0.3, 0.015]]) b('gold', w, 0.0006, d, x, 0.0016, z, 0.0002)
    readingLamp(F, -0.36, 0, -0.2, 0.35); this.shade = lampShades(W, [[-0.36, 0, -0.2, 0.35]])
    // two cloth-bound books under the lamp
    const cloth = ['#5a2a22', '#2e4048'].map(c => std({ color: c, roughness: 0.82, normalMap: (G.leather as THREE.MeshStandardMaterial).normalMap })); cloth.forEach((c, i) => { const g = new THREE.Group(); g.position.set(-0.4, 0.0145 + i * 0.027, 0.09); g.rotation.y = [0.14, -0.1][i]; const add = (m: THREE.Material, w: number, h: number, d: number, x: number, y: number) => { const q = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h) * 0.4), m); q.position.set(x, y, 0); q.castShadow = q.receiveShadow = true; g.add(q) }; const w = 0.15 - i * 0.012, d = 0.215 - i * 0.02; add(c, w, 0.0028, d, 0, 0.0118); add(c, w, 0.0028, d, 0, -0.0118); add(c, 0.004, 0.0262, d, -w / 2, 0); add(M.marble!, w - 0.006, 0.0215, d - 0.007, 0.0005, 0); W.add(g) })
    for (const [k, geo] of F.merged()) { const q = new THREE.Mesh(geo, M[k]!); q.castShadow = k !== 'gold'; q.receiveShadow = true; W.add(q) }
    const put = (n: string, x: number, y: number, z: number, rx: number, ry: number, rz: number, k = 1) => void loadModel(n).then(m => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(rx, ry, rz); g.scale.setScalar(k); for (const p of m.parts) { const a = p.mat, c = own(a); c.metalnessMap = a.metalnessMap; c.aoMap = a.aoMap; c.side = a.side; c.transparent = a.transparent; c.opacity = a.opacity; c.depthWrite = a.depthWrite; const q = new THREE.Mesh(p.geo, c); q.castShadow = !a.transparent; q.receiveShadow = true; g.add(q) } W.add(g) }).catch(() => { })
    put('candles', 0.4, 0, -0.2, 0, 0.4, 0); put('watch', 0.215, 0.011, -0.115, -Math.PI / 2, 0, 0.5); put('specs', -0.2, 0.024, 0.16, 0, 0.7, 0); put('volumes', -0.24, 0, -0.42, 0, 0, 0)
    // paper: a sheet that does not lie perfectly flat
    const pt = tex(canvas(768, 1000, c => { c.fillStyle = '#f5e8ca'; c.fillRect(0, 0, 768, 1000); const g = c.createRadialGradient(384, 500, 300, 384, 500, 660); g.addColorStop(0, 'rgba(180,130,60,0)'); g.addColorStop(1, 'rgba(150,96,40,.42)'); c.fillStyle = g; c.fillRect(0, 0, 768, 1000); c.globalCompositeOperation = 'multiply'; c.fillStyle = c.createPattern(paperGrain(), 'repeat')!; c.fillRect(0, 0, 768, 1000); c.strokeStyle = 'rgba(110,60,34,.2)'; for (let y = 330; y < 820; y += 62) { c.beginPath(); c.moveTo(80, y); c.lineTo(688, y); c.stroke() } }))
    const pg = new THREE.PlaneGeometry(1.62, 2.1, 20, 20), P = pg.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i) / 0.81, y = P.getY(i) / 1.05; P.setZ(i, 0.045 + 0.05 * Math.pow(Math.max(0, x * 0.55 - y * 0.62), 3) + 0.035 * Math.pow(Math.max(0, -x * 0.5 + y * 0.6), 3)) } pg.computeVertexNormals()
    this.paper = new THREE.Mesh(pg, std({ map: pt, roughness: 0.86, side: THREE.DoubleSide })); this.paper.rotation.set(-Math.PI / 2, 0, 0.035); this.paper.position.set(-0.12, 0, 0.12); this.paper.castShadow = this.paper.receiveShadow = true; s.add(this.paper)
    // fountain pen, lying at the right of the sheet
    const pb = new Builder(), barrel = std({ color: '#5c0f1c', roughness: 0.18, metalness: 0.15, envMapIntensity: 2.2 }), black = std({ color: '#17100f', roughness: 0.25, envMapIntensity: 1.8 })
    pb.lathe(M.brass!, [0.004, 0, 0.03, 0.12, 0.034, 0.2], 0, 0, 0, 14); pb.lathe(black, [0.036, 0.18, 0.042, 0.26, 0.052, 0.42], 0, 0, 0, 18); pb.lathe(M.brass!, [0.056, 0.42, 0.058, 0.45, 0.056, 0.48], 0, 0, 0, 18); pb.lathe(barrel, [0.057, 0.48, 0.066, 0.8, 0.064, 1.2, 0.052, 1.5], 0, 0, 0, 22); pb.lathe(M.brass!, [0.054, 1.5, 0.05, 1.54, 0.03, 1.57, 0, 1.58], 0, 0, 0, 18); pb.flush(this.pen); this.pen.rotation.set(Math.PI / 2 - Math.PI, 0, -0.42); this.pen.position.set(0.98, 0.1, 0.98); s.add(this.pen)
    this.comic = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 1.57), [M.marble!, M.marble!, std({ roughness: 0.42 }), M.table!, M.marble!, M.marble!]); this.comic.position.set(2.62, 0.04, 1.35); this.comic.rotation.y = -0.3; this.comic.castShadow = this.comic.receiveShadow = true; s.add(this.comic)
    this.lamp = new THREE.PointLight('#ffdcae', 0, 12, 1.8); this.lamp.position.set(-2.72, 2.35, -1.45); s.add(this.lamp)
    this.key = new THREE.SpotLight('#fff0dc', 0, 24, 0.62, 0.9, 1.1); this.key.position.set(-4.4, 7.4, -3.2); this.key.target.position.set(0.2, 0, 0.3); this.key.castShadow = true; this.key.shadow.mapSize.setScalar(small ? 1024 : 2048); this.key.shadow.radius = 6; this.key.shadow.bias = -0.0006; this.key.shadow.normalBias = 0.02; s.add(this.key, this.key.target)
  }
  /** Start the scene from the dark, with this comic lying on the desk. */
  begin(cover: HTMLCanvasElement | undefined, aspect: number) {
    const mat = (this.comic.material as THREE.Material[])[2] as THREE.MeshStandardMaterial; if (cover) { this.comic.scale.z = Math.min(1, cover.height / cover.width / 1.4); mat.map?.dispose(); mat.map = tex(cover); mat.needsUpdate = true }
    this.view = 'desk'; this.age = 0; this.hold(false); this.aspect(aspect); const [p, l] = this.target(); this.pos.copy(p).add(V(0, 1.5, 2.2)); this.look.copy(l); if (this.calm) { this.pos.copy(p); this.age = 9 }
  }
  aspect(a: number) { this.camera.aspect = a; this.camera.updateProjectionMatrix() }
  /** Hide the 3D sheet and pen while the page draws its own, writable ones. */
  hold(on: boolean) { this.paper.visible = this.pen.visible = !on }
  private target(): [THREE.Vector3, THREE.Vector3] {
    const a = this.camera.aspect, t = Math.tan(this.camera.fov * Math.PI / 360)
    if (this.view === 'write') return [V(0, 6.4, 0.9), V(0, 0, 0.2)]
    const d = Math.max(4.9, (a < 0.8 ? 3.3 : 2.9) / (2 * t * a)); return [V(0, d * 0.66, 0.35 + d * 0.75), V(0, a < 0.8 ? -0.75 : -0.42, a < 0.8 ? 0.5 : 0.35)]
  }
  /** Where the sheet and nib are on screen, so the page can pick them up from the same spot. */
  rect(w: number, h: number): DeskRect {
    this.camera.updateMatrixWorld(); this.scene.updateMatrixWorld(); const p = (v: THREE.Vector3) => { v.project(this.camera); return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h] }
    const c = p(this.paper.localToWorld(V())), l = p(this.paper.localToWorld(V(-0.81, 0, 0))), q = p(this.paper.localToWorld(V(0.81, 0, 0))), n = p(this.pen.localToWorld(V())); return { x: c[0], y: c[1], w: Math.hypot(q[0] - l[0], q[1] - l[1]), tilt: 48, nibX: n[0], nibY: n[1] }
  }
  update(dt: number, mx: number, my: number) {
    this.time += dt; this.age += dt; const e = Math.min(1, this.age / 2.4), k = e * e * (3 - 2 * e), w = this.view === 'write', [p, l] = this.target(), f = this.calm ? 1 : 1 - Math.exp(-dt * (w ? 2.6 : 1.9))
    this.pos.lerp(p, f); this.look.lerp(l, f); this.camera.position.copy(this.pos); if (!this.calm && !w) { this.camera.position.x += mx * 0.22; this.camera.position.y += -my * 0.1 + Math.sin(this.time * 0.5) * 0.02 } this.camera.lookAt(this.look)
const dim = w ? 0.85 : 1, to = (q: THREE.Light, n: number) => { q.intensity += (n * k * dim - q.intensity) * (this.calm ? 1 : 1 - Math.exp(-dt * 5)) }
    to(this.lamp, 5); to(this.key, 16); this.shade.emissiveIntensity = 0.4 * k
  }
}
