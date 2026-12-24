import { Body } from './body';
import type { World } from './world';
import {
  BOOST_ACCEL_AIR, BOOST_ACCEL_GROUND, BOOST_MIN_TIME, BOOST_START, CAR_MASS, CAR_MAX_SPEED, CAR_REST_Z, DOUBLE_JUMP_WINDOW,
  DRIVE_CURVE, FLIP_PITCHLOCK_EXTRA, FLIP_TORQUE_TIME, GRAVITY, HITBOX, JUMP_ACCEL, JUMP_IMPULSE, JUMP_MAX_TIME, JUMP_MIN_TIME,
  LAT_FRICTION_CURVE, NONSTICKY_CURVE, SLIDE_LONG_CURVE, SLIDE_STEER_CURVE, STEER_CURVE, SUPERSONIC_KEEP, SUPERSONIC_START,
  SUSPENSION_TRAVEL, WHEELS, curve,
} from './constants';

export interface Controls {
  throttle: number; steer: number; pitch: number; yaw: number; roll: number;   // -1..1
  jump: boolean; boost: boolean; slide: boolean; item: boolean;
}
export const noControls = (): Controls => ({ throttle: 0, steer: 0, pitch: 0, yaw: 0, roll: 0, jump: false, boost: false, slide: false, item: false });

const sgn = (x: number) => (x > 0 ? 1 : x < 0 ? -1 : 0);
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const TORQUE_SCALE = ((2 * Math.PI) / 65536) * 1000;
const THROTTLE_FORCE = CAR_MASS * 400;
const BRAKE_FORCE = CAR_MASS * (14.25 + 1 / 3);

export class Wheel {
  contact = false; world = false;
  onBall = false;
  sus = 0;                                  // current suspension length (for drawing too)
  cx = 0; cy = 0; cz = 0; nx = 0; ny = 0; nz = 1; hx = 0; hy = 0; hz = 0;
  relVel = 0; inv = 1; pushback = 0; ix = 0; iy = 0; iz = 0;
}

export class Car extends Body {
  controls: Controls = noControls();
  // everything below is state that snapshots must keep
  boost = BOOST_START;
  onGround = true;
  jumped = false; doubleJumped = false; flipped = false; flipping = false; jumping = false;
  jumpHeld = false;                         // jump key state last tick
  flipX = 0; flipY = 0;                     // flip spin direction
  jumpTime = 0; flipTime = 0; airTime = 0; airSinceJump = 0;
  boosting = false; boostTime = 0;
  supersonic = false; superTime = 0;
  slideVal = 0;
  autoFlip = false; autoFlipT = 0; autoFlipDir = 0;
  worldContact = false; wcx = 0; wcy = 0; wcz = 1;
  bumpId = -1; bumpCd = 0;
  demoed = false; respawnT = 0;
  hitTick = -10;                            // last tick the extra ball hit was given
  // not state: recomputed every tick
  wheels = [new Wheel(), new Wheel(), new Wheel(), new Wheel()];
  steerAngle = 0;
  lastTouch = -1e9;                         // tick of last ball touch
  fromReset = false;

  constructor(public id: number, public team: 0 | 1) {
    super();
    this.invMass = 1 / CAR_MASS;
    const { lx, ly, lz } = HITBOX;
    this.iix = 12 / (CAR_MASS * (ly * ly + lz * lz));
    this.iiy = 12 / (CAR_MASS * (lx * lx + lz * lz));
    this.iiz = 12 / (CAR_MASS * (lx * lx + ly * ly));
    this.pz = CAR_REST_Z;
  }
  canFlip() { return this.onGround || (!this.flipped && !this.doubleJumped && this.airSinceJump < DOUBLE_JUMP_WINDOW); }

