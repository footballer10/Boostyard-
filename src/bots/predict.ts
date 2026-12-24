import { World } from '../sim/world';
import { HOOP } from '../sim/hoop';

// Where the ball will be, worked out once for all bots in a world. A path is a list of ball states every STEP ticks.
export const STEP = 4;                       // ticks between samples (30 a second)
export const SPAN = 6 * 120;                 // look 6 seconds ahead
const N = SPAN / STEP + 1;
export const SLICES = N;

export class Path {
  t0 = 0;                                    // tick of the first sample
  born = -1e9;                               // tick at which this path became known
  n = 0;
  goalAt = -1; goalTeam = -1;                // sample at which the ball is in a goal, and the side that scores
  px = new Float32Array(N); py = new Float32Array(N); pz = new Float32Array(N);
  vx = new Float32Array(N); vy = new Float32Array(N); vz = new Float32Array(N);
  wx = new Float32Array(N); wy = new Float32Array(N); wz = new Float32Array(N);
  // sample index for a tick, kept inside the path
  at(tick: number) { const i = Math.round((tick - this.t0) / STEP); return i < 0 ? 0 : i >= this.n ? this.n - 1 : i; }
  timeOf(i: number) { return this.t0 + i * STEP; }
}

const HISTORY = 8;
export class Predictor {
  private sim: World;
  private paths: Path[] = [];
  private cur = 0;
  private tick = -1;
  constructor(private world: World) {
    this.sim = new World({ ...world.rules, pads: false }, world.arena.shape);
    this.sim.silent = true; this.sim.goalsOn = false;
    for (let i = 0; i < HISTORY; i++) this.paths.push(new Path());
  }
  // Call every tick (the first bot of the tick does the work).
  update() {
    const w = this.world, b = w.ball;
    if (w.tick === this.tick) return;
    const back = w.tick < this.tick;
    this.tick = w.tick;
    let p = this.paths[this.cur];
    if (back) for (const q of this.paths) { q.born = -1e9; q.n = 0; }
    if (p.n > 0 && !back && !w.ballGone) {
      const k = (w.tick - p.t0) / STEP;
      if (k !== Math.floor(k) && k < p.n - 1) return;                         // between samples: check at the next one
      if (k < p.n) {
        const dx = p.px[k] - b.px, dy = p.py[k] - b.py, dz = p.pz[k] - b.pz, ex = p.vx[k] - b.vx, ey = p.vy[k] - b.vy, ez = p.vz[k] - b.vz;
        if (dx * dx + dy * dy + dz * dz < 25 && ex * ex + ey * ey + ez * ez < 100) {
          if (p.n - k < N * (w.rules.puck ? 0.3 : 0.6) && p.goalAt < 0) this.build(p.born);           // same path, just look further
          return;
        }
      }
    }
    this.build(w.tick);
  }
  private build(born: number) {
    const w = this.world, b = w.ball, s = this.sim.ball;
    if (born === w.tick) this.cur = (this.cur + 1) % HISTORY;
    const p = this.paths[this.cur];
    s.px = b.px; s.py = b.py; s.pz = b.pz; s.vx = b.vx; s.vy = b.vy; s.vz = b.vz; s.wx = b.wx; s.wy = b.wy; s.wz = b.wz;
    p.t0 = w.tick; p.born = born; p.goalAt = -1; p.goalTeam = -1; p.n = 0;
    const still = b.vx === 0 && b.vy === 0 && b.vz === 0 && b.wx === 0 && b.wy === 0 && b.wz === 0;
    const sh = w.arena.shape, line = sh.hy + 4 + s.radius;
    const last = w.rules.puck ? N / 2 : N;            // the puck costs more to follow
    for (let i = 0; i < last; i++) {
      p.px[i] = s.px; p.py[i] = s.py; p.pz[i] = s.pz; p.vx[i] = s.vx; p.vy[i] = s.vy; p.vz[i] = s.vz;
      p.wx[i] = s.wx; p.wy[i] = s.wy; p.wz[i] = s.wz; p.n = i + 1;
      if (sh.goalD > 0 && Math.abs(s.py) > line) { p.goalAt = i; p.goalTeam = s.py > 0 ? 0 : 1; break; }
      if (w.rules.hoops && s.pz < HOOP.z - 90 && s.px * s.px + (Math.abs(s.py) - sh.hy + HOOP.back) ** 2 < (HOOP.r - 40) ** 2) { p.goalAt = i; p.goalTeam = s.py > 0 ? 0 : 1; break; }
      if (!still) for (let k = 0; k < STEP; k++) this.sim.stepBallOnly();
    }
  }
  // The newest path a player with this reaction delay (in ticks) can know about.
  view(delay: number): Path {
    const lim = this.tick - delay;
    let best: Path | null = null;
    for (const p of this.paths) if (p.n > 0 && p.born <= lim && (!best || p.born > best.born)) best = p;
    return best && best.t0 + (best.n - 1) * STEP > this.tick + 30 ? best : this.paths[this.cur];
  }
  get now(): Path { return this.paths[this.cur]; }
}

const all = new WeakMap<World, Predictor>();
export function predictorFor(w: World): Predictor {
  let p = all.get(w);
  if (!p) { p = new Predictor(w); all.set(w, p); }
  return p;
}
