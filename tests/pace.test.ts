import { expect, test } from 'vitest';
import { Pacer } from '../src/render/pace';
// How many pictures a second are drawn on a screen of `hz`, and how unevenly they are spaced (longest gap divided by shortest).
const run = (hz: number, cap: number, busy = 0) => {
  const p = new Pacer(), at: number[] = []; let t = 1000;
  for (let i = 0; i < hz * 4; i++) { t += 1000 / hz; if (p.due(t, cap)) { at.push(t); if (busy) while (busy > 1000 / hz && t < at[at.length - 1] + busy - 1000 / hz) t += 1000 / hz; } }
  const g = at.slice(40).map((x, i, a) => (i ? x - a[i - 1] : 0)).slice(1); return { fps: 1000 / (g.reduce((a, b) => a + b, 0) / g.length), uneven: Math.max(...g) / Math.min(...g) };
};
test('limiting the pictures per second keeps an even rhythm on every screen', () => {
  for (const [hz, want] of [[60, 60], [50, 50], [75, 75], [90, 90], [120, 60], [144, 72], [165, 55], [240, 60]]) { const r = run(hz, 60); expect(r.fps).toBeCloseTo(want, 0); expect(r.uneven).toBeLessThan(1.05); }
  expect(run(120, 120).fps).toBeCloseTo(120, 0); expect(run(120, 0).fps).toBeCloseTo(120, 0);
  expect(run(120, 60, 16).fps).toBeGreaterThan(58);      // a slow picture on a fast screen is never punished twice
});
