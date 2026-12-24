import type { Car, Controls } from '../sim/car';
import type { ArenaShape } from '../sim/arena';
import type { Rules } from '../sim/world';
import { BOOST_ACCEL_GROUND, CAR_MAX_SPEED, DRIVE_CURVE, STEER_CURVE, curve } from '../sim/constants';
import { clamp, mod2pi, sgn, TAU, wrap } from './util';

// ---- how fast and how tight a car can go ----
const WHEELBASE = 85;
const kT = new Float32Array(47);
for (let i = 0; i < kT.length; i++) kT[i] = Math.tan(curve(STEER_CURVE, i * 50)) / WHEELBASE;
// tightest curve at a speed, 1 / radius
export function maxCurve(v: number) { v = v < 0 ? -v : v; const x = Math.min(45.99, v / 50), i = x | 0; return kT[i] + (kT[i + 1] - kT[i]) * (x - i); }
export const turnRadius = (v: number) => 1 / maxCurve(v);
// fastest speed at which a curve can still be followed
export function speedForCurve(k: number) {
  if (k >= kT[0]) return 0; if (k <= kT[45]) return CAR_MAX_SPEED;
  let i = 0; while (i < 45 && kT[i + 1] > k) i++;
  return 50 * (i + (kT[i] - k) / (kT[i] - kT[i + 1]));
}

const TDT = 1 / 60, TN = 420;
// Speed and distance over time from standstill, with and without boost.
export class Travel {
  bv = new Float32Array(TN); bx = new Float32Array(TN); gv = new Float32Array(TN); gx = new Float32Array(TN);
  constructor(rules: Rules) {
    const run = (v: Float32Array, x: Float32Array, extra: number) => {
      for (let i = 1; i < TN; i++) {
        let a = 0, b = x[i - 1], c = v[i - 1];
        for (let k = 0; k < 4; k++) { a = 1600 * curve(DRIVE_CURVE, c) + extra; c = Math.min(CAR_MAX_SPEED, c + (a * TDT) / 4); b += (c * TDT) / 4; }
        v[i] = c; x[i] = b;
      }
    };
    run(this.bv, this.bx, BOOST_ACCEL_GROUND * rules.boostPower); run(this.gv, this.gx, 0);
    this.use = rules.unlimitedBoost ? 1e-6 : rules.boostUse;
  }
  use: number;
  private idx(a: Float32Array, x: number) {      // fractional index at which a rising table reaches x
    if (x <= a[0]) return 0;
    let lo = 0, hi = TN - 1;
    if (x >= a[hi]) return hi;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m] <= x) lo = m; else hi = m; }
    return lo + (a[hi] > a[lo] ? (x - a[lo]) / (a[hi] - a[lo]) : 0);
  }
  private val(a: Float32Array, i: number) { if (i >= TN - 1) return a[TN - 1]; const k = i | 0; return a[k] + (a[k + 1] - a[k]) * (i - k); }
  endSpeed = 0; boostUsed = 0;
  // Shortest time to cover a distance along a straight line. Sets endSpeed.
  time(d: number, v0: number, boost: number): number {
    let t = 0;
    if (d <= 0) { this.endSpeed = Math.max(0, v0); this.boostUsed = 0; return 0; }
    if (v0 < 0) { t = -v0 / 3500; d += (v0 * v0) / 7000; v0 = 0; }
    v0 = Math.min(v0, CAR_MAX_SPEED);
    let tb = boost / this.use;
    this.boostUsed = 0;
    if (tb > 0.02) {
      const i0 = v0 >= this.bv[TN - 1] ? TN - 1 : this.idx(this.bv, v0), x0 = this.val(this.bx, i0), i1 = Math.min(TN - 1, i0 + tb / TDT), x1 = this.val(this.bx, i1);
      if (i0 < TN - 1) {
        if (x0 + d <= x1) { const e = this.idx(this.bx, x0 + d); this.endSpeed = this.val(this.bv, e); this.boostUsed = (e - i0) * TDT * this.use; return t + (e - i0) * TDT; }
        t += (i1 - i0) * TDT; tb -= (i1 - i0) * TDT; d -= x1 - x0; v0 = this.val(this.bv, i1); this.boostUsed = (i1 - i0) * TDT * this.use;
      }
      if (v0 >= CAR_MAX_SPEED - 5 && tb > 0) { const q = Math.min(tb, d / v0); t += q; d -= q * v0; this.boostUsed += q * this.use; if (d <= 0.01) { this.endSpeed = v0; return t; } }
    }
    if (v0 >= 1405) { this.endSpeed = v0; return t + d / v0; }
    const i0 = this.idx(this.gv, v0), x0 = this.val(this.gx, i0), xe = this.gx[TN - 1];
    if (x0 + d <= xe) { const e = this.idx(this.gx, x0 + d); this.endSpeed = this.val(this.gv, e); return t + (e - i0) * TDT; }
    this.endSpeed = 1409; return t + (TN - 1 - i0) * TDT + (x0 + d - xe) / 1409;
  }
}

