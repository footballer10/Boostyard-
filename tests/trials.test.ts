import { expect, it } from 'vitest';
import { FLOOR, onRequestGet, onRequestPost } from '../functions/api/scores';
import { packClip, unpackClip } from '../src/net/clipshare';
import { Arena, SOCCAR } from '../src/sim/arena';
import { Match } from '../src/game/match';
import { BALL_N } from '../src/game/snapshot';
import { COURSES, devRun, readRun, targets, trialMedal, TrialScript } from '../src/training/trials';
const me = { id: 0, team: 0 as const, name: 'Sam', look: { body: 'kicker', paint: 'team', accent: 'white', wheels: 'fiver', trail: 'classic', explosion: 'classic' }, bot: false, me: true };
it('every developer time is really driven with normal controls, and the ghost survives the trip through a link', async () => {
  const A = new Arena(SOCCAR); expect(COURSES.length).toBe(8);
  for (const c of COURSES) {
    for (const g of c.gates) expect(A.dist(g.x, g.y, g.z), c.id).toBeGreaterThan(20);
    const r = devRun(c, me)!; expect(r, c.id).toBeTruthy(); expect(r.ms, c.id).toBe(c.dev); expect(r.splits.length).toBe(c.gates.length); const t = targets(c); expect(t[0] > t[1] && t[1] > t[2] && t[2] > t[3]).toBe(true); expect(trialMedal(c, c.dev)).toBe(4); expect(trialMedal(c, t[0] + 1)).toBe(0);
    const z = await packClip({ ...r.clip, name: `trial:${c.id}:${r.ms}` }); expect(z.length, c.id).toBeLessThan(90000);
    const back = readRun(c, await unpackClip(z))!; expect(back, c.id).toBeTruthy(); expect(back.ms, c.id).toBe(c.dev); expect(Math.abs(readRun(c, r.clip)!.ms - c.dev), c.id).toBeLessThan(70); expect(FLOOR[c.id], c.id).toBeGreaterThan(c.dev * 0.5); expect(FLOOR[c.id]).toBeLessThan(c.dev * 0.8);
  }
}, 60000);
// a tiny stand-in for the database that knows the two statements
function fake() { const rows = new Map<string, { name: string; score: number }>(); return { DB: { prepare: (q: string) => ({ run: async () => ({}), bind: (...a: unknown[]) => ({ run: async () => { const k = `${a[0]}|${a[1]}`, old = rows.get(k), s = a[3] as number; if (!old || (/excluded\.score < /.test(q) ? s < old.score : s > old.score)) rows.set(k, { name: a[2] as string, score: s }); }, all: async () => ({ results: [...rows].filter(([k]) => k.startsWith(`${a[0]}|`)).map(([, v]) => v).sort((x, y) => (/ASC, at/.test(q) ? x.score - y.score : y.score - x.score)) }) }) }) } } as never; }
it('time trial boards keep the lowest time, other boards the highest score, and nonsense is refused', async () => {
  const env = fake(), post = async (o: object) => (await onRequestPost({ request: new Request('http://x/api/scores', { method: 'POST', body: JSON.stringify({ id: 'abcdefgh1234', name: 'Sam', ...o }) }), env })).status, get = async (b: string) => ((await (await onRequestGet({ request: new Request(`http://x/api/scores?board=${b}`), env })).json()) as { rows: { score: number }[] }).rows?.map((r) => r.score);
  expect(await post({ board: 'trial:lap', score: 15000 })).toBe(200); await post({ board: 'trial:lap', score: 14000 }); await post({ board: 'trial:lap', score: 20000 }); await post({ board: 'trial:lap', id: 'zzzzzzzz1', score: 13000 }); expect(await get('trial:lap')).toEqual([13000, 14000]);
  expect(await post({ board: 'endless', score: 5 })).toBe(200); await post({ board: 'endless', score: 9 }); await post({ board: 'endless', score: 7 }); expect(await get('endless')).toEqual([9]);
  const day = new Date().toISOString().slice(0, 10); expect(await post({ board: `daily:${day}`, score: 100 })).toBe(200); expect(await post({ board: `shot:${day}`, score: 1001 })).toBe(400); expect(await post({ board: 'shot:2020-01-01', score: 10 })).toBe(400);
  for (const bad of [{ board: 'trial:lap', score: 900 }, { board: 'trial:lap', score: 700000 }, { board: 'trial:moon', score: 20000 }, { board: 'trial:lap ', score: 20000 }, { board: 'trial:lap', score: 'x' }, { board: 'trial:lap', score: -5 }, { board: 'trial:lap', id: 'A', score: 20000 }]) expect(await post(bad)).toBe(400);
});
it('missing a ring costs three seconds but never ends the run, and a shared run counts it too', () => {
  const c = COURSES.find((x) => x.id === 'ladder')!, m = new Match({ arena: c.arena, mode: 'soccar', minutes: 0, freeplay: true, seed: 1, cars: [me] }), s = new TrialScript(c), car = m.world.cars[0]; s.start(m); s.wait = 0; s.tick(m);
  const at = (i: number) => { const g = c.gates[i]; car.px = g.x; car.py = g.y; car.pz = g.z; s.tick(m); };
  at(0); expect(s.ring).toBe(1); at(5); expect(s.ring).toBe(1); at(4); expect(s.ring).toBe(5); expect(s.missed).toBe(3); expect(s.ms).toBeGreaterThan(9000); for (let i = 5; i < c.gates.length; i++) at(i);
  expect(s.result!.score).toBe(s.splits[c.gates.length - 1]); expect(s.splits.length).toBe(c.gates.length);
  const frames = [0, 4, 5, 6, 7, 8, 9, 10, 11], good = devRun(c, me)!.clip, size = good.size, data = new Float32Array(frames.length * size); frames.forEach((g, f) => data.set([c.gates[g].x, c.gates[g].y, c.gates[g].z], f * size + 1 + BALL_N));
  const r = readRun(c, { ...good, data, name: 'trial:ladder:1' } as typeof good)!; expect(r.splits.length).toBe(12); expect(r.ms).toBeGreaterThan(9000);
});
