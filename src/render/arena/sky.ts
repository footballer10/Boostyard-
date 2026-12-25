import * as THREE from 'three';
import type { ArenaId } from '../../game/types.ts';
import { BLUE, ORANGE, type Theme } from './themes.ts';
import { dirOf, type Shared } from './shell.ts';
import { NOISE_GLSL, col, vec } from './util.ts';

const c3 = (h: string) => { const c = col(h); return `vec3(${c.map((x) => x.toFixed(4)).join(',')})`; };
// Each sky returns linear colour for a direction. Painted once into a cube picture when the arena loads.
const SKY: Record<ArenaId, string> = {
  sunset: `
  vec3 sky(vec3 d){
    float e=max(d.y,0.), t=toSun(d), sd=max(dot(d,uSun),0.);
    vec3 warm=mix(${c3('#ffb04a')},mix(${c3('#ff6d4a')},mix(${c3('#c8407c')},mix(${c3('#5a3aa0')},${c3('#1b2468')},smoothstep(.42,.95,e)),smoothstep(.20,.46,e)),smoothstep(.09,.24,e)),smoothstep(0.,.11,e));
    vec3 cool=mix(${c3('#e8808a')},mix(${c3('#a858a4')},mix(${c3('#4c4aa8')},${c3('#182058')},smoothstep(.36,.9,e)),smoothstep(.12,.40,e)),smoothstep(0.,.15,e));
    vec3 c=mix(cool,warm,smoothstep(.15,.95,t));
    c+=${c3('#ffb050')}*(pow(sd,6.)*.30+pow(sd,40.)*.55);
    // high streaks
    vec2 p=d.xz/(e+.14); vec2 q=rot(p,.5)*vec2(.55,1.9); float w=fbm2(q*.6+4.); float f=fbm2(q+w*1.5), g=fbm2(q+w*1.5+rot(uSun.xz,.5)*.22);
    float m=smoothstep(.50,.74,f)*smoothstep(.03,.16,e); float li=clamp(.5+(f-g)*3.6,0.,1.);
    vec3 cl=mix(mix(${c3('#5c3c86')},${c3('#a04a80')},t),mix(${c3('#ff9a8c')},${c3('#ffd28a')},t),li); c=mix(c,cl*(1.+.6*pow(sd,8.)),m*.85);
    // heaped clouds along the horizon
    vec3 b=vec3(d.x,d.y*1.9,d.z)*5.2; float top=.10+.15*n3(vec3(d.x,0.,d.z)*2.6+7.); float puff=fbm3(b+3.), puf2=fbm3(b+3.+uSun*vec3(.35,.55,.35)); float k=puff*1.15-smoothstep(-.02,top*2.1,e)*.70;
    float m2=smoothstep(.20,.255,k)*smoothstep(.0,.025,d.y+.01); float l2=clamp(.42+(puff-puf2)*3.6+e*1.2,0.,1.);
    vec3 cb=mix(mix(${c3('#6a4a90')},${c3('#b0567c')},t),mix(${c3('#ffa694')},${c3('#ffd890')},t),l2); c=mix(c,cb,m2*.88*smoothstep(.0,.08,e+.03));
    float s2=acos(clamp(dot(d,uSun),-1.,1.)); c=mix(c,vec3(2.,1.55,.85),(1.-smoothstep(.050,.054,s2))*(1.-m2*.6)); c+=${c3('#ff9a40')}*exp(-s2*9.)*.7;
    return c; }`,
  neon: `
  vec3 sky(vec3 d){
    float e=max(d.y,0.); float az=atan(d.x,-d.z);
    vec3 glow=mix(${c3('#c02aa8')},${c3('#2456e0')},.5+.5*sin(az*2.+.6)); glow=mix(glow,${c3('#1cc0d8')},.35*smoothstep(.4,1.,sin(az*3.+2.)));
    vec3 c=mix(glow*.62,mix(${c3('#2a1670')},${c3('#070a22')},smoothstep(.18,.75,e)),smoothstep(0.,.32,e));
    vec2 p=d.xz/(e+.22); float w=fbm2(p*.8+2.); float f=fbm2(p*1.3+w*1.8); float m=smoothstep(.36,.72,f);
    vec3 cl=mix(${c3('#0c0c2a')},glow*.75+${c3('#2c1a5c')}*.6,smoothstep(.45,.85,f)*(1.-.75*smoothstep(.1,.8,e))); c=mix(c,cl,m*.85*smoothstep(.02,.2,e));
    float s2=acos(clamp(dot(d,uSun),-1.,1.)); c+=${c3('#aab4ff')}*(exp(-s2*7.)*.22);
    return c; }`,
  snow: `
  vec3 sky(vec3 d){
    float e=max(d.y,0.), t=toSun(d), sd=max(dot(d,uSun),0.);
    vec3 warm=mix(${c3('#ffc7a4')},mix(${c3('#f09aac')},mix(${c3('#5f86d0')},${c3('#143272')},smoothstep(.35,.9,e)),smoothstep(.10,.36,e)),smoothstep(0.,.15,e));
    vec3 cool=mix(${c3('#a8c8ec')},mix(${c3('#6a98d8')},${c3('#102c6c')},smoothstep(.22,.85,e)),smoothstep(0.,.28,e));
    vec3 c=mix(cool,warm,smoothstep(.25,.98,t)); c+=${c3('#ffb8a0')}*(pow(sd,8.)*.25+pow(sd,60.)*.6);
    vec2 p=d.xz/(e+.12); vec2 q=rot(p,-.8)*vec2(.5,2.4); float w=fbm2(q*.5+9.); float f=fbm2(q*.9+w*1.3), g=fbm2(q*.9+w*1.3+rot(uSun.xz,-.8)*.2);
    float m=smoothstep(.52,.80,f)*smoothstep(.03,.2,e); vec3 cl=mix(${c3('#7f9cd0')},mix(${c3('#eaf4ff')},${c3('#ffd8cc')},t),clamp(.5+(f-g)*3.,0.,1.)); c=mix(c,cl,m*.55);
    vec3 sp=d*190.; vec3 ip=floor(sp); float h=h31(ip); float s=step(.9965,h)*smoothstep(.42,.1,length(fract(sp)-.5)); c+=vec3(.9,.95,1.)*s*smoothstep(.35,.8,e)*(1.-m)*1.2;
    float s2=acos(clamp(dot(d,uSun),-1.,1.)); c=mix(c,vec3(2.,1.75,1.5),1.-smoothstep(.034,.038,s2));
    return c; }`,
  canyon: `
  vec3 sky(vec3 d){
    float e=max(d.y,0.), t=toSun(d), sd=max(dot(d,uSun),0.);
    vec3 c=mix(mix(${c3('#f4d8b0')},${c3('#ffe2a4')},t),mix(${c3('#8fd2d8')},mix(${c3('#2f9cc8')},${c3('#0c559c')},smoothstep(.35,.95,e)),smoothstep(.12,.45,e)),smoothstep(.0,.20,e));
    c+=${c3('#ffe0a0')}*(pow(sd,5.)*.20+pow(sd,30.)*.4);
    vec3 b=vec3(d.x,d.y*2.1,d.z)*4.4; float a0=n3(vec3(d.x,0.,d.z)*2.2+21.); float top=.03+.40*smoothstep(.35,.85,a0);
    float puff=fbm3(b+11.), puf2=fbm3(b+11.+uSun*.42); float k=puff*1.2-smoothstep(.02,max(top,.05)*1.7,e)*.75-(1.-smoothstep(.055,.085,e))*.8;
    float m2=smoothstep(.27,.325,k); float l2=clamp(.45+(puff-puf2)*3.4+(e-.1)*1.2,0.,1.); vec3 cb=mix(${c3('#b08a94')},mix(${c3('#fff2dc')},vec3(1.15,1.08,.92),t),l2); c=mix(c,cb,m2*.95);
    vec2 p=d.xz/(e+.2); float f=fbm2(rot(p,.3)*vec2(.7,2.6)+3.); c=mix(c,vec3(1.,.97,.9),smoothstep(.55,.85,f)*.45*smoothstep(.15,.4,e)*(1.-m2));
    float s2=acos(clamp(dot(d,uSun),-1.,1.)); c=mix(c,vec3(2.,1.95,1.7),1.-smoothstep(.040,.046,s2)); c+=${c3('#ffe8b0')}*exp(-s2*8.)*.5;
    return c; }`,
  reef: `
  vec3 sky(vec3 d){
    float e=max(d.y,0.), sd=max(dot(d,uSun),0.);
    vec3 c=mix(${c3('#0c6486')},${c3('#1590a8')},smoothstep(0.,.38,e)); c=mix(c,${c3('#4fd6d4')},smoothstep(.35,1.,e)); c=mix(c,${c3('#04283e')},smoothstep(0.,-.5,d.y));
    c*=.82+.36*fbm3(d*vec3(3.,5.,3.)+4.);
    vec3 tx=normalize(cross(uSun,vec3(0.,1.,.01))), ty=cross(uSun,tx); float an=atan(dot(d,tx),dot(d,ty)); vec2 rp=vec2(cos(an),sin(an))*5.; float ray=smoothstep(.42,.72,fbm2(rp+3.)); c+=${c3('#8ffce8')}*ray*pow(sd,1.6)*.20*smoothstep(-.25,.35,d.y);
    // the surface seen from below: a bright moving net, brightest round the sun
    vec2 p=d.xz/(e+.10)*1.7; float w=fbm2(p*.8+2.), n=1.-abs(fbm2(p*1.5+w*2.2)*2.-1.), n4=1.-abs(fbm2(p.yx*2.6+w*1.4+7.)*2.-1.); float net=pow(smoothstep(.74,1.,n),2.)+.5*pow(smoothstep(.8,1.,n4),2.);
    c+=${c3('#a8fff0')}*net*smoothstep(.16,.62,e)*(.30+.9*pow(sd,3.)); c+=${c3('#d8fff0')}*(pow(sd,6.)*.30+pow(sd,60.)*1.1);
    return c; }`,
  garden: `
  vec3 sky(vec3 d){
    float e=max(d.y,0.), t=toSun(d), sd=max(dot(d,uSun),0.);
    vec3 c=mix(mix(${c3('#dfe6f4')},${c3('#ffdcb8')},t),mix(mix(${c3('#a4ccf0')},${c3('#f6c9c4')},t*t*.8),mix(${c3('#5a9ee2')},${c3('#2a66b8')},smoothstep(.4,1.,e)),smoothstep(.10,.46,e)),smoothstep(0.,.20,e));
    c+=${c3('#ffd8a0')}*(pow(sd,5.)*.28+pow(sd,40.)*.5);
    vec2 p=d.xz/(e+.16); vec2 q=rot(p,.9)*vec2(.6,2.1); float w=fbm2(q*.6+14.); float f=fbm2(q+w*1.4), g=fbm2(q+w*1.4+rot(uSun.xz,.9)*.2); float m=smoothstep(.52,.82,f)*smoothstep(.06,.26,e); c=mix(c,mix(${c3('#c9c8e8')},${c3('#fff2e6')},clamp(.55+(f-g)*3.,0.,1.)),m*.7);
    // towering morning clouds
    vec3 b=vec3(d.x,d.y*1.8,d.z)*4.6; float a0=n3(vec3(d.x,0.,d.z)*2.4+31.), top=.05+.26*smoothstep(.30,.80,a0); float puff=fbm3(b+17.), pf2=fbm3(b+17.+uSun*.40); float k=puff*1.18-smoothstep(-.02,top*1.9,e)*.72;
    float m2=smoothstep(.23,.285,k)*step(0.,d.y+.02); float li=clamp(.46+(puff-pf2)*3.6+e*.9,0.,1.); vec3 cb=mix(mix(${c3('#a9a8d4')},${c3('#d8a4b4')},t),mix(${c3('#fff4ee')},${c3('#ffe6c4')},t),li); c=mix(c,cb,m2*.93);
    // a sea of cloud below
    if(d.y<.03){ vec2 s=d.xz/(max(-d.y,0.)+.07)*1.1; float v=fbm2(s*.55+3.), h=fbm2(s*.9+v*1.8), h2=fbm2(s*.9+v*1.8-uSun.xz*.16); vec3 cs=mix(mix(${c3('#8fa2d0')},${c3('#c49ab4')},t),mix(${c3('#f2f4ff')},${c3('#ffe8d2')},t),clamp(.52+(h-h2)*4.2+(h-.5)*.8,0.,1.)); vec3 far=mix(${c3('#e4e8f6')},${c3('#ffe0c0')},t); c=mix(c,mix(far,cs,smoothstep(.0,-.16,d.y)),smoothstep(.03,-.015,d.y)); }
    float s2=acos(clamp(dot(d,uSun),-1.,1.)); c=mix(c,vec3(2.,1.85,1.5),1.-smoothstep(.040,.045,s2)); c+=${c3('#ffd8a0')}*exp(-s2*8.)*.5;
    return c; }`,
  volcano: `
  vec3 sky(vec3 d){
    float e=max(d.y,0.), t=toSun(d), sd=max(dot(d,uSun),0.), az=atan(d.x,-d.z);
    vec3 hot=mix(${c3('#ffc04a')},mix(${c3('#e8401c')},mix(${c3('#6a1838')},${c3('#0e0c26')},smoothstep(.34,.80,e)),smoothstep(.13,.42,e)),smoothstep(0.,.20,e));
    vec3 cold=mix(${c3('#a83018')},mix(${c3('#4a1636')},${c3('#0c0b22')},smoothstep(.22,.66,e)),smoothstep(0.,.26,e)); vec3 c=mix(cold,hot,smoothstep(.30,1.,t));
    // smoke, lit from below by the lava
    vec2 p=d.xz/(e+.20); float w=fbm2(p*.7+6.); float f=fbm2(p*1.1+w*1.9), g=fbm2(p*1.1+w*1.9+normalize(d.xz+1e-4)*.16); float m=smoothstep(.40,.66,f)*smoothstep(.02,.16,e); float li=clamp(.35+(g-f)*3.8,0.,1.);
    vec3 cl=mix(${c3('#120d1c')},mix(${c3('#54183a')},${c3('#ff7a2c')},pow(li,1.6)*(1.-smoothstep(.1,.75,e))),li*(1.-.55*smoothstep(.2,.9,e))); c=mix(c,cl*(1.+.7*pow(sd,4.)),m*.88);
    vec3 sp=d*170.; vec3 ip=floor(sp); float h=h31(ip); c+=vec3(1.,.92,.85)*step(.9958,h)*smoothstep(.42,.08,length(fract(sp)-.5))*smoothstep(.30,.62,e)*(1.-m)*1.5;
    // ash columns over the two cones
    for(int i=0;i<2;i++){ float a0=i==0?.20:2.72, base=i==0?.40:.33; float da=az-a0-(e-base)*.55; da=atan(sin(da),cos(da)); float wd=.05+(e-base)*.42; vec3 q=vec3(d.x,d.y*.9,d.z)*7.; float n=fbm3(q+float(i)*9.), n5=fbm3(q+float(i)*9.+vec3(0.,.35,0.)); float k=(1.-abs(da)/max(wd,.01))*.9+(n-.5)*2.1; float mm=smoothstep(.08,.30,k)*smoothstep(base-.05,base+.02,e)*(1.-smoothstep(.75,1.,e)); float lt=clamp(.35+(n5-n)*4.,0.,1.)*exp(-(e-base)*4.2); c=mix(c,mix(${c3('#1a1320')},${c3('#ff6a24')},lt)*(1.+lt),mm*.95); }
    c+=${c3('#ff7a30')}*(pow(sd,8.)*.20);
    return c; }`,
  orbital: `
  uniform vec3 uPl;
  vec3 sky(vec3 d){
    vec3 c=${c3('#04060f')}; float nb=fbm3(d*2.2+vec3(3.,1.,7.)), nc=fbm3(d*4.5+nb*2.); float band=exp(-pow(abs(dot(d,normalize(vec3(.35,.62,-.45)))+.05)*2.6,2.));
    c+=mix(${c3('#2a3fa8')},${c3('#b04ab0')},smoothstep(.35,.65,nc))*smoothstep(.35,.85,nb*.6+nc*.5)*band*.75; c+=${c3('#1c6a90')}*smoothstep(.45,.8,nc)*.12;
    for(int i=0;i<3;i++){ float sc=120.+float(i)*70.; vec3 sp=d*sc; vec3 ip=floor(sp); float h=h31(ip+float(i)*17.); float r=length(fract(sp)-.5); float s=step(.988-.004*float(i)-band*.012,h)*smoothstep(.36,.05,r); c+=mix(vec3(1.,.85,.7),vec3(.75,.88,1.),fract(h*713.))*s*(.35+fract(h*3217.)*1.5)*(i==0?1.:.6); }
    // the planet
    float R=.86; float cs=dot(d,uPl), a=acos(clamp(cs,-1.,1.));
    float edge=R-a; 
    if(edge>0.){ float s=sin(a)/sin(R); vec3 tn=normalize(d-uPl*cs); vec3 n=normalize(tn*s-uPl*sqrt(max(1.-s*s,0.)));
      float la=fbm3(n*4.2+5.)+.25*fbm3(n*15.); float land=smoothstep(.60,.64,la); float ice=smoothstep(.90,.96,abs(dot(n,vec3(.86,.12,.49)))+.12*fbm3(n*6.));
      vec3 sea=mix(${c3('#06306e')},${c3('#1277b0')},smoothstep(.48,.62,la)); vec3 gr=mix(${c3('#3f7a45')},${c3('#c09a5c')},smoothstep(.35,.62,fbm3(n*5.+2.)));
      vec3 s3=mix(sea,gr,land); s3=mix(s3,vec3(.85,.93,1.),ice); vec3 wn=n*vec3(6.,11.,6.); float cw=fbm3(wn+fbm3(wn*.8)*1.6); float cm=smoothstep(.55,.70,cw)*.85; 
      float dl=dot(n,uSun); float day=smoothstep(-.12,.35,dl); s3=mix(s3,vec3(1.),cm*.85); s3=s3*(day*.62+.012); s3+=${c3('#ffb060')}*smoothstep(.70,.80,fbm3(n*24.))*land*(1.-day)*1.2;
      float fr=pow(clamp(s,0.,1.),22.); c=mix(s3,${c3('#58b8ff')}*(day*.9+.02),fr*.6); }
    vec3 tn2=normalize(d-uPl*cs); float dl2=smoothstep(-.35,.5,dot(tn2,uSun)); float o=max(-edge,0.); c+=${c3('#4aa8ff')}*(exp(-o*26.)*.85+exp(-o*7.)*.13)*step(edge,0.)*(dl2*1.2+.06);
    float s2=acos(clamp(dot(d,uSun),-1.,1.)); c+=vec3(1.,.93,.82)*(exp(-s2*16.)*.9+exp(-s2*4.)*.10); c=mix(c,vec3(2.),1.-smoothstep(.026,.03,s2));
    return c; }`,
};
const SKY_HEAD = `uniform vec3 uSun; ${NOISE_GLSL}
vec2 rot(vec2 p,float a){ float c=cos(a),s=sin(a); return vec2(c*p.x-s*p.y,s*p.x+c*p.y); }
float toSun(vec3 d){ return dot(normalize(d.xz+1e-5),normalize(uSun.xz))*.5+.5; }`;
export const PLANET_DIR = dirOf(20, -21);