// ---- driving surfaces ----
// Side and back walls are unrolled onto the floor plane, so the same steering works everywhere.
// side: 0 floor, 1 +x wall, 2 -x wall, 3 +y wall, 4 -y wall
export type Side = 0 | 1 | 2 | 3 | 4;
export function unroll(z: number, r: number) {     // how far past the start of the ramp a point at height z on the wall is
  if (z >= r) return (r * Math.PI) / 2 + (z - r);
  return r * Math.acos(clamp(1 - z / r, -1, 1));
}
export function wallSide(nx: number, ny: number, nz: number): Side {
  if (nz > 0.8) return 0;
  return Math.abs(nx) >= Math.abs(ny) ? (nx < 0 ? 1 : 2) : (ny < 0 ? 3 : 4);
}
// Flat map coordinates of a surface point.
export const flat = { x: 0, y: 0 };
export function toFlat(x: number, y: number, z: number, side: Side, s: ArenaShape) {
  flat.x = x; flat.y = y;
  if (side === 1 || side === 2) flat.x = (side === 1 ? 1 : -1) * (s.hx - s.rFloor + unroll(z, s.rFloor));
  else if (side >= 3) flat.y = (side === 3 ? 1 : -1) * (s.hy - s.rFloor + unroll(z, s.rFloor));
  return flat;
}

// A car as the planner sees it: position and heading on the flat map.
export interface Pose { x: number; y: number; h: number; v: number; side: Side; w: number }
export function poseOf(c: Car, s: ArenaShape, out: Pose): Pose {
  // which wall is the car on?
  const side: Side = c.onGround && c.uz < 0.9 ? wallSide(c.ux, c.uy, 0) : 0;
  toFlat(c.px, c.py, Math.max(0, c.pz - 17 * c.uz), side, s);
  out.x = flat.x; out.y = flat.y; out.side = side;
  // moving up a wall counts as moving away from the middle
  const hx = side === 1 || side === 2 ? c.fx * c.uz - c.fz * c.ux : c.fx, hy = side >= 3 ? c.fy * c.uz - c.fz * c.uy : c.fy;
  out.h = Math.atan2(hy, hx); out.v = c.vx * c.fx + c.vy * c.fy + c.vz * c.fz;
  out.w = c.wx * c.ux + c.wy * c.uy + c.wz * c.uz;
  return out;
}

