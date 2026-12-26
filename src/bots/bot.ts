import { T as K } from './tune';
import type { Car, Controls } from '../sim/car';
import { noControls } from '../sim/car';
import type { World } from '../sim/world';
import { canUse } from '../sim/items';
import type { BotProfile, Call, Style } from './types';
import type { Skill } from './skill';
import { skillFor } from './skill';
import { sharedFor, driveTime, landPose } from './shared';
import type { Shared } from './shared';
import { AerialRun, JumpRun, Planner, Shot, approach, driveShot } from './shots';
import { Judge } from './value';
import { fillBody } from './after';
import { Flip, HalfFlip, Hop, SpeedFlip, recover } from './moves';
import type { Move } from './moves';
import { Route, poseOf, speedTo, steerAngle, turnRadius } from './drive';
import type { Pose } from './drive';
import { findLanding } from './air';
import { STEP } from './predict';
import type { Path } from './predict';
import { carry, carrying } from './carry';
import { Rng, clamp, lerp, wrap } from './util';

type Mode = 'kickoff' | 'shoot' | 'go' | 'hunt' | 'idle';

export class Bot {
  debug: { state: string; target?: [number, number, number] } = { state: 'idle' };
  readonly skill: Skill;
  humans: number[] = [];                  // car ids of human teammates, if the game wants to tell
  private rng: Rng;
  private out: Controls = noControls();
  readonly judge = new Judge();
  private planner = new Planner();
  readonly shot = new Shot(); hasShot = false;
  private jump = new JumpRun(); private jumpOn = false;
  private fly = new AerialRun(); private flyOn = false;
  private move: Move | null = null;
  private mode: Mode = 'idle';
  private next = 0; private tick = -1;
  private gx = 0; private gy = 0; private fast = 1; private face: 0 | 1 = 1; private why = '';
  private steer = 0; private thr = 0;
  private P: Pose = { x: 0, y: 0, h: 0, v: 0, side: 0, w: 0 };
  private route = new Route();
  private ex = 0; private ey = 0; private ez = 0; private errTick = -1e9;
  private callKind: Call = null; private callFrom = -1; private callEnd = -1;
  private lazy = 0; private lazyTill = -1;
  private aggr: number;
  private kickPlan = 0; private kickSide = 1; private kickWait = 0; private kicked = false;
  private slow = 0; private hung = 0;
  private restT = 0; private noFlip = 0;
  private sh!: Shared; private c!: Car; private w!: World; private path!: Path; private f = 1;

  constructor(public carId: number, public profile: BotProfile) {
    this.skill = skillFor(profile);
    this.rng = new Rng((profile.seed ?? 0) * 977 + carId * 131 + 7);
    this.aggr = profile.aggression ?? (profile.style === 'chaser' ? 0.85 : profile.style === 'demo' ? 0.75 : profile.style === 'keeper' ? 0.25 : 0.5);
    if (profile.weakness === 'overcommits') this.aggr = Math.min(1, this.aggr + 0.35);
    this.reset();
  }
  reset() {
    this.move = null; this.hasShot = this.jumpOn = this.flyOn = this.carryOn = false; this.mode = 'idle'; this.next = 0; this.tick = -1; this.callKind = null; this.lazyTill = -1;
    this.steer = 0; this.thr = 0; this.kicked = false; this.kickPlan = 0; this.errTick = -1e9; this.restT = 0; this.slow = 0; this.backTill = -1; this.noFlip = 0;
  }
  call(c: Call, from: number) { this.callKind = c; this.callFrom = from; this.callEnd = c ? 480 : -1; this.next = 0; }

  think(w: World): Controls {
    const out = this.act(w);
    out.item = !!this.c && w.rules.items && !w.ballGone && this.useItem(w);
    return out;
  }
  // Power-up mode: is now a good moment for the trick in hand?
  private itemAt = 0;
  private useItem(w: World): boolean {
    const c = this.c, i = w.cars.indexOf(c), id = w.items.has[i];
    if (!id) { this.itemAt = 0; return false; }
    if (!this.itemAt) this.itemAt = w.tick + 60 + Math.round(this.rng.next() * 200);
    if (w.tick < this.itemAt || !canUse(w, i) || w.tick % 6 > 2) return false;
    if (w.tick > this.itemAt + 1500 + this.skill.level * 120) return true;       // use it or lose it
    const b = w.ball, f = this.f, D = Math.hypot(b.px - c.px, b.py - c.py, b.pz - c.pz), p = this.path;
    const danger = p.goalAt >= 0 && p.goalTeam !== c.team, gt = danger ? (p.timeOf(p.goalAt) - w.tick) / 120 : 9;
    const G = this.judge.goal, aim = Math.abs(wrap(Math.atan2(G.y - b.py, G.x - b.px) - Math.atan2(b.py - c.py, b.px - c.px))), out = (b.py - c.py) * f > 0;
    let foe = 9e9; for (const o of w.cars) if (o.team !== c.team && !o.demoed) foe = Math.min(foe, Math.hypot(o.px - c.px, o.py - c.py));
    if (this.skill.level < 3 && this.rng.next() < 0.004) return true;
    switch (id) {
      case 'magnet': return D < 700 && !danger && c.onGround;
      case 'punch': return danger ? out && D < 2200 && gt < 1.6 : aim < 0.22 && D < 1500 && b.py * f > -1500;
      case 'freeze': return danger && gt < 0.9;
      case 'shield': return danger && gt < 1.4;
      case 'hook': return D > 700 && D < 3800 && (danger ? gt < 1.8 : this.myT > this.foeT && out);
      case 'shove': return foe < 1600 && (this.foeT < this.myT || foe < 700);
      case 'turbo': return c.boost < 40 && c.onGround;
      case 'swap': return this.myT > this.foeT + 1.2 && this.foeT < 0.8;
      case 'lift': return danger ? D < 3500 && gt < 1.2 : D < 900 && !this.isLast(w);
    }
    return false;
  }
  private act(w: World): Controls {
    const out = this.out;
    if (!this.c || this.c.id !== this.carId || this.w !== w || w.cars.indexOf(this.c) < 0) { this.w = w; this.c = w.cars.find((q) => q.id === this.carId)!; this.sh = sharedFor(w); }
    const c = this.c;
    if (!c) return out;
    if (w.tick < this.tick || w.tick > this.tick + 240) { this.move = null; this.next = 0; this.hasShot = this.jumpOn = this.flyOn = this.carryOn = false; this.errTick = -1e9; this.noFlip = 0; this.backTill = -1; if (this.callEnd > 600) this.callEnd = -1; }
    this.tick = w.tick;
    this.sh.update();
    this.path = this.sh.pred.view(this.skill.react);
    if (this.callEnd >= 0 && this.callEnd-- === 0) this.callKind = null;
    out.pitch = out.yaw = out.roll = out.steer = out.throttle = 0; out.jump = out.boost = out.slide = false;
    if (c.demoed) { this.move = null; this.hasShot = this.jumpOn = this.flyOn = this.carryOn = false; this.next = 0; return out; }
    if (w.ballGone) { this.idle(w); return out; }
    poseOf(c, w.arena.shape, this.P);
    if (this.kickoffTime(w)) { this.kickoff(w); this.finish(); return out; }
    this.kicked = false; this.kickPlan = 0;

    if (this.move) { this.debug.state = this.move.name; if (this.move.step(c, w, out)) { this.move = null; this.next = 0; } else return out; }
    if (this.carryOn && !this.jumpOn && this.runCarry(w)) return out;
    if (this.flyOn && this.runAerial(w)) return out;
    if (this.jumpOn && this.runJump(w)) return out;
    if (w.tick >= this.next) { this.decide(w); this.next = w.tick + this.skill.planEvery; }
    if (this.move) { this.debug.state = (this.move as Move).name; if ((this.move as Move).step(c, w, out)) this.move = null; return out; }
    if (!c.onGround) { this.debug.state = 'recover'; recover(c, w, out, this.gx, this.gy, this.mode === 'go');
      // hung up on an edge: rock back and forth, then hop
      if (c.speed() < 60) { if (++this.hung > 40) { out.throttle = (this.hung >> 5) & 1 ? -1 : 1; out.steer = (this.hung >> 6) & 1 ? 1 : -1; if (this.hung > 150 && c.uz > 0) { out.jump = this.hung % 30 < 4; } } } else this.hung = 0;
      return out; }
    if (c.uz < -0.4) { out.jump = w.tick % 20 < 3; out.throttle = 1; return out; }     // drop off the ceiling
    if (this.escape(w)) { this.finish(); return out; }
    if (this.mode === 'shoot' && this.hasShot) this.followShot(w);
    else this.drive(w);
    this.finish();
    return out;
  }

