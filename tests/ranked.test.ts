import { beforeAll, describe, expect, it } from 'vitest';
import { ACCENTS, BODIES, PAINTS, WHEELS_LIST } from '../src/content/cosmetics';
import { EXPLOSIONS, TRAILS } from '../src/content/fxlist';
import * as K from '../src/career/index';
import type { MatchResult, Save, Size } from '../src/career/index';
import { rng } from '../src/career/rng';

beforeAll(() => K.setCatalog({ bodies: BODIES, paints: PAINTS, accents: ACCENTS, wheels: WHEELS_LIST, trails: TRAILS, explosions: EXPLOSIONS }));
const day = new Date(2026, 11, 10);
const res = (us: number, them: number, x: Partial<MatchResult> = {}): MatchResult => ({ us, them, overtime: false, seconds: 240, me: K.emptyStats(), mates: [], opponents: [], goals: [], possession: 0.5, ...x });
const fresh = (seed = 1, exp: K.Experience = 'new') => { const s = K.newSave('T', exp, seed); K.rollSeason(s, day); return s; };
const one = (s: Save, size: Size, r: MatchResult) => { const m = K.rankedSetup(s, size); K.beginRanked(s, m); return K.applyRanked(s, m, r, day); };
const placed = (points: number) => { const s = fresh(); Object.assign(s.ranked.s1, { points, placed: 5, n: 5 }); return s; };
// A player of a fixed true level: wins as often as the rating formula says.
function ladder(skill: number, size: Size, seed: number, matches: number) {
  const s = fresh(seed, skill > 6 ? 'good' : skill > 3 ? 'some' : 'new'), r = rng('ladder', seed, skill, size), at: number[] = [];
  for (let i = 0; i < matches; i++) {
    const m = K.rankedSetup(s, size), p = K.winChance(skill, m.level, ((m.level - skill) * (size - 1)) / size), won = r.chance(p), ot = r.chance(0.12), d = ot ? 1 : 1 + Math.min(4, Math.floor(-Math.log(1 - r.next()) * 1.3));
    one(s, size, won ? res(d, 0, { overtime: ot }) : res(0, d, { overtime: ot })); at.push(K.rankLevel(s.ranked[`s${size}` as 's1'].points));
  }
  return { s, at };
}
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;

