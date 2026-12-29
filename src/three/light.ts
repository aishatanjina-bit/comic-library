import * as THREE from 'three'
/* Bounced daylight. tools/bake.c traced it through the building; here every surface reads it back from a
   3D texture by position and facing, and reflections are lined up with the real walls of the room. */
const NX = 42, NY = 42, NZ = 86, D = 0.6, MIN = new THREE.Vector3(-12.3, 0.12, -50.8), SCALE = 24
const U = { volume: { value: null as THREE.Data3DTexture | null }, volumeOn: { value: 0 } }
export async function loadLight(url: string) {
  const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data
  const out = new Uint8Array(d.buffer) // rows are already in x, then y, then slice order
  const t = new THREE.Data3DTexture(out, NX, NY, NZ * 6); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; U.volume.value = t; U.volumeOn.value = 1
}
const PARS = `
uniform mediump sampler3D volume; uniform float volumeOn; varying vec3 vWP;
vec3 volumeAt(vec3 q, float s){ q.z=(clamp(q.z,.5,${NZ - 0.5})+s*${NZ}.)/${NZ * 6}.; q.xy=clamp(q.xy,vec2(.5),vec2(${NX - 0.5},${NY - 0.5}))/vec2(${NX}.,${NY}.); vec3 v=texture(volume,q).rgb; return v*v*${SCALE}.; }
vec3 bounced(vec3 p, vec3 n){ vec3 q=(p+n*.42-vec3(${MIN.x},${MIN.y},${MIN.z}))/${D}+.5, w=n*n; return w.x*volumeAt(q,n.x>0.?0.:1.)+w.y*volumeAt(q,n.y>0.?2.:3.)+w.z*volumeAt(q,n.z>0.?4.:5.); }
vec3 roomDir(vec3 r){ vec3 a=(vec3(12.2,23.8,-.8)-vWP)/r, b=(vec3(-12.2,0.,-50.6)-vWP)/r, m=max(a,b); float t=max(min(min(m.x,m.y),m.z),0.); return normalize(vWP+r*t-vec3(0.,3.2,-21.)); }
`
/** Teach a standard material to use the baked light instead of a flat ambient. */
export function lit<T extends THREE.Material>(m: T): T {
  if (m.userData.lit || !(m as unknown as THREE.MeshStandardMaterial).isMeshStandardMaterial) return m; m.userData.lit = true; const before = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m)
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r); Object.assign(s.uniforms, U)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvWP=(modelMatrix*q).xyz; }')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS).replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );', 'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix ); reflectVec = normalize(mix(roomDir(reflectVec), reflectVec, roughness*roughness));'))
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
#if defined( RE_IndirectDiffuse )
{ vec3 N=inverseTransformDirection(geometryNormal,viewMatrix); vec3 B=bounced(vWP,N); irradiance=mix(irradiance,B,volumeOn);
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
vec3 R=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix); float open=dot(bounced(vWP,R)*.5+B*.5,vec3(.33)); radiance*=mix(1.,clamp(open*.8,.1,1.),volumeOn);
#endif
}
#endif`).replace('#include <opaque_fragment>', 'outgoingLight = clamp(outgoingLight, vec3(0.), vec3(24.)); if (!(dot(outgoingLight, vec3(1.)) >= 0.)) outgoingLight = vec3(0.);\n#include <opaque_fragment>')
  }
  m.customProgramCacheKey = () => key() + 'lit'; m.needsUpdate = true; return m
}
export const litTree = (o: THREE.Object3D, env: THREE.Texture | null) => o.traverse(q => { const m = (q as THREE.Mesh).material; if (m) for (const k of Array.isArray(m) ? m : [m]) { const s = k as THREE.MeshStandardMaterial; if (s.isMeshStandardMaterial && !s.userData.lit) { lit(s); s.envMap = env } } })
