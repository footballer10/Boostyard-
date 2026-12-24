import * as THREE from 'three';
import { InstPool, material, OUT, quadGeo, rnd, TAU, type RGB, type Shared } from './core';
// Sprites: smoke, sparks, stars, petals. One draw call per pool.
const VS = /* glsl */`
attribute vec4 a0;attribute vec4 a1;attribute vec4 a2;attribute vec4 a3;attribute vec4 a4;attribute vec4 a5;attribute vec4 a6;attribute vec4 a7;
varying vec2 vUv;varying vec4 vC;varying float vAdd;varying float vEr;
// a0 pos,birth  a1 vel,life  a2 size0,size1,drag,gravity  a3 colour,alpha  a4 colour2,sprite  a5 rot,spin,stretch,mode+turb/10
// a6 pivot,orbit  a7 add,fadeIn,growPower,fadeOutStart
void main(){
 float t=uTime-a0.w,a=t/max(a1.w,1e-4);
 vUv=vec2(0);vC=vec4(0);vAdd=0.;vEr=0.;gl_Position=vec4(2.,2.,2.,1.);
 if(t<0.||a>=1.||a1.w<=0.)return;
 float k=a2.z;vec3 G=vec3(0,a2.w,0),p,v;
 if(k>.01){float e=exp(-k*t);vec3 T=G/k;p=a0.xyz+(a1.xyz-T)*(1.-e)/k+T*t;v=(a1.xyz-T)*e+T;}
 else{p=a0.xyz+a1.xyz*t+.5*G*t*t;v=a1.xyz+G*t;}
 float mode=floor(a5.w),turb=fract(a5.w)*10.;
 if(a6.w!=0.&&mode!=2.){vec3 r=p-a6.xyz;float w=a6.w,an=w*t,c=cos(an),s=sin(an);
  r.xz=vec2(c*r.x-s*r.z,s*r.x+c*r.z);p=a6.xyz+r;v.xz=vec2(c*v.x-s*v.z,s*v.x+c*v.z)+w*vec2(-r.z,r.x);}
 float sd=a5.x*7.3+a0.w*3.1;
 if(turb>0.)p+=vec3(sin(t*2.3+sd),sin(t*1.7+sd*1.7)*.5,cos(t*2.9+sd*2.3))*turb*min(a*2.5,1.);
 float s=mix(a2.x,a2.y,1.-pow(1.-a,a7.z));
 float gone=smoothstep(a7.w,1.,a),sp=a4.w;bool smoke=sp==1.||sp==2.||sp==17.;
 float al=a3.w*smoothstep(0.,max(a7.y,1e-4),a+1e-4)*(smoke?1.-gone*.45:1.-gone);if(smoke)vEr=gone;
 if(mode==3.)al*=.45+.75*step(.35,fract(t*7.+sd));
 float rot=a5.x+a5.y*t;
 p.y=max(p.y,mode==1.?.04+.02*fract(sd):s*.55);
 vec4 mv=viewMatrix*vec4(p,1.);float d=-mv.z;
 // too close to the lens: fade out instead of covering the screen
 al*=smoothstep(.5+s*.7,1.5+s*2.2,d);
 if(al<.004)return;
 vec2 q=position.xy;float shade=1.;
 if(mode==1.||mode==2.){
  vec3 n=mode==2.?normalize(a6.xyz):normalize(vec3(sin(rot+sd),cos(rot*.83)+.25,sin(rot*.71+sd*1.3)));
  vec3 x=normalize(cross(abs(n.y)<.95?vec3(0,1,0):vec3(1,0,0),n)),y=cross(n,x);
  float c=cos(rot),sn=sin(rot);if(mode==1.){c=cos(sd);sn=sin(sd);}
  vec3 o=(x*(c*q.x-sn*q.y)+y*(sn*q.x+c*q.y))*s;
  shade=mode==1.?.45+.65*abs(dot(n,normalize(vec3(.3,.8,.5)))):1.;
  gl_Position=projectionMatrix*viewMatrix*vec4(p+o,1.);
 }else{
  vec2 o;
  if(a5.z>0.){vec3 vv=(viewMatrix*vec4(v,0.)).xyz;vec2 dir=vv.xy-mv.xy*(vv.z/mv.z);float L=length(dir);dir=L>1e-3?dir/L:vec2(0,1);
   o=vec2(dir.y,-dir.x)*q.x*s+dir*q.y*(s+min(L*a5.z,s*16.));}
  else{float c=cos(rot),sn=sin(rot);o=vec2(c*q.x-sn*q.y,sn*q.x+c*q.y)*s;}
  mv.xy+=o;gl_Position=pull(mv,s*.7);
 }
 vec2 cell=vec2(mod(sp,8.),floor(sp/8.));
 vUv=vec2((cell.x+.5+q.x*.49)/8.,1.-(cell.y+.5-q.y*.49)/4.);
 vC=vec4(mix(a3.xyz,a4.xyz,smoothstep(0.,.75,a))*shade,al);vAdd=a7.x;
}`;
const FS = /* glsl */`
uniform sampler2D uMap;varying vec2 vUv;varying vec4 vC;varying float vAdd;varying float vEr;
void main(){
 vec4 t=texture2D(uMap,vUv);if(vEr>0.){float l=clamp(t.r/max(t.a,.02)*2.-1.,0.,1.);t*=smoothstep(vEr*1.12-.14,vEr*1.12+.02,l*.75+t.a*.25);}
 float a=t.a*vC.a;
 vec3 c=vC.rgb*t.r+t.g*(max(vC.r,max(vC.g,vC.b))*.75);
 gl_FragColor=vec4(c*vC.a,a*(1.-vAdd));
 ${OUT}
}`;