  // Keys don't move instantly for less practised players.
  private finish() {
    const o = this.out, k = this.skill;
    if (this.humans.length && K.humClear > 0) this.keepClear();
    if (o.steer !== this.steer) this.steer += clamp(o.steer - this.steer, -k.slew, k.slew);
    if (Math.abs(this.steer) < 0.02) this.steer = 0;
    o.steer = clamp(this.steer, -1, 1); this.lastThr = o.throttle;
    if (this.w.rules.unlimitedBoost ? false : this.c.boost <= 0) o.boost = false;
  }
  // Never run into the person in the team: brake, and steer round the side they leave free.
  private keepClear() {
    const c = this.c, o = this.out; if (!c.onGround || c.uz < 0.8 || c.pz > 60) return;
    for (const h of this.w.cars) {
      if (h === c || h.team !== c.team || h.demoed || h.pz > 150 || !this.humans.includes(h.id)) continue;
      const x = h.px - c.px, y = h.py - c.py, ux = h.vx - c.vx, uy = h.vy - c.vy, D = Math.hypot(x, y), V = ux * ux + uy * uy; if (D > 1800 || V < 2500) continue;
      const t = -(x * ux + y * uy) / V; if (t <= 0 || t - 130 / Math.sqrt(V) > K.humClear) continue;
      const mx = x + ux * t, my = y + uy * t; if (Math.hypot(mx, my) > 190) continue;
      const side = mx * -c.fy + my * c.fx, front = x * c.fx + y * c.fy;          // where they will be, seen from this car
      if (front > 0) { o.boost = false; o.throttle = this.P.v > 500 ? -1 : 0; o.steer = side > 0 ? -1 : 1; }
      else { o.throttle = 1; o.steer = side > 0 ? -0.6 : 0.6; }
      this.debug.state = 'make room'; return;
    }
  }
  private idle(w: World) {
    const c = this.c, o = this.out; this.debug.state = 'idle'; this.move = null; this.jumpOn = this.flyOn = this.hasShot = this.carryOn = false; this.next = 0;
    if (!c.onGround) { recover(c, w, o); return; }
    poseOf(c, w.arena.shape, this.P);
    speedTo(this.P.v, 700, o, false); steerAngle(this.P, wrap(Math.atan2(-this.P.y, -this.P.x) - this.P.h), o); this.finish();
  }

  // ---------------------------------------------------------------- deciding
  private rank = 0; private mates = 0; private foes = 0; private myT = 9; private foeT = 9; private foeCar: Car | null = null;
  private human: Car | null = null; private humanT = 9;       // the person in the team nearest to the ball: nobody knows their plans, so watch what they do
  // How freely to leave it to the person: fully up the pitch, less and less in front of our own goal
  private room(w: World) { return clamp((w.ball.py * this.f + K.humDeep) / 2000, K.humHome, 1); }
  private watchHuman(w: World) {
    this.human = null; this.humanT = 9; if (!this.humans.length) return;
    const R = this.sh.reach;
    for (let i = 0; i < w.cars.length; i++) {
      const o = w.cars[i]; if (o === this.c || o.team !== this.c.team || o.demoed || !this.humans.includes(o.id)) continue;
      const r = R[i], t = r?.t ?? 9; if (this.human && t >= this.humanT) continue;
      this.human = o; this.humanT = t;
    }
  }
  private look(w: World) {
    const c = this.c, R = this.sh.reach, J = this.judge, b = w.ball;
    J.setup(w, c.team); this.f = J.f; const f = J.f;
    J.nf = J.nm = 0; this.foeT = 9; this.foeCar = null; let ahead = 0, foe: Car | null = null; this.mates = this.foes = 0;
    const feeds = stylesOf(w), want = (o: Car, t: number, going: boolean) => {
      if (this.w.cars.length > 2 && feeds.get(o.id) === 'passer' && b.py * f > -2000 && w.tick - o.lastTouch < 220 && w.tick >= o.lastTouch) t += K.layOff;      // has just played it: the next touch is for somebody else
      const behind = (o.py - b.py) * f; // positive: on the wrong side of the ball
      return t + (behind > 200 ? 0.35 + Math.min(0.6, behind / 4000) : 0) - (going ? 0.25 : 0);
    };
    const k0 = this.skill, i0 = w.cars.indexOf(c); this.myT = R[i0]?.t ?? 9;
    const busy = busyOf(w);
    let mine = want(c, this.myT, this.hasShot); this.watchHuman(w);
    if (this.profile.style === 'dribbler' && this.mates && this.foeT > this.myT + 0.2) mine -= K.owns;          // likes to keep the ball to itself
    if (this.callKind === 'yours') mine -= 3;
    for (let i = 0; i < w.cars.length; i++) {
      const o = w.cars[i]; if (o === c) continue;
      if (o.team === c.team) {
        this.mates++; if (o.demoed) continue;
        if (J.nm < 5) { fillBody(J.M[J.nm], o); J.add(J.mates, J.nm++, o.px, o.py, o.pz, o.vx, o.vy); }
        const person = this.humans.includes(o.id);
        let t = want(o, R[i]?.t ?? 9, !person && (busy.get(o.id) ?? -1) > w.tick);
        if (person && heads(o, b.px, b.py)) t -= K.humGo * this.room(w);
        if (this.callKind === 'mine' && o.id === this.callFrom) t -= 3;
        if (t < mine || (t === mine && o.id < c.id)) ahead++;
      } else {
        this.foes++; if (o.demoed) continue; foe = o;
        const t = R[i]?.t ?? 9; if (t < this.foeT) { J.foeI = J.nf; this.foeT = t; this.foeCar = o; }
        if (J.nf < 5) { fillBody(J.F[J.nf], o); J.add(J.foes, J.nf++, o.px, o.py, o.pz, o.vx, o.vy); }
      }
    }
    // on the normal pitch, also weigh up who will score next after a touch
    J.deep = 0; J.team = false;
    if (J.nf && J.goal.kind === 'mouth' && !w.rules.puck && w.rules.gravity === 650 && w.rules.ballRadius < 100) {
      if (w.cars.length === 2) { if (k0.level > K.deepFrom) { J.deep = K.deep * clamp((k0.level - K.deepFrom) / K.deepOver, 0, 1); fillBody(J.foe, foe!); } }
      else if (this.mates && k0.level > K.teamFrom) { J.deep = K.team * (w.cars.length > 4 ? K.teamBig : 1) * clamp((k0.level - K.teamFrom) / K.teamOver, 0, 1); J.team = J.deep > 0; }
    }
    J.me.x = c.px; J.me.y = c.py; J.me.vx = c.vx; J.me.vy = c.vy;
    const st = this.profile.style, k = this.skill;
    J.passing = this.mates ? k.pass + (this.callKind === 'pass' ? 0.5 : 0) : 0;
    if (st === 'passer' && this.mates) {          // is somebody well placed?
      let ok = false; for (let i = 0; i < J.nm; i++) { const m = J.mates[i]; if (m.y * f > Math.max(-1500, b.py * f - 2200) && Math.abs(m.x) < 2600) ok = true; }
      J.unselfish = ok ? K.unselfish : 0; if (ok) J.passing += K.passMore;
    } else J.unselfish = 0;
     J.keeping = st === 'dribbler' ? K.keepLove : 0; J.aimErr = k.aim * 0.3;
    if (this.human && J.nm) {                     // a person likes to get the ball too
      const h = this.human, open = h.py * f > Math.max(-1000, b.py * f - 1800) && this.foeDist(w, h) > 900;
      if (open) { J.passing += K.humPass * clamp((k.level - 2) / 3, 0, 1); J.unselfish = Math.max(J.unselfish, K.humUnselfish); }
    }
    // how strictly it plays its role
    if (w.tick >= this.lazyTill) { this.lazyTill = w.tick + 300; this.lazy = this.rng.next() < (1 - k.rotate) * 0.7 * (this.human ? K.humLazy : 1) ? 1 : 0; }
    this.rank = ahead;
    if (this.mates && ahead > 0) {
      if (this.lazy) this.rank = 0;
      else if (st === 'chaser') this.rank = Math.max(0, ahead - 1 + (this.rng.next() < 0.3 ? 1 : 0));
    }
    // one keeper per team stays home; it comes out for balls near its goal
    stylesOf(w).set(c.id, st);
    if (st === 'keeper' && this.mates && this.callKind !== 'yours' && !w.cars.some((o) => o !== c && o.team === c.team && o.id < c.id && stylesOf(w).get(o.id) === 'keeper')) {
      const own = this.path.py[this.path.at(w.tick + 60)] * f < -2000;
      if (ahead > 0 || (!own && this.myT > 0.8)) this.rank = Math.max(1, this.mates);
    }
    if (this.callKind === 'defend' || (this.callKind === 'mine' && this.mates)) this.rank = Math.max(this.rank, 1);
  }

