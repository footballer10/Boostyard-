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

const HISTORY = 10;
const CHUNK = 32;                            // samples worked out per tick, so a touch never costs a whole frame
export class Predictor {
  private sim: World;
  private paths: Path[] = [];
  private cur = 0;
  private todo = -1; private last = 0;       // path being worked out, and how many samples it gets
  private tick = -1;
  constructor(private world: World) {
    this.sim = new World({ ...world.rules, pads: false }, world.arena.shape);
    this.sim.silent = true; this.sim.goalsOn = false;
    for (let i = 0; i < HISTORY; i++) this.paths.push(new Path());
  }
  // Does the ball still follow this path? undefined: no sample for this tick.
  private follows(p: Path): boolean | undefined {
    const b = this.world.ball, k = (this.world.tick - p.t0) / STEP;
    if (k !== Math.floor(k) || (p === this.paths[this.todo] && k >= p.n)) return undefined;
    if (k >= p.n) return false;
    const dx = p.px[k] - b.px, dy = p.py[k] - b.py, dz = p.pz[k] - b.pz, ex = p.vx[k] - b.vx, ey = p.vy[k] - b.vy, ez = p.vz[k] - b.vz;
    return dx * dx + dy * dy + dz * dz < 25 && ex * ex + ey * ey + ez * ez < 100;
  }
  // Call every tick (the first bot of the tick does the work).
  update() {
    const w = this.world;
    if (w.tick === this.tick) return;
    const back = w.tick < this.tick || w.tick > this.tick + 30;
    this.tick = w.tick;
    if (back) { for (const q of this.paths) { q.born = -1e9; q.n = 0; } this.todo = -1; }
    const p = this.paths[this.cur];
    if (p.n === 0 || w.ballGone) { this.start(w.tick); this.more(N); return; }
    if (this.todo >= 0) {
      if (this.follows(this.paths[this.todo]) === false) this.start(w.tick);
      this.more(CHUNK); return;
    }
    const ok = this.follows(p);
    if (ok === undefined) return;                                              // between samples: check at the next one
    if (!ok) { this.start(w.tick); this.more(CHUNK); } else if (p.n - (w.tick - p.t0) / STEP < N * (w.rules.puck ? 0.3 : 0.6) && p.goalAt < 0) { this.start(p.born); this.more(CHUNK); }   // same path, just look further
  }
  private start(born: number) {
    const w = this.world, b = w.ball, s = this.sim.ball;
    if (this.todo < 0) this.todo = (this.cur + 1) % HISTORY;
    const p = this.paths[this.todo];
    s.px = b.px; s.py = b.py; s.pz = b.pz; s.vx = b.vx; s.vy = b.vy; s.vz = b.vz; s.wx = b.wx; s.wy = b.wy; s.wz = b.wz;
    p.t0 = w.tick; p.born = born; p.goalAt = -1; p.goalTeam = -1; p.n = 0;
    this.last = w.rules.puck ? N >> 1 : N;            // the puck costs more to follow
  }
  private more(count: number) {
    const w = this.world, s = this.sim.ball, p = this.paths[this.todo], sh = w.arena.shape, line = sh.hy + 4 + s.radius;
    const still = s.vx === 0 && s.vy === 0 && s.vz === 0 && s.wx === 0 && s.wy === 0 && s.wz === 0;
    let done = false;
    for (let i = p.n, e = Math.min(this.last, i + count); i < e; i++) {
      p.px[i] = s.px; p.py[i] = s.py; p.pz[i] = s.pz; p.vx[i] = s.vx; p.vy[i] = s.vy; p.vz[i] = s.vz;
      p.wx[i] = s.wx; p.wy[i] = s.wy; p.wz[i] = s.wz; p.n = i + 1;
      if (sh.goalD > 0 && Math.abs(s.py) > line) { p.goalAt = i; p.goalTeam = s.py > 0 ? 0 : 1; done = true; break; }
      if (w.rules.hoops && s.pz < HOOP.z - 90 && s.px * s.px + (Math.abs(s.py) - sh.hy + HOOP.back) ** 2 < (HOOP.r - 40) ** 2) { p.goalAt = i; p.goalTeam = s.py > 0 ? 0 : 1; done = true; break; }
      if (!still) for (let k = 0; k < STEP; k++) this.sim.stepBallOnly();
    }
    if (done || p.n >= this.last) { this.cur = this.todo; this.todo = -1; }
  }
  // The newest path a player with this reaction delay (in ticks) can know about.
  view(delay: number): Path {
    const lim = this.tick - delay;
    let best: Path | null = null;
    for (let i = 0; i < HISTORY; i++) { const p = this.paths[i]; if (i !== this.todo && p.n > 0 && p.born <= lim && (!best || p.born > best.born || (p.born === best.born && p.t0 > best.t0))) best = p; }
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
