/**
 * Walking up to the library, made from one photograph of it.
 * The photograph is laid back out in depth: the front of the building stands on a wall, the path and lawn lie on the ground, the trees, lamps, benches
 * and sign stand where their feet touch it, and the sky is far away. Moving the eye forward then shifts each of them as it would in the garden itself.
 * Lengths are in pixels of the photograph; depth is measured from the camera, with the front of the building at 1.
 */
export interface Photo { name: 'wide' | 'tall'; w: number; h: number; /** Where the eye looks. */ c: [number, number]; /** The foot of the building, below the eye. */ k: number; /** Depth of trees, sign, benches, lamps. */ z: [number, number, number, number]
  /** Half the width of the path; the depth from which its stones come from the nearer photograph; how one photograph's depth counts in the other; and its light. */ path: { half: number; from: number; per: number; gain: [number, number, number] }; /** The hedges beside the path: inner side, outer side, top, near end. */ hedge: [number, number, number, number]
  /** The doors: middle, half their width, foot, top of the arch. */ door: { x: number; half: number; foot: number; top: number }
  /** Where you stop to read the title: how much nearer than the photographer stood, and how far down the screen the doors then stand. */ rest: { near: number; foot: number } }
export const PHOTOS: Record<'wide' | 'tall', Photo> = {
  wide: { name: 'wide', w: 1536, h: 1024, c: [773, 648], k: 120, z: [0.5, 0.496, 0.64, 0.805], path: { half: 155, from: 0.7, per: 0.514, gain: [1.15, 1.17, 1.16] }, hedge: [199, 231, 90, 0.383], door: { x: 774, half: 53, foot: 718, top: 517.5 }, rest: { near: 1.36, foot: 0.665 } },
  tall: { name: 'tall', w: 1024, h: 1536, c: [515, 973], k: 149, z: [0.5, 0.584, 0.72, 0.9], path: { half: 146, from: 0.66, per: 0.588, gain: [1.11, 1.1, 1.08] }, hedge: [0, 0, 0, 0], door: { x: 513, half: 66, foot: 1058, top: 824 }, rest: { near: 1.5, foot: 0.62 } },
}
export const which = (aspect: number) => PHOTOS[aspect <= 0.9 ? 'tall' : 'wide']
/** Height of the front doorway in metres, and where its doors hang: the measure that ties the photograph to the hall. */
export const ARCH = 5.2, LEAF = -0.3
/** Vertical field of view before the doors. */
export const lens = (aspect: number) => aspect < 0.8 ? 62 : 48
/** Metres in one pixel of the front of the building. */
export const metre = (p: Photo) => ARCH / (p.door.foot - p.door.top)
/** How the picture fills a screen at first: the building a little below the middle, the garden round it. */
export const frame = (p: Photo, w: number, h: number) => { const s = Math.max(w / p.w, h / p.h); return { s, ox: (w - p.w * s) / 2, oy: (h - p.h * s) * 0.8 } } // as index.html paints it, before any script has come
/** A place to stand, in the metres of the hall: the doors are at z = LEAF, the garden is towards +z, and yaw 0 looks at the library. */
export interface Eye { x: number; y: number; z: number; yaw: number; pitch: number }
/** Where you stop to read the title. */
export const rest = (aspect: number): Eye => { const p = which(aspect), m = metre(p), f = 0.5 / Math.tan(lens(aspect) * Math.PI / 360), far = f / frame(p, aspect, 1).s * m / p.rest.near, y = (p.door.foot - p.c[1]) * m; return { x: 0, y, z: far + LEAF, yaw: 0, pitch: Math.atan((p.rest.foot - 0.5) / f) - Math.atan(y / far) } }
/** One picture: the eye in the space of the photograph (pixels, pixels, depth), where on the screen it looks straight ahead, and how far the doors are open (radians, inwards; negative is outwards). */
export interface Shot { o: [number, number, number]; cx: number; cy: number; f: number; yaw: number; pitch: number; far: number; open: number; t: number }
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const OPEN = 0.05, TIME = 7
/** The walk: hardly moving while the library is made ready behind the doors, then up the path at an even pace, and a stop before the steps. */
export class Walk {
  private d = 0; private from = 0; private speed = 0; private q = -1
  constructor(private p: Photo, private w: number, private h: number, there: boolean) { if (there) this.q = 1 }
  resize(w: number, h: number) { this.w = w; this.h = h }
  go() { if (this.q < 0) { this.q = 0; this.from = this.d } }
  hurry = 1
  get done() { return this.q >= 1 }
  /** Seen from any place in or before the hall. */
  from3(e: Eye, open: number, t: number): Shot { const { p, w, h } = this, m = metre(p), f = h / 2 / Math.tan(lens(w / h) * Math.PI / 360), far = f / frame(p, w, h).s * m; return { o: [e.x / m + p.door.x - p.c[0], (p.door.foot - p.c[1]) - e.y / m, 1 - (e.z - LEAF) / far], cx: w / 2, cy: h / 2, f, yaw: e.yaw, pitch: e.pitch, far, open, t } }
  at(t: number, dt: number): Shot {
    const { p, w, h } = this, z = this.from3(rest(w / h), 0, t); if (this.done) return z
    const f = frame(p, w, h), cx = f.ox + p.c[0] * f.s, cy = f.oy + p.c[1] * f.s
    if (this.q < 0) { this.speed += ((OPEN - this.d) * 0.1 - this.speed) * Math.min(1, dt * 0.7); this.d += this.speed * dt; return { ...z, o: [0, 0, this.d], cx, cy, pitch: 0 } }
    const q = this.q = Math.min(1, this.q + dt * this.hurry / TIME), a = q * q * q * (q * (q * 6 - 15) + 10), b = q * (1 - q) ** 4 * (1 + 3 * q), k = smooth(0, 1, q)
    this.d = this.from + (z.o[2] - this.from) * a + this.speed * TIME * b; return { ...z, o: [z.o[0] * k, z.o[1] * k, this.d], cx: cx + (z.cx - cx) * k, cy: cy + (z.cy - cy) * k, pitch: z.pitch * k }
  }
}

