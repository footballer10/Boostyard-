import type { Car, Controls } from '../sim/car';
import type { World } from '../sim/world';
import { CAR_MAX_SPEED } from '../sim/constants';
import { Route, driveSpeed, flat, poseOf, steerAngle, speedTo, toFlat, turnRadius, wallSide } from './drive';
import type { Pose, Side } from './drive';
import { canFly, face, findLanding, offBy, point } from './air';
import { hit, hitBall } from './hit';
import { STEP } from './predict';
import type { Path } from './predict';
import { driveTime, landPose } from './shared';
import type { Shared } from './shared';
import type { Judge } from './value';
import type { Skill } from './skill';
import type { Rng } from './util';
import { clamp, sigmoid, wrap } from './util';

// Choosing how and where to meet the ball, and doing it.
export type Kind = 'ground' | 'jump' | 'double' | 'aerial' | 'wall';
export class Shot {
  kind: Kind = 'ground'; tick = 0; side: Side = 0;
  bx = 0; by = 0; bz = 0;                 // ball centre at the touch
  cx = 0; cy = 0; h = 0;                  // car on the flat map at the touch, and its heading
  tx = 0; ty = 0; tz = 0;                 // car position for aerials
  l = 0; speed = 0; eta = 0;              // ball right of the car's middle, speed there, seconds needed
  value = -9; result = 0; pGoal = 0; pFirst = 0; born = 0;
  copy(o: Shot) { Object.assign(this, o); return this; }
}

export interface PlanInput {
  w: World; c: Car; sh: Shared; path: Path; judge: Judge; skill: Skill;
  foeT: number;                           // when the first opponent gets a touch, seconds
  nx: number; ny: number; nz: number;     // current misjudgement of the ball, units per second of looking ahead
  aggression: number; last: Shot | null; loseCost: number; allowAir: boolean; maxT: number;
}
const P: Pose = { x: 0, y: 0, h: 0, v: 0, side: 0, w: 0 };
const route = new Route(), direct = new Route();
const heads = new Float64Array(10);

export class Planner {
  best = new Shot(); found = false; soonest = 9;    // soonest: seconds to the first possible touch
  private t = new Shot();
  // Looks at many meeting points and headings and keeps the one that promises most.
  plan(I: PlanInput): boolean {
    const { w, c, sh, path, skill, judge } = I, s = w.arena.shape, R = w.rules.ballRadius, now = w.tick;
    this.found = false; this.soonest = 9; this.best.value = -9;
    poseOf(c, s, P); let wait = 0;
    const flying = !c.onGround;
    if (flying) { const L = findLanding(c, w.arena, w.rules.gravity); wait = L.t + 0.08; landPose(L, s, P); }
    const boost = w.rules.unlimitedBoost ? 100 : c.boost * (skill.boostSense > 0.3 ? 1 : 0.5);
    const from = Math.max(0, Math.ceil((now + 6 - path.t0) / STEP)), end = path.goalAt >= 0 ? path.goalAt : path.n;
    let left = skill.slices, stride = 2;
    const top1 = sh.jumps.top1 + 95, top2 = sh.jumps.top2 + 80, low = R + 42;
    for (let i = from; i < end && left > 0; i += stride) {
      const T = path.timeOf(i), t = (T - now) / 120, look = Math.max(0, t - 0.2), tg = t - wait;
      if (t > I.maxT) break;
      const bx = path.px[i] + I.nx * look, by = path.py[i] + I.ny * look, bz = Math.max(R, path.pz[i] + I.nz * look * 0.6);
      const bvx = path.vx[i], bvy = path.vy[i], bvz = path.vz[i];
      let some = false;
      // in the air
      if (I.allowAir && skill.aerial && bz > (flying ? 160 : 330) && (flying ? !c.flipping : c.uz > 0.85) && t > 0.25 && (skill.fastAerial || (bz < 1000 && t < 2.4))) {
        some = this.tryAir(I, i, t, bx, by, bz, bvx, bvy, bvz) || some;
      }
      if (tg > 0) {
        // on the floor or a wall
        let side: Side = 0, qx = bx, qy = by, up = bz - 37.75, extra = 0, kind: Kind = 'ground', ok = true;
        const wx = s.hx - Math.abs(bx), wy = s.hy - Math.abs(by), nearWall = bz > 330 && (wx < R + 75 || (wy < R + 75 && Math.abs(bx) > s.goalW + 100));
        if (nearWall) {
          ok = skill.wall && bz < 1500;
          side = wx < wy ? wallSide(bx > 0 ? -1 : 1, 0, 0) : wallSide(0, by > 0 ? -1 : 1, 0);
          toFlat(bx, by, bz, side, s); qx = flat.x; qy = flat.y; up = Math.min(wx, wy) - 37.75; kind = 'wall';
        } else if (bz > low) {
          up = 18;
          const h = bz - 37.75 - up;
          if (!skill.jump) ok = false;
          else if (bz < top1) { kind = 'jump'; extra = sh.jumps.time(h, false); }
          else if (skill.double && bz < top2) { kind = 'double'; extra = sh.jumps.time(h, true); }
          else ok = false;
        }
        if (ok && Math.hypot(qx - P.x, qy - P.y) - 160 < 2300 * tg) {
          const dt = driveTime(direct, sh.travel, P, qx, qy, boost, 155);
          if (Math.max(dt, extra) + 0.03 <= tg) {
            some = true;
            if (t < this.soonest) this.soonest = t;
            this.tryGround(I, kind, side, T, t, tg, wait, extra, qx, qy, up, bx, by, bz, bvx, bvy, bvz, boost, sh.travel.endSpeed);
          }
        }
      }
      if (some) { left--; const done = skill.slices - left; stride = done < 3 ? 2 : done < 6 ? 3 : done < 8 ? 5 : 8; }
    }
    return this.found;
  }

