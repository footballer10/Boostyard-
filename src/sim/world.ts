import { Arena, SOCCAR } from './arena';
import type { ArenaShape } from './arena';
import { Body } from './body';
import { boxBox } from './boxbox';
import { Car } from './car';
import {
  BALL_MASS, BALL_MAX_ANG, BALL_MAX_SPEED, BALL_RADIUS, BIG_PADS, BOOST_START, BOOST_USE, BUMP_AIR, BUMP_GROUND, BUMP_UP, CAR_MAX_ANG,
  CAR_MAX_SPEED, CAR_REST_Z, DT, GRAVITY, HITBOX, HIT_CURVE, PAD, RESPAWNS, SMALL_PADS, SPAWNS, curve,
} from './constants';
import { clampToRing, HOOP } from './hoop';
import { itemStep, newItems } from './items';
import type { ItemId, ItemState } from './items';
import { DERBY, derbyStep, homingStep, kingStep, newParty } from './party';
import type { Party } from './party';
import { puckCar, puckWorld } from './puck';
import { Solver } from './solver';

export type SimEvent =
  | { type: 'touch'; car: number; speed: number; x: number; y: number; z: number; nx: number; ny: number; nz: number }
  | { type: 'bounce'; speed: number; x: number; y: number; z: number; nx: number; ny: number; nz: number }
  | { type: 'jump' | 'doubleJump' | 'dodge' | 'flipReset'; car: number }
  | { type: 'land'; car: number; speed: number }
  | { type: 'bump' | 'demo'; car: number; other: number; speed: number; x: number; y: number; z: number }
  | { type: 'scrape'; car: number; speed: number; x: number; y: number; z: number }
  | { type: 'respawn'; car: number }
  | { type: 'pad'; car: number; pad: number; big: boolean }
  | { type: 'item'; car: number; item: ItemId; x: number; y: number; z: number; tx: number; ty: number; tz: number }
  | { type: 'goal'; team: 0 | 1; speed: number; x: number; y: number; z: number };

export interface Rules {
  gravity: number; ballRadius: number; ballMass: number; ballMaxSpeed: number; ballBounce: number; ballFriction: number; ballDrag: number;
  boostUse: number; boostPower: number; unlimitedBoost: boolean; startBoost: number; jumpPower: number;
  pads: boolean; padAmount: number; hitPower: number; bumpPower: number;
  demos: 'normal' | 'contact' | 'off'; respawn: number;
  puck: boolean;                // the ball is a flat ice puck
  hoops: boolean;               // score from above into rings instead of goals
  items: boolean;               // power-ups
  derby: boolean;               // no ball, points for wrecks
  king: boolean;                // a golden ball to hold on to
  homing: boolean;              // the ball flies for the team that touched it last
}
export const defaultRules = (): Rules => ({
  gravity: GRAVITY, ballRadius: BALL_RADIUS, ballMass: BALL_MASS, ballMaxSpeed: BALL_MAX_SPEED, ballBounce: 0.6, ballFriction: 0.35, ballDrag: 0.03,
  boostUse: BOOST_USE, boostPower: 1, unlimitedBoost: false, startBoost: BOOST_START, jumpPower: 1,
  pads: true, padAmount: 1, hitPower: 1, bumpPower: 1, demos: 'normal', respawn: 3, puck: false, hoops: false, items: false, derby: false, king: false, homing: false,
});

export class Ball extends Body {
  radius = BALL_RADIUS;
  lastCar = -1;                 // id of the last car that touched it
  lastTeam = -1;
  puck = false;
}
export interface Pad { x: number; y: number; big: boolean; cd: number; lock: number }

export class World {
  arena: Arena;
  ball = new Ball();
  ballGone = false;             // hidden after a goal until the next kickoff
  cars: Car[] = [];
  pads: Pad[] = [];
  tick = 0;
  events: SimEvent[] = [];
  silent = false;               // true while re-simulating, so effects don't play twice
  goalsOn = true;
  solver = new Solver();
  spawns = SPAWNS; respawns = RESPAWNS;
  kickTick = 0;                 // tick of the last kickoff
  items: ItemState = newItems();
  party: Party = newParty();    // demolition, king and homing ball
  rngState = 1;

