import { T as K } from './tune';
import type { Car, Controls } from '../sim/car';
import type { World } from '../sim/world';
import { CAR_MAX_SPEED } from '../sim/constants';
import { Route, driveSpeed, flat, poseOf, steerAngle, speedTo, toFlat, turnRadius, wallSide } from './drive';
import type { Pose, Side } from './drive';
import { canFly, face, findLanding, offBy, point } from './air';
import { hit, hitBall } from './hit';
import { carry } from './carry';
import { STEP } from './predict';
import type { Path } from './predict';
import { driveTime, landPose } from './shared';
import type { Shared } from './shared';
import type { Judge } from './value';
import { Q as Q0, fillBody, planWorth, planned } from './after';
import type { Skill } from './skill';
import type { Rng } from './util';
import { clamp, sigmoid, wrap } from './util';

// Choosing how and where to meet the ball, and doing it.
export type Kind = 'ground' | 'jump' | 'double' | 'aerial' | 'wall' | 'catch';
export class Shot {
  kind: Kind = 'ground'; tick = 0; side: Side = 0;
  bx = 0; by = 0; bz = 0;                 // ball centre at the touch
  cx = 0; cy = 0; h = 0;                  // car on the flat map at the touch, and its heading
  tx = 0; ty = 0; tz = 0;                 // car position for aerials
  l = 0; speed = 0; eta = 0;              // ball right of the car's middle, speed there, seconds needed
  value = -9; result = 0; pGoal = 0; pFirst = 0; born = 0; s1 = 0; s2 = 0; v1 = 1000; v2 = 1500; slack = 0; aim = -1; soft = false; scoop = false; seen: Float32Array | null = null;       // soft: a gentle touch to keep the ball
  copy(o: Shot) { Object.assign(this, o); return this; }
}

export interface PlanInput {
  w: World; c: Car; sh: Shared; path: Path; judge: Judge; skill: Skill;
  foeT: number;                           // when the first opponent gets a touch, seconds
  nx: number; ny: number; nz: number;     // current misjudgement of the ball, units per second of looking ahead
  aggression: number; last: Shot | null; loseCost: number; allowAir: boolean; maxT: number; noBoost?: boolean;
  catchLove: number;                      // how much it wants to carry the ball on its roof, below 0 = can't
  airLove: number;                        // extra liking for balls in the air
}
const P: Pose = { x: 0, y: 0, h: 0, v: 0, side: 0, w: 0 };
const route = new Route(), direct = new Route();
const STEPS = [0, 0.07, 0.14, 0.25, 0.4, 0.6, 0.85, 1.15, 1.5, 1.9, 2.4, 3];

export class Planner {
  best = new Shot(); found = false; soonest = 9;    // soonest: seconds to the first possible touch
  private t = new Shot();
  // the meeting point being looked at
  private I!: PlanInput; private i = 0; private T = 0; private time = 0; private tg = 0; private wait = 0; private boost = 0; private slow = 1000;
  private kind: Kind = 'ground'; private side: Side = 0; private qx = 0; private qy = 0; private up = 0; private extra = 0;
  private bx = 0; private by = 0; private bz = 0; private bvx = 0; private bvy = 0; private bvz = 0; private fvx = 0; private fvy = 0; private fvz = 0;
  private vEnd = 1400; private h0 = 0; private flying = false;

  // Ball at sample i, and how it could be reached. False if it can't be hit there by this player.
  private look(i: number): boolean {
    const I = this.I, { w, path, sh, skill } = I, s = w.arena.shape, R = w.rules.ballRadius;
    this.i = i; this.T = path.timeOf(i); const t = this.time = (this.T - w.tick) / 120, ahead = Math.max(0, t - 0.2); this.tg = t - this.wait;
    const bx = this.bx = path.px[i] + I.nx * ahead, by = this.by = path.py[i] + I.ny * ahead, bz = this.bz = Math.max(w.rules.puck ? 31 : R, path.pz[i] + I.nz * ahead * 0.6);
    const vx = this.bvx = path.vx[i], vy = this.bvy = path.vy[i], vz = this.bvz = path.vz[i];
    this.fvx = vx; this.fvy = vy; this.fvz = vz; this.side = 0; this.qx = bx; this.qy = by; this.up = bz - 37.75; this.extra = 0; this.kind = 'ground';
    if (this.tg <= 0) return false;
    const wx = s.hx - Math.abs(bx), wy = s.hy - Math.abs(by);
    if (bz > 330 && (wx < R + 75 || (wy < R + 75 && Math.abs(bx) > s.goalW + 100))) {
      if (!skill.wall || bz > 1500) return false;
      const side = this.side = wx < wy ? wallSide(bx > 0 ? -1 : 1, 0, 0) : wallSide(0, by > 0 ? -1 : 1, 0);
      toFlat(bx, by, bz, side, s); this.qx = flat.x; this.qy = flat.y; this.up = Math.min(wx, wy) - 37.75; this.kind = 'wall';
      // ball speed on the flat map: up the wall is one of the flat directions
      if (side === 1) { this.fvx = vz; this.fvz = -vx; } else if (side === 2) { this.fvx = -vz; this.fvz = vx; } else if (side === 3) { this.fvy = vz; this.fvz = -vy; } else { this.fvy = -vz; this.fvz = vy; }
      return true;
    }
    if (bz > R + 42) {
      if (!skill.jump) return false;
      this.up = 18; const h = bz - 37.75 - 18;
      if (bz < sh.jumps.top1 + 95) { this.kind = 'jump'; this.extra = sh.jumps.time(h, false); }
      else if (skill.double && bz < sh.jumps.top2 + 80) { this.kind = 'double'; this.extra = sh.jumps.time(h, true); }
      else return false;
    }
    return true;
  }
  // Straight there, no matter which way the car faces on arrival.
  private straight(): number {
    if (Math.hypot(this.qx - P.x, this.qy - P.y) - 160 > 2300 * this.tg) return 9;
    const d = driveTime(direct, this.I.sh.travel, P, this.qx, this.qy, this.boost, 155);
    this.vEnd = this.I.sh.travel.endSpeed; this.h0 = Math.atan2(direct.uy, direct.ux);
    return Math.max(d, this.extra);
  }

