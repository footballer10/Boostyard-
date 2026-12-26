import type { ArenaShape } from '../sim/arena';
import type { Car, Controls } from '../sim/car';
import { noControls } from '../sim/car';
import { DT, TICK_RATE } from '../sim/constants';
import { defaultRules, World } from '../sim/world';
import type { Rules, SimEvent } from '../sim/world';
import type { ArenaId, CarInfo, ModeId, Team } from './types';
import { DERBY, onRoof } from '../sim/party';
import { TRICKS, TrickSpotter } from './tricks';

// The referee: countdown, clock, goals, overtime, statistics. No drawing here, so it also runs in tests and online.
export interface MatchConfig {
  arena: ArenaId; mode: ModeId; minutes: number;          // minutes 0 = no clock (free play)
  cars: CarInfo[];
  rules?: Partial<Rules>; startScore?: [number, number]; seed?: number;
  freeplay?: boolean;                                     // no countdown, no goal break
  goalLimit?: number;                                     // first to this many goals wins
  noOvertime?: boolean;
  shape?: ArenaShape; pads?: { x: number; y: number; big: boolean }[];
  makeWorld?: (rules: Rules) => World;                    // other modes supply their own world
  replays?: boolean;
}
export interface CarStats {
  goals: number; assists: number; saves: number; shots: number; ownGoals: number; touches: number; demos: number; demoed: number; bumps: number; score: number;
  aerialGoals: number; longGoals: number; aerialTouches: number; wallGoals: number; flipResets: number; doubleTaps: number; passes: number; clears: number; steals: number;
  epicSaves: number; fastestGoal: number; hardestHit: number; boostUsed: number; bigPads: number; smallPads: number; stolenPads: number; distance: number; topSpeed: number;
  airTime: number; superTime: number; wallTime: number; ceilingTime: number; slideTime: number; zeroBoostTime: number; possession: number; goalTimes: number[]; firstTouches: number; dodges: number; longestAir: number; defendTime: number;
  pts: number; hard: number; wanted: number; carry: number;   // demolition and king: points won for the team, hard hits, wanted cars wrecked, seconds with the ball on the roof
  roofTime: number; crowdTime: number;                    // seconds lying on the roof; seconds near the ball together with a team mate
}
export const newStats = (): CarStats => ({
  goals: 0, assists: 0, saves: 0, shots: 0, ownGoals: 0, touches: 0, demos: 0, demoed: 0, bumps: 0, score: 0, aerialGoals: 0, longGoals: 0, aerialTouches: 0, wallGoals: 0,
  flipResets: 0, doubleTaps: 0, passes: 0, clears: 0, steals: 0, epicSaves: 0, fastestGoal: 0, hardestHit: 0, boostUsed: 0, bigPads: 0, smallPads: 0, stolenPads: 0, distance: 0, topSpeed: 0,
  airTime: 0, superTime: 0, wallTime: 0, ceilingTime: 0, slideTime: 0, zeroBoostTime: 0, possession: 0, goalTimes: [], firstTouches: 0, dodges: 0, longestAir: 0, defendTime: 0, roofTime: 0, crowdTime: 0, pts: 0, hard: 0, wanted: 0, carry: 0,
});
export interface Goal { team: Team; scorer: number; assist: number; own: boolean; time: number; speed: number; overtime: boolean; tags: string[]; recTime: number }
export type Phase = 'countdown' | 'play' | 'goal' | 'over';
export type MatchEvent =
  | { type: 'count'; n: number }
  | { type: 'goalScored'; goal: Goal }
  | { type: 'overtime' }
  | { type: 'final' }                       // clock at zero, ball still live
  | { type: 'lastSeconds'; n: number }
  | { type: 'kickoff' }
  | { type: 'over'; winner: Team | -1 }
  | { type: 'award'; car: number; kind: 'shot' | 'save' | 'epicSave' | 'assist' | 'goal' | 'demo' | 'clear' | 'flipReset' | 'aerialHit' | 'hatTrick' | 'centre' | 'firstTouch'; points: number }
  | { type: 'trick'; car: number; name: string; points: number }
  | { type: 'nearMiss'; team: Team }
  | { type: 'hit'; car: number; other: number; wreck: boolean; points: number; wanted: boolean }     // demolition
  | { type: 'wanted'; car: number }                                                                    // demolition: -1 = nobody
  | { type: 'hold'; car: number; steal: boolean }                                                      // king: this car has the ball now
  | { type: 'rally'; n: number; car: number };                                                         // homing: the ball was turned round n times

