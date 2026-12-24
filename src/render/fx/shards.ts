import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { InstPool, material, OUT, rnd, rr, type RGB, type Shared } from './core';
// Solid chunky pieces: car parts, crystals, rocks, panels. They tumble, bounce on the floor and shrink away.
export const SD = { block: 0, crystal: 1, wheel: 2, plate: 3, rock: 4, orb: 5 } as const;
const VS = /* glsl */`
attribute float variant;attribute vec4 a0;attribute vec4 a1;attribute vec4 a2;attribute vec4 a3;attribute vec4 a4;attribute vec4 a5;
varying vec3 vP;varying vec4 vC;varying vec3 vL;varying float vG;
// a0 pos,birth  a1 vel,life  a2 size xyz,variant  a3 colour,glow  a4 axis,spin  a5 gravity,mode,growTime,bounce
vec3 turn(vec3 p,vec3 k,float an){float c=cos(an),s=sin(an);return p*c+cross(k,p)*s+k*dot(k,p)*(1.-c);}
void main(){
 float t=uTime-a0.w,a=t/max(a1.w,1e-4);
 vP=vL=vec3(0);vC=vec4(0);vG=0.;gl_Position=vec4(2.,2.,2.,1.);
 if(t<0.||a>=1.||a1.w<=0.||abs(variant-a2.w)>.5)return;
 vec3 k=normalize(a4.xyz+1e-4),p,c=a0.xyz;
 if(a5.y>.5){// grows out of a surface along its axis
  float g=min(t/a5.z,1.);g=1.-pow(1.-g,3.);g*=1.+.12*sin(min(t/a5.z,2.)*3.14159);
  p=position*a2.xyz*vec3(sqrt(g),g,sqrt(g));p.y+=a2.y*g*.8;
  vec3 x=normalize(cross(k,abs(k.y)<.95?vec3(0,1,0):vec3(1,0,0))),z=cross(x,k);p=x*p.x+k*p.y+z*p.z;
 }else{
  float rest=min(a2.x,min(a2.y,a2.z))*.9,y=max(c.y,rest),vy=a1.y,g=a5.x,tt=t,sl=1.,xt=0.,spin=0.;
  if(g>0.){for(int i=0;i<5;i++){float T=(vy+sqrt(max(vy*vy+2.*g*(y-rest),0.)))/g;
    if(tt<T){y=y+vy*tt-.5*g*tt*tt;xt+=tt*sl;spin+=tt*sl;tt=0.;break;}
    xt+=T*sl;spin+=T*sl;tt-=T;vy=(g*T-vy)*a5.w;y=rest;sl*=.66;if(vy<.35){float q=(1.-exp(-3.*tt))/3.;xt+=q*sl;spin+=q*sl;y=rest;tt=0.;break;}}}
  else{xt=(1.-exp(-1.2*t))/1.2;y=c.y+vy*xt;spin=xt;}
  c=vec3(c.x+a1.x*xt,y,c.z+a1.z*xt);
  p=turn(position*a2.xyz,k,spin*a4.w+a0.w*7.)*(1.-smoothstep(.82,1.,a));
 }
 vec4 w=vec4(c+p,1.),mv=viewMatrix*w;vP=w.xyz;vL=position;
 if(-(viewMatrix*vec4(c,1.)).z<1.4)return;
 vC=a3;vG=a;gl_Position=projectionMatrix*mv;
}`;
const FS = /* glsl */`
varying vec3 vP;varying vec4 vC;varying vec3 vL;varying float vG;
void main(){
 vec3 n=normalize(cross(dFdx(vP),dFdy(vP))),V=normalize(cameraPosition-vP),L=normalize(vec3(.4,.85,.35));
 float d=max(dot(n,L),0.),s=pow(max(dot(reflect(-L,n),V),0.),18.),rim=pow(1.-max(dot(n,V),0.),3.);
 float heat=vC.w*(1.-smoothstep(0.,.6,vG));
 vec3 c=vC.rgb*(.32+.2*n.y+.75*d)+s*.7+rim*(.12+vC.rgb*.5)+vC.rgb*heat*(.6+.8*rim);
 gl_FragColor=vec4(c,1.);
 ${OUT}
}`;
function geo() {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, v: number) => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (k !== 'position') q.deleteAttribute(k); q.setAttribute('variant', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count).fill(v), 1)); parts.push(q); };
  const jig = (g: THREE.BufferGeometry, k: number) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const h = Math.sin(Math.round(p.getX(i) * 50) * 12.9 + Math.round(p.getY(i) * 50) * 78.2 + Math.round(p.getZ(i) * 50) * 37.7) * 43758.5, f = 1 + (h - Math.floor(h) - 0.5) * k; p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } return g; };
  add(jig(new THREE.BoxGeometry(2, 2, 2, 1, 1, 1), 0.35), 0);
  const cr = new THREE.CylinderGeometry(0.62, 0.8, 1.3, 6, 1); cr.translate(0, -0.35, 0); const tip = new THREE.ConeGeometry(0.62, 0.7, 6, 1, true); tip.translate(0, 0.65, 0);
  const crystal = mergeGeometries([cr.toNonIndexed(), tip.toNonIndexed()])!; add(crystal, 1);
  const wh = new THREE.CylinderGeometry(1, 1, 0.7, 12, 1); add(wh, 2); const hub = new THREE.CylinderGeometry(0.45, 0.45, 0.9, 6, 1); add(hub, 2);
  const pl = new THREE.BoxGeometry(2, 0.18, 1.4, 3, 1, 1), pp = pl.attributes.position; for (let i = 0; i < pp.count; i++) pp.setY(i, pp.getY(i) + 0.35 * pp.getX(i) * pp.getX(i)); add(pl, 3);
  add(jig(new THREE.IcosahedronGeometry(1, 0), 0.5), 4);
  add(new THREE.IcosahedronGeometry(1, 2), 5);
  return mergeGeometries(parts)!;
}
export class Shards extends InstPool {
  time = 0;
  x = 0; y = 0; z = 0; vx = 0; vy = 0; vz = 0; delay = 0; life = 2; sx = 0.2; sy = 0.2; sz = 0.2; variant = 0; r = 1; g = 1; b = 1; glow = 0; ax = 0; ay = 0; az = 0; spin = 8; grav = 14; mode = 0; growT = 0.3; bounce = 0.45;
  constructor(shared: Shared, cap: number, order: number, scene: THREE.Object3D) { super(geo(), cap, 6, material(shared, VS, FS, true), order, scene); }
  def(v = 0): this { this.variant = v; this.vx = this.vy = this.vz = this.delay = this.glow = this.mode = 0; this.ax = this.ay = this.az = 0; this.life = 2; this.spin = 8; this.grav = 14; this.growT = 0.3; this.bounce = 0.45; return this; }
  at(x: number, y: number, z: number): this { this.x = x; this.y = y; this.z = z; return this; }
  vel(x: number, y: number, z: number): this { this.vx = x; this.vy = y; this.vz = z; return this; }
  size(x: number, y = x, z = x): this { this.sx = x; this.sy = y; this.sz = z; return this; }
  col(c: RGB, k = 1): this { this.r = c[0] * k; this.g = c[1] * k; this.b = c[2] * k; return this; }
  emit() {
    const birth = this.time + this.delay, o = this.next(birth + this.life), d = this.data, free = this.ax === 0 && this.ay === 0 && this.az === 0;
    d[o] = this.x; d[o + 1] = this.y; d[o + 2] = this.z; d[o + 3] = birth; d[o + 4] = this.vx; d[o + 5] = this.vy; d[o + 6] = this.vz; d[o + 7] = this.life;
    d[o + 8] = this.sx; d[o + 9] = this.sy; d[o + 10] = this.sz; d[o + 11] = this.variant; d[o + 12] = this.r; d[o + 13] = this.g; d[o + 14] = this.b; d[o + 15] = this.glow;
    d[o + 16] = free ? rr(-1, 1) : this.ax; d[o + 17] = free ? rr(-1, 1) : this.ay; d[o + 18] = free ? rr(-1, 1) : this.az; d[o + 19] = this.spin * (free ? 0.6 + rnd() * 0.8 : 1);
    d[o + 20] = this.grav; d[o + 21] = this.mode; d[o + 22] = this.growT; d[o + 23] = this.bounce;
  }
}