  private decide(w: World) {
    const c = this.c, k = this.skill, f0 = this.f; void f0;
    if (!k) return;
    this.look(w);
    const f = this.f, path = this.path, b = w.ball, st = this.profile.style;
    // judging the flight: a slowly changing mistake
    if (w.tick > this.errTick + 90 || w.tick < this.errTick) { this.errTick = w.tick; if (k.dodgeOdds > 0 && k.dodgeOdds < 1 && !this.jumpOn) k.dodge = this.rng.next() < k.dodgeOdds; this.ex = this.rng.gauss() * k.read; this.ey = this.rng.gauss() * k.read; this.ez = this.rng.gauss() * k.read; }
    const danger = path.goalAt >= 0 && path.goalTeam !== c.team, scoring = path.goalAt >= 0 && path.goalTeam === c.team;
    const goalT = path.goalAt >= 0 ? (path.timeOf(path.goalAt) - w.tick) / 120 : 9;
    const last = this.isLast(w);
    const i1 = path.at(w.tick + 60), byF = path.py[i1] * f;
    const deep = byF < -0.5 * w.arena.shape.hy;
    let go = this.rank === 0 || (danger && goalT < 3.5);
    if (scoring && goalT < 2.5) go = false;
    if (this.callKind === 'boost' && !danger && c.boost < 80) go = false;
    // close to the ball the plan stands, unless the ball does something new
    if (go && this.hasShot && this.mode === 'shoot' && this.shot.scoop && this.debug.state === 'scoop' && !danger && this.foeT > 0.35) { busyOf(w).set(c.id, w.tick + 40); return; }
    if (go && this.hasShot && this.mode === 'shoot' && this.shot.kind !== 'aerial' && (this.shot.kind !== 'catch' || this.foeT > 1)) {
      const S = this.shot, left = (S.tick - w.tick) / 120;
      if (left > 0 && left < 0.75 && S.born === path.born && Math.abs(approach.angle) < 0.75 && Math.abs(approach.side) < 170 && approach.late < 2450) { busyOf(w).set(c.id, w.tick + 40); return; }
    }
    // plenty of time: no need to spend boost on getting there
    this.spare = k.boostSense > 0.8 && !danger && this.foeT > this.myT + K.spare && c.boost < 90;
    if (go) {
      const loseCost = (last ? K.loseLast + (this.human ? K.humLose : 0) : K.loseSafe) * (1.25 - this.aggr) * (c.py * f < b.py * f - 200 ? 0.5 : K.wrong);
      const ok = this.planner.plan({ w, c, sh: this.sh, path, judge: this.judge, skill: danger ? this.saver() : k, foeT: this.foeT, nx: this.ex, ny: this.ey, nz: this.ez, aggression: this.aggr,
        last: this.hasShot ? this.shot : null, loseCost, allowAir: true, airLove: st === 'aerial' ? K.airLove : k.level > 9.4 ? K.airTop : 0, catchLove: !k.dribble || danger || deep ? -1 : st === 'dribbler' ? K.catchLove : k.level > 9.4 ? K.catchTop : 0, maxT: danger ? goalT : 4.5, noBoost: this.spare });
      const best = this.planner.best;
      let thr = lerp(K.thrLow, K.thrHigh, this.aggr);
      if (danger || (deep && (!K.deepWrong || c.py * f < byF + 100 || best.pFirst > 0.4))) thr = -9;
      if (deep && !danger && k.shadow > 0.6 && c.py * f > byF + 150 && best.result < 0 && !this.mates) thr = -K.wrongSide;
      if (k.slices === 1) thr = -9;
      if (k.level < 4 && !danger) thr -= 0.35;
      if (k.level > 1.5 && k.level < 5 && deep && !danger && best.result < -0.35 && c.py * f > byF) thr = 9;      // would only knock it towards the own goal: get behind it first
      if (ok && best.value > thr && !(best.result < -0.55 && !danger && k.level >= 2 && !deep)) {
        this.setShot(w); return;
      }
    }
    this.hasShot = false; busyOf(w).delete(c.id);
    // demolition and stealing
    if (this.maybeHunt(w)) return;
    this.mode = 'go'; this.place(w, last, danger);
    void st;
  }
  private foeDist(w: World, h: Car) { let d = 9e9; for (const o of w.cars) if (o.team !== h.team && !o.demoed) d = Math.min(d, Math.hypot(o.px - h.px, o.py - h.py)); return d; }
  // Which kinds of save come to mind for this shot. A new touch, a new chance.
  private saveSkill: Skill | null = null; private saveBorn = -1;
  private saver(): Skill {
    const k = this.skill; if (k.saveHigh >= 1 && k.saveAir >= 1) return k;
    if (!this.saveSkill || this.saveBorn !== this.path.born) {
      this.saveBorn = this.path.born; const r = this.rng.next(), s = this.saveSkill ??= { ...k };
      s.double = (k.double || k.level > 2.5) && r < k.saveHigh; s.aerial = k.aerial && r < k.saveAir;
    }
    return this.saveSkill;
  }
  private isLast(w: World) {
    const c = this.c, f = this.f;
    for (const o of w.cars) if (o !== c && o.team === c.team && !o.demoed && o.py * f < c.py * f - 200) return false;
    return true;
  }
  private setShot(w: World) {
    const c = this.c, best = this.planner.best, k = this.skill;
    best.soft = k.dribble && best.kind === 'ground' && best.pGoal < (this.profile.style === 'dribbler' ? K.softGoal : 0.1) && this.foeT > (best.tick - w.tick) / 120 + (this.profile.style === 'dribbler' ? 0.25 : 1.2) && best.by * this.f > -3000;
    this.mode = 'shoot'; this.shot.copy(best); this.hasShot = true; busyOf(w).set(c.id, w.tick + 40);
    this.debug.state = 'shoot ' + best.kind; this.debug.target = [best.bx, best.by, best.bz];
    if (best.kind === 'aerial') {
      if (!this.flyOn) { this.fly.reset(best, !c.onGround); this.flyOn = true; this.flyFrom = w.tick; }
    } else if (this.jumpOn && !this.jump.started) this.jump.retarget(best);
    void k;
  }
  private flyFrom = 0;

