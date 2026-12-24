import { expect, it } from 'vitest';
import { Match } from '../src/game/match';
import { NetPlay } from '../src/net/play';
const look = { body: '', paint: '', accent: '', wheels: '', trail: '', explosion: '' };
const cars = [0, 1, 2, 3].map((i) => ({ id: i, team: (i % 2) as 0 | 1, name: 'p' + i, look, bot: i > 1, me: false }));
function run(ms: number, jitter: number, loss: number, seconds: number) {
  let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, now = { t: 0 }, box: { at: number; f: () => void }[] = [];
  const mk = () => new Match({ arena: 'neon', mode: 'soccar', minutes: 5, seed: 3, cars });
  const H = mk(), G = mk(); G.remote = true; G.world.goalsOn = false;
  const h = new NetPlay(true, 0, cars), g = new NetPlay(false, 1, cars); g.ping = ms * 2;
  const post = (f: () => void, reliable: boolean) => { if (!reliable && r() < loss) return; box.push({ at: now.t + ms + r() * jitter, f }); };
  h.addGuest('g', 1, { relay: false, send: (o) => post(() => g.fromHost(structuredClone(o) as never), true), raw: (b) => post(() => g.rawFromHost(b.slice().buffer), false) });
  g.hostWire = { relay: false, send: (o) => post(() => h.fromGuest('g', o as never), true), raw: (b) => post(() => h.rawFromGuest('g', b.slice().buffer), false) };
  const drive = (m: Match, i: number, seed: number) => { const c = m.world.cars[i], b = m.world.ball, q = Math.sin(now.t / 400 + seed), a = Math.atan2(b.py - c.py, b.px - c.px) - Math.atan2(c.fy, c.fx); Object.assign(c.controls, { throttle: 1, steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)) * 2)), jump: q > 0.9, boost: q > 0.2, pitch: -0.5, yaw: 0, roll: 0, slide: false }); };
  let acc = 0, goals = 0;
  for (let t = 0; t < seconds * 1000; t += 1000 / 120) {
    now.t = t; for (let i = box.length - 1; i >= 0; i--) if (box[i].at <= t) { box[i].f(); box.splice(i, 1); }
    drive(H, 0, 0); drive(H, 2, 2); drive(H, 3, 3); h.before(H, 0); H.tick(); h.after(H); H.out.length = 0; H.world.events.length = 0;
    acc += g.rate; while (acc >= 1) { acc--; drive(G, 1, 1); g.before(G, 1); G.tick(); g.after(G); goals += G.out.filter((e) => e.type === 'goalScored').length; G.out.length = 0; G.world.events.length = 0; }
  }
  return { mean: g.corrections.sum / g.corrections.n, max: g.corrections.max, score: [H.score.join(), G.score.join()], goals, hg: H.goals.length, ahead: g.tick - h.tick };
}
it('online play stays close to the host, with delay, jitter and loss', () => {
  const a = run(30, 8, 0.01, 60), b = run(80, 25, 0.03, 60); console.log(a, b);
  expect(a.mean).toBeLessThan(15); expect(b.mean).toBeLessThan(45); expect(a.goals).toBe(a.hg); expect(b.goals).toBe(b.hg); expect(a.ahead).toBeGreaterThan(3); expect(b.ahead).toBeLessThan(40);
});