export class Quads extends InstPool {
  // the next particle; def() puts everything back to normal values
  time = 0;
  x = 0; y = 0; z = 0; vx = 0; vy = 0; vz = 0; delay = 0; life = 1; s0 = 0.2; s1 = 0.2; drag = 0; grav = 0;
  alpha = 1; r = 1; g = 1; b = 1; r2 = 1; g2 = 1; b2 = 1; sprite = 0; rot = -1; spin = 0; stretch = 0; mode = 0; turb = 0;
  px = 0; py = 0; pz = 0; orbit = 0; add = 0.5; fadeIn = 0; grow = 2; out = 0.4;
  constructor(shared: Shared, cap: number, order: number, scene: THREE.Object3D) { super(quadGeo(), cap, 8, material(shared, VS, FS), order, scene); }
  def(): this {
    this.vx = this.vy = this.vz = this.delay = this.drag = this.grav = this.spin = this.stretch = this.mode = this.turb = 0;
    this.px = this.py = this.pz = this.orbit = this.fadeIn = 0;
    this.life = this.alpha = 1; this.s0 = this.s1 = 0.2; this.rot = -1; this.add = 0.5; this.grow = 2; this.out = 0.4; this.sprite = 0;
    return this;
  }
  at(x: number, y: number, z: number): this { this.x = x; this.y = y; this.z = z; return this; }
  vel(x: number, y: number, z: number): this { this.vx = x; this.vy = y; this.vz = z; return this; }
  col(c: RGB, k = 1, c2: RGB = c, k2 = k): this { this.r = c[0] * k; this.g = c[1] * k; this.b = c[2] * k; this.r2 = c2[0] * k2; this.g2 = c2[1] * k2; this.b2 = c2[2] * k2; return this; }
  size(a: number, b = a): this { this.s0 = a; this.s1 = b; return this; }
  // Random direction in a ball (up = only the upper half), speed between a and b.
  burst(a: number, b: number, up = false): this {
    const u = rnd() * 2 - 1, t = rnd() * TAU, s = a + (b - a) * rnd(), q = Math.sqrt(1 - u * u) * s;
    this.vx = Math.cos(t) * q; this.vz = Math.sin(t) * q; this.vy = (up ? Math.abs(u) : u) * s; return this;
  }
  emit() {
    const birth = this.time + this.delay, o = this.next(birth + this.life), d = this.data;
    d[o] = this.x; d[o + 1] = this.y; d[o + 2] = this.z; d[o + 3] = birth;
    d[o + 4] = this.vx; d[o + 5] = this.vy; d[o + 6] = this.vz; d[o + 7] = this.life;
    d[o + 8] = this.s0; d[o + 9] = this.s1; d[o + 10] = this.drag; d[o + 11] = this.grav;
    d[o + 12] = this.r; d[o + 13] = this.g; d[o + 14] = this.b; d[o + 15] = this.alpha;
    d[o + 16] = this.r2; d[o + 17] = this.g2; d[o + 18] = this.b2; d[o + 19] = this.sprite;
    d[o + 20] = this.rot < 0 ? rnd() * TAU : this.rot; d[o + 21] = this.spin; d[o + 22] = this.stretch; d[o + 23] = this.mode + Math.min(0.99, this.turb / 10);
    d[o + 24] = this.px; d[o + 25] = this.py; d[o + 26] = this.pz; d[o + 27] = this.orbit;
    d[o + 28] = this.add; d[o + 29] = this.fadeIn; d[o + 30] = this.grow; d[o + 31] = this.out;
  }
}
