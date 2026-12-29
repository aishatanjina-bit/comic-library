/* Photographed CC0 furniture (Poly Haven) made small enough for the web: node tools/models.mjs [folder] [names…]
   Each is simplified, its pictures shrunk, and given a soft shadow to stand on (alpha = how much floor it hides from the light). */
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { weld, simplify, dedup, prune, flatten, textureCompress } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'; import sharp from 'sharp'; import fs from 'fs'; import zlib from 'zlib'
const S = '/tmp/ph/a', O = 'public/models'; fs.mkdirSync(O, { recursive: true })
// name: [source, triangles, picture size, footprint]
const L = {
  chair: ['GreenChair_01', 5200, 1024, 1], armchair: ['ArmChair_01', 5600, 1024, 1], round: ['round_wooden_table_01', 5000, 1024, 1], sofa: ['sofa_02', 6000, 1024, 1], stand: ['side_table_tall_01', 3000, 512, 1],
  bust: ['marble_bust_01', 9000, 1024, 0], lion: ['lion_head', 9000, 1024, 0], horse: ['horse_statue_01', 9000, 1024, 0], clock: ['vintage_grandfather_clock_01', 9000, 1024, 1], mantel: ['mantel_clock_01', 5000, 512, 0],
  plant: ['potted_plant_01', 9000, 1024, 1], leafy: ['potted_plant_02', 9000, 1024, 1], frame: ['fancy_picture_frame_01', 3000, 1024, 0], frame2: ['fancy_picture_frame_02', 4000, 1024, 0], mirror: ['ornate_mirror_01', 3000, 1024, 0],
  volumes: ['book_encyclopedia_set_01', 6000, 1024, 0], chandelier: ['Chandelier_03', 24000, 1024, 0], shades: ['Chandelier_01', 12000, 1024, 0], candles: ['brass_candleholders', 9000, 1024, 0, 'brass_candleholder_01'], oil: ['vintage_oil_lamp', 9000, 1024, 0],
  specs: ['round_spectacles', 6000, 512, 0], watch: ['pocket_watch', 9000, 1024, 0], magnifier: ['magnifying_glass_01', 4000, 512, 0], cabinet: ['GothicCabinet_01', 7000, 1024, 1], vase: ['antique_ceramic_vase_01', 3000, 512, 0], stationery: ['stationery_supplies', 8000, 1024, 0],
}
/* One file per model: length, a description, then corners, then pictures, all gzipped. */
async function write(d, file) {
  const by = new Map(), imgs = [], pics = [], pic = t => { if (!t) return -1; let i = imgs.indexOf(t); if (i < 0) { i = imgs.push(t) - 1; pics.push(Buffer.from(t.getImage())) } return i }
  for (const nd of d.getRoot().listNodes()) { const m = nd.getMesh(), W = nd.getWorldMatrix(); if (!m) continue; for (const p of m.listPrimitives()) { const k = p.getMaterial(); if (!by.has(k)) by.set(k, { P: [], N: [], U: [], I: [] }); const o = by.get(k), a = p.getAttribute('POSITION'), n = p.getAttribute('NORMAL'), u = p.getAttribute('TEXCOORD_0'), b = o.P.length / 3, v = [0, 0, 0], ix = p.getIndices(); for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); for (let r = 0; r < 3; r++) o.P.push(W[r] * v[0] + W[4 + r] * v[1] + W[8 + r] * v[2] + W[12 + r]); n.getElement(i, v); const q = [0, 1, 2].map(r => W[r] * v[0] + W[4 + r] * v[1] + W[8 + r] * v[2]), l = Math.hypot(...q) || 1; o.N.push(...q.map(x => x / l)); if (u) u.getElement(i, v); o.U.push(u ? v[0] : 0, u ? v[1] : 0) } for (let i = 0; i < ix.getCount(); i++) o.I.push(b + ix.getScalar(i)) } }
  const all = [...by.values()].flatMap(o => o.P), S = all.reduce((a, b) => Math.max(a, Math.abs(b)), 0) / 32767, head = { scale: S, parts: [], pics: [] }, out = [], push = b => { const x = Buffer.from(b.buffer, b.byteOffset, b.byteLength); out.push(x); if (x.length % 4) out.push(Buffer.alloc(4 - x.length % 4)) }
  for (const [m, o] of by) { const n = o.P.length / 3; push(Int16Array.from(o.P, x => Math.round(x / S))); push(Int8Array.from(o.N, x => Math.round(x * 127))); push(Float32Array.from(o.U)); push(n < 65536 ? Uint16Array.from(o.I) : Uint32Array.from(o.I))
    head.parts.push({ n, i: o.I.length, map: pic(m?.getBaseColorTexture()), nor: pic(m?.getNormalTexture()), arm: pic(m?.getMetallicRoughnessTexture()), glow: pic(m?.getEmissiveTexture()), color: m?.getBaseColorFactor() ?? [1, 1, 1, 1], rough: m?.getRoughnessFactor() ?? 1, metal: m?.getMetallicFactor() ?? 0, em: m?.getEmissiveFactor() ?? [0, 0, 0], alpha: m?.getAlphaMode() ?? 'OPAQUE', two: !!m?.getDoubleSided(), name: m?.getName() ?? '' }) }
  head.pics = pics.map(p => p.length); const h = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - h.length % 4) % 4, 32), l = Buffer.alloc(4); l.writeUInt32LE(h.length + pad.length); fs.writeFileSync(file, zlib.gzipSync(Buffer.concat([l, h, pad, ...out, ...pics]), { level: 9 }))
}
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), only = process.argv.slice(2)
for (const [k, [src, tris, px, foot, node]] of Object.entries(L)) {
  if (only.length && !only.includes(k)) continue
  try {
    const d = await io.read(`${S}/${src}/1k/${src}_1k.gltf`), count = () => { let n = 0; for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) n += (p.getIndices()?.getCount() ?? 0) / 3; return n }
    if (node) for (const n of d.getRoot().listNodes()) { if (n.getName() !== node) n.dispose(); else n.setTranslation([0, 0, 0]) }
    await d.transform(prune(), dedup(), flatten(), weld()); const n0 = count()
    if (n0 > tris) await d.transform(simplify({ simplifier: MeshoptSimplifier, ratio: tris / n0, error: 0.004 }))
    await d.transform(prune()); const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], T = []
    for (const nd of d.getRoot().listNodes()) { const m = nd.getMesh(), M = nd.getWorldMatrix(); if (!m) continue; for (const p of m.listPrimitives()) { const a = p.getAttribute('POSITION'), ix = p.getIndices(), v = [0, 0, 0], P = []; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); const q = [0, 1, 2].map(r => M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + M[12 + r]); P.push(q); q.forEach((x, j) => { lo[j] = Math.min(lo[j], x); hi[j] = Math.max(hi[j], x) }) } for (let i = 0; i < ix.getCount(); i += 3) T.push([P[ix.getScalar(i)], P[ix.getScalar(i + 1)], P[ix.getScalar(i + 2)]]) } }
    const tex = d.getRoot().listTextures().length
    await d.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [px, px], quality: 80, slots: /baseColor/i }), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [px / 2, px / 2], quality: 82, slots: /normal|metallic|occlusion/i }), prune())
    await write(d, `${O}/${k}.bin`)
    if (foot) { // how open the floor is, cell by cell, by looking up through the triangles
      const N = 40, g = 0.35, w = hi[0] - lo[0] + 2 * g, h = hi[2] - lo[2] + 2 * g, R = 44, buf = Buffer.alloc(N * N), tr = T.map(t => { const e = [0, 1, 2].map(i => t[1][i] - t[0][i]), f = [0, 1, 2].map(i => t[2][i] - t[0][i]); return [t[0], e, f] })
      const dirs = [...Array(R)].map((_, i) => { const u = (i + 0.5) / R, a = i * 2.39996, r = Math.sqrt(u); return [r * Math.cos(a), Math.sqrt(1 - u), r * Math.sin(a)] })
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = [lo[0] - g + (x + 0.5) / N * w, lo[1] - 0.002, lo[2] - g + (y + 0.5) / N * h]; let s = 0
        for (const D of dirs) { for (const [a, e, f] of tr) { const p0 = D[1] * f[2] - D[2] * f[1], p1 = D[2] * f[0] - D[0] * f[2], p2 = D[0] * f[1] - D[1] * f[0], det = e[0] * p0 + e[1] * p1 + e[2] * p2; if (Math.abs(det) < 1e-12) continue; const i = 1 / det, s0 = o[0] - a[0], s1 = o[1] - a[1], s2 = o[2] - a[2], u = (s0 * p0 + s1 * p1 + s2 * p2) * i; if (u < 0 || u > 1) continue; const q0 = s1 * e[2] - s2 * e[1], q1 = s2 * e[0] - s0 * e[2], q2 = s0 * e[1] - s1 * e[0], v = (D[0] * q0 + D[1] * q1 + D[2] * q2) * i; if (v < 0 || u + v > 1) continue; if ((f[0] * q0 + f[1] * q1 + f[2] * q2) * i > 0) { s++; break } } }
        const ed = Math.min(x, y, N - 1 - x, N - 1 - y) / 4; buf[y * N + x] = Math.min(255, s / R * 255 * Math.min(1, ed)) }
      await sharp(buf, { raw: { width: N, height: N, channels: 1 } }).blur(0.8).webp({ quality: 88 }).toFile(`${O}/${k}-foot.webp`)
    }
    console.log(k.padEnd(11), 'tris', n0 | 0, '→', count() | 0, 'size', hi.map((v, i) => (v - lo[i]).toFixed(2)).join('×'), 'lo', lo.map(v => v.toFixed(2)).join(','), 'tex', tex, (fs.statSync(`${O}/${k}.bin`).size / 1024 | 0) + 'k')
  } catch (e) { console.log(k, 'FAIL', e.message.slice(0, 160)) }
}
