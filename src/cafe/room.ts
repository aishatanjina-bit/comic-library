import * as THREE from 'three'
import { unpack } from '../three/pack'
import type { CM } from '../../tools/cafe_kit'
import { sheet } from './prints'
/* Loads the coffee corner. Every corner of every object carries the light that reaches it (worked out by
   tools/bake.c) and the direction most of it comes from; reflections come from a picture taken in the room itself. */
interface Part { mat: CM; n: number; i: number; big: boolean; us: number; p: number; t: number; s: number; e: number; d: number; c: number; x: number }
export const FINE: CM[] = ['crust', 'crumb', 'coffee', 'chrome', 'glass', 'soil', 'beans', 'cane', 'bulb']
const LO = new THREE.Vector3(7.3, 0, -40.3), HI = new THREE.Vector3(12.18, 5.45, -30.5), EYE = new THREE.Vector3(9.35, 1.5, -36.2)
/** Baked light for a standard material. */
function baked(m: THREE.MeshStandardMaterial, scale: number, o: { back?: boolean } = {}) {
  m.userData.lit = true; m.onBeforeCompile = s => {
    s.uniforms.eScale = { value: scale }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aE, aD; varying vec3 vE, vD, vWP, vNg; uniform float eScale;').replace('#include <project_vertex>', '#include <project_vertex>\nvE=aE*aE*eScale*vec3(.92,1.,1.15); vD=aD; vNg=normal; vWP=(modelMatrix*vec4(transformed,1.)).xyz;').replace('#include <color_vertex>', 'vColor = vec4( color.rgb * color.rgb * 2.5, 1. );')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vE, vD, vWP, vNg;
vec3 roomDir(vec3 r){ vec3 a=(vec3(${HI.toArray().map(v => v.toFixed(2))})-vWP)/r, b=(vec3(${LO.toArray().map(v => v.toFixed(2))})-vWP)/r, m=max(a,b); float t=max(min(min(m.x,m.y),m.z),0.); return normalize(vWP+r*t-vec3(${EYE.toArray().map(v => v.toFixed(2))})); }`)
      .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );', 'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix ); reflectVec = normalize(mix(roomDir(reflectVec), reflectVec, roughness*roughness));'))
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
#if defined( RE_IndirectDiffuse )
{ vec3 N=inverseTransformDirection(geometryNormal,viewMatrix), G=normalize(vNg)${o.back ? '*faceDirection' : ''}; float d=length(vD); vec3 D=vD/max(d,1e-3); float k=max(dot(N,D),0.)/max(dot(G,D),.3); irradiance=vE*max(1.-d*.85+d*.85*min(k,2.2),.05);
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
float lit=dot(vE,vec3(.3,.59,.11)); radiance*=clamp(.12+lit*.55,.12,1.);
{ vec3 H=normalize(D+inverseTransformDirection(geometryViewDir,viewMatrix)); float a=max(material.roughness*material.roughness,.012), nh=max(dot(N,H),0.), q=nh*nh*(a*a-1.)+1., sp=a*a/(3.14159*q*q); radiance+=vE*d*d*min(sp,24.)*.10; }
#endif
}
#endif`).replace('#include <opaque_fragment>', 'outgoingLight = clamp(outgoingLight, vec3(0.), vec3(24.)); if (!(dot(outgoingLight, vec3(1.)) >= 0.)) outgoingLight = vec3(0.);\n#include <opaque_fragment>')
  }
  m.customProgramCacheKey = () => 'cafe' + scale + !!o.back; return m
}
export interface Room { group: THREE.Group; fine: THREE.Object3D[]; mats: THREE.MeshStandardMaterial[]; print: THREE.Texture; /** Each material's one mesh. */ parts: Map<CM, THREE.Mesh>; tex(n: string, srgb?: boolean): THREE.Texture }
export async function loadRoom(small: boolean, aniso: number): Promise<Room> {
  const base = import.meta.env.BASE_URL + 'cafe/', L = new THREE.TextureLoader(), waits: Promise<unknown>[] = [], cache = new Map<string, THREE.Texture>()
  const tex = (n: string, srgb = true) => { let t = cache.get(n); if (!t) { t = L.load(base + n); cache.set(n, t); waits.push(new Promise(r => { const i = setInterval(() => { if (t!.image) { clearInterval(i); r(0) } }, 30); setTimeout(() => { clearInterval(i); r(0) }, 15000) })); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace } return t }
  const buf = await unpack(base + 'cafe.json')
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as { lo: number[]; hi: number[]; m: number; parts: Part[] }, B = new Uint8Array(buf, 4 + n), rest = () => new Promise(r => setTimeout(r))
  const i16 = (at: number, n: number, k: number, signed: boolean) => { const o = signed ? new Int16Array(n * k) : new Uint16Array(n * k), N = n * k; for (let j = 0; j < k; j++) { let v = 0; const a = at + j * n; for (let i = 0; i < n; i++) { v = v + (B[a + i] | B[a + N + i] << 8) & 65535; o[i * k + j] = v } } return o }
  const i8 = (at: number, n: number, signed: boolean) => { const o = signed ? new Int8Array(n * 4) : new Uint8Array(n * 4); for (let j = 0; j < 3; j++) { let v = 0; const a = at + j * n; for (let i = 0; i < n; i++) { v = v + B[a + i] & 255; o[i * 4 + j] = v } } return o }
  const std = (o: THREE.MeshStandardMaterialParameters, scale = 1, nrm = 1, x: { back?: boolean } = {}) => { for (const k of ['map', 'normalMap', 'roughnessMap'] as const) { const t = o[k]; if (t) { const c = t.clone(); c.repeat.set(1 / scale, 1 / scale); waits.push(new Promise(r => { const i = setInterval(() => { if (t.image) { c.image = t.image; c.needsUpdate = true; clearInterval(i); r(0) } }, 30); setTimeout(() => clearInterval(i), 15000) })); o[k] = c } } return baked(new THREE.MeshStandardMaterial({ vertexColors: true, normalScale: new THREE.Vector2(nrm, nrm), ...o }), head.m, x) }
  const T = tex, N = (n: string) => tex(n + '_n.jpg', false), print = new THREE.CanvasTexture(sheet(small)); print.colorSpace = THREE.SRGBColorSpace; print.anisotropy = aniso
  const M: Record<CM, () => THREE.Material> = {
    walnut: () => std({ map: T('walnut.jpg'), color: new THREE.Color(1.55, 1.5, 1.45), normalMap: N('walnut'), roughness: 0.5, envMapIntensity: 0.8 }, 0.55, 0.5), oak: () => std({ map: T('oak.jpg'), normalMap: N('oak'), roughnessMap: tex('oak_r.jpg', false), roughness: 1.05, envMapIntensity: 0.8 }, 1.12, 0.6), marble: () => std({ map: T('carrara.jpg'), roughness: 0.2, envMapIntensity: 0.9 }, 1.5), tile: () => std({ map: T('tile.jpg'), normalMap: N('tile'), roughness: 0.17, envMapIntensity: 1 }, 0.8, 0.8),
    green: () => std({ normalMap: N('boucle'), roughness: 0.62 }, 0.5, 0.05), cream: () => std({ normalMap: N('boucle'), roughness: 0.92 }, 0.9, 0.16), leather: () => std({ map: T('leather.jpg'), color: new THREE.Color(0.78, 0.8, 0.86), normalMap: N('leather'), roughness: 0.47, envMapIntensity: 0.8 }, 0.3, 0.42), velvet: () => std({ roughness: 0.9 }), boucle: () => std({ map: T('boucle.jpg'), normalMap: N('boucle'), roughness: 0.98 }, 0.22, 0.9), linen: () => std({ map: T('linen.jpg'), normalMap: N('linen'), roughness: 0.95 }, 0.14, 0.7),
    steel: () => std({ color: '#c3c2be', metalness: 1, roughnessMap: tex('brush_r.jpg', false), roughness: 0.56, normalMap: N('brush'), envMapIntensity: 1.05 }, 0.4, 0.1), chrome: () => std({ color: '#d6d5d2', metalness: 1, roughness: 0.13, envMapIntensity: 1.1 }), black: () => std({ roughness: 0.52, metalness: 0.15 }), brass: () => std({ color: '#b98d4c', metalness: 1, roughness: 0.3, roughnessMap: tex('brush_r.jpg', false) }, 0.3), ceramic: () => std({ roughness: 0.22, envMapIntensity: 0.9 }), matte: () => std({ roughness: 0.82 }), kraft: () => std({ map: T('kraft.jpg'), roughness: 0.9 }, 0.3),
    crust: () => std({ map: T('crust.jpg'), normalMap: N('crust'), roughness: 0.46 }, 0.12, 0.8), crumb: () => std({ normalMap: N('crust'), roughness: 0.8 }, 0.06, 0.6), beans: () => std({ map: T('beans.jpg'), normalMap: N('beans'), roughness: 0.42 }, 0.14, 0.9), leaf: () => std({ map: T('leaf.jpg'), normalMap: N('leaf'), roughness: 0.42, side: THREE.DoubleSide }, 1, 0.35, { back: true }), cane: () => std({ map: T('cane.webp'), alphaTest: 0.4, alphaToCoverage: true, roughness: 0.6, side: THREE.DoubleSide }, 0.052, 1, { back: true }), rug: () => std({ map: T('rug.jpg'), roughness: 0.96 }, 0.9), print: () => std({ map: print, roughness: 0.62 }), soil: () => std({ normalMap: N('boucle'), roughness: 0.95 }, 0.12, 1), coffee: () => std({ roughness: 0.2 }),
    street: () => new THREE.MeshBasicMaterial({ map: T('street.jpg'), color: new THREE.Color(2.05, 2.12, 2.16), fog: false }), opal: () => new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.25, 1.1, 0.88), fog: false }), bulb: () => new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(5.2, 4.3, 3.1), fog: false }), glass: () => new THREE.MeshStandardMaterial({ color: '#000000', roughness: 0.03, envMapIntensity: 0.55, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  }
  const parts = new Map<CM, THREE.Mesh>(), group = new THREE.Group(), fine: THREE.Object3D[] = [], mats: THREE.MeshStandardMaterial[] = [], size = head.hi.map((h, i) => h - head.lo[i])
  for (const p of head.parts) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(i16(p.p, p.n, 3, false), (v, i) => head.lo[i % 3] + v / 65535 * size[i % 3]), 3)); const w = p.us / 32767, uv = i16(p.t, p.n, 2, true); g.setAttribute('uv', w === 1 ? new THREE.BufferAttribute(uv, 2, true) : new THREE.BufferAttribute(Float32Array.from(uv, v => v / p.us), 2)); g.setAttribute('normal', new THREE.BufferAttribute(i8(p.s, p.n, true), 4, true)); g.setAttribute('aE', new THREE.BufferAttribute(i8(p.e, p.n, false), 4, true)); const d = i8(p.d, p.n, true); for (let i = 0; i < d.length; i++) d[i] *= 2; g.setAttribute('aD', new THREE.BufferAttribute(d, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(i8(p.c, p.n, false), 4, true))
    const ix = p.big ? new Uint32Array(p.i) : new Uint16Array(p.i); let v = 0; for (let i = 0; i < p.i; i++) { const q = B[p.x + i] | B[p.x + p.i + i] << 8 | B[p.x + 2 * p.i + i] << 16; v += q & 1 ? -(q + 1) / 2 : q / 2; ix[i] = v } g.setIndex(new THREE.BufferAttribute(ix, 1)); g.computeBoundingSphere()
    const m = M[p.mat](), o = new THREE.Mesh(g, m); o.matrixAutoUpdate = false; if (p.mat === 'glass') o.renderOrder = 4; group.add(o); parts.set(p.mat, o); if (FINE.includes(p.mat)) fine.push(o); if (p.mat !== 'glass' && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial) mats.push(m as THREE.MeshStandardMaterial); if (p.mat === 'glass') mats.push(m as THREE.MeshStandardMaterial); await rest()
  }
  await Promise.all(waits); return { group, fine, mats, print, parts, tex }
}
export const PROBE = EYE