  // Getting out of a goal, or away from a wall it is pushing against.
  private escape(w: World): boolean {
    const c = this.c, P = this.P, o = this.out, s = w.arena.shape;
    if (w.tick < this.backTill) { o.throttle = this.backThr; o.steer = this.backSteer; this.debug.state = 'back off'; return true; }
    if (c.speed() < 70 && Math.abs(this.lastThr) > 0.5) { if (++this.slow > 50) { this.slow = 0; this.backTill = w.tick + 70; this.backThr = this.lastThr > 0 ? -1 : 1; const t = this.hasShot ? this.shot.cy - P.y : this.gy - P.y, u = this.hasShot ? this.shot.cx - P.x : this.gx - P.x; this.backSteer = wrap(Math.atan2(t, u) - P.h) > 0 ? -1 : 1; } } else this.slow = 0;
    if (this.mode === 'go' && this.why === 'save' && !this.face && Math.abs(c.py) < s.hy + 60) return false;
    if (s.goalD <= 0 || Math.abs(c.py) < s.hy - 340 || Math.abs(c.px) > s.goalW + 20) return false;
    // inside: aim for a point in front of the opening, backwards if that is quicker
    const g = Math.sign(c.py), tx = this.hasShot && this.mode === 'shoot' ? this.shot.cx : this.gx, ty = this.hasShot && this.mode === 'shoot' ? this.shot.cy : this.gy;
    if (ty * g > s.hy - 60 && Math.abs(tx) < s.goalW - 90) return false;
    if (Math.abs(c.py) < s.hy - 40) {
      // still in front of the line: only matters if the way there would run into a post
      const side = Math.sign(tx - c.px) || 1, dx = side * s.goalW - c.px; if (Math.abs(tx) < s.goalW - 60 || Math.sign(tx) !== side) return false;
      if ((c.py + ((ty - c.py) * dx) / (tx - c.px)) * g < s.hy - 300 && Math.cos(P.h) * side > -0.2) return false;
    }
    const x = clamp(lerp(c.px, tx, 0.35), -s.goalW + 230, s.goalW - 230), y = g * (s.hy - 640), dir = Math.atan2(y - c.py, x - c.px), a = wrap(dir - P.h);
    if (Math.abs(a) > 1.75 && P.v < 400) { const e = wrap(dir + Math.PI - P.h); o.throttle = -1; o.steer = clamp(-e * 2.5, -1, 1); }
    else { steerAngle(P, a, o, 9); speedTo(P.v, 1300, o, false); }
    this.debug.state = 'leave goal';
    return true;
  }
  private backTill = -1; private backSteer = 0; private lastThr = 0; private backThr = -1;

  // ---------------------------------------------------------------- dribbling
  private carryOn = false; private carryFrom = 0; private wobble = 0;
  private runCarry(w: World): boolean {
    const c = this.c, b = w.ball, k = this.skill, o = this.out, now = w.tick, on = carrying(c, w);
    const D = Math.hypot(b.px - c.px, b.py - c.py);
    if (!c.onGround || D > 460 || (!on && now - this.carryFrom > 100 && now - this.scoopAt > 170) || (!on && b.pz < b.radius + 25 && now - this.scoopAt > 12)) { this.carryOn = false; this.hasShot = false; this.next = now; return false; }
    if (on) this.carryFrom = Math.max(this.carryFrom, now - 60);
    if (now % 6 === 0 || !this.judge.nf) this.look(w);
    busyOf(w).set(c.id, now + 20);
    const G = this.judge.goal, gy = G.y, gx = clamp(b.px * 0.4, -500, 500), toGoal = Math.abs(gy - b.py);
    // how soon will someone be on top of us?
    let press = 9;
    for (const q of w.cars) if (q.team !== c.team && !q.demoed) { const ex = b.px - q.px, ey = b.py - q.py, L = Math.hypot(ex, ey) || 1, close = ((q.vx - c.vx) * ex + (q.vy - c.vy) * ey) / L; press = Math.min(press, L < 350 ? 0 : close > 100 ? (L - 200) / close : 9); }
    this.pace = c.boost > 5 ? (press < 1.5 ? 1700 : 1550) : 1400;
    if (on && (press < 0.75 || toGoal < 2300)) {
      const J = this.jump, S = this.shot;
      if (!J.flick || !this.flicking) { S.kind = 'jump'; S.tick = now + 60; S.bx = b.px; S.by = b.py; S.bz = b.pz; J.reset(S, this.rng, k); J.flick = true; this.flicking = true; }
      J.gx = gx; J.gy = gy; J.pace = this.pace; J.shot.tick = now + 60;
      if (J.p.at < 1e8 && J.p.at <= now && J.ready && J.score > (press < 0.75 ? -0.3 : 0.75)) { J.started = true; J.p.at = now; J.p.dir += this.rng.gauss() * k.aim; this.jumpOn = true; this.carryOn = false; this.flicking = false; J.act(c, now, w, o, J.p, false); this.debug.state = 'flick'; return true; }
      if (J.p.at <= now) { J.score = -99; J.p.at = 1e9; J.ready = false; }
      J.tune(c, w, this.sh, this.judge, this.rng, k, k.level >= 8.5 ? 2 : 1, false);
    } else this.flicking = false;
    if (now % 40 === 0) this.wobble = this.rng.gauss() * (10 - k.level) * 0.05;
    carry(c, w, gx, gy, this.pace, o); o.steer = clamp(o.steer + this.wobble, -1, 1);
    this.debug.state = on ? 'dribble' : 'catch'; this.debug.target = [gx, gy, 91];
    return true;
  }
  private scoopAt = -999; private flicking = false; private pace = 1400;

