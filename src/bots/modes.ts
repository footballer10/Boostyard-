import type { Car, Controls } from '../sim/car';
import { noControls } from '../sim/car';
import type { World } from '../sim/world';
import { Bot } from './bot';
import type { BotProfile } from './types';
import { carry, carrying } from './carry';
import { Route, poseOf, speedForCurve, speedTo, steerAngle } from './drive';
import type { Pose } from './drive';
import { Flip, HalfFlip, Hop, SpeedFlip, recover } from './moves';
import type { Move } from './moves';
import { predictorFor } from './predict';
import type { Path } from './predict';
import { Rng, clamp, wrap } from './util';

// Bots for the modes that are not about goals. Same keys and physics as everyone; the level decides how late they see
// things, how well they aim, how they use boost and which tricks they know.
export function makeBot(id: number, p: BotProfile, mode: string): Bot { return mode === 'derby' ? new WreckBot(id, p) : mode === 'king' ? new KingBot(id, p) : mode === 'homing' ? new HomingBot(id, p) : new Bot(id, p); }

// Homing ball: the normal bot, whose look into the future now knows about the bend.
export class HomingBot extends Bot {
  think(w: World): Controls {
    const s = (predictorFor(w) as unknown as { sim: World }).sim; s.ball.lastTeam = w.ball.lastTeam; s.party.rally = w.party.rally; s.party.side = w.party.side;
    return super.think(w);
  }
}

const other = (w: World, c: Car, f: (q: Car) => void) => { for (const q of w.cars) if (q !== c && !q.demoed) f(q); };
const gap = (a: { px: number; py: number; pz: number }, b: { px: number; py: number; pz: number }) => Math.hypot(a.px - b.px, a.py - b.py, a.pz - b.pz);
interface Seen { x: number; y: number; vx: number; vy: number; t: number; id: number }