export const COUNTDOWN = 3;
const GOAL_BREAK = 3.2;
const POINTS = { shot: 10, save: 50, epicSave: 75, assist: 50, goal: 100, demo: 25, clear: 20, flipReset: 15, aerialHit: 10, hatTrick: 25, centre: 10, firstTouch: 5 };

export class Match {
  world: World; phase: Phase = 'countdown'; phaseT = 0;
  score: [number, number]; clock: number; overtime = false; time = 0;       // time = seconds of play
  goals: Goal[] = []; stats: CarStats[] = []; out: MatchEvent[] = []; winner: Team | -1 = -1;
  hold = false;                              // set while a goal replay is shown, so the next kickoff waits
  remote = false;                            // online guest: the host decides goals, clock and results
  recNow: () => number = () => 0;            // recorder time, for finding the goal again
  readonly rules: Rules;
  private tricks = new TrickSpotter((car, t) => { const [name, points] = TRICKS[t], i = this.idx(car); if (i >= 0) this.stats[i].score += points; this.out.push({ type: 'trick', car, name, points }); });
  private touches: { car: number; team: Team; tick: number; z: number; x: number; y: number }[] = [];
  private threat: Team | -1 = -1; private pending: { tick: number; car: number; before: Team | -1 } | null = null;
  private firstTouch = false; private airStart: number[] = []; private sawFinal = false;
  private resets: Set<number> = new Set(); private wallHit = -1e9; private lastPadHalf = 0;

  constructor(public cfg: MatchConfig) {
    this.rules = { ...defaultRules(), ...cfg.rules };
    this.world = cfg.makeWorld ? cfg.makeWorld(this.rules) : new World(this.rules, cfg.shape, cfg.pads);
    this.world.seed(cfg.seed ?? Math.floor(Math.random() * 2 ** 31));
    for (const c of cfg.cars) { this.world.addCar(c.team, c.id); this.stats.push(newStats()); this.airStart.push(-1); }
    this.score = [...(cfg.startScore || [0, 0])] as [number, number];
    this.clock = cfg.minutes * 60;
    this.world.kickoff();
    if (cfg.freeplay) this.phase = 'play';
  }
  // "Start again" from the pause menu: the same match from the first kickoff.
  reset() {
    this.score = [...(this.cfg.startScore || [0, 0])] as [number, number]; this.clock = this.cfg.minutes * 60; this.time = 0; this.overtime = false; this.goals = []; this.winner = -1; this.hold = false;
    for (const s of this.stats) Object.assign(s, newStats()); this.airStart.fill(-1); this.touches = []; this.threat = -1; this.pending = null; this.sawFinal = false; this.resets.clear(); this.wallHit = -1e9; this.lastPadHalf = 0; this.out.length = 0;
    this.world.events.length = 0; for (const p of this.world.pads) p.cd = 0; this.clearParty(); this.world.kickoff(); this.phase = this.cfg.freeplay ? 'play' : 'countdown'; this.phaseT = 0; this.firstTouch = false;
  }
  car(id: number): Car | undefined { return this.world.cars.find((c) => c.id === id); }
  private idx(id: number) { return this.world.cars.findIndex((c) => c.id === id); }
  get timed() { return this.cfg.minutes > 0; }