  // Looks at many meeting points and headings and keeps the one that promises most.
  plan(I: PlanInput): boolean {
    const { w, c, sh, path, skill } = I, s = w.arena.shape, now = w.tick;
    this.I = I; this.found = false; this.soonest = 9; this.best.value = -9;
    poseOf(c, s, P); this.wait = 0;
    const flying = this.flying = !c.onGround;
    if (flying) { const L = findLanding(c, w.arena, w.rules.gravity); this.wait = L.t + 0.08; landPose(L, s, P); }
    const wallBx = P.side ? 1e9 : s.hx - 130, wallBy = P.side ? 1e9 : s.hy - 130; route.bx = direct.bx = wallBx; route.by = direct.by = wallBy;
    this.boost = w.rules.unlimitedBoost ? 100 : I.noBoost ? 0 : c.boost * (skill.boostSense > 0.3 ? 1 : 0.5); this.slow = clamp(P.v, 650, 1250);
    const from = Math.max(0, Math.ceil((now + 6 - path.t0) / STEP)), end = Math.min(path.goalAt >= 0 ? path.goalAt : path.n, path.at(now + I.maxT * 120) + 1);
    if (I.allowAir && skill.aerial) this.air(from, end);
    // the first moment it can be reached at all
    let i = from, first = -1;
    for (; i < end; i += 2) {
      if (!this.look(i)) continue;
      const d = this.straight();
      if (d + 0.03 <= this.tg) { first = i; break; }
      if (d - this.tg > 0.5 && d < 9 && this.kind === 'ground') i += 4;
    }
    if (first < 0) return this.found;
    if (this.time < this.soonest) this.soonest = this.time;
    const n = Math.min(skill.slices, STEPS.length), t0 = this.time;
    // 1: take it as it comes, at different moments
    const m = Math.max(1, Math.round(n * 0.7));
    for (let k = 0; k < m; k++) {
      const j = Math.max(first, path.at(now + (t0 + STEPS[k]) * 120)); if (j >= end) break;
      if (k > 0 && (!this.look(j) || this.straight() + 0.03 > this.tg)) continue;
      this.rateAt(this.h0, Math.max(this.extra, this.tg * 0.97), direct.len - 155, this.vEnd, direct.s1, 0);
    }
    if (n === 1) return this.found;
    // 2: go round to line it up for something better, as soon as that is possible
    const J = I.judge, aims = n < 5 ? 1 : 2, by = w.ball.py * J.f;
    for (let a = 0; a < aims; a++) this.aim(a, first, end, n);
    if (by < -800) this.aim(2, first, end, n);
    // caught past the ball near the own goal: across the pitch is quicker than all the way round
    if (K.across && n >= 4 && by < -1500 && P.y * J.f > by - 300 && !P.side) { this.aim(7, first, end, n); this.aim(8, first, end, n); }
    if (n >= 5 && by > 1200) this.aim(3, first, end, n);
    for (let a = 0; a < J.nm && a < 2 && J.passing > 0.1; a++) if (J.mates[a].y * J.f > by - 1200) this.aim(4 + a, first, end, n);
    if (I.last && (I.last.kind !== 'catch' || I.last.scoop)) this.aim(9, first, end, n);
    if (I.catchLove >= 0) this.catches(first, end);
    return this.found;
  }