  // ---------------------------------------------------------------- shooting
  private followShot(w: World) {
    const c = this.c, S = this.shot, o = this.out, k = this.skill, left = (S.tick - w.tick) / 120;
    if (S.scoop) {                              // the last stretch of a scoop: dead centre, at the right speed
      const b = w.ball, P = this.P, ch = Math.cos(P.h), sh = Math.sin(P.h), dx = b.px - P.x, dy = b.py - P.y, fw = dx * ch + dy * sh, va = b.vx * ch + b.vy * sh;
      if (w.tick - c.lastTouch < 4) { this.carryOn = true; this.carryFrom = this.scoopAt = w.tick; this.runCarry(w); return; }
      if (fw > 100 && fw < 750 && Math.abs(-dx * sh + dy * ch) < 260 && b.pz < b.radius + 30 && left > -0.5) {
        const t = clamp((fw - 155) / Math.max(200, P.v - va), 0, 1.2), x = b.px + b.vx * t, y = b.py + b.vy * t; steerAngle(P, wrap(Math.atan2(y - P.y, x - P.x) - P.h), o, 14); speedTo(P.v, clamp(va + 760, 300, 1450), o, true); this.debug.state = 'scoop'; return;
      }
    }
    if (left < -0.1) { this.hasShot = false; this.next = 0; this.drive(w); return; }
    if (S.kind === 'catch' && !S.scoop && left < 0.7 && Math.hypot(w.ball.px - c.px, w.ball.py - c.py) < 420 && Math.abs(approach.angle) < 0.8) { this.carryOn = true; this.carryFrom = w.tick; this.runCarry(w); return; }
    driveShot(c, S, w.tick, w, o, this.mayBoost(S), k.slide);
    if (left > K.viaMin && k.boostSense > 0.5 && c.boost < 80 && !this.P.side && !S.side) this.viaPad(w, S, left);
    this.debug.state = 'shoot ' + S.kind; this.debug.target = [S.bx, S.by, S.bz];
    if (approach.late < 700 && left > 0.8 && k.level < 3) o.throttle = Math.min(o.throttle, 0.8);
    if (k.level < 5 && this.P.v > k.topSpeed) { o.boost = false; if (o.throttle > 0) o.throttle = 0.02; }
    // time to think about the jump?
    const tj = S.kind === 'ground' ? 0.24 : S.kind === 'wall' || S.kind === 'catch' ? -1 : this.sh.jumps.time(Math.max(0, S.bz - 55), S.kind === 'double') + 0.17;
    if (left < tj && k.jump && c.uz > 0.85 && Math.abs(approach.angle) < 0.7 && (S.kind !== 'ground' || k.dodge)) {
      this.jump.reset(S, this.rng, k); this.jumpOn = true; this.runJump(w);
    } else if (left > 1.6 && approach.len > 2900 && k.travelFlip) { const a = wrap(Math.atan2(S.cy - this.P.y, S.cx - this.P.x) - this.P.h); this.maybeFlip(w, approach.late, approach.len, a); }
  }
  private mayBoost(S: Shot) {
    const k = this.skill;
    if (k.boostSense <= 0) return this.rng.next() < 0.0;
    if (this.P.v > 2290 || (this.spare && S.pGoal < 0.3)) return false;
    return S.pFirst > 0.02 || this.aggr > 0.8;
  }
  // On the way to a shot with time in hand: run over a pad that is nearly in line.
  private viaPad(w: World, S: Shot, left: number) {
    const P = this.P, ch = Math.cos(P.h), sh = Math.sin(P.h), v = Math.max(P.v, 900), x = S.cx - Math.cos(S.h) * 250, y = S.cy - Math.sin(S.h) * 250, base = Math.hypot(x - P.x, y - P.y);
    if (Math.abs(approach.angle) > 1.2 && base < 1200) return;
    let best = K.viaPad, bx = 0, by = 0;
    for (const p of w.pads) {
      const dx = p.x - P.x, dy = p.y - P.y, f = dx * ch + dy * sh, s = -dx * sh + dy * ch, r = p.big ? 150 : 100; if (f < 60 || f > 1700 || p.cd > f / v || w.rules.unlimitedBoost) continue;
      const off = Math.max(0, Math.abs(s) - r); if (off > f * 0.42) continue;
      const d = Math.hypot(dx, dy), e = Math.hypot(x - p.x, y - p.y), more = d + e - base; if (more > (p.big ? 700 : 260)) continue;
      const turn = Math.abs(wrap(Math.atan2(y - p.y, x - p.x) - Math.atan2(dy, dx))); if (turn > 1) continue;
      if ((d + e + 250 + turn * 150) / left > Math.max(Math.min(1400, v + 300), v) * 0.93) continue;
      const g = (p.big ? 400 : 160) - more - off * 0.3 - f * 0.05; if (g > best) { best = g; const q = Math.min(Math.abs(s), r * 0.7) * Math.sign(s); bx = p.x + sh * q; by = p.y - ch * q; }
    }
    if (best > K.viaPad) steerAngle(P, wrap(Math.atan2(by - P.y, bx - P.x) - P.h), this.out, 10);
  }
  private acc = 0; private spare = false;
  private runJump(w: World): boolean {
    const J = this.jump, c = this.c, k = this.skill, now = w.tick, o = this.out;
    if (!J.started) {
      if (now >= this.next) { this.decide(w); this.next = now + k.planEvery; if (!this.hasShot || this.flyOn || this.move) { this.jumpOn = false; return false; } }
      if (!c.onGround || now > J.shot.tick + 6) { this.jumpOn = false; this.hasShot = false; this.next = 0; return false; }
      this.acc += k.tries; const n = Math.floor(this.acc); this.acc -= n;
      this.duel(w);
      if (J.tries > 3 && now % 6 === 0) J.recheck(c, w, this.sh, this.judge, k.slide);
      else if (n > 0) J.tune(c, w, this.sh, this.judge, this.rng, k, Math.min(2, n), k.slide);
      const at = J.p.at + Math.max(-6, this.lateBy());
      if (J.p.at < 1e8 && now >= at && J.ready && J.score > -1.2) { J.started = true; J.p.at = now; J.p.dir += this.jumpErr(); if (J.p.dodge > 0) J.p.dodge = Math.max(J.p.hold + 2, J.p.dodge + Math.round(this.rng.gauss() * k.timing * 0.6)); }
    } else {
      const n = now - J.p.at; this.duel(w);
      if (k.airTune && n > 4 && !c.flipped && n % (k.level >= 8 ? 2 : 4) === 0) { J.score -= 0.01; J.tune(c, w, this.sh, this.judge, this.rng, k, 1, false); }
      else if (k.airTune && n % 8 === 7 && !c.flipped) J.recheck(c, w, this.sh, this.judge, false);
      if (n > 200 || (n > 12 && c.onGround) || (c.lastTouch > J.p.at + (J.flick ? J.p.dodge : 0) && now - c.lastTouch > 6) || (now > J.shot.tick + 30 && !c.flipping) || (c.flipped && c.flipTime > 0.7)) {
        this.jumpOn = false; this.hasShot = false; this.next = 0; this.sh.box.rival = null; return false;
      }
    }
    this.sh.box.rival = null;
    if (J.started) J.act(c, now, w, o, J.p, k.slide);
    else { const at = J.p.at; if (at <= now) J.p.at = now + 1; J.act(c, now, w, o, J.p, k.slide); J.p.at = at; }
    this.debug.state = J.started ? 'jump' : 'line up'; this.debug.target = [J.shot.bx, J.shot.by, J.shot.bz];
    if (!J.started) { if (k.level < 5 && this.P.v > k.topSpeed) o.boost = false; this.finish(); }
    return true;
  }
  // Two cars reach the ball together: try the jumps in the head with the other car in the picture, so the nose is still on the ball when it arrives.
  private duel(w: World) {
    const q = this.foeCar, S = this.jump.shot, left = (S.tick - w.tick) / 120; this.sh.box.rival = null;
    if (K.duel <= 0 || !q || q.demoed || this.judge.deep <= 0 || w.rules.items || left > 0.6) return;
    const b = w.ball, D = Math.hypot(b.px - q.px, b.py - q.py, b.pz - q.pz), close = ((q.vx - b.vx) * (b.px - q.px) + (q.vy - b.vy) * (b.py - q.py)) / (D || 1);
    if (D < 260 || (close > 200 && (D - 170) / close < left + K.duel)) this.sh.box.rival = q;
  }
  private lateBy() { return Math.round(this.jumpT()); }
  private jumpT() { const e = (this.jump as unknown as { errAt: number }).errAt; return this.profile.weakness === 'jumpsEarly' ? -Math.abs(e) - 4 : e; }
  private jumpErr() {
    let e = (this.jump as unknown as { errDir: number }).errDir;
    if (this.profile.weakness === 'weakLeft') { const s = this.shot, side = (s.bx - this.c.px) * this.c.ry * 0 + (s.bx - this.c.px) * this.c.rx + (s.by - this.c.py) * this.c.ry; if (side < -20) e = e * 2.5 + 0.25; }
    if (this.profile.weakness === 'panicsUnderPressure' && this.foeT < 0.8) e *= 3;
    return e;
  }
  private runAerial(w: World): boolean {
    const F = this.fly, c = this.c, k = this.skill, now = w.tick, o = this.out;
    if (!F.started) {
      F.shot.tick = this.shot.tick;
      if (F.score > -98 && now % 4 === 0) F.recheck(c, w, this.sh, this.judge);
      F.tune(c, w, this.sh, this.judge, this.rng, 1, k.fastAerial);
      const wait = now - this.flyFrom;
      if (F.ready && (F.score > -0.1 || wait > 10) && F.score > -0.9 && wait >= (k.level >= 8 ? 5 : 10)) { F.started = true; F.start = now; const e = k.aim * 90; F.p.ox += this.rng.gauss() * e; F.p.oy += this.rng.gauss() * e; F.p.oz += this.rng.gauss() * e; }
      else if (wait > 24 || !c.onGround) { this.flyOn = false; this.hasShot = false; this.next = now + 1; this.noAir = now + 30; return false; }
      else { if (c.uz > 0.7) driveStraight(this.P, F.shot, o); else { o.throttle = 1; o.steer = 0; } this.debug.state = 'aerial?'; return true; }
    }
    const n = now - F.start;
    if (n < 1000 && n > 30 && c.onGround) { this.endFly(); return false; }
    if ((c.lastTouch > now - 60 && now - c.lastTouch > 4 && c.lastTouch > F.start) || now > F.shot.tick + F.p.late + 10) { this.endFly(); return false; }
    if (n > 30 && n % 6 === 0 && k.airTune) {
      const p = this.path, i = p.at(F.shot.tick);
      const d = Math.hypot(p.px[i] - F.shot.bx, p.py[i] - F.shot.by, p.pz[i] - F.shot.bz);
      if (d > 45) { F.shot.bx = p.px[i]; F.shot.by = p.py[i]; F.shot.bz = p.pz[i]; F.score = -99; }
      if (k.level >= 7) { F.recheck(c, w, this.sh, this.judge); F.tune(c, w, this.sh, this.judge, this.rng, k.level >= 9 ? 2 : 1, k.fastAerial); }
      if (!F.ready && F.score < -3 && n > 60) { this.endFly(); return false; }
    }
    F.act(c, now, w, o, F.p, F.start);
    this.debug.state = 'aerial'; this.debug.target = [F.shot.bx, F.shot.by, F.shot.bz];
    return true;
  }
  private noAir = 0;
  private endFly() { this.flyOn = false; this.hasShot = false; this.next = 0; }