  place(x: number, y: number, z: number, yaw: number, boost: number) {
    this.px = x; this.py = y; this.pz = z;
    this.vx = this.vy = this.vz = this.wx = this.wy = this.wz = this.cx = this.cy = this.cz = 0;
    this.setAngles(yaw);
    this.boost = boost; this.onGround = true;
    this.jumped = this.doubleJumped = this.flipped = this.flipping = this.jumping = false;
    this.jumpTime = this.flipTime = this.airTime = this.airSinceJump = 0;
    this.boosting = false; this.boostTime = 0; this.supersonic = false; this.superTime = 0; this.slideVal = 0;
    this.autoFlip = false; this.autoFlipT = 0; this.worldContact = false; this.bumpCd = 0; this.demoed = false; this.respawnT = 0;
  }

  // Everything that happens before collisions: wheels, engine, jumps, flips, air control, boost.
  drive(w: World, dt: number) {
    const c = this.controls, M = w.rules;
    const jumpPressed = c.jump && !this.jumpHeld;
    const fwd = this.forwardSpeed(), abs = Math.abs(fwd);

    // powerslide builds up and fades instead of switching
    this.slideVal = clamp01(this.slideVal + (c.slide ? 5 : -2) * dt);
    let steer = curve(STEER_CURVE, abs);
    if (this.slideVal > 0) steer += (curve(SLIDE_STEER_CURVE, abs) - steer) * this.slideVal;
    this.steerAngle = steer * c.steer;

    let count = 0, worldWheels = 0;
    for (let i = 0; i < 4; i++) { this.castWheel(w, i, dt); if (this.wheels[i].contact) { count++; if (this.wheels[i].world) worldWheels++; } }
    const wasGround = this.onGround;
    this.onGround = count >= 3;
    if (this.onGround && !wasGround) {
      const onBall = this.wheels.some((q) => q.onBall);
      if (onBall) w.emit({ type: 'flipReset', car: this.id });
      else if (this.airTime > 0.25) w.emit({ type: 'land', car: this.id, speed: this.airTime });
    }

    this.wheelForces(dt, count, worldWheels, fwd, abs);
    if (count < 3) this.air(count === 0); else this.flipping = false;
    this.jump(w, dt, jumpPressed);
    this.turnUpright(jumpPressed, dt);
    this.dodge(w, dt, jumpPressed, fwd);
    if (c.throttle !== 0 && ((count > 0 && count < 4) || this.worldContact)) this.autoRoll(count);
    this.worldContact = false;

    // suspension and tyre pushes
    for (let i = 0; i < 4; i++) {
      const q = this.wheels[i], W = WHEELS[i];
      if (!q.contact) continue;
      let f = (W.rest - q.sus) * 500 * q.inv - (q.relVel < 0 ? 25 : 40) * q.relVel;
      f *= W.force;
      if (f > 0) {
        const j = f * dt + q.pushback;
        this.impulse(q.nx * j, q.ny * j, q.nz * j, q.cx - this.px, q.cy - this.py, q.cz - this.pz);
      }
    }
    for (let i = 0; i < 4; i++) {
      const q = this.wheels[i];
      if (!q.contact) continue;
      let ox = q.cx - this.px, oy = q.cy - this.py, oz = q.cz - this.pz;
      const d = ox * this.ux + oy * this.uy + oz * this.uz;
      ox -= this.ux * d; oy -= this.uy * d; oz -= this.uz * d;
      this.impulse(q.ix * dt, q.iy * dt, q.iz * dt, ox, oy, oz);
    }

    // boost
    if (this.boost > 0) {
      if (this.boosting) this.boosting = c.boost || this.boostTime < BOOST_MIN_TIME;
      else this.boosting = c.boost;
    } else this.boosting = false;
    if (this.boosting) {
      this.boostTime += dt;
      if (!M.unlimitedBoost) this.boost = Math.max(0, this.boost - M.boostUse * dt);
      const a = (this.onGround ? BOOST_ACCEL_GROUND : BOOST_ACCEL_AIR) * M.boostPower;
      this.ax += this.fx * a; this.ay += this.fy * a; this.az += this.fz * a;
    } else this.boostTime = 0;
  }

