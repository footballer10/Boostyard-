import { expect, it } from 'vitest';
import { PAD_BUTTONS, PAD_NAMES, stick } from '../src/input/pad';
import { ACTIONS } from '../src/input/keys';
import { applyFilter, FILTERS, photoBox, photoPixels } from '../src/game/photo';
it('stick: nothing inside the dead zone, full lock at the edge, small moves stay small', () => {
  expect(stick(0.1, 0.05, 0.15)).toEqual([0, 0]); expect(stick(1, 0, 0.15)[0]).toBe(1); expect(stick(0.2, 0, 0.15)[0]).toBeLessThan(0.1); expect(stick(0.2, 0, 0.15)[0]).toBeGreaterThan(0); expect(stick(NaN, 0, 0.15)).toEqual([0, 0]);
  const [x, y] = stick(0.75, 0.75, 0.15); expect(Math.hypot(x, y)).toBeCloseTo(1, 1);
});
it('every action has a name on the pad', () => { for (const a of ACTIONS) expect(PAD_NAMES[a]).toBeTruthy(); expect(PAD_BUTTONS.jump).toEqual([0]); });
it('photo sizes and filters', () => {
  expect(photoPixels('hd', 900, 900)).toEqual([1920, 1080]); expect(photoPixels('double', 1280, 720)).toEqual([2560, 1440]); expect(photoPixels('double', 3000, 1000)[0]).toBe(3840);
  expect(photoBox('hd', 1440, 900).h).toBeCloseTo(0.9); expect(photoBox('hd', 2000, 900).w).toBeCloseTo(0.8);
  for (const f of FILTERS) { const d = new Uint8ClampedArray([120, 120, 120, 255]); applyFilter(d, f.m); expect(d[3]).toBe(255); expect(Math.abs((d[0] + d[1] + d[2]) / 3 - 120)).toBeLessThan(25); }
});
