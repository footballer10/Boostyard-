import { describe, expect, it } from 'vitest';
import { World, defaultRules } from '../src/sim/world';
import { Bot } from '../src/bots/bot';
import { STEP, predictorFor } from '../src/bots/predict';
import { BOT_NAMES, RIVALS } from '../src/bots/rivals';
import { LEVEL_NAMES, STYLES, WEAKNESSES } from '../src/bots/types';
import { modeConfig } from '../src/game/modes';
import type { MatchRequest } from '../src/game/api';
import { rate } from '../tools/bots-drills';
import { playMatch } from '../tools/bots-match';

describe('ball prediction', () => {
  it('matches what the ball really does', () => {
    const w = new World(); w.resetBall(-900, 200, 500); w.ball.vx = 1400; w.ball.vy = 1100; w.ball.vz = 700; w.ball.wx = 2;
    const p = predictorFor(w); p.update(); const q = p.now, x = [...q.px], y = [...q.py], z = [...q.pz], t0 = q.t0; let worst = 0;
    for (let i = 0; i < 400 && !w.ballGone; i++) { w.step(); const k = (w.tick - t0) / STEP; if (Number.isInteger(k)) worst = Math.max(worst, Math.hypot(x[k] - w.ball.px, y[k] - w.ball.py, z[k] - w.ball.pz)); }
    expect(worst).toBeLessThan(5);
  });
});

describe('ball skills by level', () => {
  it('open goals: good players score, beginners often miss', () => {
    const a = rate('shot', 9.5, 14).rate, b = rate('shot', 6, 14).rate, c = rate('shot', 1, 14).rate;
    expect(a).toBeGreaterThanOrEqual(0.75); expect(b).toBeGreaterThanOrEqual(0.4); expect(c).toBeLessThan(0.45); expect(c).toBeLessThan(a);
  }, 20000);
  it('crossing balls and saves', () => {
    expect(rate('moving', 9, 12).rate).toBeGreaterThanOrEqual(0.6);
    expect(rate('save', 9, 20).rate).toBeGreaterThanOrEqual(0.7);
    expect(rate('save', 1, 20).rate).toBeLessThan(0.4);
  }, 20000);
  it('high balls: only skilled players get there', () => {
    expect(rate('aerial', 9.5, 14).rate).toBeGreaterThan(0.35);
    expect(rate('aerial', 2, 14).rate).toBeLessThan(0.3);
  }, 20000);
});

describe('matches', () => {
  it('two against two stays lively, nobody gets stuck, thinking is cheap', () => {
    const t = (l: number) => [0, 1].map((seed) => ({ level: l, style: 'balanced' as const, seed }));
    const r = playMatch([t(8), t(7)], { minutes: 2, seed: 3 });
    for (const c of r.cars) { expect(c.stuck).toBeLessThan(0.06); expect(c.speed).toBeGreaterThan(900); expect(c.touches).toBeGreaterThan(3); }
    expect((r.seconds * 1000) / r.ticks / 4).toBeLessThan(0.12);           // milliseconds per car and tick, physics included
  }, 20000);
  it('a much better bot wins', () => {
    let d = 0; for (let s = 1; s <= 3; s++) { const r = playMatch([[{ level: 7, style: 'balanced' }], [{ level: 2, style: 'balanced' }]], { minutes: 3, seed: s }); d += r.score[0] - r.score[1]; }
    expect(d).toBeGreaterThan(3);
  }, 20000);
  it('every mode and odd rules run without trouble', () => {
    const sets: [MatchRequest['mode'], object][] = [['hoops', {}], ['puck', {}], ['power', {}], ['soccar', { gravity: 325 }], ['soccar', { ballRadius: 140 }], ['soccar', { pads: false }]];
    for (const [mode, rules] of sets) {
      const cfg = modeConfig({ mode, rules } as MatchRequest), R = { ...defaultRules(), ...rules, ...cfg.rules };
      const w = cfg.makeWorld ? cfg.makeWorld(R) : new World(R, cfg.shape); w.seed(4);
      const bots = [0, 1, 0].map((t, i) => { const c = w.addCar(t as 0 | 1); return new Bot(c.id, { level: 5 + i, style: STYLES[i * 2], seed: i }); });
      w.kickoff(); let touches = 0;
      for (let n = 0; n < 2400; n++) { bots.forEach((b, i) => Object.assign(w.cars[i].controls, b.think(w))); w.step(); for (const e of w.events) if (e.type === 'touch') touches++; w.events.length = 0; if (w.ballGone) { w.kickoff(); bots.forEach((b) => b.reset()); } }
      expect(touches).toBeGreaterThan(1); for (const c of w.cars) expect(Number.isFinite(c.px + c.vx + c.qx)).toBe(true);
    }
  }, 20000);
});

