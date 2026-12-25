// Real situations, many times, against an older copy or the same bot: goals for and against in the seconds that follow.
//   npx tsx tools/bots-spots.ts 9 300 /path/to/old/src/bots/bot.ts '{"gap":900}' ...     (each JSON is one variant of tune.ts)
import { World } from '../src/sim/world';
import { Bot } from '../src/bots/bot';
import { T } from '../src/bots/tune';
import { Rng } from '../src/bots/util';
export type Spot = 'behind' | 'shadow' | 'even' | 'attack' | 'chase';
export function setSpot(w: World, k: Spot, r: Rng) {
  const [a, b] = w.cars, B = w.ball, s = r.next() < 0.5 ? -1 : 1, up = Math.PI / 2; let x = r.range(-2800, 2800), y = 0;
  const put = (c: typeof a, px: number, py: number, h: number, v: number, bo: number) => { c.place(Math.max(-3900, Math.min(3900, px)), Math.max(-4900, Math.min(4900, py)), 17, h, bo); c.vx = Math.cos(h) * v; c.vy = Math.sin(h) * v; };
  if (k === 'behind') {            // we are past the ball, the other side comes at it
    y = r.range(-2500, 1500); w.resetBall(x, y, 93 + r.next() * 250); B.vx = r.range(-500, 500); B.vy = r.range(-900, 200);
    put(a, x + r.range(-1500, 1500), y + r.range(500, 1800), r.range(-3, 3), r.range(300, 1500), r.range(0, 60)); put(b, x + r.range(-1200, 1200), y + r.range(700, 2400), -up + r.range(-0.6, 0.6), r.range(600, 1600), r.range(0, 60));
  } else if (k === 'shadow') {     // the other side has the ball at its nose, we are home side
    y = r.range(-1500, 2200); w.resetBall(x, y, 93); B.vx = r.range(-300, 300); B.vy = r.range(-1300, -700);
    put(b, x - B.vx * 0.2, y + 260, -up, 1100, r.range(20, 70)); put(a, x * 0.6 + r.range(-600, 600), y - r.range(1300, 2600), -up * s + r.range(-1, 1), r.range(300, 1300), r.range(10, 70));
  } else if (k === 'even') {       // both the same way from it
    y = r.range(-1500, 1500); w.resetBall(x, y, 93 + r.next() * 300); const d = r.range(1000, 2200); put(a, x + r.range(-500, 500), y - d, up, 1100, r.range(0, 60)); put(b, x + r.range(-500, 500), y + d, -up, 1100, r.range(0, 60));
  } else if (k === 'chase') {      // side by side towards our goal
    y = r.range(-2600, 500); w.resetBall(x, y, 93 + r.next() * 200); B.vy = r.range(-1300, -600); B.vx = -Math.sign(x) * r.range(0, 500); put(a, x + s * r.range(300, 900), y + r.range(300, 1000), -up, 1300, r.range(0, 60)); put(b, x - s * r.range(0, 500), y + r.range(500, 1100), -up, 1300, r.range(0, 60));
  } else {                         // we have it, the keeper is home
    y = r.range(-500, 2000); w.resetBall(x, y, 93 + r.next() * 200); B.vy = r.range(300, 1000); put(a, x, y - r.range(500, 1100), up, 1200, r.range(20, 80)); put(b, r.range(-800, 800), r.range(3600, 4800), -up, r.range(0, 600), r.range(20, 80));
  }
}
export function spots(k: Spot, level: number, n: number, Other: typeof Bot = Bot, seconds = 8) {
  let us = 0, them = 0, y = 0;
  for (let i = 1; i <= n; i++) {
    const w = new World(), r = new Rng(i * 57 + k.length); w.seed(i); w.addCar(0); w.addCar(1); setSpot(w, k, r); w.tick = 200;
    const bots = [new Bot(w.cars[0].id, { level, style: 'balanced', seed: i }), new Other(w.cars[1].id, { level, style: 'balanced', seed: i + 5 })];
    for (let t = 0; t < seconds * 120 && !w.ballGone; t++) { for (let j = 0; j < 2; j++) Object.assign(w.cars[j].controls, bots[j].think(w)); w.step(); w.events.length = 0; }
    if (w.ballGone) { if (w.ball.py > 0) us++; else them++; } y += w.ball.py;
  }
  return { us: (100 * us) / n, them: (100 * them) / n, y: y / n };
}
if (process.argv[1]?.endsWith('bots-spots.ts')) void (async () => {
  const [lv, n, old, ...sets] = process.argv.slice(2), Other = old && old !== '-' ? ((await import(old)).Bot as typeof Bot) : Bot;
  const kinds = (process.env.SPOTS?.split(',') ?? ['behind', 'chase', 'shadow', 'even', 'attack']) as Spot[];
  for (const j of sets.length ? sets : ['{}']) {
    const keep = { ...T }; Object.assign(T, JSON.parse(j)); let sum = 0;
    const out = kinds.map((k) => { const q = spots(k, Number(lv), Number(n), Other); sum += q.us - q.them; return `${k} ${q.us.toFixed(0)}-${q.them.toFixed(0)}`; });
    console.log(out.join(' | '), '| net', (sum / kinds.length).toFixed(1), j); Object.assign(T, keep);
  }
})();
