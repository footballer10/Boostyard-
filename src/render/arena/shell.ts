import * as THREE from 'three';
import { HOOP } from '../../sim/hoop.ts';
import { BLUE, ORANGE, type Theme } from './themes.ts';
import { Geo, clamp01, dims, lerp, noiseTexture, outline, smooth, vec, type Dims, type V3 } from './util.ts';

// Uniform objects shared by every arena material, so one write per frame updates them all.
export interface Shared { [k: string]: THREE.IUniform }
export function sharedUniforms(t: Theme, d: Dims, sky: THREE.Texture | null): Shared {
  return {
    uTime: { value: 0 }, uExcite: { value: 0.3 },
    uPulse: { value: new THREE.Vector4(0, 0, 99, 0) },          // x, z of the goal, seconds since, strength 0..1
    uPulseCol: { value: new THREE.Vector3(1, 1, 1) },
    uBlue: { value: vec(BLUE) }, uOrange: { value: vec(ORANGE) },
    uDim: { value: new THREE.Vector4(d.hx, d.hz, d.h, d.R) }, uOct: { value: new THREE.Vector4(d.ix, d.iz, d.vx, d.vz) },
    uGoal: { value: new THREE.Vector4(d.gd > 0 ? d.gw : -50, d.gd > 0 ? d.gh : -50, d.gd, d.rf) },
    uHoop: { value: new THREE.Vector2(d.hz - HOOP.back * 0.01, d.gd > 0 ? 0 : HOOP.r * 0.01) },
    uSun: { value: dirOf(t.sunAz, t.sunEl) }, uSunCol: { value: vec(t.sunColor, t.sunPower) },
    uKey: { value: dirOf(t.keyAz, t.keyEl) }, uKeyCol: { value: vec(t.key, t.keyPower) },
    uAmbUp: { value: vec(t.sky, t.ambient) }, uAmbDn: { value: vec(t.ground, t.ambient * 0.8) },
    uHaze: { value: vec(t.haze) }, uHazeSun: { value: vec(t.hazeSun) }, uHazeDist: { value: t.hazeDist },
    uStrip: { value: vec(t.strip) }, uSky: { value: sky }, uNoise: { value: noiseTexture() },
  };
}
export function dirOf(az: number, el: number): THREE.Vector3 {
  const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}

export const COMMON_GLSL = /* glsl */`
uniform vec2 uHoop; uniform float uTime,uExcite; uniform vec4 uPulse,uDim,uOct,uGoal; uniform vec3 uPulseCol,uBlue,uOrange,uStrip,uSun,uSunCol,uKey,uKeyCol,uAmbUp,uAmbDn;
vec3 team(float z){ return z>0.?uBlue:uOrange; }
float ln(float sd,float hw){ float f=fwidth(sd)*.8+1e-4; return clamp((hw-abs(sd))/f+.5,0.,1.)*min(1.,2.*hw/f); }
float st(float e,float x){ float f=fwidth(x)+1e-4; return clamp((x-e)/f+.5,0.,1.); }
float ring(vec2 p){ // goal celebration wave running out from the goal
  float d=length(p-uPulse.xy), r=uPulse.z*46.; return uPulse.w*exp(-abs(d-r)*.28)*smoothstep(0.,6.,r); }
float planW(vec2 p){ vec2 a=abs(p); float ic=uOct.x+uOct.w, ec=(a.x+a.y-ic)*.70710678;
  if(a.x>uOct.x&&a.y<=uOct.w) return uDim.w-(a.x-uOct.x);
  if(a.y>uOct.y&&a.x<=uOct.z) return uDim.w-(a.y-uOct.y);
  if(ec>0.){ vec2 q=a-ec*.70710678; if(q.x>uOct.x) return uDim.w-length(a-uOct.xw); if(q.y>uOct.y) return uDim.w-length(a-uOct.zy); return uDim.w-ec; }
  return uDim.w-max(max(a.x-uOct.x,a.y-uOct.y),ec); }
`;
const SHADOW_VS = /* glsl */`
#include <common>
#include <shadowmap_pars_vertex>
`;
const SHADOW_VS_MAIN = /* glsl */`
#include <beginnormal_vertex>
#include <defaultnormal_vertex>
#include <begin_vertex>
#include <project_vertex>
#include <worldpos_vertex>
#include <shadowmap_vertex>
`;
const SHADOW_FS = /* glsl */`
#include <common>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
`;
export function litMaterial(shared: Shared, own: Shared, vs: string, vsMain: string, fs: string, opt: Partial<THREE.ShaderMaterialParameters> = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...shared, ...own }, lights: true,
    vertexShader: `${SHADOW_VS}\n${vs}\nvoid main(){ ${SHADOW_VS_MAIN}\n${vsMain} }`,
    fragmentShader: `${SHADOW_FS}\n${COMMON_GLSL}\n${fs}`, ...opt,
  });
  return m;
}

