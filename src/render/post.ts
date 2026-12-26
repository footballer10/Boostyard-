import * as THREE from 'three';
import { access } from './palette';
import type { Quality } from '../game/types.ts';

// Finishing pass: the scene is drawn once into a high-range picture (with hardware edge smoothing on medium and up),
// a small blurred copy gives the glow, and one last full-screen step does everything else: glow, tone curve, colour
// grade, vignette, speed feel, goal flash and dithering. Low uses a cheap edge-smoothing filter and no glow.
const CFG = { low: { msaa: 0, levels: 0 }, medium: { msaa: 2, levels: 4 }, high: { msaa: 4, levels: 5 }, ultra: { msaa: 4, levels: 6 } } as const;
interface Grade { exposure: number; contrast: number; saturation: number; lift: number[]; gain: number[]; bloom: number; vignette: number }
const VS = 'varying vec2 u; void main(){ u=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';

export class Post {
  private rt: THREE.WebGLRenderTarget; private chain: THREE.WebGLRenderTarget[] = []; private quad: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private qs = new THREE.Scene(); private cam = new THREE.Camera();
  private down: THREE.ShaderMaterial; private up: THREE.ShaderMaterial; private final: THREE.ShaderMaterial; private w = 1; private h = 1; private flashV = 0; private speedV = 0; private speedT = 0; private time = 0;
  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, public camera: THREE.Camera, private quality: Quality) {
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const base = { depthTest: false, depthWrite: false, vertexShader: VS, blending: THREE.NoBlending } as const;
    this.down = new THREE.ShaderMaterial({ ...base, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, fragmentShader: `uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 u;
      vec3 s(vec2 o){ return min(texture2D(t,u+o*px).rgb,vec3(24.)); } float w(vec3 c){ return 1./(1.+max(c.r,max(c.g,c.b))); }
      void main(){ vec3 a=s(vec2(-1,-1)),b=s(vec2(1,-1)),c=s(vec2(-1,1)),d=s(vec2(1,1)),e=s(vec2(0)); vec3 r;
        if(first>.5){ float wa=w(a),wb=w(b),wc=w(c),wd=w(d),we=w(e)*2.; r=(a*wa+b*wb+c*wc+d*wd+e*we)/(wa+wb+wc+wd+we); float m=max(r.r,max(r.g,r.b)); float k=clamp((m-.85)/1.1,0.,1.); r*=k*k*(3.-2.*k)*.92+.012; }
        else r=(a+b+c+d)*.19+e*.24; gl_FragColor=vec4(r,1.); }` });
    this.up = new THREE.ShaderMaterial({ ...base, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, fragmentShader: `uniform sampler2D t; uniform vec2 px; uniform float k; varying vec2 u; vec3 s(float x,float y){ return texture2D(t,u+vec2(x,y)*px).rgb; }
      void main(){ vec3 c=s(0.,0.)*4.+(s(-1.,0.)+s(1.,0.)+s(0.,-1.)+s(0.,1.))*2.+s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.); gl_FragColor=vec4(c/16.*k,1.); }` });
    this.final = new THREE.ShaderMaterial({ ...base, defines: { BLOOM: 1, FXAA: 0 }, uniforms: { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, g0: { value: new THREE.Vector4(1, 1, 1, 0) }, lift: { value: new THREE.Vector3() }, gain: { value: new THREE.Vector3(1, 1, 1) }, vig: { value: 0.25 }, fl: { value: 0 }, sp: { value: 0 }, tm: { value: 0 } },
      fragmentShader: `uniform sampler2D t,b; uniform vec2 px; uniform vec4 g0; uniform vec3 lift,gain; uniform float vig,fl,sp,tm; varying vec2 u;
      // Keeps strong colours strong: most of the curve works on brightness, a little per channel so highlights roll to white.
      vec3 curve(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      vec3 tone(vec3 c){ c*=.78; vec3 a=curve(c); float m=max(c.r,max(c.g,c.b))+1e-5; float q=curve(vec3(m)).r; vec3 h=c/m; h=mix(h,vec3(1.),smoothstep(1.2,7.,m)*.75); return mix(a,h*q,.62); }
      float lm(vec3 c){ return dot(min(c,vec3(1.5)),vec3(.3,.6,.1)); }
      vec3 get(vec2 q){ return texture2D(t,q).rgb; }
      vec3 smp(vec2 q){
      #if FXAA
        vec3 m=get(q); float M=lm(m),N=lm(get(q+vec2(0.,px.y))),S=lm(get(q-vec2(0.,px.y))),E=lm(get(q+vec2(px.x,0.))),W=lm(get(q-vec2(px.x,0.))); float mn=min(M,min(min(N,S),min(E,W))),mx=max(M,max(max(N,S),max(E,W))); if(mx-mn<max(.04,mx*.12)) return m;
        vec2 d=vec2(-((N+N)-(S+S)),(E+E)-(W+W)); d=vec2(-(N-S),(E-W)); float l=max(abs(d.x),abs(d.y))+1e-4; d=clamp(d/l,-1.,1.)*px; return (get(q+d*.33)+get(q-d*.33)+get(q+d*.9)+get(q-d*.9))*.2+m*.2;
      #else
        return get(q);
      #endif
      }
      void main(){ vec2 c=u-.5; float r2=dot(c,c); vec3 col;
        if(sp>.02){ float k=sp*smoothstep(.06,.5,r2)*.05; vec2 d=c*k; col=get(u)*.28; col+=get(u-d*.35)*.24+get(u-d*.7)*.2+get(u-d)*.16+get(u-d*1.35)*.12; col.r=mix(col.r,get(u-d*.5).r,.5); col.b=mix(col.b,get(u+d*.3).b,.4); } else col=smp(u);
      #if BLOOM
        col+=texture2D(b,u).rgb*g0.w;
      #endif
        col=min(col,vec3(60.)); col*=g0.x*(1.+fl*1.6); col+=fl*vec3(.55,.52,.48);
        col*=1.-vig*smoothstep(.10,.62,r2*(1.+sp*.25)); col=tone(max(col,0.));
        col=pow(col,vec3(1./2.2)); col=mix(vec3(.5),col,g0.y)-(g0.y-1.)*.06; col=max(col*gain+lift*(1.-col),0.); float L=dot(col,vec3(.299,.587,.114)); col=mix(vec3(L),col,g0.z);
        float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); gl_FragColor=vec4(col+(n-.5)/255.,1.); }` });
    this.quad = new THREE.Mesh(geo, this.final); this.quad.frustumCulled = false; this.qs.add(this.quad); this.rt = new THREE.WebGLRenderTarget(1, 1); const s = renderer.getDrawingBufferSize(new THREE.Vector2()); this.w = Math.max(1, s.x); this.h = Math.max(1, s.y); this.build();
  }
  private build() {
    const c = CFG[this.quality]; this.rt.dispose(); this.chain.forEach((r) => r.dispose()); this.chain = [];
    this.rt = new THREE.WebGLRenderTarget(this.w, this.h, { type: THREE.HalfFloatType, samples: c.msaa, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    // glow works from at most 540 lines whatever the screen, so its cost stays fixed on sharp displays
    const k = Math.min(0.5, 540 / this.h); let w = this.w * k, h = this.h * k; for (let i = 0; i < c.levels; i++) { this.chain.push(new THREE.WebGLRenderTarget(Math.max(2, Math.round(w)), Math.max(2, Math.round(h)), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })); w /= 2; h /= 2; }
    this.final.defines.BLOOM = c.levels ? 1 : 0; this.final.defines.FXAA = c.msaa ? 0 : 1; this.final.needsUpdate = true;
  }
  get target() { return this.rt; }
  setSize(w: number, h: number, pixelRatio: number) { const a = Math.max(1, Math.round(w * pixelRatio)), b = Math.max(1, Math.round(h * pixelRatio)); if (a === this.w && b === this.h) return; this.w = a; this.h = b; this.build(); }
  setQuality(q: Quality) { if (q === this.quality) return; this.quality = q; this.build(); }
  flash(strength: number) { this.flashV = Math.max(this.flashV, access.calm ? strength * 0.1 : strength); }
  speed(v: number) { this.speedT = Math.min(1, Math.max(0, v)); }
  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.renderer.setRenderTarget(to); this.renderer.render(this.qs, this.cam); }
  render(dt: number) {
    const r = this.renderer, f = this.final.uniforms, g = this.scene.userData.grade as Grade | undefined; this.time += dt;
    this.flashV *= Math.exp(-dt * 6); if (this.flashV < 0.002) this.flashV = 0; this.speedV += (this.speedT - this.speedV) * Math.min(1, dt * 5);
    r.setRenderTarget(this.rt); r.render(this.scene, this.camera); const auto = r.autoClear, sh = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false;
    let src: THREE.WebGLRenderTarget = this.rt;
    for (let i = 0; i < this.chain.length; i++) { const u = this.down.uniforms; u.t.value = src.texture; u.first.value = i === 0 ? 1 : 0; (u.px.value as THREE.Vector2).set(1 / src.width, 1 / src.height); this.pass(this.down, this.chain[i]); src = this.chain[i]; }
    for (let i = this.chain.length - 1; i > 0; i--) { const u = this.up.uniforms, s = this.chain[i]; u.t.value = s.texture; u.k.value = 0.86; (u.px.value as THREE.Vector2).set(1 / s.width, 1 / s.height); this.pass(this.up, this.chain[i - 1]); }
    f.t.value = this.rt.texture; f.b.value = this.chain[0]?.texture ?? null; (f.px.value as THREE.Vector2).set(1 / this.w, 1 / this.h); f.fl.value = this.flashV; f.sp.value = this.speedV; f.tm.value = this.time;
    if (g) { (f.g0.value as THREE.Vector4).set(g.exposure, g.contrast, g.saturation, g.bloom * 0.55); (f.lift.value as THREE.Vector3).fromArray(g.lift); (f.gain.value as THREE.Vector3).fromArray(g.gain); f.vig.value = g.vignette; }
    this.pass(this.final, null); r.autoClear = auto; r.shadowMap.autoUpdate = sh;
  }
  dispose() { this.rt.dispose(); this.chain.forEach((c) => c.dispose()); this.down.dispose(); this.up.dispose(); this.final.dispose(); this.quad.geometry.dispose(); }
}