  private heading(a: number): number {
    const { judge: J, w, last } = this.I, G = J.goal, f = J.f, s = w.arena.shape, qx = this.qx, qy = this.qy;
    if (a === 9) return last!.h;
    let gx: number, gy: number;
    if (this.side) { gx = this.side < 3 ? qx * 0.7 : (a ? 900 : -900); gy = this.side < 3 ? G.y : qy * 0.7; }
    else if (a < 2) { gx = this.I.skill.level < 5 ? G.x : G.x + (a ? 0.6 : -0.6) * G.w; gy = G.y; }
    else if (a === 2) { gx = clamp(this.bx * 2.2 + (this.bx >= 0 ? 600 : -600), -s.hx, s.hx); gy = this.by + f * 2600; }
    else if (a > 6) { gx = a === 7 ? s.hx : -s.hx; gy = this.by + f * 500; }
    else if (a === 3) { gx = G.x + clamp(-this.bx, -500, 500); gy = G.y - f * 900; }
    else { const m = J.mates[a - 4]; gx = m.x + m.vx * 1.1; gy = m.y + m.vy * 1.1 + f * 500; }
    let dx = gx - qx, dy = gy - qy; const D = Math.hypot(dx, dy) || 1; dx /= D; dy /= D;
    const v = this.fvx * dx + this.fvy * dy, px = this.fvx - v * dx, py = this.fvy - v * dy, k = 1.4 * clamp(this.vEnd, 700, 2000);
    return Math.atan2(dy * k - 0.72 * py, dx * k - 0.72 * px);
  }
  // Seconds needed to arrive at the current meeting point with heading h.
  private len = 0; private speed = 0; private v1 = 0; private v2 = 0; private s1 = 0; private s2 = 0;
  private lined(h: number): number {
    const { sh } = this.I, run = 60 + 0.1 * this.slow, ch = Math.cos(h), s = Math.sin(h);
    let best = 9; const L = this.I.last && this.I.last.s2 && this.I.last.aim === this.aiming ? this.I.last : null;
    // at a good speed first; if that needs a big loop, slower and tighter
    for (let k = 0; k < 2; k++) {
      const v1 = k ? 650 : this.slow, v2 = k ? 800 : clamp(P.v + 500, 900, 1500);
      route.toPose(P.x, P.y, P.h, turnRadius(v1) * 1.15, this.qx - ch * (155 + run), this.qy - s * (155 + run), h, turnRadius(v2) * 1.15, L ? L.s1 : 0, L ? L.s2 : 0);
      if (route.len > 1e8) continue;
      const len = route.len + run, turn = route.a1 * route.r1 > 200 ? route.a1 * route.r1 : 0;
      let eta = (turn / v1) * 1.06 + sh.travel.time(len - turn, turn ? v1 : P.v, turn > 500 ? this.boost * 0.7 : this.boost), sp = sh.travel.endSpeed;
      if (turn && P.v > v1) eta += (P.v - v1) / 5000;
      if (route.a2 > 0.4 && sp > v2) { eta += route.a2 * route.r2 * (1 / v2 - 1 / sp) + (sp - v2) / 5000; sp = Math.min(sp, v2 + 150); }
      eta = Math.max(eta, this.extra);
      if (eta < best) { best = eta; this.len = len; this.speed = sp; this.v1 = v1; this.v2 = v2; this.s1 = route.s1; this.s2 = route.s2; }
      if (route.a1 + route.a2 < 3.6) break;
    }
    return best;
  }
  private aiming = -1;
  private aim(a: number, first: number, end: number, n: number) {
    this.aiming = a === 9 ? this.I.last!.aim : a; this.aimAt(a, first, end, n); this.aiming = -1;
  }
  private aimAt(a: number, first: number, end: number, n: number) {
    const { path } = this.I; let i = first, tries = 0;
    for (; i < end && tries < 7; tries++) {
      if (!this.look(i)) { i += 3; continue; }
      const h = this.heading(a), eta = this.lined(h), slack = this.tg - eta, need = a === 9 ? -0.04 : 0.04;
      if (eta > 8) { i += 8; continue; }
      if (slack < need) { i = Math.max(i + 1, path.at(this.I.w.tick + (eta + this.wait + 0.05) * 120)); continue; }
      this.rateAt(h, eta, this.len, this.speed, this.s1, this.s2);
      // a little later may suit a bouncing ball better
      if (n < 8 || a > 1 || this.bz < 100) return;
      const j = i;
      for (const d of [5, 11]) { if (j + d >= end || !this.look(j + d)) continue; const h2 = this.heading(a), e2 = this.lined(h2); if (this.tg - e2 >= need) this.rateAt(h2, e2, this.len, this.speed, this.s1, this.s2); }
      return;
    }
  }

  // Works out what each part of the car's nose would do to the ball, and keeps the best.
  private rateAt(h: number, eta: number, len: number, vEnd: number, s1: number, s2: number) {
    const { w, judge: J, skill } = this.I, s = w.arena.shape, R = w.rules.ballRadius, { kind, side, tg, qx, qy, bx, by, bz, up } = this;
    const ch = Math.cos(h), shh = Math.sin(h), flip = !skill.dodge || kind === 'wall' ? 0 : kind === 'ground' ? 250 : 380;
    const speed = clamp(Math.max(len / tg, Math.min(vEnd, (len / tg) * 1.25)), 300, CAR_MAX_SPEED);
    const vz = kind === 'jump' || kind === 'double' ? 120 : 0, vv = Math.min(CAR_MAX_SPEED, speed + flip), lim = s.hx - 90, limY = s.hy - 90;
    if (this.I.catchLove >= 0 && kind === 'ground' && !side && bz < R + 14 && !w.rules.puck && R < 125) this.scoop(h, eta, clamp(len / tg, 0, vEnd), s1, s2);
    const nl = skill.level < 3 ? 1 : 5;
    for (let j = 0; j < nl; j++) {
      const l = nl === 1 ? 0 : (j - 2) * 36;
      // a ball that is faster than the car hits it from behind: a block with the tail
      const tail = this.fvx * ch + this.fvy * shh > vv ? -1 : 1, v = tail < 0 ? speed : vv;
      hitBall(ch * tail, shh * tail, l, up, ch * v, shh * v, vz, this.fvx, this.fvy, this.fvz, R, w.rules.hitPower, w.rules.ballMass);
      if (hit.power < 60) continue;
      const gap = (tail < 0 ? hit.gap - 28 : hit.gap) * tail, cx = qx - ch * gap + shh * l * tail, cy = qy - shh * gap - ch * l * tail;
      if (side === 0 && (Math.abs(cx) > lim || (Math.abs(cy) > limY && Math.abs(cx) > s.goalW - 60))) continue;
      let vx = hit.vx, vy = hit.vy, vzz = hit.vz;
      if (side === 1) { vzz = hit.vx; vx = -hit.vz; } else if (side === 2) { vzz = -hit.vx; vx = hit.vz; } else if (side === 3) { vzz = hit.vy; vy = -hit.vz; } else if (side === 4) { vzz = -hit.vy; vy = hit.vz; }
      if (J.deep > 0) { const B = J.body, u = v * 0.9; B.x = cx; B.y = cy; B.z = side ? bz : kind === 'ground' ? (flip ? 45 : 17) : Math.max(17, bz - 60); B.vx = side && side < 3 ? 0 : ch * u; B.vy = side > 2 ? 0 : shh * u; B.vz = side ? u * 0.5 : vz; B.fx = ch; B.fy = shh; B.air = flip || kind !== 'ground' ? 1 : 0; J.boost = Math.max(0, this.boost - this.time * 12); }
      const r = J.full(bx, by, bz, vx, vy, vzz, this.time) + (kind === 'double' ? this.I.airLove * 0.7 : 0);
      const S = this.offer(r, this.time, eta + this.wait, this.T, h, side ? 4 : kind === 'ground' ? 0 : kind === 'jump' ? 1 : 2);
      if (S) { S.kind = kind; S.side = side; S.bx = bx; S.by = by; S.bz = bz; S.cx = cx; S.cy = cy; S.h = h; S.l = l; S.speed = speed; S.s1 = s1; S.s2 = s2; S.v1 = s2 ? this.v1 : this.slow; S.v2 = s2 ? this.v2 : 1500; S.slack = tg - eta; S.aim = s2 ? this.aiming : -1; S.soft = S.scoop = false; }
    }
  }