  private castWheel(w: World, i: number, dt: number) {
    const q = this.wheels[i], W = WHEELS[i];
    const lx = W.x, ly = W.y, lz = W.z;
    const hx = this.px + this.fx * lx + this.rx * ly + this.ux * lz;
    const hy = this.py + this.fy * lx + this.ry * ly + this.uy * lz;
    const hz = this.pz + this.fz * lx + this.rz * ly + this.uz * lz;
    q.hx = hx; q.hy = hy; q.hz = hz; q.onBall = false;
    const dx = -this.ux, dy = -this.uy, dz = -this.uz;
    let len = W.rest + SUSPENSION_TRAVEL + W.radius - 2.5;
    let hit = 0;
    const A = w.arena;
    if (A.ray(hx, hy, hz, dx, dy, dz, len)) { hit = 1; len = A.t; q.nx = A.nx; q.ny = A.ny; q.nz = A.nz; }
    let gvx = 0, gvy = 0, gvz = 0, gm = 0;
    // the ball counts as ground too: that is what gives a flip back
    const B = w.ball;
    if (!w.ballGone && !B.puck) {
      const ox = hx - B.px, oy = hy - B.py, oz = hz - B.pz, R = B.radius;
      const b = ox * dx + oy * dy + oz * dz, k = ox * ox + oy * oy + oz * oz - R * R, disc = b * b - k;
      if (disc > 0 && k > 0) {
        const t = -b - Math.sqrt(disc);
        if (t >= 0 && t < len) {
          len = t; hit = 2; q.onBall = true;
          q.nx = (ox + dx * t) / R; q.ny = (oy + dy * t) / R; q.nz = (oz + dz * t) / R;
          const cx = q.nx * R, cy = q.ny * R, cz = q.nz * R;
          gvx = B.vx + B.wy * cz - B.wz * cy; gvy = B.vy + B.wz * cx - B.wx * cz; gvz = B.vz + B.wx * cy - B.wy * cx; gm = B.invMass;
        }
      }
    }
    for (const o of w.cars) {
      if (o === this || o.demoed) continue;
      const ex = o.px - hx, ey = o.py - hy, ez = o.pz - hz;
      if (ex * ex + ey * ey + ez * ez > 22500) continue;
      const t = rayBox(o, hx, hy, hz, dx, dy, dz, len);
      if (t >= 0) {
        len = t; hit = 3; q.onBall = false; q.nx = RB.x; q.ny = RB.y; q.nz = RB.z;
        const cx = hx + dx * t - o.px, cy = hy + dy * t - o.py, cz = hz + dz * t - o.pz;
        gvx = o.vx + o.wy * cz - o.wz * cy; gvy = o.vy + o.wz * cx - o.wx * cz; gvz = o.vz + o.wx * cy - o.wy * cx; gm = o.invMass;
      }
    }
    q.contact = hit > 0; q.world = hit === 1; q.pushback = 0;
    if (!hit) {
      q.sus = W.rest + SUSPENSION_TRAVEL; q.relVel = 0; q.inv = 1; q.ix = q.iy = q.iz = 0;
      q.nx = this.ux; q.ny = this.uy; q.nz = this.uz;
      return;
    }
    q.cx = hx + dx * len; q.cy = hy + dy * len; q.cz = hz + dz * len;
    q.sus = Math.max(W.rest - SUSPENSION_TRAVEL, Math.min(W.rest + SUSPENSION_TRAVEL, len - W.radius));
    const ox = q.cx - this.px, oy = q.cy - this.py, oz = q.cz - this.pz;
    const vx = this.vx + this.wy * oz - this.wz * oy, vy = this.vy + this.wz * ox - this.wx * oz, vz = this.vz + this.wx * oy - this.wy * ox;
    const vn = vx * q.nx + vy * q.ny + vz * q.nz, den = q.nx * this.ux + q.ny * this.uy + q.nz * this.uz;
    if (den > 0.1) { q.relVel = vn / den; q.inv = 1 / den; } else { q.relVel = 0; q.inv = 10; }
    if (hit === 1) {
      const over = len - (W.rest + W.radius - 2.5);
      if (over < 0) q.pushback = Math.max(0, ((0.2 * -over) / dt - vn) / this.give(q.nx, q.ny, q.nz, ox, oy, oz)) / 4;
    }
    // sideways grip needs the relative speed at the contact
    q.ix = vx - gvx; q.iy = vy - gvy; q.iz = vz - gvz; this.gm[i] = gm;
  }
  private gm = [0, 0, 0, 0];

