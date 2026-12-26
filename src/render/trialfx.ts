import * as THREE from 'three';
import type { CarInfo, CarPose, Quality } from '../game/types';
import { CarModel } from './cars/car';
import { dirV, toV } from './space';
// Time trials: glowing rings that stand in the track, and the see-through car of an earlier run.
export interface TrialRing { x: number; y: number; z: number; r: number; on: boolean; nx?: number; ny?: number; nz?: number }
const GLOW = /* glsl */ `varying vec2 vP; uniform vec3 uC; uniform float uA, uT; void main() { float r = length(vP), a = atan(vP.y, vP.x); float edge = smoothstep(0.35, 1.0, r) * (1.0 - smoothstep(0.98, 1.0, r)); float wave = 0.5 + 0.5 * sin(r * 16.0 + uT * 7.0); float rays = 0.75 + 0.25 * sin(a * 12.0 + uT * 1.5); gl_FragColor = vec4(uC, uA * edge * (0.35 + 0.65 * wave) * rays); }`;
const LOOK: [r: number, g: number, b: number, a: number][] = [[2.6, 1.9, 0.35, 1], [0.35, 1.5, 2.1, 0.75], [0.35, 0.8, 1.5, 0.32]], LAST = [2.4, 0.5, 1.5];
interface R { g: THREE.Group; ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; rim: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; disc: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; gone: number }
export class TrialRings {
  private all: R[] = []; private torus = new THREE.TorusGeometry(1, 0.045, 12, 72); private thin = new THREE.TorusGeometry(1.1, 0.012, 6, 64); private flat = new THREE.CircleGeometry(0.97, 48); private at = new THREE.Vector3();
  constructor(private scene: THREE.Scene) {}
  private make(): R {
    const g = new THREE.Group(), m = () => new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false }), ring = new THREE.Mesh(this.torus, m()), rim = new THREE.Mesh(this.thin, m());
    const disc = new THREE.Mesh(this.flat, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color() }, uA: { value: 0 }, uT: { value: 0 } }, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: GLOW }));
    g.add(ring, rim, disc); this.scene.add(g); return { g, ring, rim, disc, gone: 0 };
  }
  hide() { for (const r of this.all) r.g.visible = false; }
  update(list: TrialRing[], t: number, dt: number) {
    let k = 0;
    for (let i = 0; i < Math.max(list.length, this.all.length); i++) {
      const m = list[i], r = (this.all[i] ??= this.make()); if (!m) { r.g.visible = false; continue; }
      r.gone = m.on ? 0 : Math.min(1, r.gone + dt * 2.6); const rank = m.on ? k++ : 0; r.g.visible = r.gone < 1 && rank < 3; if (!r.g.visible) continue;
      toV(m.x, m.y, m.z, r.g.position); dirV(m.nx ?? 0, m.ny ?? 1, m.nz ?? 0, this.at).add(r.g.position); r.g.lookAt(this.at);
      const pulse = rank === 0 && m.on ? 1 + 0.035 * Math.sin(t * 6) : 1, s = m.r * 0.01 * pulse * (1 + r.gone * 0.7), fade = (1 - r.gone) ** 2, q = LOOK[rank], c = i === list.length - 1 ? LAST : q;
      r.g.scale.setScalar(s); r.rim.rotation.z = t * 0.8; r.rim.visible = rank < 2;
      for (const x of [r.ring, r.rim]) { x.material.color.setRGB(c[0], c[1], c[2]); x.material.opacity = q[3] * fade; }
      r.disc.visible = rank < 2; const u = r.disc.material.uniforms; (u.uC.value as THREE.Color).setRGB(c[0], c[1], c[2]); u.uA.value = (rank === 0 ? 0.42 : 0.16) * fade; u.uT.value = t;
    }
  }
}
// A car made of light: bright edges, clear middle, and it fades when it would block the view.
export class GhostCar {
  private car: CarModel; private mat: THREE.ShaderMaterial; private from = new THREE.Vector3();
  constructor(private scene: THREE.Scene, info: CarInfo, quality: Quality, tint: [number, number, number]) {
    this.car = new CarModel({ ...info, look: { ...info.look, decal: 'none', topper: 'none', plate: 'none' } }, quality); this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(...tint) }, uA: { value: 1 } },
      vertexShader: 'varying vec3 vN, vV; void main() { vec4 p = vec4(position, 1.0); vec3 n = normal;\n#ifdef USE_INSTANCING\n p = instanceMatrix * p; n = mat3(instanceMatrix) * n;\n#endif\n vec4 e = modelViewMatrix * p; vN = normalMatrix * n; vV = -e.xyz; gl_Position = projectionMatrix * e; }',
      fragmentShader: 'varying vec3 vN, vV; uniform vec3 uC; uniform float uA; void main() { float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(uC * (0.2 + 1.5 * pow(f, 1.8)), uA * (0.16 + 0.84 * f)); }',
    }); this.scene.add(this.car.group); this.car.group.visible = false;
  }
  update(p: CarPose | null, dt: number, t: number, cam: THREE.Vector3, me?: CarPose) {
    if (!p) { this.car.group.visible = false; return; } this.car.update(p, dt, t);
    this.car.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.material !== this.mat) { m.material = this.mat; m.castShadow = m.receiveShadow = false; } });
    const near = me ? Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z) : 999, eye = this.from.copy(cam).distanceTo(this.car.group.position); this.mat.uniforms.uA.value = Math.min(1, 0.25 + near / 500) * Math.min(1, Math.max(0, (eye - 1.2) / 2.5));
  }
  dispose() { this.scene.remove(this.car.group); this.car.dispose(); this.mat.dispose(); }
}
