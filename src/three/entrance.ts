import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Parts, type Mat } from './shell'
import { place, stand } from './models'
import { canvas, tex } from './textures'
/* The front of the building, in late-afternoon daylight. Stone, pavement and walnut are photographed surfaces;
   the light on them comes from a photographed square (Poly Haven, CC0). */
export interface Entrance { group: THREE.Group; doors: THREE.Group[]; sun: THREE.DirectionalLight; lanterns: THREE.PointLight[]; light(r: THREE.WebGLRenderer): void; inside(k: number): void }
const DW = 3.3, DH = 3.55, R = DW / 2
const arch = (w: number, h: number, y0 = 0) => { const s = new THREE.Shape(), r = w / 2; s.moveTo(-r, y0); s.lineTo(-r, h); s.absarc(0, h, r, Math.PI, 0, true); s.lineTo(r, y0); s.closePath(); return s }
export async function buildEntrance(scene: THREE.Scene, small: boolean, aniso: number): Promise<Entrance> {
  const url = (n: string) => `${import.meta.env.BASE_URL}hall/${n}`, L = new THREE.TextureLoader(), T = async (n: string, w: number, h = w, srgb = true) => { const t = await L.loadAsync(url(n)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / w, 1 / h); t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t }
  const [ash, ashN, lime, limeN, pave, paveN, paveR, wood, woodN, sky] = await Promise.all([T('ashlar.webp', 4.4), T('ashlar_n.webp', 4.4, 4.4, false), T('lime.webp', 2.2), T('paint_n.jpg', 2.2, 2.2, false), T('pave.webp', 3.4), T('pave_n.webp', 3.4, 3.4, false), T('pave_r.webp', 3.4, 3.4, false), T('table.webp', 1.1, 2.2), T('table_n.webp', 1.1, 2.2, false), L.loadAsync(url('sky.webp'))])
  const mats: THREE.MeshStandardMaterial[] = [], std = (o: THREE.MeshStandardMaterialParameters) => { const m = new THREE.MeshStandardMaterial({ fog: false, ...o }); mats.push(m); return m }, N = (n: number) => new THREE.Vector2(n, n)
  const M = {
    ash: std({ map: ash, normalMap: ashN, normalScale: N(1.2), roughness: 0.9 }), lime: std({ map: lime, normalMap: limeN, normalScale: N(0.8), roughness: 0.88 }), pave: std({ map: pave, normalMap: paveN, normalScale: N(1), roughnessMap: paveR, roughness: 1 }),
    door: std({ map: wood, normalMap: woodN, normalScale: N(0.5), roughness: 0.38, color: '#cfc3b8' }), brass: std({ color: '#c39a55', roughness: 0.24, metalness: 1 }), iron: std({ color: '#1c1c1e', roughness: 0.5, metalness: 0.7 }),
    pane: std({ color: '#fff3df', emissive: '#ffd9a0', emissiveIntensity: 1.6, roughness: 0.3, transparent: true, opacity: 0.82 }),
  }, F = new Parts(), k = (n: keyof typeof M) => n as unknown as Mat, group = new THREE.Group(); scene.add(group)
  const box = (m: keyof typeof M, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.012) => F.add(k(m), new RoundedBoxGeometry(w, h, d, 2, r), x, y, z, 0, x * 0.41 + y * 0.63)
  /* the wall and its arched portal */
  { const w = new THREE.Shape(); w.moveTo(-17, -1); w.lineTo(17, -1); w.lineTo(17, 17); w.lineTo(-17, 17); w.closePath(); w.holes.push(new THREE.Path(arch(DW, DH, -0.5).getPoints(40))); F.add(k('ash'), new THREE.ExtrudeGeometry(w, { depth: 0.8, bevelEnabled: false, curveSegments: 40 }), 0, 0, -0.8)
    // mouldings stepping back to the doors
    const ring = (o: number, i: number, z0: number, z1: number, b: number) => { const s = arch(DW + o * 2, DH); s.holes.push(new THREE.Path(arch(DW + i * 2, DH).getPoints(48))); F.add(k('lime'), new THREE.ExtrudeGeometry(s, { depth: z1 - z0 - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 4, curveSegments: 48 }), 0, 0, z0 + b) }
    ring(0.5, 0.36, -0.1, 0.17, 0.03); ring(0.35, 0.2, -0.1, 0.1, 0.014); ring(0.19, 0.12, -0.1, 0.135, 0.028); ring(0.11, -0.03, -0.5, 0.03, 0.012)
    const key = new THREE.CylinderGeometry(0.24, 0.17, 0.72, 4, 1).rotateY(Math.PI / 4); F.add(k('lime'), key, 0, DH + R + 0.36, 0.16); box('lime', 0.46, 0.1, 0.44, 0, DH + R + 0.76, 0.18)
    for (const s of [-1, 1]) for (const a of [0.42]) box('lime', 0.36, 0.14, 0.32, s * (R + a - 0.02), DH - 0.04, 0.05, 0.02) }
  /* columns with a slight swelling, on plinths, carrying an entablature */
  const H = 5.15, Y = DH + R + 0.84
  for (const s of [-1, 1]) for (const dx of [2.86, 4.02]) { const x = s * dx, z = 0.62, r = 0.31; box('lime', 0.94, 0.42, 0.94, x, 0.21, z, 0.014); box('lime', 0.84, 0.09, 0.84, x, 0.465, z, 0.02)
    const p = [r * 1.32, 0, r * 1.4, 0.03, r * 1.41, 0.07, r * 1.34, 0.11, r * 1.16, 0.125, r * 1.12, 0.145, r * 1.18, 0.165, r * 1.21, 0.19, r * 1.18, 0.215, r * 1.06, 0.228, r * 1.02, 0.25]; for (let i = 0; i <= 14; i++) { const t = i / 14; p.push(r * (1 - 0.16 * t ** 1.7), 0.27 + t * (Y - 0.51 - 0.27 - 0.34)) } const q = Y - 0.51 - 0.34, e = r * 0.84; p.push(e * 1.02, q + 0.01, e * 1.12, q + 0.02, e * 1.12, q + 0.045, e, q + 0.06, e, q + 0.13, e * 1.1, q + 0.145, e * 1.32, q + 0.2, e * 1.42, q + 0.235, 0, q + 0.235); F.lathe(k('lime'), p, x, 0.51, z, small ? 36 : 56); box('lime', 0.76, 0.1, 0.76, x, Y - 0.05, z, 0.012)
    box('lime', 0.6, Y - 0.5, 0.16, x, (Y - 0.5) / 2 + 0.45, 0.02, 0.01) }
  const W = 9.5, run = (prof: number[], y: number, z: number, w = W) => { F.run(k('lime'), prof, [-w / 2, y, z], [w / 2, y, z], [0, 0, 1]); for (const s of [-1, 1]) F.run(k('lime'), prof, [s * w / 2, y, s > 0 ? z : 0], [s * w / 2, y, s > 0 ? 0 : z], [s, 0, 0]) }, zf = 0.98
  { // architrave, frieze and cornice, returning to the wall at both ends
    const u = new THREE.BoxGeometry(W, 1.42, zf); F.add(k('lime'), u, 0, Y + 0.71, zf / 2); const tier = (y0: number, h: number, a: number, r = 0.004) => box('lime', W + 2 * a, h, zf + a, 0, y0 + h / 2, (zf + a) / 2, r)
    tier(Y, 0.15, 0.02); tier(Y + 0.15, 0.15, 0.042); tier(Y + 0.3, 0.05, 0.062, 0.02); tier(Y + 0.35, 0.04, 0.088); tier(Y + 1.02, 0.03, 0.02, 0.01); tier(Y + 1.05, 0.05, 0.05, 0.02); tier(Y + 1.13, 0.1, 0.34, 0.008); tier(Y + 1.23, 0.03, 0.355); tier(Y + 1.26, 0.06, 0.385, 0.026); tier(Y + 1.32, 0.035, 0.41)
    for (let i = 0; i < 48; i++) box('lime', 0.1, 0.075, 0.09, -W / 2 + 0.12 + i * (W - 0.24) / 47, Y + 1.09, zf + 0.13, 0.004)
    const t = canvas(2048, 200, c => { c.clearRect(0, 0, 2048, 200); c.font = '600 118px Cinzel'; c.textAlign = 'center'; c.textBaseline = 'middle'; (c as unknown as { letterSpacing: string }).letterSpacing = '22px'; c.shadowColor = 'rgba(255,248,230,.75)'; c.shadowOffsetX = 2; c.shadowOffsetY = 3; c.shadowBlur = 1; c.fillStyle = '#5b4a33'; c.fillText('THE COMIC LIBRARY', 1035, 104) })
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.547), std({ map: tex(t), transparent: true, roughness: 0.9 })); m.position.set(0, Y + 0.71, zf + 0.004); group.add(m) }
  /* a plain attic above, a plinth course below, and the steps */
  run([0, 0, 0.1, 0, 0.1, 0.5, 0.06, 0.56, 0, 0.58], -0.5, 0.001, 33.8); box('lime', 9.6, 0.5, 0.7, 0, Y + 1.67, 0.42, 0.01)
  for (let i = 0; i < 8; i++) box('lime', 10.2 + i * 0.76, 0.17, 1.7 + i * 0.38 + (i ? 0 : 0.4), 0, -0.085 - i * 0.17, (1.7 + i * 0.38) / 2 + (i ? 0.2 : 0) - 0.2, 0.016)
  /* wall lanterns */
  const lanterns: THREE.PointLight[] = []
  for (const s of [-1, 1]) { const x = s * 5.35, y = 3.3, z = 0.42; box('iron', 0.12, 0.34, 0.03, x, y + 0.28, 0.03, 0.008); F.add(k('iron'), new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.3, 0.03], [0, 0.46, 0.16], [0, 0.5, 0.34], [0, 0.42, 0.42]].map(p => new THREE.Vector3(...p as [number, number, number]))), 16, 0.013, 8), x, y, 0)
    F.lathe(k('iron'), [0.012, 0.36, 0.03, 0.34, 0.05, 0.31, 0.1, 0.28, 0.155, 0.2, 0.158, 0.185, 0.14, 0.18], x, y + 0.03, z, 6); F.lathe(k('pane'), [0.098, -0.2, 0.135, 0.2], x, y + 0.01, z, 6); F.lathe(k('iron'), [0, -0.27, 0.02, -0.26, 0.03, -0.235, 0.09, -0.215, 0.105, -0.2, 0.1, -0.185], x, y, z, 6); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; F.add(k('iron'), new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(Math.sin(a) * 0.1, -0.2, Math.cos(a) * 0.1), new THREE.Vector3(Math.sin(a) * 0.137, 0.2, Math.cos(a) * 0.137)), 1, 0.006, 5), x, y + 0.01, z) }
    const l = new THREE.PointLight('#ffc98a', 0, 6, 1.8); l.position.set(x, y, z + 0.25); group.add(l); lanterns.push(l) }
  const meshes = (P: Parts, to: THREE.Object3D) => { for (const [m, g] of P.merged()) { const q = new THREE.Mesh(g, M[m as unknown as keyof typeof M]); q.castShadow = (m as unknown as string) !== 'pane'; q.receiveShadow = true; to.add(q) } }; meshes(F, group)
  /* a pair of walnut doors with raised panels; the leaf keeps its arch */
  const doors = [-1, 1].map(s => {
    const g = new THREE.Group(), P = new Parts(), w = R - 0.004; g.position.set(s * R, 0, -0.3)
    // x runs from the hinge (0) to the meeting edge (w); mirrored for the right-hand leaf
    const half = (a: number, b: number, y0: number, y1: number) => { const sh = new THREE.Shape(), top = (x: number, inset: number) => DH + Math.sqrt(Math.max(0, (R - inset) ** 2 - (R - x) ** 2)); sh.moveTo(a, y0); sh.lineTo(b, y0); if (y1 > 0) { sh.lineTo(b, y1); sh.lineTo(a, y1) } else for (let i = 0; i <= 24; i++) { const x = b + (a - b) * i / 24; sh.lineTo(x, top(x, a)) } sh.closePath(); return sh }
    const put = (m: keyof typeof M, sh: THREE.Shape, d: number, z: number, bev: number) => { let e: THREE.BufferGeometry = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: bev > 0, bevelSize: bev, bevelOffset: -bev, bevelThickness: bev, bevelSegments: 3 }); if (s > 0) { e = e.index ? e.toNonIndexed() : e; e.scale(-1, 1, 1); for (const n of ['position', 'normal', 'uv']) { const A = e.attributes[n], c = A.itemSize, v = A.array; for (let i = 0; i < A.count; i += 3) for (let q = 0; q < c; q++) { const t = v[(i + 1) * c + q]; v[(i + 1) * c + q] = v[(i + 2) * c + q]; v[(i + 2) * c + q] = t } } } P.add(k(m), e, 0, 0, z) }
    const X = (x: number) => -s * x, rb = (m: keyof typeof M, W2: number, h: number, d: number, x: number, y: number, z: number, r = 0.008) => P.add(k(m), new RoundedBoxGeometry(W2, h, d, 2, r), X(x), y, z)
    put('door', half(0.002, w, 0.012, 0), 0.05, -0.03, 0)
    const rails: [number, number][] = [[0.02, 0.24], [1.0, 1.15], [2.3, 2.45], [3.4, 3.52]]; for (const [y0, y1] of rails) rb('door', w - 0.02, y1 - y0, 0.026, w / 2, (y0 + y1) / 2, 0.032, 0.004); for (const x of [0.075, w - 0.075]) rb('door', 0.14, 3.5, 0.027, x, 1.77, 0.032, 0.004)
    { const sh = half(0.004, w - 0.005, 3.5, 0), hole = half(0.15, w - 0.15, 3.52, 0); sh.holes.push(new THREE.Path(hole.getPoints())); put('door', sh, 0.02, 0.022, 0.003) }
    for (const [y0, y1] of [[0.24, 1.0], [1.15, 2.3], [2.45, 3.4], [3.52, 0]] as const) { const e = 0.004; put('door', half(0.145 + e, w - 0.145 - e, y0 + e, y1 ? y1 - e : 0), 0.004, 0.014, 0.011); put('door', half(0.2, w - 0.2, y0 + 0.055, y1 ? y1 - 0.055 : 0), 0.012, 0.016, 0.016) }
    rb('brass', w - 0.1, 0.17, 0.006, w / 2, 0.125, 0.047, 0.002); rb('brass', 0.03, 3.42, 0.014, w - 0.004, 1.76, 0.045, 0.004)
    { const x = w - 0.085; rb('brass', 0.062, 0.62, 0.008, x, 1.36, 0.048, 0.003); for (const q of [-1, 1]) P.add(k('brass'), new THREE.CylinderGeometry(0.012, 0.016, 0.06, 14).rotateX(Math.PI / 2), X(x), 1.36 + q * 0.22, 0.078); const c = new THREE.CatmullRomCurve3([[0, -0.29, 0.1], [0, -0.22, 0.108], [0, 0, 0.118], [0, 0.22, 0.108], [0, 0.29, 0.1]].map(p => new THREE.Vector3(...p as [number, number, number]))); P.add(k('brass'), new THREE.TubeGeometry(c, 20, 0.0135, 12), X(x), 1.36, 0); for (const q of [-1, 1]) P.add(k('brass'), new THREE.SphereGeometry(0.019, 14, 10), X(x), 1.36 + q * 0.29, 0.1); P.add(k('brass'), new THREE.CylinderGeometry(0.019, 0.019, 0.008, 18).rotateX(Math.PI / 2), X(x), 0.96, 0.05) }
    for (const y of [0.45, 1.75, 3.1]) P.add(k('brass'), new THREE.CylinderGeometry(0.014, 0.014, 0.15, 12), X(0.002), y, 0.05)
    meshes(P, g); for (const q of [...g.children] as THREE.Mesh[]) { // panelled on the side of the hall as well
      const b = (q.geometry.index ? q.geometry.toNonIndexed() : q.geometry.clone()).scale(1, 1, -1).translate(0, 0, -0.012); for (const n of Object.keys(b.attributes)) { const A = b.attributes[n], c = A.itemSize, v = A.array; for (let i = 0; i < A.count; i += 3) for (let k = 0; k < c; k++) { const x = v[(i + 1) * c + k]; v[(i + 1) * c + k] = v[(i + 2) * c + k]; v[(i + 2) * c + k] = x } } g.add(new THREE.Mesh(b, q.material)) }
    g.traverse(q => { q.castShadow = false }); scene.add(g); return g
  })
  /* green on the steps, the square behind you, and the sun */
  if (!small) void stand(group, 'plant', [place(-2.02, 0.02, 1.06, 0.5, 1.0), place(2.02, 0.02, 1.06, 2.4, 1.0)], 0.7).then(o => o.traverse(q => { const m = (q as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m?.isMeshStandardMaterial) m.fog = false })).catch(() => { })
  const sun = new THREE.DirectionalLight('#ffe3bd', 0); sun.position.set(-9, 12, 15); sun.target.position.set(0, 2.6, 0); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 10, bottom: -10, near: 2, far: 42 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3; sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true; group.add(sun, sun.target)
  const light = (r: THREE.WebGLRenderer) => { const c = document.createElement('canvas'), im = sky.image as HTMLImageElement; c.width = 1024; c.height = 512; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, 1024, 512).data, f = new Float32Array(1024 * 512 * 4); for (let y = 0; y < 512; y++) for (let i = 0; i < 1024; i++) { const o = (y * 1024 + i) * 4, p = ((511 - y) * 1024 + i) * 4; for (let q = 0; q < 3; q++) f[p + q] = (d[o + q] / 255) ** 2 * 12; f[p + 3] = 1 } const t = new THREE.DataTexture(f, 1024, 512, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; const pm = new THREE.PMREMGenerator(r), e = pm.fromEquirectangular(t).texture; t.dispose(); pm.dispose(); for (const m of mats) m.envMap = e }
  const doorMats = [M.door, M.brass]
  return { group, doors, sun, lanterns, light, inside: q => { for (const m of doorMats) m.envMapIntensity = 1 - q * 0.6; M.pane.emissiveIntensity = 1.6 - q } }
}
