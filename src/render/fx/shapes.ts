import * as THREE from 'three';
import { InstPool, material, OUT, quadGeo, type RGB, type Shared } from './core';
// Big flat shapes with crisp edges at any size: shock rings, floor glows, splats, the landing marker, flashes.
import { access } from '../palette';
const SOFT = new Set([0, 1, 8, 11, 12, 14]);     // rings, glows and flashes: dimmed by "Softer flashes"
export const SH = { shock: 0, glow: 1, marker: 2, scorch: 3, grid: 4, splat: 5, tech: 6, shadow: 7, flash: 8, crack: 9, disk: 10, impact: 11, thin: 12, flower: 13, wall: 14, contact: 15 } as const;
const VS = /* glsl */`
attribute vec4 a0;attribute vec4 a1;attribute vec4 a2;attribute vec4 a3;attribute vec4 a4;attribute vec4 a5;
varying vec2 vQ;varying vec4 vC;varying vec4 vC2;varying vec4 vK;varying float vS;
// a0 centre,birth  a1 normal(0=face camera),life  a2 r0,r1,rot,style  a3 colour,alpha  a4 colour2,param  a5 add,grow,spin,seed
void main(){
 float t=uTime-a0.w,a=t/max(a1.w,1e-4);
 vQ=vec2(0);vC=vec4(0);vC2=vec4(0);vK=vec4(0);vS=0.;gl_Position=vec4(2.,2.,2.,1.);
 if(t<0.||a>=1.||a1.w<=0.||a3.w<=0.)return;
 float r=mix(a2.x,a2.y,1.-pow(1.-a,a5.y)),ro=a2.z+a5.z*t,c=cos(ro),s=sin(ro);
 vec2 q=position.xy,o=vec2(c*q.x-s*q.y,s*q.x+c*q.y)*r;vec4 mv;
 if(a2.w==14.)o=q*r*vec2(1.,a4.w);
 if(a2.w==15.){vec2 k=q*r*vec2(a4.w,1.);o=vec2(c*k.x-s*k.y,s*k.x+c*k.y);}
 if(dot(a1.xyz,a1.xyz)>.1){vec3 n=normalize(a1.xyz),x=normalize(cross(abs(n.y)<.95?vec3(0,1,0):vec3(1,0,0),n)),y=cross(n,x);
  mv=viewMatrix*vec4(a0.xyz+x*o.x+y*o.y,1.);float d=-mv.z;gl_Position=pull(mv,.05+d*.006);}
 else{mv=viewMatrix*vec4(a0.xyz,1.);mv.xy+=o;gl_Position=pull(mv,r*.4);}
 float near=a2.w==2.||a2.w==7.||a2.w==15.?1.:smoothstep(.4,2.2,-(viewMatrix*vec4(a0.xyz,1.)).z+(dot(a1.xyz,a1.xyz)>.1?r:0.));
 vQ=q;vC=vec4(a3.xyz,a3.w*near);vC2=a4;vK=vec4(a2.w,a,a5.x,a5.w);vS=r;
}`;
const FS = /* glsl */`
varying vec2 vQ;varying vec4 vC;varying vec4 vC2;varying vec4 vK;varying float vS;
float star(vec2 q,float n,float seed){float an=atan(q.y,q.x)/6.2832+.5,i=floor(an*n),f=fract(an*n);float l=.45+.55*h11(i+seed*17.);float r=length(q),w=.5*(1.-r/l);return r<l?smoothstep(w,w*.2,abs(f-.5))*(1.-r/l):0.;}
void main(){
 float r=length(vQ),st=floor(vK.x+.5),a=vK.y,add=vK.z,sd=vK.w,f=1.-a,A=0.;vec3 c=vC.rgb;float hi=max(c.r,max(c.g,c.b));
 if(r>1.&&st!=8.&&st!=11.&&st!=14.&&st!=15.)discard;
 float an=atan(vQ.y,vQ.x),aa=fwidth(r)*1.5+.002;
 if(st==0.){float w=mix(.55,.1,sqrt(a))*vC2.w;float e=smoothstep(.97,.97-aa,r);float in_=smoothstep(.97-w,.97,r);
  float n=vn(vec2(an*5.+sd*9.,r*3.-a*3.))*vn(vec2(an*2.,sd*5.));A=e*(in_*in_*(.35+.9*n)+smoothstep(.97-w*.16-.012,.97-w*.05,r))*f;c=mix(vC2.rgb,c,in_);c=mix(c,c+hi*.18,smoothstep(.95-w*.15,.97,r)*f)/(1.+vS*.022);}
 else if(st==1.){A=exp(-r*r*4.5)*(1.-r)*f;c=mix(vC2.rgb,c,A);}
 else if(st==2.){// landing marker: outer ring, inner ring that closes on it as the ball comes down, dark backing so it shows on any floor
  float R1=.93,R2=mix(.2,.86,vC2.w),w=.05;float o=smoothstep(w+aa,w-.02,abs(r-R1)),i=smoothstep(.045+aa,.02,abs(r-R2));
  float dash=smoothstep(.02,.05,abs(fract(an/1.5708+.5)-.5)-.06);float ticks=smoothstep(.1,.08,abs(r-.8))*(1.-dash);
  float dot_=smoothstep(.1,.07,r);float L=max(max(o,ticks),max(i*.8,dot_));float sh=smoothstep(1.,.75,r)*.34+smoothstep(.12,.0,abs(r-R1))*.25;
  c=mix(vec3(0),c,L);A=max(L,sh);}
 else if(st==3.){float n=fbm(vec2(an*2.6+sd*7.,r*2.))*.55+.45*vn(vec2(an*7.+sd,sd));A=smoothstep(.0,.55,n*1.25-r)*smoothstep(1.,.6,a)*.85;float h=exp(-a*vC2.w*9.);c=mix(vec3(.01),vC2.rgb*1.6,h*smoothstep(.1,.6,n-r*.4));add=h*.6;}
 else if(st==4.){vec2 g=vQ*vS*.5;vec2 e=abs(fract(g)-.5);vec2 fw=fwidth(g)*1.2+.02;float l=max(smoothstep(.5-fw.x-.03,.5,e.x),smoothstep(.5-fw.y-.03,.5,e.y));
  float cell=h21(floor(g+.5)+sd);float w1=smoothstep(.0,.04,1.-r)*smoothstep(.5,1.,r);float pul=0.;for(int k=0;k<3;k++){float R0=fract(a*1.6-float(k)*.23);pul+=smoothstep(.1,.0,abs(r-R0))*(1.-R0);}
  A=(l*(.25+w1+pul*1.5)+step(.72,cell)*(pul*.8+w1*.35))*(1.-smoothstep(.55,1.,a));c=mix(c,vC2.rgb,smoothstep(.2,.9,r));c+=pul*l*hi*.4;}
 else if(st==5.){float k=0.;float R0=.42+.1*sin(an*3.+sd*9.)+.08*sin(an*5.-sd*4.);k=smoothstep(R0+aa,R0-aa,r);
  float i=floor((an/6.2832+.5)*11.),fr=fract((an/6.2832+.5)*11.)-.5;float len=.5+.42*h11(i+sd*31.);float wd=.16*(1.-r*.35)+.17*smoothstep(.1,.0,abs(r-len+.07));
  float arm=smoothstep(wd+.05,wd,abs(fr)*r*1.1)*smoothstep(len+aa,len-aa,r);k=max(k,arm);
  A=k*(1.-smoothstep(.72,1.,a));float sh=fbm(vQ*3.+sd*5.);c=c*(.78+.35*sh)+smoothstep(.62,.7,sh)*hi*.35;}
 else if(st==6.){float o=smoothstep(.05,.03,abs(r-.9)),d=smoothstep(.09,.07,abs(r-.7))*step(.4,fract(an/6.2832*12.)),i=smoothstep(.02,.01,abs(r-.55));
  float seg=step(.18,fract(an/6.2832*3.+.1));A=(o*seg+d*.45+i*.6+smoothstep(.5,1.,r)*.07)*f;c=mix(c,vec3(hi),o*.25)/(1.+vS*.02);}
 else if(st==7.){A=(1.-smoothstep(.25,1.,r));A*=A;c=vec3(0);}
 else if(st==8.){float s=max(star(vQ,23.,sd),star(vQ*1.25,14.,sd+3.)),g=exp(-r*r*7.);A=clamp(s*1.1+g,0.,1.)*f*f*smoothstep(1.,.8,r);c=mix(vC2.rgb,c,clamp(g*1.4+s,0.,1.));c+=g*hi*.25*f;}
 else if(st==9.){vec2 g=vQ*3.2+sd*7.;float n=abs(vn(g)-.5)+abs(vn(g*2.1+4.)-.5)*.5;float l=smoothstep(.13*(1.1-r),.0,n)*smoothstep(1.,.35,r+.2*vn(g*1.4));
  float hot=(1.-smoothstep(.5,1.,a))*smoothstep(0.,.08,a);A=max(l*hot,smoothstep(1.,.2,r)*.6*(1.-smoothstep(.7,1.,a)));c=mix(vec3(.015,.008,.006),mix(vC2.rgb,c,l),l*hot);add=l*hot*.4;}
 else if(st==10.){float ph=an+uTime*7.-6./(r+.12);float n=fbm(vec2(ph*1.6,r*9.))*.6+.5*(.5+.5*sin(ph*2.));float w=smoothstep(.24,.34,r)*smoothstep(1.,.5,r);A=clamp(w*(n*1.5-.15),0.,1.)*smoothstep(0.,.12,a)*(1.-smoothstep(.93,1.,a));c=mix(c,vC2.rgb,smoothstep(.3,.8,r));c+=smoothstep(.4,.3,r)*hi*.7;}
 else if(st==11.){float n=9.,i=floor((an/6.2832+.5)*n+sd),fr=abs(fract((an/6.2832+.5)*n+sd)-.5);float L=.6+.4*h11(i+sd*13.);float s0=mix(.2,.75,a);
  float w=.34*(1.-r/L)*(1.-a*.7);A=smoothstep(w,w-.06,fr)*step(s0*L*.9,r)*step(r,L);c=mix(vC2.rgb,c,smoothstep(w,w*.4,fr));}
 else if(st==12.){float w=.022*vC2.w*f+.004,d=abs(r-.94);A=(smoothstep(w+aa,w*.4,d)+exp(-d*26./max(vC2.w,.4))*.45*smoothstep(1.,.95,r))*min(f*1.6,1.);c=mix(c,vec3(hi),.3*f*smoothstep(w,0.,d))/(1.+vS*.012);}
 else if(st==14.){vec2 g=vQ*vec2(vS,vS*vC2.w)*1.05;vec2 s1=vec2(1.,1.732);vec4 hc=floor(vec4(g,g-vec2(.5,1.))/s1.xyxy)+.5;vec4 hh=vec4(g-hc.xy*s1,g-(hc.zw+.5)*s1);vec2 hp=dot(hh.xy,hh.xy)<dot(hh.zw,hh.zw)?hh.xy:hh.zw;vec2 id=dot(hh.xy,hh.xy)<dot(hh.zw,hh.zw)?hc.xy:hc.zw+9.;
  vec2 ah=abs(hp);float hx=max(dot(ah,vec2(.5,.866)),ah.x),fw=fwidth(g.x)*1.4;float l=smoothstep(.455-fw,.49,hx);float pulse=.5+.5*sin(uTime*3.+id.y*.9+h21(id)*3.);float sw=smoothstep(.12,0.,abs(fract(uTime*.55)*2.6-1.3-vQ.x));
  vec2 e=1.-abs(vQ);float edge=smoothstep(.05,0.,min(e.x,e.y*vC2.w));float open=smoothstep(0.,.04,a)*(1.-smoothstep(.965,1.,a));float blink=a>.84?.55+.45*step(.5,fract(uTime*5.)):1.;
  float born=step(length(vQ*vec2(1.,.5)),open*1.4);A=(l*(.38+.4*sw)+.13+.1*pulse+.22*sw+edge*.7)*born*blink;c=mix(c,vC2.rgb,clamp(l*.5+edge+sw*.4,0.,1.));}
 else if(st==15.){// under a car: dark where it meets the ground, with a thin halo of team light around it
  vec2 e=abs(vQ),p=e*vec2(vC2.w,1.)*vS;float d=length(max(p-vec2(.22,.36),0.)),k=smoothstep(1.,.35,length(e*e));float dk=exp(-d*d*13.)*.86*k,h=exp(-d*3.4)*(1.-dk)*k*k;A=dk+h;c=c*h/max(A,.001);add=h/max(A,.001);}
 else {float k=5.,b=0.;vec3 cc=c;for(int j=0;j<3;j++){float o=float(j);float pr=(.95-.26*o)*smoothstep(o*.06,.28+o*.08,a);float t=an+o*.628+sd;float pe=pr*(.55+.45*pow(abs(cos(t*k*.5)),.55));
   float m=smoothstep(pe+aa,pe-aa,r);float ln=.82+.18*abs(cos(t*k*.5));vec3 pc=mix(vC2.rgb,c,clamp(r/max(pe,.01)*.9-o*.15,0.,1.))*ln;pc=mix(pc,vec3(hi*1.05),smoothstep(.93*pe,.99*pe,r)*.5);cc=mix(cc,pc,m);b=max(b,m);}
  float mid=smoothstep(.13,.09,r)*smoothstep(.1,.3,a);cc=mix(cc,vec3(1.2,.75,.12),mid);A=b*(1.-smoothstep(.6,1.,a+.35*vn(vQ*5.)));c=cc;}
 A=clamp(A,0.,1.)*vC.a;if(A<.003)discard;
 gl_FragColor=vec4(c*A,A*(1.-add));
 ${OUT}
}`;
export class Shapes extends InstPool {
  time = 0;
  x = 0; y = 0; z = 0; nx = 0; ny = 1; nz = 0; delay = 0; life = 1; r0 = 0; r1 = 1; rot = 0; style = 0; alpha = 1; r = 1; g = 1; b = 1; r2 = 1; g2 = 1; b2 = 1;
  param = 1; add = 0.6; grow = 3; spin = 0; seed = 0;
  constructor(shared: Shared, cap: number, order: number, scene: THREE.Object3D, reserved: number) { super(quadGeo(), cap, 6, material(shared, VS, FS), order, scene, reserved); }
  def(style = 0): this { this.style = style; this.nx = this.nz = this.delay = this.rot = this.spin = this.seed = this.r0 = 0; this.ny = 1; this.life = this.r1 = this.alpha = this.param = 1; this.add = 0.6; this.grow = 3; return this; }
  at(x: number, y: number, z: number): this { this.x = x; this.y = y; this.z = z; return this; }
  norm(x: number, y: number, z: number): this { this.nx = x; this.ny = y; this.nz = z; return this; }
  face(): this { return this.norm(0, 0, 0); }
  col(c: RGB, k = 1, c2: RGB = c, k2 = k): this { this.r = c[0] * k; this.g = c[1] * k; this.b = c[2] * k; this.r2 = c2[0] * k2; this.g2 = c2[1] * k2; this.b2 = c2[2] * k2; return this; }
  size(a: number, b = a): this { this.r0 = a; this.r1 = b; return this; }
  private write(o: number, birth: number) {
    const d = this.data;
    d[o] = this.x; d[o + 1] = this.y; d[o + 2] = this.z; d[o + 3] = birth; d[o + 4] = this.nx; d[o + 5] = this.ny; d[o + 6] = this.nz; d[o + 7] = this.life;
    d[o + 8] = this.r0; d[o + 9] = this.r1; d[o + 10] = this.rot; d[o + 11] = this.style; d[o + 12] = this.r; d[o + 13] = this.g; d[o + 14] = this.b; d[o + 15] = this.alpha;
    d[o + 16] = this.r2; d[o + 17] = this.g2; d[o + 18] = this.b2; d[o + 19] = this.param; d[o + 20] = this.add; d[o + 21] = this.grow; d[o + 22] = this.spin; d[o + 23] = this.seed;
  }
  emit() { if (access.calm && SOFT.has(this.style)) this.alpha *= 0.3; const b = this.time + this.delay; this.write(this.next(b + this.life), b); }
  // Keeps a reserved shape alive for this frame only. `age` 0..1 sets how far through its life it looks.
  hold(i: number, age = 0) { this.life = 1; this.write(this.slot(i, this.time + 0.2), this.time - age); }
  hide(i: number) { const o = i * this.vecs * 4; if (this.data[o + 15] !== 0) { this.slot(i, this.time + 0.05); this.data[o + 15] = 0; } }
}
