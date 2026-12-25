import { expect, it } from 'vitest';
import { RIVALS } from '../src/bots/rivals';
import { bossOf } from '../src/career/divisions';
import { HORNS, PERSONAS, SHARED } from '../src/content/chatter';
import { ACCENTS } from '../src/content/cosmetics';
import { TRAILS } from '../src/content/fxlist';
import type { PlayerSlot } from '../src/game/api';
import { Chatter, GAP } from '../src/game/chatter';
it('every moment has 8+ lines, every rival and boss 3+ of their own, all short, clean and different', () => {
  for (const [k, l] of Object.entries(SHARED)) expect(l.length, k).toBeGreaterThanOrEqual(8);
  const names = [...RIVALS.map((r) => r.name), ...Array.from({ length: 8 }, (_, d) => bossOf(d).players[0])]; expect(names.length).toBe(36);
  const all = Object.values(SHARED).flat(), sig = new Set<string>();
  for (const n of names) { const p = PERSONAS[n]; expect(p, n).toBeTruthy(); const own = Object.values(p.lines).flat(); expect(own.length, n).toBeGreaterThanOrEqual(3); all.push(...own); expect(ACCENTS.some((a) => a.id === p.accent) && TRAILS.some((t) => t.id === p.trail) && !!HORNS[p.horn[0]], n).toBe(true); sig.add(p.horn.join()); }
  expect(sig.size).toBeGreaterThan(33);
  expect(new Set(all).size).toBe(all.length); expect(all.filter((x) => x.length > 62 || /[\u2013\u2014]/.test(x))).toEqual([]);
});
const slot = (id: number, team: 0 | 1, name: string, bot = true): PlayerSlot => ({ info: { id, team, name, bot, me: !bot, look: {} as never } });
it('talks at most once in 12 seconds, never repeats, and people never speak', () => {
  for (let run = 0; run < 30; run++) {
    const c = new Chatter([slot(0, 0, 'Me', false), slot(1, 1, 'Echo'), slot(2, 1, 'Rex Ruckus'), slot(3, 0, 'Dot')], 0), said: { t: number; text: string; who: number }[] = []; c.kickoff();
    for (let t = 0; t < 400; t += 0.1) {
      const s = c.tick(0.1); if (s) said.push({ ...s, t });
      if (Math.random() < 0.02) c.goal({ team: Math.random() < 0.5 ? 0 : 1, scorer: Math.floor(Math.random() * 4), assist: -1, own: false, time: t, speed: 1, overtime: false, tags: [], recTime: 0 }); if (Math.random() < 0.03) c.demo(2, 0); if (Math.random() < 0.02) c.demo(0, 2); if (Math.random() < 0.02) c.save(1); c.clock(300 - t, [1, 1]);
    }
    expect(said.length).toBeGreaterThan(5); expect(new Set(said.map((s) => s.text)).size).toBe(said.length); expect(said.every((s) => s.who === 1 || s.who === 2)).toBe(true);
    for (let i = 1; i < said.length; i++) expect(said[i].t - said[i - 1].t).toBeGreaterThan(GAP - 0.7);
    expect(said.filter((s) => s.who === 1).every((s) => s.text.startsWith('...'))).toBe(true);
  }
});
