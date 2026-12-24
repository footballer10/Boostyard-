import * as THREE from 'three';
import { InstPool, material, OUT, type RGB, type Shared } from './core';
// Strips that follow a moving point, face the camera (or lie on a surface), and fade by age.
// One instance is one piece between two points, so every trail in the game shares a single draw call.
export const RB = { soft: 0, flame: 1, bolt: 2, rainbow: 3, skid: 4, ink: 5, streak: 6, ball: 7, holo: 8, cloth: 9, bubble: 10 } as const;
const VS = /* glsl */`
attribute vec4 a0;attribute vec4 a1;attribute vec4 a2;attribute vec4 a3;attribute vec4 a4;attribute vec4 a5;attribute vec4 a6;
varying vec4 vP;varying vec4 vC;varying vec3 vK;
// a0 p0,birth0  a1 p1,birth1  a2 dir0,width0  a3 dir1,width1  a4 colour,alpha  a5 normal(0=face camera),life  a6 style,along0,along1,add
void main(){
 float e=position.x*.5+.5,side=position.y;
 vec4 A=mix(a0,a1,e);float t=uTime-A.w,a=t/max(a5.w,1e-4);
 vP=vec4(0);vC=vec4(0);vK=vec3(0);gl_Position=vec4(2.,2.,2.,1.);
 if(a5.w<=0.||uTime<min(a0.w,a1.w)||uTime-max(a0.w,a1.w)>a5.w)return;
 a=clamp(a,0.,1.);
 vec3 dir=normalize(mix(a2.xyz,a3.xyz,e)+1e-5);float w=mix(a2.w,a3.w,e),st=a6.x;
 vec3 p=A.xyz;
 if(st==1.)w*=(.55+.75*a)*(1.-a*a);
 else if(st==6.||st==7.||st==0.)w*=1.-a*.85;
 else if(st==2.)w*=1.-a*.4;
 else if(st==5.)w*=.6+.7*sqrt(a);
 else if(st==9.){p.y=max(.05,p.y-1.6*t*t*.35);p.x+=sin(A.w*9.+t*2.)*.25*a;}
 vec3 s=dot(a5.xyz,a5.xyz)>.1?normalize(cross(dir,a5.xyz)):normalize(cross(dir,cameraPosition-p)+1e-5);
 p+=s*side*w;
 vec4 mv=viewMatrix*vec4(p,1.);float d=-mv.z;
 float al=a4.w*smoothstep(.5,2.6,d);if(st==4.)al=a4.w*smoothstep(.3,1.,d);
 gl_Position=st==4.?pull(mv,.06+d*.004):projectionMatrix*mv;
 vP=vec4(mix(a6.y,a6.z,e),side,a,A.w);vC=vec4(a4.xyz,al);vK=vec3(st,a6.w,t);
}`;
const FS = /* glsl */`
varying vec4 vP;varying vec4 vC;varying vec3 vK;
void main(){
 float u=vP.x,v=vP.y,a=vP.z,st=floor(vK.x+.5),av=abs(v),add=vK.y;vec3 c=vC.rgb;float hi=max(c.r,max(c.g,c.b)),A;
 float f=1.-a;
 if(st==1.){float n=fbm(vec2(u*1.6+uTime*3.,v*1.4+u*.3));float e=1.-av;A=smoothstep(.0,.35,e*(1.15-.4*a)-n*(.25+a*.75))*f;
  c=mix(c,c*.8+vec3(hi*.22),smoothstep(.4,1.,e*f));}
 else if(st==2.){float q=floor(uTime*18.);float n=(vn(vec2(u*2.2,q))-.5)*1.1+(vn(vec2(u*7.,q+9.))-.5)*.55;float d=abs(v-n);
  float n2=(vn(vec2(u*3.1,q+31.))-.5)*1.5+(vn(vec2(u*9.,q+3.))-.5)*.5;float d2=abs(v-n2);
  A=(smoothstep(.13,.04,d)+smoothstep(.09,.02,d2)*.7+exp(-d*5.)*.4)*f*(1.-smoothstep(.75,1.,av));c=mix(c,vec3(hi*1.3),smoothstep(.13,.03,d));A=min(A,1.);}
 else if(st==3.){float q=floor((v*.5+.5)*6.)/6.;vec3 h=clamp(abs(fract(q*.86+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.);h=h*h;
  c=mix(h,vec3(1),.06)*1.05*(.82+.18*sin(u*5.-uTime*9.));A=smoothstep(1.,.93,av)*smoothstep(1.,.35,a+.25*vn(vec2(u*3.,q*9.)));}
 else if(st==4.){float tread=.55+.45*step(.35,fract(u*5.+av*.6));float e=smoothstep(1.,.82,av);float hot=exp(-vK.z*3.6);
  A=e*tread*(1.-smoothstep(.55,1.,a))*.62;c=mix(vec3(.012,.013,.018),c*1.5,hot*smoothstep(.2,.95,av*.6+.4*tread));A=max(A,e*hot*.8);add=hot*.7;}
 else if(st==5.){float n=fbm(vec2(u*1.4,v*.8+vP.w*3.));A=smoothstep(.02,.12,(1.-av)-n*(.25+.9*a))*smoothstep(1.,.6,a);
  float g=smoothstep(.1,.0,abs(v+.35-n*.3));c=c*(.75+.5*n)+g*.35*f;}
 else if(st==6.){A=pow(1.-av,1.6)*f*f;c=mix(c,vec3(hi),smoothstep(.55,1.,1.-av)*f);}
 else if(st==7.){float e=1.-av;float l=smoothstep(.12,.0,abs(av-.78))*.55;float n=vn(vec2(u*1.1,v*5.));A=(e*.5+l)*f*f*(.6+.6*n);}
 else if(st==8.){float l=step(.45,fract(u*3.2-av*.9-uTime*1.5));A=(l*.75+.12)*smoothstep(1.,.92,av)*f+smoothstep(.86,.95,av)*smoothstep(1.,.97,av)*f;}
 else if(st==9.){A=smoothstep(1.,.86,av)*(1.-smoothstep(.8,1.,a));c*=.62+.5*sin(u*2.6+vK.z*3.);}
 else {A=pow(1.-av,1.5)*f;c=mix(c,vec3(hi),smoothstep(.7,1.,1.-av)*.6*f);}
 A=clamp(A*vC.a,0.,1.);
 gl_FragColor=vec4(c*A,A*(1.-add));
 ${OUT}
}`;

