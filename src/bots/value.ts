import { T as K } from './tune';
import type { World } from '../sim/world';
import type { Goal } from './goals';
import { goalsOf } from './goals';
import { clamp, sigmoid } from './util';
import { look, lookTeam, newBody, worth } from './after';
import type { Body } from './after';

// How good is it for a team if the ball flies like this from here? About -1.6 (own goal) to +1.6 (certain goal).
export interface Someone { x: number; y: number; z: number; vx: number; vy: number; keeper: boolean }
export class Judge {
  f = 1; goal!: Goal; own!: Goal; g = 650; R = 91; hx = 4096; hy = 5120; bounce = 0.6;
  foes: Someone[] = []; mates: Someone[] = []; nf = 0; nm = 0; me: Someone = blank();
  passing = 0;          // extra weight on balls to a teammate
  unselfish = 0;        // how much of a shot's worth is given up for a pass
  keeping = 0;          // extra weight on keeping the ball close
  aimErr = 0;           // sideways aiming fault, as a slope
  setup(w: World, team: 0 | 1) {
    const g = goalsOf(w); this.own = g[team]; this.goal = g[1 - team]; this.f = this.goal.y >= this.own.y ? 1 : -1;
    this.g = w.rules.gravity; this.R = w.rules.ballRadius; this.hx = w.arena.shape.hx; this.hy = w.arena.shape.hy; this.bounce = w.rules.ballBounce;
  }
  add(list: Someone[], n: number, x: number, y: number, z: number, vx: number, vy: number) {
    const s = list[n] || (list[n] = blank()); s.x = x; s.y = y; s.z = z; s.vx = vx; s.vy = vy;
  }
  // height after t seconds, with bounces
  private zAt(z: number, vz: number, t: number) {
    const R = this.R, g = this.g;
    for (let i = 0; i < 4; i++) {
      const h = Math.max(0, z - R), land = (vz + Math.sqrt(vz * vz + 2 * g * h)) / g;
      if (land >= t) return z + vz * t - 0.5 * g * t * t;
      const v = (g * land - vz) * this.bounce; t -= land; z = R; vz = v;
      if (v < 60) return R;
    }
    return R;
  }
  cx = 0; cz = 0; ct = 0;       // where and when the ball crosses the goal line
  // chance that the flight goes in, before anyone steps in
  private crosses(G: Goal, x: number, y: number, z: number, vx: number, vy: number, vz: number, err: number): number {
    const R = this.R;
    if (G.kind === 'ring') {
      const h = z - G.z, disc = vz * vz + 2 * this.g * h;
      if (disc < 0) return 0;
      const t = (vz + Math.sqrt(disc)) / this.g; if (t <= 0) return 0;
      const ex = x + vx * t - G.x, ey = y + vy * t - G.y;
      this.cx = G.x; this.cz = G.z; this.ct = t;
      return sigmoid((G.w - R * 0.6 - Math.sqrt(ex * ex + ey * ey)) / 60);
    }
    const s = G.y > 0 ? 1 : -1, d = (G.y - y) * s, v = vy * s;
    if (d <= 0) { this.cx = x; this.cz = z; this.ct = 0; return Math.abs(x) < G.w && z < G.h ? 1 : 0; }
    if (v < 150) return 0;
    const k = 0.93, t = d / (v * k);
    if (t > 5) return 0;
    let cx = x + vx * k * t; const lim = this.hx - R;
    if (cx > lim) cx = lim - (cx - lim) * 0.6; else if (cx < -lim) cx = -lim - (cx + lim) * 0.6;
    this.ct = t; this.cx = cx; this.cz = this.zAt(z, vz, t);
    const spread = 45 + err * d;
    return sigmoid((G.w - R - 25 - Math.abs(cx - G.x)) / spread) * sigmoid((G.h - R - 25 - this.cz) / spread);
  }
  private stopped(list: Someone[], n: number, x: number, y: number, G: Goal, fast: number): number {
    let open = 1; const cx = this.cx, t = this.ct, high = this.cz > 330;
    for (let i = 0; i < n; i++) {
      const p = list[i], dx = cx - p.x, dy = G.y - p.y, d = Math.sqrt(dx * dx + dy * dy);
      const push = d > 1 ? (p.vx * dx + p.vy * dy) / d : 0;
      const reach = 0.12 + Math.max(0, d - 230) / clamp(1250 + push * 0.45, 900, 2100);
      let q = clamp(0.25 + (t - reach) * 0.9, 0, 0.82) * (high ? 0.7 : 1);
      // standing in the way
      const lx = cx - x, ly = G.y - y, L2 = lx * lx + ly * ly || 1, u = ((p.x - x) * lx + (p.y - y) * ly) / L2;
      if (u > 0.04 && u < 1.02) {
        const ox = p.x - x - lx * u, oy = p.y - y - ly * u, off = Math.sqrt(ox * ox + oy * oy);
        const zz = this.cz; if (off < 260 + t * u * 350 && zz < 420) q = Math.max(q, 0.72 - off / 1600);
      }
      open *= 1 - q * fast;
    }
    return open;
  }
  // The car just after the touch (filled in by the caller), its boost, and the opponent as it is now. deep: how much the learned judgement counts, 0 = off.
  body = newBody(); foe = newBody(); met = newBody(); private then = newBody(); boost = 0; deep = 0;
  // With teammates (2v2, 3v3): everyone else as they are now, and as they will be at the touch. rival: which opponent was in the picture when the touch was tried (met), -1 = none.
  team = false; F = many(); M = many(); rival = -1; foeI = 0; private F2 = many(); private M2 = many(); private pick: Body[] = [];
  private later(p: Body, q: Body, k: number): Body {
    q.x = clamp(p.x + p.vx * k, -this.hx + 60, this.hx - 60); q.y = clamp(p.y + p.vy * k, -this.hy + 60, this.hy - 60); q.z = p.air ? Math.max(17, p.z + p.vz * k - 0.5 * this.g * k * k) : p.z; q.air = p.air && q.z > 40 ? 1 : 0;
    q.vx = p.vx; q.vy = p.vy; q.vz = q.air ? p.vz - this.g * k : 0; q.fx = p.fx; q.fy = p.fy; q.boost = p.boost; return q;
  }
  watch = false; explore = 0;   // for tools/bots-learn.ts: keep what each plan looked like, and vary the choices
  // Like rate, plus what the touch leads to. t: seconds until the touch.
  full(x: number, y: number, z: number, vx: number, vy: number, vz: number, t: number, plan = true): number {
    const r = this.rate(x, y, z, vx, vy, vz); if (this.deep <= 0 || (plan && K.deepPlan <= 0 && !this.watch)) return r;
    const k = Math.min(t, 0.8) * 0.9;
    if (this.team) {
      const F = this.pick, M = this.M2; for (let i = 0; i < this.nf; i++) F[i] = i === this.rival ? this.met : this.later(this.F[i], this.F2[i], k);
      for (let i = 0; i < this.nm; i++) this.later(this.M[i], M[i], k);
      lookTeam(this.f, x, y, z, vx, vy, vz, this.body, this.boost, F, this.nf, M, this.nm, r, this.on, this.pGoal, this.pOwn);
      return plan ? r : r + this.deep * K.teamTune * worth(true);
    }
    const q = this.later(this.foe, this.then, k);
    look(this.f, x, y, z, vx, vy, vz, this.body, this.boost, q, r, this.on, this.pGoal, this.pOwn);
    return plan ? r : r + this.deep * K.deepTune * worth(false);
  }
  pGoal = 0; pOwn = 0; on = 0;
  rate(x: number, y: number, z: number, vx: number, vy: number, vz: number): number {
    const f = this.f, G = this.goal, O = this.own;
    let v = 0; this.pGoal = this.pOwn = 0;
    const on = this.crosses(G, x, y, z, vx, vy, vz, this.aimErr); this.on = on;
    if (on > 0.02) { this.pGoal = on * this.stopped(this.foes, this.nf, x, y, G, 1); v += K.goal * this.pGoal * (this.pGoal < 0.6 ? 1 - this.unselfish : 1) + 0.12 * on; }
    const bad = this.crosses(O, x, y, z, vx, vy, vz, 0.03);
    if (bad > 0.02) { this.pOwn = bad * (0.35 + 0.65 * this.stopped(this.mates, this.nm, x, y, O, 0.9)); v -= 1.6 * this.pOwn; }
    // where it ends up a moment later
    const T = 1.1, k = 0.92, hx = this.hx - this.R, hy = this.hy - this.R;
    let nx = x + vx * T * k, ny = y + vy * T * k;
    if (nx > hx) nx = hx - (nx - hx) * 0.6; else if (nx < -hx) nx = -hx - (nx + hx) * 0.6;
    if (ny > hy) ny = hy - (ny - hy) * 0.6; else if (ny < -hy) ny = -hy - (ny + hy) * 0.6;
    const up = (ny * f) / this.hy, mid = 1 - Math.min(1, Math.abs(nx) / 2400);
    v += K.field * up;
    if (up < -0.45) v -= mid * 0.45 * clamp((-0.45 - up) / 0.3, 0, 1);          // in front of our own goal is the worst place
    if (up > 0.5) v += mid * 0.16;
    // who gets there next?
    let foe = 1e9, mate = 1e9;
    for (let i = 0; i < this.nf; i++) { const p = this.foes[i], d = len(p.x + p.vx * 0.5 - nx, p.y + p.vy * 0.5 - ny); if (d < foe) foe = d; }
    for (let i = 0; i < this.nm; i++) { const p = this.mates[i], d = len(p.x + p.vx * 0.5 - nx, p.y + p.vy * 0.5 - ny); if (d < mate) mate = d; }
    const mine = len(this.me.x + vx * 0.3 - nx, this.me.y + vy * 0.3 - ny);
    const ours = Math.min(mate, mine + 150);
    if (this.nf) v += (K.next + this.keeping * 0.2) * clamp((Math.min(foe, 3500) - ours) / 1500, -1, 1);
    // a gentle lift the car can run under
    if (this.keeping > 0) { const s = len(vx, vy); if (vz > 180 && vz < 800 && s < 1450 && vy * f > -200) v += this.keeping * K.lift * clamp((Math.min(foe, 2500) - 500) / 1000, 0, 1) * clamp((1450 - s) / 400, 0, 1); }
    if (mate < 1300 && this.passing > 0) v += this.passing * (1 - mate / 1300) * (0.25 + 0.75 * clamp(up + 0.3, 0, 1)) * clamp((foe - mate) / 700 + 0.4, 0, 1);
    return v;
  }
}
const blank = (): Someone => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, keeper: false });
const many = () => [newBody(), newBody(), newBody(), newBody(), newBody()];
const len = (a: number, b: number) => Math.sqrt(a * a + b * b);
