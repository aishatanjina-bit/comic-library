import { writeFileSync } from 'fs'
import * as THREE from 'three'
import { ALBEDO, buildShell, type Mat } from '../src/three/shell'
const S = buildShell(process.argv[2] !== 'full'), tri: number[] = [], alb: number[] = []; let n = 0; const count: Record<string, number> = {}
const push = (g: THREE.BufferGeometry, c: number[], m: THREE.Matrix4 | null) => { const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m); tri.push(v.x, v.y, v.z) } for (let i = 0; i < p.count / 3; i++) alb.push(...c); n += p.count / 3 }
const skip = new Set<Mat>(['glass', 'globe'])
for (const [k, g] of S.solid) { count['solid ' + k] = g.attributes.position.count / 3; if (!skip.has(k)) push(g, ALBEDO[k], null) }
for (const i of S.inst) { const t = i.geo.attributes.position.count / 3; count[(i.tag ?? '') + ' ' + i.mat] = (count[(i.tag ?? '') + ' ' + i.mat] ?? 0) + t * i.at.length; if (skip.has(i.mat) || i.tag === 'iron') continue; for (const m of i.at) push(i.geo, ALBEDO[i.mat], m) }
const b = new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0); for (const r of S.rows) push(b, [0.3, 0.2, 0.15], r.m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.22)).multiply(new THREE.Matrix4().makeScale(r.w, r.h * 0.85, 0.36)))
const L = S.lamps.flatMap(l => [...l.p, l.k]); const f = new Float32Array([n, S.lamps.length, ...L]); writeFileSync('/tmp/bake.bin', Buffer.concat([Buffer.from(f.buffer), Buffer.from(new Float32Array(tri).buffer), Buffer.from(new Float32Array(alb).buffer)]))
console.log(n, S.lamps.length, S.rows.length, count, Object.values(count).reduce((a, b) => a + b, 0))