abstract class RoamBot extends Bot {
  protected keys = noControls(); protected at: Pose = { x: 0, y: 0, h: 0, v: 0, side: 0, w: 0 }; protected dice: Rng; protected mv: Move | null = null; protected me!: Car;
  private st = 0; private err = 0; private errAt = -1; private ground = 0; private stuck = 0; private last = -1; private reverse = 0; protected seen: Seen = { x: 0, y: 0, vx: 0, vy: 0, t: -1e9, id: -1 };
  constructor(id: number, p: BotProfile) { super(id, p); this.dice = new Rng((p.seed ?? 0) * 613 + id * 97 + 3); }
  protected minTop = 0; protected sloppy = 0.8;
  protected abstract plan(w: World): void;
  think(w: World): Controls {
    const o = this.keys, c = this.me && this.me.id === this.carId && w.cars.includes(this.me) ? this.me : (this.me = w.cars.find((q) => q.id === this.carId)!), k = this.skill;
    Object.assign(o, noControls()); if (!c) return o;
    if (w.tick < this.last || w.tick > this.last + 240) { this.mv = null; this.seen.t = -1e9; this.reverse = 0; } this.last = w.tick;
    if (c.demoed) { this.mv = null; this.seen.t = -1e9; return o; }
    poseOf(c, w.arena.shape, this.at);
    if (w.tick > this.errAt) { this.errAt = w.tick + 50 + this.dice.next() * 60; this.err = this.dice.gauss() * k.aim * this.sloppy; }
    if (this.mv) { if (this.mv.step(c, w, o)) this.mv = null; else return o; }
    if (!c.onGround) { recover(c, w, o); this.ground = 0; return o; }
    this.ground++;
    if (c.uz < -0.4) { o.jump = w.tick % 20 < 3; o.throttle = 1; return o; }
    if (this.reverse > 0) { this.reverse--; o.throttle = -1; o.steer = this.reverse % 80 > 40 ? 1 : -1; return o; }
    this.stuck = c.speed() < 80 ? this.stuck + 1 : 0; if (this.stuck > 90) { this.stuck = 0; this.reverse = 70; }
    this.plan(w); if (this.mv) { const m = this.mv as Move; if (m.step(c, w, o)) this.mv = null; return o; }
    this.st += clamp(o.steer - this.st, -k.slew, k.slew); o.steer = clamp(this.st, -1, 1); if (c.boost <= 0) o.boost = false;
    return o;
  }
  // Another car as this driver sees it: looked at every now and then, guessed in between.
  protected watch(w: World, q: Car, lead: number): { x: number; y: number } {
    const s = this.seen, late = this.skill.react * 0.6 + 2;
    if (s.id !== q.id || w.tick - s.t > late) { s.id = q.id; s.t = w.tick; s.x = q.px; s.y = q.py; s.vx = q.vx; s.vy = q.vy; }
    const t = (w.tick - s.t) / 120 + lead, A = w.arena.shape; return { x: clamp(s.x + s.vx * t, -A.hx + 150, A.hx - 150), y: clamp(s.y + s.vy * t, -A.hy + 150, A.hy - 150) };
  }
  // Drive to a point. speed = wanted speed there or on the way. Returns the angle to it.
  protected to(w: World, x: number, y: number, speed: number, boost: boolean, flips = true): number {
    const c = this.me, P = this.at, k = this.skill, o = this.keys, d = Math.hypot(x - P.x, y - P.y), a = wrap(Math.atan2(y - P.y, x - P.x) - P.h + this.err), b = Math.abs(a);
    let want = Math.min(speed, Math.max(this.minTop, k.topSpeed));
    if (b > 0.12 && d > 1) want = Math.min(want, Math.max(b > 1.6 ? 950 : 500, speedForCurve(Math.min(0.009, (2 * Math.sin(Math.min(b, 1.57))) / d))));
    steerAngle(P, a, o); speedTo(P.v, want, o, boost && b < 0.35 + 0.05 * k.level && c.boost > 0 && P.side === 0);
    if (k.slide && b > 1.5 && P.v > 500 && P.side === 0) { o.slide = true; o.throttle = 1; o.boost = false; }
    if (flips && P.side === 0 && this.ground > 20 && Math.abs(c.wz) < 0.8) {
      if (k.halfFlip && b > 2.7 && d > 900 && Math.abs(P.v) < 500) this.mv = new HalfFlip(x, y);
      else if (b < 0.12 && P.v > 900 && P.v < 1750 && d > 1500) { if (k.speedFlip && c.boost > 25 && boost && d > 2200) this.mv = new SpeedFlip(this.dice.next() < 0.5 ? 1 : -1); else if (k.travelFlip && (!boost || c.boost < 5)) this.mv = new Flip(0); }
    }
    return a;
  }
  // The best pad to visit now: near, full and not far out of the way.
  protected pad(w: World, wide: number): { x: number; y: number; big: boolean; d: number } | null {
    let best: { x: number; y: number; big: boolean; d: number } | null = null, low = wide;
    for (const p of w.pads) { const d = Math.hypot(p.x - this.me.px, p.y - this.me.py); if (p.cd > d / 1500) continue; const a = Math.abs(wrap(Math.atan2(p.y - this.at.y, p.x - this.at.x) - this.at.h)), cost = d * (p.big ? 0.5 : 1) + a * 420 + (d < 300 && a > 1 ? 900 : 0); if (cost < low) { low = cost; best = { x: p.x, y: p.y, big: p.big, d }; } }
    return best;
  }
}

