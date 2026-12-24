import { expect, it } from 'vitest';
import { aim } from '../src/input/assist';
import { World } from '../src/sim/world';
it('aim turns the car to any wanted direction within 1.5 s and stays there', () => {
  let s = 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  let worst = 1, sum = 0;
  for (let i = 0; i < 40; i++) {
    const w = new World(); w.rules.gravity = 0; w.resetBall(3000, 3000); const c = w.addCar(0);
    c.setAngles(r() * 3, r(), r() * 3); c.pz = 1000; c.wx = r() * 3; c.wy = r() * 3; c.wz = r() * 3; c.airTime = 1;
    let fx = r(), fy = r(), fz = r() * 0.8; const L = Math.hypot(fx, fy, fz); fx /= L; fy /= L; fz /= L;
    for (let t = 0; t < 180; t++) { aim(c, fx, fy, fz, 0, 0, 1, c.controls); w.step(); }
    const d = c.fx * fx + c.fy * fy + c.fz * fz; worst = Math.min(worst, d); sum += d;
  }
  console.log('aim worst', worst, 'mean', sum / 40); expect(worst).toBeGreaterThan(0.97);
});
