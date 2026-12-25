// Like cost.ts, but plays the same 60 seconds five times and keeps the quickest time of every frame, so other programs on the machine don't count.
import { Bot } from '../src/bots/bot';
import { World } from '../src/sim/world';
const best: number[] = [];
for (let r = 0; r < 6; r++) {
  const w = new World(); w.seed(3); for (let i = 0; i < 6; i++) w.addCar((i % 2) as 0 | 1); w.kickoff();
  const bots = w.cars.map((c) => new Bot(c.id, { level: 10, style: 'balanced', seed: c.id }));
  for (let i = 0; i < 60 * 60; i++) {
    const t = performance.now();
    for (let k = 0; k < 2; k++) { w.cars.forEach((c, j) => Object.assign(c.controls, bots[j].think(w))); w.step(); }
    const d = performance.now() - t; if (r > 0) best[i] = Math.min(best[i] ?? 1e9, d);
    w.events.length = 0; if (w.ballGone) { w.kickoff(); bots.forEach((b) => b.reset()); }
  }
}
best.sort((a, b) => a - b); console.log('ms per frame: mean', (best.reduce((a, b) => a + b) / best.length).toFixed(3), 'p99', best[Math.floor(best.length * 0.99)].toFixed(2), 'max', best.slice(-4).map((v) => v.toFixed(2)).join(' '));
