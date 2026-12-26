import * as THREE from 'three';
import { access } from './palette';
import type { Arena } from '../sim/arena';
import type { CarPose, Frame } from '../game/types';
import { S } from './space';

export interface CameraSettings { distance: number; height: number; angle: number; fov: number; stiffness: number; swivel: number; shake: number; ballCam: boolean }
export const defaultCamera = (): CameraSettings => ({ distance: 280, height: 115, angle: -4, fov: 108, stiffness: 0.45, swivel: 0.6, shake: 0.6, ballCam: true });
export const CAMERA_LIMITS = { distance: [160, 420], height: [50, 200], angle: [-15, 5], fov: [70, 115], stiffness: [0, 1], swivel: [0, 1], shake: [0, 1] } as const;

const smooth = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
// Chase camera. All maths in game units; the result is written to a three.js camera.
export class ChaseCam {
  ballCam = true; lookBack = false;
  private dx = 0; private dy = 1; private dz = 0;     // smoothed look direction
  private sx = 0; private sy = 0; private sz = 0;     // smoothed "above the car" offset direction
  private dist = 280; private fov = 108; private trauma = 0; private t = 0; private kick = 0;
  private px = 0; private py = 0; private pz = 0; private snap = true; private lift = 0; private turn = 0;
  readonly pos = { x: 0, y: 0, z: 0 }; readonly right = { x: 1, y: 0, z: 0 };
  constructor(public cam: THREE.PerspectiveCamera, public settings: CameraSettings, private arena: Arena) { this.ballCam = settings.ballCam; }
  setArena(a: Arena) { this.arena = a; }
  cut() { this.snap = true; }
  shake(amount: number) { this.trauma = Math.min(1, this.trauma + amount); }
  punch(amount: number) { this.kick = Math.min(9, this.kick + amount); }

