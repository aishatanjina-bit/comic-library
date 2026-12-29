import * as THREE from 'three'
import { rng } from '../art/kit'
type C = CanvasRenderingContext2D
export function canvas(w: number, h: number, draw: (c: C) => void) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')!); return cv }
export function tex(cv: HTMLCanvasElement, repeat = false, srgb = true) {
  const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8; return t
}
/** Tileable value noise */
function noise(seed: number, px: number, py: number) {
  const r = rng(seed), g = Float32Array.from({ length: px * py }, r)
  return (x: number, y: number) => { x *= px; y *= py; const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); const a = (i: number, j: number) => g[((yi + j) % py) * px + ((xi + i) % px)]; return (a(0, 0) * (1 - fx) + a(1, 0) * fx) * (1 - fy) + (a(0, 1) * (1 - fx) + a(1, 1) * fx) * fy }
}
/** Polished walnut, grain running along V. Returns colour and height canvases. */
export function wood(size: number, dark: number[], light: number[], seed: number) {
  const n1 = noise(seed, 5, 2), n2 = noise(seed + 1, 64, 3), n3 = noise(seed + 2, 200, 10), n4 = noise(seed + 3, 3, 3)
  const col = canvas(size, size, () => { }), hgt = canvas(size, size, () => { })
  const c = col.getContext('2d')!, h = hgt.getContext('2d')!, a = c.createImageData(size, size), b = h.createImageData(size, size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, w = n1(u, v)
    const rings = 0.5 + 0.5 * Math.sin((u * 7 + w * 2.6) * 6.283), pores = n3(u, v), f = n2(u, v)
    let k = 0.36 * rings + 0.34 * f + 0.2 * n4(u, v) + 0.1 * pores; if (pores > 0.8) k *= 0.62
    const i = (y * size + x) * 4
    for (let j = 0; j < 3; j++) a.data[i + j] = dark[j] + (light[j] - dark[j]) * k
    a.data[i + 3] = b.data[i + 3] = 255; b.data[i] = b.data[i + 1] = b.data[i + 2] = 90 + 120 * k
  }
  c.putImageData(a, 0, 0); h.putImageData(b, 0, 0); return [col, hgt] as const
}
export const stone = () => canvas(1024, 1024, c => {
  const r = rng(4); c.fillStyle = '#1d1815'; c.fillRect(0, 0, 1024, 1024)
  for (let j = 0; j < 8; j++) for (let i = -1; i < 5; i++) { const x = i * 256 + (j % 2) * 128, y = j * 128, l = 50 + r() * 26; c.fillStyle = `rgb(${l + 14},${l + 3},${l - 8})`; c.beginPath(); c.roundRect(x + 4, y + 4, 248, 120, 9); c.fill(); c.fillStyle = 'rgba(255,230,190,.07)'; c.fillRect(x + 8, y + 5, 240, 5); c.fillStyle = 'rgba(0,0,0,.24)'; c.fillRect(x + 6, y + 114, 244, 9) }
  for (let i = 0; i < 9000; i++) { c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.13)' : 'rgba(255,226,180,.07)'; const s = 1 + r() * 5; c.fillRect(r() * 1024, r() * 1024, s, s) }
})
export const glow = (stops: [number, string][]) => canvas(128, 128, c => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [a, b] of stops) g.addColorStop(a, b); c.fillStyle = g; c.fillRect(0, 0, 128, 128) })
export const ray = () => canvas(128, 256, c => { const im = c.createImageData(128, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) { const e = Math.sin(x / 127 * Math.PI) ** 2, f = (1 - y / 255) ** 1.5 * Math.min(1, y / 14); const i = (y * 128 + x) * 4; im.data[i] = 255; im.data[i + 1] = 205; im.data[i + 2] = 130; im.data[i + 3] = 255 * e * f } c.putImageData(im, 0, 0) })