// ---- curve, line, curve paths ----
export class Route {
  // Field limits (flat map). Turns that would run up a wall count as much longer.
  bx = 1e9; by = 1e9;
  private wide(cx: number, cy: number, r: number, s: number, h: number, a: number) {
    if (a < 0.5 || (Math.abs(cx) + r < this.bx && Math.abs(cy) + r < this.by)) return 0;
    let w = 0;
    for (let i = 1; i <= 4; i++) { const g = h + (s * a * i) / 4, x = Math.abs(cx + s * r * Math.sin(g)) - this.bx, y = Math.abs(cy - s * r * Math.cos(g)) - this.by; if (x > w) w = x; if (y > w) w = y; }
    return w > 0 ? 300 + w * 4 : 0;
  }
  len = 1e9; a1 = 0; s1 = 1; r1 = 1; line = 0; a2 = 0; s2 = 1; r2 = 1; ux = 1; uy = 0;   // turn, straight, turn
  // to a point, facing any way
  toPoint(x: number, y: number, h: number, r: number, qx: number, qy: number) {
    this.len = 1e9; this.a2 = 0; this.r1 = this.r2 = r; this.s2 = 1; let low = 1e9;
    const nx = -Math.sin(h), ny = Math.cos(h);
    for (let s = -1; s <= 1; s += 2) {
      const p = s * r, dx = qx - x - p * nx, dy = qy - y - p * ny, D2 = dx * dx + dy * dy;
      if (D2 < r * r) continue;
      const L = Math.sqrt(D2 - r * r), k = -p, ux = (dx * L + dy * k) / D2, uy = (dy * L - dx * k) / D2;
      let a = mod2pi(s * (Math.atan2(uy, ux) - h)); if (a > TAU - 0.3) a = 0;
      const len = a * r + L, cost = len + this.wide(x + p * nx, y + p * ny, r, s, h, a);
      if (cost < low) { low = cost; this.len = len; this.a1 = a; this.s1 = s; this.line = L; this.ux = ux; this.uy = uy; }
    }
    return this.len;
  }
  // to a point facing hq at the end
  toPose(x: number, y: number, h: number, r1: number, qx: number, qy: number, hq: number, r2: number, w1 = 0, w2 = 0) {
    this.len = 1e9; let low = 1e9;      // w1, w2: turning sides to stick to when it hardly matters
    const nx = -Math.sin(h), ny = Math.cos(h), mx = -Math.sin(hq), my = Math.cos(hq);
    for (let s1 = -1; s1 <= 1; s1 += 2) for (let s2 = -1; s2 <= 1; s2 += 2) {
      const p1 = s1 * r1, p2 = s2 * r2, dx = qx + p2 * mx - x - p1 * nx, dy = qy + p2 * my - y - p1 * ny, D2 = dx * dx + dy * dy, k = p2 - p1;
      if (D2 < k * k || D2 < 1) continue;
      const L = Math.sqrt(D2 - k * k), ux = (dx * L + dy * k) / D2, uy = (dy * L - dx * k) / D2, u = Math.atan2(uy, ux);
      let a = mod2pi(s1 * (u - h)), b = mod2pi(s2 * (hq - u)), fix = 0;
      if (a > TAU - 0.3) { fix += (TAU - a) * r1; a = 0; }
      if (b > TAU - 0.3) { fix += (TAU - b) * r2; b = 0; }
      const len = a * r1 + L + b * r2 + fix, cost = len + (w1 && s1 !== w1 && a > 0.3 ? 250 : 0) + (w2 && s2 !== w2 && b > 0.3 ? 250 : 0) + this.wide(x + p1 * nx, y + p1 * ny, r1, s1, h, a) + this.wide(qx + p2 * mx, qy + p2 * my, r2, s2, u, b);
      if (cost < low) { low = cost; this.len = cost > len + 260 ? cost : len; this.a1 = a; this.s1 = s1; this.r1 = r1; this.line = L; this.a2 = b; this.s2 = s2; this.r2 = r2; this.ux = ux; this.uy = uy; }
    }
    return this.len;
  }
  lx = 0; ly = 0;
  // the point a given distance along the path
  ahead(x: number, y: number, h: number, d: number) {
    let left = d; const c1 = this.a1 * this.r1;
    const arc = (r: number, s: number, l: number) => { const a = l / r; x += r * s * (Math.sin(h + s * a) - Math.sin(h)); y += -r * s * (Math.cos(h + s * a) - Math.cos(h)); h += s * a; };
    if (c1 > 0) { const l = Math.min(left, c1); arc(this.r1, this.s1, l); left -= l; }
    if (left > 0) { const l = Math.min(left, this.line); x += this.ux * l; y += this.uy * l; h = Math.atan2(this.uy, this.ux); left -= l; }
    if (left > 0 && this.a2 > 0) { const l = Math.min(left, this.a2 * this.r2); arc(this.r2, this.s2, l); left -= l; }
    if (left > 0) { x += Math.cos(h) * left; y += Math.sin(h) * left; }
    this.lx = x; this.ly = y;
  }
}

// ---- turning wishes into key presses ----
// Steer so that the car's nose swings towards a direction, with a little damping so it never wobbles.
export function steerTo(p: Pose, tx: number, ty: number, out: Controls, gain = 6) {
  const a = wrap(Math.atan2(ty - p.y, tx - p.x) - p.h);
  steerAngle(p, a, out, gain);
  return a;
}
export function steerAngle(p: Pose, a: number, out: Controls, gain = 6) {
  const v = Math.max(300, Math.abs(p.v)), top = v * maxCurve(v);
  out.steer = clamp((a * gain) / top, -1, 1) * (p.v < -50 ? -1 : 1);
}
// Reach and hold a speed. Boost only when it is worth it.
export function speedTo(v: number, want: number, out: Controls, mayBoost: boolean) {
  const d = want - v;
  out.boost = false;
  if (want >= 0) {
    if (d > 0) {
      out.throttle = v < 1400 ? clamp(d / 40, 0.03, 1) : 1;
      if (mayBoost && (want > 1420 || d > 500) && d > (v > 1380 ? 12 : 250)) out.boost = true;
    } else if (d > -60 - 0.02 * v) out.throttle = v > 1420 ? 0.02 : 0;       // roll out
    else out.throttle = clamp(d / 300, -1, -0.1);
  } else out.throttle = clamp(d / 100, -1, 1);
}
export const driveSpeed = (r: number) => speedForCurve(1.05 / r);