export class Sky {
  cube: THREE.WebGLCubeRenderTarget; dome: THREE.Mesh; private env: THREE.WebGLRenderTarget | null = null;
  constructor(private renderer: THREE.WebGLRenderer, private t: Theme, size: number) {
    this.cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    const FACE = ['vec3(1.,-q.y,-q.x)', 'vec3(-1.,-q.y,q.x)', 'vec3(q.x,1.,q.y)', 'vec3(q.x,-1.,-q.y)', 'vec3(q.x,-q.y,1.)', 'vec3(-q.x,-q.y,-1.)'];
    const mat = new THREE.ShaderMaterial({
      uniforms: { uSun: { value: dirOf(t.sunAz, t.sunEl) }, uPl: { value: PLANET_DIR }, uFace: { value: 0 } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 q; void main(){ q=position.xy; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `varying vec2 q; uniform int uFace; ${SKY_HEAD}\n${SKY[t.id]}
      void main(){ vec3 d; ${FACE.map((f, i) => `if(uFace==${i}) d=${f};`).join(' ')} d=normalize(d); vec3 c=sky(d); gl_FragColor=vec4(sqrt(clamp(c*.5,0.,1.))+(h21(gl_FragCoord.xy)-.5)/255.,1.); }`,
    });
    const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), mat); quad.frustumCulled = false;
    const sc = new THREE.Scene(); sc.add(quad); const cam = new THREE.Camera(), old = renderer.getRenderTarget();
    for (let i = 0; i < 6; i++) { mat.uniforms.uFace.value = i; this.cube.texture.generateMipmaps = i === 5; renderer.setRenderTarget(this.cube, i); renderer.render(sc, cam); }
    renderer.setRenderTarget(old); mat.dispose(); quad.geometry.dispose();
    this.dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.ShaderMaterial({
      uniforms: { uSky: { value: this.cube.texture } }, side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
      fragmentShader: 'uniform samplerCube uSky; varying vec3 d; void main(){ vec3 c=textureCube(uSky,d).rgb; gl_FragColor=vec4(c*c*2.,1.); }',
    }));
    this.dome.frustumCulled = false; this.dome.renderOrder = 3; this.dome.name = 'sky';
  }
  // Reflections for shiny things: the sky above, the pitch below, and broad studio-like light banks and goals around.
  makeEnv(shared: Shared): THREE.Texture {
    const t = this.t, m = new THREE.ShaderMaterial({
      uniforms: { uSky: { value: this.cube.texture }, uF: { value: vec(t.floorB, 0.5) }, uS: { value: vec(t.strip) }, uB: { value: vec(BLUE) }, uO: { value: vec(ORANGE) }, uW: { value: vec(t.wallHi, 0.5) }, uP: { value: t.envPower }, uAmb: shared.uAmbUp }, side: THREE.BackSide,
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform samplerCube uSky; uniform vec3 uF,uS,uB,uO,uW,uAmb; uniform float uP; varying vec3 d;
      float bx(vec2 p,vec2 b,float e){ vec2 q=abs(p)-b; return 1.-smoothstep(-e,e,max(q.x,q.y)); }
      void main(){ vec3 r=normalize(d); vec3 c=textureCube(uSky,r).rgb; c=c*c*2.*.85+uAmb*.10; float y=r.y;
        vec3 fl=uF*.55; c=mix(fl,c,smoothstep(-.02,.02,y)); float wall=smoothstep(-.03,-.01,y)*(1.-smoothstep(.10,.13,y)); c=mix(c,uW*.7,wall*.85);
        vec3 tm=r.z>0.?uB:uO; float az=abs(r.x)/max(abs(r.z),1e-3); c+=tm*3.2*wall*(1.-smoothstep(.17,.2,az)); c+=(uS*1.2+tm*.8)*bx(vec2(y-.115,0.),vec2(.012,1.),.004)*1.6;
        if(y>.05){ vec2 q=r.xz/y; float l=0.; l+=bx(vec2(abs(q.x)-1.35,q.y),vec2(.22,1.7),.05)*5.5; l+=bx(vec2(q.x,abs(q.y)-2.3),vec2(.9,.16),.05)*3.; c+=mix(vec3(1.),uS,.35)*l; }
        gl_FragColor=vec4(c*uP,1.); }`,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), m), sc = new THREE.Scene(); sc.add(mesh);
    const pm = new THREE.PMREMGenerator(this.renderer); this.env = pm.fromScene(sc, 0.01, 0.1, 100); pm.dispose(); m.dispose(); mesh.geometry.dispose();
    return this.env.texture;
  }
  dispose() { this.cube.dispose(); this.env?.dispose(); this.dome.geometry.dispose(); (this.dome.material as THREE.Material).dispose(); }
}