  private wheelForces(dt: number, count: number, worldWheels: number, fwd: number, abs: number) {
    const c = this.controls;
    let throttle = c.throttle;
    if (c.boost && this.boost > 0) throttle = 1;
    let drive = curve(DRIVE_CURVE, abs), engine = throttle, brake = 0;
    if (!c.slide) {
      if (Math.abs(throttle) >= 0.001) {
        if (abs > 25 && sgn(throttle) !== sgn(fwd)) { brake = 1; engine = 0; }
      } else { engine = 0; brake = abs < 25 ? 1 : 0.15; }
    }
    if (count < 3) drive /= 4;
    const engineF = engine * THROTTLE_FORCE * drive, brakeF = brake * BRAKE_FORCE;
    const cs = Math.cos(this.steerAngle), sn = Math.sin(this.steerAngle);
    const slide = this.slideVal, scale = CAR_MASS / 3;

    for (let i = 0; i < 4; i++) {
      const q = this.wheels[i];
      if (!q.contact) continue;
      let lx = this.rx, ly = this.ry, lz = this.rz;
      if (i < 2) { lx = lx * cs - this.fx * sn; ly = ly * cs - this.fy * sn; lz = lz * cs - this.fz * sn; }
      // slip: how much the wheel is moving sideways compared with forwards
      const gx = ly * q.nz - lz * q.ny, gy = lz * q.nx - lx * q.nz, gz = lx * q.ny - ly * q.nx;
      const ox = q.hx - this.px, oy = q.hy - this.py, oz = q.hz - this.pz;
      const vx = this.vx + this.wy * oz - this.wz * oy, vy = this.vy + this.wz * ox - this.wx * oz, vz = this.vz + this.wx * oy - this.wy * ox;
      const lat = Math.abs(vx * lx + vy * ly + vz * lz);
      const slip = lat > 5 ? lat / (Math.abs(vx * gx + vy * gy + vz * gz) + lat) : 0;
      let latMu = curve(LAT_FRICTION_CURVE, slip), longMu = 1;
      if (slide > 0) { latMu *= (0.1 - 1) * slide + 1; longMu = (curve(SLIDE_LONG_CURVE, slip) - 1) * slide + 1; }
      if (throttle === 0) { const k = curve(NONSTICKY_CURVE, q.nz); latMu *= k; longMu *= k; }

      const pr = lx * q.nx + ly * q.ny + lz * q.nz;
      let ax = lx - q.nx * pr, ay = ly - q.ny * pr, az = lz - q.nz * pr;
      let L = Math.sqrt(ax * ax + ay * ay + az * az);
      if (L < 1e-6) { q.ix = q.iy = q.iz = 0; continue; }
      ax /= L; ay /= L; az /= L;
      const bx = q.ny * az - q.nz * ay, by = q.nz * ax - q.nx * az, bz = q.nx * ay - q.ny * ax;   // points backwards
      const rvx = q.ix, rvy = q.iy, rvz = q.iz;
      const side = (-0.2 * (rvx * ax + rvy * ay + rvz * az)) / (this.give(ax, ay, az, q.cx - this.px, q.cy - this.py, q.cz - this.pz) + this.gm[i]);
      let roll = 0;
      if (engineF === 0) {
        if (brakeF > 0) { roll = -(rvx * bx + rvy * by + rvz * bz) * 113.73963; roll = Math.max(-brakeF, Math.min(brakeF, roll)); }
      } else roll = -engineF / scale;
      const a = roll * longMu * scale, b = side * latMu * scale;
      q.ix = bx * a + ax * b; q.iy = by * a + ay * b; q.iz = bz * a + az * b;
    }

    if (worldWheels > 0) {
      const u = this.groundUp();
      const s = (0.5 + (throttle !== 0 || abs > 25 ? 1 - Math.abs(u.z) : 0)) * -GRAVITY;
      this.ax += u.x * s; this.ay += u.y * s; this.az += u.z * s;
    }
  }
  private gu = { x: 0, y: 0, z: 1 };
  private groundUp() {
    let x = 0, y = 0, z = 0;
    for (const q of this.wheels) if (q.contact) { x += q.nx; y += q.ny; z += q.nz; }
    const L = Math.sqrt(x * x + y * y + z * z), g = this.gu;
    if (L < 1e-6) { g.x = this.ux; g.y = this.uy; g.z = this.uz; } else { g.x = x / L; g.y = y / L; g.z = z / L; }
    return g;
  }

