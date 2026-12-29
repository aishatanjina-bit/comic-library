import * as THREE from 'three'
import { drawSide, needSide, type Side } from '../art/pages'
import { need } from '../art/paintings'
import { PAGES, type Book } from '../data/books'
import type { Rect } from './HallStage'

/* The book is a set of leaves. Each leaf is a sheet whose cross-section is a curve we
   bend every frame: the free edge leads, the spine follows, like paper pulled by a hand. */
const W = 1, H = 1.4, SEG = 30, ROWS = 8, EPS = 0.007
const LEAVES = PAGES / 2 + 2 // front cover, inner leaves, back cover
const ease = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t

const VERT = `varying vec2 vUv; varying vec3 vN; varying vec3 vP; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`
const FRAG = `uniform sampler2D a,b; uniform float cover,ha,hb; uniform vec4 sh; varying vec2 vUv; varying vec3 vN; varying vec3 vP;
void main(){
  bool f=gl_FrontFacing; vec3 n=normalize(f?vN:-vN); vec2 uv=f?vUv:vec2(1.-vUv.x,vUv.y);
  vec3 blank=mix(vec3(.95,.90,.79),vec3(.3,.2,.16),cover);
  vec3 c=f?mix(blank,texture2D(a,uv).rgb,ha):mix(blank,texture2D(b,uv).rgb,hb);
  vec3 l=normalize(vec3(-.42,.5,.92)); float d=max(dot(n,l),0.); float k=mix(.42,1.08,smoothstep(0.,.86,d));
  float s=vUv.x; k*=1.-(1.-cover)*.42*exp(-s*15.);                 // gutter
  k*=1.-(1.-cover)*.07*smoothstep(.985,1.,s);                        // edge
  float x=vP.x; float over=sh.y>0.?smoothstep(sh.x+.16,sh.x-.1,x*sh.w)*step(0.,x*sh.w):0.; k*=1.-over*sh.y;  // shadow of a turning leaf
  vec3 h=normalize(l+vec3(0.,0.,1.)); c=c*k+vec3(1.,.86,.62)*pow(max(dot(n,h),0.),60.)*.09*mix(.35,1.,cover);
  gl_FragColor=vec4(c,1.); }`

interface Leaf { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; t: number; from: number; to: number; at: number; dur: number; diag: number; sides: [Side, Side]; cover: boolean; key: string }
interface Pose { x: number; y: number; s: number; rx: number; ry: number; rz: number }
interface Callbacks { onTurn(turned: number, side: 'left' | 'right'): void; onClosed(): void }

export class BookStage {
  private r: THREE.WebGLRenderer; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(30, 1, 0.1, 60)
  private root = new THREE.Group(); private leaves: Leaf[] = []; private shadow: THREE.Mesh; private spine: THREE.Mesh
  private book: Book | null = null; private raf = 0; private last = 0; private time = 0; private loading = 0
  private pose: Pose = { x: 0, y: 0, s: 1, rx: 0, ry: 0, rz: 0 }; private a: Pose = { ...this.pose }; private b: Pose = { ...this.pose }; private pt = 1; private pd = 1; private pend?: () => void
  private w = 1; private h = 1; mode: 'off' | 'preview' | 'reading' | 'leaving' = 'off'; private from: Rect = { x: 0, y: 0, h: 1 }
  turned = 0; focus: 'left' | 'right' = 'right'; private fx = 0
  private drag: { leaf: Leaf; dir: 1 | -1; x0: number; moved: number; vx: number; lx: number; lt: number } | null = null
  private tap: { x: number; y: number; id: number } | null = null; private peek = 0; private peekLeaf: Leaf | null = null; private mouse = { x: 0, y: 0 }
  private D = 6; private texScale: number; bare = false; private keepTop = 0; private keepSide = 0; private beside = 0
  readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches

