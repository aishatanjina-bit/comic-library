import * as THREE from 'three'
import { LEAF, OUTSIDE, PHOTOS, metre } from '../arrival/scene'
/* The garden, as you see it with the library at your back: the path, hedges, lamps and trees of the photograph, with a line of trees where the building stood.
   It is drawn behind everything else in the hall, so it shows wherever the front doors are open. */
const FAR = 25.5, p = PHOTOS.wide, M = metre(p)
export class Garden {
  mesh: THREE.Mesh; /** The same garden where the hall stands: seen from outside, nothing of the hall shows beside the photographed front, only through its doorway. */ wall: THREE.Mesh; private u: Record<string, THREE.IUniform>; ready: Promise<void>
  constructor(url: string, small: boolean, aniso: number) {
    const L = new THREE.TextureLoader(), T = async (n: string, mips = true) => { const t = await L.loadAsync(`${url}${n}.webp?2`); t.flipY = false; t.wrapS = THREE.MirroredRepeatWrapping; t.generateMipmaps = mips; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; if (mips) t.anisotropy = Math.min(8, aniso); t.needsUpdate = true; return t }
    const u: Record<string, THREE.IUniform> = this.u = { front: { value: null }, back: { value: null }, mask: { value: null }, hedge: { value: new THREE.Vector4(...p.hedge) }, z: { value: new THREE.Vector4(...p.z) }, size: { value: new THREE.Vector2(p.w, p.h) }, c: { value: new THREE.Vector2(...p.c) }, k: { value: p.k }, unit: { value: new THREE.Vector2(M, FAR) }, t: { value: 0 }, soft: { value: 0 }, bright: { value: 1 }, expo: { value: 1 }, real: { value: 0 } }
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, glslVersion: THREE.GLSL3, uniforms: u,
      vertexShader: `out vec3 dir; uniform float real; void main(){ vec4 w=modelMatrix*vec4(position,1.); dir=w.xyz-cameraPosition; vec4 q=projectionMatrix*viewMatrix*w; gl_Position=real>.5?q:q.xyww; }`,
      fragmentShader: `precision highp float; in vec3 dir; ${OUTSIDE} uniform float soft, bright, expo; layout(location=0) out highp vec4 pc_fragColor;
#define gl_FragColor pc_fragColor
float fold(float x, float n){ x=mod(abs(x),n*2.); return x<n?x:n*2.-x; }
vec3 film(vec3 x){ // the picture is already a finished photograph: undo in advance what the film curve of the hall will do to it
  const mat3 IN=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777), OUT=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
  vec3 y=clamp(inverse(OUT)*min(x,vec3(.93)),0.,.96), A=1.-.983729*y, Bq=.0245786-.432951*y, Cq=-(.000090537+.238081*y); return max(inverse(IN)*((-Bq+sqrt(max(Bq*Bq-4.*A*Cq,0.)))/(2.*A)),0.)*.6; }
void main(){
  vec3 r=normalize(dir), v=vec3(-r.x/${M.toFixed(6)}, -r.y/${M.toFixed(6)}, r.z/${FAR.toFixed(1)}), O=vec3(-cameraPosition.x/${M.toFixed(6)}, ${(p.door.foot - p.c[1]).toFixed(1)}-cameraPosition.y/${M.toFixed(6)}, (cameraPosition.z-(${LEAF.toFixed(1)}))/${FAR.toFixed(1)});
  // the far trees stand all round; straight ahead they are a wall, further aside they bend round you
  const float f=${(FAR / M).toFixed(2)}; float th=atan(-r.x,r.z), a=min(abs(th),.6), X=(tan(a)+(abs(th)-a)*1.468)*(th<0.?-1.:1.), Y=-r.y/max(length(r.xz),1e-4)/cos(a); vec2 w=O.xy+vec2(X,Y)*f*max(1.-O.z,.25);
  vec3 col=texture(back,(c+vec2(w.x,min(w.y,k-1.)))/size,soft).rgb;
  if(r.y<0.){ vec3 G=O+v*((k-O.y)/v.y); vec2 gp=c+vec2(G.x,k)/max(G.z,.02); float in_=smoothstep(.33,.38,G.z)*smoothstep(0.,60.,min(gp.x,size.x-gp.x)); vec3 g=texture(back,gp/size,soft).rgb;
    float Zf=.5+fold(G.z,.38), Xf=305.+fold(abs(G.x)-305.,70.), Zp=.37+fold(G.z-.37,.25); vec3 lawn=texture(back,(c+vec2((G.x<0.?-Xf:Xf),k)/Zf)/size,soft).rgb, way=texture(back,(c+vec2(G.x,k)/Zp)/size,soft).rgb;
    g=mix(mix(way,lawn,smoothstep(150.,190.,abs(G.x))),g,in_); col=mix(col,g,smoothstep(-.75,.75,w.y-k)); }
  col=hedges(col,O,v); float see=1.; things(col,see,O,v,0.);
  col=pow(col,vec3(2.2)); gl_FragColor=vec4(film(min(col*bright,vec3(.93)))/expo,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` })
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false
    const w = m.clone(); w.uniforms = { ...u, real: { value: 1 } }; w.depthWrite = true; const s = new THREE.Shape([new THREE.Vector2(-70, -2), new THREE.Vector2(70, -2), new THREE.Vector2(70, 60), new THREE.Vector2(-70, 60)]), W = p.door.half * M * 1.25, H = (p.door.foot - p.door.top) * M * 1.12; s.holes.push(new THREE.Path([new THREE.Vector2(-W, -1), new THREE.Vector2(-W, H), new THREE.Vector2(W, H), new THREE.Vector2(W, -1)]))
    this.wall = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateY(Math.PI), w); this.wall.position.z = LEAF + 0.05; this.wall.renderOrder = -5; this.wall.frustumCulled = false; this.wall.visible = false
    this.ready = Promise.all([T(small ? 'wide-front-s' : 'wide-front'), T(small ? 'garden-s' : 'garden'), T('wide-mask', false)]).then(([a, b, c]) => { u.front.value = a; u.back.value = b; u.mask.value = c }) as Promise<void>; this.ready.catch(e => console.warn('garden', e))
  }
  /** `glare`: how bright the day looks from indoors; `soft`: how far out of focus. */
  update(on: boolean, cam: THREE.Vector3, time: number, glare: number, soft: number, exposure: number) { this.mesh.visible = on && !!this.u.mask.value; if (!this.mesh.visible) return; this.mesh.position.copy(cam); this.u.t.value = time; this.u.bright.value = glare; this.u.soft.value = soft; this.u.expo.value = exposure }
}
