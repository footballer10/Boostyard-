import { expect, test } from 'vitest';
import { Match } from '../src/game/match';
const look = { body: '', paint: '', accent: '', wheels: '', trail: '', explosion: '' };
const make = (x = {}) => new Match({ arena: 'neon', mode: 'soccar', minutes: 3, seed: 3, cars: [0, 1].map((i) => ({ id: i, team: i as 0 | 1, name: 'x', look, bot: true, me: false })), ...x });
const run = (m: Match, n: number) => { for (let i = 0; i < n; i++) { m.tick(); m.world.events.length = 0; m.out.length = 0; } };
const goal = (m: Match) => { run(m, 370); m.world.resetBall(0, 4900, 300); m.world.ball.vy = 2000; m.world.ball.lastCar = 0; run(m, 120); };
test('start again begins the same match from nothing', () => {
  const m = make({ startScore: [0, 1] }), stats = m.stats[0]; goal(m); expect(m.score).toEqual([1, 1]); expect(m.clock).toBeLessThan(180);
  m.reset(); expect(m.score).toEqual([0, 1]); expect(m.clock).toBe(180); expect(m.phase).toBe('countdown'); expect(m.goals.length).toBe(0); expect(m.stats[0]).toBe(stats); expect(stats.goals).toBe(0);
  goal(m); expect(m.score).toEqual([1, 1]);
});
test('a goal always counts as a shot', () => { const m = make(); goal(m); for (const s of m.stats) expect(s.shots).toBeGreaterThanOrEqual(s.goals); });
test('the match ends when the ball lands after the clock runs out', () => {
  const m = make(); m.score = [1, 0]; run(m, 370); m.clock = 0.02; m.world.resetBall(0, 0, 1200); m.world.ball.vz = 1; run(m, 60); expect(m.phase).toBe('play'); run(m, 400); expect(m.phase).toBe('over'); expect(m.winner).toBe(0);
});
