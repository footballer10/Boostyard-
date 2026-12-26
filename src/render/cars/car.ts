import * as THREE from 'three';
import type { CarInfo, CarLook, CarPose, Quality, Team } from '../../game/types';
import { S, toQ, toV } from '../space';
import { WHEELS } from '../../sim/constants';
import { M, type BodyMeta } from './mats';
import { bodyNow, loadBody, preloadBodies, type BodyData } from './bodies';
import { applyLook, makeMaterial, type CarMaterial } from './paint';
import { wheelGeometry } from './wheels';
import { ACCENTS } from '../../content/cosmetics';
import { TEAM_COLORS } from '../palette';
import { fitOf } from './fit';
import { Plate, PLATE_IDS } from './plates';
import { TOPPER_MOVES, topperGeometry, topperMaterial, type TopperMaterial } from './toppers';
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
  private plate: Plate | null = null; private hat: THREE.Mesh<THREE.BufferGeometry, TopperMaterial> | null = null; private sway = { x: 0, z: 0, vx: 0, vz: 0, turn: 0, up: 1, cx: 0, cy: 0, cz: 0 };
  hide = false;                                                 // true while the topper would cover the ball
  constructor(info: CarInfo, private quality: Quality) {
    this.look = info.look; this.team = info.team; this.material = makeMaterial(quality);
    this.wheels = new THREE.InstancedMesh(wheelGeometry(info.look.wheels, quality === 'low'), this.material, 4);
    this.wheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.wheels.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -0.1), 1);
    this.body.castShadow = this.wheels.castShadow = true; this.body.receiveShadow = this.wheels.receiveShadow = true; this.body.visible = this.wheels.visible = false;
    for (let i = 0; i < 2; i++) { const o = new THREE.Object3D(); o.position.set(0, 0.02, 0.5); this.nozzle.push(o); this.group.add(o); }
    this.group.add(this.body, this.wheels); this.refresh();
  }
  private refresh() {
    this.dress(); const id = this.look.body, now = bodyNow(id); applyLook(this.material, this.look, this.team, this.quality);
    this.wheels.geometry = wheelGeometry(this.look.wheels, this.quality === 'low');
    if (now) this.fit(now); else this.ready = loadBody(id).then(d => { if (!this.dead && this.look.body === id) this.fit(d); });
  }
  // Topper and plate: one mesh each, only when worn.
  private dress() {
    const { look, team } = this, trim = (ACCENTS.find((a) => a.id === look.accent) ?? ACCENTS[0]).color, tc = TEAM_COLORS[team], fit = fitOf(look.body), shown = !!this.meta && bodyNow(look.body)?.meta === this.meta;
    const g = topperGeometry(look.topper ?? 'none', tc, trim, this.quality === 'low');
    if (!g) { if (this.hat) { this.hat.material.dispose(); this.hat.removeFromParent(); this.hat = null; } } else {
      if (!this.hat) { this.hat = new THREE.Mesh(g, topperMaterial(this.quality)); this.hat.material.envMap = this.env; this.hat.castShadow = this.hat.receiveShadow = true; this.group.add(this.hat); }
      this.hat.geometry = g; this.hat.position.set(0, fit.top[0] * S, -fit.top[1] * S); this.hat.scale.setScalar(fit.top[2]); this.hat.visible = shown;
    }
    if (!PLATE_IDS.includes(look.plate ?? 'none')) { this.plate?.dispose(); this.plate = null; } else {
      if (!this.plate) { this.plate = new Plate(); this.plate.mesh.material.envMap = this.env; this.group.add(this.plate.mesh); }
      const [y, f, w, h, lean] = fit.plate, m = this.plate.mesh; this.plate.draw(look.plate!, look.plateText, tc, trim, w); m.position.set(0, y * S, -f * S); m.scale.set(w * S, h * S, 1.8 * S); m.rotation.x = -lean; m.visible = shown;
    }
  }
  // Small springs so that toppers nod and lean with the car, plus the turning parts.
  private swing(p: CarPose, dt: number) {
    const h = this.hat, w = this.sway; if (!h) return; const mv = TOPPER_MOVES[this.look.topper!] ?? {}, k = mv.spring ?? 0, sp = Math.hypot(p.vx, p.vy, p.vz), up = Math.min(dt, 0.033);
    if (dt > 0) {
      pos.set(-(p.vx - w.cx) * S, (p.vz - w.cz) * S, -(p.vy - w.cy) * S).divideScalar(dt).applyQuaternion(qa.copy(this.group.quaternion).invert()); w.cx = p.vx; w.cy = p.vy; w.cz = p.vz;
      const ax = Math.max(-45, Math.min(45, pos.z)), az = Math.max(-45, Math.min(45, -pos.x)); w.vx += (ax * 0.55 * k - w.x * 190 - w.vx * 7) * up; w.vz += (az * 0.55 * k - w.z * 190 - w.vz * 7) * up; w.x = Math.max(-0.3, Math.min(0.3, w.x + w.vx * up)); w.z = Math.max(-0.3, Math.min(0.3, w.z + w.vz * up));
      if (mv.turn) w.turn = (w.turn + (mv.turn[0] + mv.turn[1] * sp / 1000) * Math.PI * 2 * dt) % (Math.PI * 2);
      w.up += ((this.hide ? 0 : 1) - w.up) * Math.min(1, dt * 12);
    }
    else if (!this.hide) w.up = 1;                               // standing still for a photo
    h.rotation.set(w.x, 0, w.z); h.material.u.uTurn.value = w.turn; h.material.u.uWind.value += dt * (4 + Math.min(16, sp * 0.009)); h.visible = !!this.meta && w.up > 0.03; h.scale.setScalar(fitOf(this.look.body).top[2] * w.up);
  }
  private fit(d: BodyData) {
    this.meta = d.meta; this.body.geometry = this.quality === 'low' ? d.lo : d.hi; this.body.material = this.material; this.body.visible = this.wheels.visible = true;
    d.meta.nozzles.slice(0, 2).forEach((n, i) => this.nozzle[i].position.set(n[0] * S, n[1] * S, -n[2] * S));
    if (d.meta.nozzles.length < 2) this.nozzle[1].position.copy(this.nozzle[0].position);
    this.placeWheels(0); this.dress();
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
    this.placeWheels(p.steer * 1.05); this.swing(p, dt);
    const k = Math.min(1, dt * 12), acc = dt > 0 ? (Math.abs(v) - Math.abs(this.lastV)) / dt : 0; this.lastV = v;
    this.brake += ((p.ground && acc < -7 ? 1 : v < -1 ? 0.35 : 0) - this.brake) * k; this.glow += ((p.boosting ? 5 : 0.55) - this.glow) * Math.min(1, dt * 20);
    const pal = this.material.u.uPal.value; pal[M.TAIL].w = 0.8 + 2.2 * this.brake; pal[M.NOZZLE].w = this.glow;
  }
  setEnv(env: THREE.Texture | null) { this.env = env; this.material.envMap = env; this.material.needsUpdate = true; for (const m of [this.hat?.material, this.plate?.mesh.material]) if (m) { m.envMap = env; m.needsUpdate = true; } }
  setQuality(q: Quality) { if (q === this.quality) return; this.quality = q; const old = this.material; this.material = makeMaterial(q); this.material.envMap = this.env; this.body.material = this.wheels.material = this.material; old.dispose(); if (this.hat) { this.hat.material.dispose(); this.hat.removeFromParent(); this.hat = null; } this.refresh(); }
  setLook(look: CarLook, team: Team) { this.look = look; this.team = team; this.refresh(); }
  dispose() { this.dead = true; this.hat?.material.dispose(); this.plate?.dispose(); this.material.dispose(); this.wheels.dispose(); this.group.removeFromParent(); }  // meshes and masks are shared, so they stay
}