const FLOOR_FS = /* glsl */`
uniform sampler2D uNoise; uniform samplerCube uSky; uniform vec3 uA,uB,uLine,uCrowd; uniform vec2 uGloss; varying vec3 vW;
float hexLine(vec2 p,float s){ p/=s; const vec2 r=vec2(1.,1.7320508); vec2 h=r*.5; vec2 a=mod(p,r)-h,b=mod(p-h,r)-h; vec2 g=dot(a,a)<dot(b,b)?a:b; g=abs(g); return (.5-max(dot(g,r*.5),g.x))*s; }
float sbox(vec2 p,vec2 b){ vec2 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,q.y),0.); }
vec3 mirror(vec3 p,vec3 r,float rough){
  vec2 sg=sign(r.xz), ar=max(abs(r.xz),1e-3); vec2 tt=(uDim.xy-sg*p.xz)/ar; float tc=(uOct.x+uOct.w+uDim.w*1.41421356-dot(sg,p.xz))/(ar.x+ar.y);
  float t=min(min(tt.x,tt.y),tc); vec3 q=p+r*t; float h=q.y, e=rough*(.25+t*.07);
  vec3 tm=team(q.z)*smoothstep(0.,.35,abs(q.z)/uDim.y);
  vec3 c=textureLod(uSky,r,1.+rough*4.).rgb; c=c*c*2.*smoothstep(6.,17.+e,h);
  c+=uCrowd*smoothstep(5.,7.,h)*(1.-smoothstep(14.,20.,h));
  c+=(uStrip*.5+tm*1.4)*exp(-abs(h-5.4)/(.5+e))*(.6/(.6+e))*1.6;
  c+=(uStrip+tm)*.8*exp(-abs(h-4.3)/(.12+e*.6))*(.2/(.2+e*.6))*2.;
  if(tt.y<=min(tt.x,tc)){ float gx=abs(q.x)-uGoal.x, gy=h-uGoal.y, m=max(gx,gy);
    c=mix(c,team(q.z)*.9,1.-smoothstep(-e-.1,e+.1,m)); c+=team(q.z)*4.*exp(-abs(m)/(.14+e*.7))*(.3/(.3+e)); }
  return c; }
void main(){
  vec2 p=vW.xz, a=abs(p); vec2 sc=uDim.xy/vec2(40.96,51.2); float w=planW(p), endz=uDim.y-a.y;
  bool inGoal=a.y>uDim.y-uGoal.w&&a.x<uGoal.x;
  vec3 V=normalize(cameraPosition-vW); float dist=length(cameraPosition-vW);
  vec4 nz=texture2D(uNoise,p*.021), nf=texture2D(uNoise,p*.33), ng=texture2D(uNoise,p*1.37+.3);
  vec3 N=vec3(0.,1.,0.); vec3 tm=team(p.y); float zf=a.y/uDim.y;
  vec3 c; float gloss=uGloss.x, rough=uGloss.y; vec3 em=vec3(0.);
#if STYLE==0
  float b=p.y/(uDim.y/9.), tri=abs(fract(b*.5+.25)-.5)*2.; float mow=smoothstep(.5-.02-fwidth(b),.5+.02+fwidth(b),tri);
  float bx=p.x/(uDim.x/7.), trx=abs(fract(bx*.5)-.5)*2.; float mx=smoothstep(.5-.02-fwidth(bx),.5+.02+fwidth(bx),trx);
  c=mix(uA,uB,mow*.72+mx*.28);
  float near=exp(-dist*.05);
  c*=1.+(nf.r-.5)*.34+(ng.r-.5)*.62*near; c*=.94+.12*nz.g;
  N=normalize(vec3((nf.r-.5)*.22,1.,(ng.r-.5)*.22));
  c*=1.+.10*(1.-smoothstep(0.,.05,hexLine(p,3.2))) * near;
#elif STYLE==1
  vec2 g=abs(fract(p/3.2)-.5)*3.2; float seam=max(ln(1.6-g.x,.035),ln(1.6-g.y,.035));
  vec2 id=floor(p/3.2); float cell=fract(sin(dot(id,vec2(12.98,78.2)))*43758.5);
  c=mix(uA,uB,cell)*(.85+.35*nf.r);
  float pud=smoothstep(.42,.62,nz.g+.12*nf.g); rough=mix(.75,.10,pud); gloss=mix(.45,1.,pud); c*=mix(1.,.55,pud);
  em+=mix(vec3(.10,.35,1.),vec3(1.,.12,.75),smoothstep(.2,.8,nz.r+.0*cell))*seam*.35*(.5+.5*zf);
  float rp=uTime*1.6; vec2 rc=p*1.1; vec2 ri=floor(rc), rf2=fract(rc)-.5; float rh=fract(sin(dot(ri,vec2(41.3,17.7)))*9147.3); float ra=fract(rp*.7+rh); 
  float rr=(length(rf2+(rh-.5)*.3)-ra*.36); float rip=exp(-rr*rr*1400.)*(1.-ra)*pud*exp(-dist*.09); N=normalize(vec3(rf2.x*rip*1.6+(nf.r-.5)*.03,1.,rf2.y*rip*1.6+(ng.r-.5)*.03));
#elif STYLE==2
  c=mix(uA,uB,smoothstep(.3,.7,nz.g)); vec4 n4=texture2D(uNoise,p*.055+.37), n5=texture2D(uNoise,p.yx*.12);
  c+=vec3(.55,.75,.85)*(n4.b*.20+n5.b*.13)*(.4+.6*exp(-dist*.03)); c*=.92+.16*nf.r;
  float hx=hexLine(p,6.4); c*=1.+.22*(1.-smoothstep(0.,.10+fwidth(hx),hx));
  float snow=smoothstep(.0,1.,(nz.g*1.1+nf.g*.5-.35)*1.4-smoothstep(uGoal.w-.3,uGoal.w+5.5,w)*1.25); c=mix(c,vec3(.70,.82,.93)*(.9+.2*ng.r),snow*.92); gloss*=1.-snow*.85; rough+=snow*.5;
  N=normalize(vec3((nf.r-.5)*.05+(n5.b)*.05,1.,(ng.r-.5)*.05));
#elif STYLE==3
  vec2 q=vec2(p.x+p.y,p.x-p.y)/5.12; vec2 fq=fract(q); vec2 iq=floor(q); float chk=mod(iq.x+iq.y,2.);
  vec2 fw=fwidth(q); float ex=min(fq.x,1.-fq.x), ey=min(fq.y,1.-fq.y); float k=clamp(min(ex/fw.x,ey/fw.y),0.,1.); c=mix(uA,uB,mix(.5,chk,k));
  c*=.80+.4*nf.r; c*=.84+.34*nz.g; vec4 n4=texture2D(uNoise,p*.06); c+=vec3(.30,.16,.07)*(1.-smoothstep(0.,.35,n4.a))*.22;
  float sand=smoothstep(.15,.95,(nz.g+nf.g*.35)-smoothstep(uGoal.w-.2,uGoal.w+4.5,w)*.95); c=mix(c,vec3(.60,.33,.17)*(.8+.4*nf.r),sand*.85); gloss*=1.-sand;
  N=normalize(vec3((nf.r-.5)*.3,1.,(ng.r-.5)*.3));
#else
  float hx=hexLine(p,5.12); vec2 hp=p/5.12; c=mix(uA,uB,smoothstep(.35,.65,nz.g)); float f=fwidth(hx);
  float seam=1.-smoothstep(.04,.04+f*1.2+.02,hx); float inner=ln(hx-.32,.03); c*=.9+.2*nf.r; c*=1.+.35*inner; c*=1.-.65*seam*min(1.,.12/f);
  em+=uStrip*ln(hx,.05)*.16*smoothstep(.55,.75,nz.g); c*=1.+.10*n2x(p); 
#endif
  // team colour builds up towards each goal
  vec2 e=vec2(p.x,a.y-uDim.y)/sc; float b1=sbox(e,vec2(13.2,9.)), b2=sbox(e,vec2(21.5,18.5)); bool gl=uGoal.x>0.;
  float lum=dot(c,vec3(.3,.6,.1)); float zone=gl?max((1.-st(0.,b2))*.34,(1.-st(0.,b1))*.60):0.; if(inGoal) zone=.8; float hd=uHoop.y>0.?length(vec2(p.x,a.y-uHoop.x))-uHoop.y:99.; zone=max(zone,1.-st(0.,hd)); float paint=max(zone,smoothstep(.15,.9,zf)*.16);
  c=mix(c,(tm*.19+vec3(.010))*(.55+lum*4.0),paint);
  // light falling from the rigs
  float pool=.86+.20*cos(p.x/sc.x*.12)*cos((a.y/sc.y-24.)*.105)+.12*exp(-dot(p,p)*.004);
  float sh=getShadowMask();
  vec3 key=uKeyCol*max(dot(N,uKey),0.)*sh; float ao=smoothstep(-.4,3.4,w)*.35+.65; if(inGoal) ao=.8;
  vec3 light=key*pool+mix(uAmbDn,uAmbUp,.75)*ao;
  // goal light spilling onto the pitch
  float gd=length(vec2(max(a.x-uGoal.x,0.),max(endz,0.))); if(!gl) gd=max(hd,0.); float spill=1./(1.+gd*gd*.06);
  light+=tm*spill*(1.5+3.*uPulse.w*step(0.,uPulse.y*p.y))*(inGoal?1.1:.75);
  light+=(uStrip*.35+tm*.5)*exp(-max(w-uGoal.w,0.)*.7)*.35;
  vec3 colr=c*light*.55;
  // markings
  float L=0.,G=0.; vec2 q0=p; float r=length(p/sc), dl;
  #define MK(d,hw) dl=(d); L=max(L,ln(dl,hw)); G=max(G,exp(-abs(dl)*2.6));
  float half1=1.; MK(r-10.4,.13)
  if(r>10.4){ MK(p.y,.12) }
    if(uGoal.x>0.&&!inGoal){ MK(b1,.11) MK(b2,.11) if(b2>0.){ MK(length(e-vec2(0.,-13.6))-9.2,.11) } }
  if(uHoop.y>0.){ MK(hd-.5,.12) }
  L*=step(uGoal.w+.3,w)*(inGoal?0.:1.); G*=smoothstep(uGoal.w,uGoal.w+.6,w)*(inGoal?0.:1.);
  { dl=w-uGoal.w-.55; float pl=ln(dl,.13)*(inGoal?0.:1.); L=max(L,pl); G=max(G,exp(-abs(dl)*2.6)*(inGoal?0.:1.)); }
  if(uGoal.x>0.&&a.x<uGoal.x){ dl=a.y-uDim.y; L=max(L,ln(dl,.16)); G=max(G,exp(-abs(dl)*2.)); }
  // centre emblem: arrows for both sides
  float em1=0.; if(r<9.9){ float k=a.y+a.x*.62; em1=(ln(k-3.1,.42)+ln(k-5.1,.32)+ln(k-6.7,.2))*step(.6,a.y+.0)*(1.-smoothstep(8.6,9.4,r)); em1+=ln(r-1.1,.16)*2.; }
  vec3 lc=mix(uLine,tm*1.5+uLine*.12,smoothstep(.10,.62,zf)*.8); if(r<10.8) lc=mix(uLine,tm*1.4+uLine*.2,smoothstep(.0,1.5,a.y)*.7);
  float wv=ring(p);
  colr=mix(colr,lc*(.62+.35*sh)*1.05,L*.93); colr=mix(colr,lc*.55,min(em1,1.)*.34); em+=lc*(G*.075+L*.18+em1*.05);
  em+=uPulseCol*wv*(.45+L*2.);
  // sheen and reflections
  vec3 R=reflect(-V,N); R.y=max(R.y,.004); float ndv=max(dot(N,V),0.); float F=.035+.965*pow(1.-ndv,5.);
  vec3 H=normalize(uKey+V); float sp=pow(max(dot(N,H),0.),mix(220.,14.,min(rough,1.)))*mix(1.6,.10,min(rough,1.));
  vec3 mr=mirror(vW,normalize(R),rough);
  colr=mix(colr,mr,min(F*gloss,.85))+uKeyCol*sp*sh*gloss*.5;
  gl_FragColor=vec4(colr+em,1.);
}`;

