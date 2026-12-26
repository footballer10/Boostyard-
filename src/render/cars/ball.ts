// The match ball: twelve dark hubs in white armour panels, with glowing seams that take the colour of the last team to
// touch it. The pattern is worked out per pixel, so it stays sharp at any distance. Also the hoops ball and the ice puck.
import * as THREE from 'three';
import { BLUE, ORANGE } from '../palette';
import type { BallPose, Quality } from '../../game/types';
import { S, toQ, toV } from '../space';
import { Build } from './wheels';
export type BallKind = 'ball' | 'puck' | 'hoop' | 'gold';
const IDLE = new THREE.Color('#9fe8ff'), IDLE_HOOP = new THREE.Color('#ffe9a8'), IDLE_GOLD = new THREE.Color('#ffc24a');
const PUCK_H = 62.5;

const PATTERN = /* glsl */`
  uniform vec3 uGlow; uniform float uAmp; varying vec3 vDir;
  // x = height (1 panel, 0 bottom of a seam), y = glow, z = dark part, w = tone
  #if KIND == 0
  vec4 ballPattern(vec3 d, float w) {
    const vec3 A[6] = vec3[6](vec3(0.0, 0.52573, 0.85065), vec3(0.0, -0.52573, 0.85065), vec3(0.52573, 0.85065, 0.0), vec3(-0.52573, 0.85065, 0.0), vec3(0.85065, 0.0, 0.52573), vec3(-0.85065, 0.0, 0.52573));
    float a = -2.0, b = -2.0, c = -2.0;
    for (int i = 0; i < 6; i++) { float t = abs(dot(d, A[i])); if (t > a) { c = b; b = a; a = t; } else if (t > b) { c = b; b = t; } else if (t > c) c = t; }
    float r = acos(min(a, 1.0)), seam = (a - b) * 0.95, spoke = (b - c) * 0.95;
    float hub = r - 0.285;                                   // hub edge
    float s = min(seam, abs(hub) * 1.0);
    float arm = r > 0.285 ? spoke : 1.0;
    float h = smoothstep(0.012, 0.042 + w, seam) * smoothstep(0.014, 0.04 + w, abs(hub)) * mix(0.72, 1.0, smoothstep(0.004, 0.016 + w, arm));
    float core = r - 0.115;
    h *= 0.55 + 0.45 * smoothstep(0.0, 0.02 + w, abs(core));
    float g = 1.0 - smoothstep(0.010 - w * 0.2, 0.020 + w, s);
    g += 0.9 * (1.0 - smoothstep(-w, w + 0.004, core + 0.022));
    float dark = 1.0 - smoothstep(-w, w, hub);
    return vec4(h, g, dark, smoothstep(0.0, 0.01 + w, arm));
  }
  #else
  vec4 ballPattern(vec3 d, float w) {
    float s = min(abs(d.x), abs(d.y)); s = min(s, abs(acos(clamp(abs(d.z), 0.0, 1.0)) - 0.86 - 0.1 * (d.x * d.x - d.y * d.y)));
    float h = smoothstep(0.014, 0.05 + w, s), g = 1.0 - smoothstep(0.010, 0.020 + w, s);
    vec2 q = vec2(atan(d.y, d.x) * 14.0, d.z * 22.0); float bump = length(fract(q) - 0.5);
    float dark = 1.0 - smoothstep(0.045, 0.045 + w, s);
    return vec4(h - (1.0 - dark) * 0.12 * smoothstep(0.35, 0.15, bump) * smoothstep(0.1, 0.02, w), g, dark, 1.0);
  }
  #endif`;
interface BU { uGlow: { value: THREE.Color }; uAmp: { value: number }; uTint: { value: number } }