  private tryGround(I: PlanInput, kind: Kind, side: Side, T: number, t: number, tg: number, wait: number, extra: number, qx: number, qy: number, up: number,
    bx: number, by: number, bz: number, bvx: number, bvy: number, bvz: number, boost: number, vEnd: number) {
    const { w, sh, judge: J, skill } = I, s = w.arena.shape, R = w.rules.ballRadius, G = J.goal, f = J.f;
    // ball speed on the flat map: outward along the wall is one of the flat axes
    let fvx = bvx, fvy = bvy, fvz = bvz;
    if (side === 1) { fvx = bvz; fvz = -bvx; } else if (side === 2) { fvx = -bvz; fvz = bvx; } else if (side === 3) { fvy = bvz; fvz = -bvy; } else if (side === 4) { fvy = -bvz; fvz = bvy; }
    let n = 0;
    const h0 = Math.atan2(direct.uy, direct.ux); heads[n++] = h0;
    const slow = clamp(P.v, 650, 1250);
    const want = (gx: number, gy: number) => {           // heading that sends the ball towards a point
      let dx = gx - qx, dy = gy - qy; const D = Math.hypot(dx, dy) || 1; dx /= D; dy /= D;
      const a = fvx * dx + fvy * dy, px = fvx - a * dx, py = fvy - a * dy, k = 1.4 * clamp(vEnd, 700, 2000);
      heads[n++] = Math.atan2(dy * k - 0.72 * py, dx * k - 0.72 * px);
    };
    const level = skill.level;
    if (skill.slices > 1) {
      if (side === 0) {
        if (level < 5) want(G.x, G.y);
        else { want(G.x - G.w * 0.62, G.y); want(G.x + G.w * 0.62, G.y); }
        if (by * f < -1200) want(clamp(bx * 2.2 + (bx >= 0 ? 600 : -600), -s.hx, s.hx), by + f * 2600);
        if (level >= 5 && by * f > 1500) want(G.x + clamp(-bx, -500, 500), G.y - f * 900);
        for (let i = 0; i < J.nm && i < 2 && J.passing > 0.1; i++) { const m = J.mates[i]; if (m.y * f > by * f - 1200) want(m.x + m.vx * 1.1, m.y + m.vy * 1.1 + f * 500); }
      } else want(side < 3 ? qx * 0.7 : 0, side < 3 ? G.y : qy * 0.7);
    }
    const flip = kind !== 'ground' && kind !== 'wall' && skill.dodge ? 380 : skill.dodge && kind === 'ground' ? 250 : 0;
    const lim = s.hx - 90, limY = s.hy - 90;
    for (let k = 0; k < n; k++) {
      const h = heads[k], ch = Math.cos(h), shh = Math.sin(h);
      let len: number, speed = vEnd, eta: number;
      if (k > 0) {
        if (Math.abs(wrap(h - h0)) < 0.05) continue;
        const run = 60 + 0.1 * slow;
        const x = qx - ch * (155 + run), y = qy - shh * (155 + run);
        const v2 = clamp(P.v + 500, 900, 1500);
        route.toPose(P.x, P.y, P.h, turnRadius(slow) * 1.18, x, y, h, turnRadius(v2) * 1.18);
        if (route.len > 1e8) continue;
        len = route.len + run;
        const turn = route.a1 * route.r1 > 200 ? route.a1 * route.r1 : 0;
        eta = turn / slow + sh.travel.time(len - turn, turn ? slow : P.v, boost); speed = sh.travel.endSpeed;
        if (route.a2 > 0.5) { const m = driveSpeed(route.r2); if (speed > m) { eta += (route.a2 * route.r2) * (1 / m - 1 / speed); speed = m; } }
        if ((globalThis as any).DBG) console.log('cand', t.toFixed(2), kind, 'h', h.toFixed(2), 'len', len | 0, 'a1', route.a1.toFixed(2), 'a2', route.a2.toFixed(2), 'eta', eta.toFixed(2));
        if (Math.max(eta, extra) + 0.05 > tg) continue;
      } else { len = direct.len - 155; eta = Math.max(extra, tg * 0.97); }
      speed = clamp(Math.max(len / tg, Math.min(speed, (len / tg) * 1.25)), 300, CAR_MAX_SPEED);
      const vz = kind === 'jump' || kind === 'double' ? 120 : 0, vv = Math.min(CAR_MAX_SPEED, speed + flip);
      const nl = level < 3 ? 1 : 5;
      for (let j = 0; j < nl; j++) {
        const l = nl === 1 ? 0 : (j - 2) * 36;
        hitBall(ch, shh, l, up, ch * vv, shh * vv, vz, fvx, fvy, fvz, R, w.rules.hitPower, w.rules.ballMass);
        if (hit.power < 60) continue;
        const cx = qx - ch * hit.gap + shh * l, cy = qy - shh * hit.gap - ch * l;
        if (side === 0 && (Math.abs(cx) > lim || (Math.abs(cy) > limY && Math.abs(cx) > s.goalW - 60))) continue;
        let vx = hit.vx, vy = hit.vy, vzz = hit.vz;
        if (side === 1) { vzz = hit.vx; vx = -hit.vz; } else if (side === 2) { vzz = -hit.vx; vx = hit.vz; } else if (side === 3) { vzz = hit.vy; vy = -hit.vz; } else if (side === 4) { vzz = -hit.vy; vy = hit.vz; }
        const r = J.rate(bx, by, bz, vx, vy, vzz);
        if ((globalThis as any).DBG) console.log('   res', t.toFixed(2), 'h', h.toFixed(2), 'l', l, 'sp', speed | 0, 'v', vx | 0, vy | 0, vzz | 0, 'r', r.toFixed(2), 'pg', J.pGoal.toFixed(2));
        this.offer(I, r, t, eta + wait, T, h, (S) => {
          S.kind = kind; S.side = side; S.bx = bx; S.by = by; S.bz = bz; S.cx = cx; S.cy = cy; S.h = h; S.l = l; S.speed = speed;
        });
      }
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
    const r = J.rate(bx, by, bz, hit.vx, hit.vy, hit.vz) - 0.03 - F.boost * 0.0012;
    if (t < this.soonest) this.soonest = t;
    this.offer(I, r, t, t * 0.95, path.timeOf(i), h, (S) => {
      S.kind = 'aerial'; S.side = 0; S.bx = bx; S.by = by; S.bz = bz; S.tx = x; S.ty = y; S.tz = z; S.h = h; S.l = 0; S.speed = sp; S.cx = x; S.cy = y;
    });
    return true;
  }

  private offer(I: PlanInput, r: number, t: number, eta: number, T: number, h: number, fill: (S: Shot) => void) {
    const J = I.judge, first = sigmoid((I.foeT - t + 0.04) / 0.11);
    let v = first * r - (1 - first) * I.loseCost - t * 0.075;
    if (I.last && Math.abs(I.last.tick - T) <= 10 && Math.abs(wrap(I.last.h - h)) < 0.3) v += 0.06;     // stick with a plan
    if (v <= this.best.value) return;
    const S = this.t; fill(S); S.tick = T; S.eta = eta; S.value = v; S.result = r; S.pGoal = J.pGoal; S.pFirst = first; S.born = I.path.born;
    const o = this.best; this.best = S; this.t = o; this.found = true;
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
  if (fwd > straight * 1.1) {
    const x = S.cx - ch * straight, y = S.cy - sh * straight;
    run.toPose(Q.x, Q.y, Q.h, turnRadius(Math.min(vr, Math.max(900, need))) * 1.12, x, y, S.h, turnRadius(clamp(Math.max(vr, need), 700, 1900)) * 1.12);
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
  const turn = Math.abs(a);
  // too fast for the corner?
  const tight = run.a1 > 0.25 && fwd > straight ? driveSpeed(run.r1) : 2300;
  if (tight < Q.v - 150 && want > tight) want = Math.max(tight, 600);
  if (left > 0.6 && want < 350) want = 350;
  speedTo(Q.v, Math.min(want * 1.02, 2300), out, boostOk && turn < 0.4 && c.onGround);
  out.slide = slide && turn > 1.5 && Q.v > 350 && run.a1 > 1.4 && c.onGround && c.uz > 0.8;
  if (out.slide) { out.throttle = 1; out.boost = false; }
}

// ---- jumping into the ball ----
interface Jump { at: number; hold: number; dbl: boolean; dodge: number; dir: number; nose: number; boost: boolean }
export class JumpRun {
  shot = new Shot(); started = false; done = false; ready = false; score = -99; tries = 0;
  p: Jump = { at: 1e9, hold: 0, dbl: false, dodge: 0, dir: 0, nose: 0, boost: false };
  private q: Jump = { ...this.p };
  private seeds = 0; errAt = 0; errDir = 0; private bestVer = -1;
  reset(S: Shot, rng: Rng, k: Skill) {
    this.shot.copy(S); this.started = this.done = this.ready = false; this.score = -99; this.tries = 0; this.seeds = 0; this.p.at = 1e9;
    this.errAt = Math.round(rng.gauss() * k.timing); this.errDir = rng.gauss() * k.aim;
  }
  retarget(S: Shot) { const o = this.shot; const moved = Math.hypot(o.bx - S.bx, o.by - S.by, o.bz - S.bz) > 60 || o.kind !== S.kind; o.copy(S); if (moved) { this.score = -99; this.seeds = 0; this.p.at = 1e9; } }
  // What the car does at a tick of this move.
  act(c: Car, tick: number, w: World, out: Controls, p: Jump, slide: boolean) {
    const n = tick - p.at, S = this.shot;
    out.jump = out.boost = out.slide = false; out.pitch = out.yaw = out.roll = 0; out.steer = 0;
    if (n < 0) { driveShot(c, S, tick, w, out, p.boost, slide); return; }
    out.throttle = 1;
    if (p.dodge > 0 && n >= p.dodge) {
      if (n < p.dodge + 3) {
        out.jump = true;
        const b = w.ball, a = wrap(Math.atan2(b.py - c.py, b.px - c.px) + p.dir - Math.atan2(c.fy, c.fx));
        out.pitch = -Math.cos(a); out.yaw = Math.sin(a);
      }
      return;
    }
    out.jump = n < p.hold;
    if (p.dbl && n >= p.hold + 3 && n < p.hold + 6) { out.jump = true; if (n === p.hold + 3) return; }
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
      this.tries++;
      if (!this.started && this.seeds < (low ? 5 : 6)) {
        const e = this.seeds++;
        q.dbl = dbl; q.boost = S.speed > 1500 && c.boost > 5; q.nose = 0; q.dir = 0;
        if (low) {
          if (e === 0 || !k.dodge) { q.at = 1e9; q.hold = 0; q.dodge = 0; this.seeds = k.dodge ? this.seeds : 9; }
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
          else if (rng.next() < 0.5 && k.dodge && low) { q.hold = 3 + Math.floor(rng.next() * 5); q.at = S.tick - 8 - Math.floor(rng.next() * 18); q.dodge = q.hold + 2 + Math.floor(rng.next() * 9); }
        }
        if (q.dodge > 0) { q.dodge = Math.max(q.hold + 2, Math.round(q.dodge + rng.gauss() * 3 * big)); if (this.started && now - q.at < p.dodge) q.dodge = Math.max(q.dodge, now - q.at + 1); }
        q.dir = clamp(q.dir + rng.gauss() * 0.14 * big, -1.2, 1.2); q.nose = clamp(q.nose + rng.gauss() * 0.12 * big, -0.5, 0.6);
        if (rng.next() < 0.1 && !low && !dbl && k.dodge && !this.started) q.dodge = q.dodge ? 0 : q.hold + 6;
      }
      if (!this.started && q.at < now + 1) q.at = now + 1;
      const max = Math.min(150, Math.max(20, S.tick - now + 24));
      const ok = box.run((a, _t, o, ww) => this.act(a, ww.tick, ww, o, q, slide), max);
      let sc: number;
      if (ok) sc = J.rate(box.x, box.y, box.z, box.vx, box.vy, box.vz) - (box.hitK / 120) * 0.12 - (q.at < 1e8 ? 0.02 : 0);
      else sc = -2 - box.miss / 400;
      if (sc > this.score) { this.score = sc; Object.assign(p, q); this.ready = ok; }
    }
    void this.bestVer;
  }
  // The old score goes stale while the car moves, so check it again now and then.
  recheck(c: Car, w: World, sh: Shared, J: Judge, slide: boolean) {
    if (this.score <= -98) return;
    const box = sh.box; box.setBall(w.ball); box.load(c, w.tick);
    const ok = box.run((a, _t, o, ww) => this.act(a, ww.tick, ww, o, this.p, slide), Math.min(150, Math.max(20, this.shot.tick - w.tick + 24)));
    this.ready = ok;
    this.score = ok ? J.rate(box.x, box.y, box.z, box.vx, box.vy, box.vz) - (box.hitK / 120) * 0.12 - 0.02 : -2 - box.miss / 400;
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
      const sc = ok ? J.rate(box.x, box.y, box.z, box.vx, box.vy, box.vz) : -2 - box.miss / 300;
      this.tries++;
      if (sc > this.score || this.score <= -98) { this.score = sc; Object.assign(p, q); this.ready = ok; }
    }
  }
  recheck(c: Car, w: World, sh: Shared, J: Judge) {
    const box = sh.box, start = this.started ? this.start : w.tick; box.setBall(w.ball); box.load(c, w.tick);
    this.ready = box.run((a, _t, o, ww) => this.act(a, ww.tick, ww, o, this.p, start), Math.max(12, this.shot.tick + this.p.late - w.tick + 14));
    this.score = this.ready ? J.rate(box.x, box.y, box.z, box.vx, box.vy, box.vz) : -2 - box.miss / 300;
  }
}