  // A ball that rolls slowly or towards us: drive straight through it a good deal faster and it hops onto the roof.
  private scoop(h: number, eta: number, speed: number, s1: number, s2: number) {
    const I = this.I, ch = Math.cos(h), sh = Math.sin(h), along = this.fvx * ch + this.fvy * sh, across = Math.abs(-this.fvx * sh + this.fvy * ch), rel = speed - along;
    if (along > K.scoopFast || along < -1100 || across > K.scoopAcross || rel < 520 || rel > 1150 || speed < 250 || speed > 1450 || I.foeT < this.time + K.scoopRoom - I.catchLove * 0.7) return;
    const home = Math.cos(h - Math.atan2(I.judge.goal.y - this.by, I.judge.goal.x - this.bx)); if (home < -0.2) return;
    const S = this.offer(K.scoop + I.catchLove + home * 0.15 + (I.last && I.last.scoop ? 0.3 : 0), Math.min(this.time, I.foeT + 0.1), eta + this.wait, this.T, h);
    if (S) { S.kind = 'catch'; S.scoop = true; S.side = 0; S.bx = this.bx; S.by = this.by; S.bz = this.bz; S.cx = this.bx - ch * 158; S.cy = this.by - sh * 158; S.h = h; S.l = 0; S.speed = speed; S.s1 = s1; S.s2 = s2; S.v1 = s2 ? this.v1 : this.slow; S.v2 = s2 ? this.v2 : 1500; S.slack = this.tg - eta; S.aim = s2 ? this.aiming : -1; S.pGoal = 0; S.soft = false; }
  }

  // Moments when a bouncing ball drops to roof height and nobody else is near: get under it at its own speed.
  private catches(first: number, end: number) {
    const { path, w, judge: J } = this.I, R = w.rules.ballRadius, top = 57 + R;
    if (w.rules.puck || w.rules.ballRadius > 125) return;
    let n = 0, keep = 0;
    for (let i = first; i < end && n < 3; i++) {
      const z = path.pz[i], vz = path.vz[i]; if (vz > -60 || z < top + 5 || z > top + 5 - vz * 0.05) continue;
      const vx = path.vx[i], vy = path.vy[i], v = Math.hypot(vx, vy), t = (path.timeOf(i) - w.tick) / 120;
            if (v > (this.I.catchLove > 0 ? 1650 : 1350) || vz < -900 || this.I.foeT < (keep = !!this.I.last && this.I.last.kind === 'catch' && !this.I.last.scoop && Math.abs(this.I.last.tick - path.timeOf(i)) <= 8 ? 1 : 0, keep ? 0 : 1) * ( t + 0.3 - this.I.catchLove * 0.7) || !this.look(i)) continue;
      n++;
      const h = v > 220 ? Math.atan2(vy, vx) : Math.atan2(J.goal.y - this.by, J.goal.x - this.bx), ch = Math.cos(h), sh = Math.sin(h);
      this.qx = this.bx + ch * 150; this.qy = this.by + sh * 150; this.extra = 0;
      const eta = this.lined(h);  if (eta + (keep ? -0.12 : 0.03) > this.tg || this.tg > eta + 1.6) continue;
      const S = this.offer(0.62 + this.I.catchLove + (this.I.last && this.I.last.kind === 'catch' ? 0.3 + Math.max(0, this.I.catchLove) * 0.4 : 0), Math.min(this.time, this.I.foeT + 0.1), eta + this.wait, this.T, h);
      if (S) { S.kind = 'catch'; S.scoop = false; S.side = 0; S.bx = this.bx; S.by = this.by; S.bz = this.bz; S.cx = this.bx - ch * 8; S.cy = this.by - sh * 8; S.h = h; S.l = 0; S.speed = v; S.s1 = this.s1; S.s2 = this.s2; S.v1 = this.v1; S.v2 = Math.max(this.v2, 900); S.slack = this.tg - eta; S.aim = 8; S.pGoal = 0; }
    }
  }

  private air(from: number, end: number) {
    const { w, c, skill, path } = this.I, R = w.rules.ballRadius, fly = this.flying;
    const wall = !fly && c.uz < 0.3 && c.pz > 280 && skill.fastAerial;            // off the wall into the air
    if (fly ? c.flipping || c.pz < 60 : c.uz < 0.85 && !wall) return;
    let left = Math.ceil(skill.slices / 2), step = 2;
    for (let i = from; i < end && left > 0; i += step) {
      const t = (path.timeOf(i) - w.tick) / 120; if (t < 0.25) continue; if (t > 3.2) break;
      const z = path.pz[i];
      if (z < (fly ? 160 : 330) || (!skill.fastAerial && (z > 1000 || t > 2.4))) continue;
      const k = Math.max(0, t - 0.2), I = this.I;
      if (this.tryAir(I, i, t, path.px[i] + I.nx * k, path.py[i] + I.ny * k, Math.max(R, z + I.nz * k * 0.6), path.vx[i], path.vy[i], path.vz[i])) { left--; step = 4; }
    }
  }

