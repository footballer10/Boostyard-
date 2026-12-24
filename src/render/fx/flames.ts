import * as THREE from 'three';
import { InstPool, material, OUT, type RGB, type Shared } from './core';
// The flame that sits in the exhaust itself: a real 3D shape (outer flame and hot core), so it looks right from any side.
const VS = /* glsl */`
attribute vec4 a0;attribute vec4 a1;attribute vec4 a2;attribute vec4 a3;attribute vec4 a4;attribute vec4 a5;
varying vec4 vU;varying vec3 vC;varying vec3 vC2;varying float vN;
// a0 pos,power  a1 back direction,seed  a2 core colour,length  a3 mid colour,width  a4 outer colour,style  a5 vel xyz
void main(){
 float v=position.y,an=position.x*6.2832,core=position.z,pw=a0.w,st=a4.w;
 vU=vec4(0);vC=vC2=vec3(0);vN=0.;gl_Position=vec4(2.,2.,2.,1.);if(pw<.02)return;
 vec3 d=normalize(a1.xyz),x=normalize(cross(d,abs(d.y)<.95?vec3(0,1,0):vec3(1,0,0))),y=cross(d,x),n=x*cos(an)+y*sin(an);
 float fl=vn(vec2(uTime*26.+a1.w*13.,a1.w*7.));
 float len=a2.w*pw*(.82+.36*fl)*(core>.5?.58:1.),wd=a3.w*(.7+.3*pw)*(core>.5?.52:1.);
 float prof=pow(1.-v,.62)*(.62+1.5*v*(1.-v)*1.5);
 float nz=(vn(vec2(an*1.27+a1.w,v*3.4-uTime*15.))-.5)*v*(core>.5?.5:1.1);
 if(st==1.){prof=floor(prof*5.+.99)/5.;v=floor(v*6.)/6.;nz=0.;}
 vec3 p=a0.xyz+d*v*len+n*wd*(prof+nz*.8*(1.-v*.6))+x*(vn(vec2(uTime*11.,v*2.+a1.w))-.5)*v*wd*1.1;
 vec4 mv=viewMatrix*vec4(p,1.);
 vec3 V=normalize(cameraPosition-p);float ax=abs(dot(d,V));vec3 nn=normalize(n+d*.35*v);
 float f=abs(dot(nn,V))/max(sqrt(1.-ax*ax*.96),.2);vN=mix(pow(clamp(f,0.,1.),1.6),.62,ax*ax*ax);
 vU=vec4(v,core,min(pw*1.5,1.)*smoothstep(.45,1.5,-mv.z),st);
 vC=core>.5?a2.xyz:a3.xyz;vC2=core>.5?a3.xyz:a4.xyz;gl_Position=projectionMatrix*mv;
}`;
const FS = /* glsl */`
varying vec4 vU;varying vec3 vC;varying vec3 vC2;varying float vN;
void main(){
 float v=vU.x,A=vN*pow(1.-v,.75)*vU.z*(vU.y>.5?.95:.62);vec3 c=mix(vC,vC2,smoothstep(.05,.8,v+(1.-vN)*.3));
 A=clamp(A,0.,1.);gl_FragColor=vec4(c*A,A*(vU.w==3.?.95:.45));
 ${OUT}
}`;
export class Flames extends InstPool {
  time = 0;
  constructor(shared: Shared, slots: number, order: number, scene: THREE.Object3D) {
    const a = new THREE.PlaneGeometry(1, 1, 10, 9), idx: number[] = [], pos: number[] = [];
    a.translate(0.5, 0.5, 0);
    for (let c = 0; c < 2; c++) { const o = pos.length / 3, p = a.attributes.position; for (let i = 0; i < p.count; i++) pos.push(p.getX(i), p.getY(i), c); for (const i of a.index!.array) idx.push(i + o); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx);
    super(g, 1, 6, material(shared, VS, FS), order, scene, slots);
  }
  set(i: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, power: number, len: number, width: number, style: number, core: RGB, mid: RGB, outer: RGB) {
    const o = this.slot(i, this.time + 0.1), d = this.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = power; d[o + 4] = dx; d[o + 5] = dy; d[o + 6] = dz; d[o + 7] = i * 1.37;
    d[o + 8] = core[0]; d[o + 9] = core[1]; d[o + 10] = core[2]; d[o + 11] = len; d[o + 12] = mid[0]; d[o + 13] = mid[1]; d[o + 14] = mid[2]; d[o + 15] = width;
    d[o + 16] = outer[0]; d[o + 17] = outer[1]; d[o + 18] = outer[2]; d[o + 19] = style;
  }
  hide(i: number) { const o = i * this.vecs * 4; if (this.data[o + 3] !== 0) { this.slot(i, this.time + 0.1); this.data[o + 3] = 0; } }
}