  // One physics step. Controls must already be set on the cars. Read world.events and out afterwards, then clear them.
  tick() {
    const w = this.world;
    this.phaseT += DT;
    if (this.phase === 'countdown') {
      const before = Math.ceil(COUNTDOWN - (this.phaseT - DT) - 1e-6), now = Math.ceil(COUNTDOWN - this.phaseT - 1e-6);
      if (this.phaseT <= DT * 1.5) this.out.push({ type: 'count', n: COUNTDOWN });
      else if (now !== before) this.out.push({ type: 'count', n: now });
      for (const c of w.cars) { c.steerAngle = c.controls.steer * 0.5; c.jumpHeld = c.controls.jump; }
      if (this.phaseT >= COUNTDOWN) { this.phase = 'play'; this.phaseT = 0; this.firstTouch = false; this.out.push({ type: 'kickoff' }); }
      return;
    }
    if (this.phase === 'over') for (const c of w.cars) c.controls = { ...noControls() };
    const boosts = w.cars.map((c) => c.boost);
    w.step();
    if (this.remote) { if (this.phase === 'play') { this.time += DT; if (this.timed) this.clock = this.overtime ? this.clock + DT : Math.max(0, this.clock - DT); } return; }
    if (this.phase === 'play') { this.time += DT; this.track(boosts); this.tricks.tick(w); }
    this.handle(w.events);
    if (this.phase === 'play' && this.rules.king) this.king();
    if (this.phase === 'play' && this.rules.homing && w.party.rally !== this.rally) { this.rally = w.party.rally; if (this.rally > 0) this.out.push({ type: 'rally', n: this.rally, car: w.ball.lastCar }); }
    if (this.phase === 'play' && this.timed && !this.overtime) {
      const b = Math.ceil(this.clock);
      this.clock = Math.max(0, this.clock - DT);
      const n = Math.ceil(this.clock);
      if (n !== b && n <= 10 && n > 0) this.out.push({ type: 'lastSeconds', n });
      if (this.clock <= 0) {
        if (!this.sawFinal && !this.points) { this.sawFinal = true; this.out.push({ type: 'final' }); }
        // play goes on until the ball touches the ground
        if (this.points || (w.ball.pz < w.ball.radius + 6 && !w.ballGone)) this.endOfTime();
      }
    } else if (this.phase === 'play' && this.overtime) this.clock += DT;
    if (this.phase === 'goal' && this.phaseT > GOAL_BREAK && !this.hold) this.afterGoal();
  }

  // ---- demolition and king: points instead of goals ----
  get points() { return this.rules.derby || this.rules.king; }
  private rally = 0; private holder = -1; private hitAt = new Map<number, number>();
  private clearParty() { const P = this.world.party; P.meter[0] = P.meter[1] = 0; P.wanted = P.hold = P.side = -1; P.run.length = P.guard.length = 0; P.rally = this.rally = 0; this.holder = this.lastHold = -1; this.hitAt.clear(); }
  private addPoints(car: number, n: number) {
    const i = this.idx(car), t = this.world.cars[i].team; this.stats[i].pts += n; this.stats[i].score += n * 10; this.score[t] = Math.min(999, this.score[t] + n);
    const lim = this.cfg.goalLimit; if (this.overtime || (lim && this.score[t] >= lim)) this.finish();
  }
  // A wreck is worth 3, a hard hit 1. Both count double on the wanted car: whoever has won the most since they were last wrecked.
  private derbyHit(car: number, other: number, wreck: boolean, speed: number) {
    const w = this.world, P = w.party, a = this.car(car)!, b = this.car(other)!; if (a.team === b.team) return;
    if (!wreck) { if (speed < DERBY.hard || w.tick - (this.hitAt.get(car) ?? -1e9) < DERBY.again * TICK_RATE) return; }
    this.hitAt.set(car, w.tick); const wanted = P.wanted === other, n = (wreck ? DERBY.wreck : DERBY.hit) * (wanted ? 2 : 1), i = this.idx(car), j = this.idx(other), s = this.stats[i];
    P.run[i] = Math.min(250, (P.run[i] || 0) + n); if (wreck) { if (wanted) s.wanted++; } else s.hard++;
    this.out.push({ type: 'hit', car, other, wreck, points: n, wanted }); this.addPoints(car, n);
    if (wreck) P.run[j] = 0;
    let k = w.cars.findIndex((c) => c.id === P.wanted), top = k >= 0 ? P.run[k] || 0 : 0; if (top < DERBY.wantedFrom) { k = -1; top = DERBY.wantedFrom - 1; }
    w.cars.forEach((c, q) => { if ((P.run[q] || 0) > top) { top = P.run[q]; k = q; } });
    const id = k < 0 ? -1 : w.cars[k].id; if (id !== P.wanted) { P.wanted = id; this.out.push({ type: 'wanted', car: id }); }
  }
  // One point for every second the ball is under control, two while it rides on the roof.
  private king() {
    const P = this.world.party, id = P.hold;
    if (id !== this.holder) { const a = this.car(this.lastHold), b = this.car(id); this.holder = id; if (b) { const steal = !!a && a.team !== b.team; if (steal) this.stats[this.idx(id)].steals++; this.lastHold = id; this.out.push({ type: 'hold', car: id, steal }); } }
    const c = this.car(id); if (!c) return; const roof = onRoof(this.world), t = c.team, was = Math.floor(P.meter[t]); P.meter[t] += DT * (roof ? 2 : 1); if (roof) this.stats[this.idx(id)].carry += DT;
    const n = Math.floor(P.meter[t]) - was; if (n > 0) this.addPoints(id, n);
  }
  private lastHold = -1;