  private jump(w: World, dt: number, pressed: boolean) {
    const c = this.controls;
    if (this.onGround && !this.jumping && !(this.jumped && this.jumpTime < JUMP_MIN_TIME + 1 / 40)) { this.jumped = false; this.jumpTime = 0; }
    if (this.jumping) this.jumping = this.jumpTime < JUMP_MIN_TIME || (c.jump && this.jumpTime < JUMP_MAX_TIME);
    else if (this.onGround && pressed) {
      this.jumping = true; this.jumpTime = 0;
      const j = JUMP_IMPULSE * w.rules.jumpPower;
      this.vx += this.ux * j; this.vy += this.uy * j; this.vz += this.uz * j;
      w.emit({ type: 'jump', car: this.id });
    }
    if (this.jumping) {
      this.jumped = true;
      const a = JUMP_ACCEL * w.rules.jumpPower * (this.jumpTime < JUMP_MIN_TIME ? 0.62 : 1);
      this.ax += this.ux * a; this.ay += this.uy * a; this.az += this.uz * a;
    }
    if (this.jumping || this.jumped) this.jumpTime += dt;
  }

  private air(control: boolean) {
    const c = this.controls;
    let doAir = false;
    if (this.flipping) this.flipping = this.flipped && this.flipTime < FLIP_TORQUE_TIME;
    if (this.flipping) {
      if (this.flipX !== 0 || this.flipY !== 0) {
        let ps = 1;
        if (this.flipY !== 0 && c.pitch !== 0 && sgn(this.flipY) === sgn(c.pitch)) { ps = 1 - Math.min(1, Math.abs(c.pitch)); doAir = true; }
        const a = this.flipX * 260, b = this.flipY * ps * 224;
        this.tx += this.fx * a + this.rx * b; this.ty += this.fy * a + this.ry * b; this.tz += this.fz * a + this.rz * b;
      } else doAir = true;
    } else doAir = true;
    if (doAir && control && !this.autoFlip) {
      let ps = 1;
      if (this.flipping || (this.flipped && this.flipTime < FLIP_TORQUE_TIME + FLIP_PITCHLOCK_EXTRA)) ps = 0;
      // local axes: pitch about -right, yaw about up, roll about -forward
      const wp = -(this.wx * this.rx + this.wy * this.ry + this.wz * this.rz);
      const wy = this.wx * this.ux + this.wy * this.uy + this.wz * this.uz;
      const wr = -(this.wx * this.fx + this.wy * this.fy + this.wz * this.fz);
      const p = (c.pitch * ps * 130 - wp * 30 * (1 - Math.abs(c.pitch * ps))) * TORQUE_SCALE;
      const y = (c.yaw * 95 - wy * 20 * (1 - Math.abs(c.yaw))) * TORQUE_SCALE;
      const r = (c.roll * 400 - wr * 50) * TORQUE_SCALE;
      this.tx += -this.rx * p + this.ux * y - this.fx * r;
      this.ty += -this.ry * p + this.uy * y - this.fy * r;
      this.tz += -this.rz * p + this.uz * y - this.fz * r;
    }
    if (c.throttle !== 0) { const a = (c.throttle * 200) / 3; this.ax += this.fx * a; this.ay += this.fy * a; this.az += this.fz * a; }
  }

