import * as THREE from 'three';
// Shared pieces of the effects system. Everything that moves is worked out on the graphics card from its birth time,
// so the processor only writes a particle once, when it is born. Birth times may lie in the future (delayed effects).
export type RGB = readonly [number, number, number];   // linear light, 1 = white; above about 1 it glows
export { TEAM_HOT, TEAM_RGB } from '../palette.ts';
export const WHITE: RGB = [1, 1, 1];

let seed = 0x9e3779b9;
export const reseed = (n: number) => { seed = n | 0 || 1; };
export function rnd(): number { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; }
export const rr = (a: number, b: number) => a + (b - a) * rnd();
export const pick = <T>(a: readonly T[]): T => a[(rnd() * a.length) | 0];
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const TAU = Math.PI * 2;

export interface Shared { uTime: { value: number }; uMap: { value: THREE.Texture | null }; uFar: { value: number } }

export const GLSL = /* glsl */`
uniform float uTime;
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.55+vn(p*2.03+7.1)*.3+vn(p*4.1+3.7)*.15;}
`;
// Moves a point towards the lens in depth only, so soft shapes don't get sliced by the floor.
export const PULL = /* glsl */`
vec4 pull(vec4 mv,float d){vec4 c=projectionMatrix*mv;float z=min(mv.z+d,-.12);vec4 q=projectionMatrix*vec4(mv.xy,z,1.);c.z=q.z/q.w*c.w;return c;}
`;
export const OUT = /* glsl */`
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;

export function material(shared: Shared, vertexShader: string, fragmentShader: string, opaque = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: shared as unknown as Record<string, THREE.IUniform>, vertexShader: GLSL + PULL + vertexShader, fragmentShader: GLSL + fragmentShader,
    side: THREE.DoubleSide, forceSinglePass: true, transparent: !opaque, depthWrite: opaque, depthTest: true,
    // "Premultiplied": one draw call can hold both glowing (adding) and solid (covering) pieces.
    ...(opaque ? {} : { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation }),
  });
}

// A ring of instances. The oldest is overwritten first. The first `reserved` slots are kept for things updated each frame.
export class InstPool {
  readonly data: Float32Array; readonly mesh: THREE.Mesh; readonly geo: THREE.InstancedBufferGeometry;
  private buf: THREE.InstancedInterleavedBuffer;
  private head = 0; private sent = 0; private total = 0; until = -1; private resTouched = false;
  private ranges = [{ start: 0, count: 0 }, { start: 0, count: 0 }, { start: 0, count: 0 }];
  constructor(base: THREE.BufferGeometry, readonly cap: number, readonly vecs: number, mat: THREE.ShaderMaterial, order: number, scene: THREE.Object3D, readonly reserved = 0) {
    const stride = vecs * 4;
    this.data = new Float32Array((cap + reserved) * stride);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, stride);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    this.buf.onUpload(() => { this.sent = this.head; this.resTouched = false; });
    const g = (this.geo = new THREE.InstancedBufferGeometry());
    g.index = base.index;
    for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
    for (let i = 0; i < vecs; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4));
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false;
    this.mesh.matrixAutoUpdate = false; this.mesh.name = 'fx';
    this.mesh.castShadow = this.mesh.receiveShadow = false; this.mesh.raycast = () => {};
    scene.add(this.mesh);
  }
  next(death: number): number {
    if (death > this.until) this.until = death;
    return (this.reserved + (this.head++ % this.cap)) * this.vecs * 4;
  }
  // Offset of a reserved slot; it will be sent again this frame.
  slot(i: number, death: number): number { if (death > this.until) this.until = death; this.resTouched = true; return i * this.vecs * 4; }
  flush(time: number) {
    const live = time < this.until, m = this.mesh, g = this.geo, st = this.vecs * 4;
    m.visible = live;
    // everything has faded: start at the front again, so the card only works on pieces that were really born
    if (!live) { this.total += this.head; this.head = this.sent = 0; return; }
    g.instanceCount = this.reserved + Math.min(this.head, this.cap);
    const n = this.head - this.sent, R = this.buf.updateRanges as { start: number; count: number }[];
    if (!n && !this.resTouched) return;
    R.length = 0;
    if (this.resTouched) { const r = this.ranges[0]; r.start = 0; r.count = this.reserved * st; R.push(r); }
    if (n >= this.cap) { const r = this.ranges[1]; r.start = this.reserved * st; r.count = this.cap * st; R.push(r); }
    else if (n > 0) {
      const a = this.sent % this.cap, r = this.ranges[1], first = Math.min(n, this.cap - a);
      r.start = (this.reserved + a) * st; r.count = first * st; R.push(r);
      if (n > first) { const q = this.ranges[2]; q.start = this.reserved * st; q.count = (n - first) * st; R.push(q); }
    }
    this.buf.needsUpdate = true;
  }
  get spawned() { return this.total + this.head; }
  clear() { this.data.fill(0); this.head = this.sent = this.total = 0; this.until = -1; this.mesh.visible = false; this.resTouched = this.reserved > 0; }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

export function quadGeo(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}
