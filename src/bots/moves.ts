import type { Car, Controls } from '../sim/car';
import type { World } from '../sim/world';
import { face, findLanding, offBy } from './air';

// Set pieces: flips for speed, turning round quickly, landing on the wheels.
export interface Move { name: string; step(c: Car, w: World, out: Controls): boolean }   // true when finished
const clear = (o: Controls) => { o.throttle = o.steer = o.pitch = o.yaw = o.roll = 0; o.jump = o.boost = o.slide = false; };

// Land on the wheels, pointing where the car is going.
export function recover(c: Car, w: World, out: Controls, lookX = 0, lookY = 0, useLook = false) {
  clear(out); out.throttle = 1;
  const L = findLanding(c, w.arena, w.rules.gravity);
  let vx = L.vx, vy = L.vy, vz = L.vz;
  if (useLook && L.nz > 0.8 && Math.hypot(vx, vy) < 700) { vx = lookX - L.x; vy = lookY - L.y; vz = 0; }
  const k = vx * L.nx + vy * L.ny + vz * L.nz; vx -= k * L.nx; vy -= k * L.ny; vz -= k * L.nz;
  if (Math.hypot(vx, vy, vz) < 150) { vx = c.fx; vy = c.fy; vz = c.fz; const q = vx * L.nx + vy * L.ny + vz * L.nz; vx -= q * L.nx; vy -= q * L.ny; vz -= q * L.nz; }
  face(c, vx, vy, vz, L.nx, L.ny, L.nz, out);
  // on its back: a tap of jump puts it on its wheels
  if (c.worldContact && c.wcz > 0.7 && c.uz < -0.6 && !c.autoFlip) { out.jump = w.tick % 24 < 3; out.pitch = out.yaw = out.roll = 0; }
}

// A plain jump, to get in the way of a high ball.
export class Hop implements Move {
  name = 'block'; private n = 0; private kick = -1; private dir = 0;
  constructor(private hold: number, private dodge = false) {}
  step(c: Car, w: World, out: Controls) {
    const n = this.n++, b = w.ball;
    if (this.kick >= 0) { clear(out); const k = n - this.kick; if (k < 3) { out.jump = true; out.pitch = -Math.cos(this.dir); out.yaw = Math.sin(this.dir); } else if (k > 70) recover(c, w, out); return k > 8 && (c.onGround || k > 200); }
    if (n > 40) recover(c, w, out); else { clear(out); out.throttle = 1; }
    out.jump = n < this.hold;
    if (this.dodge && n > this.hold + 1 && n < 110) {               // reach for it with a flip when it is about to pass
      const T = 0.1, dx = b.px + (b.vx - c.vx) * T - c.px, dy = b.py + (b.vy - c.vy) * T - c.py, dz = b.pz + (b.vz - c.vz) * T - c.pz, d = Math.hypot(dx, dy);
      if (d < 330 && d > 60 && Math.abs(dz) < 150) { this.kick = n; this.dir = Math.atan2(dy, dx) - Math.atan2(c.fy, c.fx); out.jump = true; out.pitch = -Math.cos(this.dir); out.yaw = Math.sin(this.dir); }
    }
    return n > 5 && (c.onGround || n > 200);
  }
}

// Flip along the ground for speed. dir: angle from the nose, positive to the right.
export class Flip implements Move {
  name = 'flip'; private n = 0;
  constructor(private dir = 0, private boost = false, private hop = 6) {}
  step(c: Car, w: World, out: Controls) {
    clear(out); const n = this.n++; out.throttle = 1;
    if (n < this.hop) { out.jump = true; out.boost = this.boost; return n > 2 && !c.jumped; }
    if (n < this.hop + 2) { out.pitch = -0.2; return false; }
    if (n < this.hop + 5) { if (n === this.hop + 2 && c.onGround) return true; out.jump = true; out.pitch = -Math.cos(this.dir); out.yaw = Math.sin(this.dir); return false; }
    if (c.onGround) return true;
    if (n > this.hop + 75) { recover(c, w, out); return n > 200; }
    return false;
  }
}

// The fast version: a diagonal flip held flat, so boost keeps pushing forwards.
export class SpeedFlip implements Move {
  name = 'speedflip'; private n = 0; private hx = 1; private hy = 0;
  constructor(private side = 1, private angle = 0.6, private boostTo = 2290) {}
  step(c: Car, w: World, out: Controls) {
    clear(out); const n = this.n++; out.throttle = 1; out.boost = c.speed() < this.boostTo && c.boost > 0;
    if (n === 0) { const L = Math.hypot(c.vx, c.vy); if (L > 200) { this.hx = c.vx / L; this.hy = c.vy / L; } else { this.hx = c.fx; this.hy = c.fy; } }
    if (n < 4) { out.jump = true; return n > 2 && !c.jumped; }
    if (n < 6) return false;
    if (n < 8) { if (n === 6 && c.onGround) return true; out.jump = true; out.pitch = -Math.cos(this.angle); out.yaw = Math.sin(this.angle) * this.side; return false; }
    if (c.onGround && n > 14) return true;
    face(c, this.hx, this.hy, -0.06, 0, 0, 1, out);
    if (c.flipping) out.pitch = 1;                      // hold the nose down turn back
    if (offBy > 1.6) out.boost = out.boost && c.fx * this.hx + c.fy * this.hy > 0.6;
    return n > 220;
  }
}

// Turn round on the spot: back flip, stop it half way, roll upright.
export class HalfFlip implements Move {
  name = 'halfflip'; private n = 0; private hx = 1; private hy = 0;
  constructor(private tx: number, private ty: number) {}
  step(c: Car, w: World, out: Controls) {
    clear(out); const n = this.n++;
    if (n === 0) { this.hx = c.fx; this.hy = c.fy; }
    out.throttle = n < 60 ? -1 : 1;
    if (n < 5) { out.jump = true; return n > 2 && !c.jumped; }
    if (n < 7) return false;
    if (n < 10) { if (n === 7 && c.onGround) return true; out.jump = true; out.pitch = 1; return false; }
    if (c.onGround && n > 20) return true;
    if (c.flipping && c.flipTime < 0.19) { out.pitch = 1; return false; }
    const L = Math.hypot(this.tx - c.px, this.ty - c.py) || 1;
    let dx = (this.tx - c.px) / L, dy = (this.ty - c.py) / L;
    if (dx * this.hx + dy * this.hy > -0.3) { dx = -this.hx; dy = -this.hy; }
    face(c, dx, dy, 0, 0, 0, 1, out);
    if (c.flipping) out.pitch = -1;
    out.throttle = 1; out.boost = c.boost > 20 && c.fx * dx + c.fy * dy > 0.85 && c.speed() < 1300;
    return n > 220;
  }
}