  private dodge(w: World, dt: number, pressed: boolean, fwd: number) {
    const c = this.controls;
    if (this.onGround) {
      this.doubleJumped = this.flipped = false; this.airTime = this.airSinceJump = this.flipTime = 0;
    } else {
      this.airTime += dt;
      this.airSinceJump = this.jumped && !this.jumping ? this.airSinceJump + dt : 0;
      if (pressed && this.airSinceJump < DOUBLE_JUMP_WINDOW && !this.autoFlip) {
        const isFlip = Math.abs(c.yaw) + Math.abs(c.pitch) + Math.abs(c.roll) >= 0.5;
        const can = !this.doubleJumped && !this.flipped;
        if (can && isFlip) {
          this.flipTime = 0; this.flipped = this.flipping = true;
          let dx = -c.pitch, dy = c.yaw + c.roll;
          if (Math.abs(dy) < 0.1 && Math.abs(dx) < 0.1) dx = dy = 0;
          else { const L = Math.sqrt(dx * dx + dy * dy); dx /= L; dy /= L; }
          this.flipX = -dy; this.flipY = dx;
          if (Math.abs(dx) < 0.1) dx = 0;
          if (Math.abs(dy) < 0.1) dy = 0;
          if (dx !== 0 || dy !== 0) {
            const back = Math.abs(fwd) < 100 ? dx < 0 : dx >= 0 !== fwd >= 0;
            const ratio = Math.abs(fwd) / CAR_MAX_SPEED;
            let vx = dx * 500 * (((back ? 2.5 : 1) - 1) * ratio + 1), vy = dy * 500 * (0.9 * ratio + 1);
            if (back) vx *= 16 / 15;
            const L = Math.hypot(this.fx, this.fy) || 1, ex = this.fx / L, ey = this.fy / L;
            this.vx += vx * ex - vy * ey; this.vy += vx * ey + vy * ex;
          }
          w.emit({ type: 'dodge', car: this.id });
        } else if (can) {
          this.vx += this.ux * JUMP_IMPULSE; this.vy += this.uy * JUMP_IMPULSE; this.vz += this.uz * JUMP_IMPULSE;
          this.doubleJumped = true;
          w.emit({ type: 'doubleJump', car: this.id });
        }
      }
    }
    if (this.flipping) {
      this.flipTime += dt;
      if (this.flipTime <= FLIP_TORQUE_TIME && this.flipTime >= 0.15 && (this.vz < 0 || this.flipTime < 0.21)) this.vz *= 0.65;
    } else if (this.flipped) this.flipTime += dt;
  }

  // Jump while lying on the roof turns the car back onto its wheels.
  private turnUpright(pressed: boolean, dt: number) {
    if (pressed && this.worldContact && this.wcz > Math.SQRT1_2) {
      const roll = Math.atan2(-this.rz, this.uz), a = Math.abs(roll);
      if (a > 2.8) {
        this.autoFlipT = 0.4 * (a / Math.PI); this.autoFlipDir = roll > 0 ? 1 : -1; this.autoFlip = true;
        this.vx -= this.ux * 200; this.vy -= this.uy * 200; this.vz -= this.uz * 200;
      }
    }
    if (this.autoFlip) {
      if (this.autoFlipT <= 0) { this.autoFlip = false; this.autoFlipT = 0; }
      else {
        const k = 50 * this.autoFlipDir * dt;
        this.wx += this.fx * k; this.wy += this.fy * k; this.wz += this.fz * k; this.autoFlipT -= dt;
      }
    }
  }

