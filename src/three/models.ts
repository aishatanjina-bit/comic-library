import * as THREE from 'three'
import { lit } from './light'
import { unpack } from './pack'
/* Photographed furniture and objects (Poly Haven, CC0), packed by tools/models.mjs. */
export interface Model { parts: { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial }[]; box: THREE.Box3 }
interface Part { n: number; i: number; map: number; nor: number; arm: number; glow: number; color: number[]; rough: number; metal: number; em: number[]; alpha: string; two: boolean; name: string }
const cache = new Map<string, Promise<Model>>(), feet = new Map<string, Promise<THREE.Texture>>(), base = `${import.meta.env.BASE_URL}models/`
export function loadModel(name: string): Promise<Model> { let p = cache.get(name); if (!p) { p = read(name); cache.set(name, p) } return p }
async function read(name: string): Promise<Model> {
  const buf = await unpack(`${base}${name}.json`)
  const hl = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))) as { scale: number; parts: Part[]; pics: number[] }; let at = 4 + hl; const four = (n: number) => { const o = at; at += Math.ceil(n / 4) * 4; return o }
  const box = new THREE.Box3(), geos = h.parts.map(p => {
    const q = new Int16Array(buf, four(p.n * 6), p.n * 3), P = new Float32Array(p.n * 3); for (let i = 0; i < P.length; i++) P[i] = q[i] * h.scale
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, four(p.n * 3), p.n * 3), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(buf, four(p.n * 8), p.n * 2), 2))
    g.setIndex(new THREE.BufferAttribute(p.n < 65536 ? new Uint16Array(buf, four(p.i * 2), p.i) : new Uint32Array(buf, four(p.i * 4), p.i), 1)); g.computeBoundingBox(); box.union(g.boundingBox!); return g
  })
  const srgb = new Set(h.parts.flatMap(p => [p.map, p.glow])), T = await Promise.all(h.pics.map(async (l, i) => { const o = at; at += l; const bm = await createImageBitmap(new Blob([new Uint8Array(buf, o, l)], { type: 'image/webp' }), { colorSpaceConversion: 'none' }), t = new THREE.Texture(bm); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb.has(i)) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t }))
  return { box, parts: h.parts.map((p, i) => {
    const m = new THREE.MeshStandardMaterial({ map: T[p.map] ?? null, normalMap: T[p.nor] ?? null, roughnessMap: T[p.arm] ?? null, metalnessMap: T[p.arm] ?? null, aoMap: T[p.arm] ?? null, emissiveMap: T[p.glow] ?? null, color: new THREE.Color().setRGB(p.color[0], p.color[1], p.color[2]), roughness: p.rough, metalness: p.metal, emissive: new THREE.Color().setRGB(p.em[0], p.em[1], p.em[2]), side: p.two ? THREE.DoubleSide : THREE.FrontSide }); m.name = p.name
    if (p.alpha === 'MASK') m.alphaTest = 0.4; if (p.alpha === 'BLEND') { m.transparent = true; m.opacity = p.color[3]; m.depthWrite = false; if (/glass|lens/i.test(p.name)) { m.map = null; m.opacity = 0.1; m.roughness = 0.04; m.roughnessMap = m.metalnessMap = m.aoMap = null; m.metalness = 0 } } return { geo: geos[i], mat: lit(m) }
  }) }
}
export const place = (x: number, y: number, z: number, ry = 0, s: number | [number, number, number] = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s))
/** Put copies of one model into a room. With `foot`, each darkens the floor under it. */
export async function stand(parent: THREE.Object3D, name: string, at: THREE.Matrix4[], foot = 0, env: THREE.Texture | null = null): Promise<THREE.Object3D> {
  const m = await loadModel(name), g = new THREE.Group(); for (const p of m.parts) { if (env) p.mat.envMap = env; const im = new THREE.InstancedMesh(p.geo, p.mat, at.length); at.forEach((a, i) => im.setMatrixAt(i, a)); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); g.add(im) }
  if (foot) {
    let f = feet.get(name); if (!f) { f = new THREE.TextureLoader().loadAsync(`${base}${name}-foot.webp`); feet.set(name, f) }
    const b = m.box, k = 0.35, w = b.max.x - b.min.x + 2 * k, d = b.max.z - b.min.z + 2 * k, pg = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate((b.min.x + b.max.x) / 2, 0, (b.min.z + b.max.z) / 2), im = new THREE.InstancedMesh(pg, under(await f, foot), at.length); at.forEach((a, i) => im.setMatrixAt(i, a.clone().setPosition(a.elements[12], a.elements[13] + 0.004, a.elements[14]))); im.renderOrder = 1; im.computeBoundingSphere(); g.add(im)
  }
  parent.add(g); return g
}
function under(t: THREE.Texture, k: number) { const m = new THREE.MeshBasicMaterial({ alphaMap: t, color: '#070504', transparent: true, opacity: k, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); return m }