  follow(car: CarPose, ball: Frame['ball'], dt: number) {
    const s = this.settings;
    const fx = 1 - 2 * (car.qy * car.qy + car.qz * car.qz), fy = 2 * (car.qx * car.qy + car.qz * car.qw), fz = 2 * (car.qx * car.qz - car.qy * car.qw);
    const ux = 2 * (car.qx * car.qz + car.qy * car.qw), uy = 2 * (car.qy * car.qz - car.qx * car.qw), uz = 1 - 2 * (car.qx * car.qx + car.qy * car.qy);
    const speed = Math.hypot(car.vx, car.vy, car.vz);
    // above the car: world up, leaning towards the surface normal on walls so the car never blocks the view
    let ox = 0, oy = 0, oz = 1;
    if (car.ground) { const k = 0.75; ox = ux * k; oy = uy * k; oz = Math.max(uz * k, -0.6) + (1 - k); const L = Math.hypot(ox, oy, oz) || 1; ox /= L; oy /= L; oz /= L; }
    const k0 = this.snap ? 1 : smooth(5, dt);
    this.sx += (ox - this.sx) * k0; this.sy += (oy - this.sy) * k0; this.sz += (oz - this.sz) * k0;
    const cx = car.x + this.sx * s.height, cy = car.y + this.sy * s.height, cz = car.z + this.sz * s.height;

    // where to look
    let tx: number, ty: number, tz: number, rate: number;
    const useBall = this.ballCam && ball.visible && !this.lookBack;
    if (useBall) {
      tx = ball.x - cx; ty = ball.y - cy; tz = ball.z - cz;
      const h = Math.hypot(tx, ty);
      // a ball right on top of the car would spin the view: hold the heading instead
      if (h < 190) { const w = Math.max(0, (h - 40) / 150), hx = this.dx, hy = this.dy, H = Math.hypot(hx, hy) || 1; tx = tx * w + (hx / H) * 190 * (1 - w); ty = ty * w + (hy / H) * 190 * (1 - w); }
      rate = 9 + 16 * s.stiffness;
    } else if (car.ground) { tx = fx; ty = fy; tz = fz; rate = (4 + 9 * s.stiffness) * (0.6 + s.swivel * 0.7); }
    else if (Math.hypot(car.vx, car.vy) > 350) { tx = car.vx; ty = car.vy; tz = car.vz * 0.5; rate = 3 + 4 * s.stiffness; }
    else { tx = this.dx; ty = this.dy; tz = this.dz * 0.9; rate = 3; }
    if (this.lookBack) { tx = -fx; ty = -fy; tz = 0; rate = 40; }
    let L = Math.hypot(tx, ty, tz) || 1; tx /= L; ty /= L; tz /= L;
    const k = this.snap ? 1 : smooth(rate, dt);
    this.dx += (tx - this.dx) * k; this.dy += (ty - this.dy) * k; this.dz += (tz - this.dz) * k;
    L = Math.hypot(this.dx, this.dy, this.dz); if (L < 0.05) { this.dx = tx; this.dy = ty; this.dz = tz; } else { this.dx /= L; this.dy /= L; this.dz /= L; }

    // the camera falls back a little at speed and stretches when boosting
    const want = s.distance * (1 + (1 - s.stiffness) * 0.28 * Math.min(1, speed / 2300) + (car.supersonic ? 0.05 : 0));
    this.dist += (want - this.dist) * (this.snap ? 1 : smooth(4, dt));
    // looking up at a high ball: come in closer behind and below the car, not through the floor
    let x = cx - this.dx * this.dist, y = cy - this.dy * this.dist, z = cz - this.dz * this.dist;
    const A = this.arena;
    for (let i = 0; i < 3; i++) { const d = A.dist(x, y, z), min = 22; if (d < min) { x += A.nx * (min - d); y += A.ny * (min - d); z += A.nz * (min - d); } }
    // squeezed between wall and car: slide up along the wall until there is room, never into the car
    const room = Math.min(200, s.distance * 0.8), z0 = z;
    for (let i = 0; i < 10; i++) {
      const ex = x - car.x, ey = y - car.y, ez = z - car.z, d = Math.sqrt(ex * ex + ey * ey + ez * ez); if (d >= room) break;
      const step = (room - d) * 0.8 + 4, wall = A.dist(x, y, z) < 60 && Math.abs(A.nz) < 0.7;
      z += step; if (!wall && d > 1) { x += (ex / d) * step * 0.5; y += (ey / d) * step * 0.5; }
      const q = A.dist(x, y, z); if (q < 22) { x += A.nx * (22 - q); y += A.ny * (22 - q); z += A.nz * (22 - q); }
    }
    // never on the other side of a goal post: come back to the car's side of anything in between
    const sx = car.x + ux * 45, sy = car.y + uy * 45, sz = car.z + uz * 45, gx = x - sx, gy = y - sy, gz = z - sz, G = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
    if (G > 40 && A.ray(sx, sy, sz, gx / G, gy / G, gz / G, G)) { const t = Math.max(30, A.t - 26); x = sx + (gx / G) * t; y = sy + (gy / G) * t; z = sz + (gz / G) * t + (G - t) * 0.6; for (let i = 0; i < 3; i++) { const q = A.dist(x, y, z); if (q < 22) { x += A.nx * (22 - q); y += A.ny * (22 - q); z += A.nz * (22 - q); } } }
    // still something in between (deep goal corners, under the bar): swing round the car towards the open side
    const need = this.swing(car, ux, uy, uz, x, y, z), held = this.snap ? 0 : this.turn - dt * 1.6; this.turn = Math.max(need, held, 0);
    if (this.turn > 0) { this.at(this.turn); x = this.qx; y = this.qy; z = this.qz; }
    this.lift += ((z - z0) - this.lift) * (this.snap ? 1 : smooth(12, dt));
    this.px = x; this.py = y; this.pz = z;

    // look along the direction, tipped by the angle setting, keeping the car in the lower middle of the picture
    const a = (s.angle * Math.PI) / 180 - Math.min(0.42, Math.max(0, this.lift) / 330);     // higher up looks further down, so the car stays in view
    let lx = cx + this.dx * 1200 - x, ly = cy + this.dy * 1200 - y, lz = cz + this.dz * 1200 - z;
    if (this.turn > 0) { // and keep the car in the picture while doing so
      const w = Math.min(0.7, this.turn * 1.4), m = Math.hypot(lx, ly, lz) || 1, ax = car.x - x, ay = car.y - y, az = car.z + 40 - z, n = Math.hypot(ax, ay, az) || 1;
      lx = (lx / m) * (1 - w) + (ax / n) * w; ly = (ly / m) * (1 - w) + (ay / n) * w; lz = (lz / m) * (1 - w) + (az / n) * w;
    }
    const H = Math.hypot(lx, ly) || 1; const pitch = Math.max(-1.45, Math.min(1.45, Math.atan2(lz, H) + a)), M = Math.cos(pitch);
    lx = (lx / H) * M; ly = (ly / H) * M; lz = Math.sin(pitch);
    const fovWant = s.fov + (car.supersonic ? 4 : car.boosting ? 2 : 0) + this.kick;
    this.kick *= Math.exp(-6 * dt);
    this.fov += (fovWant - this.fov) * (this.snap ? 1 : smooth(6, dt));
    this.apply(lx, ly, lz, dt);
    this.snap = false;
  }
  // Line of sight from just above the car: how far it is free, up to len.
  private free(dx: number, dy: number, dz: number, len: number, gap: number) {
    const A = this.arena; let t = 0;
    for (let i = 0; i < 40 && t < len; i++) { const d = A.dist(this.ox + dx * t, this.oy + dy * t, this.oz + dz * t); if (t > 24 && d < Math.min(gap, 6 + t * 0.12)) return t; t += Math.max(7, d * 0.9); }
    return len;
  }
  private ox = 0; private oy = 0; private oz = 0; private ax = 0; private ay = 0; private az = 0; private bx = 0; private by = 0; private bz = 0; private len = 0;
  private qx = 0; private qy = 0; private qz = 0;
  // The camera place when turned by k (0 = where it wants to be, 1 = straight towards open space). Returns the distance it has there.
  private at(k: number) {
    let dx = this.ax * (1 - k) + this.bx * k, dy = this.ay * (1 - k) + this.by * k, dz = this.az * (1 - k) + this.bz * k; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
    const t = this.free(dx, dy, dz, this.len, 18); this.qx = this.ox + dx * t; this.qy = this.oy + dy * t; this.qz = this.oz + dz * t; return t;
  }
  // How far the camera has to turn round the car for a clear view: 0 almost everywhere.
  private swing(car: CarPose, ux: number, uy: number, uz: number, x: number, y: number, z: number) {
    const A = this.arena, g = A.shape; this.ox = car.x + ux * 25; this.oy = car.y + uy * 25; this.oz = car.z + uz * 25;
    { const d = A.dist(this.ox, this.oy, this.oz); if (d < 16) { this.ox += A.nx * (16 - d); this.oy += A.ny * (16 - d); this.oz += A.nz * (16 - d); } }
    const dx = x - this.ox, dy = y - this.oy, dz = z - this.oz, L = Math.hypot(dx, dy, dz) || 1; this.ax = dx / L; this.ay = dy / L; this.az = dz / L;
    const ok = L > 120 && A.dist(x, y, z) > 12 && this.free(this.ax, this.ay, this.az, L, -1) >= L; if (ok && this.turn <= 0) return 0;
    // open space: the middle of the goal when the car is in it, otherwise the middle of the pitch
    const end = Math.sign(car.y) || 1, inGoal = g.goalD > 0 && Math.abs(car.y) > g.hy - 60 && Math.abs(car.x) < g.goalW + 40 && car.z < g.goalH + 20;
    const px = inGoal ? car.x * 0.4 : car.x * 0.5, py = inGoal ? end * (g.hy + g.goalD * 0.25) : car.y * 0.5, pz = inGoal ? 260 : Math.min(g.h * 0.5, Math.max(200, car.z * 0.8));
    const ex = px - this.ox, ey = py - this.oy, ez = pz - this.oz, E = Math.hypot(ex, ey, ez) || 1; this.bx = ex / E; this.by = ey / E; this.bz = ez / E; this.len = Math.max(150, Math.min(L, this.settings.distance * 1.1));
    if (ok) return 0; let best = 1, far = 0; const want = Math.min(200, this.len * 0.8);
    for (let k = 0.06; k <= 1.001; k += 0.0783) { const t = this.at(k); if (t >= want) return k; if (t > far) { far = t; best = k; } }
    return best;
  }
  // Free or scripted camera.
  look(x: number, y: number, z: number, tx: number, ty: number, tz: number, fov: number, dt: number) {
    this.px = x; this.py = y; this.pz = z; this.fov = fov; this.apply(tx - x, ty - y, tz - z, dt); this.snap = true;
  }
  private apply(lx: number, ly: number, lz: number, dt: number) {
    const c = this.cam; this.t += dt;
    const q = this.trauma * this.trauma * this.settings.shake * (access.calm ? 0.2 : 1); this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const n = (f: number, o: number) => Math.sin(this.t * f + o) * 0.6 + Math.sin(this.t * f * 2.3 + o * 3) * 0.4;
    c.position.set(-this.px * S, this.pz * S, -this.py * S);
    c.up.set(0, 1, 0);
    c.lookAt(c.position.x - lx, c.position.y + lz, c.position.z - ly);
    if (q > 0.0005) { c.rotateZ(n(31, 1) * q * 0.05); c.rotateX(n(37, 2) * q * 0.035); c.rotateY(n(29, 5) * q * 0.035); }
    // the setting is the sideways angle, as players know it; on tall windows keep enough height
    const h = THREE.MathUtils.degToRad(this.fov), v = 2 * Math.atan(Math.tan(h / 2) / Math.max(1.2, c.aspect));
    const f = THREE.MathUtils.radToDeg(v); if (Math.abs(f - c.fov) > 0.01) { c.fov = f; c.updateProjectionMatrix(); }
    this.pos.x = this.px; this.pos.y = this.py; this.pos.z = this.pz;
    const L = Math.hypot(lx, ly) || 1; this.right.x = -ly / L; this.right.y = lx / L;
  }
}