  constructor(public rules: Rules = defaultRules(), shape: ArenaShape = SOCCAR, padList?: { x: number; y: number; big: boolean }[]) {
    this.arena = new Arena(shape);
    const list = padList || World.defaultPads();
    if (rules.pads) this.pads = list.map((p) => ({ ...p, cd: 0, lock: -1 }));
    this.applyRules();
    this.resetBall();
  }
  static defaultPads() { return [...BIG_PADS.map(([x, y]) => ({ x, y, big: true })), ...SMALL_PADS.map(([x, y]) => ({ x, y, big: false }))]; }
  applyRules() {
    const b = this.ball, r = this.rules;
    b.radius = r.ballRadius; b.invMass = 1 / r.ballMass;
    b.iix = b.iiy = b.iiz = 1 / (0.4 * r.ballMass * r.ballRadius * r.ballRadius);
    b.puck = r.puck;
    if (r.puck) { b.iiz = 2 / (r.ballMass * r.ballRadius ** 2); b.iix = b.iiy = 12 / (r.ballMass * (3 * r.ballRadius ** 2 + 62.5 ** 2)); }
  }
  emit(e: SimEvent) { if (!this.silent) this.events.push(e); }
  seed(n: number) { this.rngState = n >>> 0 || 1; }
  rand() { let s = this.rngState; s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; this.rngState = s; return s / 4294967296; }

  addCar(team: 0 | 1, id = this.cars.length): Car { const c = new Car(id, team); c.boost = this.rules.startBoost; this.cars.push(c); return c; }
  resetBall(x = 0, y = 0, z = this.rules.puck ? 31.25 : this.rules.ballRadius) {
    const b = this.ball;
    b.px = x; b.py = y; b.pz = z; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = b.cx = b.cy = b.cz = 0;
    b.qx = b.qy = b.qz = 0; b.qw = 1; b.axes(); b.lastCar = -1; b.lastTeam = -1; this.ballGone = this.rules.derby;
  }
  // Mirrored start positions, so kickoffs are always fair.
  kickoff() {
    this.resetBall();
    const order = [0, 1, 2, 3, 4];
    for (let i = 4; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const n = [0, 0];
    for (const c of this.cars) {
      const s = this.spawns[order[n[c.team]++ % 5]], f = c.team === 0 ? 1 : -1;
      c.place(s.x * f, s.y * f, CAR_REST_Z, s.yaw + (c.team ? Math.PI : 0), this.rules.startBoost);
    }
    for (const p of this.pads) { p.cd = 0; p.lock = -1; }
    this.kickTick = this.tick; this.items = newItems(); const P = this.party; P.hold = P.side = -1; P.grace = P.roof = P.rally = 0;
  }

  step() {
    const dt = DT, R = this.rules, b = this.ball, S = this.solver;
    for (const c of this.cars) {
      if (c.demoed) {
        c.respawnT -= dt;
        if (c.respawnT <= 0) {
          const s = this.respawns[Math.floor(this.rand() * 4)], f = c.team === 0 ? 1 : -1;
          c.place(s.x, s.y * f, 36, (Math.PI / 2) * f, R.startBoost);
          if (R.derby) this.party.guard[this.cars.indexOf(c)] = DERBY.guard;
          this.emit({ type: 'respawn', car: c.id });
        }
      } else {
        c.ax = c.ay = c.az = c.tx = c.ty = c.tz = 0;
        c.drive(this, dt);
      }
    }
    if (R.items) itemStep(this, dt);
    if (R.derby) derbyStep(this, dt); if (R.king) kingStep(this, dt);
    if (R.hoops && this.tick - this.kickTick === 32 && b.vx === 0 && b.vy === 0 && b.vz === 0 && !this.ballGone) b.vz = 1000;
    for (const p of this.pads) if (p.cd > 0) p.cd = Math.max(0, p.cd - dt);

    const asleep = this.ballGone || (b.vx === 0 && b.vy === 0 && b.vz === 0 && b.wx === 0 && b.wy === 0 && b.wz === 0);
    if (!asleep) { const k = Math.pow(1 - R.ballDrag, dt); b.vx *= k; b.vy *= k; b.vz *= k; }

    if (R.homing) homingStep(this, dt);

    S.reset();
    if (!this.ballGone) this.ballWorld(dt);
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (c.demoed) continue;
      this.carWorld(c, dt);
      if (!this.ballGone) this.carBall(c, dt);
      for (let j = i + 1; j < this.cars.length; j++) if (!this.cars[j].demoed && !c.demoed) this.carCar(c, this.cars[j], dt);
    }

    for (const c of this.cars) {
      if (c.demoed) continue;
      c.vx += c.ax * dt; c.vy += c.ay * dt; c.vz += (c.az - R.gravity) * dt;
      c.wx += c.tx * dt; c.wy += c.ty * dt; c.wz += c.tz * dt;
    }
    if (!asleep) b.vz -= R.gravity * dt;
    S.solve();

    for (const c of this.cars) {
      if (c.demoed) continue;
      c.integrate(dt);
      c.after(dt);
      c.vx += c.cx; c.vy += c.cy; c.vz += c.cz; c.cx = c.cy = c.cz = 0;
      c.limit(CAR_MAX_SPEED, CAR_MAX_ANG);
      this.padCheck(c);
    }
    if (!this.ballGone) {
      b.integrate(dt);
      b.vx += b.cx; b.vy += b.cy; b.vz += b.cz; b.cx = b.cy = b.cz = 0;
      b.limit(R.ballMaxSpeed, BALL_MAX_ANG);
      if (this.goalsOn) this.goalCheck();
    }
    this.tick++;
  }

