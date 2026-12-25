import { World, defaultRules } from '../src/sim/world';
import type { Rules } from '../src/sim/world';
import { Bot } from '../src/bots/bot';
import type { BotProfile } from '../src/bots/types';

export interface CarStats { touches: number; goals: number; saves: number; own: number; shots: number; speed: number; boost: number; stuck: number; roof: number; air: number; aerials: number; demos: number; bumps: number; pads: number; think: number; empty: number; wrong: number; waste: number; tank: number; carry: number; passes: number; hard: number }
export interface MatchResult { score: [number, number]; cars: CarStats[]; seconds: number; ticks: number }
const blank = (): CarStats => ({ touches: 0, goals: 0, saves: 0, own: 0, shots: 0, speed: 0, boost: 0, stuck: 0, roof: 0, air: 0, aerials: 0, demos: 0, bumps: 0, pads: 0, think: 0, empty: 0, wrong: 0, waste: 0, tank: 0, carry: 0, passes: 0, hard: 0 });

// Plays one match without drawing it. teams[0] is blue.
export function playMatch(teams: [BotProfile[], BotProfile[]], opt: { minutes?: number; seed?: number; rules?: Partial<Rules>; watch?: (w: World, bots: Bot[], ev: World['events']) => void; other?: typeof Bot; otherTeam?: number } = {}): MatchResult {
  const w = new World({ ...defaultRules(), ...opt.rules }); w.seed((opt.seed ?? 1) * 7919 + 13);
  const bots: Bot[] = [];
  teams.forEach((list, t) => list.forEach((p, i) => { const c = w.addCar(t as 0 | 1); const B = t === (opt.otherTeam ?? 1) && opt.other ? opt.other : Bot; bots.push(new B(c.id, { ...p, seed: (p.seed ?? 0) + (opt.seed ?? 1) * 31 + i })); }));
  w.kickoff(); bots.forEach((b) => b.reset());
  const S = w.cars.map(blank), score: [number, number] = [0, 0], N = (opt.minutes ?? 5) * 7200;
  const mark = w.cars.map(() => ({ x: 0, y: 0, z: 0, t: 0 }));
  let wait = 0, danger = -1; let lastTouch: { car: number; tick: number }[] = [];
  const t0 = performance.now();
  for (let n = 0; n < N; n++) {
    for (let i = 0; i < bots.length; i++) Object.assign(w.cars[i].controls, bots[i].think(w));
    const b = w.ball, pvy = b.vy, pvx = b.vx, py = b.py, px = b.px;
    w.step();
    for (const e of w.events) {
      if (e.type === 'touch') {
        const c = w.cars[e.car], s = S[e.car], f = c.team ? -1 : 1; s.touches++;
        if (e.z > 420 && !c.onGround) s.aerials++;
        // was it heading into our goal, and will it now go into theirs?
        const heads = (vx: number, vy: number, x: number, y: number, g: number) => vy * g > 300 && Math.abs(x + (vx * (5120 * g - y)) / vy) < 850 && (5120 * g - y) / vy < 3;
        if (heads(pvx, pvy, px, py, -f)) danger = n; 
        if (danger === n && !heads(b.vx, b.vy, b.px, b.py, -f)) s.saves++;
        if (heads(b.vx, b.vy, b.px, b.py, f)) s.shots++;
        const p = lastTouch[lastTouch.length - 1]; if (p && p.car !== e.car && w.cars[p.car].team === c.team && n - p.tick < 480 && n - p.tick > 40) S[p.car].passes++;
        lastTouch.push({ car: e.car, tick: n }); if (lastTouch.length > 6) lastTouch.shift();
      } else if (e.type === 'demo') S[e.car].demos++; else if (e.type === 'bump') { S[e.car].bumps++; if (e.speed > 900 && w.cars[e.car].team !== w.cars[e.other].team) S[e.car].hard++; } else if (e.type === 'pad') S[e.car].pads++;
      else if (e.type === 'goal') {
        score[e.team]++; wait = 60;
        const l = lastTouch[lastTouch.length - 1], by = [...lastTouch].reverse().find((q) => w.cars[q.car].team === e.team && n - q.tick < 600);
        if (l && w.cars[l.car].team !== e.team && !by) S[l.car].own++; else if (by) S[by.car].goals++;
      }
    }
    opt.watch?.(w, bots, w.events);
    w.events.length = 0;
    if (w.ballGone && --wait <= 0) { w.kickoff(); bots.forEach((q) => q.reset()); lastTouch = []; mark.forEach((m) => (m.t = n)); }
    for (let i = 0; i < w.cars.length; i++) {
      const c = w.cars[i], s = S[i], m = mark[i]; s.speed += c.speed(); if (c.boosting) { s.boost++; if (c.supersonic) s.waste++; } s.tank += c.boost; if (c.boost < 12) s.empty++; if ((c.py - w.ball.py) * (c.team ? -1 : 1) > 100) s.wrong++; if (/dribble|flick/.test(bots[i].debug.state)) s.carry++; if (!c.onGround) s.air++;
      if (c.uz < -0.2 && c.pz < 60 && !c.flipping) s.roof++;
      if (Math.hypot(c.px - m.x, c.py - m.y, c.pz - m.z) > 250 || c.demoed || w.ballGone) { m.x = c.px; m.y = c.py; m.z = c.pz; m.t = n; }
      else if (n - m.t > 480) s.stuck++;
    }
  }
  const seconds = (performance.now() - t0) / 1000;
  for (const s of S) { s.speed /= N; s.boost = s.boost / N; s.stuck /= N; s.roof /= N; s.air /= N; s.empty /= N; s.wrong /= N; s.waste /= N; s.tank /= N; s.carry /= N; }
  return { score, cars: S, seconds, ticks: N };
}