// Demolition: fetch boost, line somebody up, hit them at full speed, and don't be there when they do the same.
class WreckBot extends RoamBot {
  protected sloppy = 0.45;
  private foe = -1; private pickAt = 0; private refill = false; private alert = 0; private tangle = 0; private orbit = 0; private off = 0; private ox = 0; private oy = 0;
  protected plan(w: World) {
    const c = this.me, k = this.skill, A = w.arena.shape, style = this.profile.style, sense = Math.max(0.12 + 0.06 * k.level, k.boostSense);
    this.minTop = 1540 + 60 * k.level;
    // somebody coming at full speed: jump over them, or at least turn away
    if (k.level >= 6.2 && w.tick > this.alert) {
      let hit: Car | null = null, soon = 0.55; other(w, c, (q) => { if (q.team === c.team || q.speed() < 1500) return; const dx = c.px - q.px, dy = c.py - q.py, d = Math.hypot(dx, dy), vx = q.vx - c.vx, vy = q.vy - c.vy, v = (vx * dx + vy * dy) / (d || 1); if (v < 900) return; const t = d / v, miss = Math.abs(vx * dy - vy * dx) / Math.hypot(vx, vy); if (t < soon && miss < 140) { soon = t; hit = q; } });
      if (hit) { this.alert = w.tick + 50; const chance = clamp((k.level - 5) / 11, 0, 0.4), front = Math.abs(wrap(Math.atan2((hit as Car).py - c.py, (hit as Car).px - c.px) - this.at.h)) < 0.5; if (this.dice.next() < chance && !(front && c.supersonic)) { this.mv = new Hop(16); return; } }
    }
    let foe = w.cars.find((q) => q.id === this.foe && !q.demoed) || null;
    if (!foe || w.tick >= this.pickAt) {
      this.pickAt = w.tick + 60 + k.planEvery * 3; let low = 1e9; foe = null;
      other(w, c, (q) => {
        if (q.team === c.team) return; const d = gap(c, q), a = Math.abs(wrap(Math.atan2(q.py - c.py, q.px - c.px) - this.at.h));
        let cost = d + a * 500 - (q.id === this.foe ? 350 : 0) - (w.party.wanted === q.id ? 1500 * clamp(k.level / 6, 0.1, 1) : 0) + (q.pz > 300 ? 900 : 0) + (w.party.guard[w.cars.indexOf(q)] > 0.3 ? 1200 : 0) - Math.min(500, (2300 - q.speed()) * 0.25) * sense;
        if (k.rotate > 0.5) other(w, c, (m) => { if (m.team === c.team && gap(m, q) < d * 0.8) cost += 450 * k.rotate; });
        if (cost < low) { low = cost; foe = q; }
      });
      this.foe = foe ? (foe as Car).id : -1;
    }
    const need = 26 + 20 * sense, near = foe ? gap(c, foe) : 9e9;
    // nose to nose and going nowhere: drive off for a new run-up
    if (near < 340 && c.speed() < 650) this.tangle++; else this.tangle = Math.max(0, this.tangle - 2);
    // two cars chasing each other's tail never meet
    if (foe && near < 1400 && Math.abs(wrap(Math.atan2(foe.py - this.at.y, foe.px - this.at.x) - this.at.h)) > 0.9) this.orbit++; else this.orbit = Math.max(0, this.orbit - 2);
    if (this.tangle > 50 || this.orbit > (k.level > 4 ? 280 : 190)) { this.tangle = this.orbit = 0; this.off = w.tick + 170; const a = Math.atan2(-c.py, -c.px) + this.dice.range(-0.9, 0.9); this.ox = clamp(c.px + Math.cos(a) * 2600, -A.hx + 600, A.hx - 600); this.oy = clamp(c.py + Math.sin(a) * 2600, -A.hy + 600, A.hy - 600); }
    if (w.tick < this.off && this.off < w.tick + 200 && Math.hypot(this.ox - c.px, this.oy - c.py) > 500) { this.debug.state = 'run-up'; this.to(w, this.ox, this.oy, 1700, false, false); return; }
    { if (c.boost < need * (k.level < 2 ? 0.2 : 0.55) && !c.supersonic) this.refill = true; else if (c.boost > need + 30 * sense) this.refill = false; }
    const wanted = w.party.wanted === c.id && k.level >= 6 && style !== 'demo';
    if ((this.refill && (near > 500 || c.speed() < 900)) || !foe) {
      const p = this.pad(w, 5200); this.debug.state = 'boost';
      if (p) { this.to(w, p.x, p.y, 2300, c.boost > 12 && p.d > 1200); return; }
      if (!foe) { this.to(w, -this.at.x * 0.3, -this.at.y * 0.5, 1300, false); return; }
    }
    this.debug.state = 'hunt'; const f = foe as Car, v = Math.max(900, this.at.v), close = Math.max(700, v + 250), lead = clamp(near / close, 0, 1.4) * clamp(0.5 + k.level * 0.06, 0, 1), s = this.watch(w, f, lead);
    // too close to build up speed: drive on, turn round and come back with a run-up
    const a = Math.abs(wrap(Math.atan2(s.y - this.at.y, s.x - this.at.x) - this.at.h));
    if (k.level >= 2.5 && a > 1.1 && near < 1100 && this.at.v > 700) { const L = 1700, x = clamp(c.px + c.fx * L, -A.hx + 700, A.hx - 700), y = clamp(c.py + c.fy * L, -A.hy + 700, A.hy - 700); if (Math.hypot(x - c.px, y - c.py) > 700) { this.to(w, x, y, 1700, false, false); return; } }
    this.to(w, s.x, s.y, 2300, sense > 0.1 && (near > 250 || wanted), near > 3200);
    if (f.pz > c.pz + 130 && f.pz < 500 && k.jump && near < 420 && !this.mv && this.dice.next() < 0.02 * k.level) this.mv = new Hop(12);
  }
}

