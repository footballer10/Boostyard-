import { expect, it } from 'vitest';
import * as K from '../src/career/index';
import { DIVISIONS } from '../src/career/divisions';

const win = (points: boolean): K.MatchResult => ({ us: 1, them: 0, ...(points ? { points: true } : {}), overtime: false, seconds: 200, me: K.emptyStats(), mates: [], opponents: [], goals: [], possession: 0.5 });
it('a win on points is a win, but not a clean sheet', () => {
  for (const points of [true, false]) { const s = K.newSave('Test', 'new', 5); K.applyQuickMatch(s, win(points), { size: 2, level: 3, mode: points ? 'derby' : 'soccar' }); expect(s.stats.all.wins).toBe(1); expect(s.stats.all.cleanSheets).toBe(points ? 0 : 1); expect(s.stats.all.goalsFor).toBe(points ? 0 : 1); }
});
it('the season payout says what you got, in proper words', () => {
  const s = K.newSave('Test', 'new', 5); s.ranked.season = '2026-11'; Object.assign(s.ranked.s1, { points: 1600, placed: 5, best: 16, top: 16 }); const before = s.coins; K.rollSeason(s, new Date(2026, 11, 2));
  expect(s.ranked.notes).toHaveLength(1); expect(s.ranked.notes[0].text).not.toMatch(/ a epic|undefined/); expect(s.coins).toBeGreaterThan(before);
});
it('Kettle pieces fit in a sentence', () => { for (const d of DIVISIONS) expect(d.piece).not.toMatch(/Kettle/); });