  private tryAir(I: PlanInput, i: number, t: number, bx: number, by: number, bz: number, bvx: number, bvy: number, bvz: number): boolean {
    const { w, c, judge: J, path } = I, R = w.rules.ballRadius;
    // aim to be just behind the ball, seen from where it should go
    const G = J.goal; let dx = G.x - bx, dy = G.y - by, dz = 0; let D = Math.hypot(dx, dy) || 1; dx /= D; dy /= D;
    let ax = bx - c.px, ay = by - c.py; D = Math.hypot(ax, ay) || 1; ax /= D; ay /= D;
    dx = dx * 0.6 + ax; dy = dy * 0.6 + ay; dz = 0.05; D = Math.hypot(dx, dy, dz) || 1; dx /= D; dy /= D; dz /= D;
    const x = bx - dx * (R + 55), y = by - dy * (R + 55), z = bz - 15 - dz * R;
    const j = c.onGround ? 2 : 0;
    if (!c.onGround && c.pz < 60) return false;
    const F = canFly(c, x, y, z, t, j, w.rules);
    if (!F.ok || (j && F.need > 0.86)) return false;
    // how it hits: at the speed it arrives with
    const B = w.rules.boostPower * 1058, vx = c.vx + (F.dx / (F.off || 1)) * Math.min(1, F.need) * B * t * 0.7, vy = c.vy + (F.dy / (F.off || 1)) * Math.min(1, F.need) * B * t * 0.7;
    const sp = Math.hypot(vx, vy), h = Math.atan2(dy, dx);
    hitBall(Math.cos(h), Math.sin(h), 0, 25, vx, vy, clamp(c.vz * 0 + (bz - c.pz) / t - 200, -400, 600), bvx, bvy, bvz, R, w.rules.hitPower, w.rules.ballMass);
    if (hit.power < 60) return false;
    if (J.deep > 0) { const B = J.body; B.x = x; B.y = y; B.z = z; B.vx = vx * 0.9; B.vy = vy * 0.9; B.vz = 0; B.fx = Math.cos(h); B.fy = Math.sin(h); B.air = 1; J.boost = Math.max(0, c.boost - F.boost); }
    const r = J.full(bx, by, bz, hit.vx, hit.vy, hit.vz, t) - 0.03 - F.boost * 0.0012 + this.I.airLove;
    if (t < this.soonest) this.soonest = t;
    const S = this.offer(r, t, t * 0.95, path.timeOf(i), h, 3);
    if (S) { S.kind = 'aerial'; S.scoop = false; S.side = 0; S.bx = bx; S.by = by; S.bz = bz; S.tx = x; S.ty = y; S.tz = z; S.h = h; S.l = 0; S.speed = sp; S.cx = x; S.cy = y; }
    return true;
  }

  // Returns the record to fill in when this is the best so far.
  private offer(r: number, t: number, eta: number, T: number, h: number, kind = -1): Shot | null {
    const I = this.I, J = I.judge, first = sigmoid((I.foeT - t + K.firstEdge) / K.firstWidth);
    let v = first * r - (1 - first) * I.loseCost - t * K.time;
    const L = I.last;     // stick with a plan
    if (L && Math.abs(L.tick - T) <= 40 && (Math.abs(wrap(L.h - h)) < 0.3 || (L.aim >= 0 && L.aim === this.aiming))) v += 0.12;
    if (kind >= 0 && J.deep > 0 && (J.watch || !J.team || v + 0.8 > this.best.value) && (J.watch || K.deepPlan > 0)) { planned(t, first, t - eta, kind, J.team); if (J.team ? K.teamPlan > 0 : K.deepPlan > 0) v += J.deep * (J.team ? K.teamPlan : K.deepPlan) * (planWorth(J.team) - K.deepBias); }
    if (J.explore) { const q = Math.sin(Math.round(h * 4) * 12.99 + Math.round(T / 40) * 78.23 + kind * 37.7) * 43758.5453; v += (q - Math.floor(q) - 0.5) * J.explore; }
    if (v <= this.best.value) return null;
    const S = this.t; this.t = this.best; this.best = S; this.found = true;
    S.tick = T; S.eta = eta; S.value = v; S.result = r; S.pGoal = J.pGoal; S.pFirst = first; S.born = I.path.born; S.seen = J.watch && kind >= 0 ? Q0.slice() : null;
    return S;
  }
}

