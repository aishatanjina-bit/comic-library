import * as THREE from 'three'
import type { CM } from '../../tools/cafe_kit'
import { lit } from '../three/light'
import { FOODS, foodOf, type Food, type Left } from './pastry'
import data from './pieces.json'
import type { Room } from './room'
/* The things in the glass case, one by one. The café was built as a whole; pieces.json (tools/cafe_food.mjs) says which triangles are whose. */
interface Piece { kind: string; x: number; y: number; z: number; yaw: number; dark?: boolean; runs: Partial<Record<CM, number[]>> }
const ALL = data.pieces as Piece[]
/** In the order in which they are taken: what lies on top first, then the row nearest to the barista. */
const ORDER = Object.fromEntries(FOODS.map(f => [f.id, ALL.filter(p => p.kind === f.id).sort((a, b) => Math.abs(a.y - b.y) > 0.012 ? b.y - a.y : Math.abs(a.x - b.x) > 0.04 ? b.x - a.x : a.z - b.z)])) as Record<Food, Piece[]>
/** Bites until it is gone. */
export const BITES = 4
/** Half the length along which it is eaten, and what it looks like inside. */
const INSIDE: Record<Food, [number, string]> = { croissant: [0.078, '#e9cd97'], pain: [0.052, '#ecd3a0'], muffin: [0.041, '#ecd29c'], cookie: [0.045, '#c08a4c'], bun: [0.052, '#e4bf88'], baguette: [0.085, '#f0dfbd'] }
/** One pastry on its own, lying with its middle on the origin. */
export interface Pastry { f: Food; g: THREE.Group; eaten: { value: number }; tall: number }
export class Tray {
  private index = new Map<CM, { ix: THREE.BufferAttribute; was: ArrayLike<number> }>(); private geos = new Map<Piece, { mat: CM; geo: THREE.BufferGeometry }[]>(); private shown: Left = Object.fromEntries(FOODS.map(f => [f.id, f.full])) as Left
  constructor(private room: Room, private env: THREE.Texture | null) {
    for (const m of ['crust', 'crumb', 'matte', 'coffee', 'ceramic', 'steel', ...new Set(ALL.flatMap(p => Object.keys(p.runs)))] as CM[]) { const o = room.parts.get(m), ix = o?.geometry.index; if (ix && ix.count === (data.count as Record<string, number>)[m]) this.index.set(m, { ix, was: ix.array.slice() }) }
    const t = ALL.find(p => p.kind === 'tongs'); if (t) this.hide(t, true) // the barista has a pair that can be picked up
  }
  /** Where the next one lies that will be taken when `left` are left after it. */
  spot(f: Food, left: number) { const p = this.piece(f, left); return { x: p.x, y: p.y, z: p.z, yaw: p.yaw } }
  private piece(f: Food, left: number) { const l = ORDER[f]; return l[Math.max(0, Math.min(l.length - 1, foodOf(f)!.full - 1 - left))] }
  private hide(p: Piece, on: boolean) { for (const [m, r] of Object.entries(p.runs) as [CM, number[]][]) { const q = this.index.get(m); if (!q) continue; for (let i = 0; i < r.length; i += 2) { for (let j = r[i]; j < r[i + 1]; j++) q.ix.array[j] = on ? 0 : q.was[j]; q.ix.addUpdateRange(r[i], r[i + 1] - r[i]) } q.ix.needsUpdate = true } }
  /** Leave this many of each in the case. */
  show(left: Left) { for (const { id, full } of FOODS) { const n = Math.max(0, Math.min(full, left[id])); if (n === this.shown[id]) continue; this.shown[id] = n; ORDER[id].forEach((p, i) => this.hide(p, i < full - n)) } }
  get out() { return this.shown }
  /** A copy of the one that is taken when `left` are left, to be carried about and eaten. */
  copy(f: Food, left: number): Pastry {
    const p = this.piece(f, left), g = new THREE.Group(), eaten = { value: 0 }; let tall = 0
    for (const { mat, geo } of this.cut(p)) { const m = new THREE.Mesh(geo, this.material(mat, f, p.dark, eaten)); g.add(m); tall = Math.max(tall, geo.boundingBox!.max.y) } return { f, g, eaten, tall }
  }
  private cut(p: Piece) {
    let l = this.geos.get(p); if (l) return l; l = []; const c = Math.cos(-p.yaw), s = Math.sin(-p.yaw)
    for (const [mat, r] of Object.entries(p.runs) as [CM, number[]][]) {
      const q = this.index.get(mat), src = this.room.parts.get(mat)?.geometry; if (!q || !src) continue; const ids = new Map<number, number>(), ix: number[] = [], P: number[] = [], N: number[] = [], U: number[] = [], C: number[] = [], a = src.attributes, turn = (o: number[], x: number, y: number, z: number) => o.push(x * c + z * s, y, -x * s + z * c)
      for (let i = 0; i < r.length; i += 2) for (let j = r[i]; j < r[i + 1]; j++) { const v = q.was[j]; let n = ids.get(v); if (n === undefined) { ids.set(v, n = ids.size); turn(P, a.position.getX(v) - p.x, a.position.getY(v) - p.y, a.position.getZ(v) - p.z); turn(N, a.normal.getX(v), a.normal.getY(v), a.normal.getZ(v)); U.push(a.uv.getX(v), a.uv.getY(v)); for (const k of [a.color.getX(v), a.color.getY(v), a.color.getZ(v)]) C.push(k * k * 2.5) } ix.push(n) }
      const geo = new THREE.BufferGeometry(); for (const [n, d, k] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3]] as const) geo.setAttribute(n, new THREE.Float32BufferAttribute(d, k)); geo.setIndex(ix); geo.computeBoundingBox(); geo.computeBoundingSphere(); l.push({ mat, geo })
    }
    this.geos.set(p, l); return l
  }
  /** Bitten from its end: what is gone is not drawn, and where the inside would show, there is crumb. */
  private material(mat: CM, f: Food, dark: boolean | undefined, eaten: { value: number }) {
    const T = this.room.tex, tile = (n: string, s: number, srgb = true) => { const k = n + s; let t = this.maps.get(k); if (!t) { t = T(n, srgb).clone(); t.repeat.set(1 / s, 1 / s); t.needsUpdate = true; this.maps.set(k, t) } return t }
    const o: Partial<Record<CM, THREE.MeshStandardMaterialParameters>> = { crust: { map: tile('crust.jpg', 0.12), normalMap: tile('crust_n.jpg', 0.12, false), roughness: 0.46 }, crumb: { normalMap: tile('crust_n.jpg', 0.06, false), roughness: 0.8, normalScale: new THREE.Vector2(0.6, 0.6) }, coffee: { roughness: 0.3 }, ceramic: { roughness: 0.25, envMapIntensity: 0.9 }, leaf: { roughness: 0.5 } }
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, envMap: this.env, side: THREE.DoubleSide, ...o[mat] }), [half, col] = INSIDE[f], fill = new THREE.Color(dark ? '#4a2616' : col), solid = !(f === 'baguette' && mat !== 'crust')
    m.onBeforeCompile = s => {
      s.uniforms.uEaten = eaten; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOwn; varying vec3 vCut;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn=position; vCut=normalMatrix*vec3(.8,.75,0.);')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOwn; varying vec3 vCut; uniform float uEaten;')
        .replace('#include <color_fragment>', `#include <color_fragment>
bool inner=false; if(uEaten>0.){ float edge=${(half * 1.02).toFixed(4)}-uEaten*${(half * 2 / BITES).toFixed(4)}; float a=abs(sin(vOwn.z*105.+uEaten*1.7)); edge+=.0065*(1.-a*a)-.012*exp(-vOwn.z*vOwn.z*900.); if(vOwn.x>edge) discard; ${solid ? `inner=!gl_FrontFacing; if(inner){ float h=fract(sin(dot(floor(vOwn.yz*1400.),vec2(12.9,78.2)))*43758.5); diffuseColor.rgb=vec3(${fill.r.toFixed(3)},${fill.g.toFixed(3)},${fill.b.toFixed(3)})*(.74+.2*h); }` : ''} }`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(inner) normal=normalize(vCut);').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif(inner) roughnessFactor=.95;')
    }
    const key = `bite${half}${dark ? 1 : 0}${solid}`; m.customProgramCacheKey = () => key; return lit(m)
  }
  private maps = new Map<string, THREE.Texture>()
}
/** A few crumbs, for a plate that has been eaten from. */
export function crumbs(env: THREE.Texture | null) {
  const n = 16, m = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), lit(new THREE.MeshStandardMaterial({ color: '#b57a3a', roughness: 0.9, envMap: env })), n), q = new THREE.Object3D(); for (let i = 0; i < n; i++) { const a = i * 2.4, r = 0.012 + 0.045 * ((i * 0.618) % 1), s = 0.0009 + 0.0012 * ((i * 0.37) % 1); q.position.set(Math.cos(a) * r, 0.0088 + r * 0.02 + s * 0.5, Math.sin(a) * r); q.rotation.set(i, i * 2, 0); q.scale.set(s * 1.4, s * 0.8, s); q.updateMatrix(); m.setMatrixAt(i, q.matrix) } return m
}
