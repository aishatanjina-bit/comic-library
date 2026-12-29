import * as THREE from 'three'
import { ARRIVALS, CATALOGUE, DEPARTMENTS, FEATURED, FLOORS, POPULAR, bayInfo, shelfCode, type Entry } from '../library/catalogue'
import { furnish } from './furnish'
import { BOARD, BW, COL, DESK, FY, LIFT_X, WALL, Z0, ZS, bayAt, bayZ } from '../library/plan'
import { drawSide } from '../art/pages'
import { rng } from '../art/kit'
import { Parts, buildShell, type Mat } from './shell'
import { atlas, crisp, coverAtlas, farRows, FRONT, inTurn, key as bookKey, sheet, shelve, stockBay, type Vol } from './spines'
import { isFull, need, paintingsReady } from '../art/paintings'
import type { Series } from '../library/stock'
import { lit, loadLight } from './light'
import { Lift } from './lift'
import { canvas, tex } from './textures'

export interface BookObj { id: string; floor: number; bay: number; mesh: THREE.Group; lift: number; fine: boolean; face: THREE.MeshStandardMaterial }
export interface Grand { group: THREE.Group; books: BookObj[]; bayHits: THREE.Mesh[]; hits: THREE.Mesh[]; lifts: Lift[]; mats: Record<Mat, THREE.Material>; cover(id: string): HTMLCanvasElement; detail(floor: number): void; show(floor: number, bay: number): void; tick(dt: number, spine: number, stand: number): void; close(): Close | null; filling(): boolean; soft: THREE.MeshStandardMaterial[]; later: Promise<unknown> }
export const COVER = 0.36
/** Printed colours are a little brighter than the light in the galleries would allow. */
const INKS = () => new THREE.Color(1.5, 1.6, 1.78)
/** The books of one bay, drawn sharply: spines, and covers turned to the front. */
export interface Shown { mesh: THREE.InstancedMesh; low: THREE.InstancedMesh; vols: Vol[]; lifts: Float32Array; idx: number[]; base: THREE.Matrix4[]; out: number }
export interface Close { floor: number; bay: number; spines: Shown; faces: Shown }
const url = (n: string) => `${import.meta.env.BASE_URL}hall/${n}`
const JPG = new Set(['plaster_n', 'paint_n', 'leather_n'])
/** The hall's surfaces. Asked for at once, while the front of the building is still being put up. */
export function surfaces(aniso: number) {
  const loader = new THREE.TextureLoader(), T = async (n: string, w: number, h = w, srgb = true) => { const t = await loader.loadAsync(url(n + (JPG.has(n) ? '.jpg' : '.webp'))); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / w, 1 / h); t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t }
  return Promise.all([T('floor', 2.4), T('aisle', 3.2), T('rough', 2.4, 2.4, false), T('step', 2.2), T('paint', 1.6), T('paint_n', 1.6, 1.6, false), T('plaster', 1.6), T('plaster_n', 1.6, 1.6, false), T('wood', 0.9, 1.8), T('wood_n', 0.9, 1.8, false), T('parquet', 1.7), T('parquet_n', 1.7, 1.7, false), T('parquet_r', 1.7, 1.7, false), T('table', 1.1, 2.2), T('table_n', 1.1, 2.2, false), T('table_r', 1.1, 2.2, false), T('leather', 0.35), T('leather_n', 0.35, 0.35, false), T('key', 0.44, 0.22), T('key_n', 0.44, 0.22, false), T('glass', 1.05), loadLight(url('light.webp'))]) as Promise<THREE.Texture[]>
}
export async function buildGrand(scene: THREE.Scene, small: boolean, aniso: number, surface: Promise<THREE.Texture[]>, progress: (n: number) => void): Promise<Grand> {
  const [floor, aisle, rough, step, paint, paintN, plaster, plasterN, wood, woodN, parquet, parquetN, parquetR, table, tableN, tableR, leather, leatherN, key, keyN, glass] = await surface
  progress(0.4); aisle.offset.x = 0.5
  const std = (o: THREE.MeshStandardMaterialParameters) => lit(new THREE.MeshStandardMaterial(o)), N = (n: number) => new THREE.Vector2(n, n)
  const M: Record<Mat, THREE.Material> = {
    floor: std({ map: floor, roughnessMap: rough, roughness: 1, envMapIntensity: 1 }), aisle: std({ map: aisle, roughness: 0.17 }), step: std({ map: step, roughness: 0.34 }), paint: std({ map: paint, normalMap: paintN, normalScale: N(0.5), roughness: 0.56 }), plaster: std({ map: plaster, normalMap: plasterN, normalScale: N(0.7), roughness: 0.86 }),
    wood: std({ map: wood, normalMap: woodN, normalScale: N(0.8), roughness: 0.46 }), back: std({ map: wood, color: '#5e4a3e', roughness: 0.7 }), parquet: std({ map: parquet, normalMap: parquetN, normalScale: N(0.6), roughnessMap: parquetR, roughness: 1 }), rail: std({ map: wood, color: '#b89a86', roughness: 0.26 }), cabin: std({ map: wood, normalMap: woodN, normalScale: N(0.25), color: '#c4b2a0', roughness: 0.38 }),
    iron: std({ color: '#2b2c30', roughness: 0.46, metalness: 0.55 }), gold: std({ color: '#c79a4e', roughness: 0.36, metalness: 0.88 }), brass: std({ color: '#b98a45', roughness: 0.28, metalness: 0.92 }), key: std({ map: key, normalMap: keyN, normalScale: N(1), roughness: 0.42, metalness: 0.5 }),
    table: std({ map: table, normalMap: tableN, normalScale: N(0.45), roughnessMap: tableR, roughness: 1.5 }), leather: std({ map: leather, normalMap: leatherN, normalScale: N(0.8), color: '#3f6a4d', roughness: 0.5 }), marble: std({ map: step, roughness: 0.2 }),
    black: std({ color: '#0c0a09', roughness: 0.9 }), globe: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.85, 1.0), fog: false }), glass: new THREE.MeshBasicMaterial({ map: glass, color: new THREE.Color(1.5, 1.42, 1.27), fog: false }),
  }
  const lift = (m: Mat, k: number) => (M[m] as THREE.MeshStandardMaterial).color.multiplyScalar(k); lift('wood', 1.75); lift('back', 1.5); lift('parquet', 1.25); lift('cabin', 1.05)
  const g = new THREE.Group(); scene.add(g); const S = buildShell(small), mesh = (geo: THREE.BufferGeometry, m: Mat) => { const q = new THREE.Mesh(geo, M[m]); q.castShadow = m !== 'glass' && m !== 'globe'; q.receiveShadow = true; q.matrixAutoUpdate = false; return q }
  for (const [m, geo] of S.solid) g.add(mesh(geo, m))
  for (const i of S.inst) { // split each run in two halves of the hall so the camera only draws what it faces
    for (const near of [true, false]) { const at = i.at.filter(m => (m.elements[13] > 8) === near); if (!at.length) continue; const im = new THREE.InstancedMesh(i.geo, M[i.mat], at.length); at.forEach((m, k) => im.setMatrixAt(k, m)); im.castShadow = i.mat !== 'globe' && i.tag !== 'case'; im.receiveShadow = true; im.computeBoundingSphere(); g.add(im) }
  }
  progress(0.6); await paintingsReady
  /* ---------- the stock ---------- */
  const soft: THREE.MeshStandardMaterial[] = [], rowsT = sheet(farRows(small ? 2048 : 4096), aniso); rowsT.wrapS = rowsT.wrapT = THREE.RepeatWrapping; const rowM = std({ map: rowsT, roughness: 0.5, color: new THREE.Color(0.6, 0.58, 0.57) }), r = rng(41), strips: THREE.Mesh[] = []; crisp(rowM)
  for (let f = 0; f < 4; f++) { const pos: number[] = [], nor: number[] = [], uv: number[] = [], v = new THREE.Vector3(), n = new THREE.Vector3(); for (const w of S.rows) if (w.floor === f) { const u0 = r(), k = Math.floor(r() * 4) / 4, h = w.h * 0.96, du = w.w / 4.4 * 0.56 / w.h; n.set(0, 0, 1).transformDirection(w.m); for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) { v.set(x * w.w, y * h, 0.405).applyMatrix4(w.m); pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); uv.push(u0 + x * du, k + 0.002 + y * 0.244) } } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); const s = new THREE.Mesh(q, rowM); g.add(s); strips.push(s) }
  const pagesM = std({ color: '#e4d6b4', roughness: 0.85 })
  interface FloorStock { spines: THREE.InstancedMesh | null; faces: THREE.InstancedMesh | null; vols: Vol[]; fronts: Vol[]; done: boolean }
  const stock: (FloorStock | null)[] = [null, null, null, null], bays = (f: number) => [...new Set(S.rows.filter(q => q.floor === f).map(q => q.bay))], layouts = new Map<string, ReturnType<typeof stockBay>>(), layout = (f: number, b: number) => { const k = f + ':' + b; let l = layouts.get(k); if (!l) { l = stockBay(S.rows.filter(q => q.floor === f && q.bay === b), f, b); layouts.set(k, l) } return l }
  let now = 0
  /** Put real, separate books on the floor you are on. Until they are drawn, the painted rows stay. */
  const fillFloor = async (f: number) => { if (stock[f]) return; const me: FloorStock = stock[f] = { spines: null, faces: null, vols: [], fronts: [], done: false }; for (const b of bays(f)) { const l = layout(f, b); me.vols.push(...l.vols); me.fronts.push(...l.faces); await new Promise(q => setTimeout(q)) }
    const A = atlas(me.vols, small ? 2048 : 4096, small ? 150 : 256), C = coverAtlas(me.fronts, small ? 2048 : 4096, small ? 150 : 256); await inTurn([...A.jobs, ...C.jobs], 9, () => false); me.spines = shelve(me.vols, sheet(A.cv, aniso), A.at, INKS()); me.faces = shelve(me.fronts, sheet(C.cv, aniso), C.at, INKS(), true); g.add(me.spines, me.faces); me.done = true; dress() }
  const dress = () => stock.forEach((s, i) => { const on = i === now; if (s?.spines) s.spines.visible = s.faces!.visible = on; strips[i].visible = !(on && s?.done) })
  const box = slab()
  /** The bay in front of you, redrawn sharp enough to read. */
  let close: Close | null = null, token = 0; const zero = new THREE.Matrix4().makeScale(0, 0, 0)
  const swap = (mesh: THREE.InstancedMesh, low: THREE.InstancedMesh, vols: Vol[], all: Vol[]): Shown => { const idx = vols.map(v => all.indexOf(v)), base = idx.map(i => { const m = new THREE.Matrix4(); low.getMatrixAt(i, m); return m }); idx.forEach(i => low.setMatrixAt(i, zero)); low.instanceMatrix.needsUpdate = true; g.add(mesh); return { mesh, low, vols, lifts: new Float32Array(vols.length), idx, base, out: -1 } }
  const drop = (q: Shown) => { q.idx.forEach((i, k) => q.low.setMatrixAt(i, q.base[k])); q.low.instanceMatrix.needsUpdate = true; g.remove(q.mesh); const m = q.mesh.material as THREE.MeshStandardMaterial; m.map?.dispose(); m.dispose(); q.mesh.geometry.dispose(); q.mesh.dispose() }
  const show = async (f: number, b: number) => { if (close?.floor === f && close.bay === b) return; const t0 = ++token, stop = () => t0 !== token
    while (!stock[f]?.done) { if (stop()) return; if (!stock[f]) void fillFloor(f); await new Promise(q => setTimeout(q, 60)) } const l = layout(f, b), near = [...l.vols].sort((a, c) => +c.show - +a.show), fronts = [...l.faces].sort((a, c) => +c.show - +a.show)
    await need([...new Set([...fronts, ...near.filter(v => v.show)].map(v => v.s.id))], 3500); if (stop()) return; const A = atlas(near, small ? 2048 : 4096, small ? 400 : 580), sharp = near.filter(v => A.at.has(bookKey(v))), C = coverAtlas(fronts, small ? 1700 : 3300, small ? 336 : 470); if (!await inTurn([...A.jobs, ...C.jobs], 8, stop)) return
    if (close) { drop(close.spines); drop(close.faces) } const Z = stock[f]!; close = { floor: f, bay: b, spines: swap(shelve(sharp, sheet(A.cv, aniso), A.at, INKS()), Z.spines!, sharp, Z.vols), faces: swap(shelve(fronts, sheet(C.cv, aniso), C.at, INKS(), true), Z.faces!, fronts, Z.fronts) } }
  /** Slide volumes in and out. */
  const M4 = new THREE.Matrix4(), T4 = new THREE.Matrix4(), S4 = new THREE.Matrix4(), slide = (q: Shown, on: number, dt: number, k: number) => { let any = false; const L = q.mesh.geometry.attributes.look as THREE.InstancedBufferAttribute; q.vols.forEach((v, i) => { const to = i === on ? 1 : 0, l = q.lifts, gone = q.out === i; if (!to && l[i] === 0 && !gone) return; l[i] += (to - l[i]) * (1 - Math.exp(-dt * 10)); if (!to && l[i] < 0.002) l[i] = 0; q.mesh.setMatrixAt(i, gone ? zero : M4.copy(v.m).multiply(T4.makeTranslation(0, l[i] * 0.004, l[i] * k)).multiply(S4.makeScale(v.w, v.h, v.d))); L.setY(i, l[i]); any = true }); if (any) { q.mesh.instanceMatrix.needsUpdate = true; L.needsUpdate = true } }
  const tick = (dt: number, spine: number, st: number) => { if (close) { slide(close.spines, spine, dt, 0.09); slide(close.faces, st, dt, 0.075) } }
  /* ---------- comics, face out ---------- */
  const covers = new Map<string, HTMLCanvasElement>(), cover = (id: string) => { let c = covers.get(id); if (!c) { c = drawSide(CATALOGUE.find(e => e.book.id === id)!.book, 0, small ? 0.5 : 0.62); if (isFull(id)) covers.set(id, c) } return c }
  const books: BookObj[] = [], bayHits: THREE.Mesh[] = [], hits: THREE.Mesh[] = [], none = new THREE.MeshBasicMaterial({ visible: false }), byBay = new Map<string, Entry[]>()
  for (const e of CATALOGUE) { const k = e.dept.floor + ':' + e.bay; byBay.set(k, [...(byBay.get(k) ?? []), e]) }
  let n = 0; for (const [k, list] of byBay) {
    const [f, b] = k.split(':').map(Number), A = bayAt(f, b), at = new THREE.Group(); at.position.set(A.x, A.y, A.z); at.rotation.y = Math.atan2(A.nx, A.nz); g.add(at)
    list.forEach(e => { const t = tex(drawSide(e.book, 0, 0.18)); t.anisotropy = aniso; const face = std({ map: t, roughness: 0.6, envMapIntensity: 0.45, color: new THREE.Color(1.15, 1.2, 1.3) }), cl = std({ color: e.book.c[0], roughness: 0.55 }), bg = new THREE.Group(), m = new THREE.Mesh(box, [cl, pagesM, face]); m.position.y = 0.742; m.castShadow = false; m.receiveShadow = true; bg.add(m); bg.scale.setScalar(COVER); { const q = layout(f, b).reads.find(z => z.id === e.book.id)!; bg.position.set(q.x, q.y, 0.345) } bg.rotation.x = -0.12; bg.userData.base = bg.position.clone(); m.userData.book = e.book.id; at.add(bg); books.push({ id: e.book.id, floor: f, bay: b, mesh: bg, lift: 0, fine: false, face }) })
    if (++n % 6 === 0) { progress(0.6 + 0.3 * n / byBay.size); await new Promise(r => setTimeout(r)) }
  }
  /* ---------- lettering ---------- */
  const gilt = (c: CanvasRenderingContext2D, h: number) => { const q = c.createLinearGradient(0, h * 0.15, 0, h * 0.85); q.addColorStop(0, '#fff0c4'); q.addColorStop(0.5, '#e8bd6a'); q.addColorStop(1, '#a87630'); return q }
  const board = (w: number, h: number, lines: [string, number, string?][], back = '#1c1512', trim = true) => canvas(w, h, c => { const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, back); q.addColorStop(1, '#0e0a08'); c.fillStyle = q; c.fillRect(0, 0, w, h); if (trim) { c.strokeStyle = '#b58a44'; c.lineWidth = h * 0.028; c.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h * 0.86) } c.textAlign = 'center'; c.textBaseline = 'middle'; const tot = lines.reduce((a, l) => a + l[1], 0); let y = h / 2 - tot * h / 2; for (const [t, k, font = 'Cinzel'] of lines) { let s = k * h * 0.74; do { c.font = `600 ${s}px ${font}`; s *= 0.96 } while (c.measureText(t).width > w * 0.9); c.fillStyle = gilt(c, h); c.fillText(t, w / 2, y + k * h / 2 + s * 0.05); y += k * h } })
  const sign = (cv: HTMLCanvasElement, w: number, h: number, x: number, y: number, z: number, ry: number, glow = 0.45) => { const t = tex(cv); t.anisotropy = aniso; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std({ map: t, roughness: 0.42, metalness: 0.15, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: glow })); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m }
  const F = new Parts()
  for (let f = 0; f < 4; f++) for (let b = 0; b < 20; b++) { const I = bayInfo(f, b); if (!I) continue; const A = bayAt(f, b), ry = Math.atan2(A.nx, A.nz), w = Math.min(2.7, A.w - 0.7); sign(board(1024, 104, [[I.sub, 1]], '#2a160c', false), w, w * 104 / 1024, A.x + A.nx * 0.49, A.y + 3.52, A.z + A.nz * 0.49, ry, 0.5)
    const tx = A.nz ? -1 : 0, tz = A.nx ? -A.nx : 0, o = A.w / 2 - 0.3; sign(board(160, 110, [[shelfCode(f, b), 1]], '#3a2412', true), 0.22, 0.151, A.x + A.nx * 0.525 + tx * -o, A.y + 1.62, A.z + A.nz * 0.525 + tz * -o, ry, 0.5)
    const h = new THREE.Mesh(new THREE.BoxGeometry(A.nx ? 0.7 : A.w, 3.8, A.nx ? A.w : 0.7), none); h.position.set(A.x + A.nx * 0.25, A.y + 1.9, A.z + A.nz * 0.25); h.userData = { floor: f, bay: b }; g.add(h); bayHits.push(h) }
  // department boards hang in the arches, readable from the atrium and from the gallery
  for (const d of DEPARTMENTS) { const bays = d.subs.flatMap(s => s.bays); if (bays[0] >= 16) { const y = FY[3]; sign(board(1400, 170, [[d.name, 1]]), 4.4, 0.535, 0, y + 0.52, Z0 - 0.08, Math.PI, 0.5); F.box('wood', 4.5, 0.62, 0.05, 0, y + 0.52, Z0 - 0.045); continue }
    const b = bays[Math.floor((bays.length - 1) / 2)], s = b < 8 ? -1 : 1, z = bayZ(b), y = FY[d.floor] + (d.floor ? 3.78 : 4.45), top = FY[d.floor] + (d.floor ? 4.46 : 5.14), x = s * COL; const cv = board(1400, 190, d.no ? [[`Department ${String(d.no).padStart(2, '0')}`, 0.3], [d.name, 0.56]] : [[d.name, 0.9]]); for (const k of [-1, 1]) sign(cv, 3.3, 0.448, x + k * 0.042, y, z, k * Math.PI / 2, 0.5); F.box('wood', 0.07, 0.52, 3.4, x, y, z); for (const q of [-1.3, 1.3]) F.box('brass', 0.02, top - y - 0.2, 0.02, x, (top + y + 0.26) / 2, z + q) }
  for (let f = 0; f < 4; f++) for (const s of [-1, 1]) sign(board(1100, 210, [[FLOORS[f].name, 0.42], [FLOORS[f].title, 0.4]], '#24140b'), 2.4, 0.458, s * LIFT_X, FY[f] + 3.08, ZS + 0.125, 0, 0.5)
  for (let f = 1; f < 4; f++) sign(board(420, 160, [[FLOORS[f].tag, 1]]), 0.9, 0.343, 0, FY[f] + 0.5, Z0 - BW * 8 + 0.05, 0, 0.5)
  /* ---------- the Grand Hall: desk, directory, picture walls, tables, coffee ---------- */
  { const { x, z } = DESK; sign(board(900, 150, [['Reception & Information', 1]]), 1.5, 0.25, x, 0.55, z + 0.652, 0, 0.35); const h = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.7, 1.8), none); h.position.set(x, 0.85, z); h.userData.place = 'reception'; g.add(h); hits.push(h) }
  { const { x, z } = BOARD, w = 1.9, H = 2.05; for (const k of [-1, 1]) { F.lathe('brass', [0.12, 0, 0.12, 0.03, 0.035, 0.07, 0.03, 2.5, 0.05, 2.56, 0, 2.66], x + k * (w / 2 + 0.06), 0, z, 14) } F.box('wood', w + 0.06, H + 0.06, 0.07, x, 1.48, z); const cv = canvas(1100, 1186, c => { c.fillStyle = '#140e0b'; c.fillRect(0, 0, 1100, 1186); c.strokeStyle = '#b58a44'; c.lineWidth = 6; c.strokeRect(24, 24, 1052, 1138); c.textAlign = 'center'; c.fillStyle = gilt(c, 160); c.font = '600 62px Cinzel'; c.fillText('Floor Directory', 550, 112); let y = 190; c.textAlign = 'left'; for (const f of [3, 2, 1, 0]) { c.fillStyle = '#e8bd6a'; c.font = '600 42px Cinzel'; c.fillText(f ? FLOORS[f].tag : 'G', 70, y + 8); c.font = '600 36px Cinzel'; c.fillText(FLOORS[f].title, 170, y + 8); c.fillStyle = '#efe2c6'; c.font = '600 32px Figtree'; const l = DEPARTMENTS.filter(d => d.floor === f).map(d => d.name); if (!f) l.push('New Arrivals, Popular Comics', 'Live Reading Lounge, Coffee Corner'); for (const t of l) { y += 41; c.fillText(t, 170, y + 8) } y += 68 } }); for (const k of [0, 1]) sign(cv, w, H, x, 1.48, z + (k ? -0.04 : 0.04), k * Math.PI, 0.55); const h = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.6, 0.5), none); h.position.set(x, 1.3, z); h.userData.place = 'directory'; g.add(h); hits.push(h) }
  // framed covers: pictures of the comics, not second copies
  const wallOf = (id: string, title: string, list: Entry[], b: number) => { const z = bayZ(b) - BW / 2, x = WALL; F.box('wood', 0.06, 1.0, BW * 2 - 0.5, x - 0.04, 0.5, z); F.box('wood', 0.1, 0.05, BW * 2 - 0.46, x - 0.06, 1.02, z); sign(board(1000, 130, [[title, 1]]), 3.4, 0.442, x - 0.05, 3.25, z, -Math.PI / 2, 0.55); const W = Math.min(1.32, (BW * 2 - 0.8) / list.length)
    list.forEach((e, i) => { const zz = z + (i - (list.length - 1) / 2) * W, w = 0.92, hh = 1.288, m = std({ map: null, color: new THREE.Color(1.7, 1.7, 1.7), roughness: 0.3 }); const p = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), m); const t = tex(drawSide(e.book, 0, small ? 0.26 : 0.4)); t.anisotropy = aniso; m.map = t; if (!isFull(e.book.id)) void need([e.book.id], 20000).then(() => { const u = tex(drawSide(e.book, 0, small ? 0.26 : 0.4)); u.anisotropy = aniso; m.map = u; t.dispose() }); p.position.set(x - 0.055, 2.05, zz); p.rotation.y = -Math.PI / 2; p.userData.poster = e.book.id; g.add(p); hits.push(p); for (const [a, bb, cc, d] of [[w + 0.12, 0.06, 0, hh / 2 + 0.03], [w + 0.12, 0.06, 0, -hh / 2 - 0.03]]) F.box('gold', 0.05, bb, a, x - 0.04, 2.05 + d, zz + cc); for (const k of [-1, 1]) F.box('gold', 0.05, hh + 0.02, 0.06, x - 0.04, 2.05, zz + k * (w / 2 + 0.03)) }) }
  wallOf('featured', 'Featured Comics', FEATURED, 8); wallOf('arrivals', 'New Arrivals', ARRIVALS, 10); wallOf('popular', 'Popular Comics', POPULAR, 12)
  const { shades, later } = furnish(g, F, small); soft.push(shades)
  for (const [m, geo] of F.merged()) g.add(mesh(geo, m))
  /* ---------- lifts ---------- */
  M.brass.side = THREE.DoubleSide; M.cabin.side = THREE.DoubleSide; const lifts = [-1, 1].map(s => new Lift(g, s, M, std)); progress(0.95)
  const upgrade: BookObj[] = []; let busy = false
  const pump = async () => { const b = upgrade.shift(); if (!b) { busy = false; return } await need([b.id], 6000); if (!b.fine) { b.fine = true; const old = b.face.map; b.face.map = tex(cover(b.id)); b.face.map.anisotropy = aniso; old?.dispose() } setTimeout(() => void pump(), 40) }
  const detail = (f: number) => { now = f; dress(); if (!stock[f]) void fillFloor(f); upgrade.unshift(...books.filter(b => b.floor === f && !b.fine)); if (!busy) { busy = true; void pump() } }
  return { group: g, books, bayHits, hits, lifts, mats: M, cover, detail, show: (f, b) => void show(f, b), tick, close: () => close, filling: () => stock.some(q => q && !q.done), soft, later }
}
/** A closed comic with three materials: boards, page edges, front. */
function slab() { const q = FRONT, pt = q.attributes.part.array, g = new THREE.BufferGeometry(), sets: number[][] = [[], [], []]; for (let i = 0; i < pt.length; i++) sets[pt[i] === 0 ? 2 : pt[i] === 1 ? 0 : 1].push(i); const ord = sets.flat(); for (const k of ['position', 'normal', 'uv'] as const) { const a = q.attributes[k]; g.setAttribute(k, new THREE.Float32BufferAttribute(ord.flatMap(i => Array.from({ length: a.itemSize }, (_, j) => a.array[i * a.itemSize + j])), a.itemSize)) } g.translate(0, -0.5, -0.5); g.scale(1.06, 1.484, 0.13); g.addGroup(0, sets[0].length, 0); g.addGroup(sets[0].length, sets[1].length, 1); g.addGroup(sets[0].length + sets[1].length, sets[2].length, 2); return g }
