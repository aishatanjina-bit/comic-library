import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { buildEntrance, type Entrance } from './entrance'
import { buildGrand, surfaces, type Grand } from './grand'

export interface Hall { scene: THREE.Scene; grand: Grand; front: Entrance; doors: THREE.Group[]; lights: { sun: THREE.DirectionalLight; reader: THREE.SpotLight; amb: THREE.HemisphereLight }; cover(id: string): HTMLCanvasElement }

/** Collects boxes and turnings, then merges them into one mesh per material. */
export class Builder {
  m = new THREE.Matrix4(); private parts = new Map<THREE.Material, THREE.BufferGeometry[]>()
  add(mat: THREE.Material, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, uv = 0.36) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone()
    if (uv) this.boxUV(g, uv, x + y * 0.7 + z * 0.37)
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)).applyMatrix4(this.m)
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k)
    const l = this.parts.get(mat); if (l) l.push(g); else this.parts.set(mat, [g])
  }
  private boxUV(g: THREE.BufferGeometry, s: number, off: number) {
    g.computeBoundingBox(); const b = g.boundingBox!, d = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z], long = d.indexOf(Math.max(...d))
    const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2)
    for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)], a = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))], k = a.indexOf(Math.max(...a)), ax = [0, 1, 2].filter(q => q !== k), V = ax.includes(long) ? long : ax[1], U = ax.find(q => q !== V)!; uv[i * 2] = v[U] * s + off; uv[i * 2 + 1] = v[V] * s * 0.5 + off * 1.7 }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  }
  box(mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, uv = 0.36) { this.add(mat, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz, uv) }
  lathe(mat: THREE.Material, prof: number[], x: number, y: number, z: number, seg = 12) { const v = []; for (let i = 0; i < prof.length; i += 2) v.push(new THREE.Vector2(prof[i], prof[i + 1])); this.add(mat, new THREE.LatheGeometry(v, seg), x, y, z) }
  flush(parent: THREE.Object3D, shadow = true) { for (const [m, l] of this.parts) { const mesh = new THREE.Mesh(mergeGeometries(l), m); mesh.castShadow = shadow; mesh.receiveShadow = true; parent.add(mesh); l.forEach(g => g.dispose()) } this.parts.clear() }
}
export async function buildHall(small: boolean, aniso: number, progress: (n: number) => void): Promise<Hall> {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#cfd6da'); scene.fog = new THREE.FogExp2('#cdbfa8', 0.0014)
  const surface = surfaces(aniso); surface.catch(() => { })
  const front = await buildEntrance(scene, small, aniso); progress(0.3)
  const grand = await buildGrand(scene, small, aniso, surface, n => progress(0.3 + n * 0.68))
  /* ---------- light ---------- */
  const amb = new THREE.HemisphereLight('#ffe6c8', '#3a3029', 0.05); scene.add(amb)
  const sun = new THREE.DirectionalLight('#ffe9cd', 0); sun.position.set(0.3, 1, -0.22).normalize().multiplyScalar(40).add(new THREE.Vector3(0, 8, -25)); sun.target.position.set(0, 8, -25); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 2048 : 4096); Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 5, far: 75 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true; scene.add(sun, sun.target)
  const reader = new THREE.SpotLight('#fff3e2', 0, 22, 0.46, 0.8, 0.8); scene.add(reader, reader.target)
  // something plain to reflect until the hall has been photographed
  { const e = new THREE.Scene(); e.background = new THREE.Color('#5c5348'); const p = (c: string, k: number, x: number, y: number, z: number, w: number, h: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m) }; p('#fff4e2', 5, 0, 9, 2, 6, 6); p('#ffe2b8', 1.5, 0, 3, -10, 5, 8); scene.userData.envScene = e }
  progress(1); return { scene, grand, front, doors: front.doors, lights: { sun, reader, amb }, cover: grand.cover }
}