// King of the ball: win it, keep it close or on the roof, and keep the others away from a team mate who has it.
class KingBot extends RoamBot {
  private way = new Route(); private hop = 0;
  think(w: World): Controls { predictorFor(w).update(); return super.think(w); }
  protected plan(w: World) {
    const c = this.me, k = this.skill, o = this.keys, A = w.arena.shape, b = w.ball, p = predictorFor(w).view(k.react), P = this.at, hold = w.cars.find((q) => q.id === w.party.hold) || null, d = gap(c, b);
    let foe: Car | null = null, fd = 9e9, first = true; other(w, c, (q) => { const g = gap(q, b); if (q.team !== c.team) { if (g < fd) { fd = g; foe = q; } } else if (g < d - (first ? 120 : 0) && !(hold === c)) first = false; });
    if (hold === c || (d < 330 && hold && hold.team === c.team && first)) {
      // mine: away from the nearest opponent, never into a corner
      let ax = 0, ay = 0; other(w, c, (q) => { if (q.team === c.team) return; const g = Math.max(250, gap(q, c)); ax += ((c.px - q.px) / g) * (900 / g); ay += ((c.py - q.py) / g) * (900 / g); });
      const wise = clamp(k.level / 7, 0.1, 1); ax = ax * wise + b.vx / 1400; ay = ay * wise + b.vy / 1400; const edge = 0.9; ax -= (b.px / A.hx) ** 3 * 3.2 * edge; ay -= (b.py / A.hy) ** 3 * 3.2 * edge;
      const L = Math.hypot(ax, ay) || 1, gx = b.px + (ax / L) * 1500, gy = b.py + (ay / L) * 1500, pace = Math.min(1150, 700 + 90 * k.level);
      if (carrying(c, w)) { this.debug.state = 'carry'; if (k.level >= 3) { carry(c, w, gx, gy, pace, o); o.steer = clamp(o.steer + this.dice.gauss() * k.aim * 0.4, -1, 1); if (k.level < 5) o.boost = false; if (k.level >= 8 && foe && gap(foe, c) < 420 && (foe as Car).speed() > 1300 && w.tick > this.hop) { this.hop = w.tick + 200; this.mv = new Hop(18); } return; } }
      // under a falling ball, or gently behind a rolling one
      if (b.pz > 210 && k.level >= 2.5) { const g = this.drop(p, w, 125); if (g) { this.debug.state = 'catch'; const t = Math.max(0.05, g.t), D = Math.hypot(g.x - P.x, g.y - P.y); this.to(w, g.x, g.y, D < 60 ? Math.hypot(b.vx, b.vy) : clamp(D / t, 200, 2000), D / t > 1450, false); return; } }
      const bv = b.vx * c.fx + b.vy * c.fy, back = 60; this.debug.state = 'nudge'; this.to(w, b.px + b.vx * 0.12 - (ax / L) * back, b.py + b.vy * 0.12 - (ay / L) * back, clamp(bv + (d - 150) * (k.level >= 5 ? 2.2 : 3.5) + 60, 250, 2000), d > 700, false); return;
    }
    const mine = hold && hold.team === c.team, low = c.boost < 20 && k.boostSense > 0.3;
    if (mine && k.rotate > 0.3) {
      // guard: get in the way of whoever is closest to the ball
      if (low && fd > 900) { const q = this.pad(w, 1800); if (q) { this.debug.state = 'boost'; this.to(w, q.x, q.y, 2000, false); return; } }
      if (foe) { this.debug.state = 'guard'; const s = this.watch(w, foe, clamp(gap(c, foe) / 1800, 0, 0.8)); this.to(w, s.x, s.y, 2300, c.boost > 25 && k.boostSense > 0.3 && gap(c, foe) > 500); return; }
    }
    if (!first && k.rotate > 0.5) {
      const h = hold && hold.team !== c.team ? hold : null;
      if (h && c.boost > 25) { this.debug.state = 'hit'; const s = this.watch(w, h, clamp(gap(c, h) / 1900, 0, 0.9)); this.to(w, s.x, s.y, 2300, true); return; }
      if (low) { const q = this.pad(w, 2600); if (q) { this.debug.state = 'boost'; this.to(w, q.x, q.y, 2000, false); return; } }
      // wait where a loose ball would come out
      this.debug.state = 'wait'; const i = p.at(w.tick + 160), x = p.px[i], y = p.py[i], L = Math.hypot(x, y) || 1; this.to(w, x - (x / L) * 900, y - (y / L) * 900, 1300, false, false); return;
    }
    // win it: the first place this car can reach the ball
    this.debug.state = 'win'; let m = p.n - 1, found = false; const top = this.top();
    for (let i = 0; i < p.n; i += 2) { const t = (p.timeOf(i) - w.tick) / 120; if (t < 0) continue; const up = p.pz[i]; if (up > (k.jump ? 330 + 20 * k.level : 175)) continue; this.way.toPoint(P.x, P.y, P.h, 1 / 0.0025, p.px[i], p.py[i]); if (Math.max(0, this.way.len - 130) / top < t + 0.05) { m = i; found = true; break; } }
    const noise = k.read * 0.5, t = Math.max(0.02, (p.timeOf(m) - w.tick) / 120), e = Math.sin(w.tick * 0.011 + c.id * 2) * noise * Math.min(1.5, t), x = p.px[m] + e, y = p.py[m] - e, D = Math.hypot(x - P.x, y - P.y);
    const race = fd < d + 500 || (hold && hold.team !== c.team), want = found ? (race ? 2300 : clamp((D - 100) / t, 500, 2300)) : 2300;
    this.to(w, x, y, want, k.boostSense > 0.15 && (race || want > 1450) && D > 350, D > 1500);
    if (!this.mv && k.jump && b.pz > 185 && Math.hypot(b.px - c.px, b.py - c.py) < 90 + Math.max(0, P.v) * 0.28 && b.pz + b.vz * 0.28 - 115 < 260 + 12 * k.level && b.pz + b.vz * 0.28 > 170 && this.dice.next() < 0.02 + 0.02 * k.level) this.mv = new Hop(clamp(Math.round((b.pz + b.vz * 0.28 - 130) / 9), 4, 24));
  }
  private top() { return this.me.boost > 20 && this.skill.boostSense > 0.3 ? 1900 : Math.min(1400, this.skill.topSpeed); }
  private drop(p: Path, w: World, z: number) { for (let i = 0; i < p.n; i++) { const t = (p.timeOf(i) - w.tick) / 120; if (t > 0 && p.pz[i] < z + 70 && p.vz[i] <= 0) return { x: p.px[i], y: p.py[i], t }; } return null; }
}