  // ---------------------------------------------------------------- everything else
  // Where to be when someone else has the ball, or it can't be reached yet.
  private place(w: World, last: boolean, danger: boolean) {
    const c = this.c, f = this.f, p = this.path, J = this.judge, k = this.skill, hy = w.arena.shape.hy, hx = w.arena.shape.hx;
    const i = p.at(w.tick + 84), bx = p.px[i], by = p.py[i] * f, own = J.own, st = this.profile.style;
    let x: number, y: number, fast = 0.6; this.face = 1; this.why = 'support';
    const S = hy / 5120, ring = own.kind === 'ring', keep = ring ? own.y * f + 420 : -hy + 280;       // S: pitch size compared with the standard one
    if (danger) {                                           // get to where it will cross the line
      const g = p.goalAt; x = clamp(p.px[g], -J.own.w + 100, J.own.w - 100); y = ring ? keep : keep - 150; fast = 1; this.why = 'save'; this.back = false;
      if (K.saveAt && !ring && k.shadow > 0.15 && this.savePoint(w, g)) { this.gx = this.sx; this.gy = this.sy; this.fast = 1; this.face = 0; this.debug.state = 'save'; this.debug.target = [this.gx, this.gy, 91]; return; }
    } else if (this.rank === 0 || (last && this.mates === 0)) {
      if (k.level < 2.6 && !danger && !(k.level > 1.5 && by < -1200 && c.py * f > by - 150)) { x = p.px[p.at(w.tick + 50)]; y = p.py[p.at(w.tick + 50)] * f - 60; fast = 1; this.face = 0; this.why = 'chase'; }
      else if (k.shadow > 0.2 || last) {
        // shadow: stay between the ball and our goal, close enough to matter
        const gap = clamp(K.gap + (1 - this.aggr) * K.gapCare + (by + hy) * (st === 'keeper' ? 0.45 : 0.12), 700, st === 'keeper' ? 6000 : 3200) * S, ox = own.x - bx, oy = -hy - by, L = Math.hypot(ox, oy) || 1;
        x = bx + (ox / L) * gap; y = Math.max(keep, by + (oy / L) * gap); fast = 1; this.why = 'shadow';
      } else { x = bx * 0.8; y = by - 700; this.why = 'follow'; fast = 1; }
    } else if (this.rank === 1 && !(last && this.mates > 1) && !(st === 'keeper')) {
      const gap = (by > 1500 * S ? 2300 : 2600) * S; y = by - gap; x = by > 1200 ? -bx * 0.25 : bx * 0.35;
      if (last) y -= 700;
      if (by > -500 && this.fed(w)) { y = by > 1000 * S ? Math.min(by - 700 * S, hy * 0.6) : by - 1400 * S; x = -Math.sign(bx) * Math.min(700, Math.abs(bx) * 0.35); this.why = 'wait for pass'; }
      if (this.callKind === 'pass' && by > 0) y = by - 1300;
    } else { y = by - 4300 * S; x = bx * 0.25; this.why = 'cover'; if (st === 'keeper') { y = Math.min(y, -hy + 420 + Math.max(0, by) * 0.12); x = clamp(bx * 0.18, -520, 520); this.why = 'in goal'; } }
    if (this.callKind === 'defend') { y = Math.min(y, by - 3500 * S); x = bx * 0.2; this.why = 'defend'; }
    // while a teammate challenges in our half, wait at the far post: the whole goal is in view from there
    if (K.backPost && !danger && this.rank > 0 && k.rotate > 0.7 && by < -1200 * S && !ring && st !== 'keeper' && this.why !== 'boost') { const q = clamp((-1200 * S - by) / (1500 * S), 0, 1); x = lerp(x, -Math.sign(bx) * clamp(Math.abs(bx) * 0.3, 150, 620), q); if (y < keep) { y = keep; } }
    else if (danger) y = Math.max(y, ring ? y : keep - 60);
    else if (y < keep) { y = keep; x = clamp(x, -650, 650); if (this.profile.weakness === 'nearPostGap') x = -Math.sign(bx) * 600; else x = clamp(bx * 0.2, -500, 500); }
    x = clamp(x, -hx + 500, hx - 500); y = clamp(y, -hy + 200, hy - 700);
    // on the wrong side of the ball: hurry back, round the side the ball isn't on
    const me = c.py * f;
    if (me > by - 300 && y < me - 400) { fast = 1; if (!danger && Math.abs(c.px - bx) < 700 && me > by && me < by + 1800) x += (c.px >= bx ? 1 : -1) * 500; }
    if (Math.hypot(x - c.px, y - me) > 2600) fast = 1;
    this.gx = x; this.gy = y * f; this.fast = fast;
    this.pads(w, danger);
    this.debug.state = this.why; this.debug.target = [this.gx, this.gy, 20];
  }
  // Where on its way into our goal can the ball be met with the most time to spare, forwards or in reverse?
  private back = false; private sx = 0; private sy = 0;
  private savePoint(w: World, g: number): boolean {
    const p = this.path, P = this.P, c = this.c, f = this.f, s = w.arena.shape, now = w.tick; let best = -9; const top = this.skill.jump ? 400 : 200, ch = Math.cos(P.h), sh = Math.sin(P.h);
    if (P.side || !c.onGround) return false;
    for (let i = p.at(now + 10); i <= g; i += 2) {
      const t = (p.timeOf(i) - now) / 120, k = Math.max(0, t - 0.2); if (p.pz[i] + this.ez * k * 0.6 > top) continue;
      const x = p.px[i] + this.ex * k, y = Math.max(-s.hy + 60, p.py[i] * f - 70) * f, dx = x - P.x, dy = y - P.y, D = Math.hypot(dx, dy), ahead = dx * ch + dy * sh, side = Math.abs(-dx * sh + dy * ch);
      let need = driveTime(this.route, this.sh.travel, P, x, y, c.boost, 60), back = false;
      if (D < 90) need = 0;
      else if (ahead < 0 && side < -ahead * 0.9 && D < 1300) { const r = Math.max(0, P.v) / 3500 + (D - 60) / 900 + 0.15 + (side / D) * 0.3; if (r < need) { need = r; back = true; } }
      const m = Math.min(0.35, t - need) - t * 0.03; if (m > best) { best = m; this.sx = x; this.sy = y; this.back = back; }
    }
    return best > -9;
  }
  // Is a teammate who likes to pass on the ball?
  private fed(w: World) {
    const m = stylesOf(w); if (this.callKind === 'defend') return false;
    for (const o of w.cars) if (o !== this.c && o.team === this.c.team && !o.demoed && m.get(o.id) === 'passer' && (busyOf(w).get(o.id) ?? -1) > w.tick) return true;
    return false;
  }
  // Pick up boost on the way, or go for a big one when there is time.
  private pads(w: World, danger: boolean) {
    const c = this.c, k = this.skill, P = this.P, st = this.profile.style;
    if (danger || !w.pads.length || c.boost > 92 || w.rules.unlimitedBoost) return;
    if (k.level < 2.5) return;
    // the ball comes at our goal and nobody else is there: only what lies on the way
    const threat = K.threat && this.rank === 0 && k.shadow > 0.3 && st !== 'thief' && this.callKind !== 'boost' && w.ball.vy * this.f < -350 && w.ball.py * this.f < 2600;
    let want = ((100 - c.boost) / 100) * lerp(0.5, 1.25, k.boostSense) + (c.boost < 30 ? K.padLow * k.boostSense * (1 - c.boost / 30) : 0);
    let calm = 1; if (this.callKind === 'boost') want *= 4;
    if (this.profile.weakness === 'boostHungry') want *= 2.2;
    if (st === 'aerial' || st === 'demo') want *= 1.5;                          // both live on boost
    if (this.rank === 0 && this.why === 'shadow') { calm = this.foeT > 1.6 ? K.padFree : w.ball.py * this.f > 0 && this.foeT > K.padAway ? K.padFree : K.padShadow; }
    const hold = this.rank === 0 && c.boost > 45 && w.ball.py * this.f < 300 && this.foeT < 1.8 && st !== 'thief' && this.callKind !== 'boost' && this.profile.weakness !== 'boostHungry';      // enough in the tank: stay in the way
    const f = this.f, base = driveTime(this.route, this.sh.travel, P, this.gx, this.gy, 0, 60);
    let best = 0, bx = 0, by = 0;
    for (const p of w.pads) {
      const d = Math.hypot(p.x - P.x, p.y - P.y);
      if (d > (p.big ? 5000 : 1800) || (hold && p.big) || p.cd > d / 1500) continue;
      const t = driveTime(this.route, this.sh.travel, P, p.x, p.y, 0, p.big ? 120 : 80), then = Math.hypot(p.x - this.gx, p.y - this.gy) / 1410 + (threat ? K.padTurn : 0.1) * Math.max(0, Math.abs(wrap(Math.atan2(this.gy - p.y, this.gx - p.x) - Math.atan2(p.y - P.y, p.x - P.x))) - 0.3);
      let gain = want * (p.big ? 1.5 * calm : 0.24 * Math.max(calm, K.padSmall));
      if (st === 'thief' && p.big && p.y * f > -200) gain = gain * 2 + (this.rank > 0 || this.foeT > 1.8 ? 1.2 : 0.2);
      if (p.y * f > w.ball.py * f + 600 && st !== 'thief') gain *= 0.4;
      const v = (threat ? Math.min(gain, 0.12) : gain) - Math.max(0, t + then - base);
      if (v > best) { best = v; bx = p.x; by = p.y; }
    }
    if (best > 0) { this.gx = bx; this.gy = by; this.why = 'boost'; this.fast = Math.max(this.fast, 0.9); this.face = 0; }
  }
  // Standing in front of the goal with a high shot coming: jump into its way.
  private blockAt = -1; private blockErr = 0;
  private block(w: World): boolean {
    const c = this.c, b = w.ball, vy = b.vy - c.vy * 0.5, t = (c.py - b.py) / (vy || 1);
    if (!this.skill.jump || !c.onGround || c.uz < 0.95 || b.vy * this.f > -300 || t < 0 || t > 0.6) return false;
    if (w.tick > this.blockAt + 200 || w.tick < this.blockAt) { this.blockAt = w.tick; this.blockErr = this.rng.gauss() * this.skill.timing / 120; }
    const x = b.px + b.vx * t, z = b.pz + b.vz * t - 0.5 * w.rules.gravity * t * t; if (z < 175 || z > 450 || Math.abs(x - c.px - c.vx * t * 0.7) > (this.skill.dodge ? 420 : 230)) return false;
    if (t + this.blockErr > this.sh.jumps.time(Math.max(20, z - 110), false) + 0.04) return false;
    this.move = new Hop(z > 260 ? 24 : 10, this.skill.dodge); return this.move.step(c, w, this.out), true;
  }
  // Drive to a spot and settle there facing the ball.
  private drive(w: World) {
    const c = this.c, P = this.P, o = this.out, k = this.skill, b = w.ball;
    if (this.mode === 'hunt') { this.hunt(w); return; }
    if (this.why === 'save' && this.block(w)) return;
    if (this.why === 'save' && !this.face) {
      const dx = this.gx - P.x, dy = this.gy - P.y, D = Math.hypot(dx, dy);
      if (D < 60) { speedTo(P.v, 0, o, false); return; }
      if (this.back) { const e = wrap(Math.atan2(dy, dx) + Math.PI - P.h); if (Math.abs(e) < 1.3) { o.throttle = P.v < 0 && D < (P.v * P.v) / 6000 + 70 ? 1 : -1; o.steer = P.v > 0 ? 0 : clamp(-e * 2.5, -1, 1); return; } }
    }
    const dx = this.gx - P.x, dy = this.gy - P.y, D = Math.hypot(dx, dy), v = P.v;
    if (D < 380 && this.face) {
      // hold the spot, nose towards the play
      const a = wrap(Math.atan2(b.py - P.y, b.px - P.x) - P.h);
      if (Math.abs(a) > 0.35) { steerAngle(P, a, o); speedTo(v, 520, o, false); }
      else { steerAngle(P, a, o); speedTo(v, D > 200 ? 300 : 120, o, false); }
      return;
    }
    // a short way back: reverse, keep the eyes on the ball
    if (this.face && D < 1300 && v < (this.why === 'save' ? 1000 : 500) && c.uz > 0.95 && !P.side) {
      const e = wrap(Math.atan2(dy, dx) + Math.PI - P.h), look = wrap(Math.atan2(b.py - P.y, b.px - P.x) - P.h);
      if (Math.abs(e) < 1.15 && (this.why === 'save' || Math.abs(look) < 1.7)) { o.throttle = D < 60 && v < 100 ? 0 : -1; o.steer = v > 0 ? 0 : clamp(-e * 2.5, -1, 1); return; }
    }
    const r = this.route, slow = clamp(v, 500, 1300), sh = w.arena.shape; r.bx = P.side ? 1e9 : sh.hx - 130; r.by = P.side ? 1e9 : sh.hy - 130;
    r.toPoint(P.x, P.y, P.h, turnRadius(slow) * 1.08, this.gx, this.gy);
    r.ahead(P.x, P.y, P.h, Math.max(100, Math.abs(v) * 0.2));
    const ang = wrap(Math.atan2(dy, dx) - P.h), a = r.len < 1e8 ? wrap(Math.atan2(r.ly - P.y, r.lx - P.x) - P.h) : ang;
    // turn round
    if (Math.abs(ang) > 2.1 && D > 900 && k.halfFlip && c.uz > 0.95 && w.tick > this.noFlip && this.profile.weakness !== 'slowTurnaround') {
      if (v < 1500 && D > 1500) { o.throttle = -1; o.steer = 0; if (v < -240) { this.move = new HalfFlip(this.gx, this.gy); this.noFlip = w.tick + 200; } return; }
    }
    steerAngle(P, a, o, 10);
    let want = this.fast >= 1 ? 2300 : this.fast * 2300;
    const run = K.match * Math.max(0, -b.vy * this.f); if (this.face) want = Math.min(want, 350 + D * 1.3 + run);          // keep up with a ball on its way to our goal
    if (k.level < 5) want = Math.min(want, k.topSpeed);
    if (Math.abs(ang) > 1 && D < 700) want = Math.min(want, 900);
    const boost = k.boostSense > 0.3 && this.fast >= 1 && Math.abs(ang) < 0.3 && (D > 1500 || (D > 500 && run > v)) && c.boost > (this.why === 'boost' ? 0 : 25);
    speedTo(v, want, o, boost);
    if (Math.abs(ang) > 2.2 && v > 1250 && D > 600) { o.throttle = -1; o.boost = false; }          // brake into a sharp turn
    if (k.travelFlip && D > 2300 && want > 1600) this.maybeFlip(w, want, D + 500, ang);
  }
  // Only for long ways: the car can't steer until it lands. room: distance left. a: angle to the target.
  private maybeFlip(w: World, want: number, room: number, a: number) {
    const c = this.c, k = this.skill, v = this.P.v, A = Math.abs(a);
    if (A > 0.26 || w.tick < this.noFlip || c.uz < 0.98 || !c.onGround || v < 950 || v > 1950 || want < v + 150) return;
    if (Math.abs(this.P.w) > 0.6 || this.out.steer > 0.5 || this.out.steer < -0.5) return;
    // a speed flip drifts to one side, so flip towards the side the target is on
    if (k.speedFlip && c.boost > 25) { if (room < 3700) return; this.move = new SpeedFlip(a >= 0 ? 1 : -1, 0.45); }
    else if (A > 0.12) return;
    else if (c.boost < 25 || k.level < 6) this.move = new Flip(0, false);
    else return;
    this.noFlip = w.tick + (k.level < 5 ? 420 : 200);
  }

