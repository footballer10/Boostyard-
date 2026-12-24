// Processor time of a 3v3 with six strong bots: average and worst per drawn frame (2 physics steps at 60 fps).
import { Bot } from '../src/bots/bot';
import { World } from '../src/sim/world';
const w = new World(); w.seed(3); for (let i = 0; i < 6; i++) w.addCar((i % 2) as 0 | 1); w.kickoff();
const bots = w.cars.map((c) => new Bot(c.id, { level: 9, style: 'balanced', seed: c.id })); const f: number[] = []; let goals = [0, 0];
for (let i = 0; i < 60 * 90; i++) {
  const t = performance.now();
  for (let k = 0; k < 2; k++) { w.cars.forEach((c, j) => Object.assign(c.controls, bots[j].think(w))); w.step(); }
  if (i > 600) f.push(performance.now() - t);
  for (const e of w.events) if (e.type === 'goal') { goals[e.team]++; } w.events.length = 0; if (w.ballGone) { w.kickoff(); bots.forEach((b) => b.reset()); }
}
f.sort((a, b) => a - b); console.log('ms per frame: mean', (f.reduce((a, b) => a + b) / f.length).toFixed(3), 'p99', f[Math.floor(f.length * 0.99)].toFixed(2), 'max', f[f.length - 1].toFixed(2), 'goals', goals.join('-'));