  private endOfTime() {
    if (this.score[0] === this.score[1] && !this.cfg.noOvertime) { this.overtime = true; this.clock = 0; this.out.push({ type: 'overtime' }); this.restart(); }
    else this.finish();
  }
  private finish() {
    this.winner = this.score[0] > this.score[1] ? 0 : this.score[1] > this.score[0] ? 1 : -1;
    this.phase = 'over'; this.phaseT = 0; this.out.push({ type: 'over', winner: this.winner });
  }
  private afterGoal() {
    const lim = this.cfg.goalLimit;
    if (this.overtime || (this.timed && this.clock <= 0) || (lim && Math.max(...this.score) >= lim)) {
      if (this.score[0] === this.score[1] && !this.cfg.noOvertime) { this.overtime = true; this.clock = 0; this.out.push({ type: 'overtime' }); this.restart(); }
      else this.finish();
    } else this.restart();
  }
  restart() { this.tricks.clear(); this.world.kickoff(); this.phase = 'countdown'; this.phaseT = 0; this.touches.length = 0; this.threat = -1; this.pending = null; this.resets.clear(); this.sawFinal = this.clock <= 0; }
  // End early (forfeit or leaving).
  abandon(winner: Team | -1) { this.winner = winner; this.phase = 'over'; this.phaseT = 0; this.out.push({ type: 'over', winner }); }

  private award(car: number, kind: keyof typeof POINTS) {
    const i = this.idx(car); if (i < 0) return;
    this.stats[i].score += POINTS[kind]; this.out.push({ type: 'award', car, kind, points: POINTS[kind] });
  }

  private track(boosts: number[]) {
    const w = this.world;
    for (let i = 0; i < w.cars.length; i++) {
      const c = w.cars[i], s = this.stats[i];
      if (c.demoed) { this.airStart[i] = -1; continue; }
      const v = c.speed(); s.distance += v * DT; if (v > s.topSpeed) s.topSpeed = v;
      if (c.boost < boosts[i]) s.boostUsed += boosts[i] - c.boost;
      if (c.supersonic) s.superTime += DT;
      if (c.boost < 1) s.zeroBoostTime += DT;
      if (c.slideVal > 0.5 && c.onGround) s.slideTime += DT;
      if (c.onGround) {
        if (c.uz < -0.7) s.ceilingTime += DT; else if (c.uz < 0.5) s.wallTime += DT;
        if (this.airStart[i] >= 0) { s.longestAir = Math.max(s.longestAir, this.time - this.airStart[i]); this.airStart[i] = -1; }
      } else { s.airTime += DT; if (this.airStart[i] < 0) this.airStart[i] = this.time; }
      if (w.ball.lastCar === c.id) s.possession += DT;
      if ((c.team === 0 ? c.py : -c.py) < -3000) s.defendTime += DT;
      if (!c.onGround && c.uz < -0.2 && c.pz < 90) s.roofTime += DT;
      const b = w.ball, near = (q: typeof c) => Math.hypot(q.px - b.px, q.py - b.py) < 1300; if (near(c) && w.cars.some((q) => q !== c && q.team === c.team && !q.demoed && near(q))) s.crowdTime += DT;
    }
    if (w.tick % 4 === 0) {
      const t = this.headingIn();
      if (this.pending && w.tick - this.pending.tick >= 4) {
        const p = this.pending; this.pending = null;
        const c = this.car(p.car);
        if (c) {
          const mine = c.team, i = this.idx(p.car);
          if (t !== -1 && t !== mine && p.before !== t) { this.stats[i].shots++; this.award(p.car, 'shot'); }
          else if (p.before === mine && t !== mine) {
            const epic = Math.abs(w.ball.py) > w.arena.shape.hy - 700; this.stats[i].saves++; if (epic) this.stats[i].epicSaves++;
            this.award(p.car, epic ? 'epicSave' : 'save');
          }
        }
      }
      this.threat = t;
    }
  }

