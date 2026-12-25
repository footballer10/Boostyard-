// Drives every time trial like a person on a keyboard: late reactions, keys that are only on or off, keys held for a while, sloppy aim.
// npx tsx tools/trialfeel.ts [runs]
import { Match } from '../src/game/match';
import { Pilot } from '../src/training/pilot';
import type { Car } from '../src/sim/car';
import { COURSES, flies, SKIP, targets, TrialScript, trialMedal } from '../src/training/trials';
const info = { id: 0, team: 0 as const, name: 'Sam', look: { body: 'kicker', paint: 'team', accent: 'white', wheels: 'fiver', trail: 'classic', explosion: 'classic' }, bot: false, me: true };
const RUNS = +(process.argv[2] || 24), LEVELS = [['new', 0.28, 0.16, 110], ['decent', 0.2, 0.1, 70], ['good', 0.14, 0.05, 40]] as const;
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
// People steer for where the car will be, not where it was: turn and move it on by most of the reaction time.
function ahead(c: Car, t: number): Car {
  const o = Object.create(c), w = Math.hypot(c.wx, c.wy, c.wz), a = w * t, k = w > 1e-4 ? [c.wx / w, c.wy / w, c.wz / w] : [0, 0, 1], C = Math.cos(a), S = Math.sin(a);
  const turn = (x: number, y: number, z: number) => { const d = (k[0] * x + k[1] * y + k[2] * z) * (1 - C); return [x * C + (k[1] * z - k[2] * y) * S + k[0] * d, y * C + (k[2] * x - k[0] * z) * S + k[1] * d, z * C + (k[0] * y - k[1] * x) * S + k[2] * d]; };
  [o.fx, o.fy, o.fz] = turn(c.fx, c.fy, c.fz); [o.rx, o.ry, o.rz] = turn(c.rx, c.ry, c.rz); [o.ux, o.uy, o.uz] = turn(c.ux, c.uy, c.uz); o.px = c.px + c.vx * t; o.py = c.py + c.vy * t; o.pz = c.pz + c.vz * t; return o;
}
for (const c of COURSES) {
  const t = targets(c); let line = `${c.id.padEnd(9)} medals ${t.map((x) => (x / 1000).toFixed(1)).join('/')}`;
  for (const [name, late, hold, sloppy] of LEVELS) {
    const times: number[] = [], miss: number[] = [], stuck: Record<number, number> = {};
    for (let k = 0; k < RUNS; k++) {
      const m = new Match({ arena: c.arena, mode: 'soccar', minutes: 0, freeplay: true, seed: k + 1, cars: [info] }), s = new TrialScript(c);
      const lines = c.lines.map((l) => [l[0] * 0.5 + rnd() * sloppy, l[1] * 0.5 + rnd() * sloppy, l[2], l[3] * (1 + rnd() * 0.12), l[4]] as typeof l), p = new Pilot(c.gates, lines);
      const q: number[][] = [], n = Math.round(late * 120), held = [0, 0, 0, 0], at = [0, 0, 0, 0], soft = [0, 0, 0, 0]; let thr = 0, jump = false, boost = false, slide = false, low = 0, aim = 0, was = 0; s.start(m);
      for (let i = 0; i < 120 * 90 && !s.result; i++) {
        const me = m.world.cars[0]; if (me.onGround && me.pz < 100) low++; else low = 0; if (s.ring !== was) { was = s.ring; aim = s.ring; }
        // fell out of a climb: carry on to the next ring that can be reached from the ground, as the rules allow
        if (low === 40 && c.gates[s.ring].z > 700 && Math.abs(c.gates[s.ring].x) < 3800) { for (let g = s.ring + 1; g <= Math.min(s.ring + SKIP, c.gates.length - 1); g++) if (c.gates[g].z < 700) { aim = g; break; } }
        const o = p.think(ahead(me, late * 0.85), aim, (g) => flies(c.gates[g])); q.push([o.steer, o.pitch, o.yaw, o.roll, o.throttle, +o.jump, +o.boost, +o.slide]); const d = q.length > n ? q.shift()! : [0, 0, 0, 0, 1, 0, 0, 0];
        for (let a = 0; a < 4; a++) { const key = Math.abs(d[a]) > 0.3 ? Math.sign(d[a]) : 0; if (key !== held[a] && i - at[a] > hold * 120) { held[a] = key; at[a] = i; } const step = 1 / 120 / 0.16; soft[a] += Math.max(-step * (held[a] ? 1 : 2), Math.min(step * (held[a] ? 1 : 2), held[a] - soft[a])); }
        thr = d[4]; jump = d[5] > 0; boost = d[6] > 0; slide = d[7] > 0;
        Object.assign(m.world.cars[0].controls, { steer: soft[0], pitch: soft[1], yaw: soft[2], roll: soft[3], throttle: thr, jump, boost, slide }); s.before(m); m.tick(); s.tick(m); m.world.events.length = 0; m.out.length = 0;
      }
      if (s.result) { times.push(s.result.score); miss.push(s.missed); } else stuck[s.ring] = (stuck[s.ring] || 0) + 1;
    }
    times.sort((a, b) => a - b); const md = [0, 0, 0, 0, 0]; for (const x of times) md[trialMedal(c, x)]++;
    line += `\n   ${name.padEnd(7)} done ${times.length}/${RUNS}  best ${((times[0] || 0) / 1000).toFixed(1)} mid ${((times[times.length >> 1] || 0) / 1000).toFixed(1)}  none/B/S/G/D ${md.join('/')}  missed ${(miss.reduce((a, b) => a + b, 0) / (miss.length || 1)).toFixed(1)}${Object.keys(stuck).length ? '  stuck at ring ' + JSON.stringify(stuck) : ''}`;
  }
  console.log(line);
}
