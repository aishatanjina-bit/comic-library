import * as THREE from 'three'
import { framed } from '../art/pages'
import { BOOKS } from '../data/books'
import { Figure } from '../live/figure'
import type { Hall } from '../three/hall'
import { litTree } from '../three/light'
import { tex } from '../three/textures'
import { SOLO } from './plan'
/* People on the sofas and window seats. Everybody here is a real visitor. Whoever keeps to themselves is there too, with a plain wrapper around the
   comic and a figure that belongs to the seat, not to the person. */
export interface Sitter { key: string; avatar: number; comic: string; turned: number; me: boolean }
interface One { s: Sitter; fig: Figure }
export class SoloSeats {
  hits: THREE.Mesh[] = []; list: (One | null)[] = SOLO.map(() => null); private maps = new Map<string, THREE.Texture>(); private env: THREE.Texture | null = null; private fresh = new Set<THREE.Object3D>()
  constructor(private hall: Hall, private calm: boolean, private small: boolean) { for (const s of SOLO) if (s.hit) { const [w, h, d, x, y, z] = s.hit, m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(x, y, z); m.userData.place = 'seat:' + s.id; hall.scene.add(m); m.updateMatrixWorld(); this.hits.push(m) } }
  private map(id: string) { let t = this.maps.get(id); if (!t) { const b = BOOKS.find(q => q.id === id), cv = this.hall.cover(id); t = tex(b ? framed(b, cv) : cv); this.maps.set(id, t) } return t }
  set(all: (Sitter | null)[]) {
    SOLO.forEach((p, i) => {
      const s = all[i] && !all[i]!.me ? all[i]! : null; let o = this.list[i]; if (o && (!s || s.key !== o.s.key || s.avatar !== o.s.avatar)) { this.hall.scene.remove(o.fig.group); o.fig.dispose(); this.fresh.delete(o.fig.group); o = this.list[i] = null } if (!s) return; const was = o?.s
      if (!o) { const f = new Figure(s.avatar, i * 3 + 5), g = f.group; g.scale.setScalar(1 / 1.2); g.position.set(p.body.x, p.body.y, p.body.z); g.rotation.y = p.body.ry; this.hall.scene.add(g); this.fresh.add(g); o = this.list[i] = { s, fig: f } }
      if (!was || was.comic !== s.comic) { const b = s.comic ? BOOKS.find(q => q.id === s.comic) : null; if (b) o.fig.cover(this.map(b.id), b.c[0]); else o.fig.plain() } if (was && was.turned !== s.turned) o.fig.turns = 1; o.s = s
    }); this.hall.lights.sun.shadow.needsUpdate = true
  }
  relight(env: THREE.Texture | null) { if (env !== this.env) { this.env = env; this.list.forEach(o => o && this.fresh.add(o.fig.group)) } for (const g of this.fresh) { litTree(g, env); if (g.visible) this.fresh.delete(g) } }
  update(time: number, dt: number, cam: THREE.Vector3, floor: number) { this.list.forEach((o, i) => { if (!o) return; const d = floor === 0 ? Math.hypot(SOLO[i].body.x - cam.x, SOLO[i].body.z - cam.z) : 99, show = d < (this.small ? 16 : 30); if (o.fig.group.parent) o.fig.group.scale.setScalar(show ? 1 / 1.2 : 0.0001); if (d < 15) o.fig.update(time, dt, { paused: !o.s.comic && !o.s.key.startsWith('?'), live: !!o.s.comic }, this.calm) }) }
}
