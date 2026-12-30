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
/** A doorway on the screen, in CSS pixels. The hall behind the photograph has one too, and the photograph is always held so that the two are one. */
export interface Doorway { x: number; foot: number; top: number }
export interface Shot { d: number; s: number; ox: number; oy: number; open: number; t: number }
export const which = (aspect: number) => PHOTOS[aspect <= 0.9 ? 'tall' : 'wide']
/** How the picture fills a screen at first: the building a little below the middle, the garden round it. */
export const frame = (p: Photo, w: number, h: number) => { const s = Math.max(w / p.w, h / p.h); return { s, ox: (w - p.w * s) / 2, oy: (h - p.h * s) * 0.8 } } // as index.html paints it, before any script has come
/** The doorway where you stop to read the title. */
export const rest = (p: Photo, w: number, h: number): Doorway => { const f = h * p.rest.foot; return { x: w / 2, foot: f, top: f - (p.door.foot - p.door.top) * frame(p, w, h).s * p.rest.near } }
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
  /** Standing so that the doors of the photograph fill this doorway. */
  fit(e: Doorway, open: number, t: number): Shot { const { p } = this, D = p.door, { s } = frame(p, this.w, this.h), g = Math.max(1, (e.foot - e.top) / ((D.foot - D.top) * s)); return { d: 1 - 1 / g, s, ox: e.x - (p.c[0] + (D.x - p.c[0]) * g) * s, oy: e.foot - (p.c[1] + (D.foot - p.c[1]) * g) * s, open, t } }
  at(t: number, end: Doorway, dt: number): Shot {
    const z = this.fit(end, 0, t); if (this.done) return z
    const f = frame(this.p, this.w, this.h)
    if (this.q < 0) { this.speed += ((OPEN - this.d) * 0.1 - this.speed) * Math.min(1, dt * 0.7); this.d += this.speed * dt; return { ...z, d: this.d, ox: f.ox, oy: f.oy } }
    const q = this.q = Math.min(1, this.q + dt * this.hurry / TIME), a = q * q * q * (q * (q * 6 - 15) + 10), b = q * (1 - q) ** 4 * (1 + 3 * q), k = smooth(0, 1, q)
    this.d = this.from + (z.d - this.from) * a + this.speed * TIME * b; return { ...z, d: this.d, ox: f.ox + (z.ox - f.ox) * k, oy: f.oy + (z.oy - f.oy) * k }
  }
}