  // With the throttle held, a car on its side or edge rolls onto its wheels.
  private autoRoll(count: number) {
    let gx = this.wcx, gy = this.wcy, gz = this.wcz;
    if (count > 0) { const g = this.groundUp(); gx = g.x; gy = g.y; gz = g.z; }
    const crx = gy * this.fz - gz * this.fy, cry = gz * this.fx - gx * this.fz, crz = gx * this.fy - gy * this.fx;
    const cfx = -(gy * crz - gz * cry), cfy = -(gz * crx - gx * crz), cfz = -(gx * cry - gy * crx);
    const rf = 1 - clamp01(this.rx * crx + this.ry * cry + this.rz * crz), ff = 1 - clamp01(this.fx * cfx + this.fy * cfy + this.fz * cfz);
    const a = rf * (this.rx * gx + this.ry * gy + this.rz * gz >= 0 ? -1 : 1) * 80, b = ff * (this.fx * gx + this.fy * gy + this.fz * gz >= 0 ? 1 : -1) * 80;
    this.ax -= gx * 100; this.ay -= gy * 100; this.az -= gz * 100;
    this.tx += this.fx * a + this.rx * b; this.ty += this.fy * a + this.ry * b; this.tz += this.fz * a + this.rz * b;
  }

  after(dt: number) {
    const s = this.vx * this.vx + this.vy * this.vy + this.vz * this.vz;
    const was = this.supersonic;
    this.supersonic = was && this.superTime < 1 ? s >= SUPERSONIC_KEEP * SUPERSONIC_KEEP : s >= SUPERSONIC_START * SUPERSONIC_START;
    this.superTime = this.supersonic ? this.superTime + dt : 0;
    if (this.bumpCd > 0) this.bumpCd = Math.max(0, this.bumpCd - dt);
    this.jumpHeld = this.controls.jump;
  }
}

const RB = { x: 0, y: 0, z: 0 };
function rayBox(o: Car, hx: number, hy: number, hz: number, dx: number, dy: number, dz: number, len: number): number {
  const ex = hx - o.px, ey = hy - o.py, ez = hz - o.pz;
  const lx = ex * o.fx + ey * o.fy + ez * o.fz - HITBOX.ox, ly = ex * o.rx + ey * o.ry + ez * o.rz, lz = ex * o.ux + ey * o.uy + ez * o.uz - HITBOX.oz;
  const kx = dx * o.fx + dy * o.fy + dz * o.fz, ky = dx * o.rx + dy * o.ry + dz * o.rz, kz = dx * o.ux + dy * o.uy + dz * o.uz;
  let t0 = -1e9, t1 = len, ax = 0, sg = 1;
  const P = [lx, ly, lz], K = [kx, ky, kz], H = [HITBOX.lx / 2, HITBOX.ly / 2, HITBOX.lz / 2];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(K[i]) < 1e-9) { if (Math.abs(P[i]) > H[i]) return -1; continue; }
    const inv = 1 / K[i], a = (-H[i] - P[i]) * inv, b = (H[i] - P[i]) * inv, n = Math.min(a, b), f = Math.max(a, b);
    if (n > t0) { t0 = n; ax = i; sg = K[i] > 0 ? -1 : 1; }
    if (f < t1) t1 = f;
    if (t0 > t1) return -1;
  }
  if (t0 < 0) return -1;
  const A = ax === 0 ? [o.fx, o.fy, o.fz] : ax === 1 ? [o.rx, o.ry, o.rz] : [o.ux, o.uy, o.uz];
  RB.x = A[0] * sg; RB.y = A[1] * sg; RB.z = A[2] * sg;
  return t0;
}
