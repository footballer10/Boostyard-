import { T as K } from './tune';
import type { World } from '../sim/world';
import type { Car } from '../sim/car';
import { Predictor, STEP, predictorFor } from './predict';
import type { Path } from './predict';
import { Route, Travel, poseOf, toFlat, flat, turnRadius, wallSide } from './drive';
import type { Pose, Side } from './drive';
import { JumpTable, findLanding } from './air';
import { Sandbox } from './hit';
import { clamp } from './util';

// Work that every bot in a world needs, done once.
export interface Reach { id: number; t: number; slice: number; x: number; y: number; z: number; ahead: boolean }
export class Shared {
  pred: Predictor; travel: Travel; jumps: JumpTable; box: Sandbox;
  reach: Reach[] = [];              // same order as world.cars: when each car can first touch the ball
  private tick = -1e9;
  private pose: Pose = { x: 0, y: 0, h: 0, v: 0, side: 0, w: 0 };
  private route = new Route();
  constructor(public world: World) {
    this.pred = predictorFor(world); this.travel = new Travel(world.rules); this.jumps = new JumpTable(world.rules); this.box = new Sandbox(world);
  }
  update() {
    const w = this.world;
    this.pred.update();
    if (w.tick >= this.tick && w.tick < this.tick + 8 && this.reach.length === w.cars.length) return;
    this.tick = w.tick;
    for (let i = 0; i < w.cars.length; i++) {
      const c = w.cars[i], r = this.reach[i] || (this.reach[i] = { id: c.id, t: 9, slice: 0, x: 0, y: 0, z: 0, ahead: false });
      r.id = c.id;
      // nobody can see an opponent's boost, so everyone is assumed to have a medium amount
      this.first(c, K.foeBoost, r);
    }
  }
  first(c: Car, boost: number, r: Reach) {
    const w = this.world, p = this.pred.now, s = w.arena.shape;
    r.t = 9; r.slice = p.n - 1; const f = c.team === 0 ? 1 : -1;
    r.ahead = (c.py - w.ball.py) * f > 60;
    if (c.demoed || w.ballGone || p.n < 2) return;
    const P = poseOf(c, s, this.pose); let wait = 0;
    if (!c.onGround) { const L = findLanding(c, w.arena, w.rules.gravity); wait = L.t; landPose(L, s, P); }
    for (let i = 0; i < p.n; i += 2) {
      if (p.goalAt >= 0 && i >= p.goalAt) break;
      const t = (i * STEP) / 120 - wait;
      if (t < 0) continue;
      const need = this.need(P, p, i, boost, t);
      if (need <= t) { r.t = (i * STEP) / 120; r.slice = i; r.x = p.px[i]; r.y = p.py[i]; r.z = p.pz[i]; return; }
      // skip ahead when it is far from possible
      if (need < 90 && need - t > 0.6) i += 2 * Math.min(6, Math.floor((need - t) / 0.3));
    }
  }
  // time this car needs to touch the ball at sample i
  private need(P: Pose, p: Path, i: number, boost: number, t: number): number {
    const s = this.world.arena.shape, R = this.world.rules.ballRadius, z = p.pz[i];
    let x = p.px[i], y = p.py[i], extra = 0, side: Side = 0;
    if (z > R + 60) {
      const wx = s.hx - Math.abs(x), wy = s.hy - Math.abs(y);
      if (wx < R + 60 && wx < wy) side = wallSide(x > 0 ? -1 : 1, 0, 0); else if (wy < R + 60 && Math.abs(x) > s.goalW) side = wallSide(0, y > 0 ? -1 : 1, 0);
      if (side && z > 250) { toFlat(x, y, z, side, s); x = flat.x; y = flat.y; }
      else { side = 0; const up = z - 95; if (up > this.jumps.top2 + 60) return boost < 25 ? 99 : t < 0.9 ? 99 : 0.7 + Math.hypot(x - P.x, y - P.y, z) / 1700; extra = this.jumps.time(Math.min(this.jumps.top2 - 5, up), up > this.jumps.top1); }
    }
    const d = Math.hypot(x - P.x, y - P.y) - 150;
    if (d / 2300 > t) return d / 2300;
    return Math.max(extra, driveTime(this.route, this.travel, P, x, y, boost, 150));
  }
}
export function landPose(L: ReturnType<typeof findLanding>, s: World['arena']['shape'], P: Pose) {
  const side: Side = L.nz > 0.8 ? 0 : wallSide(L.nx, L.ny, 0);
  toFlat(L.x, L.y, Math.max(0, L.z - 17), side, s);
  P.x = flat.x; P.y = flat.y; P.side = side;
  const v = Math.hypot(L.vx, L.vy); P.v = v * 0.95; if (v > 200) P.h = Math.atan2(L.vy, L.vx); P.w = 0;
  return P;
}
// Time to get from a pose to a point, stopping short by `gap`. The route is left in `r`.
export function driveTime(r: Route, tr: Travel, P: Pose, x: number, y: number, boost: number, gap: number): number {
  const v = Math.max(0, P.v), slow = clamp(v, 650, 1250);
  r.toPoint(P.x, P.y, P.h, turnRadius(slow) * 1.15, x, y);
  if (r.len > 1e8) return 3;
  if (r.a1 < 0.35) return tr.time(Math.max(0, r.len - gap), P.v, boost);
  const arc = r.a1 * r.r1, brake = v > slow ? (v - slow) / 3500 : 0;
  return arc / slow + brake + tr.time(Math.max(0, r.line - gap), slow, boost) + (P.v < 0 ? -P.v / 3500 : 0);
}
const all = new WeakMap<World, Shared>();
export function sharedFor(w: World): Shared { let s = all.get(w); if (!s) { s = new Shared(w); all.set(w, s); } return s; }
