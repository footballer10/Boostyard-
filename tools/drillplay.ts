// Scripted driving for the drills a bot does not try by itself (carry, flick, rings, bank), to prove that each one can be done.
// The scripts use only the normal controls. Run with: npx tsx tools/drillplay.ts [drill id]
import { point } from '../src/bots/air';
import { carry } from '../src/bots/carry';
import { HalfFlip } from '../src/bots/moves';
import { Match } from '../src/game/match';
import { noControls } from '../src/sim/car';
import type { Car, Controls } from '../src/sim/car';
import type { World } from '../src/sim/world';
import { DRILLS } from '../src/training/catalog';
import { DrillScript } from '../src/training/runner';
const look = { body: '', paint: '', accent: '', wheels: '', trail: '', explosion: '' };
type Drive = (c: Car, w: World, t: number, s: DrillScript, o: Controls) => void;
const clamp = (x: number) => Math.max(-1, Math.min(1, x));
// steer towards a point on whatever surface the car is on
function steer(c: Car, x: number, y: number, z: number, o: Controls, gain = 4) {
  const dx = x - c.px, dy = y - c.py, dz = z - c.pz, f = dx * c.fx + dy * c.fy + dz * c.fz, rx = c.uy * c.fz - c.uz * c.fy, ry = c.uz * c.fx - c.ux * c.fz, rz = c.ux * c.fy - c.uy * c.fx, r = dx * rx + dy * ry + dz * rz;
  const a = Math.atan2(r, f); o.steer = clamp(a * gain); return a;
}
const rings = (p: { max?: number; slideAt?: number; air?: boolean; boost?: boolean; vel?: number; need?: number; cut?: number }): Drive => (c, _w, t, s, o) => {
  const i = s.markers.findIndex((q) => q.on), R = s.markers[i]; if (!R) return; const r = { ...R, x: R.x * (p.cut ?? 1) };   // cut = pass on the inside of the rings
  const n = s.markers[i + 1];
  if (p.air && r.z > 200) {
    if (c.onGround) { o.throttle = 1; o.boost = c.pz < 40; steer(c, r.x, r.y, 17, o); if (t > 0.25) o.jump = true; return; }
    const d = Math.hypot(r.x - c.px, r.y - c.py, r.z - c.pz), T = Math.max(0.25, d / Math.max(p.vel ?? 700, c.speed())), ax = (2 * (r.x - c.px - c.vx * T)) / T / T, ay = (2 * (r.y - c.py - c.vy * T)) / T / T, az = (2 * (r.z - c.pz - c.vz * T)) / T / T + 650;
    const L = Math.hypot(ax, ay, az) || 1; point(c, ax / L, ay / L, az / L, o); o.boost = L > (p.need ?? 450) && (ax * c.fx + ay * c.fy + az * c.fz) / L > 0.75; o.jump = t < 0.45; return;
  }
  const a = steer(c, r.x, r.y, r.z, o), v = c.speed(), next = n ? Math.abs(Math.atan2(n.y - r.y, n.x - r.x) - Math.atan2(r.y - c.py, r.x - c.px)) : 0, d = Math.hypot(r.x - c.px, r.y - c.py, r.z - c.pz), slow = Math.abs(a) > 0.5 || (d < 650 && Math.min(next, 6.283 - next) > 1.2), want = slow ? p.slideAt ?? 1300 : p.max ?? 2300;
  o.throttle = v < want ? 1 : v > want + 250 ? -1 : 0; o.boost = p.boost !== false && v < want - 150 && Math.abs(a) < 0.35; o.slide = Math.abs(a) > 1.1 && c.onGround && v > 500; if (!c.onGround) { o.slide = false; point(c, r.x - c.px, r.y - c.py, 0, o); }
};
const flick = (hold: number, press: number, second: number, thr: number): Drive => (c, w, t, _s, o) => {
  carry(c, w, 0, 5200, 1100 + thr, o); if (t > hold) { o.jump = (t < hold + press) || t > hold + second; if (t > hold + second - 0.03) { o.pitch = -1; o.yaw = 0; o.roll = 0; } }
};
const bank = (off: number, speed: number, jump: number): Drive => (c, w, t, _s, o) => {
  const b = w.ball, m = Math.sign(b.px) || 1, X = b.px - m * Math.cos(off) * 95, Y = b.py - Math.sin(off) * 95, d = Math.hypot(b.px - c.px, b.py - c.py);
  steer(c, d > 500 ? b.px - m * Math.cos(off) * 200 : X, d > 500 ? b.py - Math.sin(off) * 200 : Y, 17, o); o.throttle = c.speed() < speed ? 1 : 0; o.boost = c.speed() < speed - 200; if (d < jump) o.jump = true;
};
function run(id: string, f: Drive, seed = 1) {
  const d = DRILLS.find((q) => q.id === id)!, m = new Match({ arena: 'neon', mode: 'soccar', minutes: 0, freeplay: true, seed, cars: [{ id: 0, team: 0, name: 'a', look, bot: true, me: true }] }), s = new DrillScript(d); s.start(m); let a = 1, t = 0; const per: string[] = []; let sc = 0;
  for (let k = 0; k < 120 * 200 && !s.done; k++) {
    if (s.hud!.attempt !== a) { a = s.hud!.attempt; t = 0; } const o = noControls(), c = m.world.cars[0]; f(c, m.world, t, s, o); Object.assign(c.controls, o); t += 1 / 120;
    m.tick(); s.tick(m); for (const e of m.world.events) s.event(e, m); m.world.events.length = 0; m.out.length = 0; if (s.hud!.score !== sc) { sc = s.hud!.score; per.push(`${a}@${t.toFixed(1)}`); }
  }
  return { score: s.result?.score ?? 0, medal: s.result?.medal ?? 0, per: per.join(' '), left: s.markers.filter((q) => q.on).length };
}
const best = (id: string, list: Drive[]) => { let b = { score: -1, medal: 0, per: '', left: 9 }; for (const f of list) { const r = run(id, f); if (process.env.ALL) console.log(r.score, r.per, r.left); if (r.score > b.score || (r.score === b.score && r.left < b.left)) b = r; if (b.medal === 3) break; } return `${id} ${b.score}, medal ${b.medal}, ${b.per} left ${b.left}`; };
const cross = <T,>(...a: T[][]) => a.reduce<T[][]>((p, q) => p.flatMap((x) => q.map((y) => [...x, y])), [[]]);
// fly to where the ball will be T seconds after the start
const meet = (T: number, second: boolean): Drive => (c, w, t, _s, o) => {
  const b = w.ball, d = Math.max(0.12, T - t), x = b.px + b.vx * d, y = b.py + b.vy * d, z = b.pz + b.vz * d - 325 * d * d - 40;
  if (t < 0.1) { o.throttle = 1; o.boost = true; steer(c, x, y, 17, o); return; } o.jump = t < 0.32 || (second && t > 0.36 && t < 0.42);
  const ax = (2 * (x - c.px - c.vx * d)) / d / d, ay = (2 * (y - c.py - c.vy * d)) / d / d, az = (2 * (z - c.pz - c.vz * d)) / d / d + 650, L = Math.hypot(ax, ay, az) || 1;
  if (!(t > 0.33 && t < 0.44)) point(c, ax / L, ay / L, az / L, o); o.boost = L > 350 && (ax * c.fx + ay * c.fy + az * c.fz) / L > 0.8;
};
const half = (): Drive[] => [0.05, 0.3, 0.6].map((back) => { let h: HalfFlip; return (c, w, t, _s, o) => { if (t < 0.01) h = new HalfFlip(0, -3500); if (t < back) { o.throttle = -1; return; } if (t > 2 || (t > back + 0.3 && c.onGround) || h.step(c, w, o)) { const a = steer(c, 0, -3500, 17, o); o.throttle = 1; o.boost = Math.abs(a) < 0.4; } }; });
const plans: Record<string, () => Drive[]> = {
  'carry-1': () => [(c, w, _t, _s, o) => carry(c, w, 0, 5000, 1000, o)], 'carry-2': () => [(c, w, _t, _s, o) => carry(c, w, 0, 5000, 900, o)], pickup: () => [900, 1100].map((v) => (c, w, _t, _s, o) => carry(c, w, 0, 5000, v, o)),
  flick: () => cross([0.15, 0.4, 0.8, 1.2], [0.06, 0.18], [0.1, 0.2, 0.32], [0, 200]).map((q) => flick(q[0], q[1], q[2], q[3])),
  'fast-aerial': () => [1.3, 1.5, 1.7, 1.9, 2.1].flatMap((T) => [meet(T, true), meet(T, false)]),
  bank: () => cross([0.05, 0.2, 0.35, 0.5, 0.65, 0.8], [1200, 1600, 2200], [0, 200]).map((q) => bank(q[0], q[1], q[2])),
  slalom: () => [1700, 2000, 2300, 1400].map((v) => rings({ max: v, slideAt: 1100 })), speedway: () => [1600, 1900, 2200].map((v) => rings({ max: v, slideAt: 1300 })), handbrake: () => cross([1300, 1700, 2200], [500, 700, 900]).map((q) => rings({ max: q[0], slideAt: q[1] })),
  'wall-ride': () => [1400, 1800, 2200].map((v) => rings({ max: v })), 'air-rings': () => [rings({ air: true })], 'air-slalom': () => cross([700, 1000, 1300, 1600], [300, 500, 700, 900], [0.6, 0.4, 0.2]).map((q) => rings({ air: true, vel: q[0], need: q[1], cut: q[2] })), turnaround: () => [...(process.env.REV ? [((_c, _w, _t, _s, o) => { o.throttle = -1; }) as Drive] : []), ...half(), ...[500, 900, 1300, 1700].map((v) => rings({ slideAt: v, boost: false }))],
};
for (const [k, v] of Object.entries(plans)) if (!process.argv[2] || process.argv[2] === k) console.log(best(k, v()));