  protected goalCheck() {
    const b = this.ball, s = this.arena.shape;
    if (this.rules.hoops) {
      const cy = s.hy - HOOP.back, dy = Math.abs(b.py) - cy;
      if (b.pz < HOOP.z - 90 && b.px * b.px + dy * dy < (HOOP.r - 40) ** 2) { this.ballGone = true; this.emit({ type: 'goal', team: b.py > 0 ? 0 : 1, speed: b.speed(), x: b.px, y: b.py, z: b.pz }); }
      return;
    }
    if (s.goalD > 0 && Math.abs(b.py) > s.hy + 4.25 + b.radius) {
      this.ballGone = true;
      this.emit({ type: 'goal', team: b.py > 0 ? 0 : 1, speed: b.speed(), x: b.px, y: b.py, z: b.pz });
    }
  }

  // Moves only the ball, for prediction.
  stepBallOnly() {
    const dt = DT, R = this.rules, b = this.ball, S = this.solver;
    const k = Math.pow(1 - R.ballDrag, dt); b.vx *= k; b.vy *= k; b.vz *= k;
    if (R.homing) homingStep(this, dt);
    S.reset(); this.ballWorld(dt);
    b.vz -= R.gravity * dt; S.solve(1); b.integrate(dt); b.limit(R.ballMaxSpeed, BALL_MAX_ANG);
    this.tick++;
  }

  private ballWorld(dt: number) {
    if (this.ball.puck) { puckWorld(this, dt); return; }
    if (this.rules.hoops) this.ballHoop(dt);
    const b = this.ball, A = this.arena, R = b.radius, d = A.dist(b.px, b.py, b.pz) - R;
    if (d > 1.8) return;
    const { nx, ny, nz } = A, vn = b.vx * nx + b.vy * ny + b.vz * nz;
    this.solver.add(b, null, nx, ny, nz, d, -nx * R, -ny * R, -nz * R, 0, 0, 0, this.rules.ballFriction, this.rules.ballBounce, dt);
    if (vn < -120) this.emit({ type: 'bounce', speed: -vn, x: b.px - nx * R, y: b.py - ny * R, z: b.pz - nz * R, nx, ny, nz });
  }

  // Ring and net of the hoop: the ball can only get in from above.
  private ballHoop(dt: number) {
    const b = this.ball, h = clampToRing(b.px, b.py, b.pz, this.arena.shape.hy), d = h.d - b.radius;
    if (d > 1.8) return;
    this.solver.add(b, null, h.nx, h.ny, h.nz, d, -h.nx * b.radius, -h.ny * b.radius, -h.nz * b.radius, 0, 0, 0, 0.2, 0.45, dt);
    const vn = b.vx * h.nx + b.vy * h.ny + b.vz * h.nz;
    if (vn < -120) this.emit({ type: 'bounce', speed: -vn, x: b.px - h.nx * b.radius, y: b.py - h.ny * b.radius, z: b.pz - h.nz * b.radius, nx: h.nx, ny: h.ny, nz: h.nz });
  }