const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position=vec4(p,0.,1.); }`
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D front, back, mask, path; uniform vec3 walk, gain; uniform vec4 hedge; uniform vec2 size, c, scale, off, screen; uniform vec4 z; uniform vec4 door; uniform float k, d, t, open; out vec4 o;
vec3 B(vec2 p){ return texture(back, p/size).rgb; }
vec3 upper(vec2 p){ return texture(mask, vec2(p.x/size.x, clamp(p.y/size.y,.0005,.9995)*.5)).rgb; }
vec3 lower(vec2 p){ return texture(mask, vec2(p.x/size.x, clamp(p.y/size.y,.0005,.9995)*.5+.5)).rgb; }
// a thing standing at depth Z, seen after d steps; it slips past once it is beside you
vec2 on(vec2 q, float Z){ return c+q*max(Z-d,.001)/Z; }
const float LOW=24.; // the hedge is lower towards the steps
float TOP(float Z){ return hedge.z+LOW*(Z-hedge.w); }
// how far inside the doorway a point of the front is, in pixels of the photograph
float inside(vec2 p){ float x=abs(p.x-door.x), spring=door.w+door.y; return p.y<spring ? door.y-length(vec2(x,p.y-spring)) : min(door.y-x, door.z-p.y); }
float here(float Z){ return smoothstep(.035,.15,Z-d); }
void main(){
  vec2 s=vec2(gl_FragCoord.x, screen.y-gl_FragCoord.y), q=(s-off)/scale-c, w=c+q*(1.-d);
  vec3 house=B(w), sky=B(c+q*vec2(1.,1.)-vec2(t*.35,0.));
  float Z=d+k/max(q.y,1.), foot=k/(1.-d), X=q.x*(Z-d); vec3 ground=B(c+vec2(X/Z, k/Z));
  float e=max(1.-(1.-Z)/walk.z,.3); vec3 stone=texture(path, (vec2(770.,672.)+vec2(X*212./walk.x, 125.)/e-vec2(96.,784.))/vec2(1344.,240.)).rgb*gain*mix(1.,.86,smoothstep(walk.y,1.,Z));
  ground=mix(ground,stone,smoothstep(walk.y,walk.y+.12,Z)*smoothstep(walk.x,walk.x-5.,abs(X)));
  float air=lower(w).g*step(q.y,0.), low=smoothstep(foot-.75,foot+.75,q.y);
  vec3 col=mix(mix(house,sky,air),ground,low);
  if(hedge.y>0.){ // the two clipped hedges have a height of their own: near end, side and top
    float ax=max(abs(q.x),.01); vec3 P; float m=0.; vec2 g; float l;
    l=hedge.x/ax; P=vec3(q.x*l,q.y*l,d+l); m=smoothstep(-.8,.8,P.y-TOP(P.z))*step(P.y,k)*step(hedge.w,P.z)*smoothstep(.9,.8,P.z); g=P.xy/P.z;
    l=(hedge.z+LOW*(d-hedge.w))/max(q.y-LOW,.01); P=vec3(q.x*l,q.y*l,d+l); float m2=step(hedge.x,abs(P.x))*(1.-smoothstep(hedge.y-1.2,hedge.y+1.2,abs(P.x)))*step(hedge.w,P.z)*smoothstep(.9,.8,P.z)*step(LOW+.01,q.y); if(m2>m){m=m2;g=P.xy/P.z;}
    l=hedge.w-d; if(l>0.){ P=vec3(q*l,hedge.w); float m3=step(hedge.x,abs(P.x))*step(abs(P.x),hedge.y)*step(TOP(P.z),P.y)*step(P.y,k); if(m3>m){m=m3;g=P.xy/P.z;} }
    col=mix(col,textureLod(back,(c+g)/size,0.).rgb,m); }
  float see=1.;
  if(open>0.){ // the two leaves swing inwards on their hinges, and between them is the hall itself
    float px=(1.-d)/scale.x, way=smoothstep(-px,px,inside(w)-.4), sn=sin(open), cs=cos(open), leaf=0.; vec3 wood=vec3(0.);
    for(float e=-1.;e<2.;e+=2.){
      float X=w.x-door.x, r=(e*door.y-X)/(e*cs+q.x*sn/1300.); if(r<0.||r>door.y) continue;
      vec2 at=vec2(door.x+e*(door.y-r), c.y+q.y*(1.-d+r*sn/1300.)); float m=smoothstep(-px,px,inside(at)-.2)*smoothstep(0.,px*2.,door.y-r);
      if(m>leaf){ leaf=m; wood=B(at)*(1.-.5*sn); } }
    col=mix(col,wood,way); see=1.-way*(1.-leaf); }
  vec2 a=on(q,z.w); float m=lower(a).r*here(z.w); col=mix(col,texture(front,a/size).rgb,m);
  a=on(q,z.z); m=upper(a).b*here(z.z); col=mix(col,texture(front,a/size).rgb,m);
  a=on(q,z.y); m=upper(a).g*here(z.y); col=mix(col,texture(front,a/size).rgb,m);
  a=on(q,z.x); float up=smoothstep(size.y*.52,size.y*.12,a.y); // a light wind in the leaves
  a+=up*vec2(sin(t*.9+a.y*.011+a.x*.006)+.6*sin(t*2.3+a.x*.05+a.y*.03), .7*sin(t*1.2+a.x*.014)+.5*sin(t*2.9+a.y*.045))*.75;
  m=upper(a).r*here(z.x); col=mix(col,texture(front,a/size).rgb,m);
  o=vec4(col*see,see);
}`

export class Scene {
  private gl: WebGL2RenderingContext; private u: Record<string, WebGLUniformLocation | null> = {}
  constructor(private canvas: HTMLCanvasElement | OffscreenCanvas, private p: Photo, pics: { front: ImageBitmap; back: ImageBitmap; mask: ImageBitmap; path: ImageBitmap }) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance' }) as WebGL2RenderingContext | null; if (!gl) throw new Error('no webgl2'); this.gl = gl
    const pr = gl.createProgram()!; for (const [k, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) { const s = gl.createShader(k)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader'); gl.attachShader(pr, s) }
    gl.bindAttribLocation(pr, 0, 'p'); gl.linkProgram(pr); gl.useProgram(pr); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    for (const n of ['front', 'back', 'mask', 'path', 'walk', 'gain', 'hedge', 'size', 'c', 'scale', 'off', 'screen', 'z', 'k', 'd', 't', 'open', 'door']) this.u[n] = gl.getUniformLocation(pr, n)
    const an = gl.getExtension('EXT_texture_filter_anisotropic'), max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number; if (Math.max(pics.back.width, pics.back.height) > max) throw new Error('small textures')
    ;(['front', 'back', 'mask', 'path'] as const).forEach((n, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pics[n]); if (n !== 'mask') { gl.generateMipmap(gl.TEXTURE_2D); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8) } gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, n === 'mask' ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.uniform1i(this.u[n], i); pics[n].close() })
    gl.uniform2f(this.u.size, p.w, p.h); gl.uniform2f(this.u.c, ...p.c); gl.uniform4f(this.u.z, ...p.z); gl.uniform1f(this.u.k, p.k); gl.uniform3f(this.u.walk, p.path.half, p.path.from, p.path.per); gl.uniform3f(this.u.gain, ...p.path.gain); gl.uniform4f(this.u.hedge, ...p.hedge); gl.uniform4f(this.u.door, p.door.x, p.door.half, p.door.foot, p.door.top)
  }
  /** Nothing in front of the hall. */
  clear() { this.gl.clearColor(0, 0, 0, 0); this.gl.clear(this.gl.COLOR_BUFFER_BIT) }
  draw(s: Shot, w: number, h: number, dpr: number) {
    const gl = this.gl, W = Math.round(w * dpr), H = Math.round(h * dpr); if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H }
    gl.viewport(0, 0, W, H); gl.uniform2f(this.u.screen, W, H); gl.uniform2f(this.u.scale, s.s * dpr, s.s * dpr); gl.uniform2f(this.u.off, s.ox * dpr, s.oy * dpr); gl.uniform1f(this.u.d, s.d); gl.uniform1f(this.u.t, s.t); gl.uniform1f(this.u.open, s.open); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  dispose() { this.gl.getExtension('WEBGL_lose_context')?.loseContext() }
}

