// Set situations that show how good a bot's hands are: open goals, saves, balls in the air.
//   npx tsx tools/bots-drills.ts            success of every level
//   npx tsx tools/bots-drills.ts shot 8     each try of one drill at level 8
import { fileURLToPath } from 'node:url';
import { World } from '../src/sim/world';
import { Bot } from '../src/bots/bot';
import { Rng } from '../src/bots/util';

export type Drill = 'shot' | 'moving' | 'save' | 'aerial' | 'behind' | 'easy';
export interface Try { ok: boolean; touched: boolean; t: number; text: string }
export function runDrill(kind: Drill, level: number, seed: number, watch?: (w: World, b: Bot) => void): Try {
  const w = new World(), r = new Rng(seed * 101 + kind.length), c = w.addCar(0), b = w.ball; w.seed(seed + 1);
  const bot = new Bot(c.id, { level, style: 'balanced', seed }); let limit = 8, need: 'goal' | 'keep' | 'high' = 'goal';
  if (kind === 'shot') {                        // still ball in front of an open goal
    w.resetBall(r.range(-2600, 2600), r.range(1200, 3600)); const a = r.range(-0.9, 0.9), d = r.range(1500, 2600);
    c.place(b.px - Math.sin(a) * d, b.py - Math.cos(a) * d, 17, Math.PI / 2 - a * 0.5 + r.range(-0.4, 0.4), 40); b.vx = 1; limit = 7;
  } else if (kind === 'moving') {               // ball rolling or bouncing across
    const s = r.next() < 0.5 ? -1 : 1; w.resetBall(s * r.range(1800, 3200), r.range(1000, 3400), r.range(92, 500)); b.vx = -s * r.range(400, 1100); b.vy = r.range(-300, 500); b.vz = r.range(0, 400);
    c.place(r.range(-1500, 1500), r.range(-1800, -200), 17, Math.PI / 2 + r.range(-0.5, 0.5), 50); limit = 8;
  } else if (kind === 'behind') {               // ball behind the car
    w.resetBall(r.range(-1500, 1500), r.range(-500, 1500)); b.vx = 1; c.place(b.px + r.range(-900, 900), b.py + r.range(900, 2000), 17, Math.PI / 2 + r.range(-0.6, 0.6), 40); limit = 11;
  } else if (kind === 'save' || kind === 'easy') {                 // hard shot at our goal, keeper near the line
    w.resetBall(r.range(-1800, 1800), r.range(-1200, 600), r.range(92, 300)); const e = kind === 'easy', T = e ? r.range(2.6, 3.8) : r.range(1.7, 2.5), tx = r.range(-650, 650) * (e ? 0.5 : 1), tz = e ? 95 : r.range(120, 480);
    b.vx = (tx - b.px) / T; b.vy = (-5300 - b.py) / T; b.vz = (tz - b.pz) / T + 325 * T; c.place(r.range(-600, 600), r.range(-4900, -4300), 17, Math.PI / 2 + r.range(-0.5, 0.5), 50); limit = kind === 'easy' ? 6 : 4; need = 'keep'; if (kind === 'easy') { b.pz = 92; b.vz = 0; }
  } else {                                      // high ball, only reachable by flying
    w.resetBall(r.range(-1200, 1200), r.range(500, 2500), r.range(900, 1300)); b.vx = r.range(-200, 200); b.vy = r.range(-200, 300); b.vz = r.range(300, 700);
    const d = r.range(1400, 2200), a = r.range(-0.4, 0.4); c.place(b.px - Math.sin(a) * d, b.py - Math.cos(a) * d, 17, Math.PI / 2 - a, 100); limit = 8; need = 'high';
  }
  let touched = false, ok = need === 'keep', t = limit, high = false;
  for (let n = 0; n < limit * 120; n++) {
    Object.assign(c.controls, bot.think(w)); watch?.(w, bot); w.step();
    for (const e of w.events) {
      if (e.type === 'touch') { touched = true; if (e.z > 480 && !c.onGround) high = true; }
      if (e.type === 'goal') { t = n / 120; ok = e.team === 0; }
    }
    w.events.length = 0;
    if (w.ballGone) break;
    if (need === 'high' && high) { ok = true; t = n / 120; break; }
  }
  return { ok, touched, t, text: '' };
}
export function rate(kind: Drill, level: number, n: number) { let k = 0, tt = 0; for (let i = 0; i < n; i++) { const r = runDrill(kind, level, i + 1); if (r.ok) { k++; tt += r.t; } } return { rate: k / n, time: k ? tt / k : 0 }; }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const kinds: Drill[] = ['shot', 'moving', 'behind', 'easy', 'save', 'aerial'], [k, l, s] = process.argv.slice(2);
  if (k && s) {
    let last = ''; const r = runDrill(k as Drill, Number(l), Number(s), (w, b) => { const c = w.cars[0], st = b.debug.state; if (w.tick % 15 === 0 || st !== last) console.log((w.tick / 120).toFixed(2), `ball ${w.ball.px | 0},${w.ball.py | 0},${w.ball.pz | 0} v ${w.ball.vx | 0},${w.ball.vy | 0},${w.ball.vz | 0} | car ${c.px | 0},${c.py | 0},${c.pz | 0} v${c.forwardSpeed() | 0} h${Math.atan2(c.fy, c.fx).toFixed(2)} b${c.boost | 0}${c.onGround ? '' : '~'} st${c.controls.steer.toFixed(1)} th${c.controls.throttle.toFixed(1)} [${st}] -> ${b.debug.target?.map((x) => x | 0)}`); last = st; }); console.log(r);
  } else if (k) { for (let i = 1; i <= 24; i++) { const r = runDrill(k as Drill, Number(l ?? 8), i); console.log(i, r.ok, r.touched, r.t.toFixed(2)); } }
  else { const o: Record<string, Record<string, string>> = {}; for (let l2 = 1; l2 <= 10; l2++) { o['L' + l2] = {}; for (const q of kinds) { const r = rate(q, l2, 40); o['L' + l2][q] = `${Math.round(r.rate * 100)}% ${r.time.toFixed(1)}s`; } } console.table(o); }
}
