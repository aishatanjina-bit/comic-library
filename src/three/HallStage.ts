import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { Visitors } from '../live/visitors'
import { Crowd, type Tag } from '../live/crowd'
import type { Visitor } from '../backend/presence'
import { online } from '../backend/client'
import { litTree } from './light'
import { Desk, type DeskRect, type DeskView } from './desk'
import { Tables } from '../live/tables'
import { LongTables, type Sitting } from '../group/tables'
import { SOLO } from '../solo/plan'
import { SoloSeats, type Sitter } from '../solo/seats'
import type { Session } from '../live/types'
import { bayInfo } from '../library/catalogue'
import { EYE, FY, LIFT_X, ZL, ZS, bayAt, canStand, nearestStand, slide, walk, GRAND_TABLES, groupSeat } from '../library/plan'
import { buildHall, type Hall } from './hall'
import type { BookObj } from './grand'
import { Cafe } from '../cafe/cafe'
import { BAR_Z, COUNTER, PICKUP, SEATS, WALLX } from '../cafe/plan'
import type { Series } from '../library/stock'

import { LEAF, rest, type Eye } from '../arrival/scene'
import { Garden } from './garden'
export type View = { at: 'gate' } | { at: 'entering' } | { at: 'exiting' } | { at: 'walk' } | { at: 'shelf'; floor: number; bay: number } | { at: 'table'; table: number; join: boolean } | { at: 'cafe'; spot: string } | { at: 'group'; table: number; seat: number | null } | { at: 'solo'; seat: number; sit: boolean }
export type Way = 'auto' | 'stairs' | 'lift'
export interface Rect { x: number; y: number; h: number }
export interface Spot { floor: number; x: number; z: number; yaw: number }
interface Callbacks {
  onHoverBook(id: string | null): void; onPickBook(id: string): void; onVolume(v: (Rect & { s: Series; vol: number }) | null, pick: boolean): void; onEntered(): void; onSwipe(dir: number): void; onBack(): void; onExited(): void; /** How dark it is for a moment on a long way out, 0 to 1. */ onShade?(v: number): void; /** On the way through the front doors: where the eye is while it is outside, and how far they are open. */ onDoor?(at: Eye | null, open: number): void; onPickGroup(i: number): void; onGroups(s: TableSpot[]): void; onSolos(s: TableSpot[]): void; onPickTable(i: number): void; onTables(spots: TableSpot[]): void
  onBay(floor: number, bay: number): void; onPoster(id: string): void; onLift(): void; onStairs(dir: number): void; onPlace(p: string): void; onTrip(what: Trip | null): void; onSpot(s: Spot): void; onNear(dept: string | null, bay: number): void; onHint(t: string): void
}
export interface Trip { floor: number; by: 'walk' | 'stairs' | 'lift' }
export interface TableSpot { x: number; y: number; far: number; seen: boolean }
interface Step { dur: number; run(t: number, dt: number): void; begin?(): void; look?(t: number): [number, number] | null }
const TAU = Math.PI * 2, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10), smooth = (a: number, b: number, x: number) => ease(clamp((x - a) / (b - a), 0, 1))
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), near = (a: number, b: number) => { const d = (((b - a) % TAU) + TAU) % TAU; return d > Math.PI ? d - TAU : d }
/** Yaw 0 looks down the hall (-z); positive turns left. */
const toward = (dx: number, dz: number) => Math.atan2(-dx, -dz)

/** A weight on hinges: from 0 to 1, gently at both ends. */
/** How far the front doors open, and how long they take to close behind somebody; when they begin to open, when they stand open, and when the visitor is inside. */
const DOORSTEP = -1.3, OPEN = 1.46, SWING = 4.02, OPENS = 4.7, OPENED = 9.9, INSIDE = 16.9
const heavy = (x: number) => { const t = clamp(x, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10) }
/** A smooth way through places at given times, never going back between them. */
const along = (P: [number, number][], t: number) => {
  const n = P.length; if (t <= P[0][0]) return P[0][1]; if (t >= P[n - 1][0]) return P[n - 1][1]; const d = P.slice(1).map((p, i) => (p[1] - P[i][1]) / (p[0] - P[i][0])), m = P.map((_, i) => !i || i === n - 1 || d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]))
  const i = P.findIndex((p, j) => j < n - 1 && t < P[j + 1][0] && t >= p[0]), h = P[i + 1][0] - P[i][0], u = (t - P[i][0]) / h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * P[i][1] + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * P[i + 1][1] + (u3 - u2) * h * m[i + 1]
}

export class HallStage {
  renderer: THREE.WebGLRenderer; camera = new THREE.PerspectiveCamera(50, 1, 0.08, 120); hall!: Hall; tables!: Tables; cafe!: Cafe; view: View = { at: 'gate' }; floor = 0
  /** Walking pace, 0.6 to 1.8. */
  pace = 1
  /** Jump instead of walking. */
  brisk = false
  hush = false; still = false
  visitors?: Visitors; crowd?: Crowd; private composer?: EffectComposer; private pass?: RenderPass; private desk?: Desk; private atDesk = false; private raf = 0; private last = 0; private time = 0; private enterT = 0
  pos = V(0, 1.9, 11.4); private yaw = 0; private pitch = 0; private yawTo = 0; private pitchTo = 0; private vel = V(); private push = 0; private zoom = 1; private zoomTo = 1
  private steps: Step[] = []; private st = 0; private trip: Trip | null = null; private dest: View = { at: 'gate' }
  private keys = new Set<string>(); private mouse = new THREE.Vector2(); private par = new THREE.Vector2(); private hoverBook: string | null = null; private outBook: string | null = null; private found: string | null = null; private hint = ''
  private down: { x: number; y: number; px: number; py: number; t: number; id: number } | null = null; private touches = new Map<number, { x: number; y: number }>(); private pinch = 0
  private w = 1; private h = 1; private dpr = 1; private now = 1; private slow = 0; private quick = 0; private drops = 0; private sharp = true; private rest = 0; private seen = new THREE.Matrix4(); private wheelAt = 0; private paused = false; private ready = false; private tick = 0; private nearKey = ''; private ring!: THREE.Mesh; private env: THREE.Texture | null = null
  readonly small = Math.min(innerWidth, innerHeight) < 600 || matchMedia('(pointer: coarse)').matches
  readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches

