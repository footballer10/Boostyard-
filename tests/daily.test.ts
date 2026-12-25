import { expect, it } from 'vitest';
import { Bot } from '../src/bots/bot';
import { Match } from '../src/game/match';
import { Arena, SOCCAR } from '../src/sim/arena';
import { dailyShot, SHOT_TRIES, shotDrill, shotKey, ShotScript, shotScore, shotScript } from '../src/training/daily';
const day = (i: number) => new Date(Date.UTC(2026, 11, 25 + i)).toISOString().slice(0, 10);
const look = { body: 'wedge', paint: 'team', accent: 'white', wheels: 'classic', trail: 'classic', explosion: 'classic' };
function game(key: string) { const d = dailyShot(key); return new Match({ arena: d.arena, mode: 'soccar', minutes: 0, freeplay: true, rules: d.rules, cars: [{ id: 0, team: 0, name: 'x', look, bot: false, me: true }] }); }
function play(m: Match, s: ShotScript, think: (() => object) | null) { s.start(m); for (let t = 0; t < 120 * 130 && !s.done; t++) { if (think) Object.assign(m.world.cars[0].controls, think()); m.tick(); s.tick(m); for (const e of m.world.events) s.event(e); m.world.events.length = 0; m.out.length = 0; } }
it('is the same for everyone on a date, changes every day, and starts inside the arena', () => {
  expect(dailyShot('2027-01-05')).toEqual(dailyShot('2027-01-05')); expect(shotKey(new Date('2027-01-05T23:59:59Z'))).toBe('2027-01-05');
  const A = new Arena(SOCCAR); for (let i = 0; i < 400; i++) { const d = dailyShot(day(i)), s = d.setup; expect(A.dist(s.car[0], s.car[1], 37)).toBeGreaterThan(15); expect(A.dist(s.ball[0], s.ball[1], s.ball[2])).toBeGreaterThan((d.rules.ballRadius || 91) - 2); if (i) expect(d.setup).not.toEqual(dailyShot(day(i - 1)).setup); }
  expect(new Set(Array.from({ length: 10 }, (_, i) => dailyShot(day(i)).name)).size).toBeGreaterThan(5);
});
it('scores a fast, quick goal higher and never above 1000', () => { expect(shotScore(6000, 1, 8)).toBe(1000); expect(shotScore(1000, 8, 8)).toBeLessThan(420); expect(shotScore(3000, 3, 8)).toBeGreaterThan(shotScore(2000, 3, 8)); });
it('never counts a goal the player did not touch, and ends after ten tries', () => { for (let i = 0; i < 10; i++) { const m = game(day(i)), s = new ShotScript(dailyShot(day(i)), 7, 0); play(m, s, null); expect(s.done).toBe(true); expect(s.result.score).toBe(0); expect(s.result.tries).toBe(SHOT_TRIES); } }, 60000);
it('carries on with the tries that are left', () => { const s = shotScript(shotDrill('2027-01-05', 4, 512, false))!; expect(s.hud!.attempt).toBe(5); expect(s.hud!.score).toBe(512); expect(shotScript('shot:nope')).toBeNull(); });
it('can be won on 30 days in a row by a bot with ten tries', async () => {
  const bad: string[] = [], log: string[] = [];
  const N = Number(process.env.DAYS || 30);
  for (let i = 0; i < N; i++) { const key = day(i), m = game(key), s = new ShotScript(dailyShot(key), 0, 0), b = new Bot(0, { level: 10, style: 'balanced', seed: i + 1 }); play(m, s, () => b.think(m.world)); log.push(`${key} ${dailyShot(key).name} ${dailyShot(key).twist?.name || ''} ${s.result.score}`); if (!s.result.score) bad.push(log.at(-1)!); }
  if (process.env.DAYS) (await import('node:fs')).writeFileSync('/tmp/claude-0/s/392814481754/scratchpad/feat/days.txt', log.join('\n')); expect(bad).toEqual([]);
}, 240000);
