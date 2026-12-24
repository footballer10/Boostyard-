import { expect, it } from 'vitest';
import { Match } from '../src/game/match';
import { modeConfig } from '../src/game/modes';
import { defaultRules } from '../src/sim/world';
const look = { body: '', paint: '', accent: '', wheels: '', trail: '', explosion: '' };
const mk = (mode: 'hoops' | 'puck' | 'power') => { const r = { arena: 'neon', mode, minutes: 5, slots: [], kind: 'quick' } as never; return new Match({ arena: 'neon', mode, minutes: 5, seed: 4, cars: [0, 1, 2, 3].map((i) => ({ id: i, team: (i % 2) as 0 | 1, name: 'x', look, bot: true, me: false })), rules: defaultRules(), ...modeConfig(r) }); };
for (const mode of ['hoops', 'puck', 'power'] as const) it(mode + ' survives random play', () => {
  const m = mk(mode), w = m.world; let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; let worst = 9, used = 0, goals = 0;
  for (let t = 0; t < 120 * 60; t++) {
    for (const c of w.cars) if (r() < 0.04) { const b = w.ball, a = Math.atan2(b.py - c.py, b.px - c.px), d = Math.atan2(Math.sin(a - Math.atan2(c.fy, c.fx)), Math.cos(a - Math.atan2(c.fy, c.fx))); Object.assign(c.controls, { throttle: 1, steer: Math.max(-1, Math.min(1, d * 2)), jump: r() < 0.2, boost: r() < 0.5, pitch: r() * 2 - 1, yaw: 0, roll: 0, item: r() < 0.5 }); }
    m.tick(); for (const e of w.events) { if (e.type === 'item') used++; if (e.type === 'goal') goals++; } w.events.length = 0; m.out.length = 0;
    if (!Number.isFinite(w.ball.px + w.ball.wx + w.cars[0].px)) throw new Error('nan ' + t);
    if (!w.ballGone) worst = Math.min(worst, w.arena.dist(w.ball.px, w.ball.py, w.ball.pz));
  }
  console.log(mode, 'worst', worst.toFixed(1), 'items', used, 'goals', goals, 'touches', m.stats.map((q) => q.touches).join());
  expect(worst).toBeGreaterThan(-20);
});
it('hoops: the ball only scores from above', () => {
  const m = mk('hoops'), w = m.world; for (const c of w.cars) c.place(2500, 0, 17, 0, 0); while (m.phase === 'countdown') m.tick();
  w.resetBall(0, 1000, 97); w.ball.vy = 1500; for (let i = 0; i < 240; i++) { w.step(); } expect(w.ballGone).toBe(false); expect(Math.abs(w.ball.py)).toBeLessThan(2811 - 716 + 30);
  w.resetBall(0, 2811, 900); w.ball.vz = -10; for (let i = 0; i < 240; i++) w.step(); expect(w.ballGone).toBe(true);
});
