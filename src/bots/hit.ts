import type { Car, Controls } from '../sim/car';
import { World } from '../sim/world';
import { noControls } from '../sim/car';
import { wrap } from './util';
import { HITBOX, HIT_CURVE, curve } from '../sim/constants';

const HX = HITBOX.lx / 2, HY = HITBOX.ly / 2, HZ = HITBOX.lz / 2;
export const CAR_Z = 17;                                 // height of the car's origin when it drives
export const BOX_Z = HITBOX.oz;                          // box centre above the origin

// ---- quick estimate: a level car hits the ball ----
export const hit = { vx: 0, vy: 0, vz: 0, gap: 0, power: 0 };
// ch, sh: heading. side: ball centre to the right of the car's middle line. up: ball centre above the box centre.
// gap: how far the ball centre is ahead of the car's origin at the touch.
export function hitBall(ch: number, sh: number, side: number, up: number, cvx: number, cvy: number, cvz: number,
  bvx: number, bvy: number, bvz: number, R: number, power: number, ballMass: number) {
  const oy = Math.abs(side) > HY ? Math.abs(side) - HY : 0, oz = Math.abs(up) > HZ ? Math.abs(up) - HZ : 0;
  const q = R * R - oy * oy - oz * oz, fw = q > 1 ? Math.sqrt(q) : 1;
  let nf = fw / R, ns = (side < 0 ? -oy : oy) / R, nu = (up < 0 ? -oz : oz) / R;
  const gap = HITBOX.ox + HX + fw;
  const nx = ch * nf - sh * ns, ny = sh * nf + ch * ns, nz = nu;
  const rx = bvx - cvx, ry = bvy - cvy, rz = bvz - cvz, vn = rx * nx + ry * ny + rz * nz;
  hit.gap = gap;
  if (vn >= 0) { hit.vx = bvx; hit.vy = bvy; hit.vz = bvz; hit.power = 0; return hit; }
  const mr = ballMass / 180, jn = -vn / (1 + mr * 1.35), tx = rx - nx * vn, ty = ry - ny * vn, tz = rz - nz * vn, jt = 1 / (3.5 + mr * 1.35);
  const sp = Math.min(Math.sqrt(rx * rx + ry * ry + rz * rz), 4600);
  let dx = ch * gap - sh * side, dy = sh * gap + ch * side, dz = (up + BOX_Z) * 0.35, D = Math.sqrt(dx * dx + dy * dy + dz * dz);
  dx /= D; dy /= D; dz /= D;
  const f = (dx * ch + dy * sh) * 0.35; dx -= ch * f; dy -= sh * f; D = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const k = (sp * curve(HIT_CURVE, sp) * power) / D;
  hit.vx = bvx + nx * jn - tx * jt + dx * k; hit.vy = bvy + ny * jn - ty * jt + dy * k; hit.vz = bvz + nz * jn - tz * jt + dz * k;
  hit.power = sp;
  return hit;
}

