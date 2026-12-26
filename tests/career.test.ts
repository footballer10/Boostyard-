import { beforeAll, describe, expect, it } from 'vitest';
import { ACCENTS, BODIES, PAINTS, WHEELS_LIST } from '../src/content/cosmetics';
import { EXPLOSIONS, TRAILS } from '../src/content/fxlist';
import * as K from '../src/career/index';
import { allTeams, leagueTeams } from '../src/career/divisions';
import { challengeDefs } from '../src/career/extras';
import { rng } from '../src/career/rng';
import type { MatchResult, MatchSetup, Save } from '../src/career/index';

beforeAll(() => K.setCatalog({ bodies: BODIES, paints: PAINTS, accents: ACCENTS, wheels: WHEELS_LIST, trails: TRAILS, explosions: EXPLOSIONS }));
type R = ReturnType<typeof rng>;
// A believable result: a score, and statistics that fit it.
function play(m: MatchSetup | null, r: R, p: number, mins = m?.minutes || 4, size = m?.size || 2): MatchResult {
  const won = r.chance(p), ot = r.chance(0.12), margin = ot ? 1 : 1 + Math.min(4, Math.floor(-Math.log(1 - r.next()) * 1.3)), lo = m?.goalLimit === 1 ? 0 : Math.floor(r.range(0, 3.4)) + (won ? m?.startScore[1] || 0 : m?.startScore[0] || 0), hi = lo + margin, me = K.emptyStats();
  const us = won ? hi : lo, them = won ? lo : hi, u = us - (m?.startScore[0] || 0), t = them - (m?.startScore[1] || 0), secs = mins * 60 + (ot ? 25 : 0), goals: MatchResult['goals'] = [];
  for (let i = 0; i < u + t; i++) { const mine = i < u, by = !mine ? 'opp' : r.chance(1 / size + 0.1) ? 'me' : 'mate'; goals.push({ t: r.range(5, secs - 1), us: mine, by, assistMe: by === 'mate' && r.chance(0.5), speed: r.range(50, 130) }); }
  goals.sort((a, b) => a.t - b.t); const n = (x: number) => Math.floor(r.range(0, x * 2) * (mins / 4));
  me.goals = goals.filter((g) => g.by === 'me').length; me.assists = goals.filter((g) => g.assistMe).length; me.saves = n(1.6); me.shots = me.goals + n(2); me.touches = 10 + n(12); me.clears = n(1.5); me.passes = n(1.5); me.steals = n(3); me.demos = n(0.5); me.bumps = n(2); me.bigPads = 4 + n(4); me.smallPads = 8 + n(8);
  me.boostUsed = 300 + n(300); me.distance = 3000 * (mins / 4); me.supersonicTime = n(20); me.airTime = 15 + n(20); me.wallTime = n(9); me.slideTime = n(8); me.ballTime = n(45); me.flips = n(20); me.kickoffWins = n(1.7); me.aerialTouches = n(1); me.aerialGoals = r.chance(0.05) ? Math.min(1, me.goals) : 0; me.flipGoals = r.chance(0.3) ? Math.min(1, me.goals) : 0;
  me.fastestGoal = Math.max(0, ...goals.filter((g) => g.by === 'me').map((g) => g.speed!)); me.topBallSpeed = r.range(90, 150); me.score = me.goals * 100 + me.assists * 50 + me.saves * 50 + me.shots * 10 + n(60); me.mvp = won && r.chance(1.3 / (size + 0.5));
  const mate = () => ({ ...K.emptyStats(), goals: goals.filter((g) => g.by === 'mate').length });
  return { us, them, overtime: ot, seconds: secs, me, mates: Array.from({ length: size - 1 }, mate), opponents: [], goals, possession: r.range(0.3, 0.7) };
}
interface Row { div: string; matches: number; losses: number; minutes: number; level: number; coins: number; owned: number; pos: number; medal: string }
// Plays the career the way a sensible person would. p: chance to win, or a function of the match.
function career(p: number | ((s: Save, m: MatchSetup) => number), seed: number, prestige = 0, check = true, exp: K.Experience = 'new') {
  const s = K.newSave('Test', exp, seed), r = rng('test', seed), rows: Row[] = [], kinds = new Set<string>(), day = new Date(2026, 0, 1); let n = 0, wins = 0, mins = 0, spent = 0, steps = 0, longest = 0, since = 0, div = 0, dm = 0, dmin = 0, dl = 0;
  for (; steps < 4000; steps++) {
    const st = K.nextStep(s); kinds.add(st.kind);
    if (st.kind === 'story') { expect(st.card.text.length).toBeGreaterThan(10); K.readCard(s); } else if (st.kind === 'event') { const o = r.pick(st.event.options.filter((x) => (x.cost || 0) <= s.coins)); const g = K.chooseEvent(s, o.id); expect(g.ok).toBe(true); expect(JSON.stringify([st.event.title, st.event.text, st.event.options.map((q) => [q.label, q.hint, q.text]), g])).not.toContain('{m}'); }
    else if (st.kind === 'drill') K.finishDrill(s, r.int(4) as 0 | 1 | 2 | 3);
    else if (st.kind === 'activity') {
      const best = K.market(s).filter((e) => e.affordable && e.overall > Math.min(...s.roster.map((m) => K.overall(m.attrs))) + 4)[0];
      if (best && s.roster.length < K.ROSTER_MAX && r.chance(0.3)) { K.signMate(s, best.mate.id); K.setLineup(s, [...s.roster].sort((a, b) => K.overall(b.attrs) - K.overall(a.attrs)).map((m) => m.id)); }
      const a = r.pick(st.activities.filter((x) => x.cost <= s.coins)), g = K.chooseActivity(s, a.id, { mate: s.lineup[0] }); expect(g.ok, `${a.id}: ${g.text}`).toBe(true);
    } else if (st.kind === 'match') {
      const m = st.setup; if (check) { expect(m.goals.length).toBe(3); expect(new Set(m.goals.map((g) => g.id)).size).toBe(3); expect(m.opponents.length).toBe(m.size); expect(m.teammates.length).toBe(m.size - 1 - (m.twist?.teammatesMissing || 0)); for (const b of [...m.opponents, ...m.teammates]) expect(b.level >= 1 && b.level <= 10).toBe(true); expect(K.matchSetup(s, st.fixture)).toEqual(m); }
      const was = s.career.division, res = play(m, r, typeof p === 'number' ? p : p(s, m)), rep = K.applyResult(s, m, res, day); expect(rep.duplicate).toBeUndefined(); n++; wins += +rep.won; const t = m.minutes * 1.3 + 1.2; mins += t; dm++; dmin += t; dl += +!rep.won; if (n % 8 === 0) day.setDate(day.getDate() + 1);
      since = rep.unlocks.length ? 0 : since + 1; longest = Math.max(longest, since);
      if (check) { expect(K.applyResult(s, m, res, day).duplicate).toBe(true); const tab = K.table(s.career); expect(tab.reduce((a, x) => a + x.pts, 0)).toBe(s.career.results.length * 3); expect(tab.reduce((a, x) => a + x.gd, 0)).toBe(0); expect(tab.every((x) => x.p === s.career.round)).toBe(true); expect(s.coins).toBeGreaterThanOrEqual(0); }
      for (const e of K.shop(s, day)) if (e.item && e.price <= s.coins && !e.sold && r.chance(0.4)) { expect(K.buy(s, e.id, day).ok).toBe(true); spent += e.price; }
      if (s.career.division !== was || s.career.phase === 'done') { const h = s.career.history[s.career.history.length - 1]; rows.push({ div: K.DIVISIONS[div % 8].short, matches: dm, losses: dl, minutes: Math.round(dmin), level: K.levelInfo(s.xp).level, coins: s.coinsEarned, owned: s.owned.length, pos: h.pos, medal: h.medal }); div++; dm = dmin = dl = 0; }
    } else { if (s.career.prestige >= prestige) break; expect(K.startPrestige(s)).toBe(true); }
  }
  return { s, rows, n, wins, mins, spent, steps, longest, kinds };
}
describe('career', () => {
  it('always finishes, at any win rate, with sensible pacing', () => {
    const lines: string[] = [];
    for (const p of [0.3, 0.55, 0.8]) {
      const runs = [1, 2, 3, 4, 5, 6].map((x) => career(p, x * 100 + p * 10)); for (const c of runs) { expect(c.s.career.finished).toBe(true); expect(c.rows.length).toBe(8); expect(c.kinds.has('event') && c.kinds.has('activity')).toBe(true); }
      const avg = (f: (c: (typeof runs)[0]) => number) => runs.reduce((a, c) => a + f(c), 0) / runs.length;
      lines.push(`win ${p * 100}%: ${avg((c) => c.n).toFixed(0)} matches, ${(avg((c) => c.mins) / 60).toFixed(1)} h, longest wait for an item ${avg((c) => c.longest).toFixed(0)} matches, achievements ${avg((c) => Object.values(c.s.achievements).reduce((a, b) => a + b, 0)).toFixed(0)}`);
      for (let d = 0; d < 8; d++) { const a = (k: 'matches' | 'losses' | 'minutes' | 'level' | 'coins' | 'owned' | 'pos') => avg((c) => c.rows[d][k]); lines.push(`  ${runs[0].rows[d].div.padEnd(13)} ${a('matches').toFixed(1)} matches ${a('minutes').toFixed(0)} min  level ${a('level').toFixed(0)}  coins ${a('coins').toFixed(0)}  items ${a('owned').toFixed(0)}  table ${a('pos').toFixed(1)}  ${runs.map((c) => c.rows[d].medal[0]).join('')}`); }
      console.log(lines.splice(0).join("\n")); const mean = avg((c) => c.mins) / 8; if (p === 0.55) { expect(mean).toBeGreaterThan(55); expect(mean).toBeLessThan(95); } expect(mean).toBeLessThan(170); expect(avg((c) => c.longest)).toBeLessThan(18);
    }
    console.log(lines.join('\n'));
  });
  it('keeps games close for players of any skill', () => {
    
    for (const skill of [1.5, 3, 5, 7, 9]) {
      let w = 0, n = 0; for (const seed of [1, 2, 3, 4]) { const c = career((s, m) => K.winChance(skill, m.level, m.mateEdge - (m.twist?.ease || 0)), seed * 7 + skill, 0, false, skill > 6 ? 'good' : skill > 3 ? 'some' : 'new'); w += c.wins; n += c.n; expect(c.s.career.finished).toBe(true); }
      console.log(`skill ${skill}: ${Math.round((w / n) * 100)}% wins, ${n / 4} matches`); expect(w / n).toBeGreaterThan(0.46); expect(w / n).toBeLessThan(0.72);
    }
  });
  it('goes on after the career: encore, endless, cups, daily match', () => {
    const { s } = career(0.7, 5, 1, false), r = rng('after', 1), now = new Date(2026, 5, 3); expect(s.career.prestige).toBe(1); expect(s.career.history.length).toBe(16);
    expect(K.startEndless(s)).toBe(true); let k = 0; while (s.endless.run && k++ < 200) { const c = K.endlessChoices(s); if (c.length) { expect(new Set(c.map((x) => x.id)).size).toBe(3); K.chooseEndless(s, r.pick(c).id); continue; } const f = K.endlessFixture(s)!, m = K.matchSetup(s, f); expect(K.applyResult(s, m, play(m, r, 0.75), now).duplicate).toBeUndefined(); } expect(s.endless.run).toBeNull(); expect(s.endless.best).toBeGreaterThan(0);
    s.coins += 5000; for (const c of K.CUPS) { expect(K.enterCup(s, c.id).ok).toBe(true); for (let i = 0; i < 3; i++) { const m = K.matchSetup(s, K.cupFixture(s)!); expect(m.goals.length).toBe(3); K.applyResult(s, m, play(m, r, 1), now); } expect(s.cup).toBeNull(); expect(s.cupWins[c.id]).toBe(1); }
    for (let d = 1; d < 29; d++) { const day = new Date(2026, 1, d), m = K.matchSetup(s, K.dailyFixture(day)); expect(m.goals.length).toBe(3); K.applyResult(s, m, play(m, r, 0.5), day); }
    expect(s.dailyMatch.key).toBe('2026-02-28');
  });
  it('loses nothing in a save round trip, and repairs damaged saves', () => {
    const s = career(0.55, 9).s; expect(K.loadSave(K.exportSave(s))).toEqual(s);
    const mid = K.newSave('Mid', 'some', 77), r = rng('mid', 1);
    const go = (x: Save, n: number) => { for (let i = 0; i < n; i++) { const st = K.nextStep(x); if (st.kind === 'story') K.readCard(x); else if (st.kind === 'event') K.chooseEvent(x, st.event.options.find((o) => (o.cost || 0) <= x.coins)!.id); else if (st.kind === 'drill') K.finishDrill(x, 1); else if (st.kind === 'activity') K.chooseActivity(x, r.pick(st.activities.filter((a) => a.affordable)).id, { mate: x.roster[0]?.id }); else if (st.kind === 'match') K.applyResult(x, st.setup, play(st.setup, r, 0.5)); } };
    for (let i = 0; i < 40; i++) { go(mid, 3); expect(K.loadSave(K.exportSave(mid))).toEqual(mid); }
    for (const bad of ['', '{', 'null', '[]', '42', undefined, null, {}, { name: 5, coins: 'x', career: 7, roster: [null, 3, { id: 'nobody' }], look: { body: 'gone' } }]) { const x = K.loadSave(bad); go(x, 25); K.careerView(x); K.statsView(x); K.achievements(x); }
    // Throw random rubbish at random places: it must always load and stay playable.
    const junk = [null, -5, 1e99, 'x', [], {}, true, [null], NaN];
    for (let i = 0; i < 400; i++) { const x = JSON.parse(K.exportSave(i % 2 ? mid : s)); for (let k = 0; k < 4; k++) { let o = x; for (let d = 0; d < 5; d++) { const keys = Object.keys(o); if (!keys.length) break; const key = r.pick(keys); if (o[key] && typeof o[key] === 'object' && r.chance(0.7)) o = o[key]; else { o[key] = structuredClone(r.pick(junk)); break; } } } const y = K.loadSave(JSON.stringify(x)); go(y, 6); K.careerView(y); K.statsView(y); K.achievements(y); K.shop(y); K.challenges(y); K.nearGoals(y); K.market(y); K.cupList(y); }
  });
  it('has stable dates and seeds, and complete content', () => {
    const a = new Date(2026, 11, 24, 9), b = new Date(2026, 11, 24, 23); expect(K.dateKey(a)).toBe('2026-12-24'); expect(K.weekKey(a)).toBe('2026-12-21'); expect(K.dailyFixture(a)).toEqual(K.dailyFixture(b));
    expect(challengeDefs('2026-12-24', false)).toEqual(challengeDefs('2026-12-24', false)); expect(challengeDefs('2026-12-24', false)).not.toEqual(challengeDefs('2026-12-25', false)); for (let i = 0; i < 60; i++) for (const c of challengeDefs('d' + i, i % 2 > 0)) { expect(c.text).not.toMatch(/\{n\}|\b1 \w+s\b/); }
    const x = K.newSave('A', 'new', 5), y = K.newSave('A', 'new', 5); y.created = x.created; expect(x).toEqual(y); expect(K.shop(x, a).map((e) => e.id)).toEqual(K.shop(y, b).map((e) => e.id)); const e = K.shop(x, a)[6]; x.coins = 9999; expect(K.buy(x, e.id, a).ok).toBe(true); expect(K.buy(x, e.id, a).ok).toBe(false);
    for (let d = 0; d < 8; d++) expect(leagueTeams(d).length).toBe(7); expect(new Set(allTeams().map((t) => t.name)).size).toBe(64); for (const t of allTeams()) { expect(t.players.length).toBe(3); expect(K.WEAKNESS_TIP[t.weakness], t.id).toBeTruthy(); expect(K.STYLE_TIP[t.style], t.id).toBeTruthy(); }
    expect(K.GOALS.length).toBeGreaterThanOrEqual(40); expect(K.ACHIEVEMENTS.length).toBeGreaterThanOrEqual(60); expect(new Set(K.ACHIEVEMENTS.map((q) => q.id)).size).toBe(K.ACHIEVEMENTS.length); const by = K.allItems().map((i) => K.unlockOf(i.key).by); console.log('items', by.length, Object.entries(by.reduce((o, k) => ({ ...o, [k]: (o[k] || 0) + 1 }), {} as Record<string, number>)).map((q) => q.join(' ')).join(', '));
  });
});

