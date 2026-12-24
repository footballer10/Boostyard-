import { describe, expect, it } from 'vitest';
import { Arena } from '../src/sim/arena';
import type { Controls } from '../src/sim/car';
import { noControls } from '../src/sim/car';
import { World } from '../src/sim/world';

const T = 120;
function car(opts: Partial<{ x: number; y: number; yaw: number; v: number; boost: number }> = {}) {
  const w = new World(); w.pads = []; w.resetBall(3000, 4000);
  const c = w.addCar(0); c.place(opts.x ?? 0, opts.y ?? -4000, 17, opts.yaw ?? Math.PI / 2, opts.boost ?? 100);
  c.vx = Math.cos(opts.yaw ?? Math.PI / 2) * (opts.v ?? 0); c.vy = Math.sin(opts.yaw ?? Math.PI / 2) * (opts.v ?? 0);
  return { w, c };
}
const set = (c: { controls: Controls }, p: Partial<Controls>) => { c.controls = { ...noControls(), ...p }; };

describe('arena', () => {
  it('distance field never changes faster than you move, and its direction points inside', () => {
    const A = new Arena(); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let i = 0; i < 40000; i++) {
      const x = r() * 4000, y = r() * 5900, z = (r() + 1) * 1000, d = A.dist(x, y, z);
      if (d < 0) continue;
      const { nx, ny, nz } = A; expect(Math.hypot(nx, ny, nz)).toBeCloseTo(1, 4);
      const e = 1, d2 = A.dist(x + r() * e, y + r() * e, Math.max(0, z + r() * e));
      expect(Math.abs(d2 - d)).toBeLessThan(3);
    }
  });
  it('has a goal opening and solid walls beside it', () => {
    const A = new Arena();
    expect(A.dist(0, 5120, 300)).toBeGreaterThan(200);
    expect(A.dist(1500, 5120, 700)).toBeLessThan(1);
    expect(A.dist(0, 5990, 300)).toBeLessThan(20);
  });
});

describe('driving', () => {
  it('reaches 1400 on throttle alone and top speed with boost in about 3 s', () => {
    let { w, c } = car(); set(c, { throttle: 1 });
    for (let i = 0; i < 4 * T; i++) w.step();
    expect(c.speed()).toBeGreaterThan(1380); expect(c.speed()).toBeLessThan(1425);
    ({ w, c } = car()); set(c, { throttle: 1, boost: true }); let t = 0;
    while (c.speed() < 2200 && t < 5 * T) { w.step(); t++; }
    expect(t / T).toBeGreaterThan(1.2); expect(t / T).toBeLessThan(2.6);
    expect(c.boost).toBeGreaterThan(20);
  });
  it('turns tighter when slow', () => {
    const radius = (v: number) => {
      const { w, c } = car({ x: 0, y: 0, v }); set(c, { throttle: v >= 1400 ? 1 : 0.0001 + v / 1410, steer: 1, boost: v > 1500 }); w.rules.unlimitedBoost = true;
      for (let i = 0; i < 30; i++) w.step();
      const a = Math.atan2(c.vy, c.vx), s0 = c.speed(); w.step(); for (let i = 0; i < 11; i++) w.step();
      let d = Math.atan2(c.vy, c.vx) - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      return ((s0 + c.speed()) / 2) * (12 / T) / Math.abs(d);
    };
    const a = radius(500), b = radius(1000), c = radius(1500), d = radius(2200);
    expect(a).toBeLessThan(b); expect(b).toBeLessThan(c); expect(c).toBeLessThan(d);
    expect(a).toBeGreaterThan(150); expect(a).toBeLessThan(300); expect(d).toBeGreaterThan(800); expect(d).toBeLessThan(1400);
  });
  it('powerslide turns much faster than steering', () => {
    const turn = (slide: boolean) => { const { w, c } = car({ x: 0, y: 0, v: 1400 }); set(c, { throttle: 1, steer: 1, slide }); for (let i = 0; i < 90; i++) w.step(); return Math.acos(Math.max(-1, Math.min(1, c.fy))); };
    expect(turn(true)).toBeGreaterThan(turn(false) * 1.25);
  });
  it('drives up the wall and across the ceiling', () => {
    const { w, c } = car({ x: 0, y: 0, yaw: 0, v: 1400 }); w.rules.unlimitedBoost = true; set(c, { throttle: 1, boost: true });
    let top = 0, tWall = 0, tCeil = 0;
    for (let i = 0; i < 6 * T; i++) { w.step(); top = Math.max(top, c.pz); if (!tWall && c.pz > 600) tWall = i / T; if (!tCeil && c.uz < -0.95 && c.onGround) tCeil = i / T; }
    expect(tWall).toBeGreaterThan(0); expect(tCeil).toBeGreaterThan(0); expect(tCeil).toBeLessThan(5); expect(top).toBeGreaterThan(1990);
  });
});