describe('teamwork', () => {
  it('leaves the ball when a teammate calls for it', () => {
    const go = (call: 'mine' | null) => {
      const w = new World(), me = w.addCar(0), mate = w.addCar(0); w.resetBall(0, 0); w.ball.vx = 5; w.ball.vy = 5;
      mate.place(0, -1800, 17, Math.PI / 2, 40); me.place(700, -2300, 17, Math.PI / 2, 40);
      const b = new Bot(mate.id, { level: 7, style: 'balanced', seed: 1 }); b.call(call, me.id); let touched = false;
      for (let i = 0; i < 300; i++) { Object.assign(mate.controls, b.think(w)); w.step(); for (const e of w.events) if (e.type === 'touch') touched = true; w.events.length = 0; }
      return touched;
    };
    expect(go(null)).toBe(true); expect(go('mine')).toBe(false);
  });
});

describe('playing with a person', () => {
  it('lets the person who goes for the ball have it, and stays off their bumper', () => {
    const go = (told: boolean) => {
      let first = 0, bumps = 0;
      for (let s = 1; s <= 12; s++) {
        const w = new World(), me = w.addCar(0), mate = w.addCar(0); w.seed(s); w.resetBall(0, 600); w.ball.vx = 5; w.ball.vy = 5;
        me.place(-300 + s * 20, -1500, 17, Math.PI / 2, 40); me.vy = 900; mate.place(500, -1500 + s * 12, 17, Math.PI / 2, 60); mate.vy = 900;
        const b = new Bot(mate.id, { level: 7, style: 'balanced', seed: s }); if (told) b.humans = [me.id]; let hit = false;
        for (let i = 0; i < 260 && !hit; i++) { Object.assign(mate.controls, b.think(w)); me.controls.throttle = 1; w.step(); for (const e of w.events) { if (e.type === 'touch') { hit = true; if (e.car === mate.id) first++; } else if (e.type === 'bump') bumps++; } w.events.length = 0; }
      }
      return { first, bumps };
    };
    const r = go(true); expect(r.first).toBeLessThan(3); expect(r.bumps).toBeLessThan(2);
  }, 20000);
  it('hard saves get better step by step, without a jump', () => {
    const r = [3, 4, 5, 6, 7, 9].map((l) => rate('save', l, 50).rate); for (let i = 1; i < r.length; i++) expect(r[i] - r[i - 1]).toBeLessThan(0.32);
    expect(r[1]).toBeGreaterThan(0.12); expect(r[5]).toBeGreaterThan(r[2]);
  }, 30000);
});

describe('characters', () => {
  it('has enough of them, with valid styles and lines', () => {
    expect(RIVALS.length).toBeGreaterThanOrEqual(24); expect(new Set(RIVALS.map((r) => r.id)).size).toBe(RIVALS.length); expect(new Set(BOT_NAMES).size).toBe(BOT_NAMES.length);
    for (const r of RIVALS) { expect(STYLES).toContain(r.style); expect(WEAKNESSES).toContain(r.weakness); for (const k of ['greeting', 'onGoal', 'onSave', 'onLoss'] as const) expect(r.taunts[k].length).toBeGreaterThan(1); }
    for (const s of STYLES) expect(RIVALS.some((r) => r.style === s)).toBe(true);
    expect(LEVEL_NAMES).toHaveLength(10);
  });
});
