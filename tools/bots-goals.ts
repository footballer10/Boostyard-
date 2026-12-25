// How goals are conceded: the last seconds of the beaten side. npx tsx tools/bots-goals.ts 9 2 [goals to print] [style] [size]
import { playMatch } from './bots-match';
import type { Style } from '../src/bots/types';
const [lv = '9', mins = '4', show = '4', style = 'balanced', size = '1', seed = '1'] = process.argv.slice(2);
const n = Number(size), team = (s: string) => Array.from({ length: n }, (_, i) => ({ level: Number(lv), style: (i ? 'balanced' : s) as Style, seed: i * 7 }));
type Row = { b: number[]; c: { st: string; x: number; y: number; z: number; v: number; bo: number; team: number }[] };
const log: Row[] = []; let shown = 0, goals = 0, empty = 0, wrong = 0, gone = false; const states: Record<string, number> = {};
const r = playMatch([team(style), team('balanced')], { minutes: Number(mins), seed: Number(seed), watch: (w, bots) => {
  if (w.tick % 12 === 0 && !w.ballGone) { log.push({ b: [w.ball.px, w.ball.py, w.ball.pz, Math.hypot(w.ball.vx, w.ball.vy, w.ball.vz)], c: w.cars.map((c, i) => ({ st: bots[i].debug.state, x: c.px, y: c.py, z: c.pz, v: c.speed(), bo: c.boost, team: c.team })) }); bots.forEach((b, i) => { if (i < n) states[b.debug.state] = (states[b.debug.state] ?? 0) + 1; }); }
  if (w.ballGone && !gone) {
    goals++; const lost = w.ball.py > 0 ? 1 : 0, f = lost ? -1 : 1, i3 = log[log.length - 26], L = i3?.c.find((c) => c.team === lost);
    if (L) { if (L.bo < 15) empty++; if ((L.y - i3.b[1]) * f > 0) wrong++; }
    if (shown++ < Number(show)) { console.log(`--- goal against ${lost ? 'orange' : 'blue'}`); for (let k = Math.max(0, log.length - 46); k < log.length; k += 4) { const q = log[k]; console.log(((log.length - 1 - k) / 10).toFixed(1).padStart(4), `ball ${q.b.map((v) => Math.round(v)).join(' ')}`.padEnd(30), q.c.map((c) => `| ${c.team === lost ? '*' : ' '}${c.st.padEnd(12)} ${Math.round(c.x)} ${Math.round(c.y)} ${Math.round(c.z)} v${Math.round(c.v)} b${Math.round(c.bo)}`.padEnd(44)).join('')); } }
  }
  gone = w.ballGone;
} });
const all = Object.values(states).reduce((a, b) => a + b, 0);
console.log('score', r.score.join('-'), 'goals', goals, '| 2.5 s before, beaten side: empty', empty, 'wrong side', wrong);
console.log(Object.entries(states).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${((100 * v) / all).toFixed(1)}%`).join('  '));