  // Which goal the ball is about to enter (team that would concede), or -1.
  headingIn(maxT = 2): Team | -1 {
    const w = this.world, b = w.ball, s = w.arena.shape;
    if (w.ballGone || s.goalD <= 0 || Math.abs(b.vy) < 200) return -1;
    const gy = Math.sign(b.vy) * s.hy, t = (gy - b.py) / b.vy;
    if (t < 0) return Math.abs(b.py) > s.hy ? (b.py > 0 ? 1 : 0) : -1;
    if (t > maxT) return -1;
    const x = b.px + b.vx * t; let z = b.pz + b.vz * t - 0.5 * this.rules.gravity * t * t;
    if (z < b.radius) {                                     // allow bounces on the way
      z = b.radius + Math.min(300, Math.abs(z - b.radius) * 0.5);
    }
    if (Math.abs(x) > s.goalW - 20 || z > s.goalH - 20) return -1;
    return gy > 0 ? 1 : 0;
  }

  private handle(ev: SimEvent[]) {
    const w = this.world;
    for (const e of ev) {
      if (e.type === 'goal') this.goal(e.team, e.speed);
      if (this.phase !== 'play') continue;
      if (this.rules.derby && (e.type === 'demo' || e.type === 'bump')) this.derbyHit(e.car, e.other, e.type === 'demo', e.speed);
      if (!this.rules.derby) this.tricks.event(e, w);
      if (e.type === 'touch') {
        const i = this.idx(e.car), c = w.cars[i], s = this.stats[i], prev = this.touches[this.touches.length - 1];
        s.touches++; s.hardestHit = Math.max(s.hardestHit, e.speed);
        if (!this.firstTouch) { this.firstTouch = true; s.firstTouches++; this.award(c.id, 'firstTouch'); }
        const air = !c.onGround && w.ball.pz > 350;
        if (air) { s.aerialTouches++; if (e.speed > 400) this.award(c.id, 'aerialHit'); }
        if (prev && prev.car !== c.id && w.tick - prev.tick < 4 * TICK_RATE) { if (prev.team === c.team) this.stats[this.idx(prev.car)].passes++; else if (!this.rules.king) s.steals++; }
        if (!this.rules.king && e.speed > 700 && (c.team === 0 ? c.py : -c.py) < -3400 && (c.team === 0 ? w.ball.vy : -w.ball.vy) > 200) { s.clears++; this.award(c.id, 'clear'); }
        if (prev && prev.car === c.id && this.wallHit > prev.tick && air) s.doubleTaps++;
        this.touches.push({ car: c.id, team: c.team, tick: w.tick, z: w.ball.pz, x: w.ball.px, y: w.ball.py }); if (this.touches.length > 12) this.touches.shift();
        this.pending = { tick: w.tick, car: c.id, before: this.threat };
      } else if (e.type === 'bounce') {
        if (Math.abs(e.ny) > 0.7) {
          this.wallHit = w.tick;
          const s = w.arena.shape; if (s.goalD > 0 && Math.abs(e.x) < s.goalW + 500 && e.z < s.goalH + 450 && Math.abs(e.y) > s.hy - 60 && e.speed > 600) this.out.push({ type: 'nearMiss', team: e.y > 0 ? 0 : 1 });
        }
      } else if (e.type === 'demo') {
        this.stats[this.idx(e.car)].demos++; this.stats[this.idx(e.other)].demoed++; if (!this.rules.derby) this.award(e.car, 'demo');
      } else if (e.type === 'bump') this.stats[this.idx(e.car)].bumps++;
      else if (e.type === 'flipReset') { this.stats[this.idx(e.car)].flipResets++; this.award(e.car, 'flipReset'); this.resets.add(e.car); }
      else if (e.type === 'dodge') this.stats[this.idx(e.car)].dodges++;
      else if (e.type === 'pad') {
        const i = this.idx(e.car), s = this.stats[i], p = w.pads[e.pad]; if (e.big) s.bigPads++; else s.smallPads++;
        if ((w.cars[i].team === 0 ? p.y : -p.y) > 600) s.stolenPads++;
      }
    }
  }