// ---- driving to the meeting point ----
const Q: Pose = { x: 0, y: 0, h: 0, v: 0, side: 0, w: 0 };
const run = new Route();
export const approach = { angle: 0, late: 0, len: 0, side: 0 };   // how lined up the car is
// Follow a curve to the shot. Works the same in the head (sandbox) and for real.
export function driveShot(c: Car, S: Shot, tick: number, w: World, out: Controls, boostOk: boolean, slide: boolean) {
  const s = w.arena.shape;
  poseOf(c, s, Q);
  const ch = Math.cos(S.h), sh = Math.sin(S.h), left = (S.tick - tick) / 120;
  const dx = S.cx - Q.x, dy = S.cy - Q.y, fwd = dx * ch + dy * sh, off = -dx * sh + dy * ch, err = wrap(S.h - Q.h);
  const v = Math.max(400, Math.abs(Q.v)), straight = 40 + v * 0.13;
  approach.angle = err; approach.side = off;
  let len: number, a: number;
  const vr = clamp(Q.v, 500, 2300), need = Math.hypot(dx, dy) / Math.max(0.05, left);
  const last = left < 0.12 || (fwd < straight * 1.1 && fwd > -90 && Math.abs(off) < 170 && Math.abs(err) < 1);
  run.bx = Q.side || S.side ? 1e9 : s.hx - 130; run.by = Q.side || S.side ? 1e9 : s.hy - 130;
  if (!last) {
    const x = S.cx - ch * straight, y = S.cy - sh * straight;
    run.toPose(Q.x, Q.y, Q.h, turnRadius(Math.max(500, Math.min(vr, S.v1))) * 1.12, x, y, S.h, turnRadius(S.v2) * 1.12, S.s1, S.s2);
    if (run.len > 1e8 || run.len > Math.hypot(dx, dy) * 2.2 + 600) run.toPoint(Q.x, Q.y, Q.h, turnRadius(vr) * 1.1, S.cx, S.cy);
    else run.len += straight;
    len = run.len;
    const la = Math.max(90, v * 0.2);
    run.ahead(Q.x, Q.y, Q.h, la);
    a = wrap(Math.atan2(run.ly - Q.y, run.lx - Q.x) - Q.h);
    steerAngle(Q, a, out, 10);
  } else {
    // the last stretch: hold the line
    len = Math.max(fwd, Math.hypot(dx, dy) * (fwd > 0 ? 1 : 0));
    const la = Math.max(120, fwd);
    a = fwd > 0 ? wrap(Math.atan2(dy + sh * 40, dx + ch * 40) - Q.h) : err;
    a = clamp(a, -1.2, 1.2); void la;
    steerAngle(Q, a, out, 9);
  }
  approach.len = len;
  // speed: arrive on time, not early
  let want = left > 0.02 ? len / left : 2300;
  approach.late = want;
  // on a tight schedule: press on, and only fine tune at the end
  if (S.slack < 0.16 && left > 0.45) want = Math.max(want * 1.5, 750);
  const turn = Math.abs(a);
  // too fast for the corner?
  if (!last) {
    if (run.a1 > 0.25 && Q.v > S.v1 && want > S.v1) want = S.v1;
    if (run.a2 > 0.3) want = Math.min(want, Math.sqrt(S.v2 * S.v2 * 1.1 + 2 * 2200 * Math.max(0, run.a1 * run.r1 + run.line - 60)));
  }
  if (left > 0.6 && want < 350) want = 350;
  if (S.soft && len < 700) { const b = w.ball; want = Math.min(want, b.vx * ch + b.vy * sh + 520 + Math.max(0, len - 250)); }
  speedTo(Q.v, Math.min(want * 1.02, 2300), out, boostOk && turn < 0.4 && c.onGround);
  void slide;
}

// How good is what just happened in the head?
function judged(J: Judge, box: Shared['box']): number {
  if (J.deep > 0) { fillBody(J.body, box.car); J.boost = box.car.boost; }
  if (!box.rival || J.deep <= 0) return J.full(box.x, box.y, box.z, box.vx, box.vy, box.vz, box.hitK / 120, false);
  if (J.team) { fillBody(J.met, box.other); J.rival = J.foeI; const r = J.full(box.x, box.y, box.z, box.vx, box.vy, box.vz, box.hitK / 120, false); J.rival = -1; return r; }
  const keep = J.foe; J.foe = J.met; fillBody(J.met, box.other);          // the other car was in the picture too
  const r = J.full(box.x, box.y, box.z, box.vx, box.vy, box.vz, 0, false); J.foe = keep; return r;
}

