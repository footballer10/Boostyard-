// Finds fast lines for the time trial courses by trying many small changes. npx tsx tools/trials.ts <course|all> [seconds] ; prints dev time and lines.
import { Match } from '../src/game/match';
import type { Line } from '../src/training/pilot';
import { COURSES, pilotFor, TrialScript } from '../src/training/trials';
import type { Course } from '../src/training/trials';
const look = { body: '', paint: '', accent: '', wheels: '', trail: '', explosion: '' };
export function run(c: Course, lines: Line[], limit = 60) {
  const m = new Match({ arena: c.arena, mode: 'soccar', minutes: 0, freeplay: true, seed: 1, cars: [{ id: 0, team: 0, name: 'a', look, bot: false, me: true }] }), s = new TrialScript(c), p = pilotFor(c, lines); s.wait = 0.01; s.start(m); s.wait = 0.01; let last = 0, at = 0;
  for (let k = 0; k < limit * 120 && !s.result; k++) { Object.assign(m.world.cars[0].controls, p.controls(m, s)); s.before(m); m.tick(); s.tick(m); m.world.events.length = 0; m.out.length = 0; if (s.ring !== at) { at = s.ring; last = k; } if (k - last > 600) break; }
  const q = m.world.cars[0], g = c.gates[s.ring]; return { ms: s.result?.score ?? 0, ring: s.ring, cost: s.result ? s.result.score : 1e6 - s.ring * 2e4 + s.ms * 0.1 + (g ? Math.hypot(q.px - g.x, q.py - g.y, q.pz - g.z) * 0.1 : 0) };
}
const sec = Number(process.argv[3] || 20);
for (const c of COURSES) if (process.argv[2] === 'all' || process.argv[2] === c.id) {
  let best: Line[] = c.lines.length ? c.lines : c.gates.map(() => [0, 0, 2300, 1100, 1350]), b = run(c, best); const end = Date.now() + sec * 1000, first = b; let n = 0;
  while (Date.now() < end) {
    const q = best.map((l) => [...l] as Line), k = Math.min(q.length - 1, b.ms ? Math.floor(Math.random() * q.length) : Math.max(0, b.ring - Math.floor(Math.random() * 3))), big = Math.random() < 0.3 ? 3 : 1, N = () => (Math.random() + Math.random() - 1) * big;
    for (const i of Math.random() < 0.4 ? [k, Math.min(q.length - 1, k + 1)] : [k]) { const l = q[i], R = c.gates[i].r * 0.75; if (Math.random() < 0.6) l[0] = Math.round(Math.max(-R, Math.min(R, l[0] + N() * 90))); if (Math.random() < 0.4) l[1] = Math.round(Math.max(-R, Math.min(R, l[1] + N() * 60))); if (Math.random() < 0.5) l[2] = Math.round(Math.max(900, Math.min(2300, l[2] + N() * 300))); if (Math.random() < 0.4) l[3] = Math.round(Math.max(300, Math.min(2600, l[3] + N() * 350))); if (Math.random() < 0.5) l[4] = Math.round(Math.max(700, Math.min(2300, l[4] + N() * 250))); }
    const r = run(c, q); n++; if (r.cost < b.cost) { b = r; best = q; }
  }
  console.log(`${c.id}: first ${first.ms || 'ring ' + first.ring}, best ${b.ms || 'ring ' + b.ring}/${c.gates.length} after ${n} runs\n${c.id} dev: ${b.ms}, lines: ${JSON.stringify(best)}`);
}