  private carWorld(c: Car, dt: number) {
    const A = this.arena, H = HITBOX, S = this.solver;
    if (this.rules.hoops && c.pz < HOOP.z + 120 && c.pz > HOOP.z - 160) {
      // the rim, as a short straight piece next to the car
      const cy = Math.sign(c.py) * (A.shape.hy - HOOP.back), a = Math.atan2(c.py - cy, c.px), x = Math.cos(a) * HOOP.r, y = cy + Math.sin(a) * HOOP.r, tx = -Math.sin(a) * 110, ty = Math.cos(a) * 110;
      if (Math.hypot(c.px - x, c.py - y) < 140) this.postBox(c, x - tx, y - ty, HOOP.z, x + tx, y + ty, HOOP.z, dt);
    }
    const mx = c.fx * H.ox + c.ux * H.oz, my = c.fy * H.ox + c.uy * H.oz, mz = c.fz * H.ox + c.uz * H.oz;
    const near = A.dist(c.px + mx, c.py + my, c.pz + mz);
    if (near > 78) return;
    let hard = 0, hx = 0, hy = 0, hz = 0;
    for (let i = 0; i < 8; i++) {
      const sx = i & 1 ? H.lx / 2 : -H.lx / 2, sy = i & 2 ? H.ly / 2 : -H.ly / 2, sz = i & 4 ? H.lz / 2 : -H.lz / 2;
      const ox = mx + c.fx * sx + c.rx * sy + c.ux * sz, oy = my + c.fy * sx + c.ry * sy + c.uy * sz, oz = mz + c.fz * sx + c.rz * sy + c.uz * sz;
      const d = A.dist(c.px + ox, c.py + oy, c.pz + oz);
      if (d > 1.5) continue;
      const { nx, ny, nz } = A;
      const vn = (c.vx + c.wy * oz - c.wz * oy) * nx + (c.vy + c.wz * ox - c.wx * oz) * ny + (c.vz + c.wx * oy - c.wy * ox) * nz;
      if (vn < hard) { hard = vn; hx = c.px + ox; hy = c.py + oy; hz = c.pz + oz; }
      S.add(c, null, nx, ny, nz, d, ox, oy, oz, 0, 0, 0, 0.3, 0.3, dt);
      c.worldContact = true; c.wcx = nx; c.wcy = ny; c.wcz = nz;
    }
    if (hard < -250) this.emit({ type: 'scrape', car: c.id, speed: -hard, x: hx, y: hy, z: hz });
    // goal posts and crossbar can poke into the middle of a side, where no corner touches them
    const s = A.shape;
    if (s.goalD > 0 && Math.abs(Math.abs(c.py) - s.hy) < 100 && Math.abs(c.px) < s.goalW + 100 && c.pz < s.goalH + 100) {
      const y = Math.sign(c.py) * s.hy;
      this.postBox(c, -s.goalW, y, 0, -s.goalW, y, s.goalH, dt);
      this.postBox(c, s.goalW, y, 0, s.goalW, y, s.goalH, dt);
      this.postBox(c, -s.goalW, y, s.goalH, s.goalW, y, s.goalH, dt);
    }
  }