// ---- trying a move out in the head first ----
// A private world with one car and the ball, running the real physics.
export type Policy = (c: Car, k: number, out: Controls, w: World) => void;
export class Sandbox {
  world: World; car: Car;
  rival: Car | null = null; readonly other: Car;        // an opponent who is about to get there too: assumed to drive on at the ball
  constructor(real: World) {
    this.world = new World({ ...real.rules, pads: false }, real.arena.shape);
    this.world.silent = true; this.world.goalsOn = false;
    this.car = this.world.addCar(0, 0); this.other = this.world.addCar(1, 1); this.world.cars.pop();
  }
  // Thinking time is shared: so many simulated ticks per real tick, the rest has to wait.
  credit = 200; private creditTick = -1;
  free(tick: number, need = 0) {
    if (tick !== this.creditTick) { this.credit = Math.min(200, this.credit + 140); this.creditTick = tick; }
    return this.credit > need;
  }
  private from: Car | null = null; tick0 = 0;
  bx = 0; by = 0; bz = 0; bvx = 0; bvy = 0; bvz = 0; bwx = 0; bwy = 0; bwz = 0;
  setBall(b: { px: number; py: number; pz: number; vx: number; vy: number; vz: number; wx: number; wy: number; wz: number }, ex = 0, ey = 0, ez = 0) {
    this.bx = b.px + ex; this.by = b.py + ey; this.bz = b.pz + ez; this.bvx = b.vx; this.bvy = b.vy; this.bvz = b.vz; this.bwx = b.wx; this.bwy = b.wy; this.bwz = b.wz;
  }
  load(c: Car, tick: number) { this.from = c; this.tick0 = tick; }
  // results
  hit = false; hitK = 0; miss = 0; vx = 0; vy = 0; vz = 0; x = 0; y = 0; z = 0; aim = 0;
  // Runs the policy until shortly after the car touches the ball, or for max ticks.
  // With `after`, touches in the first ticks don't end the run (the ball is resting on the car).
  run(p: Policy, max: number, after = 0): boolean {
    const w = this.world, c = this.car, b = w.ball;
    copyCar(this.from!, c); w.tick = this.tick0;
    b.px = this.bx; b.py = this.by; b.pz = this.bz; b.vx = this.bvx; b.vy = this.bvy; b.vz = this.bvz; b.wx = this.bwx; b.wy = this.bwy; b.wz = this.bwz;
    b.cx = b.cy = b.cz = 0; w.ballGone = false;
    c.lastTouch = -1e9; c.hitTick = -10;
    const q = this.other, both = !!this.rival, tail = both ? 12 : 5; w.cars.length = 1; if (both) { copyCar(this.rival!, q); q.lastTouch = -1e9; q.hitTick = -10; w.cars.push(q); }
    this.hit = false; this.miss = 1e9; this.hitK = max;
    let far = 1e9, end = max;
    for (let k = 0; k < end; k++) {
      p(c, k, c.controls, w);
      if (both) meet(q, b);
      w.step();
      if (c.lastTouch > 0 && !this.hit && (after === 0 || (k >= after && c.lastTouch >= this.tick0 + after))) { this.hit = true; this.hitK = k; end = Math.min(max + tail, k + tail); this.miss = 0; }
      if (!this.hit) {
        const dx = b.px - c.px, dy = b.py - c.py, dz = b.pz - c.pz - 20, d = dx * dx + dy * dy + dz * dz;
        if (d < far) far = d; else if (after === 0 && d > far + 90000) break;      // already going away
      }
    }
    this.credit -= (w.tick - this.tick0) * (both ? 2 : 1);
    if (after > 0) this.hit = true;
    if (!this.hit) this.miss = Math.sqrt(far);
    this.vx = b.vx; this.vy = b.vy; this.vz = b.vz; this.x = b.px; this.y = b.py; this.z = b.pz;
    return this.hit;
  }
}
// The rival drives at the ball with what it is doing now.
function meet(c: Car, b: World['ball']) {
  const o = c.controls; o.pitch = o.yaw = o.roll = 0; o.jump = o.slide = false; o.throttle = 1; o.boost = c.boosting;
  const a = wrap(Math.atan2(b.py - c.py, b.px - c.px) - Math.atan2(c.fy, c.fx)); o.steer = c.onGround ? Math.max(-1, Math.min(1, a * 4)) : 0;
}
// Written out in full because it runs often.
function copyCar(a: Car, b: Car) {
  b.px = a.px; b.py = a.py; b.pz = a.pz; b.vx = a.vx; b.vy = a.vy; b.vz = a.vz; b.wx = a.wx; b.wy = a.wy; b.wz = a.wz;
  b.qx = a.qx; b.qy = a.qy; b.qz = a.qz; b.qw = a.qw; b.axes();
  b.cx = b.cy = b.cz = 0; b.sx = b.sy = b.sz = b.ox = b.oy = b.oz = 0;
  b.boost = a.boost; b.onGround = a.onGround; b.jumped = a.jumped; b.doubleJumped = a.doubleJumped; b.flipped = a.flipped; b.flipping = a.flipping;
  b.jumping = a.jumping; b.jumpHeld = a.jumpHeld; b.flipX = a.flipX; b.flipY = a.flipY; b.jumpTime = a.jumpTime; b.flipTime = a.flipTime;
  b.airTime = a.airTime; b.airSinceJump = a.airSinceJump; b.boosting = a.boosting; b.boostTime = a.boostTime; b.supersonic = a.supersonic;
  b.superTime = a.superTime; b.slideVal = a.slideVal; b.autoFlip = a.autoFlip; b.autoFlipT = a.autoFlipT; b.autoFlipDir = a.autoFlipDir;
  b.worldContact = a.worldContact; b.wcx = a.wcx; b.wcy = a.wcy; b.wcz = a.wcz; b.demoed = false; b.bumpCd = 0; b.controls = b.controls || noControls();
}