  // ---------------------------------------------------------------- demolitions
  private prey: Car | null = null; private huntEnd = 0; private huntNext = 0;
  // Where an opponent will be after t seconds, turning as it does now.
  private ahead(p: Car, t: number) {
    const a = clamp(p.onGround ? p.wz * t * 0.5 : 0, -1.2, 1.2), ca = Math.cos(a), sa = Math.sin(a), k = Math.abs(p.wz) > 1.5 ? 0.8 : 0.95, s = this.w.arena.shape;
    this.hx = clamp(p.px + (p.vx * ca - p.vy * sa) * t * k, -s.hx + 60, s.hx - 60); this.hy = clamp(p.py + (p.vx * sa + p.vy * ca) * t * k, -s.hy + 60, s.hy - 60);
  }
  private hx = 0; private hy = 0;
  private maybeHunt(w: World): boolean {
    const c = this.c, k = this.skill, f = this.f, b = w.ball;
    if (this.profile.style !== 'demo' || w.rules.demos === 'off') return false;
    const free = this.mates ? !this.isLast(w) || b.py * f > 1500 : b.py * f > -500 && b.vy * f > -300;        // someone else minds the goal, or the ball is far from it
    if (this.mode === 'hunt' && this.prey && !this.prey.demoed && w.tick < this.huntEnd && free) return true;
    if (this.mode === 'hunt') { this.huntNext = w.tick + K.huntRest; this.mode = 'go'; }
    if (!free || w.tick < this.huntNext || c.boost < 14 || !c.onGround || c.uz < 0.9) return false;
    let best = this.mates ? K.huntT : 1.7, prey: Car | null = null;
    for (const o of w.cars) if (o.team !== c.team && !o.demoed && o.pz < 100) {
      this.ahead(o, 0.8);
      const t = driveTime(this.route, this.sh.travel, this.P, this.hx, this.hy, c.boost, 100) + (this.P.v < 1200 && c.boost < 30 ? 0.7 : 0) - (o === this.foeCar ? 0.3 : 0);
      if (t < best) { best = t; prey = o; }
    }
    if (!prey) return false;
    this.prey = prey; this.huntEnd = w.tick + 200 + k.level * 12; this.mode = 'hunt'; this.debug.state = 'hunt';
    return true;
  }
  private hunt(w: World) {
    const p = this.prey!, P = this.P, o = this.out, D = Math.hypot(p.px - P.x, p.py - P.y), v = Math.max(1100, P.v + 150);
    let t = D / v; for (let i = 0; i < 3; i++) { this.ahead(p, Math.min(t, 1.5)); t = Math.max(0, Math.hypot(this.hx - P.x, this.hy - P.y) - 120) / v; }
    const a = wrap(Math.atan2(this.hy - P.y, this.hx - P.x) - P.h); steerAngle(P, a, o, 9);
    speedTo(P.v, 2300, o, Math.abs(a) < 0.5); this.debug.state = 'hunt'; this.debug.target = [this.hx, this.hy, 20];
    if (D > 2600 && this.skill.travelFlip) this.maybeFlip(w, 2300, D + 900, a);
    if (p.demoed || (Math.abs(a) > 1.9 && D < 900) || p.pz > 250) { this.huntEnd = 0; this.next = 0; }
  }