// ---- jumping into the ball ----
// Flicks that send the ball off hard: ticks of holding jump, tick of the flip, its direction, nose down or up.
const FLICKS = [[25, 35, 0, -0.5], [19, 24, Math.PI, -0.7], [10, 14, Math.PI, 0], [21, 41, 0, -0.4], [24, 35, Math.PI, -0.5], [15, 20, Math.PI, -0.4], [24, 51, Math.PI, 0.8], [14, 22, 1.2, 0], [14, 22, -1.2, 0]];
interface Jump { at: number; hold: number; dbl: boolean; dodge: number; dir: number; nose: number; boost: boolean }
export class JumpRun {
  shot = new Shot(); started = false; done = false; ready = false; score = -99; tries = 0;
  p: Jump = { at: 1e9, hold: 0, dbl: false, dodge: 0, dir: 0, nose: 0, boost: false };
  private q: Jump = { ...this.p };
  flick = false; pace = 1400; gx = 0; gy = 0;             // from carrying: the ball is on the roof
  private seeds = 0; errAt = 0; errDir = 0; private bestVer = -1;
  reset(S: Shot, rng: Rng, k: Skill) {
    this.flick = false; this.shot.copy(S); this.started = this.done = this.ready = false; this.score = -99; this.tries = 0; this.seeds = 0; this.p.at = 1e9;
    this.errAt = Math.round(rng.gauss() * k.timing); this.errDir = rng.gauss() * k.aim;
  }
  retarget(S: Shot) { const o = this.shot; const moved = Math.hypot(o.bx - S.bx, o.by - S.by, o.bz - S.bz) > 60 || o.kind !== S.kind; o.copy(S); if (moved) { this.score = -99; this.seeds = 0; this.p.at = 1e9; } }
  // What the car does at a tick of this move.
  act(c: Car, tick: number, w: World, out: Controls, p: Jump, slide: boolean) {
    const n = tick - p.at, S = this.shot;
    out.jump = out.boost = out.slide = false; out.pitch = out.yaw = out.roll = 0; out.steer = 0;
    if (n < 0) { if (this.flick) { carry(c, w, this.gx, this.gy, this.pace, out); return; } driveShot(c, S, tick, w, out, p.boost, slide); return; }
    out.throttle = 1;
    if (p.dodge > 0 && n >= p.dodge) {
      if (n < p.dodge + 3) {
        out.jump = true;
        const b = w.ball, a = this.flick ? p.dir : wrap(Math.atan2(b.py - c.py, b.px - c.px) + p.dir - Math.atan2(c.fy, c.fx));
        out.pitch = -Math.cos(a); out.yaw = Math.sin(a);
      }
      return;
    }
    out.jump = n < p.hold;
    if (p.dbl && n >= p.hold + 3 && n < p.hold + 6) { out.jump = true; if (n === p.hold + 3) return; }
    if (this.flick) { out.pitch = p.nose; return; }
    if (n > 2) {
      const b = w.ball, dx = b.px - c.px, dy = b.py - c.py, D = Math.hypot(dx, dy) || 1, dz = clamp((b.pz - c.pz - 20) / D, -0.6, 1.2) * 0.6 + p.nose;
      face(c, dx / D, dy / D, dz, 0, 0, 1, out);
      out.boost = p.boost && offBy < 0.3 && c.boost > 0;
    }
  }
  // Try variations in the head and keep the best one.
  tune(c: Car, w: World, sh: Shared, J: Judge, rng: Rng, k: Skill, n: number, slide: boolean) {
    const S = this.shot, box = sh.box, now = w.tick, q = this.q, p = this.p;
    box.setBall(w.ball); box.load(c, now);
    const h = Math.max(0, S.bz - 37.75 - 18), dbl = S.kind === 'double', low = S.kind === 'ground';
    const tj = low ? 0.13 : sh.jumps.time(h, dbl);
    for (let i = 0; i < n; i++) {
      if (!box.free(now)) return;
      this.tries++;
      if (!this.started && this.seeds < (this.flick ? FLICKS.length : low ? 5 : 6)) {
        const e = this.seeds++;
        q.dbl = dbl; q.boost = S.speed > 1500 && c.boost > 5; q.nose = 0; q.dir = 0;
        if (this.flick) {
          const F = FLICKS[e]; q.at = now + 2; q.hold = F[0]; q.dodge = F[1]; q.dir = F[2]; q.nose = F[3]; q.boost = false; q.dbl = false;
        } else if (low) {
          if (e === 0 || !k.dodge || S.soft) { q.at = 1e9; q.hold = 0; q.dodge = 0; this.seeds = k.dodge && !S.soft ? this.seeds : 9; }
          else { q.hold = 3 + (e & 1) * 3; const lead = 12 + e * 3; q.at = S.tick - lead; q.dodge = q.hold + 2 + (e >> 1) * 3; }
        } else {
          q.hold = clamp(Math.round((h / (sh.jumps.top1 || 1)) * 24), 3, 24);
          if (dbl) q.hold = 24;
          q.at = Math.round(S.tick - tj * 120 * (e < 3 ? 1 : 0.85)) - (e % 3) * 3; q.dodge = k.dodge && !dbl && e !== 5 ? Math.max(q.hold + 2, Math.round(S.tick - q.at - 9 + (e % 3) * 3)) : 0;
        }
      } else if (this.score <= -98) { this.seeds = 0; continue; }
      else {
        const big = rng.next() < 0.3 ? 2.2 : 1;
        Object.assign(q, p);
        if (!this.started) {
          if (p.at < 1e8) { q.at += Math.round(rng.gauss() * 3 * big); q.hold = clamp(Math.round(q.hold + rng.gauss() * 3 * big), 2, 24); }
          else if (rng.next() < 0.5 && k.dodge && low && !S.soft) { q.hold = 3 + Math.floor(rng.next() * 5); q.at = S.tick - 8 - Math.floor(rng.next() * 18); q.dodge = q.hold + 2 + Math.floor(rng.next() * 9); }
        }
        if (q.dodge > 0) { q.dodge = Math.max(q.hold + 2, Math.round(q.dodge + rng.gauss() * 3 * big)); if (this.started && now - q.at < p.dodge) q.dodge = Math.max(q.dodge, now - q.at + 1); }
        q.dir = this.flick ? q.dir + rng.gauss() * 0.3 * big : clamp(q.dir + rng.gauss() * 0.14 * big, -1.2, 1.2); q.nose = clamp(q.nose + rng.gauss() * 0.12 * big, -0.5, 0.6);
        if (rng.next() < 0.1 && !low && !dbl && k.dodge && !this.started) q.dodge = q.dodge ? 0 : q.hold + 6;
      }
      if (!this.started && q.at < now + 1) q.at = now + 1;
      const max = this.flick ? q.at + q.dodge - now + 26 : Math.min(150, Math.max(20, S.tick - now + 24));
      const ok = box.run((a, _t, o, ww) => this.act(a, ww.tick, ww, o, q, slide), max, this.flick ? Math.max(1, q.at + q.dodge - now) : 0);
      let sc: number;
      if (ok) sc = judged(J, box) - (box.hitK / 120) * 0.12 - (q.at < 1e8 ? K.jump : 0);
      else sc = -2 - box.miss / 400;
      if (sc > this.score) { this.score = sc; Object.assign(p, q); this.ready = ok; }
    }
    void this.bestVer;
  }
  // The old score goes stale while the car moves, so check it again now and then.
  recheck(c: Car, w: World, sh: Shared, J: Judge, slide: boolean) {
    const box = sh.box; if (this.score <= -98 || !box.free(w.tick, -200)) return;
    box.setBall(w.ball); box.load(c, w.tick);
    const ok = box.run((a, _t, o, ww) => this.act(a, ww.tick, ww, o, this.p, slide), this.flick ? this.p.at + this.p.dodge - w.tick + 26 : Math.min(150, Math.max(20, this.shot.tick - w.tick + 24)), this.flick ? Math.max(1, this.p.at + this.p.dodge - w.tick) : 0);
    this.ready = ok;
    this.score = ok ? judged(J, box) - (box.hitK / 120) * 0.12 - 0.02 : -2 - box.miss / 400;
  }
}

