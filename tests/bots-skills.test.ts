import { describe, expect, it } from 'vitest';
import { World } from '../src/sim/world';
import { Bot } from '../src/bots/bot';
import { predictorFor } from '../src/bots/predict';
import { carryTest } from '../tools/bots-carry';
import { playMatch } from '../tools/bots-match';

describe('high-end skills', () => {
  it('a dribbler carries the ball on its roof and flicks it', () => {
    const r = carryTest(9, 14);
    expect(r.caught).toBeGreaterThan(0.6); expect(r.flicks).toBeGreaterThan(0.45); expect(r.goals).toBeGreaterThan(0.35);
  }, 20000);
  it('the best bot reaches the kickoff first, but not every kickoff is a goal', () => {
    let first = 0, goals = 0; const n = 24;
    for (let s = 1; s <= n; s++) {
      const w = new World(); w.seed(s * 31); const cars = [w.addCar(0), w.addCar(1)]; w.kickoff();
      const bots = cars.map((c, i) => new Bot(c.id, { level: i === s % 2 ? 10 : 8, style: 'balanced', seed: s + i })); bots.forEach((b) => b.reset()); let hit = false;
      for (let i = 0; i < 480 && !w.ballGone; i++) { bots.forEach((b, j) => Object.assign(cars[j].controls, b.think(w))); w.step(); for (const e of w.events) if (e.type === 'touch' && !hit) { hit = true; if (e.car === cars[s % 2].id) first++; } w.events.length = 0; }
      if (w.ballGone) goals++;
    }
    expect(first / n).toBeGreaterThan(0.8); expect(goals / n).toBeLessThan(0.35);
  }, 20000);
  it('demolishers hunt', () => {
    let hard = 0; for (let s = 1; s <= 3; s++) { const t = (style: 'demo' | 'balanced') => [{ level: 7, style }, { level: 7, style: 'balanced' as const, seed: 5 }]; const r = playMatch([t('demo'), t('balanced')], { minutes: 3, seed: s }); hard += r.cars[0].demos + r.cars[0].hard; }
    expect(hard / 9 * 5).toBeGreaterThan(4);           // per five minutes
  }, 20000);
  it('a touch does not hold up the frame: the new path is worked out over several ticks', () => {
    const w = new World(); w.resetBall(0, 0, 600); w.ball.vx = 900; const p = predictorFor(w); p.update(); const old = p.now;
    for (let i = 0; i < 8; i++) { w.step(); p.update(); }
    w.ball.vx = -1500; w.ball.vz = 700; let n = 0; while (p.now === old && n < 30) { p.update(); w.step(); n++; }
    expect(n).toBeGreaterThan(2); expect(n).toBeLessThan(12);
    const q = p.now, k = 40, x = q.px[k], y = q.py[k], t = q.timeOf(k); while (w.tick < t) w.step();
    expect(Math.hypot(w.ball.px - x, w.ball.py - y)).toBeLessThan(5);
  });
});