describe('solo ranks', () => {
  it('players settle near their own level within 40 matches', () => {
    const rows: string[] = [];
    for (const size of [1, 2, 3] as Size[]) for (const skill of [1.5, 3, 5, 7, 8.5, 9.8]) {
      const runs = Array.from({ length: 24 }, (_, i) => ladder(skill, size, i + 1, 60).at), a = mean(runs.map((x) => x[24])), b = mean(runs.map((x) => mean(x.slice(34, 44)))), c = mean(runs.map((x) => mean(x.slice(50)))); rows.push(`${size}v${size} skill ${skill}: 25 matches ${a.toFixed(1)}, 40 ${b.toFixed(1)}, 55 ${c.toFixed(1)} ${K.stepName(K.stepOf(((b - 1) / 8.2) * 2100))}`);
      expect(Math.abs(b - Math.min(skill, 9.6)), rows.at(-1)).toBeLessThan(size === 1 ? 1.1 : 1.6);
    }
    if (process.env.SHOW) throw new Error(rows.join('\n'));
  });
  it('the top rank means beating level 9 and better', () => { expect(K.rankLevel(2100)).toBeGreaterThan(9.1); expect(K.rankLevel(2300)).toBeGreaterThan(9.9); const s = placed(2150); expect(K.rankedSetup(s, 1).level).toBeGreaterThanOrEqual(9.2); });
  it('every rank has stronger bots and its own names', () => { const seen = new Set<string>(); let last = 0; for (let k = 0; k < 8; k++) { const l = K.rankLevel(k * 300 + 150); expect(l - last).toBeGreaterThan(k ? 0.6 : 0); last = l; for (const c of [K.RANKS[k].keeper.name, ...K.RANKS[k].cast.map((x) => x[0])]) { expect(seen.has(c), c).toBe(false); seen.add(c); } } });
  it('one bad game never costs a step, three at the floor do', () => { const s = placed(700); expect(one(s, 1, res(0, 6)).change!.saved).toBe(true); expect(s.ranked.s1.points).toBe(700); one(s, 1, res(0, 6)); const c = one(s, 1, res(0, 6)).change!; expect(c.move).toBe('down'); expect(c.stepAfter).toBe(6); });
  it('a new rank needs a promotion match against its keeper', () => {
    const s = placed(890); let c = one(s, 1, res(3, 0)).change!; expect(c.promoReady).toBe(true); expect(c.stepAfter).toBe(8); let m = K.rankedSetup(s, 1); expect(m.promo).toBe(3); expect(m.opponents[0].name).toBe(K.RANKS[3].keeper.name);
    c = one(s, 1, res(0, 1)).change!; expect(c.promo).toBe('lost'); expect(c.stepAfter).toBe(8); expect(s.ranked.s1.promo).toBe(false);
    one(s, 1, res(5, 0)); one(s, 1, res(5, 0)); m = K.rankedSetup(s, 1); expect(m.promo).toBe(3); c = one(s, 1, res(1, 0)).change!; expect(c.move).toBe('rank'); expect(K.stepName(c.stepAfter)).toBe('Steel I');
  });
  it('margin and streaks count, but stay fair', () => { const a = one(placed(450), 1, res(1, 0)).change!.delta, b = one(placed(450), 1, res(6, 0)).change!.delta; expect(b).toBeGreaterThan(a); expect(b).toBeLessThan(a * 2); });
  it('leaving is a loss, also by closing the page, and nothing counts twice', () => {
    const s = placed(550), m = K.rankedSetup(s, 1); K.beginRanked(s, m); const x = K.applyRanked(s, m, res(4, 0, { forfeit: true }), day); expect(x.change!.delta).toBe(-32); expect(K.applyRanked(s, m, res(4, 0), day).change).toBeNull();
    K.beginRanked(s, K.rankedSetup(s, 1)); const t = K.loadSave(K.exportSave(s)); expect(K.settleRanked(t)!.delta).toBeLessThan(0); expect(t.ranked.notes.length).toBe(1); expect(K.settleRanked(t)).toBeNull();
  });
  it('sizes are separate', () => { const s = placed(550); one(s, 2, res(3, 0)); expect(s.ranked.s1.points).toBe(550); expect(s.ranked.s2.placed).toBe(1); });
  it('a season pays once for the best rank and eases the ladder down', () => {
    const s = placed(1550); one(s, 1, res(2, 0)); const coins = s.coins, news = K.rollSeason(s, new Date(2027, 0, 2)); expect(s.coins).toBeGreaterThan(coins); expect(s.titles).toContain('Nitro of December'); expect(news.length).toBeGreaterThan(1);
    expect(s.ranked.s1.points).toBe(1440); expect(s.ranked.s1.best).toBe(-1); expect(K.rollSeason(s, new Date(2027, 0, 3))).toEqual([]); expect(K.rollSeason(s, new Date(2026, 5, 3))).toEqual([]);
  });
  it('old and broken saves are repaired', () => {
    const s = K.newSave('T'), old = JSON.parse(K.exportSave(s)); delete old.ranked; expect(K.loadSave(old).ranked).toEqual(K.blankRanked());
    old.ranked = { season: 7, s1: { points: -5, placed: 99, promo: true, best: 400 }, s2: 'x', live: 'ranked:9:1', past: [1, null], notes: 'no' }; const f = K.loadSave(old).ranked; expect(f.s1.points).toBe(0); expect(f.s1.promo).toBe(false); expect(f.s1.best).toBe(23); expect(f.s2).toEqual(K.blankRank()); expect(f.past).toEqual([]); expect(f.live).toBe('');
  });
});