// ---- flying into the ball ----
interface Fly { ox: number; oy: number; oz: number; dbl: boolean; dodge: number; dir: number; late: number }
export class AerialRun {
  shot = new Shot(); start = -1; started = false; done = false; ready = false; score = -99; tries = 0;
  p: Fly = { ox: 0, oy: 0, oz: 0, dbl: true, dodge: 0, dir: 0, late: 0 };
  private q: Fly = { ...this.p };
  reset(S: Shot, flying: boolean) {
    this.shot.copy(S); this.started = flying; this.start = flying ? -1000 : -1; this.done = this.ready = false; this.score = -99; this.tries = 0;
    const p = this.p; p.ox = S.tx - S.bx; p.oy = S.ty - S.by; p.oz = S.tz - S.bz; p.dbl = true; p.dodge = 0; p.dir = 0; p.late = 0;
  }
  act(c: Car, tick: number, w: World, out: Controls, p: Fly, start: number) {
    const S = this.shot, n = tick - start, left = (S.tick + p.late - tick) / 120;
    out.jump = out.boost = out.slide = false; out.pitch = out.yaw = out.roll = out.steer = 0; out.throttle = 0;
    const x = S.bx + p.ox, y = S.by + p.oy, z = S.bz + p.oz;
    if (p.dodge > 0 && n >= p.dodge) {
      if (n < p.dodge + 3) { out.jump = true; const b = w.ball, a = wrap(Math.atan2(b.py - c.py, b.px - c.px) + p.dir - Math.atan2(c.fy, c.fx)); out.pitch = -Math.cos(a); out.yaw = Math.sin(a); }
      return;
    }
    if (n >= 0 && n < 27) {
      out.jump = n < 24 || (p.dbl && n === 26);
      const F = canFly(c, x, y, z, Math.max(0.1, left), 0, w.rules);
      if (p.dbl && n === 26) return;
      if (n > 1) { face(c, F.dx, F.dy, Math.max(F.dz, F.off * 0.15), 0, 0, 1, out); out.boost = offBy < 0.45 && c.boost > 0; if (n >= 24) out.jump = false; }
      return;
    }
    if (p.dbl && n < 29 && n >= 0) { out.jump = true; }
    if (left <= 0.03) { const b = w.ball; face(c, b.px - c.px, b.py - c.py, b.pz - c.pz, 0, 0, 1, out); out.throttle = 1; return; }
    const F = canFly(c, x, y, z, left, 0, w.rules);
    if (F.need > 0.09 || F.off > 220) { face(c, F.dx, F.dy, F.dz, 0, 0, 1, out); out.boost = offBy < 0.38 && F.need > 0.05; if (left < 0.25 && F.need < 0.4) point(c, S.bx - c.px, S.by - c.py, S.bz - c.pz, out); }
    else { face(c, -p.ox, -p.oy, -p.oz * 0.6, 0, 0, 1, out); if (offBy < 0.4 && F.dx * c.fx + F.dy * c.fy + F.dz * c.fz > 10) out.throttle = 1; }
  }
  tune(c: Car, w: World, sh: Shared, J: Judge, rng: Rng, n: number, fly: boolean) {
    const S = this.shot, box = sh.box, now = w.tick, p = this.p, q = this.q;
    box.setBall(w.ball); box.load(c, now);
    const start = this.started ? this.start : now;
    for (let i = 0; i < n; i++) {
      if (!box.free(now, Math.min(140, (S.tick - now) * 0.4))) return;
      Object.assign(q, p);
      if (this.score > -98) {
        const L = Math.hypot(p.ox, p.oy, p.oz) || 1, g = this.ready ? 40 : 60;
        q.ox += rng.gauss() * g; q.oy += rng.gauss() * g; q.oz += rng.gauss() * g * 0.8;
        const M = Math.hypot(q.ox, q.oy, q.oz) || 1, want = clamp(L + rng.gauss() * 10, 110, 165); q.ox *= want / M; q.oy *= want / M; q.oz *= want / M;
        if (rng.next() < 0.3) q.late = clamp(p.late + Math.round(rng.gauss() * 6), -20, 20);
        if (!this.started && rng.next() < 0.25) q.dbl = !p.dbl;
        const can = this.started ? !c.doubleJumped && !c.flipped && c.airSinceJump < 1.2 : !q.dbl;
        if (can && fly && S.tick - start < 150 && rng.next() < 0.3) { q.dodge = q.dodge ? 0 : S.tick + q.late - start - 4 - Math.floor(rng.next() * 14); q.dir = rng.gauss() * 0.4; if (q.dodge < 30 || start + q.dodge <= now) q.dodge = 0; }
        if (q.dbl && !this.started) q.dodge = 0;
      }
      const max = Math.max(12, S.tick + q.late - now + 14);
      const ok = box.run((a, _t, o, ww) => this.act(a, ww.tick, ww, o, q, start), max);
      const sc = ok ? judged(J, box) : -2 - box.miss / 300;
      this.tries++;
      if (sc > this.score || this.score <= -98) { this.score = sc; Object.assign(p, q); this.ready = ok; }
    }
  }
  recheck(c: Car, w: World, sh: Shared, J: Judge) {
    const box = sh.box, start = this.started ? this.start : w.tick; if (!box.free(w.tick, -200)) return; box.setBall(w.ball); box.load(c, w.tick);
    this.ready = box.run((a, _t, o, ww) => this.act(a, ww.tick, ww, o, this.p, start), Math.max(12, this.shot.tick + this.p.late - w.tick + 14));
    this.score = this.ready ? judged(J, box) : -2 - box.miss / 300;
  }
}