  constructor(private canvas: HTMLCanvasElement, private cb: Callbacks) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); this.r.outputColorSpace = THREE.LinearSRGBColorSpace; this.r.setClearColor(0, 0)
    this.texScale = Math.min(innerWidth, innerHeight) < 600 ? 1 : 1.25
    this.cam.position.z = this.D; this.scene.add(this.root)
    const g = document.createElement('canvas'); g.width = g.height = 128; const c = g.getContext('2d')!, q = c.createRadialGradient(64, 64, 8, 64, 64, 64); q.addColorStop(0, 'rgba(0,0,0,.85)'); q.addColorStop(0.55, 'rgba(0,0,0,.42)'); q.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = q; c.fillRect(0, 0, 128, 128)
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(g), transparent: true, depthWrite: false })); this.shadow.renderOrder = -1; this.root.add(this.shadow)
    this.spine = new THREE.Mesh(new THREE.BoxGeometry(1, H * 1.02, 0.012), new THREE.MeshBasicMaterial()); this.root.add(this.spine)
    for (let i = 0; i < LEAVES; i++) {
      const cover = i === 0 || i === LEAVES - 1, geo = new THREE.BufferGeometry(), n = (SEG + 1) * (ROWS + 1), uv = new Float32Array(n * 2), idx: number[] = []
      for (let y = 0; y <= ROWS; y++) for (let x = 0; x <= SEG; x++) { const k = y * (SEG + 1) + x; uv[k * 2] = x / SEG; uv[k * 2 + 1] = y / ROWS; if (x < SEG && y < ROWS) idx.push(k, k + 1, k + SEG + 2, k, k + SEG + 2, k + SEG + 1) }
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx)
      const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, uniforms: { a: { value: null }, b: { value: null }, ha: { value: 0 }, hb: { value: 0 }, cover: { value: cover ? 1 : 0 }, sh: { value: new THREE.Vector4(0, 0, 0, 1) } } })
      const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; this.root.add(mesh)
      const sides: [Side, Side] = i === 0 ? [0, 'in'] : i === LEAVES - 1 ? ['in', 'back'] : [i * 2 - 1, i * 2]
      this.leaves.push({ mesh, mat, t: 0, from: 0, to: 0, at: 1, dur: 1, diag: 0, sides, cover, key: '' })
    }
    addEventListener('resize', this.resize); canvas.addEventListener('pointerdown', this.press); canvas.addEventListener('pointermove', this.move); canvas.addEventListener('pointerup', this.release); canvas.addEventListener('pointercancel', this.cancel); addEventListener('pointermove', this.track)
    this.resize()
  }
  dispose() { cancelAnimationFrame(this.raf); removeEventListener('resize', this.resize); removeEventListener('pointermove', this.track); this.r.dispose() }
  get portrait() { return this.w / this.h < 0.95 }
  private get ppu() { return this.h / (2 * this.D * Math.tan(this.cam.fov * Math.PI / 360)) }
  resize = () => { this.w = innerWidth; this.h = innerHeight; this.r.setPixelRatio(Math.min(devicePixelRatio, 2)); this.r.setSize(this.w, this.h, false); this.cam.aspect = this.w / this.h; this.cam.updateProjectionMatrix(); if (this.mode === 'preview' || this.mode === 'reading') this.moveTo(this.mode === 'preview' ? this.previewPose() : this.readPose(), 0.3); if (this.mode !== 'off') this.start() }

  /* ------- poses, in units where a page is 1 wide ------- */
  private at(px: number, py: number) { return [(px - this.w / 2) / this.ppu, (this.h / 2 - py) / this.ppu] }
  private previewPose(): Pose { const p = this.portrait, hpx = p ? Math.min(this.h * 0.4, this.w * 0.86) : Math.min(this.h * 0.68, this.w * 0.46), [x, y] = this.at(p ? this.w / 2 : this.w * 0.29, p ? this.h * 0.29 : this.h * 0.5); return { x, y, s: hpx / H / this.ppu, rx: 0.02, ry: 0.34, rz: -0.02 } }
  private readPose(): Pose {
    const top = this.bare ? 14 : Math.max(this.keepTop, this.portrait ? 60 : 30), bot = this.bare ? 14 : this.portrait ? 128 : 80, aw = this.portrait ? this.w - 20 : this.w - Math.max(40, this.bare ? 0 : this.beside ? this.beside + 48 : this.keepSide * 2), ah = this.h - top - bot, s = Math.min(ah / (H * 1.03), aw / (this.portrait ? 1.03 : 2.08)) / this.ppu
    const [x, y] = this.at((this.w - (this.bare || this.portrait ? 0 : this.beside)) / 2, top + ah / 2); return { x, y, s, rx: this.portrait ? 0 : -0.07, ry: 0, rz: 0 }
  }
  private moveTo(p: Pose, d: number, done?: () => void) { this.a = { ...this.pose }; this.b = p; this.pt = 0; this.pd = this.calm ? 0.01 : d; this.pend = done; this.start() }

  /** Lift a comic off the shelf and hold it up. */
  hold(book: Book, from: Rect, cover?: HTMLCanvasElement, shut = false) {
    this.book = book; this.from = from; this.mode = 'preview'; this.turned = 0; this.focus = 'right'; this.fx = 0
    this.leaves.forEach(l => { l.t = l.from = l.to = 0; l.at = 1; l.diag = 0; this.free(l) })
    ;(this.spine.material as THREE.MeshBasicMaterial).color.set(book.c[0]).multiplyScalar(0.6).convertLinearToSRGB()
    const [x, y] = this.at(from.x, from.y); this.pose = { x, y, s: from.h / H / this.ppu, rx: -0.06, ry: 0, rz: 0 }
    if (cover) this.setTex(this.leaves[0], 0, cover)
    this.moveTo(this.previewPose(), 0.95, () => { if (!shut && this.mode === 'preview' && this.book === book) this.load(true) })
  }
  /** Open the held comic. */
  open() { if (this.mode !== 'preview') return; this.mode = 'reading'; this.load(); this.moveTo(this.readPose(), 0.9); setTimeout(() => { if (this.mode === 'reading' && this.turned === 0) this.turn(1) }, this.calm ? 0 : 520) }
  /** Close and hand back to the shelf. */
  putBack(rect: () => Rect) {
    if (this.mode === 'off' || this.mode === 'leaving') return
    const wasOpen = this.turned > 0; this.mode = 'leaving'; this.turned = 0; this.drag = null; this.peekLeaf = null
    this.leaves.forEach((l, i) => { if (l.t > 0) this.go(l, 0, 0.62, (LEAVES - 1 - i) * 0.03) })
    setTimeout(() => { const f = rect(), [x, y] = this.at(f.x, f.y); this.moveTo({ x, y, s: f.h / H / this.ppu, rx: -0.06, ry: 0, rz: 0 }, 0.75, () => { this.mode = 'off'; this.leaves.forEach(l => this.free(l)); this.r.clear(); this.cb.onClosed() }) }, wasOpen && !this.calm ? 520 : 0)
    this.start()
  }
  /** Leave space around the book for the host's controls. */
  setRoom(top: number, side: number) { if (top === this.keepTop && side === this.keepSide) return; this.keepTop = top; this.keepSide = side; if (this.mode === 'reading') this.moveTo(this.readPose(), 0.45) }
  /** Something lies to the right of the book: move over and use what is left. */
  setBeside(w: number) { if (w === this.beside) return; this.beside = w; if (this.mode === 'reading') this.moveTo(this.readPose(), 0.45) }
  setBare(v: boolean) { this.bare = v; if (this.mode === 'reading') this.moveTo(this.readPose(), 0.45) }
  /** Next (1) or previous (-1). On narrow screens this first slides across the spread. */
  step(dir: 1 | -1) {
    if (this.mode !== 'reading') return
    if (this.canSlide(dir)) { if (dir > 0 && this.focus === 'left') return this.look('right'); return this.look('left') }
    this.turn(dir)
  }
  /** Leaf through to a page. On a phone the right half of the spread comes into view. */
  toPage(p: number) { if (this.mode !== 'reading') return; const goal = Math.max(1, Math.min(LEAVES - 1, Math.floor(p / 2) + 1)), job = ++this.leafing, on = () => { if (job !== this.leafing || this.mode !== 'reading') return; if (this.turned === goal) { if (this.portrait && goal > 1 && goal < LEAVES) this.look(p % 2 ? 'right' : 'left'); return } this.turn(this.turned < goal ? 1 : -1); setTimeout(on, this.calm ? 0 : 150) }; on() }
  private leafing = 0
  /** Endpapers are skipped on narrow screens. */
  private canSlide(dir: number) { return this.portrait && (dir > 0 ? this.focus === 'left' && this.turned > 0 && this.turned < LEAVES - 1 : this.focus === 'right' && this.turned > 1 && this.turned < LEAVES) }
  private look(s: 'left' | 'right') { this.focus = s; this.cb.onTurn(this.turned, s); this.start() }
  private turn(dir: 1 | -1) {
    const n = this.turned + dir; if (n < 0 || n > LEAVES) return
    const l = this.leaves[dir > 0 ? this.turned : this.turned - 1]; this.turned = n; this.focus = n === LEAVES ? 'left' : n <= 1 ? 'right' : n === LEAVES - 1 ? 'left' : dir > 0 ? 'left' : 'right'
    if (this.peekLeaf === l) this.peekLeaf = null
    this.go(l, dir > 0 ? 1 : 0, n === LEAVES ? 1.9 : l.cover ? 1.15 : 0.95); this.load(); this.cb.onTurn(n, this.focus)
  }
  private go(l: Leaf, to: number, dur: number, delay = 0) { l.from = l.t; l.to = to; l.dur = this.calm ? 0.01 : dur * Math.max(0.45, Math.abs(to - l.t)); l.at = -delay / l.dur; if (!l.diag) l.diag = 0.7; this.start() }

  /* ------- textures: only the leaves near the open spread are kept ------- */
  private setTex(l: Leaf, side: 0 | 1, cv: HTMLCanvasElement) { const t = new THREE.CanvasTexture(cv); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; const u = l.mat.uniforms, k = side ? 'b' : 'a'; u[k].value?.dispose(); u[k].value = t; u['h' + k].value = 1; this.r.initTexture(t) }
  private free(l: Leaf) { const u = l.mat.uniforms; for (const k of ['a', 'b']) { u[k].value?.dispose(); u[k].value = null; u['h' + k].value = 0 } l.key = '' }
  private async load(pre = false) {
    const job = ++this.loading, b = this.book!; await need([b.id], 2500); if (job !== this.loading || this.book !== b) return; const c = this.turned, order = [c, c - 1, c + 1, c - 2, c + 2].filter(i => i >= 0 && i < LEAVES && (!pre || i < 2))
    this.leaves.forEach((l, i) => { if (Math.abs(i - c + 0.5) > 3.6 && l.key && l.at >= 1) this.free(l) })
    for (const i of order) { const l = this.leaves[i], key = b.id; if (l.key === key) continue; for (const s of [0, 1] as const) { if (job !== this.loading || this.book !== b) return; if (l.mat.uniforms[s ? 'hb' : 'ha'].value && !(i === 0 && s === 0)) continue; await needSide(b, l.sides[s]); if (job !== this.loading || this.book !== b) return; this.setTex(l, s, drawSide(b, l.sides[s], this.texScale)); this.start(); await new Promise(r => setTimeout(r, 4)) } l.key = key }
  }

  /* ------- geometry ------- */
  private shape(l: Leaf, i: number, hx: number, hz: number, lift: number, open: number) {
    const p = l.mesh.geometry.attributes.position as THREE.BufferAttribute, n = l.mesh.geometry.attributes.normal as THREE.BufferAttribute, P = p.array as Float32Array, N = n.array as Float32Array
    const t = l.t, bend = l.cover ? 0.06 : 0.62, w = l.cover ? W * 1.025 : W, h = l.cover ? H * 1.022 : H, wob = Math.sin(Math.PI * Math.min(1, Math.max(0, t)))
    for (let y = 0; y <= ROWS; y++) {
      const v = y / ROWS, tv = Math.min(1, Math.max(0, t + (0.5 - v) * 0.2 * l.diag * wob * (l.cover ? 0 : 1)))
      const air = tv > 0 && tv < 1 ? 0.03 * Math.min(1, wob * 4) : 0
      let x = hx, z = hz, px = 0
      for (let s = 0; s <= SEG; s++) {
        const u = s / SEG, k = y * (SEG + 1) + s
        // local lean: the free edge (u=1) runs ahead of the spine (u=0)
        let phi = Math.PI * ease(tv * (1 + bend) - bend * (1 - u))
        // resting sheets rise out of the gutter, then settle
        if (!l.cover) { const rest = open * 0.62 * Math.exp(-u * 9) * (1 - 2.35 * u); phi += rest * (1 - phi / (Math.PI / 2)) }
        if (s) { const ds = w / SEG; x += Math.cos((phi + px) / 2) * ds; z += Math.sin((phi + px) / 2) * ds }
        px = phi
        const zl = z + (lift + air) * (1 - Math.exp(-u * 16)) + (wob > 0.001 && !l.cover ? 0.006 : 0)
        P[k * 3] = x; P[k * 3 + 1] = (v - 0.5) * h; P[k * 3 + 2] = Math.max(zl, 0.001 + lift * 0.5)
        N[k * 3] = -Math.sin(phi); N[k * 3 + 1] = 0; N[k * 3 + 2] = Math.cos(phi)
      }
    }
    p.needsUpdate = n.needsUpdate = true; return i
  }
  /** Leaf progress that puts the free edge at local x. */
  private tFor(x: number, l: Leaf) { const bend = l.cover ? 0.06 : 0.62, tip = (t: number) => { let s = 0; for (let i = 0; i < 12; i++) s += Math.cos(Math.PI * ease(t * (1 + bend) - bend * (1 - (i + 0.5) / 12))); return s / 12 }; let a = 0, b = 1; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (tip(m) > x) a = m; else b = m } return (a + b) / 2 }

  private start() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.loop) } }
  private loop = (now: number) => { const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.raf = 0; if (this.tick(dt)) this.raf = requestAnimationFrame(this.loop) }
  /** Advance and draw. Returns whether anything is still moving. */
  tick(dt: number): boolean {
    if (this.mode === 'off') return false
    this.time += dt; let busy = false
    if (this.pt < 1) { this.pt = Math.min(1, this.pt + dt / this.pd); const e = this.pt < 0.5 ? 4 * this.pt ** 3 : 1 - (-2 * this.pt + 2) ** 3 / 2; for (const k of Object.keys(this.pose) as (keyof Pose)[]) this.pose[k] = mix(this.a[k], this.b[k], e); if (this.mode === 'preview' && this.pd > 0.5) { this.pose.ry -= Math.sin(this.pt * Math.PI) * 0.35; this.pose.y += Math.sin(this.pt * Math.PI) * 0.1 } busy = true; if (this.pt >= 1) { const f = this.pend; this.pend = undefined; f?.() } if (this.mode as string === 'off') return false }
    for (const l of this.leaves) if (l.at < 1) { l.at = Math.min(1, l.at + dt / l.dur); const e = Math.max(0, l.at); l.t = mix(l.from, l.to, e < 0.5 ? 2 * e * e : 1 - (-2 * e + 2) ** 2 / 2); if (l.at >= 1) { l.t = l.to; l.diag = 0 } busy = true }
    if (this.drag) busy = true
    const pk = this.peekLeaf; if (pk && pk.at >= 1 && this.drag?.leaf !== pk) { const base = this.leaves.indexOf(pk) < this.turned ? 1 : 0, goal = base ? 1 - this.peek * 0.085 : this.peek * 0.085, d = goal - pk.t; pk.t += d * (1 - Math.exp(-dt * 9)); pk.diag = 1.6; if (Math.abs(d) < 0.0008) { pk.t = goal; if (!this.peek) { pk.diag = 0; this.peekLeaf = null } } else busy = true }
    // the hinge: a spine strip that swings from upright (closed) to flat (open)
    const L = this.leaves, tf = L[0].t, tb = L[LEAVES - 1].t, T = LEAVES * EPS + 0.02, beta = Math.PI / 2 * (1 + ease(tf) + ease(tb)), open = ease(tf) * (1 - ease(tb))
    const cx = 0, cz = T / 2 * Math.abs(Math.sin(beta)), bx = cx - Math.cos(beta) * T / 2, bz = cz - Math.sin(beta) * T / 2, fx = cx + Math.cos(beta) * T / 2, fz = cz + Math.sin(beta) * T / 2
    this.spine.position.set(cx, 0, cz); this.spine.rotation.y = -beta; this.spine.scale.x = T * 1.02
    let act: Leaf | null = null
    L.forEach((l, i) => {
      const q = (LEAVES - 1 - i) / (LEAVES - 1), right = (LEAVES - 1 - i) * EPS * open, left = i * EPS * open
      this.shape(l, i, mix(bx, fx, q), mix(bz, fz, q), mix(right, left, ease(l.t)), open)
      if (l.t > 0.01 && l.t < 0.99) act = l
    })
    // the moving sheet throws a shadow on both open pages
    for (const l of L) { const sh = l.mat.uniforms.sh.value as THREE.Vector4; if (act && l !== act) { const a = act as Leaf, tip = Math.cos(Math.PI * ease(a.t * 1.1)), onLeft = l.t > 0.5, s = Math.sin(Math.PI * a.t); sh.set(onLeft ? Math.max(-tip, 0.02) : Math.max(tip, 0.02), (onLeft ? ease(a.t) : 1 - ease(a.t) * 0.7) * s * 0.5, 0, onLeft ? -1 : 1) } else sh.y = 0 }
    // place the whole book
    const f = this.portrait && this.mode === 'reading' ? (this.focus === 'left' ? 0.5 : -0.5) : 0, want = this.portrait && this.mode === 'reading' ? f : -0.5 * (1 - ease(tf)) + 0.5 * ease(tb)
    if (this.portrait && this.mode === 'reading') { const d = want - this.fx; this.fx += d * (1 - Math.exp(-dt * (this.calm ? 90 : 6.5))); if (Math.abs(d) > 0.001) busy = true } else this.fx = want
    const o = this.pose; this.root.scale.setScalar(o.s); this.root.position.set(o.x + this.fx * o.s, o.y, 0)
    let rx = o.rx, ry = o.ry; if (this.mode === 'preview' && !this.calm) { rx += Math.sin(this.time * 0.9) * 0.02 + this.mouse.y * 0.1; ry += Math.sin(this.time * 0.7) * 0.05 + this.mouse.x * 0.16; this.root.position.y += Math.sin(this.time * 1.1) * 0.012; busy = true }
    this.root.rotation.set(rx, ry, o.rz)
    // turn around the middle of a closed book, not its spine
    if (open < 1) { const c = new THREE.Vector3(0.5 * (1 - ease(tf)) - 0.5 * ease(tb), 0, 0).multiplyScalar(o.s), r = c.clone().applyEuler(this.root.rotation); this.root.position.add(c.sub(r)) }
    const span = 1 + open; this.shadow.scale.set(span * 1.5, H * 1.42, 1); this.shadow.position.set(0.5 * (1 - ease(tf)) - 0.5 * ease(tb) + 0.05, -0.07, -0.05); (this.shadow.material as THREE.MeshBasicMaterial).opacity = this.mode === 'leaving' ? 0.4 : 0.9
    this.r.render(this.scene, this.cam); return busy
  }

  /* ------- hands ------- */
  private local(e: { clientX: number; clientY: number }) { const o = this.pose, k = this.ppu * o.s; return { x: (e.clientX - this.w / 2) / k - o.x / o.s - this.fx, y: ((this.h / 2 - e.clientY) / this.ppu - o.y) / o.s } }
  private track = (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; this.mouse.x += (e.clientX / this.w * 2 - 1 - this.mouse.x) * 0.2; this.mouse.y += (e.clientY / this.h * 2 - 1 - this.mouse.y) * 0.2 }
  private press = (e: PointerEvent) => { if (this.mode !== 'reading' || this.tap) return; this.tap = { x: e.clientX, y: e.clientY, id: e.pointerId }; try { this.canvas.setPointerCapture(e.pointerId) } catch { /* synthetic pointer */ } }
  private move = (e: PointerEvent) => {
    if (this.mode !== 'reading') return
    const p = this.local(e)
    if (!this.tap) { // hovering near an outer corner lifts it
      const over = Math.abs(p.x) < 1.03 && Math.abs(p.y) < H / 2 + 0.02, near = over && Math.abs(p.x) > 0.62 && Math.abs(p.y) > 0.3, i = p.x > 0 ? this.turned : this.turned - 1, l = L0(this.leaves[i])
      this.canvas.style.cursor = over && l ? (near ? 'grab' : 'pointer') : ''
      const want = near && l && !l.cover && e.pointerType === 'mouse' ? l : null
      if (want && this.peekLeaf !== want && !this.peek) this.peekLeaf = want
      this.peek = want && want === this.peekLeaf ? 1 : 0; if (this.peekLeaf) this.start(); return
    }
    if (e.pointerId !== this.tap.id) return
    const dx = e.clientX - this.tap.x
    if (!this.drag && Math.abs(dx) > 7) {
      const dir = dx < 0 ? 1 : -1, slide = this.canSlide(dir)
      const l = this.leaves[dir > 0 ? this.turned : this.turned - 1]; if (slide || !l || l.at < 1) return
      this.peek = 0; this.peekLeaf = null; l.diag = p.y < 0 ? 1.7 : -1.7; this.drag = { leaf: l, dir, x0: this.local({ clientX: this.tap.x, clientY: 0 }).x, moved: 0, vx: 0, lx: p.x, lt: performance.now() }; this.canvas.style.cursor = 'grabbing'
    }
    const d = this.drag; if (d) { const now = performance.now(), dtm = Math.max(1, now - d.lt); d.vx = mix(d.vx, (p.x - d.lx) / dtm * 1000, 0.5); d.lx = p.x; d.lt = now; const tip = d.dir > 0 ? 1 + (p.x - d.x0) * (this.portrait ? 1.7 : 2 / (1 + Math.max(0.05, Math.min(1, d.x0)))) : -1 + (p.x - d.x0) * (this.portrait ? 1.7 : 2 / (1 + Math.max(0.05, Math.min(1, -d.x0)))); d.leaf.t = this.tFor(Math.max(-0.999, Math.min(0.999, tip)), d.leaf); this.start() }
  }
  private release = (e: PointerEvent) => {
    const t = this.tap; if (!t || e.pointerId !== t.id) return; this.tap = null; this.canvas.style.cursor = ''
    const d = this.drag; this.drag = null
    if (d) { const half = this.portrait ? 0.24 : 0.5, done = d.dir > 0 ? (d.leaf.t > half || d.vx < -0.9) && d.vx < 0.9 : (d.leaf.t < 1 - half || d.vx > 0.9) && d.vx > -0.9; if (done) this.turn(d.dir); else this.go(d.leaf, d.dir > 0 ? 0 : 1, 0.8); return }
    const dx = e.clientX - t.x; if (Math.abs(dx) > 30) return this.step(dx < 0 ? 1 : -1)
    const p = this.local(e); if (Math.abs(p.x) > 1.05 || Math.abs(p.y) > H / 2 + 0.03) return
    this.step(this.portrait ? (e.clientX > this.w * 0.42 ? 1 : -1) : p.x > 0 ? 1 : -1)
  }
  private cancel = () => { this.tap = null; const d = this.drag; this.drag = null; if (d) this.go(d.leaf, d.dir > 0 ? 0 : 1, 0.6) }
}
const L0 = <T,>(l: T | undefined) => l
export const LAST = LEAVES
