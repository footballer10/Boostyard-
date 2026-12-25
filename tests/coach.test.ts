import { expect, it } from 'vitest';
import { coach, remember } from '../src/game/coach';
import type { CoachInput } from '../src/game/coach';
import { newStats } from '../src/game/match';
import type { CarStats } from '../src/game/match';
import { DRILLS, TUTORIALS } from '../src/training/catalog';
const good = (): CarStats => ({ ...newStats(), touches: 20, shots: 3, goals: 1, saves: 1, distance: 300 * 1400, slideTime: 9, aerialTouches: 3, airTime: 30, zeroBoostTime: 20 });
const run = (me: Partial<CarStats>, x: Partial<CoachInput> = {}) => coach({ me: 0, stats: [{ ...good(), ...me }, good(), good(), good()], teams: [0, 0, 1, 1], score: [2, 2], seconds: 300, mode: 'soccar', mvp: false, medals: {}, lessons: [], recent: [], ...x });
const ids = (r: ReturnType<typeof run>) => r!.tips.map((t) => t.id);
it('finds the main problem of a match', () => {
  expect(ids(run({ zeroBoostTime: 140 }))[0]).toBe('boost'); expect(run({ zeroBoostTime: 140 })!.tips[0].text).toContain('140 seconds');
  expect(ids(run({ touches: 3 }))[0]).toBe('touches'); expect(ids(run({ saves: 0 }, { score: [1, 6] }))[0]).toBe('saves');
  expect(ids(run({ shots: 7, goals: 0 }))[0]).toBe('finishing'); expect(ids(run({ airTime: 130, aerialTouches: 0 }))[0]).toBe('air');
  expect(ids(run({ roofTime: 40 }))[0]).toBe('roof'); expect(ids(run({ crowdTime: 150 }))[0]).toBe('crowd');
});
it('always has one praise line and one or two tips that lead somewhere real', () => {
  for (const m of [{}, newStats(), { touches: 0, shots: 0, goals: 0 }, { goals: 5 }, { zeroBoostTime: 200, roofTime: 60, touches: 1 }]) for (const mode of ['soccar', 'hoops', 'puck', 'power'] as const) {
    const r = run(m, { mode })!; expect(r.praise.length).toBeGreaterThan(10); expect(r.tips.length).toBeGreaterThan(0); expect(r.tips.length).toBeLessThan(3);
    for (const t of r.tips) { expect((t.kind === 'drill' ? DRILLS : TUTORIALS).some((d) => d.id === t.target), t.target).toBe(true); expect(t.text + r.praise).not.toMatch(/—|NaN|undefined/); }
  }
  for (const id of ['tap-in']) expect(run({ shots: 0, goals: 0 }, { medals: { [id]: 3 } })!.tips[0].target).toBe('penalty');
});
it('never gives the same tip more than twice in a row', () => {
  let recent: string[][] = [], streak: Record<string, number> = {};
  for (let k = 0; k < 40; k++) { const r = run({ zeroBoostTime: 220, touches: 2, shots: 0, goals: 0 }, { recent, medals: {} })!; const now: Record<string, number> = {}; for (const t of r.tips) { now[t.id] = (streak[t.id] || 0) + 1; expect(now[t.id]).toBeLessThan(3); } streak = now; recent = remember(recent, r); }
});
it('says nothing after a few seconds of play', () => { expect(run({}, { seconds: 20 })).toBeNull(); });
