// Plays the extra modes with bots only. Usage: tsx tools/party.ts <derby|king|homing> <levelA> <levelB> <cars> <matches> [minutes]
import { Match } from '../src/game/match';
import { modeConfig } from '../src/game/modes';
import { makeBot } from '../src/bots/modes';
import type { ModeId } from '../src/game/types';
const [mode, A, B, n, games, mins] = [process.argv[2] as ModeId, +process.argv[3], +process.argv[4], +process.argv[5] || 2, +process.argv[6] || 4, +process.argv[7] || 5];
const look = { body: '', paint: '', accent: '', wheels: '', trail: '', explosion: '' }, sum = [0, 0], win = [0, 0]; let secs = 0, ot = 0, alt: Record<string, number> = {}; const state: Record<string, number> = {}; let speed = 0, sup = 0, held = 0, roof = 0, rl = 0, rallies = 0; const each: string[] = [];
for (let g = 0; g < games; g++) {
  const flip = g % 2, cars = Array.from({ length: n * 2 }, (_, i) => ({ id: i, team: (i % 2) as 0 | 1, name: 'b' + i, look, bot: true, me: false }));
  const m = new Match({ arena: 'neon', mode, minutes: mins, seed: 100 + g, cars, ...modeConfig({ arena: 'neon', mode, minutes: mins, slots: [], kind: 'quick' }) }), w = m.world;
  const bots = cars.map((c) => makeBot(c.id, { level: (c.team ^ flip) === 0 ? A : B, style: 'balanced', seed: g * 7 + c.id }, mode));
  for (let t = 0; t < 120 * 60 * (mins + 4) && m.phase !== 'over'; t++) {
    if (m.phase === 'play') bots.forEach((b, i) => { Object.assign(w.cars[i].controls, b.think(w)); if (t % 30 === 0) { const q = b.debug.state; state[q] = (state[q] || 0) + 1; } });
    m.tick(); if (m.phase === 'play') { secs += 1 / 120; if (w.party.hold >= 0) held += 1 / 120; if (w.party.roof > 0.3) roof += 1 / 120; }
    for (const e of m.out) { alt[e.type + ('wreck' in e && e.wreck ? 'W' : '')] = (alt[e.type + ('wreck' in e && e.wreck ? 'W' : '')] || 0) + 1; if (e.type === 'overtime') ot++; if (e.type === 'count' && e.n === 3) bots.forEach((b) => b.reset()); if (e.type === 'goalScored') { rallies++; rl += w.party.rally; } }
    m.out.length = 0; w.events.length = 0;
  }
  const a = m.score[flip], b = m.score[1 - flip]; sum[0] += a; sum[1] += b; if (a > b) win[0]++; else if (b > a) win[1]++; each.push(`${a}-${b}`);
  for (const s of m.stats) { speed += s.distance / m.time; sup += s.superTime / m.time; }
}
console.log(mode, `L${A} v L${B} ${n}v${n}`, 'wins', win.join('-'), 'avg', sum.map((x) => (x / games).toFixed(1)).join(' - '), 'mins', (secs / 60 / games).toFixed(1), 'ot', ot, each.join(' '), 'speed', (speed / games / n / 2).toFixed(0), 'super', (sup / games / n / 2).toFixed(2), 'held', (held / secs).toFixed(2), 'roof', (roof / secs).toFixed(2), 'rally/goal', (rl / Math.max(1, rallies)).toFixed(1));
console.log(' ', JSON.stringify(alt), JSON.stringify(state));
