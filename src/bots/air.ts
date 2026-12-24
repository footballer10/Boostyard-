import type { Car, Controls } from '../sim/car';
import type { Arena } from '../sim/arena';
import type { Rules } from '../sim/world';
import { BOOST_ACCEL_AIR, JUMP_ACCEL, JUMP_IMPULSE, JUMP_MIN_TIME } from '../sim/constants';
import { clamp } from './util';

// ---- turning in the air ----
const ACC_P = 12.46, ACC_Y = 9.11, ACC_R = 38.34;     // top spin-up on each axis, rad/s²
function axis(e: number, w: number, acc: number) {
  const s = Math.abs(e), want = Math.min(s * 9, Math.sqrt(2 * acc * 0.8 * s), 5.4) * (e < 0 ? -1 : 1);
  const u = (want - w) / (acc * 0.035);
  return u < -1 ? -1 : u > 1 ? 1 : u;
}
export let offBy = 0;    // angle still to go after the last face() call
// Turn the car so its nose points along (dx,dy,dz) and its roof along (ax,ay,az), as fast as the car allows.
export function face(c: Car, dx: number, dy: number, dz: number, ax: number, ay: number, az: number, out: Controls) {
  let L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= L; dy /= L; dz /= L;
  let k = ax * dx + ay * dy + az * dz; ax -= dx * k; ay -= dy * k; az -= dz * k;
  L = Math.sqrt(ax * ax + ay * ay + az * az);
  if (L < 0.05) { k = c.ux * dx + c.uy * dy + c.uz * dz; ax = c.ux - dx * k; ay = c.uy - dy * k; az = c.uz - dz * k; L = Math.sqrt(ax * ax + ay * ay + az * az) || 1; }
  ax /= L; ay /= L; az /= L;
  // right = up x forward
  const rx = ay * dz - az * dy, ry = az * dx - ax * dz, rz = ax * dy - ay * dx;
  const tr = c.fx * dx + c.fy * dy + c.fz * dz + c.rx * rx + c.ry * ry + c.rz * rz + c.ux * ax + c.uy * ay + c.uz * az;
  const th = Math.acos(clamp((tr - 1) / 2, -1, 1));
  let ex = c.fy * dz - c.fz * dy + c.ry * rz - c.rz * ry + c.uy * az - c.uz * ay;
  let ey = c.fz * dx - c.fx * dz + c.rz * rx - c.rx * rz + c.uz * ax - c.ux * az;
  let ez = c.fx * dy - c.fy * dx + c.rx * ry - c.ry * rx + c.ux * ay - c.uy * ax;
  L = Math.sqrt(ex * ex + ey * ey + ez * ez);
  if (L < 1e-4) { if (th > 1) { ex = c.ux; ey = c.uy; ez = c.uz; L = 1; } else L = 1; }
  k = th / L; ex *= k; ey *= k; ez *= k;
  offBy = th;
  spin(c, ex, ey, ez, out);
}
// Nose along a direction, roll doesn't matter.
export function point(c: Car, dx: number, dy: number, dz: number, out: Controls) {
  const L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= L; dy /= L; dz /= L;
  let ex = c.fy * dz - c.fz * dy, ey = c.fz * dx - c.fx * dz, ez = c.fx * dy - c.fy * dx;
  const S = Math.sqrt(ex * ex + ey * ey + ez * ez), th = Math.atan2(S, c.fx * dx + c.fy * dy + c.fz * dz);
  offBy = th;
  if (S < 1e-4) { if (th > 1) { ex = c.rx * th; ey = c.ry * th; ez = c.rz * th; } } else { const k = th / S; ex *= k; ey *= k; ez *= k; }
  spin(c, ex, ey, ez, out);
}
function spin(c: Car, ex: number, ey: number, ez: number, out: Controls) {
  const wp = -(c.wx * c.rx + c.wy * c.ry + c.wz * c.rz), wy = c.wx * c.ux + c.wy * c.uy + c.wz * c.uz, wr = -(c.wx * c.fx + c.wy * c.fy + c.wz * c.fz);
  out.pitch = axis(-(ex * c.rx + ey * c.ry + ez * c.rz), wp, ACC_P);
  out.yaw = axis(ex * c.ux + ey * c.uy + ez * c.uz, wy, ACC_Y);
  out.roll = axis(-(ex * c.fx + ey * c.fy + ez * c.fz), wr, ACC_R);
}

