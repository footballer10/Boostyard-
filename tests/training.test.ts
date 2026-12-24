import { expect, it } from 'vitest';
import { DRILLS, TUTORIALS } from '../src/training/catalog';
import { SOCCAR, Arena } from '../src/sim/arena';
import { World } from '../src/sim/world';
it('has 40+ drills with unique ids that start inside the arena, and saves really are shots on goal', () => {
  expect(DRILLS.length).toBeGreaterThanOrEqual(40); expect(new Set(DRILLS.map((d) => d.id)).size).toBe(DRILLS.length); expect(TUTORIALS.length).toBeGreaterThan(10);
  const A = new Arena(SOCCAR), bad: string[] = [];
  for (const d of DRILLS) d.setups.forEach((s, i) => {
    expect(A.dist(s.car[0], s.car[1], (s.car[4] || 17) + 20)).toBeGreaterThan(15); expect(A.dist(s.ball[0], s.ball[1], s.ball[2])).toBeGreaterThan(85);
    if (d.goal.kind === 'save' && d.id !== 'own-wall') { const w = new World(); w.resetBall(s.ball[0], s.ball[1], s.ball[2]); w.ball.vx = s.ball[3] || 0; w.ball.vy = s.ball[4] || 0; w.ball.vz = s.ball[5] || 0; for (let t = 0; t < d.time * 120 && !w.ballGone; t++) w.step(); if (!w.ballGone) bad.push(d.id + i + ' ' + [w.ball.px, w.ball.py].map(Math.round)); }
    if (d.goal.kind === 'touch') { const h = d.goal.height, w = new World(); w.resetBall(...(s.ball.slice(0, 3) as [number, number, number])); w.ball.vz = s.ball[5] || 0; let up = 0; for (let t = 0; t < d.time * 120; t++) { w.step(); if (w.ball.pz > h) up = t / 120; } if (up < 1.2) bad.push(d.id + ' too low ' + up); }
  });
  console.log(DRILLS.length, 'drills', bad); expect(bad).toEqual([]);
});
