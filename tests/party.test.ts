import { expect, it } from 'vitest';
import { makeBot } from '../src/bots/modes';
import { Match } from '../src/game/match';
import type { MatchEvent } from '../src/game/match';
import { modeConfig } from '../src/game/modes';
import { NetPlay } from '../src/net/play';
import { pack, unpack } from '../src/net/state';
import { toMatchResult } from '../src/career/outcome';
import { homingSpeed, KING, onRoof } from '../src/sim/party';
import { defaultRules, World } from '../src/sim/world';
const look = { body: '', paint: '', accent: '', wheels: '', trail: '', explosion: '' }, cars = [0, 1, 2, 3].map((i) => ({ id: i, team: (i % 2) as 0 | 1, name: 'x' + i, look, bot: i > 1, me: false }));
type M = 'derby' | 'king' | 'homing';
const mk = (mode: M, minutes = 5) => new Match({ arena: 'neon', mode, minutes, seed: 4, cars, ...modeConfig({ arena: 'neon', mode, minutes, slots: [], kind: 'quick' }) });
const go = (m: Match) => { while (m.phase === 'countdown') m.tick(); m.out.length = 0; for (const c of m.world.cars) c.place(-2200 + c.id * 300, 2500, 17, 0, 0); };
const run = (m: Match, n: number, out: MatchEvent[] = []) => { for (let i = 0; i < n; i++) { m.tick(); out.push(...m.out); m.out.length = 0; m.world.events.length = 0; } return out; };
const ram = (m: Match, a: number, b: number, v: number) => { const A = m.world.cars[a], B = m.world.cars[b]; m.world.party.guard.fill(0); B.place(0, 0, 17, 0, 0); A.place(-260, 0, 17, 0, 0); A.vx = v; A.supersonic = v > 2200; A.bumpCd = 0; B.demoed = false; };