export class BallModel {
  private glow = new THREE.Color();
  mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>();
  private kind: BallKind = 'ball'; private radius = 91.25; private env: THREE.Texture | null = null;
  private u: BU = { uGlow: { value: IDLE.clone() }, uAmp: { value: 1 }, uTint: { value: 0 } }; tint = 0 /* homing ball: how much the panels take the team's colour, 0..1 */; private team: -1 | 0 | 1 = -1; private amount = 0; private c = new THREE.Color();
  constructor(private quality: Quality) { this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.build(); }
  private build() {
    this.mesh.geometry.dispose(); this.mesh.material?.dispose?.(); const lo = this.quality === 'low', coat = this.quality === 'high' || this.quality === 'ultra', puck = this.kind === 'puck';
    this.mesh.geometry = puck ? puckGeometry(lo) : new THREE.IcosahedronGeometry(1, lo ? 9 : 17);
    const m = coat ? new THREE.MeshPhysicalMaterial({ clearcoat: 0.8, clearcoatRoughness: 0.12 }) : new THREE.MeshStandardMaterial(); m.roughness = this.kind === 'gold' ? 0.24 : 0.38; m.metalness = this.kind === 'gold' ? 0.35 : 0; m.envMap = this.env; if (puck) m.vertexColors = true;
    const K = this.kind === 'hoop' ? 1 : 0, gold = this.kind === 'gold';
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u);
      if (puck) {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow; uniform vec3 uGlow; uniform float uAmp;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += uGlow * uAmp * vGlow;');
        return;
      }
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDir;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDir = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n#define KIND ${K}\n${PATTERN}\nuniform mat3 normalMatrix; uniform float uTint; vec4 pt;`)
        .replace('#include <color_fragment>', `vec3 dir = normalize(vDir); float px = clamp(length(fwidth(dir)) * 0.7, 0.0005, 0.08); pt = ballPattern(dir, px);
        vec3 light = ${K ? 'vec3(1.0, 0.56, 0.035)' : gold ? 'vec3(1.0, 0.70, 0.06) * mix(0.6, 1.0, pt.w)' : 'vec3(0.80, 0.84, 0.88) * mix(0.55, 1.0, pt.w)'}, dk = ${K ? 'vec3(0.05, 0.025, 0.07)' : 'vec3(0.022, 0.026, 0.036)'};
        diffuseColor.rgb = mix(mix(light, uGlow, uTint), dk, pt.z) * mix(0.10, 1.0, pt.x);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.22, pt.z);')
        .replace('#include <normal_fragment_maps>', `if (px < 0.05) { vec3 t1 = normalize(abs(dir.y) < 0.9 ? cross(dir, vec3(0.0, 1.0, 0.0)) : cross(dir, vec3(1.0, 0.0, 0.0))), t2 = cross(dir, t1); float e = max(0.006, px);
          float h1 = ballPattern(normalize(dir + t1 * e), px).x, h2 = ballPattern(normalize(dir + t2 * e), px).x;
          normal = normalize(normalMatrix * (dir - (t1 * (h1 - pt.x) + t2 * (h2 - pt.x)) / e * 0.016 * smoothstep(0.05, 0.012, px))); }`)
        .replace('#include <clearcoat_normal_fragment_begin>', '#ifdef USE_CLEARCOAT\n vec3 clearcoatNormal = normal;\n#endif')
        .replace('#include <emissivemap_fragment>', `float rim = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += uGlow * (pt.y * uAmp + rim * (0.12 + 0.16 * uAmp)) + diffuseColor.rgb * 0.10;`);
    };
    m.customProgramCacheKey = () => 'ball' + this.kind + coat; this.mesh.material = m; this.size();
  }
  private size() { const r = this.radius * S; this.mesh.scale.set(r, this.kind === 'puck' ? PUCK_H / 2 * S : r, r); }
  update(p: BallPose, dt: number): void {
    toV(p.x, p.y, p.z, this.mesh.position); toQ(p.qx, p.qy, p.qz, p.qw, this.mesh.quaternion);
    this.amount = Math.max(0, this.amount - dt * 0.28);
    const idle = this.kind === 'hoop' ? IDLE_HOOP : this.kind === 'gold' ? IDLE_GOLD : IDLE, k = Math.min(1, this.amount * 2.5); this.c.copy(idle); if (this.team >= 0) this.c.lerp(this.glow.set(this.team ? ORANGE : BLUE), k);
    this.u.uTint.value = this.tint * (this.team >= 0 ? k : 0);
    this.u.uGlow.value.lerp(this.c, Math.min(1, dt * 14)); this.u.uAmp.value += (1.15 + this.amount * 2.1 - this.u.uAmp.value) * Math.min(1, dt * 14);
  }
  setTeamGlow(team: -1 | 0 | 1, amount: number) { this.amount = team < 0 ? 0 : Math.max(amount, team === this.team ? this.amount : 0); this.team = team; }
  setRadius(r: number) { this.radius = r; this.size(); }
  setKind(k: BallKind) { if (k !== this.kind) { this.kind = k; this.build(); } }
  setQuality(q: Quality) { if (q !== this.quality) { this.quality = q; this.build(); } }
  setEnv(env: THREE.Texture | null) { this.env = env; this.mesh.material.envMap = env; this.mesh.material.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}

// Radius 1, half height 1 (scaled to the real height), axis up.
function puckGeometry(lo: boolean): THREE.BufferGeometry {
  const b = new Build(), n = lo ? 28 : 56, white = 0, dark = 1, glow = 2;
  for (const s of [1, -1]) {
    const f = new Build(), P = (p: [number, number][], m: number) => f.lathe(p, n, m);
    P([[0.86, 0], [0.86, 0.2]], glow); P([[0.86, 0.2], [0.98, 0.24], [0.98, 0.3]], dark); P([[0.98, 0.3], [0.98, 0.62]], dark); P([[0.98, 0.62], [0.9, 0.635], [0.9, 0.675]], glow); P([[0.9, 0.675], [1, 0.69], [1, 0.9], [0.78, 0.985], [0.55, 1]], white);
    for (let i = 0; i < 5; i++) f.plate([[0.32, -0.3], [0.6, -0.2], [0.6, 0.2], [0.32, 0.3]], () => 1.05, 0.08, 0.02, white, i / 5 * Math.PI * 2);
    for (let i = 0; i < f.p.length; i += 9) {   // second side is mirrored, so its triangles are turned round
      const o = s > 0 ? [0, 1, 2] : [0, 2, 1];
      for (const k of o) { b.p.push(f.p[i + k * 3] * s, f.p[i + k * 3 + 1], f.p[i + k * 3 + 2]); b.n.push(f.n[i + k * 3] * s, f.n[i + k * 3 + 1], f.n[i + k * 3 + 2]); b.m.push(f.m[i / 3 + k]); b.ao.push(f.ao[i / 3 + k]); }
    }
  }
  b.lathe([[0.55, 1], [0.5, 0.94], [0.14, 0.94]], n, dark); b.lathe([[-0.14, 0.94], [-0.5, 0.94], [-0.55, 1]], n, dark); b.lathe([[0.14, 0.92], [-0.14, 0.92]], n, glow);
  const g = b.done(), c = b.m.length, col = new Float32Array(c * 3), gl = new Float32Array(c), C = [[0.8, 0.84, 0.88], [0.022, 0.026, 0.036], [0.05, 0.06, 0.08]];
  for (let i = 0; i < c; i++) { col.set(C[b.m[i]].map(v => v * b.ao[i]), i * 3); gl[i] = b.m[i] === glow ? 1 : 0; }
  g.deleteAttribute('aData'); g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aGlow', new THREE.BufferAttribute(gl, 1)); g.rotateZ(Math.PI / 2); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.42); return g;
}
