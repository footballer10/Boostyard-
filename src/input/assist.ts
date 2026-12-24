import type { Car, Controls } from '../sim/car';
import type { InputSettings } from './keys';
const clamp = (v: number) => (v < -1 ? -1 : v > 1 ? 1 : v);
// Steers the car in the air towards a wanted nose and roof direction, using only the normal controls.
export function aim(car: Car, fx: number, fy: number, fz: number, ux: number, uy: number, uz: number, out: Controls, gain = 1) {
  const L = Math.hypot(fx, fy, fz) || 1; fx /= L; fy /= L; fz /= L;
  const x = fx * car.fx + fy * car.fy + fz * car.fz, y = fx * car.rx + fy * car.ry + fz * car.rz, z = fx * car.ux + fy * car.uy + fz * car.uz;
  const p = Math.atan2(z, Math.hypot(x, y) * Math.sign(x || 1)), yw = Math.atan2(y, x);
  const wp = -(car.wx * car.rx + car.wy * car.ry + car.wz * car.rz), wy = car.wx * car.ux + car.wy * car.uy + car.wz * car.uz, wr = -(car.wx * car.fx + car.wy * car.fy + car.wz * car.fz);
  const ur = ux * car.rx + uy * car.ry + uz * car.rz, uu = ux * car.ux + uy * car.uy + uz * car.uz, r = Math.atan2(ur, uu);
  out.pitch = clamp((p * 4 - wp * 0.75) * gain); out.yaw = clamp((yw * 4 - wy * 0.85) * gain); out.roll = clamp((r * 2.2 - wr * 0.32) * gain);
}
// Beginner help, off by default. Landing help levels the car while falling with no keys held;
// aerial assist points the nose at the ball while boosting in the air. Any steering key takes over at once.
export function assist(car: Car, ball: { px: number; py: number; pz: number } | null, ballCam: boolean, x: number, y: number, roll: number, s: InputSettings, out: Controls) {
  if (car.flipping || (car.jumping && !out.boost) || car.airTime < 0.08) return;
  if (x || roll || (out.jump && !car.jumpHeld)) return;
  if (s.aerialAssist && out.boost && ball && ballCam) {
    const dx = ball.px - car.px, dy = ball.py - car.py, dz = ball.pz - car.pz, d = Math.hypot(dx, dy, dz);
    // lead the climb against gravity
    aim(car, dx - car.vx * 0.25, dy - car.vy * 0.25, dz + 0.28 * d - car.vz * 0.2, 0, 0, 1, out);
    return;
  }
  if (s.landingAssist && !y && !out.boost && car.airTime > 0.35 && car.vz < 150) {
    const v = Math.hypot(car.vx, car.vy);
    if (v > 300) aim(car, car.vx, car.vy, 0, 0, 0, 1, out, 0.8); else aim(car, car.fx, car.fy, 0, 0, 0, 1, out, 0.8);
  }
}