it('demolition: a wreck is worth 3, a hard hit 1, a soft push nothing', () => {
  const m = mk('derby'); go(m); expect(m.world.ballGone).toBe(true); expect(m.world.arena.shape.goalD).toBe(0);
  ram(m, 0, 1, 700); run(m, 60); expect(m.score).toEqual([0, 0]);
  ram(m, 0, 1, 1500); run(m, 40); expect(m.score).toEqual([1, 0]); run(m, 120);
  ram(m, 1, 0, 2250); run(m, 20); expect(m.score).toEqual([1, 3]); expect(m.stats[1].demos).toBe(1); expect(m.world.cars[0].demoed).toBe(true);
  run(m, 200); expect(m.world.cars[0].demoed).toBe(false); expect(m.phase).toBe('play');
});
it('demolition: the best run is wanted, counts double, and ends with a wreck', () => {
  const m = mk('derby'), out: MatchEvent[] = []; go(m);
  for (let i = 0; i < 2; i++) { ram(m, 0, 1, 2250); run(m, 230, out); } expect(m.score[0]).toBe(6); expect(m.world.party.wanted).toBe(0); expect(out.some((e) => e.type === 'wanted' && e.car === 0)).toBe(true);
  ram(m, 1, 0, 2250); run(m, 20, out); expect(m.score[1]).toBe(6); expect(m.stats[1].wanted).toBe(1); expect(m.world.party.wanted).toBe(1);
});
it('demolition: team mates score nothing, and a car that just came back is safe', () => {
  const m = mk('derby'); go(m); ram(m, 0, 2, 2250); run(m, 30); expect(m.score).toEqual([0, 0]);
  ram(m, 0, 1, 2250); m.world.party.guard[1] = 1; run(m, 20); expect(m.world.cars[1].demoed).toBe(false);
});
it('demolition: level at full time means sudden death', () => {
  const m = mk('derby'); go(m); m.clock = 0.05; const out = run(m, 20); expect(out.some((e) => e.type === 'overtime')).toBe(true); go(m); ram(m, 0, 1, 1500); run(m, 40); expect(m.phase).toBe('over'); expect(m.winner).toBe(0);
});
it('king: a point a second while the ball is close, nothing when it gets away', () => {
  const m = mk('king'), w = m.world, c = w.cars[0]; go(m); const near = () => { c.place(0, 0, 17, 0, 0); w.resetBall(170, 0); w.ball.vx = 1; w.ball.lastCar = 0; w.ball.lastTeam = 0; c.lastTouch = w.tick; };
  for (let i = 0; i < 300; i++) { if (i % 30 === 0) near(); m.tick(); } expect(m.score).toEqual([2, 0]); expect(w.party.hold).toBe(0);
  w.ball.px = 2000; w.ball.vx = 0; run(m, 100); expect(w.party.hold).toBe(-1); const s = m.score[0]; run(m, 240); expect(m.score[0]).toBe(s);
});
it('king: the roof counts double, and the target ends the match', () => {
  const m = mk('king'), w = m.world, c = w.cars[0]; go(m); for (let i = 0; i < 240; i++) { c.place(0, 0, 17, 0, 0); w.ball.px = 10; w.ball.py = 0; w.ball.pz = 148; w.ball.vx = w.ball.vy = 0; w.ball.vz = 1; w.ball.lastCar = 0; w.ball.lastTeam = 0; c.lastTouch = w.tick; m.tick(); }
  expect(onRoof(w)).toBe(true); expect(m.score[0]).toBe(3); w.party.meter[0] = KING.target - 0.5; m.score[0] = KING.target - 1; c.lastTouch = w.tick; run(m, 120); expect(m.phase).toBe('over'); expect(m.winner).toBe(0);
});
it('homing: the ball bends to the goal of the side that is attacked, and turns when it is caught', () => {
  const m = mk('homing'), w = m.world, b = w.ball; go(m); b.lastTeam = 0; b.pz = 400; b.vx = 900; b.vz = 200; run(m, 240); expect(b.vy).toBeGreaterThan(200);
  const v = b.vy; b.lastTeam = 1; run(m, 1); expect(w.party.rally).toBe(1); expect(b.vy).toBeLessThan(-0.3 * v); expect(homingSpeed(6)).toBeGreaterThan(homingSpeed(1)); for (let i = 0; i < 1800 && !m.score[1]; i++) run(m, 1); expect(m.score[1]).toBe(1); while (m.phase !== 'play') m.tick(); expect(w.party.rally).toBe(0);
});
it('the new rules are off in normal matches', () => {
  const r = defaultRules(); expect([r.derby, r.king, r.homing]).toEqual([false, false, false]); const w = new World(); w.addCar(0); w.ball.vx = 500; w.ball.lastTeam = 0; for (let i = 0; i < 60; i++) w.step(); expect(w.ball.vy).toBe(0); expect(w.ballGone).toBe(false); expect(w.party.rally).toBe(0);
});
it('points do not count as goals in the career books', () => {
  const m = mk('derby'); m.score = [31, 44]; const o = { finished: true, score: m.score, myTeam: 0 as const, overtime: false, goals: [], slots: cars.map((info) => ({ info })), stats: m.stats, seconds: 300, mvp: 0, points: true }, r = toMatchResult(o); expect([r.us, r.them]).toEqual([0, 1]);
});
for (const mode of ['derby', 'king', 'homing'] as const) {
  it(mode + ': a loaded snapshot continues exactly like the original', () => {
    const A = mk(mode), B = mk(mode), bots = cars.map((c) => makeBot(c.id, { level: 8, style: 'balanced', seed: c.id }, mode)); B.remote = true;
    for (let t = 0; t < 120 * 25; t++) { if (A.phase === 'play') bots.forEach((b, i) => Object.assign(A.world.cars[i].controls, b.think(A.world))); A.tick(); A.out.length = 0; A.world.events.length = 0; }
    A.phase = 'play'; unpack(pack(A, 1, 0).slice().buffer, B); expect(B.score).toEqual(A.score); expect(B.world.party.hold).toBe(A.world.party.hold); expect(B.world.party.wanted).toBe(A.world.party.wanted); expect(B.world.party.rally).toBe(A.world.party.rally);
    for (let i = 0; i < 12; i++) { A.world.step(); B.world.step(); } for (let i = 0; i < 4; i++) expect(Math.hypot(A.world.cars[i].px - B.world.cars[i].px, A.world.cars[i].py - B.world.cars[i].py)).toBeLessThan(1); expect(Math.hypot(A.world.ball.px - B.world.ball.px, A.world.ball.py - B.world.ball.py, A.world.ball.pz - B.world.ball.pz)).toBeLessThan(2);
  });
  it(mode + ': a guest sees the same score as the host', () => {
    const H = mk(mode), G = mk(mode); G.remote = true; G.world.goalsOn = false; const h = new NetPlay(true, 0, cars), g = new NetPlay(false, 1, cars), box: { at: number; f: () => void }[] = []; let now = 0, seen = 0, sent = 0;
    const post = (f: () => void) => box.push({ at: now + 35, f }); h.addGuest('g', 1, { relay: false, send: (o) => post(() => g.fromHost(structuredClone(o) as never)), raw: (b) => post(() => g.rawFromHost(b.slice().buffer)) }); g.hostWire = { relay: false, send: (o) => post(() => h.fromGuest('g', o as never)), raw: (b) => post(() => h.rawFromGuest('g', b.slice().buffer)) };
    const hb = [0, 2, 3].map((i) => makeBot(i, { level: 7, style: 'balanced', seed: i }, mode)), gb = makeBot(1, { level: 7, style: 'balanced', seed: 1 }, mode); let acc = 0; const kinds = ['hit', 'hold', 'rally'];
    for (let t = 0; t < 120 * 45; t++) {
      now = t / 0.12; for (let i = 0; i < box.length; i++) if (box[i].at <= now) { box[i].f(); box.splice(i--, 1); }
      if (H.phase === 'play') for (const b of hb) Object.assign(H.world.cars[b.carId].controls, b.think(H.world)); h.before(H, 0); H.tick(); sent += H.out.filter((e) => kinds.includes(e.type)).length; h.after(H); H.out.length = H.world.events.length = 0;
      acc += g.rate; while (acc >= 1) { acc--; if (G.phase === 'play') Object.assign(G.world.cars[1].controls, gb.think(G.world)); g.before(G, 1); G.tick(); g.after(G); seen += G.out.filter((e) => kinds.includes(e.type)).length; G.out.length = G.world.events.length = 0; }
    }
    console.log(mode, H.score.join('-'), G.score.join('-'), 'events', sent, seen, 'correction', (g.corrections.sum / g.corrections.n).toFixed(1)); expect(Math.abs(H.score[0] - G.score[0]) + Math.abs(H.score[1] - G.score[1])).toBeLessThan(3); expect(seen).toBeGreaterThan(sent * 0.9); expect(sent).toBeGreaterThan(1); expect(g.corrections.sum / g.corrections.n).toBeLessThan(30);
  });
}
it('bots of every level take part in every mode', () => {
  for (const mode of ['derby', 'king', 'homing'] as const) for (const level of [1, 5, 10]) {
    const m = mk(mode), w = m.world, bots = cars.map((c) => makeBot(c.id, { level, style: 'balanced', seed: c.id }, mode)); let n = 0; for (let t = 0; t < 120 * 60 && m.phase !== 'over'; t++) { if (m.phase === 'play') bots.forEach((b, i) => Object.assign(w.cars[i].controls, b.think(w))); m.tick(); m.out.length = w.events.length = 0; } for (const s of m.stats) n += mode === 'derby' ? s.pts : s.touches;
    expect(n, `${mode} ${level}`).toBeGreaterThan(1); for (const s of m.stats) expect(s.distance / m.time, `${mode} ${level}`).toBeGreaterThan(300);
  }
});