describe('arenas', () => {
  it('uses all eight arenas in the career, and any old save gets a real one in every division', () => {
    expect(K.ARENAS.length).toBe(8); expect(new Set(K.ARENAS).size).toBe(8);
    const s = K.newSave('Test', 'new', 5), old = JSON.parse(JSON.stringify(s)) as Save, seen = new Set<string>();
    for (let d = 0; d < 8; d++) { old.career.division = d; const f = K.careerFixture(old); expect(K.ARENAS).toContain(f.arena); seen.add(f.arena); expect(K.arenasOpen(old)).toContain(f.arena); }
    old.career.finished = true; expect(K.arenasOpen(old).length).toBe(8);
    for (const c of K.CUPS) seen.add(c.arena); for (const a of K.ARENAS) expect(seen).toContain(a);
    for (let i = 0; i < 40; i++) seen.delete(K.dailyFixture(new Date(2026, 0, 1 + i)).arena); expect(seen.size).toBe(0);
  });
});
it('any shop item can be ordered for half as much again, once, and only with enough coins', () => {
  const s = K.newSave('Sam'), it2 = K.allItems().find((i) => K.orderPrice(i.key) > 0 && !s.owned.includes(i.key))!, p = K.orderPrice(it2.key); s.coins = p - 1;
  expect(K.order(s, it2.key).ok).toBe(false); s.coins = p + 5; expect(K.order(s, it2.key).ok).toBe(true); expect(s.coins).toBe(5); expect(s.owned).toContain(it2.key); expect(K.order(s, it2.key).ok).toBe(false);
  const won = K.allItems().find((i) => !K.orderPrice(i.key) && !s.owned.includes(i.key))!; s.coins = 1e6; expect(K.order(s, won.key).ok).toBe(false); expect(s.coins).toBe(1e6);
});