/** What stands outside, for a ray from O along v. x and y are pixels of the photograph (y down), z its depth. The hall draws the garden with the same words (src/three/garden.ts). */
export const OUTSIDE = `
uniform sampler2D front, back, mask; uniform vec4 hedge, z; uniform vec2 size, c; uniform float k, t;
vec3 upper(vec2 p){ return texture(mask, vec2(p.x/size.x, clamp(p.y/size.y,.0005,.9995)*.5)).rgb; }
vec3 lower(vec2 p){ return texture(mask, vec2(p.x/size.x, clamp(p.y/size.y,.0005,.9995)*.5+.5)).rgb; }
const float LOW=24.; // the hedge is lower towards the end of the path
float TOP(float Z){ return hedge.z+LOW*(Z-hedge.w); }
/** The two clipped hedges have a height of their own: near end, side and top. */
vec3 hedges(vec3 col, vec3 O, vec3 v){
  if(hedge.y<=0.) return col; float m=0., l; vec2 g=vec2(0.); vec3 P; float s=v.x<0.?-1.:1.;
  l=(s*hedge.x-O.x)/(abs(v.x)<1e-5?s*1e-5:v.x); P=O+v*l; if(l>0.&&P.z>hedge.w){ m=smoothstep(-.8,.8,P.y-TOP(P.z))*step(P.y,k)*smoothstep(.9,.8,P.z); g=P.xy/P.z; }
  float den=v.y-LOW*v.z; l=(hedge.z+LOW*(O.z-hedge.w)-O.y)/(abs(den)<1e-5?1e-5:den); P=O+v*l; if(l>0.&&v.y>0.&&P.z>hedge.w){ float n=step(hedge.x,abs(P.x))*(1.-smoothstep(hedge.y-1.2,hedge.y+1.2,abs(P.x)))*smoothstep(.9,.8,P.z); if(n>m){m=n;g=P.xy/P.z;} }
  if(v.z>0.&&O.z<hedge.w){ l=(hedge.w-O.z)/v.z; P=O+v*l; float n=step(hedge.x,abs(P.x))*step(abs(P.x),hedge.y)*step(TOP(P.z),P.y)*step(P.y,k); if(n>m){m=n;g=P.xy/P.z;} }
  return mix(col,textureLod(back,(c+g)/size,0.).rgb,m); }
uniform vec2 unit; // metres in a pixel, metres in a step of depth
/** 1 looking straight along the path, 0 across it: things are flat, and are not shown edge on. */
float facing(vec3 v){ vec3 m=v*vec3(unit.x,unit.x,unit.y); return m.z/length(m.xz); }
/** A thing standing at depth Z; it slips past once it is beside you. */
vec2 on(vec3 O, vec3 v, float Z, out float h){ vec2 a=c+(O.xy+v.xy*((Z-O.z)/max(v.z,1e-6)))/Z; h=smoothstep(.035,.15,Z-O.z)*smoothstep(.58,.72,facing(v))*step(0.,a.x)*step(a.x,size.x); return a; }
void lay(inout vec3 col, inout float see, vec2 a, float m){ col=mix(col,texture(front,a/size).rgb,m); see=max(see,m); }
void things(inout vec3 col, inout float see, vec3 O, vec3 v, float sign_){
  float h; vec2 a=on(O,v,z.w,h); lay(col,see,a,lower(a).r*h);
  a=on(O,v,z.z,h); lay(col,see,a,upper(a).b*h);
  a=on(O,v,z.y,h); lay(col,see,a,upper(a).g*h*sign_);
  a=on(O,v,z.x,h); h*=mix(smoothstep(0.,110.,a.y),1.,sign_); float up=smoothstep(size.y*.52,size.y*.12,a.y); // a light wind in the leaves
  a+=up*vec2(sin(t*.9+a.y*.011+a.x*.006)+.6*sin(t*2.3+a.x*.05+a.y*.03), .7*sin(t*1.2+a.x*.014)+.5*sin(t*2.9+a.y*.045))*.75;
  lay(col,see,a,upper(a).r*h); }
`
const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position=vec4(p,0.,1.); }`
const FRAG = `#version 300 es
precision highp float;
${OUTSIDE}
uniform sampler2D path; uniform vec3 walk, gain; uniform vec4 door; uniform vec3 O; uniform vec4 cam; uniform vec2 turn, screen; uniform float open, mpp, far; out vec4 o;
vec3 B(vec2 p){ return texture(back, p/size).rgb; }
// how far inside the doorway a point of the front is, in pixels of the photograph
float inside(vec2 p){ float x=abs(p.x-door.x), spring=door.w+door.y; return p.y<spring ? door.y-length(vec2(x,p.y-spring)) : min(door.y-x, door.z-p.y); }
void main(){
  vec2 s=vec2(gl_FragCoord.x, screen.y-gl_FragCoord.y); vec3 r=vec3((s-cam.xy)/cam.z*vec2(1.,-1.),-1.); // where this point of the screen looks
  float cp=cos(turn.y), sp=sin(turn.y), cy=cos(turn.x), sy=sin(turn.x); r=vec3(r.x, r.y*cp-r.z*sp, r.y*sp+r.z*cp); r=vec3(r.x*cy+r.z*sy, r.y, -r.x*sy+r.z*cy);
  vec3 v=vec3(r.x/mpp, -r.y/mpp, -r.z/far); if(v.z<.0006){ o=vec4(0.); return; } // nothing of the building that way
  float T=(1.-O.z)/v.z; vec3 F=O+v*T; vec2 w=c+F.xy, q=v.xy/v.z;
  vec3 house=B(w), sky=B(c+q-vec2(t*.35,0.)); vec3 G=O+v*((k-O.y)/max(v.y,1e-4)); float Z=max(G.z,.02); vec2 gp=c+vec2(G.x,k)/Z; vec3 ground=B(gp);
  float e=max(1.-(1.-Z)/walk.z,.3); vec3 stone=texture(path, (vec2(770.,672.)+vec2(G.x*212./walk.x, 125.)/e-vec2(96.,784.))/vec2(1344.,240.)).rgb*gain*mix(1.,.86,smoothstep(walk.y,1.,Z));
  ground=mix(ground,stone,smoothstep(walk.y,walk.y+.12,Z)*smoothstep(walk.x,walk.x-5.,abs(G.x)));
  float air=lower(w).g*step(q.y,0.), low=smoothstep(-.75,.75,F.y-k), turned=smoothstep(.02,.1,abs(sin(turn.x)));
  vec3 col=mix(mix(house,sky,air),ground,low); col=hedges(col,O,v);
  float ex=mix(min(w.x,size.x-w.x),min(gp.x,size.x-gp.x),low), see=mix(1.,smoothstep(0.,mix(46.,420.,air*(1.-low)),ex-14.)*mix(1.,smoothstep(.32,.36,Z),low)*smoothstep(.1,.42,facing(v)),turned); // where the photograph ends the garden goes on
  if(open!=0.){ // the two leaves on their hinges, and between them the hall itself
    float px=(1.-O.z)*far/(mpp*cam.z), way=smoothstep(-px,px,inside(w)-.4), sn=sin(open), cs=cos(open), kp=mpp/far, leaf=0., shut=px*3.*(1.-smoothstep(.0,.05,abs(open))); vec3 wood=vec3(0.); // shut, the leaves meet without a gap
    for(float i=-1.;i<2.;i+=2.){
      float X=door.x-c.x+i*door.y-O.x, N=1.-O.z, det=-v.x*kp*sn-i*cs*v.z, tt=(-X*kp*sn-i*cs*N)/det, rr=(v.x*N-v.z*X)/det; if(tt<=0.||rr<0.||rr>door.y+shut) continue;
      vec2 a=vec2(door.x+i*(door.y-rr), c.y+O.y+v.y*tt); float m=smoothstep(-px,px,inside(a)-.2)*smoothstep(0.,px*2.,door.y+shut-rr);
      if(m>leaf){ leaf=m; wood=B(a)*(1.-(open>0.?.5:.38)*abs(sn)); } }
    if(open>0.){ col=mix(col,wood,way); see=min(see,1.-way*(1.-leaf)); }
    else { see=min(see,1.-way); col=mix(col,wood,leaf); see=max(see,leaf); } }
  things(col,see,O,v,1.);
  o=vec4(col*see,see);
}`

export class Scene {
  private gl: WebGL2RenderingContext; private u: Record<string, WebGLUniformLocation | null> = {}
  constructor(private canvas: HTMLCanvasElement | OffscreenCanvas, private p: Photo, pics: { front: ImageBitmap; back: ImageBitmap; mask: ImageBitmap; path: ImageBitmap }) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance' }) as WebGL2RenderingContext | null; if (!gl) throw new Error('no webgl2'); this.gl = gl
    const pr = gl.createProgram()!; for (const [k, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) { const s = gl.createShader(k)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader'); gl.attachShader(pr, s) }
    gl.bindAttribLocation(pr, 0, 'p'); gl.linkProgram(pr); gl.useProgram(pr); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    for (const n of ['front', 'back', 'mask', 'path', 'walk', 'gain', 'hedge', 'size', 'c', 'cam', 'turn', 'O', 'mpp', 'far', 'unit', 'screen', 'z', 'k', 't', 'open', 'door']) this.u[n] = gl.getUniformLocation(pr, n)
    const an = gl.getExtension('EXT_texture_filter_anisotropic'), max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number; if (Math.max(pics.back.width, pics.back.height) > max) throw new Error('small textures')
    ;(['front', 'back', 'mask', 'path'] as const).forEach((n, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pics[n]); if (n !== 'mask') { gl.generateMipmap(gl.TEXTURE_2D); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8) } gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, n === 'mask' ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.uniform1i(this.u[n], i); pics[n].close() })
    gl.uniform2f(this.u.size, p.w, p.h); gl.uniform1f(this.u.mpp, metre(p)); gl.uniform2f(this.u.c, ...p.c); gl.uniform4f(this.u.z, ...p.z); gl.uniform1f(this.u.k, p.k); gl.uniform3f(this.u.walk, p.path.half, p.path.from, p.path.per); gl.uniform3f(this.u.gain, ...p.path.gain); gl.uniform4f(this.u.hedge, ...p.hedge); gl.uniform4f(this.u.door, p.door.x, p.door.half, p.door.foot, p.door.top)
  }
  /** Nothing in front of the hall. */
  clear() { this.gl.clearColor(0, 0, 0, 0); this.gl.clear(this.gl.COLOR_BUFFER_BIT) }
  draw(s: Shot, w: number, h: number, dpr: number) {
    const gl = this.gl, W = Math.round(w * dpr), H = Math.round(h * dpr); if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H }
    gl.viewport(0, 0, W, H); gl.uniform2f(this.u.screen, W, H); gl.uniform4f(this.u.cam, s.cx * dpr, s.cy * dpr, s.f * dpr, 0); gl.uniform2f(this.u.turn, s.yaw, s.pitch); gl.uniform3f(this.u.O, ...s.o); gl.uniform1f(this.u.far, s.far); gl.uniform2f(this.u.unit, metre(this.p), s.far); gl.uniform1f(this.u.t, s.t); gl.uniform1f(this.u.open, s.open); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  dispose() { this.gl.getExtension('WEBGL_lose_context')?.loseContext() }
}

/** Where the visitor is when the photograph is asked for: in the garden, before the doors, or inside and about to come out. */
export type From = 'garden' | 'doors' | 'inside'
export type Said = { do: 'start'; canvas: OffscreenCanvas; photo: 'wide' | 'tall'; from: From; pics: string; small: boolean; w: number; h: number; dpr: number } | { do: 'size'; w: number; h: number; dpr: number } | { do: 'go' } | { do: 'hurry' }
  /** On the way through the doors: where the eye of the hall is now (null once you are inside), and how far the doors are open. */ | { do: 'eye'; at: Eye | null; open: number } | { do: 'stop' }
export type Heard = { is: 'shown' } | { is: 'there' } | { is: 'failed' } | /** The graphics card has dropped the picture. */ { is: 'lost' }
/** Runs the photograph, in a worker where the browser can, so that it stays smooth while the library is being built on the main thread. */
export function run(tell: (h: Heard) => void) {
  let scene: Scene | null = null, walk: Walk | null = null, photo = PHOTOS.wide, w = 1, h = 1, dpr = 1, raf = 0, was = 0, clock = 0, off = false, slow = 0, shown = false, told = false, go = false, hurry = false, from: From = 'garden', eye: { at: Eye | null; open: number } | null = null
  const tick = (now: number) => {
    if (off || !scene || !walk) return
    if (eye ? !eye.at : from === 'inside') { raf = was = slow = 0; scene.clear(); if (!shown) { shown = true; tell({ is: 'shown' }) } return } // the visitor is inside: ready at once, and no work until then
    raf = requestAnimationFrame(tick); const gap = was ? (now - was) / 1000 : 0, dt = Math.min(0.1, gap); was = now; clock += dt // a hidden tab does not walk on
    slow = gap > 0.03 && gap < 0.5 ? slow + 1 : Math.max(0, slow - 1); if (slow > 24 && dpr > 0.75) { dpr = Math.max(0.75, dpr * 0.8); slow = 0 }
    if (eye?.at) scene.draw(walk.from3(eye.at, eye.open, clock), w, h, dpr)
    else { if (go) walk.go(); if (hurry) walk.hurry = 5; scene.draw(walk.at(clock, dt), w, h, dpr); if (walk.done && !told) { told = true; tell({ is: 'there' }) } }
    if (!shown) { shown = true; tell({ is: 'shown' }) }
  }
  return async (m: Said) => {
    if (m.do === 'size') { ({ w, h, dpr } = m); walk?.resize(w, h); if (eye?.at && !eye.open) eye = { at: rest(w / h), open: 0 } } else if (m.do === 'go') go = true; else if (m.do === 'hurry') hurry = true; else if (m.do === 'eye') { eye = m; if (!raf && m.at && scene) raf = requestAnimationFrame(tick) } else if (m.do === 'stop') { off = true; cancelAnimationFrame(raf); scene?.dispose(); scene = null }
    else try {
      ({ w, h, dpr, from } = m); photo = PHOTOS[m.photo]; const pic = async (n: string) => { const r = await fetch(`${m.pics}${n}.webp?2`) /* a new number when the pictures change, for browsers that keep the old ones */; if (!r.ok) throw new Error(n); return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) }, s = m.small ? '-s' : ''
      const [front, back, mask, path] = await Promise.all([pic(m.photo + '-front' + s), pic(m.photo + '-back' + s), pic(m.photo + '-mask'), pic('path')]); if (off) return; m.canvas.addEventListener('webglcontextlost', () => { if (!off) tell({ is: 'lost' }) }); scene = new Scene(m.canvas, photo, { front, back, mask, path }); walk = new Walk(photo, w, h, from !== 'garden'); raf = requestAnimationFrame(tick)
    } catch (e) { console.warn('arrival', e); if (!off) tell({ is: 'failed' }) }
  }
}
