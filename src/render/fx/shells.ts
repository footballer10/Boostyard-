import * as THREE from 'three';
import { access } from '../palette';
import { InstPool, material, OUT, type RGB, type Shared } from './core';
// Large round 3D forms made from one bendable grid: domes, the black hole, funnel, geyser, paint crown, giant bubbles.
export const SL = { dome: 0, hole: 1, funnel: 2, column: 3, crown: 4, bubble: 5, mirror: 6, beam: 7, wire: 8, pillar: 9 } as const;
const VS = /* glsl */`
attribute vec4 a0;attribute vec4 a1;attribute vec4 a2;attribute vec4 a3;attribute vec4 a4;attribute vec4 a5;
varying vec4 vU;varying vec3 vN;varying vec3 vV;varying vec4 vC;varying vec4 vC2;varying vec3 vK;
// a0 pos,birth  a1 r0,r1,height,life  a2 colour,alpha  a3 colour2,add  a4 style,seed,grow,param  a5 vel/axis, wobble
void main(){
 float t=uTime-a0.w,a=t/max(a1.w,1e-4),st=a4.x;
 vU=vec4(0);vN=vV=vec3(0,1,0);vC=vC2=vec4(0);vK=vec3(0);gl_Position=vec4(2.,2.,2.,1.);
 if(t<0.||a>=1.||a1.w<=0.)return;
 float u=position.x,v=position.y,an=u*6.2832,cu=cos(an),su=sin(an),r=mix(a1.x,a1.y,1.-pow(1.-a,a4.z)),sd=a4.y;
 vec3 p,n,c=a0.xyz;
 if(st==0.||st==1.||st==5.||st==6.||st==8.){
  float ph=v*3.14159;n=vec3(sin(ph)*cu,cos(ph),sin(ph)*su);
  if(st==1.){float g=smoothstep(0.,.12,a)*(1.-smoothstep(.9,1.,a));r=a1.y*g*(1.+.04*sin(t*23.));}
  if(st==6.){r=a1.y*smoothstep(0.,.12,a)*(1.-smoothstep(.93,1.,a));float q=t*1.6;n.xz=vec2(cos(q)*n.x-sin(q)*n.z,sin(q)*n.x+cos(q)*n.z);}
  if(st==5.){r=a1.y*(1.-pow(1.-min(a*5.,1.),3.))*(1.+.12*smoothstep(.96,1.,a));c+=a5.xyz*t+vec3(sin(t*1.7+sd*9.),0.,cos(t*1.4+sd*5.))*.35;
   r*=1.+a5.w*(sin(n.y*5.+t*7.+sd)*.5+sin(n.x*4.+t*5.+sd*3.)*.5);}
  p=n*r;
 }else if(st==2.){
  float g=smoothstep(0.,.18,a)*(1.-smoothstep(.85,1.,a));float vv=v;r=a1.y*(.1+.9*pow(vv,1.5))*(.4+.6*g)*(1.+.07*sin(an*3.-t*9.+vv*7.));
  p=vec3(cu*r+sin(vv*3.2+t*3.1+sd)*vv*1.7*a5.w,vv*a1.z*g,su*r+cos(vv*2.7+t*2.6+sd)*vv*1.7*a5.w);n=normalize(vec3(cu,-.45,su));c+=a5.xyz*t;
 }else if(st==3.||st==9.){
  float g=(1.-pow(1.-min(a*4.5,1.),3.))*(1.-smoothstep(.6,1.,a)*(st==3.?.75:0.));float sh=st==3.?(.55+.35*v+.75*pow(v,6.)+.12*sin(an*3.+v*9.-t*16.)):1.;
  r=st==3.?a1.y*sh*(1.-smoothstep(.75,1.,a)*.6):mix(a1.x,a1.y,a);p=vec3(cu*r,v*a1.z*g,su*r);n=vec3(cu,0,su);
 }else if(st==4.){
  float g=sin(3.14159*pow(a,.58));float lob=.62+.38*abs(sin(an*4.5+sd))*(.6+.4*sin(an*3.+sd*3.));r=mix(a1.x,a1.y,1.-pow(1.-a,2.2))*(.72+.42*v*v);
  p=vec3(cu*r,v*a1.z*g*lob,su*r);n=normalize(vec3(cu,-.5,su));
 }else{// beam from a point along an axis
  vec3 d=normalize(a5.xyz);float q=t*a5.w;d.xz=vec2(cos(q)*d.x-sin(q)*d.z,sin(q)*d.x+cos(q)*d.z);vec3 x=normalize(cross(d,vec3(.01,1,.02))),y=cross(d,x);
  n=x*cu+y*su;p=d*v*a1.z+n*mix(a1.x,a1.y,v);
 }
 vec4 w=vec4(c+p,1.),mv=viewMatrix*w;gl_Position=projectionMatrix*mv;
 vU=vec4(u,v,a,t);vN=n;vV=cameraPosition-w.xyz;vC=vec4(a2.xyz,a2.w*smoothstep(.8,4.,-mv.z));vC2=a3;vK=vec3(st,sd,a4.w);
}`;
const FS = /* glsl */`
varying vec4 vU;varying vec3 vN;varying vec3 vV;varying vec4 vC;varying vec4 vC2;varying vec3 vK;
void main(){
 float st=floor(vK.x+.5),u=vU.x,v=vU.y,a=vU.z,t=vU.w,sd=vK.y,f=1.-a,add=vC2.w,A=0.;vec3 n=normalize(vN),V=normalize(vV),c=vC.rgb;float nv=abs(dot(n,V)),hi=max(c.r,max(c.g,c.b));
 vec2 an=vec2(cos(u*6.2832),sin(u*6.2832));
 if(st==0.){float rim=pow(1.-nv,2.4);float q=fbm(an*3.2+vec2(sd,v*7.-a*3.))*.65+.35*vn(vec2(an.x*9.+sd,v*3.+an.y*9.));float e=smoothstep(a*1.05-.2,a*1.05+.05,q+.12);float edge=e*(1.-smoothstep(a*1.05+.05,a*1.05+.2,q+.12));A=(rim*rim*.9+rim*edge*.8+.03)*e*min(1.,f*2.2);c=mix(vC2.rgb,c,rim*rim);c+=edge*rim*hi*.25;}
 else if(st==1.){float rim=pow(1.-nv,4.);c=c*rim*1.6;A=1.;add=0.;}
 else if(st==2.){float s=fbm(vec2(abs(fract(u+v*.55-t*.75)-.5)*9.,v*7.-t*2.5+sd)),s2=vn(vec2(abs(fract(u*2.+v*1.3-t*1.1)-.5)*7.,v*16.));
  float e=smoothstep(.0,.55,nv);A=smoothstep(.3,.62,s*.75+s2*.35)*e*smoothstep(1.,.75,v)*smoothstep(0.,.1,a)*(1.-smoothstep(.8,1.,a));c=mix(vC2.rgb,c,smoothstep(.35,.8,s+.25*s2-.1));}
 else if(st==3.){float s=fbm(vec2(abs(fract(u*2.)-.5)*5.,v*4.-t*7.));float e=nv;A=smoothstep(.02,.22,e+s*.35-.18*v-smoothstep(.75,1.,a)*.9);c=mix(vC2.rgb,c,smoothstep(.45,1.05,e*.75+s*.55));c+=smoothstep(.95,1.15,e*.75+s*.55)*hi*.6;A*=smoothstep(1.,.85,v+s*.18);}
 else if(st==4.){n=normalize(n+.55*vec3(sin(u*57.+v*4.),0.,cos(u*44.-v*5.)));float s=.5+.5*dot(n,normalize(vec3(.35,.8,.4)));float g=pow(max(0.,dot(reflect(-V,n),normalize(vec3(.35,.8,.4)))),14.);c=mix(vC2.rgb,c,s)+g*.8;A=(1.-smoothstep(.82,1.,a));add=0.;}
 else if(st==5.){float rim=pow(1.-nv,2.2);vec3 ir=.55+.45*cos(6.2832*(nv*1.4+v*.7+t*.12+vec3(0.,.33,.67)));float g=smoothstep(.965,.985,dot(n,normalize(vec3(-.35,.75,.5)+V*.6)));A=clamp(rim*.95+.07+g,0.,1.);c=mix(vC.rgb,ir*hi,.3)*(.45+.75*rim)+g*1.1;A=clamp(rim*.85+.1+g,0.,1.);}
 else if(st==6.){vec2 g=vec2(u*26.,v*15.),i=floor(g),q=abs(fract(g)-.5);float e=smoothstep(.5,.42,max(q.x,q.y));float r=h21(i+sd),tw=step(.86,fract(r*7.+t*.8+dot(V.xz,vec2(1.7,2.3))));
  c=mix(vec3(.10,.11,.15),mix(c,vC2.rgb,step(.5,r))*.75,.25+.6*r)*(.35+.8*nv)+tw*mix(vec3(1),c,.4)*1.8;c*=mix(.15,1.,e);A=1.;add=0.;}
 else if(st==7.){A=pow(nv,1.3)*pow(1.-v,1.1)*(.75+.35*vn(vec2(v*9.-t*2.,u*4.)))*smoothstep(0.,.1,a)*(1.-smoothstep(.85,1.,a));}
 else if(st==8.){vec2 g=vec2(u*24.,v*12.);vec2 fw=fwidth(g);if(fw.x>4.)fw.x=.05;vec2 q=.5-abs(fract(g)-.5);float l=max(smoothstep(fw.x*1.6+.02,0.,q.x),smoothstep(fw.y*1.6+.02,0.,q.y));float cell=h21(floor(g)+floor(t*6.));
  A=(l+step(.9,cell)*.4)*(1.-smoothstep(.45,1.,a+.4*h21(floor(g))));c=mix(c,vC2.rgb,v*1.4);}
 else{A=nv*nv*pow(1.-v,1.4)*min(f*1.8,1.)*(.7+.5*step(.4,fract(v*7.-t*3.+vn(vec2(u*9.,0.)))));}
 A=clamp(A,0.,1.)*vC.a;if(A<.003)discard;
 gl_FragColor=vec4(c*A,A*(1.-add));
 ${OUT}
}`;
export class Shells extends InstPool {
  time = 0;
  x = 0; y = 0; z = 0; delay = 0; r0 = 0; r1 = 1; h = 1; life = 1; r = 1; g = 1; b = 1; alpha = 1; r2 = 1; g2 = 1; b2 = 1; add = 0.6; style = 0; seed = 0; grow = 3; param = 0; vx = 0; vy = 0; vz = 0; wob = 0;
  constructor(shared: Shared, cap: number, order: number, scene: THREE.Object3D, solid = false) {
    const g = new THREE.PlaneGeometry(1, 1, 56, 24); g.translate(0.5, 0.5, 0);
    super(g, cap, 6, material(shared, VS, FS, solid), order, scene);
  }
  def(style: number): this { this.style = style; this.delay = this.r0 = this.seed = this.param = this.vx = this.vy = this.vz = this.wob = 0; this.life = this.alpha = this.h = this.r1 = 1; this.add = 0.6; this.grow = 3; return this; }
  at(x: number, y: number, z: number): this { this.x = x; this.y = y; this.z = z; return this; }
  col(c: RGB, k = 1, c2: RGB = c, k2 = k): this { this.r = c[0] * k; this.g = c[1] * k; this.b = c[2] * k; this.r2 = c2[0] * k2; this.g2 = c2[1] * k2; this.b2 = c2[2] * k2; return this; }
  size(a: number, b: number, h = 1): this { this.r0 = a; this.r1 = b; this.h = h; return this; }
  emit() {
    if (access.calm) this.alpha *= 0.4;
    const birth = this.time + this.delay, o = this.next(birth + this.life), d = this.data;
    d[o] = this.x; d[o + 1] = this.y; d[o + 2] = this.z; d[o + 3] = birth; d[o + 4] = this.r0; d[o + 5] = this.r1; d[o + 6] = this.h; d[o + 7] = this.life;
    d[o + 8] = this.r; d[o + 9] = this.g; d[o + 10] = this.b; d[o + 11] = this.alpha; d[o + 12] = this.r2; d[o + 13] = this.g2; d[o + 14] = this.b2; d[o + 15] = this.add;
    d[o + 16] = this.style; d[o + 17] = this.seed; d[o + 18] = this.grow; d[o + 19] = this.param; d[o + 20] = this.vx; d[o + 21] = this.vy; d[o + 22] = this.vz; d[o + 23] = this.wob;
  }
}