const WALL_VS = 'attribute vec4 aw; varying vec4 vA; varying vec3 vW,vN;';
const WALL_FS = /* glsl */`
uniform vec3 uWall,uWallHi; uniform float uRib; uniform samplerCube uSky; varying vec4 vA; varying vec3 vW,vN;
void main(){
  // vA: metres along the wall, metres up the profile from the floor edge, 0..1 up the solid part, height of the glass line
  vec3 N=normalize(vN), V=normalize(cameraPosition-vW); float s=vA.x, u=vA.y, f=vA.z, y=vW.y;
  vec3 tm=team(vW.z); float zf=abs(vW.z)/uDim.y; float tint=smoothstep(.06,.4,zf);
  float cell=s/uRib, fc=abs(fract(cell)-.5)*uRib; float top=vA.w-y;
  vec3 c=mix(uWall,uWallHi,smoothstep(0.,1.,f)*.45);
  c=mix(c,tm*.34,tint*.34*(1.-.5*f));
  // sweeping blades of colour that climb the ramp towards the goals
  float dirz=sign(vW.z)*sign(vN.x*vW.z+1e-5); float sw=(s*(vN.x>0.?1.:-1.)*sign(1.)+0.)/uRib; float k=fract(cell*2.+u*.16*(vN.x>0.?1.:-1.)); float blade=smoothstep(.0,.0+fwidth(cell)*3.+.01,k)*(1.-st(.42,k));
  c*=1.+.55*blade*(1.-f*.5);
  float seam=max(ln(fract(cell*1.+.5)*uRib-uRib*.5,.03),ln(u-4.6,.025)); c*=1.-.45*seam;
  float sh=getShadowMask(); vec3 light=uKeyCol*max(dot(N,uKey),0.)*sh*.8+mix(uAmbDn,uAmbUp,N.y*.5+.5);
  vec3 colr=c*light*.6;
  // light strips
  vec3 lc=mix(uStrip,tm*1.25,tint*.85);
  float rib=ln(uRib*.5-fc,.075), ribG=exp(-abs(uRib*.5-fc)*2.2);
  float base=ln(u-.28,.07), topL=ln(top-.16,.10); float run=.5+.5*sin(cell*6.2831*.5-uTime*1.2);
  colr+=lc*(rib*(1.5-.7*f)+ribG*.10+base*1.7+exp(-u*1.3)*.17+topL*2.0+exp(-abs(top-.16)*2.4)*.22);
  vec2 g=vec2(max(abs(vW.x)-uGoal.x,0.),max(y-uGoal.y,0.)); if(abs(vW.z)>uDim.y-uGoal.w-.1&&uGoal.x>0.){ float gd=length(g); colr+=tm*(exp(-gd*.55)*.75+exp(-gd*2.6)*.8)*(1.+uPulse.w*2.*step(0.,uPulse.y*vW.z)); }
  colr+=uPulseCol*ring(vW.xz)*(.35+rib+topL*2.);
  float F=.04+.8*pow(1.-max(dot(N,V),0.),5.); vec3 R=reflect(-V,N); vec3 sk=textureLod(uSky,R,4.).rgb; colr+=sk*sk*2.*F*.5*step(0.,R.y+.2);
  gl_FragColor=vec4(colr,1.);
}`;
const GLASS_FS = /* glsl */`
uniform vec3 uFrame,uGlass; uniform float uRib,uGA; varying vec4 vA; varying vec3 vW,vN;
void main(){
  vec3 N=normalize(vN), V=normalize(cameraPosition-vW); float ndv=abs(dot(N,V)); float s=vA.x,y=vW.y;
  vec3 tm=team(vW.z); float tint=smoothstep(.1,.6,abs(vW.z)/uDim.y); float line,glow=0.;
#ifdef CEIL
  vec2 g=vW.xz/uRib; vec2 q=(abs(fract(g)-.5)); line=max(ln((.5-q.x)*uRib,.05),ln((.5-q.y)*uRib,.05))*.7;
#else
  float cell=s/uRib, fc=(.5-abs(fract(cell)-.5))*uRib; line=ln(fc,.06);
  line=max(line,ln(y-9.4,.05)); line=max(line,ln(y-14.2,.05)*.8); 
  glow=exp(-fc*1.6)*.05*(1.-smoothstep(4.,16.,y))+exp(-(y-vA.w)*.5)*.05;
#endif
  float fr=pow(1.-ndv,3.);
  float stx=fract((s+y*.8)*.043); float streak=smoothstep(.0,.02,stx)*(1.-smoothstep(.16,.18,stx))+.6*smoothstep(.22,.23,stx)*(1.-smoothstep(.27,.28,stx));
#ifdef CEIL
  streak=0.;
#endif
  vec3 fc3=mix(uFrame,tm*1.2+uFrame*.15,tint*.6); float wv=ring(vW.xz)*.8;
  float dist=length(cameraPosition-vW); float a=line*uGA*(.55+.45*smoothstep(80.,10.,dist));
  vec3 add=uGlass*(fr*.09+streak*.014)+fc3*glow+uPulseCol*wv*(.10+line*.8);
  if(uGoal.x>0.&&abs(vW.z)>uDim.y-.1){ vec2 gq=vec2(max(abs(vW.x)-uGoal.x,0.),max(y-uGoal.y,0.)); add+=tm*exp(-length(gq)*.8)*.35; }
  gl_FragColor=vec4(fc3*.62*a+add,a);
}`;
const GOAL_FS = /* glsl */`
uniform float uInset; varying vec4 vA; varying vec3 vW,vN;
// net drawn as a layer floating in front of a lit shell, with its own soft shadow behind it
vec2 net(vec2 q){ q=vec2(q.x+q.y,q.x-q.y)*.70710678/.62; vec2 g=(.5-abs(fract(q)-.5))*.62; float l=max(ln(g.x,.024),ln(g.y,.024)); vec2 kn=smoothstep(vec2(.1),vec2(0.),g); return vec2(l,max(smoothstep(.09,0.,g.x),smoothstep(.09,0.,g.y))); }
void main(){
  vec3 N=normalize(vN), V=normalize(cameraPosition-vW); vec3 an=abs(N); vec3 tm=team(vW.z); float dep=vA.y;
  vec3 off=V*min(uInset/max(dot(N,V),.12),1.4); vec3 P=vW+off;
  vec2 q=an.x>max(an.y,an.z)?vec2(P.z,P.y):(an.y>an.z?vec2(P.x,P.z):P.xy), q2=an.x>max(an.y,an.z)?vec2(vW.z,vW.y):(an.y>an.z?vW.xz:vW.xy);
  float isFloor=step(.5,N.y)*step(vW.y,1.);
  vec3 c=tm*.085*(1.+.6*dep)+vec3(.006,.008,.016);
  // light bars round the shell
  float bk=uGoal.z-.75; float d1=abs(vA.z-3.0), d2=abs(vA.z-bk);
  float bar=ln(vA.z-3.0,.07)+ln(vA.z-bk,.10)*(1.-isFloor); c+=tm*(bar*1.8+exp(-d1*1.5)*.22+exp(-d2*1.1)*.34);
  // back wall: soft glow and arrows
  if(an.z>.8){ float k=abs(vW.x)*.55+vW.y; float ar=st(.5,fract(k*.42-uTime*.35)); c+=tm*(.10+.10*ar)*(1.-smoothstep(3.,9.,abs(vW.x)))+tm*.16*exp(-vW.y*.5); }
  c*=1.+1.6*uPulse.w*step(0.,uPulse.y*vW.z)*(.6+.4*sin(uTime*22.)); 
  vec2 n1=net(q),n2=net(q2); c*=1.-.45*n2.y;
  vec3 nc=mix(vec3(.75,.80,.9),tm+.25,.35)*(.30+.35*exp(-dep*.12)+.25*max(N.y,0.));
  c=mix(c,nc,n1.x*.85*(1.-isFloor));
  gl_FragColor=vec4(c,1.);
}`;
const FRAME_FS = /* glsl */`
varying vec4 vA; varying vec3 vW,vN;
void main(){ vec3 tm=team(vW.z); vec3 V=normalize(cameraPosition-vW); float f=max(dot(normalize(vN),V),0.); float p=uPulse.w*step(0.,uPulse.y*vW.z);
  float run=smoothstep(.82,1.,fract(vA.x*.045-uTime*.45)); vec3 c=mix(tm*2.0,tm*1.5+vec3(1.25),smoothstep(.45,1.,f)*.75)*(1.+.5*run+p*1.5*(.5+.5*sin(uTime*25.)));
  gl_FragColor=vec4(c,1.); }`;

