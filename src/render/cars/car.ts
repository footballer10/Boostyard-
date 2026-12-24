import * as THREE from 'three';
import type { CarInfo, CarLook, CarPose, Quality, Team } from '../../game/types';
import { S, toQ, toV } from '../space';
import { WHEELS } from '../../sim/constants';
import { M, type BodyMeta } from './mats';
import { bodyNow, loadBody, preloadBodies, type BodyData } from './bodies';
import { applyLook, makeMaterial, type CarMaterial } from './paint';
import { wheelGeometry } from './wheels';
export { preloadBodies };
const mat = new THREE.Matrix4(), pos = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), scl = new THREE.Vector3(), AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3();
const FLIP = new THREE.Quaternion().setFromAxisAngle(AY, Math.PI);
const HELD = [25.255, 25.255, 22.755, 22.755] as const;       // suspension length when parked

export class CarModel {
  group = new THREE.Group();
  nozzle: THREE.Object3D[] = [];
  ready: Promise<void> = Promise.resolve();                    // resolves when the body mesh is in place
  private body = new THREE.Mesh(); private wheels: THREE.InstancedMesh; private material: CarMaterial; private meta: BodyMeta | null = null;
  private look: CarLook; private team: Team; private env: THREE.Texture | null = null; private dead = false;
  private spin = 0; private lastV = 0; private brake = 0; private glow = 0.5; private drop = [0, 0, 0, 0];
  constructor(info: CarInfo, private quality: Quality) {
    this.look = info.look; this.team = info.team; this.material = makeMaterial(quality);
    this.wheels = new THREE.InstancedMesh(wheelGeometry(info.look.wheels, quality === 'low'), this.material, 4);
    this.wheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.wheels.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -0.1), 1);
    this.body.castShadow = this.wheels.castShadow = true; this.body.receiveShadow = this.wheels.receiveShadow = true; this.body.visible = this.wheels.visible = false;
    for (let i = 0; i < 2; i++) { const o = new THREE.Object3D(); o.position.set(0, 0.02, 0.5); this.nozzle.push(o); this.group.add(o); }
    this.group.add(this.body, this.wheels); this.refresh();
  }
  private refresh() {
    const id = this.look.body, now = bodyNow(id); applyLook(this.material, this.look, this.team, this.quality);
    this.wheels.geometry = wheelGeometry(this.look.wheels, this.quality === 'low');
    if (now) this.fit(now); else this.ready = loadBody(id).then(d => { if (!this.dead && this.look.body === id) this.fit(d); });
  }
  private fit(d: BodyData) {
    this.meta = d.meta; this.body.geometry = this.quality === 'low' ? d.lo : d.hi; this.body.material = this.material; this.body.visible = this.wheels.visible = true;
    d.meta.nozzles.slice(0, 2).forEach((n, i) => this.nozzle[i].position.set(n[0] * S, n[1] * S, -n[2] * S));
    if (d.meta.nozzles.length < 2) this.nozzle[1].position.copy(this.nozzle[0].position);
    this.placeWheels(0);
  }
  private placeWheels(steer: number) {
    const m = this.meta; if (!m) return;
    for (let i = 0; i < 4; i++) {
      const front = i < 2, right = i % 2 === 0, w = WHEELS[i], r = front ? m.wheel.fr : m.wheel.rr, wd = front ? m.wheel.fw : m.wheel.rw, x = front ? m.wheel.fx : m.wheel.rx;
      pos.set((right ? x : -x) * S, (r - 17 - this.drop[i]) * S, -w.x * S);
      qa.setFromAxisAngle(AY, front ? -steer : 0); qa.multiply(qb.setFromAxisAngle(AX, -this.spin * (front ? 1 : m.wheel.fr / m.wheel.rr))); if (!right) qa.multiply(FLIP);
      this.wheels.setMatrixAt(i, mat.compose(pos, qa, scl.set(wd * S, r * S, r * S)));
    }
    this.wheels.instanceMatrix.needsUpdate = true;
  }
  update(p: CarPose, dt: number, _t: number): void {
    this.group.visible = !p.demoed; if (p.demoed) return;
    toV(p.x, p.y, p.z, this.group.position); toQ(p.qx, p.qy, p.qz, p.qw, this.group.quaternion);
    fwd.set(0, 0, -1).applyQuaternion(this.group.quaternion);
    const v = (-p.vx * fwd.x + p.vz * fwd.y - p.vy * fwd.z) * S, r = (this.meta?.wheel.fr ?? 16) * S;
    this.spin = (this.spin + v / r * dt * (p.sliding ? 1.3 : 1)) % (Math.PI * 200);
    for (let i = 0; i < 4; i++) { const d = Math.min(7.5, Math.max(-9, p.sus[i] - HELD[i])); this.drop[i] += (d - this.drop[i]) * Math.min(1, dt * 40); }
    this.placeWheels(p.steer * 1.05);
    const k = Math.min(1, dt * 12), acc = dt > 0 ? (Math.abs(v) - Math.abs(this.lastV)) / dt : 0; this.lastV = v;
    this.brake += ((p.ground && acc < -7 ? 1 : v < -1 ? 0.35 : 0) - this.brake) * k; this.glow += ((p.boosting ? 5 : 0.55) - this.glow) * Math.min(1, dt * 20);
    const pal = this.material.u.uPal.value; pal[M.TAIL].w = 0.8 + 2.2 * this.brake; pal[M.NOZZLE].w = this.glow;
  }
  setEnv(env: THREE.Texture | null) { this.env = env; this.material.envMap = env; this.material.needsUpdate = true; }
  setQuality(q: Quality) { if (q === this.quality) return; this.quality = q; const old = this.material; this.material = makeMaterial(q); this.material.envMap = this.env; this.body.material = this.wheels.material = this.material; old.dispose(); this.refresh(); }
  setLook(look: CarLook, team: Team) { this.look = look; this.team = team; this.refresh(); }
  dispose() { this.dead = true; this.material.dispose(); this.wheels.dispose(); this.group.removeFromParent(); }  // meshes and masks are shared, so they stay
}