function segGeo() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 0, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4, 3, 4, 5]);
  return g;
}
export class Ribbons extends InstPool {
  time = 0;
  constructor(shared: Shared, cap: number, order: number, scene: THREE.Object3D, reserved = 0) { super(segGeo(), cap, 7, material(shared, VS, FS), order, scene, reserved); }
  private put(o: number, r: Ribbon, x: number, y: number, z: number, t: number, dx: number, dy: number, dz: number, along: number) {
    const d = this.data;
    d[o] = r.x; d[o + 1] = r.y; d[o + 2] = r.z; d[o + 3] = r.t; d[o + 4] = x; d[o + 5] = y; d[o + 6] = z; d[o + 7] = t;
    d[o + 8] = r.dx; d[o + 9] = r.dy; d[o + 10] = r.dz; d[o + 11] = r.w0; d[o + 12] = dx; d[o + 13] = dy; d[o + 14] = dz; d[o + 15] = r.width;
    d[o + 16] = r.r; d[o + 17] = r.g; d[o + 18] = r.b; d[o + 19] = r.alpha; d[o + 20] = r.nx; d[o + 21] = r.ny; d[o + 22] = r.nz; d[o + 23] = r.life;
    d[o + 24] = r.style; d[o + 25] = r.along; d[o + 26] = along; d[o + 27] = r.add;
  }
  // A piece in a reserved slot, for lines that are redrawn every frame (hook and magnet beams).
  hold(i: number, r: Ribbon, x: number, y: number, z: number) {
    const dx = x - r.x, dy = y - r.y, dz = z - r.z, L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; r.t = this.time; r.life = 1;
    if (r.dx === 0 && r.dy === 0 && r.dz === 0) { r.dx = dx / L; r.dy = dy / L; r.dz = dz / L; }
    this.put(this.slot(i, this.time + 0.2), r, x, y, z, this.time, dx / L, dy / L, dz / L, r.along + L);
    r.x = x; r.y = y; r.z = z; r.dx = dx / L; r.dy = dy / L; r.dz = dz / L; r.along += L; r.w0 = r.width;
  }
  hide(i: number) { const o = i * this.vecs * 4; if (this.data[o + 23] !== 0) { this.slot(i, this.time + 0.05); this.data[o + 23] = 0; } }
  // Leads the ribbon to a new point: one new piece per drawn frame (or per `min` metres).
  to(r: Ribbon, x: number, y: number, z: number, t = this.time, min = 1e-3) {
    if (!r.on) { r.on = true; r.x = x; r.y = y; r.z = z; r.t = t; r.dx = r.dy = r.dz = 0; r.w0 = r.fromZero ? 0 : r.width; return; }
    let dx = x - r.x, dy = y - r.y, dz = z - r.z; const L = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (L < min) return;
    dx /= L; dy /= L; dz /= L;
    if (r.dx === 0 && r.dy === 0 && r.dz === 0) { r.dx = dx; r.dy = dy; r.dz = dz; }
    const o = this.next(t + r.life);
    this.put(o, r, x, y, z, t, dx, dy, dz, r.along + L);
    r.x = x; r.y = y; r.z = z; r.t = t; r.dx = dx; r.dy = dy; r.dz = dz; r.along += L; r.w0 = r.width;
  }
}
// One strip's pen: the settings and the last point.
export class Ribbon {
  on = false; x = 0; y = 0; z = 0; t = 0; dx = 0; dy = 0; dz = 0; along = 0; w0 = 0; fromZero = true;
  width = 0.2; life = 0.4; r = 1; g = 1; b = 1; alpha = 1; nx = 0; ny = 0; nz = 0; style = 0; add = 0.6;
  col(c: RGB, k = 1): this { this.r = c[0] * k; this.g = c[1] * k; this.b = c[2] * k; return this; }
  end() { this.on = false; }
}