export interface Shell { group: THREE.Group; d: Dims; ribs: number; length: number; glassLine: (x: number, z: number) => number }

export function buildShell(shape: import('../../sim/arena.ts').ArenaShape, t: Theme, shared: Shared, crowdGlow: THREE.Vector3): Shell {
  const d = dims(shape), goals = d.gd > 0, group = new THREE.Group();
  const own = { uRib: { value: 8.5 } };
  // height where solid wall ends and glass starts: low along the sides, sweeping up beside each goal
  const lowG = Math.min(4.3, d.h * 0.3), highG = d.gh + 1.9;
  const glassLine = (x: number, z: number) => (goals && Math.abs(z) > d.hz - 0.5 ? lerp(highG, lowG, smooth(d.gw + 2.2, d.gw + 7.5, Math.abs(x))) : lowG);
  const brk = goals ? [d.gw, d.gw + 2.2, d.gw + 3.2, d.gw + 4.2, d.gw + 5.2, d.gw + 6.3, d.gw + 7.5] : [];
  const O = outline(d, 6, 8, brk), len = O[O.length - 1].s, ribs = Math.max(8, Math.round(len / 8.5 / 4) * 4);
  own.uRib.value = len / ribs;

  // floor
  {
    const pos: number[] = [0, 0, 0], idx: number[] = [], o = O.slice(0, -1);
    for (const p of o) pos.push(p.x, 0, p.z);
    for (let i = 0; i < o.length; i++) idx.push(0, ((i + 1) % o.length) + 1, i + 1);
    if (goals) for (const sg of [1, -1]) {
      const b = pos.length / 3, z0 = d.hz, z1 = d.hz + d.gd - d.gr; pos.push(-d.gw, 0, sg * z0, d.gw, 0, sg * z0, d.gw, 0, sg * z1, -d.gw, 0, sg * z1);
      if (sg > 0) idx.push(b, b + 2, b + 1, b, b + 3, b + 2); else idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const nn = new Float32Array(pos.length); for (let i = 1; i < nn.length; i += 3) nn[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setIndex(idx);
    const m = litMaterial(shared, { uA: { value: vec(t.floorA) }, uB: { value: vec(t.floorB) }, uLine: { value: vec(t.line) }, uCrowd: { value: crowdGlow }, uGloss: { value: new THREE.Vector2(t.gloss, t.rough) } },
      'varying vec3 vW;', 'vW=worldPosition.xyz;', FLOOR_FS.replace('n2x(p)', '0.'), { defines: { STYLE: t.floorStyle } });
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.name = 'floor'; group.add(mesh);
  }
  // walls
  const solid = new Geo(), glass = new Geo(), ceil = new Geo();
  const RS = 10, arc = (d.rf * Math.PI) / 2, cAt = d.h - d.rc;
  const put = (g: Geo, p: { x: number; z: number; nx: number; nz: number; s: number }, w: number, y: number, nh: number, ny: number, u: number, f: number, gl: number) => {
    g.kind = [p.s, u, f, gl]; return g.v([p.x + p.nx * w, y, p.z + p.nz * w], [p.nx * nh, ny, p.nz * nh]);
  };
  const isMouth = (i: number) => goals && Math.abs(O[i].z) > d.hz - 1e-3 && Math.abs(O[i + 1].z) > d.hz - 1e-3 && Math.abs(O[i].x) <= d.gw + 1e-3 && Math.abs(O[i + 1].x) <= d.gw + 1e-3;
  for (let i = 0; i + 1 < O.length; i++) {
    const mouth = isMouth(i), A = O[i], B = O[i + 1], ga = glassLine(A.x, A.z), gb = glassLine(B.x, B.z);
    const strip = (g: Geo, rows: ((p: typeof A, gl: number) => number)[]) => {
      let a = rows[0](A, ga), b = rows[0](B, gb);
      for (let r = 1; r < rows.length; r++) { const a2 = rows[r](A, ga), b2 = rows[r](B, gb); g.tri(a, b, b2); g.tri(a, b2, a2); a = a2; b = b2; }
    };
    const rowsS: ((p: typeof A, gl: number) => number)[] = [];
    if (!mouth) for (let r = 0; r <= RS; r++) { const an = (r / RS) * Math.PI * 0.5; rowsS.push((p, gl) => { const y = d.rf * (1 - Math.cos(an)); return put(solid, p, d.rf * (1 - Math.sin(an)), y, Math.sin(an), Math.cos(an), d.rf * an, y / gl, gl); }); }
    else rowsS.push((p, gl) => put(solid, p, 0, d.gh, 1, 0, arc + d.gh - d.rf, d.gh / gl, gl));
    rowsS.push((p, gl) => put(solid, p, 0, gl, 1, 0, arc + gl - d.rf, 1, gl));
    strip(solid, rowsS);
    const rowsG: ((p: typeof A, gl: number) => number)[] = [(p, gl) => put(glass, p, 0, gl, 1, 0, 0, 0, gl)];
    for (let r = 0; r <= RS; r++) { const an = (r / RS) * Math.PI * 0.5; rowsG.push((p, gl) => put(glass, p, d.rc * (1 - Math.cos(an)), cAt + d.rc * Math.sin(an), Math.cos(an), -Math.sin(an), 0, 1, gl)); }
    strip(glass, rowsG);
    ceil.kind = [0, 0, 0, 0];
    const c0 = ceil.v([0, d.h, 0], [0, -1, 0]), c1 = ceil.v([A.x + A.nx * d.rc, d.h, A.z + A.nz * d.rc], [0, -1, 0]), c2 = ceil.v([B.x + B.nx * d.rc, d.h, B.z + B.nz * d.rc], [0, -1, 0]); ceil.tri(c0, c1, c2);
  }
  // cut ends of the ramp either side of each goal
  if (goals) for (const sz of [1, -1]) for (const sx of [1, -1]) {
    solid.kind = [0, 4, 0.5, 40]; const n: V3 = [-sx, 0, 0], c = solid.v([sx * d.gw, 0, sz * d.hz], n);
    let prev = -1; for (let r = 0; r <= RS; r++) { const an = (r / RS) * Math.PI * 0.5, v = solid.v([sx * d.gw, d.rf * (1 - Math.cos(an)), sz * (d.hz - d.rf * (1 - Math.sin(an)))], n); if (prev >= 0) solid.tri(c, prev, v); prev = v; }
  }
  const toGeo = (g: Geo) => { const b = g.build(); b.setAttribute('aw', b.getAttribute('aux')); b.deleteAttribute('aux'); b.deleteAttribute('color'); b.deleteAttribute('uv'); return b; };
  const vmain = 'vW=worldPosition.xyz; vN=normal; vA=aw;';
  const wm = new THREE.Mesh(toGeo(solid), litMaterial(shared, { ...own, uWall: { value: vec(t.wall) }, uWallHi: { value: vec(t.wallHi) } }, WALL_VS, vmain, WALL_FS));
  wm.receiveShadow = true; wm.name = 'wall'; group.add(wm);
  const plainVS = 'attribute vec4 aw; varying vec4 vA; varying vec3 vW,vN; void main(){ vA=aw; vN=normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }';
  const glassMat = (ce: boolean) => new THREE.ShaderMaterial({
    uniforms: { ...shared, ...own, uFrame: { value: vec(t.frame) }, uGlass: { value: vec(t.glass) }, uGA: { value: t.glassLine } }, vertexShader: plainVS, fragmentShader: COMMON_GLSL + GLASS_FS, defines: ce ? { CEIL: 1 } : {},
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const gm = new THREE.Mesh(toGeo(glass), glassMat(false)), cm = new THREE.Mesh(toGeo(ceil), glassMat(true)); gm.name = 'glass'; cm.name = 'ceiling'; gm.renderOrder = 5; cm.renderOrder = 4; group.add(gm, cm);

  if (goals) {
    // goal boxes: rings of shrinking rectangles, exactly the physics shape
    const g = new Geo(), rings: [number, number][] = [[0, 0]]; const flat = d.gd - d.gr;
    for (const k of [0.33, 0.66, 1]) rings.push([flat * k, 0]);
    for (let i = 1; i <= 6; i++) { const a = (i / 6) * Math.PI * 0.5; rings.push([flat + d.gr * Math.sin(a), d.gr * (1 - Math.cos(a))]); }
    for (const sz of [1, -1]) {
      const at = (dep: number, ins: number, face: number, end: number, an: number): number => {
        const x = d.gw - ins, y1 = d.gh - ins, y0 = ins, z = sz * (d.hz + dep), ca = Math.cos(an), sa = Math.sin(an) * -sz;
        g.kind = [0, dep, dep, 0];
        if (face === 0) return g.v([x, end ? y1 : y0, z], [-ca, 0, sa]);
        if (face === 1) return g.v([end ? -x : x, y1, z], [0, -ca, sa]);
        if (face === 2) return g.v([-x, end ? y0 : y1, z], [ca, 0, sa]);
        return g.v([end ? x : -x, y0, z], [0, ca, sa]);
      };
      for (let r = 0; r + 1 < rings.length; r++) for (let f = 0; f < 4; f++) {
        if (f === 3 && r < 3) continue;     // flat floor is part of the pitch
        const an0 = r <= 3 ? 0 : ((r - 3) / 6) * Math.PI * 0.5, an1 = r + 1 <= 3 ? 0 : ((r + 1 - 3) / 6) * Math.PI * 0.5;
        const a = at(rings[r][0], rings[r][1], f, 0, an0), b = at(rings[r][0], rings[r][1], f, 1, an0), c = at(rings[r + 1][0], rings[r + 1][1], f, 1, an1), e = at(rings[r + 1][0], rings[r + 1][1], f, 0, an1);
        g.tri(a, b, c); g.tri(a, c, e);
      }
      const x = d.gw - d.gr, y0 = d.gr, y1 = d.gh - d.gr, z = sz * (d.hz + d.gd); g.kind = [0, d.gd, d.gd, 0]; g.quad([-x, y0, z], [x, y0, z], [x, y1, z], [-x, y1, z], [0, 0, -sz]);
    }
    const gmesh = new THREE.Mesh(toGeo(g), new THREE.ShaderMaterial({ uniforms: { ...shared, uInset: { value: 0.32 } }, vertexShader: plainVS, fragmentShader: COMMON_GLSL + GOAL_FS })); gmesh.name = 'goals'; group.add(gmesh);
    // glowing frame: follows the ramp edge, up the post and over the bar
    const fr = new Geo(), rad = 0.13, SID = 8;
    for (const sz of [1, -1]) {
      const path: V3[] = []; const N = 7;
      for (let r = 0; r <= N; r++) { const an = (r / N) * Math.PI * 0.5; path.push([d.gw, d.rf * (1 - Math.cos(an)), sz * (d.hz - d.rf * (1 - Math.sin(an)))]); }
      const cr = 0.16; path.push([d.gw, d.gh - cr, sz * d.hz], [d.gw - cr * 0.3, d.gh - cr * 0.3, sz * d.hz], [d.gw - cr, d.gh, sz * d.hz]);
      const back = path.map((p): V3 => [-p[0], p[1], p[2]]).reverse(); path.push(...back);
      let s = 0, prev: number[] = []; const T = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3(1, 0, 0);
      path.forEach((p, i) => {
        const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
        if (i) s += Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1], p[2] - path[i - 1][2]);
        W.set(0, 0, 1); if (Math.abs(T.z) > 0.7) W.set(0, 1, 0); U.crossVectors(T, W).normalize(); W.crossVectors(U, T);
        const cur: number[] = [];
        for (let k = 0; k <= SID; k++) { const an = (k / SID) * Math.PI * 2, c = Math.cos(an), q = Math.sin(an), nx = U.x * c + W.x * q, ny = U.y * c + W.y * q, nz = U.z * c + W.z * q; fr.kind = [s, 0, 0, 0]; cur.push(fr.v([p[0] + nx * rad, p[1] + ny * rad, p[2] + nz * rad], [nx, ny, nz])); }
        // ring starting directions can turn between segments, so join each point to the nearest one on the last ring
        if (prev.length) {
          let best = 0, bd = 1e9; for (let k = 0; k < SID; k++) { const A = prev[0] * 3, B = cur[k] * 3, q = (fr.nor[A] - fr.nor[B]) ** 2 + (fr.nor[A + 1] - fr.nor[B + 1]) ** 2 + (fr.nor[A + 2] - fr.nor[B + 2]) ** 2; if (q < bd) { bd = q; best = k; } }
          const A1 = prev[1] * 3, B1 = cur[(best + 1) % SID] * 3, B2 = cur[(best + SID - 1) % SID] * 3;
          const e = (B: number) => (fr.nor[A1] - fr.nor[B]) ** 2 + (fr.nor[A1 + 1] - fr.nor[B + 1]) ** 2 + (fr.nor[A1 + 2] - fr.nor[B + 2]) ** 2; const dir = e(B1) <= e(B2) ? 1 : -1;
          for (let k = 0; k < SID; k++) { const m = (j: number) => cur[(((best + dir * j) % SID) + SID) % SID]; fr.tri(prev[k], prev[k + 1], m(k + 1)); fr.tri(prev[k], m(k + 1), m(k)); }
        }
        prev = cur;
      });
    }
    const fm = new THREE.Mesh(toGeo(fr), new THREE.ShaderMaterial({ uniforms: { ...shared }, vertexShader: plainVS, fragmentShader: COMMON_GLSL + FRAME_FS })); fm.name = 'goalframe'; group.add(fm);
  }
  if (!goals) {
    // hoops mode: a glowing ring with a net hanging to the floor in front of each end wall, the same shape the ball hits
    const r = HOOP.r * 0.01, tube = HOOP.tube * 0.01, y = HOOP.z * 0.01, SEG = 64, ringG = new Geo(), netG = new Geo();
    for (const sz of [1, -1]) {
      const cz = sz * (d.hz - HOOP.back * 0.01);
      for (let i = 0; i < SEG; i++) {
        const a = [(i / SEG) * Math.PI * 2, ((i + 1) / SEG) * Math.PI * 2];
        for (let k = 0; k < 10; k++) {
          const P = (t: number, f: number): number => { const n: V3 = [Math.cos(t) * Math.cos(f), Math.sin(f), Math.sin(t) * Math.cos(f)]; ringG.kind = [t * r, 0, 0, 0]; return ringG.v([Math.cos(t) * r + n[0] * tube, y + n[1] * tube, cz + Math.sin(t) * r + n[2] * tube], n); };
          const f0 = (k / 10) * Math.PI * 2, f1 = ((k + 1) / 10) * Math.PI * 2, q = [P(a[0], f0), P(a[1], f0), P(a[1], f1), P(a[0], f1)]; ringG.tri(q[0], q[1], q[2]); ringG.tri(q[0], q[2], q[3]);
        }
        const N = (t: number, h: number): number => { netG.kind = [t / (Math.PI * 2), h, 0, 0]; return netG.v([Math.cos(t) * r, h, cz + Math.sin(t) * r], [Math.cos(t), 0, Math.sin(t)]); };
        const q = [N(a[0], 0), N(a[1], 0), N(a[1], y), N(a[0], y)]; netG.tri(q[0], q[1], q[2]); netG.tri(q[0], q[2], q[3]);
      }
    }
    const rm = new THREE.Mesh(toGeo(ringG), new THREE.ShaderMaterial({ uniforms: { ...shared }, vertexShader: plainVS, fragmentShader: COMMON_GLSL + FRAME_FS })); rm.name = 'hoops';
    const nm = new THREE.Mesh(toGeo(netG), new THREE.ShaderMaterial({ uniforms: { ...shared, uTop: { value: y } }, vertexShader: plainVS, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      fragmentShader: `${COMMON_GLSL} uniform float uTop; varying vec4 vA; varying vec3 vW,vN; void main(){ vec3 tm=team(vW.z); vec2 q=vec2(vA.x*64.,vA.y*1.42); q=vec2(q.x+q.y,q.x-q.y)*.5; vec2 g=.5-abs(fract(q)-.5); float l=max(ln(g.x,.032),ln(g.y,.032)); float h=vA.y/uTop; float ends=ln(vA.y-.1,.05); float gl=pow(h,3.)*.20+exp(-vA.y*2.2)*.16; float hit=1.+uPulse.w*2.*step(0.,uPulse.y*vW.z);
        gl_FragColor=vec4((mix(vec3(.8,.85,.95),tm*1.3,.45)*l*.75+tm*gl+tm*ends*1.6)*hit,max(l*.7,ends)); }` })); nm.name = 'hoopnet'; nm.renderOrder = 4; group.add(rm, nm);
  }
  return { group, d, ribs, length: len, glassLine };
}
export { clamp01 };
