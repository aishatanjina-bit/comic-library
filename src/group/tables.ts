import * as THREE from 'three'
import { framed } from '../art/pages'
import { BOOKS } from '../data/books'
import { GRAND_TABLES, groupSeat } from '../library/plan'
import { Figure } from '../live/figure'
import type { Hall } from '../three/hall'
import { lit, litTree } from '../three/light'
import { canvas, tex } from '../three/textures'
/* The four long tables with people at them. Everybody in a chair here is a real visitor; the comic they share lies in the middle, beside a small brass card. */
export interface Seated { id: string; avatar: number; seat: number; turned: number; open: boolean; me: boolean }
export interface Sitting { comic: string; reading: boolean; members: Seated[] }
const TOP = 0.768, NEAR = 17
interface Long { s: Sitting | null; at: Map<string, { fig: Figure; m: Seated }>; cover: THREE.Mesh; face: THREE.MeshStandardMaterial; comic: string; card: THREE.Group; glow: THREE.MeshStandardMaterial; lit: number; live: boolean }
export class LongTables {
  hits: THREE.Mesh[] = []; list: Long[]; private maps = new Map<string, THREE.Texture>(); private env: THREE.Texture | null = null; private fresh = new Set<THREE.Object3D>()
  constructor(private hall: Hall, private calm: boolean, private small: boolean) {
    const sign = tex(canvas(512, 160, c => { c.fillStyle = '#17130e'; c.fillRect(0, 0, 512, 160); c.strokeStyle = '#a98547'; c.lineWidth = 5; c.strokeRect(12, 12, 488, 136); c.fillStyle = '#f0d9ae'; c.font = '600 54px Cinzel'; c.textAlign = 'center'; c.textBaseline = 'middle'; (c as unknown as { letterSpacing: string }).letterSpacing = '5px'; c.fillText('LIVE READING', 258, 84) }))
    const brass = lit(new THREE.MeshStandardMaterial({ color: '#c39a55', roughness: 0.28, metalness: 1 })), cloth = new THREE.MeshStandardMaterial({ color: '#2a2621', roughness: 0.7 })
    this.list = GRAND_TABLES.map(([x, z], i) => {
      const s = Math.sign(x), hit = new THREE.Mesh(new THREE.BoxGeometry(3, 1.5, 4.7), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(x, 0.75, z); hit.userData.group = i; hall.scene.add(hit); this.hits.push(hit); hit.updateMatrixWorld()
      const face = new THREE.MeshStandardMaterial({ roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.05 }), cover = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.012, 0.268), [cloth, cloth, face, cloth, cloth, cloth]); cover.position.set(x - s * 0.02, TOP + 0.007, z + 0.62); cover.rotation.y = -s * Math.PI / 2 + 0.22; cover.visible = false; cover.castShadow = cover.receiveShadow = true; hall.scene.add(cover)
      // a folded card of brass that somebody sets up when a reading begins
      const card = new THREE.Group(), glow = new THREE.MeshStandardMaterial({ map: sign, emissiveMap: sign, emissive: '#ffd9a0', emissiveIntensity: 0, roughness: 0.55 }); for (const k of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.004), [brass, brass, brass, brass, glow, brass]); p.position.set(0, 0.047, k * 0.024); p.rotation.set(-0.42, k > 0 ? 0 : Math.PI, 0, 'YXZ'); p.castShadow = true; card.add(p) } card.position.set(x, TOP, z - 0.72); card.rotation.y = -s * Math.PI / 2; card.visible = false; hall.scene.add(card)
      return { s: null, at: new Map(), cover, face, comic: '', card, glow, lit: 0, live: false }
    })
  }
  private map(id: string) { let t = this.maps.get(id); if (!t) { const b = BOOKS.find(q => q.id === id), cv = this.hall.cover(id); t = tex(b ? framed(b, cv) : cv); this.maps.set(id, t) } return t }
  private dress(f: Figure, s: Sitting) { const b = s.comic ? BOOKS.find(q => q.id === s.comic) : null; if (b) f.cover(this.map(b.id), b.c[0]); else f.plain() }
  set(all: (Sitting | null)[]) {
    this.list.forEach((t, i) => {
      const s = all[i] ?? null, was = t.s, now = new Map((s?.members ?? []).filter(m => !m.me).map(m => [m.id, m])); t.s = s; t.live = !!s?.reading
      for (const [id, o] of t.at) { const m = now.get(id); if (!m || m.seat !== o.m.seat || m.avatar !== o.m.avatar) { this.hall.scene.remove(o.fig.group); o.fig.dispose(); t.at.delete(id) } }
      if (!s) { t.cover.visible = false; t.comic = ''; return }
      for (const [id, m] of now) {
        let o = t.at.get(id); if (!o) { const c = groupSeat(i, m.seat), f = new Figure(m.avatar, i * 6 + m.seat + 3), g = f.group; g.scale.setScalar(1 / 1.2); g.position.set(c.x + Math.sin(c.yaw) * 0.05, 0, c.z + Math.cos(c.yaw) * 0.05); g.rotation.y = c.yaw; this.hall.scene.add(g); this.fresh.add(g); o = { fig: f, m }; t.at.set(id, o); this.dress(f, s) } else if (was?.comic !== s.comic) this.dress(o.fig, s)
        if (o.m.turned !== m.turned) o.fig.turns = 1; o.m = m; o.fig.others = s.members.filter(q => q.id !== id).map(q => this.angle(i, m.seat, q.seat))
      }
      if (t.comic !== s.comic) { t.comic = s.comic; t.cover.visible = !!s.comic; if (s.comic) { t.face.map = t.face.emissiveMap = this.map(s.comic); t.face.needsUpdate = true } }
    }); this.hall.lights.sun.shadow.needsUpdate = true
  }
  /** How far the one in chair `a` must turn to look at chair `b`. */
  private angle(table: number, a: number, b: number) { const A = groupSeat(table, a), B = groupSeat(table, b), q = Math.atan2(B.x - A.x, B.z - A.z) - A.yaw; return Math.atan2(Math.sin(q), Math.cos(q)) }
  /** Somebody says something: the others look up. */
  spoke(table: number, id: string) { const t = this.list[table], from = t?.s?.members.find(m => m.id === id); if (!from) return; for (const [k, o] of t.at) if (k !== id) o.fig.attend(this.angle(table, o.m.seat, from.seat)) }
  cupOf(id: string) { for (const [i, t] of this.list.entries()) { const m = t.s?.members.find(q => q.id === id); if (m) { const c = groupSeat(i, m.seat), f = [Math.sin(c.yaw), Math.cos(c.yaw)]; return { p: new THREE.Vector3(c.x + f[0] * 0.55 - f[1] * 0.3, TOP + 0.003, c.z + f[1] * 0.55 + f[0] * 0.3), yaw: 0.6, laid: true } } } return null }
  relight(env: THREE.Texture | null) { if (env !== this.env) { this.env = env; for (const t of this.list) { litTree(t.cover, env); litTree(t.card, env); t.at.forEach(o => this.fresh.add(o.fig.group)) } } for (const g of this.fresh) { litTree(g, env); if (g.visible) this.fresh.delete(g) } }
  update(time: number, dt: number, cam: THREE.Vector3, floor: number) {
    let budget = this.small ? 8 : 24; const order = this.list.map((t, i) => ({ t, d: Math.hypot(GRAND_TABLES[i][0] - cam.x, GRAND_TABLES[i][1] - cam.z) })).sort((a, b) => a.d - b.d)
    for (const { t, d } of order) {
      t.lit += ((t.live ? 1 : 0) - t.lit) * (this.calm ? 1 : 1 - Math.exp(-dt * 2.4)); t.card.visible = t.lit > 0.02; t.glow.emissiveIntensity = t.lit * (0.34 + (this.calm ? 0 : Math.sin(time * 1.3) * 0.05))
      const near = floor === 0 && d < NEAR * 2; for (const o of t.at.values()) { const show = near && budget-- > 0; if (o.fig.group.parent) o.fig.group.scale.setScalar(show ? 1 / 1.2 : 0.0001); if (show && d < NEAR) o.fig.update(time, dt, { paused: !t.live || !o.m.open, live: t.live }, this.calm) }
    }
  }
}