/** Where the visitor is when the photograph is asked for: in the garden, before the doors, or inside and about to come out. */
export type From = 'garden' | 'doors' | 'inside'
export type Said = { do: 'start'; canvas: OffscreenCanvas; photo: 'wide' | 'tall'; from: From; pics: string; small: boolean; w: number; h: number; dpr: number } | { do: 'size'; w: number; h: number; dpr: number } | { do: 'end'; end: Doorway | null } | { do: 'go' } | { do: 'hurry' }
  /** The way through the doors: where the doorway of the hall is now (null once it is behind you), and how far the doors are open. */ | { do: 'door'; at: Doorway | null; open: number } | { do: 'stop' }
export type Heard = { is: 'shown' } | { is: 'there' } | { is: 'failed' }
/** Runs the photograph, in a worker where the browser can, so that it stays smooth while the library is being built on the main thread. */
export function run(tell: (h: Heard) => void) {
  let scene: Scene | null = null, walk: Walk | null = null, photo = PHOTOS.wide, w = 1, h = 1, dpr = 1, end: Doorway | null = null, raf = 0, was = 0, clock = 0, off = false, slow = 0, shown = false, told = false, go = false, hurry = false, from: From = 'garden', door: { at: Doorway | null; open: number } | null = null
  const tick = (now: number) => {
    if (off || !scene || !walk) return; raf = requestAnimationFrame(tick); const gap = was ? (now - was) / 1000 : 0, dt = Math.min(0.1, gap); was = now; clock += dt // a hidden tab does not walk on
    slow = gap > 0.03 && gap < 0.5 ? slow + 1 : Math.max(0, slow - 1); if (slow > 24 && dpr > 0.75) { dpr = Math.max(0.75, dpr * 0.8); slow = 0 }
    if (door) { if (door.at) scene.draw(walk.fit(door.at, door.open, clock), w, h, dpr); else scene.clear() }
    else if (from === 'inside') scene.clear()
    else { if (go) walk.go(); if (hurry) walk.hurry = 5; scene.draw(walk.at(clock, end ?? rest(photo, w, h), dt), w, h, dpr); if (walk.done && !told) { told = true; tell({ is: 'there' }) } }
    if (!shown) { shown = true; tell({ is: 'shown' }) }
  }
  return async (m: Said) => {
    if (m.do === 'size') { ({ w, h, dpr } = m); walk?.resize(w, h) } else if (m.do === 'end') { end = m.end; if (door?.at && end && !door.open) door = { at: end, open: 0 } } else if (m.do === 'go') go = true; else if (m.do === 'hurry') hurry = true; else if (m.do === 'door') door = m; else if (m.do === 'stop') { off = true; cancelAnimationFrame(raf); scene?.dispose(); scene = null }
    else try {
      ({ w, h, dpr, from } = m); photo = PHOTOS[m.photo]; const pic = async (n: string) => { const r = await fetch(`${m.pics}${n}.webp?2`) /* a new number when the pictures change, for browsers that keep the old ones */; if (!r.ok) throw new Error(n); return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) }, s = m.small ? '-s' : ''
      const [front, back, mask, path] = await Promise.all([pic(m.photo + '-front' + s), pic(m.photo + '-back' + s), pic(m.photo + '-mask'), pic('path')]); if (off) return; scene = new Scene(m.canvas, photo, { front, back, mask, path }); walk = new Walk(photo, w, h, from !== 'garden'); raf = requestAnimationFrame(tick)
    } catch (e) { console.warn('arrival', e); if (!off) tell({ is: 'failed' }) }
  }
}