// ---- jumping ----
// Height gained after a time, for a held jump and for a double jump, on flat ground.
export class JumpTable {
  one = new Float32Array(200); two = new Float32Array(200);   // every 1/60 s
  top1 = 0; top2 = 0; t1 = 0; t2 = 0;                          // highest points and when
  constructor(rules: Rules) {
    const run = (dbl: boolean, a: Float32Array) => {
      let z = 0, v = 0; const dt = 1 / 120;
      for (let i = 0; i < 400; i++) {
        if (i % 2 === 0) a[i / 2] = z;
        const t = i * dt;
        if (i === 0) v += JUMP_IMPULSE * rules.jumpPower;
        if (t < 0.2) v += JUMP_ACCEL * rules.jumpPower * (t < JUMP_MIN_TIME ? 0.62 : 1) * dt;
        if (dbl && i === 27) v += JUMP_IMPULSE;
        v -= rules.gravity * dt; z += v * dt;
      }
    };
    run(false, this.one); run(true, this.two);
    for (let i = 0; i < 200; i++) {
      if (this.one[i] > this.top1) { this.top1 = this.one[i]; this.t1 = i / 60; }
      if (this.two[i] > this.top2) { this.top2 = this.two[i]; this.t2 = i / 60; }
    }
  }
  // time to climb by h, or a big number
  time(h: number, dbl: boolean) {
    if (h <= 0) return 0;
    const a = dbl ? this.two : this.one;
    if (h > (dbl ? this.top2 : this.top1)) return 9;
    let i = 1; while (i < 199 && a[i] < h) i++;
    return (i - 1 + (h - a[i - 1]) / (a[i] - a[i - 1] || 1)) / 60;
  }
}

// ---- flying to a point ----
export interface FlightCheck { ok: boolean; boost: number; dx: number; dy: number; dz: number; off: number; speed: number; need: number }
export const flight: FlightCheck = { ok: false, boost: 0, dx: 0, dy: 0, dz: 0, off: 0, speed: 0, need: 0 };
// Can this car be at (x,y,z) in T seconds? jump: 0 already flying, 1 single jump first, 2 double jump first.
export function canFly(c: Car, x: number, y: number, z: number, T: number, jump: 0 | 1 | 2, rules: Rules): FlightCheck {
  const g = rules.gravity, B = BOOST_ACCEL_AIR * rules.boostPower + 66, F = flight;
  let vx = c.vx, vy = c.vy, vz = c.vz, sx = 0, sy = 0, sz = 0;
  if (jump) {
    const J = JUMP_IMPULSE * rules.jumpPower, A = JUMP_ACCEL * rules.jumpPower, t2 = 0.225;
    const dv = J + A * 0.19 + (jump === 2 ? JUMP_IMPULSE : 0);
    const ds = J * T + A * 0.19 * (T - 0.105) + (jump === 2 ? JUMP_IMPULSE * (T - t2) : 0);
    vx += c.ux * dv; vy += c.uy * dv; vz += c.uz * dv; sx = c.ux * ds; sy = c.uy * ds; sz = c.uz * ds;
  }
  const ex = x - (c.px + c.vx * T + sx), ey = y - (c.py + c.vy * T + sy), ez = z - (c.pz + c.vz * T + sz - 0.5 * g * T * T);
  const D = Math.sqrt(ex * ex + ey * ey + ez * ez);
  F.off = D; F.dx = ex; F.dy = ey; F.dz = ez;
  if (D < 1) { F.ok = true; F.boost = 0; F.need = 0; F.speed = Math.hypot(vx, vy, vz - g * T); return F; }
  const fx = ex / D, fy = ey / D, fz = ez / D;
  const phi = Math.acos(clamp(fx * c.fx + fy * c.fy + fz * c.fz, -1, 1));
  const turn = 0.75 * 2 * Math.sqrt(phi / 9);
  const t1 = turn * clamp(1 - 0.3 / (phi + 1e-3), 0, 1), left = T - t1;
  if (left <= 0.05) { F.ok = false; F.need = 9; return F; }
  const need = (2 * D) / (left * left) / B; F.need = need;
  const t2 = T - left * Math.sqrt(1 - clamp(need, 0, 1)), dv = B * (t2 - t1);
  const wx = vx + fx * dv, wy = vy + fy * dv, wz = vz - g * T + fz * dv;
  F.speed = Math.sqrt(wx * wx + wy * wy + wz * wz); F.boost = (t2 - t1) * rules.boostUse;
  F.ok = need < 0.93 && F.speed < 2200 && (rules.unlimitedBoost || F.boost < c.boost - 2);
  return F;
}

// ---- where a falling car will land ----
export const landing = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1, vx: 0, vy: 0, vz: 0 };
export function findLanding(c: Car, a: Arena, g: number) {
  let x = c.px, y = c.py, z = c.pz, vz = c.vz, t = 0; const { vx, vy } = c, L = landing;
  for (let i = 0; i < 60; i++) {
    const d = a.dist(x, y, z);
    if (d < 25 && a.nx * vx + a.ny * vy + a.nz * vz < 20) break;
    const h = clamp((d - 15) / (Math.sqrt(vx * vx + vy * vy + vz * vz) + 200), 0.017, 0.15);
    x += vx * h; y += vy * h; z += vz * h - 0.5 * g * h * h; vz -= g * h; t += h;
  }
  L.t = t; L.x = x; L.y = y; L.z = z; L.nx = a.nx; L.ny = a.ny; L.nz = a.nz; L.vx = vx; L.vy = vy; L.vz = vz;
  return L;
}
