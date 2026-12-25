import { expect, it } from 'vitest';
import { TrickSpotter } from '../src/game/tricks';
import { World } from '../src/sim/world';
it('names an air dribble and a double tap, but nothing for plain driving', () => {
  const got: string[] = [], w = new World(), c = w.addCar(0), t = new TrickSpotter((_, k) => got.push(k)); w.resetBall(3000, 3000);
  for (let i = 0; i < 200; i++) { c.controls.throttle = 1; w.step(); t.tick(w); for (const e of w.events) t.event(e, w); w.events.length = 0; }
  expect(got).toEqual([]);
  c.onGround = false; c.pz = 700; w.ball.pz = 800; const touch = { type: 'touch', car: c.id, speed: 800, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1 } as const;
  for (let k = 0; k < 3; k++) { t.event(touch, w); for (let i = 0; i < 30; i++) t.tick(w); } expect(got).toEqual(['airDribble']);
  t.event({ type: 'bounce', speed: 900, x: 0, y: 5100, z: 900, nx: 0, ny: -1, nz: 0 }, w); for (let i = 0; i < 20; i++) t.tick(w); t.event(touch, w); expect(got).toContain('doubleTap');
});
