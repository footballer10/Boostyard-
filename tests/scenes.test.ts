import { beforeAll, describe, expect, it } from 'vitest';
import * as K from '../src/career/index';
import type { MatchResult, Save } from '../src/career/index';
import { rng } from '../src/career/rng';
import { ACCENTS, BODIES, PAINTS, WHEELS_LIST } from '../src/content/cosmetics';
import { EXPLOSIONS, TRAILS } from '../src/content/fxlist';
import { ScenePlayer, sceneTime } from '../src/game/scene';

beforeAll(() => K.setCatalog({ bodies: BODIES, paints: PAINTS, accents: ACCENTS, wheels: WHEELS_LIST, trails: TRAILS, explosions: EXPLOSIONS }));
const res = (us: number, them: number): MatchResult => ({ us, them, overtime: false, seconds: 240, me: K.emptyStats(), mates: [K.emptyStats(), K.emptyStats()], opponents: [], goals: [], possession: 0.5 });
// Plays a whole career; notes which scenes come between which matches.
function climb(seed: number, p: number) {
  const s = K.newSave('T', 'some', seed), r = rng('climb', seed), seen: string[][] = [[]]; let duel = 0, n = 0;
  while (n < 400) {
    for (let id = K.pendingScene(s); id; id = K.pendingScene(s)) { K.markScene(s, id); seen.at(-1)!.push(id); }
    const st = K.nextStep(s);
    if (st.kind === 'story') K.readCard(s); else if (st.kind === 'event') K.chooseEvent(s, st.event.options.find((o) => (o.cost || 0) <= s.coins)!.id); else if (st.kind === 'drill') K.finishDrill(s, 0); else if (st.kind === 'activity') K.chooseActivity(s, 'skip');
    else if (st.kind === 'champion') break; else { const w = r.chance(p); if (st.setup.fixture.source === 'showdown') { duel++; expect(st.setup.size).toBe(1); expect(st.setup.goalLimit).toBe(5); expect(st.setup.team.id).toBe(s.career.rival); } expect(K.applyResult(s, st.setup, w ? res(3, 1) : res(1, 2)).duplicate).toBeUndefined(); seen.push([]); n++; }
  }
  return { s, seen, duel };
}
const allScenes = (s: Save) => K.storyList(s).map((x) => x.id);
describe('career scenes', () => {
  it('never more than one between two matches (except a trophy scene followed by the next division), and the whole story plays in one climb', () => {
    for (const [seed, p] of [[1, 0.75], [2, 0.5], [3, 0.95]] as const) {
      const { s, seen, duel } = climb(seed, p); expect(s.career.finished).toBe(true); for (const x of seen) if (x.length > 1) { expect(x.length).toBe(2); expect(x.join()).toMatch(/^win\d,hello\d$/); } expect(duel).toBe(1); expect(['won', 'lost']).toContain(s.career.duel);
      const got = seen.flat(); expect(new Set(got).size).toBe(got.length); expect(allScenes(s).filter((x) => !got.includes(x)), `seed ${seed}`).toEqual([]);
      expect(K.storyList(s).every((x) => x.open)).toBe(true); const c = K.loadSave(K.exportSave(s)).career; expect(c.scenes).toEqual(s.career.scenes); expect(c.rival).toBe(s.career.rival);
    }
  });
  it('the rival stays the same all the way', () => { const s = K.newSave('T', 'some', 9); K.startDivision(s, 0); s.rivals.pigeons = { w: 2, l: 0, gf: 8, ga: 1, streak: 2, last: '4-0', lastDivision: 0, grudge: 4, adapted: true }; for (let d = 1; d < 8; d++) { K.startDivision(s, d); expect(s.career.rival).toBe('pigeons'); expect(s.career.teams).toContain('pigeons'); expect(s.career.teams.length).toBe(7); } });
  it('scripts are short, clean, and the cars end up where they should', () => {
    const { s } = climb(1, 0.75), note: string[] = [];
    for (const id of allScenes(s)) for (const f of [K.factsFor(s, id), { ...K.blankFacts(), rival: 'pigeons', w: 4, l: 3, lucky: true, tries: 4, won: true }]) {
      const d = K.buildScene(id, f, { name: 'Longname Sixteen', look: K.defaultLook() }), t = sceneTime(d); note.push(`${id} ${t.toFixed(1)}`);
      expect(t, id).toBeGreaterThan(5); expect(t, id).toBeLessThan(id === 'win7' ? 17.5 : 15.6); expect(JSON.stringify(d)).not.toMatch(/\u2014|\u2013|undefined|NaN|\{\w\}/);
      for (const b of d.beats) { if (b.say) { expect(d.cast[b.say[0]], id).toBeTruthy(); expect(b.say[1].length, b.say[1]).toBeLessThan(150); } for (const a of b.do || []) expect(d.cast[a.c], id).toBeTruthy(); }
      const p = new ScenePlayer(d), { cars } = p.rehearse(); cars.forEach((c, i) => { expect(Math.abs(c.px) < 4000 && Math.abs(c.py) < 5000 && c.pz < 400, `${id} car ${i} at ${c.px | 0} ${c.py | 0} ${c.pz | 0}`).toBe(true); expect(p.actors[i].path.length, `${id} car ${i} still driving, at ${c.px | 0} ${c.py | 0}`).toBe(0); for (let j = 0; j < i; j++) expect(Math.hypot(c.px - cars[j].px, c.py - cars[j].py), `${id} cars ${i} and ${j}`).toBeGreaterThan(110); });
    }
    if (process.env.SHOW) throw new Error(note.filter((_, i) => i % 2 === 0).join(', '));
  });
});
