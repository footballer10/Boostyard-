// Compares our physics with the reference simulation, scenario by scenario.
// usage: tsx tools/refcheck.ts write <file>  |  tsx tools/refcheck.ts compare <file> <reference output> [name]
import { readFileSync, writeFileSync } from 'node:fs';
import { World } from '../src/sim/world';
type I = [t: number, car: number, throttle: number, steer: number, pitch: number, yaw: number, roll: number, jump: number, boost: number, slide: number];
interface S { n: number; b?: number[]; c: number[][]; i: I[] }
const FAR = [0, 3000, 91.25, 0, 0, 0];
const g = (x = 0, y = 0, yaw = 0, vx = 0, vy = 0, boost = 100, team = 0) => [x, y, 17, yaw, 0, 0, vx, vy, 0, boost, team];
export const SC: Record<string, S> = {
  throttle: { n: 480, c: [g()], i: [[0, 0, 1, 0, 0, 0, 0, 0, 0, 0]] },
  boost: { n: 360, c: [g()], i: [[0, 0, 1, 0, 0, 0, 0, 0, 1, 0]] },
  reverse: { n: 240, c: [g()], i: [[0, 0, -1, 0, 0, 0, 0, 0, 0, 0]] },
  brake: { n: 120, c: [g(0, 0, 0, 1400)], i: [[0, 0, -1, 0, 0, 0, 0, 0, 0, 0]] },
  coast: { n: 240, c: [g(0, 0, 0, 1000)], i: [] },
  steer: { n: 360, c: [g(0, 0, 0, 1000)], i: [[0, 0, 1, 1, 0, 0, 0, 0, 0, 0]] },
  steerSlow: { n: 240, c: [g()], i: [[0, 0, 1, -1, 0, 0, 0, 0, 0, 0]] },
  steerBoost: { n: 360, c: [g(0, 0, 0, 1800)], i: [[0, 0, 1, 1, 0, 0, 0, 0, 1, 0]] },
  slide: { n: 240, c: [g(0, 0, 0, 1300)], i: [[0, 0, 1, 1, 0, 0, 0, 0, 0, 1], [90, 0, 1, 0, 0, 0, 0, 0, 0, 0]] },
  tapJump: { n: 180, c: [g()], i: [[0, 0, 0, 0, 0, 0, 0, 1, 0, 0], [3, 0, 0, 0, 0, 0, 0, 0, 0, 0]] },
  holdJump: { n: 240, c: [g()], i: [[0, 0, 0, 0, 0, 0, 0, 1, 0, 0], [40, 0, 0, 0, 0, 0, 0, 0, 0, 0]] },
  doubleJump: { n: 300, c: [g()], i: [[0, 0, 0, 0, 0, 0, 0, 1, 0, 0], [26, 0, 0, 0, 0, 0, 0, 0, 0, 0], [40, 0, 0, 0, 0, 0, 0, 1, 0, 0], [44, 0, 0, 0, 0, 0, 0, 0, 0, 0]] },
  frontFlip: { n: 300, c: [g(0, 0, 0, 1000)], i: [[0, 0, 1, 0, 0, 0, 0, 1, 0, 0], [6, 0, 1, 0, 0, 0, 0, 0, 0, 0], [12, 0, 1, 0, -1, 0, 0, 1, 0, 0], [16, 0, 1, 0, 0, 0, 0, 0, 0, 0]] },
  sideFlip: { n: 300, c: [g(0, 0, 0, 1500)], i: [[0, 0, 1, 0, 0, 0, 0, 1, 0, 0], [6, 0, 1, 0, 0, 0, 0, 0, 0, 0], [12, 0, 1, 0, 0, 1, 0, 1, 0, 0], [16, 0, 1, 0, 0, 0, 0, 0, 0, 0]] },
  halfFlip: { n: 240, c: [g()], i: [[0, 0, -1, 0, 0, 0, 0, 0, 0, 0], [60, 0, -1, 0, 0, 0, 0, 1, 0, 0], [66, 0, -1, 0, 0, 0, 0, 0, 0, 0], [72, 0, -1, 0, 1, 0, 0, 1, 0, 0], [92, 0, 1, 0, -1, 0, 1, 0, 0, 0], [160, 0, 1, 0, 0, 0, 0, 0, 0, 0]] },
  aerial: { n: 300, c: [g(0, 0, 0, 500)], i: [[0, 0, 1, 0, 1, 0, 0, 1, 1, 0], [24, 0, 1, 0, 1, 0, 0, 0, 1, 0], [30, 0, 1, 0, 0, 0, 0, 1, 1, 0], [34, 0, 1, 0, 0.3, 0.2, 0.5, 0, 1, 0]] },
  airRoll: { n: 100, c: [[0, 0, 1500, 0, 0, 0, 0, 0, 300, 100, 0]], i: [[0, 0, 0, 0, 0, 0, 1, 0, 0, 0], [50, 0, 0, 0, 1, 1, 0, 0, 0, 0]] },
  landing: { n: 300, c: [[0, 0, 400, 0, -0.5, 0.6, 600, 0, 0, 100, 0]], i: [[0, 0, 1, 0, 0, 0, 0, 0, 0, 0]] },
  roof: { n: 300, c: [[0, 0, 60, 0, 0, 3.1, 0, 0, 0, 100, 0]], i: [[120, 0, 1, 0, 0, 0, 0, 1, 0, 0], [130, 0, 1, 0, 0, 0, 0, 0, 0, 0]] },
  hitGround: { n: 240, b: [600, 0, 91.25, 0, 0, 0], c: [g(0, 0, 0, 1500)], i: [[0, 0, 1, 0, 0, 0, 0, 0, 1, 0]] },
  hitOff: { n: 240, b: [600, 50, 91.25, 0, 0, 0], c: [g(0, 0, 0, 1000)], i: [[0, 0, 1, 0, 0, 0, 0, 0, 0, 0]] },
  hitFlip: { n: 240, b: [700, 10, 91.25, 0, 0, 0], c: [g(0, 0, 0, 1400)], i: [[0, 0, 1, 0, 0, 0, 0, 1, 0, 0], [6, 0, 1, 0, 0, 0, 0, 0, 0, 0], [28, 0, 1, 0, -1, 0, 0, 1, 0, 0], [34, 0, 1, 0, 0, 0, 0, 0, 0, 0]] },
  hitIncoming: { n: 200, b: [1200, 0, 300, -1500, 0, 200], c: [g(0, 0, 0, 1000)], i: [[0, 0, 1, 0, 0, 0, 0, 0, 0, 0]] },
  carry: { n: 200, b: [20, 0, 160, 600, 0, 0], c: [g(0, 0, 0, 600)], i: [[0, 0, 0.3, 0, 0, 0, 0, 0, 0, 0]] },
  ballBounce: { n: 480, b: [0, 0, 1000, 800, 0, 0], c: [g(-3000, 0)], i: [] },
  ballRoll: { n: 480, b: [0, 0, 95, 1500, 0, 0], c: [g(-3000, 0)], i: [] },
  bump: { n: 200, c: [g(-900, 0, 0, 1500), g(0, 0, 1.57, 0, 0, 100, 1)], i: [[0, 0, 1, 0, 0, 0, 0, 0, 0, 0]] },
  headOn: { n: 200, c: [g(-900, 0, 0, 1200), g(900, 20, 3.14159, -1200, 0, 100, 1)], i: [[0, 0, 1, 0, 0, 0, 0, 0, 0, 0], [0, 1, 1, 0, 0, 0, 0, 0, 0, 0]] },
};
if (process.argv[2] === 'write') {
  let s = '';
  for (const [k, q] of Object.entries(SC)) {
    s += `S ${k} ${q.n}\nB ${(q.b || FAR).join(' ')}\n`;
    for (const c of q.c) s += `C ${c.join(' ')}\n`;
    for (const i of q.i) s += `I ${i.join(' ')}\n`;
  }
  writeFileSync(process.argv[3], s);
} else if (process.argv[2] === 'compare') {
  const ref: Record<string, number[][]> = {}; let cur = '';
  for (const l of readFileSync(process.argv[4], 'utf8').split('\n')) { if (l.startsWith('S ')) ref[(cur = l.slice(2))] = []; else if (l.trim()) ref[cur].push(l.trim().split(/\s+/).map(Number)); }
  const only = process.argv[5];
  for (const [k, q] of Object.entries(SC)) {
    if (only && only !== k) continue;
    const w = new World(); w.goalsOn = false; w.pads = [];
    w.arena.ray = (_x, _y, z, _a, _b, dz, len) => { if (dz >= -1e-6 || z <= 0) return false; const t = z / -dz; if (t > len) return false; w.arena.t = t; w.arena.nx = w.arena.ny = 0; w.arena.nz = 1; return true; };
    w.arena.dist = (_x, _y, z) => { w.arena.nx = w.arena.ny = 0; w.arena.nz = 1; return (w.arena.d = z); };
    for (const c of q.c) {
      const o = w.addCar(c[10] as 0 | 1); o.px = c[0]; o.py = c[1]; o.pz = c[2]; o.setAngles(c[3], c[4], c[5]); o.vx = c[6]; o.vy = c[7]; o.vz = c[8]; o.boost = c[9];
    }
    const b = q.b || FAR; Object.assign(w.ball, { px: b[0], py: b[1], pz: b[2], vx: b[3], vy: b[4], vz: b[5] });
    let maxP = 0, maxV = 0, maxB = 0, maxBV = 0, li = 0, end = 0;
    for (let t = 0; t < q.n; t++) {
      for (const i of q.i) if (i[0] === t) w.cars[i[1]].controls = { throttle: i[2], steer: i[3], pitch: i[4], yaw: i[5], roll: i[6], jump: !!i[7], boost: !!i[8], slide: !!i[9], item: false };
      w.step();
      const r = ref[k][li];
      if (r && r[0] === t + 1) {
        li++;
        const B = w.ball; maxB = Math.max(maxB, Math.hypot(B.px - r[1], B.py - r[2], B.pz - r[3])); maxBV = Math.max(maxBV, Math.hypot(B.vx - r[4], B.vy - r[5], B.vz - r[6]));
        w.cars.forEach((c, i) => { const o = 10 + i * 14; end = Math.hypot(c.px - r[o], c.py - r[o + 1], c.pz - r[o + 2]); maxP = Math.max(maxP, end); maxV = Math.max(maxV, Math.hypot(c.vx - r[o + 3], c.vy - r[o + 4], c.vz - r[o + 5])); });
        if (only) { const c = w.cars[0], o = 10; const f = (x: number) => x.toFixed(1).padStart(8); console.log(String(t + 1).padStart(4), 'ball', f(B.px), f(r[1]), f(B.pz), f(r[3]), f(B.vx), f(r[4]), f(B.vz), f(r[6]), '| car', f(c.px), f(r[o]), f(c.py), f(r[o + 1]), f(c.pz), f(r[o + 2]), f(c.vx), f(r[o + 3]), f(c.vz), f(r[o + 5]), 'wy', c.wy.toFixed(2), r[o + 7].toFixed(2), 'g', +c.onGround, r[o + 13]); }
      }
    }
    console.log(k.padEnd(12), 'car pos', maxP.toFixed(1).padStart(7), 'vel', maxV.toFixed(1).padStart(7), ' ball pos', maxB.toFixed(1).padStart(7), 'vel', maxBV.toFixed(1).padStart(7));
  }
}
