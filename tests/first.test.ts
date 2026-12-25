import { expect, it } from 'vitest';
import { Match } from '../src/game/match';
import { FirstLesson } from '../src/training/first';
import { DEFAULT_LOOKS } from '../src/content/cosmetics';
import { noControls } from '../src/sim/car';
// A beginner: sees everything 0.4 s late, reads the text first, steers with full presses that are often too long or in the wrong direction.
function play(seed: number) {
  let r = seed * 7919 + 1; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const m = new Match({ arena: 'sunset', mode: 'soccar', minutes: 0, freeplay: true, seed, cars: [{ id: 0, team: 0, name: 'x', look: DEFAULT_LOOKS.blue, bot: false, me: true }] }), s = new FirstLesson(), c = m.world.cars[0], late: number[] = [];
  s.start(m); let steer = 0, hold = 0, next = 0, said = '', read = 0, t = 0; const slow = 1.2 + rnd() * 1.6;
  for (; t < 60 && s.step < 3; t += 1 / 120) {
    const b = m.world.ball, want = Math.atan2(b.py - c.py, b.px - c.px), yaw = Math.atan2(c.fy, c.fx); late.push(Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw))); const err = late.length > 48 ? late[late.length - 49] : 0;
    if (s.hint !== said) { said = s.hint; read = s.time; }
    if ((next -= 1 / 120) <= 0) { steer = rnd() < 0.12 ? (rnd() < 0.5 ? 1 : -1) : Math.abs(err) > 0.1 ? Math.sign(err) : 0; hold = 0.1 + Math.min(0.35, Math.abs(err) * 0.7) * (0.6 + rnd() * 1.2); next = Math.max(hold, 0.35) + rnd() * 0.25; }
    if ((hold -= 1 / 120) <= 0) steer = 0;
    const go = s.time - read > slow; Object.assign(c.controls, noControls(), { throttle: s.step > 0 || go ? 1 : 0, steer, boost: s.step === 1 && go });
    m.tick(); s.tick(m); for (const e of m.world.events) s.event(e, m); m.world.events.length = 0; for (const e of m.out) if (e.type === 'goalScored') s.goal(e.goal); m.out.length = 0;
  }
  return { t, tries: s.tries, ok: s.step === 3 };
}
it('a slow, clumsy beginner scores the first goal in well under a minute', () => {
  const all = Array.from({ length: 60 }, (_, i) => play(i + 1)), ts = all.map((a) => a.t).sort((a, b) => a - b); 
  expect(all.every((a) => a.ok)).toBe(true); expect(ts[59]).toBeLessThan(40);
});
