import { noControls } from '../sim/car';
import type { Car, Controls } from '../sim/car';
// The developer's driver for time trials: follows the rings with nothing but the normal controls. Its tuned lines set the developer times
// (tests/trials.test.ts drives every course again), and it doubles as the ghost to chase before you have a best run of your own.
export interface Gate { x: number; y: number; z: number; r: number }
// per ring: how far off the middle to aim (across, up), top speed on the way there, distance at which to jump for a ring in the air, speed in the tight part of a turn
export type Line = [across: number, up: number, speed: number, jump: number, turn: number];
const clamp = (x: number) => Math.max(-1, Math.min(1, x));
const axis = (err: number, w: number, acc: number) => { const want = Math.sign(err) * Math.min(5.5, Math.sqrt(1.5 * acc * Math.abs(err))); return clamp((want - w) * (Math.abs(err) < 0.1 ? 1.2 : 3)); };
// Turn the car in the air until its nose points along (dx, dy, dz) and its roof along (ux, uy, uz).
function point(c: Car, dx: number, dy: number, dz: number, ux: number, uy: number, uz: number, o: Controls) {
  const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
  let ex = c.fy * dz - c.fz * dy, ey = c.fz * dx - c.fx * dz, ez = c.fx * dy - c.fy * dx; const s = Math.hypot(ex, ey, ez), th = Math.atan2(s, c.fx * dx + c.fy * dy + c.fz * dz), k = s < 1e-4 ? 0 : th / s; ex *= k; ey *= k; ez *= k;
  const wp = -(c.wx * c.rx + c.wy * c.ry + c.wz * c.rz), wy = c.wx * c.ux + c.wy * c.uy + c.wz * c.uz, wr = -(c.wx * c.fx + c.wy * c.fy + c.wz * c.fz);
  const roll = Math.atan2(ux * c.rx + uy * c.ry + uz * c.rz, ux * c.ux + uy * c.uy + uz * c.uz);
  o.pitch = axis(-(ex * c.rx + ey * c.ry + ez * c.rz), wp, 12); o.yaw = axis(ex * c.ux + ey * c.uy + ez * c.uz, wy, 9); o.roll = axis(roll, wr, 38); return th;
}
export class Pilot {
  private o = noControls(); private air = 0; private at = -1; private hop = 0;
  constructor(private gates: Gate[], private lines: Line[]) {}
  // ring = the next one, up = needs flying
  think(c: Car, ring: number, flying: (i: number) => boolean): Controls {
    const o = this.o; Object.assign(o, noControls()); const g = this.gates[ring], n = this.gates[ring + 1], l = this.lines[ring] || [0, 0, 2300, 1200, 1350]; if (!g) return o; if (this.at !== ring) { this.at = ring; }
    const px = this.gates[ring - 1]?.x ?? c.px, py = this.gates[ring - 1]?.y ?? c.py, fl = Math.hypot(g.x - px, g.y - py) || 1, ax = (g.y - py) / fl, ay = -(g.x - px) / fl;      // across, seen from the ring before
    const x = g.x + ax * l[0], y = g.y + ay * l[0], z = g.z + l[1], dx = x - c.px, dy = y - c.py, dz = z - c.pz, d = Math.hypot(dx, dy, dz), v = c.speed();
    if (c.onGround) {
      this.air = 0; const f = dx * c.fx + dy * c.fy + dz * c.fz, r = dx * c.rx + dy * c.ry + dz * c.rz, a = Math.atan2(r, f); o.steer = clamp(a * 4);
      const turn = n ? Math.abs(Math.atan2(Math.sin(Math.atan2(n.y - y, n.x - x) - Math.atan2(dy, dx)), Math.cos(Math.atan2(n.y - y, n.x - x) - Math.atan2(dy, dx)))) : 0, want = Math.abs(a) > 0.6 || (d < 700 && turn > 1.1 && g.z < 300) ? Math.min(l[2], l[4]) : l[2];
      o.throttle = v < want ? 1 : v > want + 200 ? -1 : 0; o.boost = v < want - 60 && v < 2290 && Math.abs(a) < 0.35; o.slide = Math.abs(a) > 1.05 && v > 500;
      if (flying(ring) && c.uz > 0.9) { const flat = Math.hypot(dx, dy); if (flat < l[3] && Math.abs(a) < 0.3) { o.jump = this.hop > 0.03; this.hop += 1 / 120; } else this.hop = 0.04; }
      return o;
    }
    this.air += 1 / 120; o.throttle = 1;
    if (flying(ring)) {
      const T = Math.max(0.2, d / Math.max(l[2] * 0.6, v)), bx = (2 * (dx - c.vx * T)) / T / T, by = (2 * (dy - c.vy * T)) / T / T, bz = (2 * (dz - c.vz * T)) / T / T + 650, L = Math.hypot(bx, by, bz) || 1;
      point(c, bx / L, by / L, bz / L, 0, 0, 1, o); o.boost = L > 420 && (bx * c.fx + by * c.fy + bz * c.fz) / L > 0.72; o.jump = this.air < 0.2; return o;
    }
    // falling or hopping: wheels towards the nearest surface, nose towards the ring
    const wall = Math.abs(c.px) > 3300 && c.pz > 250, top = c.pz > 1500; point(c, dx, dy, top || wall ? dz : 0, wall ? -Math.sign(c.px) * 0.8 : 0, 0, top ? -1 : 1, o); if (d > 900 && c.pz < 500 && dx * c.fx + dy * c.fy > 0.9 * d) o.boost = v < 2200; return o;
  }
}
