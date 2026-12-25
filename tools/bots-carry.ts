// Can a bot pick the ball up on its roof and keep it there? npx tsx tools/bots-carry.ts 9 40
import { World } from '../src/sim/world';
import { Bot } from '../src/bots/bot';
import { Rng } from '../src/bots/util';
export function carryTest(level: number, n: number, print = false) {
  let caught = 0, ticks = 0, goals = 0, flicks = 0; const rng = new Rng(5);
  for (let i = 0; i < n; i++) {
    const w = new World(); w.seed(i); const c = w.addCar(0), far = w.addCar(1); far.place(0, 4900, 17, -Math.PI / 2, 33);
    const x = (rng.next() - 0.5) * 3000, y = -2500 + rng.next() * 1500; w.resetBall(x, y, 250 + rng.next() * 500);
    w.ball.vx = (rng.next() - 0.5) * 700; w.ball.vy = 100 + rng.next() * 900; w.ball.vz = rng.next() * 300;
    c.place(x + (rng.next() - 0.5) * 900, y - 900, 17, Math.PI / 2, 50); c.vy = 800;
    const b = new Bot(c.id, { level, style: 'dribbler', seed: i }); let on = 0, fl = false, last = "";
    for (let k = 0; k < 120 * 10 && !w.ballGone; k++) { Object.assign(c.controls, b.think(w)); w.step(); w.events.length = 0; if (b.debug.state === 'dribble') on++; if (b.debug.state === 'flick') fl = true; if (print && (b.debug.state !== last || k % 60 === 0)) console.log(i, k, b.debug.state, 'ball', [w.ball.px - c.px, w.ball.py - c.py, w.ball.pz, w.ball.vy, w.ball.vz].map(Math.round).join(' '), 'car y', Math.round(c.py), 'v', Math.round(c.speed())); last = b.debug.state; }
    if (on > 60) caught++; if (fl) flicks++; ticks += on; if (w.ballGone && w.ball.py > 0) goals++;
  }
  return { caught: caught / n, seconds: ticks / n / 120, flicks: flicks / n, goals: goals / n };
}
if (process.argv[1]?.endsWith('bots-carry.ts')) console.log(carryTest(Number(process.argv[2] ?? 9), Number(process.argv[3] ?? 40), !!process.argv[4]));