  private goal(team: Team, speed: number) {
    const w = this.world;
    if (this.cfg.freeplay) { this.out.push({ type: 'goalScored', goal: this.makeGoal(team, speed) }); return; }
    if (this.phase !== 'play') return;
    const g = this.makeGoal(team, speed);
    this.score[team]++; this.goals.push(g);
    if (g.scorer >= 0) {
      const i = this.idx(g.scorer), s = this.stats[i];
      if (g.own) s.ownGoals++;
      else {
        s.goals++; s.goalTimes.push(this.time); s.fastestGoal = Math.max(s.fastestGoal, speed); this.award(g.scorer, 'goal');
        if (g.tags.includes('aerial')) s.aerialGoals++; if (g.tags.includes('long')) s.longGoals++; if (g.tags.includes('wall')) s.wallGoals++;
        if (s.goals === 3) this.award(g.scorer, 'hatTrick');
        if (this.pending?.car === g.scorer || this.threat !== (team === 0 ? 1 : 0)) s.shots++;
        s.shots = Math.max(s.shots, s.goals);     // every goal was a shot, also a touch on a ball that was already going in
      }
    }
    if (g.assist >= 0) { this.stats[this.idx(g.assist)].assists++; this.award(g.assist, 'assist'); }
    // the blast throws nearby cars back
    const b = w.ball;
    for (const c of w.cars) {
      if (c.demoed) continue;
      const dx = c.px - b.px, dy = c.py - b.py, dz = c.pz - b.pz + 80, d = Math.hypot(dx, dy, dz) || 1;
      if (d < 2400) { const k = (1 - d / 2400) * 1700; c.vx += (dx / d) * k; c.vy += (dy / d) * k; c.vz += (dz / d) * k + 350 * (1 - d / 2400); c.wx += (w.rand() - 0.5) * 8 * (1 - d / 2400); c.wy += (w.rand() - 0.5) * 8 * (1 - d / 2400); }
    }
    this.phase = 'goal'; this.phaseT = 0; this.out.push({ type: 'goalScored', goal: g });
  }
  private makeGoal(team: Team, speed: number): Goal {
    const T = this.touches, tags: string[] = []; let scorer = -1, assist = -1, own = false;
    const last = T[T.length - 1];
    if (last) {
      let k = T.length - 1; while (k >= 0 && T[k].team !== team) k--;
      // a defender's small deflection does not take the goal away from the shooter
      if (k >= 0 && this.world.tick - T[k].tick < 6 * TICK_RATE) {
        scorer = T[k].car; const s = T[k];
        for (let j = k - 1; j >= 0; j--) { if (T[j].team !== team) break; if (T[j].car !== scorer && s.tick - T[j].tick < 6 * TICK_RATE) { assist = T[j].car; break; } }
        if (s.z > 380) tags.push('aerial');
        const gy = team === 0 ? 5120 : -5120; if (Math.hypot(s.x, s.y - gy) > 5200) tags.push('long');
        if (this.wallHit > s.tick && k > 0) tags.push('bank');
        if (Math.abs(s.x) > 3700) tags.push('wall');
        if (this.resets.has(scorer) && s.z > 380) tags.push('flipreset');
        const c = this.car(scorer); if (c?.flipping || (c?.flipped && s.z < 300)) tags.push('flip');
      } else { scorer = last.car; own = true; }
    }
    if (speed > 2800) tags.push('rocket');
    return { team, scorer, assist, own, time: this.time, speed, overtime: this.overtime, tags, recTime: this.recNow() };
  }
}
export type { Controls };