  // ---------------------------------------------------------------- kickoff
  private kickoffTime(w: World) { const b = w.ball; return b.vx === 0 && b.vy === 0 && Math.abs(b.px) < 1 && Math.abs(b.py) < 1 && b.pz < b.radius + 30; }
  private kickoff(w: World) {
    const c = this.c, k = this.skill, o = this.out, P = this.P, rng = this.rng;
    if (!this.kicked) {
      this.kicked = true; this.kickSide = rng.next() < 0.5 ? -1 : 1; this.kickWait = w.tick + Math.round((this.profile.weakness === 'sleepyKickoff' ? 45 : 0) + rng.next() * k.react * 0.8);
      this.move = null; this.hasShot = this.jumpOn = this.flyOn = this.carryOn = false; this.look(w);
      let d0 = Math.hypot(c.px, c.py), order = 0;
      for (const m of w.cars) if (m !== c && m.team === c.team) { const d = Math.hypot(m.px, m.py); if (d < d0 - 5 || (Math.abs(d - d0) <= 5 && (this.humans.includes(m.id) || (!this.humans.includes(c.id) && (m.px - c.px) * this.f < 0)))) order++; }
      this.kickPlan = 1 + order;
    }
    this.debug.state = 'kickoff'; this.debug.target = [0, 0, 91];
    if (w.tick < this.kickWait) return;
    if (this.move) { if (this.move.step(c, w, o)) this.move = null; else return; }
    if (!c.onGround) { recover(c, w, o); return; }
    const D = Math.hypot(c.px, c.py), f = this.f;
    if (this.kickPlan > 1) {
      // second man follows up, third takes boost and stays home
      if (this.kickPlan === 2 && k.level >= 4) { this.gx = c.px * 0.3; this.gy = -f * 1900; this.fast = 0.62; this.face = 1; }
      else { const s = c.px >= 0 ? 1 : -1; this.gx = s * 3072; this.gy = -f * 4096; this.fast = 1; this.face = 0; if (c.boost > 60 || Math.hypot(this.gx - c.px, this.gy - c.py) < 200) { this.gx = 0; this.gy = -f * 4000; this.face = 1; } }
      this.why = 'kickoff'; this.drive(w); return;
    }
    // straight at it, a touch off centre so it spills to one side
    const top = k.level > 9.4, aim = this.kickSide * (top ? K.kaim : k.speedFlip ? K.kaim9 : lerp(60, 22, k.level / 10)), hx = -c.py / D, hy = c.px / D;
    let tx = hx * aim, ty = hy * aim;
    if (D > 2600 && k.level >= 4 && Math.abs(c.px) < 400) { const s = c.px >= 0 ? 1 : -1; tx = s * 60; ty = -f * 2816; if (Math.abs(c.py) < 2950) { tx = hx * aim; ty = hy * aim; } }
    const a = wrap(Math.atan2(ty - P.y, tx - P.x) - P.h); steerAngle(P, a, o, 8);
    o.throttle = 1; o.boost = k.level >= 2 && Math.abs(a) < 0.5 && P.v < 2290;
    if (k.level < 2) o.throttle = 1;
    if (k.speedFlip && P.v > (top ? K.kv : 760) && P.v < 1300 && D > 2000 && Math.abs(a) < 0.1 && c.boost > 5) { this.move = new SpeedFlip(this.kickSide, top ? K.ka : 0.55); return; }
    if (k.level >= 4 && !k.speedFlip && P.v > 1000 && P.v < 1500 && D > 2300 && Math.abs(a) < 0.1) { this.move = new Flip(0, true); return; }
    // the last flip into the ball
    if (k.dodge && (D - 170) / Math.max(500, P.v) < (top ? K.kf : 0.17) && Math.abs(a) < 0.5) this.move = new Flip(clamp(a - this.kickSide * 0.08, -0.6, 0.6), false, 4);
  }
}
// Is this car on its way to that spot?
function heads(o: Car, x: number, y: number) { const dx = x - o.px, dy = y - o.py, L = Math.hypot(dx, dy) || 1; return L < 600 || (L < 4000 && (o.fx * dx + o.fy * dy) / L > 0.75 && (o.vx * dx + o.vy * dy) / L > 350); }
function driveStraight(P: Pose, S: Shot, o: Controls) { steerAngle(P, wrap(Math.atan2(S.by - P.y, S.bx - P.x) - P.h), o, 8); o.throttle = 1; }

// Which bots are on their way to the ball. Teammates can see that in play, so they share it.
const going = new WeakMap<World, Map<number, number>>();
const styles = new WeakMap<World, Map<number, Style>>();
function stylesOf(w: World) { let m = styles.get(w); if (!m) { m = new Map(); styles.set(w, m); } return m; }
function busyOf(w: World) { let m = going.get(w); if (!m) { m = new Map(); going.set(w, m); } return m; }
void STEP; void findLanding; void landPose;
