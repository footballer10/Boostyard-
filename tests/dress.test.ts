import { describe, expect, it } from 'vitest';
import * as K from '../src/career';
import { ACCENTS, BODIES, DECALS, PAINTS, PLATES, plateRude, plateWords, raceNumber, TOPPERS, WHEELS_LIST } from '../src/content/cosmetics';
import { EXPLOSIONS, TRAILS } from '../src/content/fxlist';
import { packClip, unpackClip } from '../src/net/clipshare';
import { BALL_N, CAR_N } from '../src/game/snapshot';
import { signature } from '../src/content/chatter';
import { DECAL_IDS } from '../src/render/cars/decals';
import { FITS } from '../src/render/cars/fit';
import { PLATE_IDS } from '../src/render/cars/plates';
import { TOPPER_IDS, topperGeometry } from '../src/render/cars/toppers';
const old = { bodies: BODIES, paints: PAINTS, accents: ACCENTS, wheels: WHEELS_LIST, trails: TRAILS, explosions: EXPLOSIONS };
describe('decals, plates and toppers', () => {
  it('everything in the list can be drawn, on every body', () => {
    expect(DECALS.map((d) => d.id).sort()).toEqual([...DECAL_IDS].sort()); expect(PLATES.map((d) => d.id).sort()).toEqual(['none', ...PLATE_IDS].sort()); expect(TOPPERS.map((d) => d.id).sort()).toEqual(['none', ...TOPPER_IDS].sort());
    expect(Object.keys(FITS).sort()).toEqual(BODIES.map((b) => b.id).sort());
    for (const id of TOPPER_IDS) { const g = topperGeometry(id, '#0066ff', '#ffffff', false)!, p = g.attributes.position; expect(g.index!.count / 3, id).toBeLessThan(6500); for (let i = 0; i < p.count * 3; i++) if (!Number.isFinite(p.array[i])) throw new Error(id); }
  });
  it('new items never move where older items come from', () => {
    K.setCatalog(old); const was = K.allItems().map((i) => [i.key, K.unlockOf(i.key)]); K.setCatalog({ ...old, decals: DECALS, plates: PLATES, toppers: TOPPERS }); for (const [k, u] of was) if (!String(k).endsWith(':none')) expect(K.unlockOf(k as string)).toEqual(u);
    const by = K.allItems().filter((i) => K.EXTRAS.includes(i.kind)).map((i) => K.unlockOf(i.key).by); expect(new Set(by)).toEqual(new Set(['free', 'level', 'shop', 'boss', 'medal']));
  });
  it('old saves load with nothing on, and get what they already earned', () => {
    const s = K.newSave('Sam') as unknown as { xp: number; look: Record<string, unknown>; career: { history: unknown[] } }; s.xp = 5000; s.career.history = [{ division: 0, prestige: 0, medal: 'gold', pos: 1, w: 7, l: 0 }];
    for (const k of ['decal', 'topper', 'plate', 'plateText', 'number']) delete s.look[k]; const n = K.loadSave(JSON.stringify(s)); expect(n.look).toMatchObject({ decal: 'none', topper: 'none', plate: 'none' }); expect(n.owned).toContain('decal:racing'); expect(n.owned).toContain('topper:duck'); expect(n.owned).not.toContain('topper:crown');
    n.look = { ...n.look, topper: 'duck', plateText: 'SAM1', number: 23 }; expect(K.loadSave(K.exportSave(n)).look).toMatchObject({ topper: 'duck', plateText: 'SAM1', number: 23 });
  });
  it('plate letters are clean, whatever arrives', () => {
    expect(plateWords('rusty 7!')).toBe('RUSTY7'); expect(plateWords('grape')).toBe('GRAPE'); expect(plateWords(null)).toBe('BOOST'); expect(plateWords({})).toBe('BOOST'); expect(plateRude('sh1t')).toBe(true); expect(plateWords('sh1t')).toBe('BOOST'); expect(raceNumber('x')).toBe(7); expect(raceNumber(1e9)).toBe(99);
    for (const n of ['Big Dolores', 'Rex Ruckus', 'Zero Nine', 'Prime', 'Miss Magpie']) { const l = signature(K.lookFor(n), n); expect(plateWords(l.plateText)).toBe(l.plateText); expect(TOPPERS.some((t) => t.id === l.topper)).toBe(true); expect(DECALS.some((t) => t.id === l.decal)).toBe(true); }
  });
  it('shared clips keep them, and clips from before still open', async () => {
    const base = { body: 'kicker', paint: 'team', accent: 'white', wheels: 'fiver', trail: 'classic', explosion: 'classic' }, size = 1 + BALL_N + 2 * CAR_N, on = { ...base, decal: 'stars', topper: 'duck', plate: 'classic', plateText: 'SAM1', number: 23 };
    const c = await unpackClip(await packClip({ v: 1, name: 'x', when: 1, arena: 'sunset', mode: 'soccar', pads: 0, size, start: 0, ballRadius: 91, events: [], data: new Float32Array(size * 9), cars: [on, base].map((look, i) => ({ id: i, team: i as 0 | 1, name: 'n', look, bot: false, me: false })) }));
    expect(c.cars[0].look).toEqual(on); expect(c.cars[1].look).toEqual(base);
  });
});