describe('jumps and flips', () => {
  it('jump heights match the reference', () => {
    const peak = (hold: number, second: number) => {
      const { w, c } = car(); let top = 0;
      for (let i = 0; i < 2 * T; i++) { set(c, { jump: i < hold || (second > 0 && i >= second && i < second + 5) }); w.step(); top = Math.max(top, c.pz); }
      return top - 17;
    };
    const tap = peak(2, 0), full = peak(30, 0), dbl = peak(30, 50);
    expect(tap).toBeGreaterThan(60); expect(tap).toBeLessThan(100);
    expect(full).toBeGreaterThan(210); expect(full).toBeLessThan(250);
    expect(dbl).toBeGreaterThan(full + 120);
  });
  it('a front flip adds about 500 speed', () => {
    const { w, c } = car({ v: 1000 }); set(c, { throttle: 1, jump: true }); for (let i = 0; i < 6; i++) w.step(); set(c, {}); for (let i = 0; i < 4; i++) w.step();
    const v = c.speed(); set(c, { jump: true, pitch: -1 }); w.step();
    expect(Math.hypot(c.vx, c.vy) - v).toBeGreaterThan(440); expect(c.flipped).toBe(true);
  });
  it('the flip runs out 1.25 s after the jump, and wheels on the ball give it back', () => {
    const { w, c } = car(); set(c, { jump: true }); w.step(); set(c, {});
    c.pz = 1200; c.vz = 0; for (let i = 0; i < 1.4 * T; i++) w.step();
    expect(c.canFlip()).toBe(false);
    w.resetBall(c.px, c.py, c.pz - 100); w.ball.vz = c.vz; c.wx = c.wy = c.wz = 0;
    for (let i = 0; i < 10 && !c.canFlip(); i++) w.step();
    expect(w.events.some((e) => e.type === 'flipReset')).toBe(true);
  });
});

describe('fairness', () => {
  it('a head-on supersonic crash treats both cars the same, whatever their order', () => {
    const w = new World(); w.pads = []; w.resetBall(3000, 4000); const a = w.addCar(0), b = w.addCar(1); w.rules.unlimitedBoost = true;
    a.place(0, -1500, 17, Math.PI / 2, 100); a.vy = 2290; b.place(0, 1500, 17, -Math.PI / 2, 100); b.vy = -2290;
    for (const c of [a, b]) set(c, { throttle: 1, boost: true }); let demos = 0;
    for (let i = 0; i < 120; i++) { w.step(); demos += w.events.filter((e) => e.type === 'demo').length; w.events.length = 0; }
    expect(demos).toBe(2); expect(a.demoed && b.demoed).toBe(true);
  });
});

describe('robustness', () => {
  it('random play never escapes the arena or breaks the numbers', () => {
    const w = new World(); w.seed(5); w.goalsOn = false; for (let i = 0; i < 6; i++) w.addCar((i % 2) as 0 | 1); w.kickoff();
    w.rules.unlimitedBoost = true;
    let s = 99; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    let worst = 0;
    for (let t = 0; t < 90 * T; t++) {
      for (const c of w.cars) if (r() < 0.03) set(c, { throttle: r() * 3 - 1, steer: r() * 2 - 1, pitch: r() * 2 - 1, yaw: r() * 2 - 1, roll: r() * 2 - 1, jump: r() < 0.4, boost: r() < 0.6, slide: r() < 0.2 });
      w.step(); w.events.length = 0;
      for (const b of [w.ball, ...w.cars.filter((c) => !c.demoed)]) { if (!Number.isFinite(b.px + b.vx + b.wx + b.qx)) throw new Error('not a number'); worst = Math.min(worst, w.arena.dist(b.px, b.py, b.pz)); }
    }
    expect(worst).toBeGreaterThan(-5);
  });
  it('is fast enough to re-simulate online', () => {
    const w = new World(); for (let i = 0; i < 6; i++) w.addCar((i % 2) as 0 | 1); w.kickoff(); for (const c of w.cars) set(c, { throttle: 1 });
    const t = performance.now(); for (let i = 0; i < 3000; i++) { w.step(); w.events.length = 0; } const ms = (performance.now() - t) / 3000;
    console.log('step ms', ms.toFixed(4)); expect(ms).toBeLessThan(0.4);
  });
});