  constructor(private canvas: HTMLCanvasElement, private cb: Callbacks) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.now = this.dpr = Math.min(devicePixelRatio, this.small ? 1.6 : 1.5)
  }
  async init(progress: (n: number) => void, start: View) {
    this.hall = await buildHall(this.small, Math.min(16, this.renderer.capabilities.getMaxAnisotropy()), progress); this.tables = new Tables(this.hall, this.calm); this.long = new LongTables(this.hall, this.calm, this.small); this.quiet = new SoloSeats(this.hall, this.calm, this.small)
    const s = this.hall.scene, pm = new THREE.PMREMGenerator(this.renderer); s.environment = pm.fromScene(s.userData.envScene, 0.05).texture; s.environmentIntensity = 0.42
    // photograph the finished hall once, for reflections in marble, brass and varnish
    const L = this.hall.lights; L.sun.intensity = SUN; this.hall.grand.lifts.forEach(l => l.set(0, 0, 0)); s.fog = null; this.renderer.toneMapping = THREE.NoToneMapping
    const rt = new THREE.WebGLCubeRenderTarget(this.small ? 256 : 512, { type: THREE.HalfFloatType, generateMipmaps: false }), cc = new THREE.CubeCamera(0.1, 80, rt); cc.position.set(0, 3.2, -21); s.add(cc); cc.update(this.renderer, s); this.env = pm.fromCubemap(rt.texture).texture; s.remove(cc); rt.dispose(); pm.dispose()
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; s.fog = new THREE.FogExp2('#cdbfa8', 0.0014); L.sun.intensity = 0; this.hall.front.light(this.renderer)
    s.traverse(o => { const m = (o as THREE.Mesh).material; if (m) for (const k of Array.isArray(m) ? m : [m]) if (k.userData.lit) (k as THREE.MeshStandardMaterial).envMap = this.env }); this.tables.env = this.env; this.tables.relight(); void this.hall.grand.later.then(() => { this.hall.grand.group.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m && !Array.isArray(m) && m.userData.lit && !m.envMap) m.envMap = this.env }); L.sun.shadow.needsUpdate = true; if (this.paused) this.draw() })
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.235, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe2a8', transparent: true, opacity: 0, depthWrite: false, fog: false })); s.add(this.ring)
    if (!this.small) { const t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.composer = new EffectComposer(this.renderer, t); this.pass = new RenderPass(s, this.camera); this.composer.addPass(this.pass); this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.045, 0.45, 2.4)); this.composer.addPass(new OutputPass()) }
    this.garden = new Garden(`${import.meta.env.BASE_URL}arrival/`, this.small, this.renderer.capabilities.getMaxAnisotropy()); s.add(this.garden.mesh, this.garden.wall)
    this.resize(); this.place(start); this.ready = true
    const c = this.canvas; addEventListener('resize', this.resize); c.addEventListener('pointermove', this.move); c.addEventListener('pointerdown', this.press); addEventListener('pointerup', this.release); addEventListener('pointercancel', this.release); c.addEventListener('pointerleave', this.leave); addEventListener('wheel', this.wheel, { passive: false }); addEventListener('blur', this.stop)
    this.cafe = new Cafe(this.hall.scene, this.renderer, this.env, this.small, this.calm, Math.min(8, this.renderer.capabilities.getMaxAnisotropy()), id => this.hall.cover(id)); if (online) { this.crowd = new Crowd(o => { litTree(o, this.env) }, this.small ? 5 : 14, this.calm); this.hall.scene.add(this.crowd.group) } else if (!this.small && !this.calm) { this.visitors = new Visitors(o => { litTree(o, this.env) }, id => this.hall.cover(id)); this.hall.scene.add(this.visitors.group) } this.last = performance.now(); this.loop(this.last)
  }
  dispose() { cancelAnimationFrame(this.raf); removeEventListener('resize', this.resize); removeEventListener('pointerup', this.release); removeEventListener('pointercancel', this.release); removeEventListener('wheel', this.wheel); removeEventListener('blur', this.stop); this.renderer.dispose() }
  resize = () => {
    this.w = this.canvas.clientWidth || innerWidth; this.h = this.canvas.clientHeight || innerHeight; this.renderer.setPixelRatio(this.now); this.renderer.setSize(this.w, this.h, false); this.composer?.setPixelRatio(this.now); this.composer?.setSize(this.w, this.h)
    this.camera.aspect = this.w / this.h; this.lens(); this.desk?.aspect(this.w / this.h); if (this.ready && this.paused) this.draw()
  }
  private base() { const tall = this.camera.aspect < 0.8; return this.view.at === 'gate' || this.view.at === 'entering' || this.view.at === 'exiting' ? tall ? 62 : 48 : this.view.at === 'walk' ? tall ? 74 : 58 : this.view.at === 'group' ? tall ? 74 : this.view.seat === null ? 56 : 60 : this.view.at === 'solo' ? tall ? 70 : this.view.sit ? 58 : 48 : tall ? 62 : 50 }
  private fovNow = 48
  private lens(dt = 0) { const O = this.out; if (O && this.view.at === 'exiting') { const k = smooth(0, O.at[1], this.enterT); this.fovNow = O.fov + (this.base() - O.fov) * k; this.zoom = this.zoomTo = O.zoom + (1 - O.zoom) * k; const f = 2 * Math.atan(Math.tan(this.fovNow * Math.PI / 360) / this.zoom) * 180 / Math.PI; if (Math.abs(f - this.camera.fov) > 0.001) { this.camera.fov = f; this.camera.updateProjectionMatrix() } return } const to = this.base(); this.fovNow = dt ? this.fovNow + (to - this.fovNow) * (1 - Math.exp(-dt * 2.4)) : to; this.zoom += (this.zoomTo - this.zoom) * (dt ? 1 - Math.exp(-dt * 7) : 1); const f = 2 * Math.atan(Math.tan(this.fovNow * Math.PI / 360) / this.zoom) * 180 / Math.PI; if (Math.abs(f - this.camera.fov) > 0.01 || !dt) { this.camera.fov = f; this.camera.updateProjectionMatrix() } }
  get moving() { return !!this.trip }
  /** What the others need to draw me: where my eyes are, and which way they look. */
  get stance() { return { floor: this.floor, x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw, inside: this.ready && (this.indoors(this.view) || this.view.at === 'exiting') /* on the way out is not gone yet: the others see me go */ } }
  /** Who stands in the hall (`l`), and everybody's coffee, also that of people in a chair. */
  company(l: Visitor[], all: Visitor[] = l) { this.soon('company', () => { this.crowd?.set(l); this.cups = all }) }
  private cups: Visitor[] = []
  onPeople: ((l: Tag[]) => void) | null = null
  get where(): Spot { return { floor: this.floor, x: this.pos.x, z: this.pos.z, yaw: this.yaw } }

  /* ---------- where each view stands ---------- */
  private pose(v: View): { floor: number; x: number; y: number; z: number; yaw: number; pitch: number } {
    const a = this.camera.aspect, tall = a < 0.8
    if (v.at === 'shelf') { const A = bayAt(v.floor, v.bay), t = Math.tan((tall ? 62 : 50) * Math.PI / 360), d = 0.42 + clamp(Math.max((tall ? 1.28 : 2.1) / (2 * t * a), (tall ? 1.7 : 1.72) / (2 * t)), 1.1, 3.6), aim = tall ? 1.12 : this.h < 480 ? 1.4 : 1.45; return { floor: v.floor, x: A.x + A.nx * d, y: A.y + EYE, z: A.z + A.nz * d, yaw: toward(-A.nx, -A.nz), pitch: Math.atan2(aim - EYE, d - 0.42) } }
    if (v.at === 'table') { const q = this.tables.list[v.table], d = tall ? (v.join ? 2.75 : 3.1) : v.join ? 2.25 : 2.5, y = v.join ? 0.72 : tall ? 0.86 : 0.98, p = q.at.clone().addScaledVector(q.face, d); return { floor: 0, x: p.x, y: 1.86, z: p.z, yaw: toward(q.at.x - p.x, q.at.z - p.z), pitch: Math.atan2(y - 1.86, d) } }
    if (v.at === 'cafe') { // standing at the counter, watching the machine, by the finished cup, or sitting down
      const s = SEATS.find(q => q.id === v.spot); if (s) return { floor: 0, x: s.x, y: s.eye, z: s.z, yaw: s.yaw, pitch: s.pitch }; const from = (x: number, y: number, z: number, X: number, Y: number, Z: number) => ({ floor: 0, x, y, z, yaw: toward(X - x, Z - z), pitch: Math.atan2(Y - y, Math.hypot(X - x, Z - z)) })
      if (v.spot === 'watch') return tall ? from(WALLX - 3.1, 1.66, BAR_Z - 0.75, WALLX - 0.62, 1.12, BAR_Z + 0.3) : from(WALLX - 2.72, 1.62, BAR_Z - 0.85, WALLX - 0.62, 1.16, BAR_Z + 0.36); if (v.spot === 'cup') return from(PICKUP[0] - 1.2, 1.62, PICKUP[2] - 0.1, PICKUP[0] + 0.15, tall ? 1.16 : 1.26, PICKUP[2]); if (v.spot === 'watch-tea') return from(WALLX - 2.9, 1.66, BAR_Z - 0.2, WALLX - 0.62, tall ? 1.12 : 1.16, BAR_Z + (tall ? 0.95 : 0.8)); return from(tall ? COUNTER.x - 0.5 : COUNTER.x, 1.66, COUNTER.z, WALLX, tall ? 1.5 : 1.36, COUNTER.z - 0.05)
    }
    if (v.at === 'group') { // in the chair, eyes on the people opposite; or beside the table, from the middle aisle
      const [x, z] = GRAND_TABLES[v.table], s = Math.sign(x); if (v.seat !== null) { const c = groupSeat(v.table, v.seat); return { floor: 0, x: c.x + Math.sin(c.yaw) * 0.12, y: 1.24, z: c.z + Math.cos(c.yaw) * 0.12, yaw: toward(x - c.x, (z - c.z) * 0.55), pitch: tall ? -0.12 : -0.09 } }
      const X = tall ? s * 0.5 : s * 0.15, Z = z + (tall ? 3.7 : 1.5), D = Math.hypot(x - X, z - Z); return { floor: 0, x: X, y: tall ? 2.15 : 2, z: Z, yaw: toward(x * 0.97 - X, z - 0.1 - Z), pitch: Math.atan2((tall ? 0.6 : 0.72) - 2, D) } }
    if (v.at === 'solo') { const s = SOLO[v.seat]; if (v.sit) return { floor: 0, ...s.eye }; const { x, z } = s.stand, b = s.body, D = Math.hypot(b.x - x, b.z - z); return { floor: 0, x, y: EYE - 0.06, z, yaw: toward(b.x - x, b.z - z), pitch: Math.atan2((tall ? 0.45 : 0.62) - EYE, D) } }
    if (v.at === 'walk') return { floor: this.floor, x: this.pos.x, y: FY[this.floor] + EYE, z: this.pos.z, yaw: this.yawTo, pitch: this.pitchTo }
    // before the doors, exactly where the photograph of the outside has you stand
    return { floor: 0, ...rest(a) }
  }
  static START = { floor: 0, x: 0, z: -2.6, yaw: 0, pitch: 0.1 }
  /** Just arrived on somebody's toes: take a step to a free place, looking the same way. */
  stepAside(yes: boolean) { if (!yes || !this.arrival || this.trip || this.view.at !== 'walk' || this.vel.lengthSq() > 0.01 || this.keys.size) return; const [x, z] = this.arrival(this.floor, this.pos.x, this.pos.z); if (Math.hypot(x - this.pos.x, z - this.pos.z) > 0.1) this.go({ at: 'walk' }, 'auto', { floor: this.floor, x, z, yaw: this.yaw, pitch: this.pitch }) }
  /** Where I arrive: beside the others, not inside them. Asked again at every entrance. */
  arrival: ((floor: number, x: number, z: number) => [number, number]) | null = null; private door: { floor: number; x: number; z: number; yaw: number; pitch: number } = HallStage.START
  private beside<T extends { floor: number; x: number; z: number }>(p: T): T { if (!this.arrival) return p; const [x, z] = this.arrival(p.floor, p.x, p.z); return { ...p, x, z } }
  private indoors(v: View) { return v.at === 'walk' || v.at === 'shelf' || v.at === 'table' || v.at === 'cafe' || v.at === 'group' || v.at === 'solo' }
  /** Be somewhere at once. */
  place(v: View, at?: { floor: number; x: number; z: number; yaw: number; pitch?: number }) {
    this.steps = []; if (this.trip) { this.trip = null; this.cb.onTrip(null) } this.view = this.dest = v; if (v.at === 'walk') { const p = at ?? this.beside(HallStage.START); this.floor = p.floor; const [x, z] = nearestStand(p.floor, p.x, p.z); this.pos.set(x, FY[p.floor] + EYE, z); this.yaw = this.yawTo = p.yaw; this.pitch = this.pitchTo = p.pitch ?? 0.03 } else { const p = this.pose(v); this.floor = p.floor; this.pos.set(p.x, p.y, p.z); this.yaw = this.yawTo = p.yaw; this.pitch = this.pitchTo = p.pitch }
    this.vel.set(0, 0, 0); this.zoomTo = 1; if (this.indoors(v)) { this.openHall(); this.browse(v) } this.lens(); this.setHover(null); this.shell(true); this.hall.grand.lifts.forEach(l => l.set(FY[this.floor], 0, this.floor)); this.lights(99); this.say()
  }
  /** Look somewhere else without leaving the café. */
  cafeSpot(spot: string) { if (this.view.at === 'cafe' && !this.trip) this.view = this.dest = { at: 'cafe', spot } }
  private browse(v: View) { if (v.at === 'shelf') this.hall.grand.show(v.floor, v.bay) }
  /** The front doors: how far they are open (radians, inwards), and a swing under way. */
  private gate = 0; private swing: { from: number; to: number; t: number; dur: number } | null = null; garden!: Garden
  /** A heavy door: slow to start, slow to stop. */
  private doors(open: number, seen = true) { this.gate = open; this.hall.doors.forEach((d, i) => { d.visible = seen; d.rotation.y = (i ? 1 : -1) * -open }) }
  private openHall() { if (!this.swing) this.doors(0); this.hall.grand.detail(this.floor) }
  /** Go to a view, on foot, by the stairs or by lift. */
  go(v: View, by: Way = 'auto', at?: { floor: number; x: number; z: number; yaw: number; pitch?: number }) {
    this.hideDesk() // nobody walks anywhere while sitting at the desk
    if (v.at === 'gate') return this.place(v)
    if (v.at === 'entering' || v.at === 'exiting') { this.steps = []; this.view = this.dest = v; this.enterT = 0; this.once = false; this.vel.set(0, 0, 0); this.roll.set(0, 0, 0); if (v.at === 'entering') this.door = this.beside(HallStage.START); else { this.leaving(); if (this.trip) { this.trip = null; this.cb.onTrip(null) } this.slow = this.quick = 0; if (this.now > this.dpr + 0.01) this.ratio(this.dpr) /* once, before anything moves */ } this.swing = null; this.setHover(null); return }
    const same = v.at === 'table' && this.view.at === 'table' && this.view.table === v.table
    if (!this.ready || !this.indoors(this.view) || this.calm || this.brisk) return this.place(v, at ?? (v.at === 'walk' ? { ...this.where, pitch: 0 } : undefined))
    const from = this.view; this.view = this.dest = v; this.browse(v); const p = at && v.at === 'walk' ? { ...at, y: FY[at.floor] + EYE, pitch: at.pitch ?? 0 } : this.pose(v); this.view = from; this.setHover(null); this.zoomTo = 1; this.vel.set(0, 0, 0); this.steps = []; this.st = 0
    let here: [number, number] = [this.pos.x, this.pos.z], f = this.floor; const dist = Math.abs(p.floor - f), way = !dist ? 'walk' : by === 'auto' ? dist > 1 ? 'lift' : 'stairs' : by
    if (this.pos.y > FY[f] + 2.4 || this.pos.y < FY[f] + 0.8) f = FY.reduce((b, y, i) => Math.abs(this.pos.y - EYE - y) < Math.abs(this.pos.y - EYE - FY[b]) ? i : b, 0) // turned back halfway
    this.dest = v
    if (way === 'stairs') { const dir = Math.sign(p.floor - f), side = this.pos.x < 0 ? -1 : 1; for (; f !== p.floor; f += dir) { const y0 = FY[dir > 0 ? f : f - 1], y1 = FY[dir > 0 ? f + 1 : f], ym = (y0 + y1) / 2, x = side * 3.65, up = [V(0, y0 + EYE, ZS + 1), V(0, y0 + EYE, ZS - 0.1), V(0, ym + EYE, ZL + 0.1), V(x * 0.35, ym + EYE + 0.02, ZL - 1.15), V(x, ym + EYE + 0.02, ZL - 1.1), V(x, ym + EYE, ZL - 0.1), V(x, y1 + EYE, ZS + 0.05), V(x, y1 + EYE, ZS + 1)]; if (dir < 0) up.reverse(); this.onFoot(f, here, [up[0].x, up[0].z]); this.path(up, 9, true, () => this.setFloor(dir > 0 ? this.nextFloor(1) : this.nextFloor(-1))); here = [up[7].x, up[7].z] } }
    else if (way === 'lift') { const s = this.pos.x < 0 ? -1 : 1, X = s * LIFT_X; this.onFoot(f, here, [X, ZS + 1.5], [0, 0]); this.ride(s, f, p.floor); here = [X, ZS + 1.5] }
    // the last stretch: along the floor, then right up to the shelf or table
    const pts = walk(p.floor, here, [p.x, p.z]).map(([x, z]) => V(x, FY[p.floor] + EYE, z)); pts[0] = V(here[0], pts[0].y, here[1]); pts.push(V(p.x, p.y, p.z)); let n = 0; for (let i = 1; i < pts.length; i++) n += pts[i].distanceTo(pts[i - 1])
    this.path(pts, same ? 1.1 : clamp(1.4 + n / 2.6, 1.4, 14), false, undefined, [p.yaw, p.pitch]); this.trip = { floor: p.floor, by: way }; if (n > 1.2 || dist) this.cb.onTrip(this.trip); this.steps[0].begin?.()
  }
  private nextFloor(d: number) { return clamp(this.floor + d, 0, 3) }
  private setFloor(f: number) { if (f !== this.floor) { this.floor = f; this.hall.grand.detail(f); this.say() } }
  /** Finish the journey now. */
  skip() { if (!this.trip) return; const v = this.dest, last = this.steps[this.steps.length - 1] as Step & { end?: { floor: number; x: number; z: number; yaw: number; pitch: number } }; this.place(v, v.at === 'walk' ? last.end : undefined) }
  private onFoot(f: number, a: [number, number], b: [number, number], end?: [number, number]) { if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.3) return; const pts = walk(f, a, b).map(([x, z]) => V(x, FY[f] + EYE, z)); pts[0] = V(a[0], pts[0].y, a[1]); pts.push(V(b[0], pts[0].y, b[1])); let n = 0; for (let i = 1; i < pts.length; i++) n += pts[i].distanceTo(pts[i - 1]); this.path(pts, clamp(1.2 + n / 2.6, 1.4, 12), false, undefined, end) }
  private path(raw: THREE.Vector3[], dur: number, climbing: boolean, done?: () => void, end?: [number, number]) {
    const pts = raw.filter((p, i) => !i || p.distanceTo(raw[i - 1]) > 0.06); if (pts.length < 2) pts.push(pts[0].clone().add(V(0.0001))); const c = new THREE.CurvePath<THREE.Vector3>(); for (let i = 1; i < pts.length; i++) { // straight runs with rounded corners
      const a = pts[i - 1], b = pts[i], p0 = i > 1 ? a.clone().lerp(b, Math.min(0.5, 0.9 / a.distanceTo(b))) : a, p1 = i < pts.length - 1 ? b.clone().lerp(a, Math.min(0.5, 0.9 / a.distanceTo(b))) : b; if (p0.distanceTo(p1) > 0.001) c.add(new THREE.LineCurve3(p0, p1)); if (i < pts.length - 1) { const n = pts[i + 1]; c.add(new THREE.QuadraticBezierCurve3(p1, b, b.clone().lerp(n, Math.min(0.5, 0.9 / b.distanceTo(n))))) } }
    if (!c.curves.length) c.add(new THREE.LineCurve3(pts[0], pts[pts.length - 1].clone().add(V(0.002)))) // already there: turn on the spot
    c.arcLengthDivisions = 60; const L = c.getLength(), D = dur / this.pace, start = V(), ahead = V(); let fired = false; const flat = L < 4.4
    const step: Step & { end?: object } = { dur: D, begin: () => { start.copy(this.pos) }, run: t => { const u = ease(t) * 0.6 + t * t * (3 - 2 * t) * 0.4; c.getPointAt(clamp(u, 0, 1), this.pos); if (done && !fired && t > 0.62) { fired = true; done() } }, look: t => { if (end && (flat || t > 0.6)) return end; c.getPointAt(clamp(ease(t) * 0.6 + t * t * (3 - 2 * t) * 0.4 + 1.6 / Math.max(L, 1.7), 0, 1), ahead).sub(this.pos); const h = Math.hypot(ahead.x, ahead.z); return h < 0.05 ? null : [toward(ahead.x, ahead.z), climbing ? clamp(Math.atan2(ahead.y, h) * 0.5 + 0.04, -0.4, 0.4) : 0.02] } }
    if (end) step.end = { floor: this.floorAt(pts[pts.length - 1].y), x: pts[pts.length - 1].x, z: pts[pts.length - 1].z, yaw: end[0], pitch: end[1] }; this.steps.push(step)
  }
  private floorAt(y: number) { return FY.reduce((b, v, i) => Math.abs(y - EYE - v) < Math.abs(y - EYE - FY[b]) ? i : b, 0) }
  private ride(s: number, from: number, to: number) {
    const lift = this.hall.grand.lifts[s < 0 ? 0 : 1], X = s * LIFT_X, k = 1 / this.pace, a = V(X, 0, ZS + 1.5), b = V(X, 0, ZS - 1.42), P = Math.PI, y0 = FY[from], y1 = FY[to], n = Math.abs(to - from)
    const st = (dur: number, run: Step['run'], look: [number, number] | null, begin?: () => void) => this.steps.push({ dur: dur * k, run, look: () => look, begin })
    st(1.1, t => lift.set(y0, t, from), [0, -0.02], () => { lift.show(from, -1) }); st(1.5, t => { this.pos.lerpVectors(a, b, ease(t)); this.pos.y = y0 + EYE; lift.lamp.intensity = 1.9 * t }, [0, -0.03])
    st(1.1, () => { }, [P * 0.62 , -0.1]); st(0.7, () => { }, [P * 0.62, -0.12], () => lift.show(from, to)); st(1.05, t => lift.set(y0, 1 - t, from), [P, 0.02])
    let half = false; st(1.3 + n * 1.5, t => { const e = ease(t) * 0.5 + t * t * (3 - 2 * t) * 0.5, y = y0 + (y1 - y0) * e; lift.set(y, 0, -1); this.pos.y = y + EYE + Math.sin(this.time * 21) * 0.0015; let at = 0; for (let i = 0; i < 3; i++) if (y >= FY[i]) at = i + clamp((y - FY[i]) / (FY[i + 1] - FY[i]), 0, 1); lift.show(at, to); if (!half && t > 0.55) { half = true; this.setFloor(to) } }, [P, 0.06])
    st(1.1, t => { this.pos.y = y1 + EYE; lift.set(y1, t, to) }, [P, 0], () => { lift.show(to, -1); this.setFloor(to) }); st(1.4, t => { this.pos.lerpVectors(b, a, ease(t)); this.pos.y = y1 + EYE; lift.lamp.intensity = 1.9 * (1 - t) }, [P, 0]); this.steps.push({ dur: 0.01, run: () => { lift.shut = true }, look: () => null })
  }
  pause(p: boolean) { this.paused = p; if (!p) this.last = performance.now() }
  /** On the way out nothing is rebuilt: who has sat down or got up meanwhile is shown when the doors have closed. */
  private later = new Map<string, () => void>()
  private soon(k: string, f: () => void) { if (this.view.at === 'exiting' && this.enterT > 0.1) this.later.set(k, f); else { this.later.delete(k); f() } }
  private settle() { if (!this.later.size) return; const l = [...this.later.values()]; this.later.clear(); l.forEach(f => f()) }
  seat(list: Session[]) { this.soon('seat', () => this.tables.set(list)) }
  /** Who sits at the long tables. */
  quiet!: SoloSeats; solos(list: (Sitter | null)[]) { this.soon('solos', () => this.quiet.set(list)) }
  long!: LongTables; groups(list: (Sitting | null)[]) { this.soon('groups', () => this.long.set(list)) }
  private about = [0, 0] // looking round from a chair
  /** Lift the comic somebody searched for off the shelf and light it. */
  point(id: string | null) { this.found = id }
  turn(yaw: number, pitch: number) { this.yawTo += yaw; this.pitchTo = clamp(this.pitchTo + pitch, -0.85, 1.15) }
  zoomBy(k: number) { this.zoomTo = clamp(this.zoomTo * k, 1, 2.6) }
  hold(key: string, on: boolean) { if (on) this.keys.add(key); else this.keys.delete(key) }
  private stop = () => { this.keys.clear() }
  /* ---------- screen positions ---------- */
  tableRect(i: number): Rect {
    const t = this.tables.list[i], b = (t.s2?.mine ? t.two : t.fig ?? t.two)?.book, o = b ?? t.group; o.updateWorldMatrix(true, false); this.camera.updateMatrixWorld()
    const p = (v: THREE.Vector3) => { v.applyMatrix4(o.matrixWorld).project(this.camera); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h] }, y = b ? 0 : 1.05, [x0, y0] = p(V(b ? 0.17 : 0, y - 0.24, 0)), [x1, y1] = p(V(b ? 0.17 : 0, y + 0.24, 0)); return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, h: Math.max(20, Math.hypot(x1 - x0, y1 - y0)) }
  }
  private get seated() { const v = this.view; return v.at === 'group' && v.seat !== null || v.at === 'solo' && v.sit }
  /** Where the group's comic lies, on the screen. */
  groupRect(i: number): Rect { const o = this.long.list[i].cover; o.updateWorldMatrix(true, false); this.camera.updateMatrixWorld(); const v = V().applyMatrix4(o.matrixWorld).project(this.camera), ok = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2; return { x: ok ? (v.x + 1) / 2 * this.w : this.w / 2, y: ok ? (1 - v.y) / 2 * this.h : this.h * 0.8, h: this.h * 0.12 } }
  private longSpots() { const v = V(), c = this.camera.position; this.cb.onGroups(GRAND_TABLES.map(([x, z], i) => { v.set(x, this.long.list[i].s?.members.length ? 1.92 : 1.5, z); const far = v.distanceTo(c); v.project(this.camera); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h, far, seen: this.floor === 0 && !this.trip && v.z < 1 && Math.abs(v.x) < 1.04 && Math.abs(v.y) < 1 && far > 2 && far < 17 } })) }
  private soloSpots() { const v = V(), c = this.camera.position; this.cb.onSolos(SOLO.map((s, i) => { v.set(s.body.x, this.quiet.list[i] ? 1.62 : 1.12, s.body.z); const far = v.distanceTo(c); v.project(this.camera); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h, far, seen: this.floor === 0 && !this.trip && v.z < 1 && Math.abs(v.x) < 1.04 && Math.abs(v.y) < 1 && far > 1.2 && far < 14 } })) }
  private spots() { this.longSpots(); this.soloSpots();  const v = V(), c = this.camera.position; this.cb.onTables(this.tables.list.map(t => { v.copy(t.at).setY(t.s || t.s2 ? 1.9 : 1.62); const far = v.distanceTo(c); v.project(this.camera); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h, far, seen: this.floor === 0 && !this.trip && v.z < 1 && Math.abs(v.x) < 1.04 && Math.abs(v.y) < 1 && far > 2.4 && far < 17 } })) }
  showDesk(cover?: HTMLCanvasElement) { this.desk ??= new Desk(this.hall, this.small, this.calm, this.env); this.desk.begin(cover, this.w / this.h); this.atDesk = true; this.renderer.toneMappingExposure = 1; this.mouse.set(0, 0); this.setHover(null); this.step(0.016) }
  deskView(v: DeskView, hold: boolean) { if (this.desk) { this.desk.view = v; this.desk.hold(hold) } }
  deskRect(): DeskRect | null { return this.desk?.rect(this.w, this.h) ?? null }
  hideDesk() { if (!this.atDesk) return; this.atDesk = false; this.lights(99); this.step(0.016) }
  takeOut(id: string | null) { this.outBook = id; for (const b of this.hall.grand.books) b.mesh.visible = b.id !== id }
  hover(id: string | null) { this.setHover(id) }
  book(id: string): BookObj { return this.hall.grand.books.find(q => q.id === id)! }
  rectOf(id: string): Rect {
    const b = this.book(id), a = V(0, 0, 0.05), t = V(0, 1.484 * (b.mesh.children[0]?.scale.y ?? 1), 0.05); b.mesh.updateWorldMatrix(true, false); this.camera.updateMatrixWorld()
    const p = (v: THREE.Vector3) => { v.applyMatrix4(b.mesh.matrixWorld).project(this.camera); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h] }, [x0, y0] = p(a), [x1, y1] = p(t); return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, h: Math.hypot(x1 - x0, y1 - y0) }
  }
  /* ---------- the clock ---------- */
  private out: { ways: THREE.CurvePath<THREE.Vector3>[]; /** Metres of each way inside, and the seconds at which they are behind me. */ len: number[]; at: number[]; dur: number; knots: [number, number][]; side: number; look: number; pitch: number; y: number; gate: number; fov: number; zoom: number; cut: boolean } | null = null
  private lights(dt: number) {
    const L = this.hall.lights, v = this.view, inside = this.indoors(v) || v.at === 'exiting' ? 1 : v.at === 'entering' ? smooth(0.2, 1.4, this.enterT) : 0, k = 1 - Math.exp(-dt * 3), to = (l: THREE.Light, n: number) => { l.intensity += (n - l.intensity) * k }
    const F = this.hall.front; to(L.sun, inside * SUN); to(L.amb, inside * 0.4); to(F.sun, 3.1 * Math.max(this.sky, Math.min(1, Math.abs(this.gate) / 1.2) * 0.8)); F.lanterns.forEach(l => to(l, 1.6 * (1 - inside))); F.inside(inside); to(L.reader, v.at === 'shelf' ? 4.6 : 0); this.hall.scene.environmentIntensity = 0.55
    const eye = EXPOSURE * (1 + 0.5 * smooth(6.6, 8.2, Math.abs(this.pos.x)) * (this.floor || Math.abs(this.pos.x) > 7.5 ? 1 : 0)) * (1 - 0.36 * (this.floor ? 0 : smooth(6.8, 8, this.pos.x) * smooth(-29.5, -31, this.pos.z) * smooth(-41.5, -40, this.pos.z))); // eyes open wider under the galleries, and close a little in the bright café
    this.renderer.toneMappingExposure += ((1 + inside * (eye - 1)) * (1 - 0.2 * this.sky) - this.renderer.toneMappingExposure) * (k > 0.9 ? k : k * 0.5);
    if (v.at === 'shelf') { const A = bayAt(v.floor, v.bay); L.reader.position.lerp(V(A.x + A.nx * 3 + A.nz * 1.2, A.y + 3.6, A.z + A.nz * 3 + A.nx * 1.2), k); L.reader.target.position.lerp(V(A.x, A.y + 1.35, A.z), k) }
  }
  private say() { this.tick = 0; this.cb.onSpot(this.where) }
  step(dt: number) {
    const H = this.hall, v = this.view; this.time += dt
    if (this.atDesk) { this.par.lerp(this.mouse, 1 - Math.exp(-dt * 3)); this.desk!.update(dt, this.par.x, this.par.y); this.draw(); return }
    if (this.swing) { const q = this.swing; q.t += dt; this.doors(q.from + (q.to - q.from) * heavy(q.t / q.dur)); if (q.t >= q.dur) this.swing = null }
    if (v.at === 'entering') this.comeIn(this.enterT += dt); else if (v.at === 'exiting') this.goOut(this.enterT += dt, dt)
    if (this.view !== v) { /* arrived */ }
    else if (v.at === 'gate' || v.at === 'entering' || v.at === 'exiting') {
    } else if (this.trip) this.travel(dt)
    else if (v.at === 'walk') this.stroll(dt)
    else { const p = this.pose(v), k = 1 - Math.exp(-dt * 4); this.pos.lerp(V(p.x, p.y, p.z), k); if (!this.seated)  this.about = [0, 0]; this.yawTo = p.yaw + this.about[0]; this.pitchTo = p.pitch + this.about[1] }
    if (this.indoors(v)) { const r = 1 - Math.exp(-dt * (this.trip ? 3 : 9)); this.yaw += near(this.yaw, this.yawTo) * r; this.pitch += (this.pitchTo - this.pitch) * r }
    this.outdoors(); this.lens(dt); this.lights(dt); this.par.lerp(this.mouse, 1 - Math.exp(-dt * 3)); this.tables.update(this.time, dt, v.at === 'table' ? v.table : -1); this.long.update(this.time, dt, this.camera.position, this.floor); this.quiet.update(this.time, dt, this.camera.position, this.floor)
    const amp = this.calm || this.trip ? 0 : v.at === 'walk' ? 0 : v.at === 'gate' || v.at === 'entering' || v.at === 'exiting' ? 0 : 0.05, c = this.camera; c.position.copy(this.pos); c.rotation.set(this.pitch - this.par.y * amp * 0.6, this.yaw - this.par.x * amp, 0, 'YXZ'); c.updateMatrixWorld(); if (v.at === 'entering' || v.at === 'exiting') this.cb.onDoor?.(this.view.at === 'gate' ? rest(this.camera.aspect) : this.pos.z > LEAF + 0.02 && this.view === v ? { x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw, pitch: this.pitch } : null, this.gate); this.cafe?.update(dt, c, this.floor, v.at === 'shelf' && !this.trip, !this.indoors(v))
    this.visitors?.update(dt, this.floor, this.pos); if (this.crowd) { this.crowd.update(dt, this.pos); this.cafe?.company(this.cups, id => this.crowd!.hand(id) ?? this.tables.cupOf(id) ?? this.long.cupOf(id)); this.onPeople?.(v.at === 'walk' && !this.trip ? this.crowd.tags(this.camera, this.w, this.h) : []) } if (v.at === 'walk') this.spots(); for (const l of H.grand.lifts) if (l.shut) { l.set(l.y, Math.max(0, l.open - dt * 0.9), this.floor); if (l.open <= 0) l.shut = false }
    for (const b of H.grand.books) { const on = b.id === this.hoverBook ? 1 : b.id === this.found ? 0.8 : 0, p = b.mesh.userData.base as THREE.Vector3; if (!on && b.lift < 0.001 && !b.face.emissiveIntensity) continue; b.lift += (on - b.lift) * (1 - Math.exp(-dt * 10)); b.mesh.position.set(p.x, p.y + b.lift * 0.012, p.z + b.lift * 0.1); b.mesh.rotation.x = -0.12 + b.lift * 0.09; const glow = b.id === this.found ? 0.32 + 0.16 * Math.sin(this.time * 2.6) : on * 0.16; if (!b.face.emissiveMap) { b.face.emissive.set('#ffffff') } b.face.emissiveMap = b.face.map; b.face.emissiveIntensity = glow > 0.001 || b.lift > 0.01 ? b.face.emissiveIntensity + (glow - b.face.emissiveIntensity) * (1 - Math.exp(-dt * 8)) : 0 }
    H.grand.tick(dt, this.spine, this.standing);
    if ((this.tick += dt) > 0.12 && this.indoors(v)) { this.tick = 0; this.cb.onSpot(this.where); this.tables.relight(); this.long.relight(this.env); this.quiet.relight(this.env); if (v.at === 'walk' && !this.trip) this.around() } this.draw()
  }
  /* ---------- through the front doors ---------- */
  private once = false
  /** One journey, `e` seconds from the welcome screen: up to the foot of the steps while the doors are still shut; stand there and watch both of them open, all the way;
      only then through them, and look up. On the way out the same seconds run backwards. */
  private depth(e: number) { const g = rest(this.camera.aspect), S = this.door, near_ = g.z * (this.camera.aspect < 0.8 ? 0.56 : 0.5); return along([[0, g.z], [0.5, g.z], [OPENS, near_], [OPENED, near_], [OPENED + 3.7, 0.6], [OPENED + 5.6, S.z + 0.5], [INSIDE, S.z]], e) }
  private doorway(e: number) {
    const g = rest(this.camera.aspect), S = this.door, z = this.depth(e), k = clamp((g.z - z) / (g.z - S.z), 0, 1), walks = smooth(0.5, 1.5, e) * (1 - smooth(OPENS - 1, OPENS, e)) + smooth(OPENED, OPENED + 1, e) * (1 - smooth(INSIDE - 1.6, INSIDE, e))
    this.pos.set(S.x * smooth(INSIDE - 3.2, INSIDE, e), g.y + (EYE - g.y) * smooth(0.2, 1, k) + Math.sin(e * 3.6) * 0.008 * walks, z); this.yaw = this.yawTo = near(0, S.yaw) * smooth(INSIDE - 2.8, INSIDE, e); this.pitch = this.pitchTo = g.pitch + (S.pitch - g.pitch) * smooth(OPENED, INSIDE, e) + Math.sin(smooth(OPENED + 1.6, INSIDE, e) * Math.PI) * 0.17
    return OPEN * heavy((e - OPENS) / (OPENED - OPENS))
  }
  /** Into the library; then the doors close behind you. */
  private comeIn(e: number) {
    this.doors(this.doorway(e), this.pos.z < -1.4); if (e > 3 && !this.once) { this.once = true; this.hall.grand.detail(0) } if (e < INSIDE) return
    this.swing = { from: this.gate, to: 0, t: 0, dur: SWING }; this.view = this.dest = { at: 'walk' }; this.floor = 0; this.pitchTo = this.pitch; this.openHall(); this.cb.onEntered(); this.say()
  }
  /** Is there an outside to be seen? */
  seeOut = () => true
  /** Straight runs with wide, soft bends. */
  private static bend(pts: THREE.Vector3[]) {
    const c = new THREE.CurvePath<THREE.Vector3>(); pts = pts.filter((p, i) => !i || p.distanceTo(pts[i - 1]) > 0.06); if (pts.length < 2) pts.push(pts[0].clone().add(V(0, 0, 0.05))); let from = pts[0]
    for (let i = 1; i < pts.length; i++) { const p = pts[i], n = pts[i + 1], r = n ? Math.min(2.6, p.distanceTo(from) * 0.6, p.distanceTo(n) * 0.5) : 0, a = n ? p.clone().lerp(from, r / Math.max(p.distanceTo(from), 1e-6)) : p; if (a.distanceTo(from) > 1e-3) c.add(new THREE.LineCurve3(from, a)); from = a; if (n) { const e = p.clone().lerp(n, r / p.distanceTo(n)); c.add(new THREE.QuadraticBezierCurve3(a, p, e)); from = e } }
    c.arcLengthDivisions = 40; return c
  }
  /** Out of the library, the whole way: on foot from wherever I am towards the doors, which swing open onto the garden; through them; and a look back while they close.
      It is one movement without a stop. From upstairs the stairs are left out: a few steps along the gallery, a moment of dark, and on through the hall. */
  private leaving() {
    const P = this.pos.clone(), g = rest(this.camera.aspect), low = this.floor === 0 && Math.abs(P.y - EYE) < 0.9, on = (f: number, l: [number, number][]) => l.map(([x, z]) => V(x, FY[f] + EYE, z)), door = V(0, EYE, DOORSTEP), ways: THREE.CurvePath<THREE.Vector3>[] = []
    if (!low) { const f = this.floor, up = Math.abs(P.y - FY[f] - EYE) < 0.9 ? on(f, walk(f, [P.x, P.z], [Math.sign(P.x || 1) * 8.6, -4.5])) : []; up[0] = P.clone(); if (up.length < 2 || P.z > -6) up.splice(1, 9, P.clone().add(V(-Math.sin(this.yaw) * 1.2, 0, -Math.cos(this.yaw) * 1.2))); ways.push(HallStage.bend(up)) }
    const pts = low ? on(0, walk(0, [P.x, P.z], [0, -2.6])) : [V(0, EYE, -13)]; if (low) pts[0] = V(P.x, EYE, P.z); pts.push(door); ways.push(HallStage.bend(pts))
    const A = low ? 0 : Math.min(4.5, ways[0].getLength()), L = ways[ways.length - 1].getLength(), turn = low ? Math.abs(near(this.yaw, Math.PI)) / Math.PI : 0, a = low ? 0 : 0.95, h = a + Math.max(0.8 + L / 20, 0.8 + 0.4 * turn), all = A + L + g.z - DOORSTEP, dur = h + 1.75
    this.out = { ways, len: [A, L], at: [a, h], dur, knots: [[0, 0], ...(low ? [] : [[a, A] as [number, number]]), [h, A + L], [h + 0.3, A + L + 3.2], [h + 0.95, A + L + 0.62 * (g.z - DOORSTEP)], [dur, all]], side: near(this.yaw, Math.PI) < 0 ? -1 : 1, look: this.yaw, pitch: this.pitch, y: low ? P.y - EYE : 0, gate: this.gate, fov: this.fovNow, zoom: this.zoom, cut: false }
  }
  private goOut(t: number, dt: number) {
    const O = this.out!, g = rest(this.camera.aspect), m = along(O.knots, t), [A, L] = O.len, [a, h] = O.at, up = A > 0 && t < a
    if (A) this.cb.onShade?.(smooth(a - 0.38, a - 0.05, t) * (1 - smooth(a + 0.05, a + 0.5, t)))
    if (A && !up && !O.cut) { O.cut = true; O.look = Math.PI; this.floor = 0; this.hall.grand.detail(0); this.hall.grand.lifts.forEach(l => l.set(FY[0], 0, 0)) }
    const way = up ? O.ways[0] : O.ways[O.ways.length - 1], len = way.getLength(), s = up ? m : m - A, k = smooth(h + 0.3, O.dur - 0.04, t), at = V(), ahead = V(); let to = Math.PI
    if (up || s < L) { way.getPointAt(clamp(s / len, 0, 1), at); if (s + 2.6 < len) { way.getPointAt(clamp((s + 2.6) / len, 0, 1), ahead).sub(at); if (Math.hypot(ahead.x, ahead.z) > 0.2) to = toward(ahead.x, ahead.z) } else if (up) to = O.look } else at.set(O.side * 0.9 * Math.sin(k * Math.PI), EYE, Math.min(g.z, DOORSTEP + s - L))
    this.pos.copy(at); this.pos.y += O.y * (1 - smooth(0, 0.6, t)) + (g.y - EYE) * k + Math.sin(m * 1.9) * 0.012 * smooth(0, 0.4, t) * (1 - k) // steps
    O.look += clamp(near(O.look, to) * (1 - Math.exp(-dt * 9 * smooth(0, 0.3, t))), -6.2 * dt, 6.2 * dt) // turning towards where the feet go, never faster than a head can
    this.yaw = this.yawTo = O.look + O.side * Math.PI * k; this.pitch = this.pitchTo = O.pitch * (1 - smooth(0, 0.7, t)) + 0.03 * smooth(0, 0.7, t) * (1 - k) + g.pitch * k
    this.doors(O.gate * (1 - heavy(t / 0.35)) - 1.42 * heavy((t - Math.max(a, h - 1.5)) / Math.min(1.42, (h - a) * 0.95)) * (1 - heavy((t - h - 0.45) / (O.dur - 0.4 - h - 0.45))), Math.cos(this.yaw) < 0.1); this.shell(this.pos.z < 5) // from there on the front of the building is the photograph
    const blind = !this.seeOut(); if (blind && t > h - 0.15) this.cb.onShade?.(smooth(h - 0.15, h + 0.12, t)) // no photograph of the outside to walk into: it gets dark in the doorway instead
    if (t < (blind ? h + 0.2 : O.dur)) return; this.cb.onShade?.(0); this.place({ at: 'gate' }); this.doors(0, false); this.out = null; this.cb.onExited(); setTimeout(() => this.settle(), 60)
  }
  /** The plain stone front that the hall has of its own. */
  private shell(on: boolean) { for (const o of this.hall.front.group.children) if ((o as THREE.Mesh).isMesh) o.visible = on }
  /** Straight to the end of the way in or out. */
  hasten() { const v = this.view.at; this.swing = null; if (v === 'entering') { this.place({ at: 'walk' }, this.door); this.cb.onDoor?.(null, 0); this.cb.onEntered() } else if (v === 'exiting') { this.cb.onShade?.(0); this.place({ at: 'gate' }); setTimeout(() => this.settle(), 60); this.doors(0, false); this.cb.onDoor?.(rest(this.camera.aspect), 0); this.cb.onExited() } }
  /** Daylight and the garden, as far as the open doors let them in. */
  private outdoors() {
    const z = this.floor === 0 ? this.pos.z : -40, wide = Math.min(1, Math.abs(this.gate) / 0.9), out = this.indoors(this.view) || this.view.at === 'exiting' || this.view.at === 'entering' ? smooth(-1.6, 1.6, z) : 1; this.sky = out
    const beyond = this.view.at === 'exiting' && this.pos.z > LEAF + 0.4; if (this.garden) this.garden.wall.visible = beyond
    this.garden?.update((wide > 0 || beyond) && this.view.at !== 'gate', this.camera.position, this.time, 1.38 - 0.38 * smooth(-3, 3.5, z), 2.6 * (1 - smooth(-6, 2.5, z)), this.renderer.toneMappingExposure)
  }
  private sky = 0
  private travel(dt: number) {
    let s = this.steps[0]; this.st += dt; while (s && this.st >= s.dur) { s.run(1, dt); this.st -= s.dur; this.steps.shift(); const l = s; s = this.steps[0]; if (s) s.begin?.(); else { const e = (l as Step & { end?: { yaw: number; pitch: number } }).end; if (e) { this.yawTo = e.yaw; this.pitchTo = e.pitch } } }
    if (!s) { this.trip = null; this.view = this.dest; this.setFloor(this.floorAt(this.pos.y)); this.cb.onTrip(null); this.say(); return }
    const t = this.st / s.dur; s.run(t, dt); const l = s.look?.(t); if (l) { this.yawTo = l[0]; this.pitchTo = l[1] }
  }
  /** Free walking: keys, held buttons and the wheel, with walls and furniture in the way. */
  private stroll(dt: number) {
    const K = this.keys, on = (...k: string[]) => k.some(q => K.has(q)), f = (on('w', 'ArrowUp', 'fwd') ? 1 : 0) - (on('s', 'ArrowDown', 'back') ? 1 : 0), side = (on('d') ? 1 : 0) - (on('a') ? 1 : 0), rot = (on('ArrowLeft', 'q', 'left') ? 1 : 0) - (on('ArrowRight', 'e', 'right') ? 1 : 0), tilt = (on('PageUp', 'r', 'up') ? 1 : 0) - (on('PageDown', 'f', 'down') ? 1 : 0), sp = 1.7 * this.pace * (on('Shift') ? 1.7 : 1)
    if (rot || tilt) this.turn(rot * dt * 1.35, tilt * dt * 0.9); const s = Math.sin(this.yaw), c = Math.cos(this.yaw), k = 1 - Math.exp(-dt * 6), want = V(-s * f + c * side, 0, -c * f - s * side); if (want.lengthSq() > 1) want.normalize(); want.multiplyScalar(sp).add(this.roll); this.roll.multiplyScalar(Math.exp(-dt * 3.4)); this.vel.lerp(want, k)
    const dx = this.vel.x * dt, dz = this.vel.z * dt; if (Math.hypot(dx, dz) > 1e-5) { const [x, z] = slide(this.floor, this.pos.x, this.pos.z, dx, dz), stuck = Math.hypot(dx, dz) - Math.hypot(x - this.pos.x, z - this.pos.z); this.pos.x = x; this.pos.z = z; this.edge(dx, dz, stuck) } else this.push = Math.max(0, this.push - dt)
    this.pos.y += (FY[this.floor] + EYE - this.pos.y) * k
  }
  private roll = V()
  /** Walking on at the doors or the foot of the stairs carries you through. */
  private edge(dx: number, dz: number, stuck: number) {
    if (stuck < 1e-4 || Math.abs(dz) < Math.abs(dx)) { this.push = 0; return } this.push += stuck; if (this.push < 0.5) return; const x = Math.abs(this.pos.x)
    if (dz > 0 && this.floor === 0 && this.pos.z > -1.9 && x < 2) { this.push = 0; this.roll.set(0, 0, 0); this.cb.onBack() } else if (dz < 0 && this.pos.z < ZS + 0.8) { if (x < 1.9 && this.floor < 3) { this.push = 0; this.roll.set(0, 0, 0); this.cb.onStairs(1) } else if (x > 2.4 && x < 4.9 && this.floor > 0) { this.push = 0; this.roll.set(0, 0, 0); this.cb.onStairs(-1) } }
  }
  /** Which department is in front of you? */
  private around() {
    let best = 5.2, bay = -1; const dx = -Math.sin(this.yaw), dz = -Math.cos(this.yaw); for (let b = this.floor === 3 ? 19 : 15; b >= 0; b--) { if (!bayInfo(this.floor, b)) continue; const A = bayAt(this.floor, b), x = A.x - this.pos.x, z = A.z - this.pos.z, d = Math.hypot(x, z); if (d < best + 2 && (x * dx + z * dz) / d > 0.35) { const s = d - 1.6 * (x * dx + z * dz) / d; if (s < best) { best = s; bay = b } } }
    const I = bay < 0 ? null : bayInfo(this.floor, bay), k = I ? I.dept.id + bay : ''; if (k !== this.nearKey) { this.nearKey = k; this.cb.onNear(I?.dept.id ?? null, bay) }
  }
  private draw() { const s = this.atDesk ? this.desk!.scene : this.hall.scene, c = this.atDesk ? this.desk!.camera : this.camera; if (this.composer) { this.pass!.scene = s; this.pass!.camera = c; this.composer.render() } else this.renderer.render(s, c) }
  private loop = (t: number) => {
    this.raf = requestAnimationFrame(this.loop); if (this.paused || document.hidden) { this.last = t; return } const raw = (t - this.last) / 1000; this.last = t; this.step(clamp(raw, 0, 0.08))
    if (this.view.at !== 'exiting') this.tune(raw, t)
  }
  private ratio(q: number) { if (Math.abs(q - this.now) > 0.01) { this.now = q; this.resize() } }
  /** As sharp as this machine can manage while moving, and fully sharp the moment you stand still to look at the shelves. */
  private tune(raw: number, t: number) {
    if (raw >= 0.5 || !this.ready) return; const cam = this.camera, top = Math.min(devicePixelRatio, 2); cam.updateMatrixWorld()
    const e = cam.matrixWorld.elements, o = this.seen.elements; let d = 0; for (let i = 0; i < 16; i++) d += Math.abs(e[i] - o[i]); this.seen.copy(cam.matrixWorld); if (d > 0.0012 || this.atDesk) this.rest = t
    if (this.now > this.dpr + 0.01) { if (t - this.rest < 60) { this.slow = 0; this.ratio(this.dpr) } else if (raw > 0.09) { if (++this.slow > 8) { this.sharp = false; this.slow = 0; this.ratio(this.dpr) } } else this.slow = 0; return }
    if (this.sharp && this.dpr < top - 0.05 && t - this.rest > 380) { this.slow = 0; return this.ratio(top) }
    if (this.hall.grand.filling()) { this.slow = this.quick = 0; return } // books being drawn: a slow frame says nothing about the machine
    if (raw > 0.036) { this.quick = 0; if (++this.slow > 50) { this.slow = 0; this.drops++; if (this.dpr > 1) { this.dpr = Math.max(1, this.dpr - 0.35); this.ratio(this.dpr) } else this.composer = undefined } }
    else { this.slow = Math.max(0, this.slow - 0.5); if (raw < 0.019 && this.dpr < top && this.drops < 3 && ++this.quick > 240) { this.quick = 0; this.dpr = Math.min(top, this.dpr + 0.25); this.ratio(this.dpr) } }
  }
  /* ---------- pointer ---------- */
  private ray(x: number, y: number) { const r = this.canvas.getBoundingClientRect(), rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), this.camera); return rc }
  private pick(x: number, y: number): { book?: string; spine?: number; stand?: number; poster?: string; bay?: [number, number]; table?: number; group?: number; lift?: boolean; place?: string; stairs?: number; ground?: [number, number] } {
    if (this.trip || !this.hall) return {}; const G = this.hall.grand, rc = this.ray(x, y), o = rc.ray.origin, d = rc.ray.direction, v = this.view
    if (v.at === 'shelf') { const h = rc.intersectObjects(G.books.filter(b => b.floor === v.floor && b.bay === v.bay && b.id !== this.outBook).map(b => b.mesh.children[0]))[0]; if (h) return { book: h.object.userData.book }; const C = G.close(); if (!C || C.floor !== v.floor || C.bay !== v.bay) return {}; const q = rc.intersectObjects([C.faces.mesh, C.spines.mesh])[0]; return q ? q.object === C.faces.mesh ? { stand: q.instanceId } : { spine: q.instanceId } : {} }
    if (v.at === 'cafe') { const h = rc.intersectObjects(this.cafe.hits.slice(1))[0]; return h && this.cafe.status.cup === 'holding' ? { place: h.object.userData.place } : {} }
    if (v.at !== 'walk') return {}
    const h = rc.intersectObjects([...G.bayHits.filter(b => b.userData.floor === this.floor), ...(this.floor ? [] : [...G.hits, ...this.cafe.hits, ...this.tables.list.map(t => t.hit), ...this.long.hits, ...this.quiet.hits]), ...G.lifts.flatMap(l => l.hits[this.floor])])[0], far = h?.distance ?? 60, y0 = FY[this.floor], tG = d.y < -0.02 ? (y0 - o.y) / d.y : 1e9
    const tS = d.z < -0.05 ? (ZS - 0.6 - o.z) / d.z : 1e9; if (tS < far) { const px = o.x + d.x * tS, py = o.y + d.y * tS - y0, a = Math.abs(px); if (this.floor < 3 && a < 2 && py > -0.1 && py < 2.4) return { stairs: 1 }; if (this.floor > 0 && a > 2.4 && a < 4.9 && py > -2.6 && py < 1) return { stairs: -1 } }
    if (h && far < tG + 0.4 && far < 26) { const u = h.object.userData; if (u.bay !== undefined) return { bay: [u.floor, u.bay] }; return { poster: u.poster, table: u.table, group: u.group, lift: u.lift !== undefined ? true : undefined, place: u.place } }
    if (tG < 24) { const gx = o.x + d.x * tG, gz = o.z + d.z * tG, [nx, nz] = nearestStand(this.floor, gx, gz); if (Math.hypot(nx - gx, nz - gz) < 1) return { ground: [nx, nz] } } return {}
  }
  private setHover(b: string | null) { if (b !== this.hoverBook) { this.hoverBook = b; this.cb.onHoverBook(b) } }
  private spine = -1; private standing = -1
  /** A volume from the stock under the pointer, or tapped. */
  private vol(p: { spine?: number; stand?: number }, pick: boolean) { const a = p.spine ?? -1, b = p.stand ?? -1; if (a === this.spine && b === this.standing && !pick) return; this.spine = a; this.standing = b; const C = this.hall.grand.close(), v = !C ? null : a >= 0 ? C.spines.vols[a] : b >= 0 ? C.faces.vols[b] : null; this.cb.onVolume(v ? { s: v.s, vol: v.vol, ...this.stockRect()! } : null, pick) }
  /** Where the volume under the pointer is on the screen. */
  stockRect(): Rect | null { const C = this.hall.grand.close(), v = C && (this.spine >= 0 ? C.spines.vols[this.spine] : this.standing >= 0 ? C.faces.vols[this.standing] : null); if (!v) return null; this.camera.updateMatrixWorld(); const p = (y: number) => { const q = V(0, y, v.d).applyMatrix4(v.m).project(this.camera); return [(q.x + 1) / 2 * this.w, (1 - q.y) / 2 * this.h] }, [x0, y0] = p(0), [x1, y1] = p(v.h); return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, h: Math.hypot(x1 - x0, y1 - y0) } }
  /** Take the chosen volume off its shelf, or put it back. */
  lend(on: boolean) { const C = this.hall.grand.close(); if (!C) return; if (!on) for (const q of [C.spines, C.faces]) if (q.out >= 0) q.lifts[q.out] = 1; C.spines.out = on ? this.spine : -1; C.faces.out = on ? this.standing : -1; if (!on) { this.spine = this.standing = -1 } this.lent = on } private lent = false
  private showHint(t: string) { if (t !== this.hint) { this.hint = t; this.cb.onHint(t) } }
  lookAtPointer(x: number, y: number) { this.mouse.set(x / this.w * 2 - 1, y / this.h * 2 - 1) }
  private move = (e: PointerEvent) => {
    if (this.atDesk || this.still) return; if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (this.touches.size === 2) { const [a, b] = [...this.touches.values()], q = Math.hypot(a.x - b.x, a.y - b.y); if (this.pinch) this.zoomBy(q / this.pinch); this.pinch = q; this.down = null; return }
    if (e.pointerType === 'mouse') this.mouse.set(e.clientX / this.w * 2 - 1, e.clientY / this.h * 2 - 1); const d = this.down
    if (d) { if (this.view.at === 'walk' && !this.trip) { const k = this.camera.fov * Math.PI / 180 / this.h; this.turn((e.clientX - d.px) * k * 1.15, (e.clientY - d.py) * k * 1.15) } else if (this.seated && !this.trip) { const k = this.camera.fov * Math.PI / 180 / this.h; this.about = [clamp(this.about[0] + (e.clientX - d.px) * k, -1.35, 1.35), clamp(this.about[1] + (e.clientY - d.py) * k, -0.4, 0.45)] } d.px = e.clientX; d.py = e.clientY; if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) { this.canvas.style.cursor = this.view.at === 'walk' ? 'grabbing' : ''; (this.ring.material as THREE.MeshBasicMaterial).opacity = 0 } return }
    if (e.pointerType === 'mouse') { const p = this.pick(e.clientX, e.clientY); this.setHover(p.book ?? null); this.vol(p, false); const g = p.ground, m = this.ring.material as THREE.MeshBasicMaterial; m.opacity = g ? 0.5 : 0; if (g) this.ring.position.set(g[0], FY[this.floor] + 0.03, g[1]); const I = p.bay && bayInfo(...p.bay); this.showHint(I ? `${I.sub}, ${I.dept.name}` : p.lift ? 'Take the lift' : p.stairs ? (p.stairs > 0 ? 'Take the stairs up' : 'Take the stairs down') : p.place === 'directory' ? 'Read the floor directory' : p.place === 'cafe' ? 'Order at the counter' : p.place?.startsWith('seat:') ? this.quiet.list[SOLO.findIndex(s => 'seat:' + s.id === p.place)] ? 'See who reads here' : 'Sit down here' : p.place ? 'Ask at the information desk' : p.group !== undefined ? 'See who reads at this table' : p.poster ? 'See this comic' : ''); this.canvas.style.cursor = p.book || p.spine !== undefined || p.stand !== undefined || p.bay || p.poster || p.table !== undefined || p.group !== undefined || p.lift || p.stairs || p.place ? 'pointer' : this.view.at === 'walk' ? 'grab' : '' }
  }
  private press = (e: PointerEvent) => { if (this.still) return; if (e.pointerType !== 'mouse') this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.pinch = 0; if (this.touches.size > 1) { this.down = null; return } this.down = { x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, t: performance.now(), id: e.pointerId }; try { this.canvas.setPointerCapture(e.pointerId) } catch { /* gone already */ } }
  private release = (e: PointerEvent) => {
    this.touches.delete(e.pointerId); this.pinch = 0; const d = this.down; this.down = null; if (!d || d.id !== e.pointerId || this.atDesk || this.hush || this.trip) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (this.view.at === 'walk') this.canvas.style.cursor = 'grab'
    if (Math.hypot(dx, dy) < 9) {
      const p = this.pick(e.clientX, e.clientY); this.vol(p, true); if (p.book) this.cb.onPickBook(p.book); else if (p.stairs) this.cb.onStairs(p.stairs); else if (p.poster) this.cb.onPoster(p.poster); else if (p.table !== undefined) this.cb.onPickTable(p.table); else if (p.group !== undefined) this.cb.onPickGroup(p.group); else if (p.lift) this.cb.onLift(); else if (p.place) this.cb.onPlace(p.place); else if (p.bay) this.cb.onBay(...p.bay)
      else if (p.ground) { const [x, z] = p.ground; this.go({ at: 'walk' }, 'auto', { floor: this.floor, x, z, yaw: toward(x - this.pos.x, z - this.pos.z), pitch: 0.02 }) }
    } else if (this.view.at !== 'walk' && !this.seated) { if (dy < -60 && -dy > Math.abs(dx)) this.cb.onBack(); else if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) this.cb.onSwipe(dx < 0 ? 1 : -1) }
  }
  private leave = () => { this.setHover(null); if (this.hall) this.vol({}, false); this.showHint(''); if (this.ring) (this.ring.material as THREE.MeshBasicMaterial).opacity = 0 }
  /** Scroll down walks forward, scroll up walks back, and back again out of a shelf or the front doors. */
  private wheel = (e: WheelEvent) => {
    if (this.paused || this.outBook || this.lent || this.atDesk || this.hush || this.still) return; if (e.ctrlKey) { e.preventDefault(); this.zoomBy(Math.exp(-e.deltaY * 0.01)); return }
    const now = performance.now(), fresh = now - this.wheelAt > 180, dy = e.deltaY * (e.deltaMode === 1 ? 32 : 1); this.wheelAt = now; if (!dy || this.trip) { this.block = true; return } if (fresh) { this.block = false; this.pulled = 0 } if (this.block) return
    if (this.view.at === 'walk') { const k = clamp(dy, -70, 70) * 0.026 * this.pace; this.roll.x += -Math.sin(this.yaw) * k; this.roll.z += -Math.cos(this.yaw) * k; const n = this.roll.length(); if (n > 2.6 * this.pace) this.roll.multiplyScalar(2.6 * this.pace / n) }
    else if (this.view.at === 'shelf' || this.view.at === 'table' || this.view.at === 'cafe' || (this.view.at === 'group' || this.view.at === 'solo') && !this.seated) { if (dy < 0 && (this.pulled -= dy) >= 60) { this.pulled = 0; this.block = true; this.cb.onBack() } }
  }
  private block = false; private pulled = 0
  /** For checks: would a person fit here? */
  free(x: number, z: number) { return canStand(this.floor, x, z) }
}
const SUN = 6.5, EXPOSURE = 1.12