  // A thin edge (post or bar) against a car box.
  private postBox(c: Car, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, dt: number) {
    const H = [HITBOX.lx / 2, HITBOX.ly / 2, HITBOX.lz / 2], O = [HITBOX.ox, 0, HITBOX.oz];
    const loc = (x: number, y: number, z: number, vec: boolean) => {
      const ex = vec ? x : x - c.px, ey = vec ? y : y - c.py, ez = vec ? z : z - c.pz;
      const v = [ex * c.fx + ey * c.fy + ez * c.fz, ex * c.rx + ey * c.ry + ez * c.rz, ex * c.ux + ey * c.uy + ez * c.uz];
      if (!vec) for (let i = 0; i < 3; i++) v[i] -= O[i];
      return v;
    };
    const p = loc(x0, y0, z0, false), d = loc(x1 - x0, y1 - y0, z1 - z0, true);
    let t0 = 0, t1 = 1;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-6) { if (Math.abs(p[i]) > H[i]) return; continue; }
      const a = (-H[i] - p[i]) / d[i], b = (H[i] - p[i]) / d[i];
      t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
      if (t0 >= t1) return;
    }
    const t = (t0 + t1) / 2, q = [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];
    // push out through the nearest side that is not along the post
    let best = 1e9, k = 0; const D = Math.hypot(d[0], d[1], d[2]);
    for (let i = 0; i < 3; i++) { const g = H[i] - Math.abs(q[i]); if (Math.abs(d[i]) / D < 0.8 && g < best) { best = g; k = i; } }
    if (best > 60) return;
    const s = q[k] > 0 ? -1 : 1, ax = k === 0 ? [c.fx, c.fy, c.fz] : k === 1 ? [c.rx, c.ry, c.rz] : [c.ux, c.uy, c.uz];
    const w = [q[0] + O[0], q[1], q[2] + O[2]];
    const ox = c.fx * w[0] + c.rx * w[1] + c.ux * w[2], oy = c.fy * w[0] + c.ry * w[1] + c.uy * w[2], oz = c.fz * w[0] + c.rz * w[1] + c.uz * w[2];
    this.solver.add(c, null, ax[0] * s, ax[1] * s, ax[2] * s, -Math.min(best, 8), ox, oy, oz, 0, 0, 0, 0.3, 0.3, dt);
  }

  private carBall(c: Car, dt: number) {
    if (this.ball.puck) { const q = puckCar(this, c, dt); if (q) this.touched(c, q.x, q.y, q.z, q.nx, q.ny, q.nz); return; }
    const b = this.ball, H = HITBOX, ex = b.px - c.px, ey = b.py - c.py, ez = b.pz - c.pz, R = b.radius;
    if (ex * ex + ey * ey + ez * ez > (R + 100) * (R + 100)) return;
    // ball centre in the car's own directions
    const lx = ex * c.fx + ey * c.fy + ez * c.fz - H.ox, ly = ex * c.rx + ey * c.ry + ez * c.rz, lz = ex * c.ux + ey * c.uy + ez * c.uz - H.oz;
    const hx = H.lx / 2, hy = H.ly / 2, hz = H.lz / 2;
    let px = Math.max(-hx, Math.min(hx, lx)), py = Math.max(-hy, Math.min(hy, ly)), pz = Math.max(-hz, Math.min(hz, lz));
    let nx = lx - px, ny = ly - py, nz = lz - pz, L = Math.sqrt(nx * nx + ny * ny + nz * nz), gap: number;
    if (L > 1e-4) { gap = L - R; nx /= L; ny /= L; nz /= L; }
    else {
      const gx = hx - Math.abs(lx), gy = hy - Math.abs(ly), gz = hz - Math.abs(lz);
      nx = ny = nz = 0;
      if (gz <= gx && gz <= gy) { nz = lz > 0 ? 1 : -1; pz = hz * nz; gap = -gz - R; }
      else if (gy <= gx) { ny = ly > 0 ? 1 : -1; py = hy * ny; gap = -gy - R; }
      else { nx = lx > 0 ? 1 : -1; px = hx * nx; gap = -gx - R; }
    }
    if (gap > 1.5) return;
    const wx = c.fx * nx + c.rx * ny + c.ux * nz, wy = c.fy * nx + c.ry * ny + c.uy * nz, wz = c.fz * nx + c.rz * ny + c.uz * nz;
    px += H.ox; pz += H.oz;
    const ox = c.fx * px + c.rx * py + c.ux * pz, oy = c.fy * px + c.ry * py + c.uy * pz, oz = c.fz * px + c.rz * py + c.uz * pz;
    this.solver.add(b, c, wx, wy, wz, gap, -wx * R, -wy * R, -wz * R, ox, oy, oz, 2, 0, dt);

    this.touched(c, ox, oy, oz, wx, wy, wz);
  }

  // Bookkeeping and extra force for a car-ball hit. o = contact offset from the car, w = direction from car to ball.
  private touched(c: Car, ox: number, oy: number, oz: number, wx: number, wy: number, wz: number) {
    const b = this.ball, ex = b.px - c.px, ey = b.py - c.py, ez = b.pz - c.pz;
    const rx = b.vx - c.vx, ry = b.vy - c.vy, rz = b.vz - c.vz;
    const fresh = this.tick - c.lastTouch > 12;
    if (fresh) {
      const sp = Math.max(0, -(rx * wx + ry * wy + rz * wz));
      this.emit({ type: 'touch', car: c.id, speed: sp, x: c.px + ox, y: c.py + oy, z: c.pz + oz, nx: wx, ny: wy, nz: wz });
    }
    c.lastTouch = this.tick; b.lastCar = c.id; b.lastTeam = c.team;
    // the extra hit force that makes solid contact feel powerful
    if (this.tick > c.hitTick + 1 || c.hitTick > this.tick) {
      c.hitTick = this.tick;
      const sp = Math.min(Math.sqrt(rx * rx + ry * ry + rz * rz), 4600);
      if (sp > 0) {
        let dx = ex, dy = ey, dz = ez * 0.35; let D = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= D; dy /= D; dz /= D;
        const f = (dx * c.fx + dy * c.fy + dz * c.fz) * 0.35;
        dx -= c.fx * f; dy -= c.fy * f; dz -= c.fz * f; D = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
        const k = (sp * curve(HIT_CURVE, sp) * this.rules.hitPower) / D;
        b.cx += dx * k; b.cy += dy * k; b.cz += dz * k;
      }
    }
  }

  private carCar(a: Car, b: Car, dt: number) {
    const dx = a.px - b.px, dy = a.py - b.py, dz = a.pz - b.pz;
    if (dx * dx + dy * dy + dz * dz > 34000) return;
    const h = boxBox(a, b);
    if (!h) return;
    for (let i = 0; i < h.n; i++) {
      const o = i * 4, x = h.p[o], y = h.p[o + 1], z = h.p[o + 2], sep = h.p[o + 3];
      const ax = x + h.nx * sep, ay = y + h.ny * sep, az = z + h.nz * sep;
      this.solver.add(a, b, h.nx, h.ny, h.nz, sep, ax - a.px, ay - a.py, az - a.pz, x - b.px, y - b.py, z - b.pz, 0.09, 0.1, dt);
      // both ways from the same moment, so a head-on crash never favours the car that comes first in the list
      const sup = b.supersonic; this.bump(a, b, ax, ay, az);
      const gone = b.demoed, sup2 = b.supersonic; b.demoed = false; b.supersonic = sup; this.bump(b, a, x, y, z); b.demoed = gone; b.supersonic = gone ? sup2 : sup;
      if (a.demoed || b.demoed) return;
    }
  }
  private bump(a: Car, b: Car, x: number, y: number, z: number) {
    if (a.demoed || b.demoed || (a.bumpId === b.id && a.bumpCd > 0)) return;
    const dx = b.px - a.px, dy = b.py - a.py, dz = b.pz - a.pz, D = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    const to = (a.vx * dx + a.vy * dy + a.vz * dz) / D;
    if (to <= 0) return;
    const S = a.speed() || 1, vx = a.vx / S, vy = a.vy / S, vz = a.vz / S;
    if (to <= b.vx * vx + b.vy * vy + b.vz * vz) return;
    if ((x - a.px) * a.fx + (y - a.py) * a.fy + (z - a.pz) * a.fz <= 64.5) return;   // only the front bumper counts
    const M = this.rules, demo = a.team !== b.team && (M.demos === 'contact' || (M.demos === 'normal' && (a.supersonic || (M.derby && to > DERBY.fast)))) && !(M.derby && this.party.guard[this.cars.indexOf(b)] > 0);
    if (demo) { b.demoed = true; b.respawnT = M.respawn; b.boosting = false; b.supersonic = false; }
    else {
      const k = curve(b.onGround ? BUMP_GROUND : BUMP_AIR, to) * M.bumpPower, u = curve(BUMP_UP, to) * M.bumpPower;
      const gx = b.onGround ? b.ux : 0, gy = b.onGround ? b.uy : 0, gz = b.onGround ? b.uz : 1;
      b.cx += vx * k + gx * u; b.cy += vy * k + gy * u; b.cz += vz * k + gz * u;
    }
    a.bumpId = b.id; a.bumpCd = 0.25;
    this.emit({ type: demo ? 'demo' : 'bump', car: a.id, other: b.id, speed: to, x, y, z });
  }

  private padCheck(c: Car) {
    for (let i = 0; i < this.pads.length; i++) {
      const p = this.pads[i];
      if (p.cd > 0) continue;
      const dx = c.px - p.x, dy = c.py - p.y, r = p.big ? PAD.bigR : PAD.smallR;
      if (dx * dx + dy * dy < r * r && c.pz < 70 + PAD.height && c.boost < 100) {
        c.boost = Math.min(100, c.boost + (p.big ? PAD.bigAmt : PAD.smallAmt) * this.rules.padAmount);
        p.cd = p.big ? PAD.bigCd : PAD.smallCd;
        this.emit({ type: 'pad', car: c.id, pad: i, big: p.big });
      }
    }
  }
}
