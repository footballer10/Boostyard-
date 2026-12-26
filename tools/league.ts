// Bots against bots, many matches at once. Examples:
//   npx tsx tools/league.ts ladder            every level against the one below, 1v1 and 2v2
//   npx tsx tools/league.ts ladder 8 5 1      8 matches per pairing, 5 minutes, only 1v1
//   npx tsx tools/league.ts pair 7 5 6 5 2    level 7 against 5, 6 matches of 5 minutes, 2v2
//   npx tsx tools/league.ts vs /path/to/old/src/bots/bot.ts 9 20 4 1   this version against an older copy, same level
//   npx tsx tools/league.ts styles 7 4 5 2    every style at level 7 against balanced
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { playMatch } from './bots-match';
import type { CarStats, MatchResult } from './bots-match';
import type { BotProfile, Style } from '../src/bots/types';
import { STYLES } from '../src/bots/types';
import { T } from '../src/bots/tune';
if (process.env.TUNE) Object.assign(T, JSON.parse(process.env.TUNE));      // try other judgement numbers: TUNE='{"gap":900}'

interface Job { key: string; a: BotProfile; b: BotProfile; size: number; minutes: number; seed: number; old?: string }
const self = fileURLToPath(import.meta.url);
const team = (p: BotProfile, n: number) => Array.from({ length: n }, (_, i) => ({ ...p, style: i && (p as { solo?: boolean }).solo ? 'balanced' as const : p.style, seed: (p.seed ?? 0) + i * 17 }));
async function play(j: Job): Promise<MatchResult> {
  const other = j.old ? (await import(j.old)).Bot : undefined;
  // swap sides every other match
  const r = playMatch(j.seed % 2 ? [team(j.b, j.size), team(j.a, j.size)] : [team(j.a, j.size), team(j.b, j.size)], { minutes: j.minutes, seed: j.seed, other, otherTeam: j.seed % 2 ? 0 : 1 });
  if (j.seed % 2) { r.score.reverse(); r.cars = [...r.cars.slice(j.size), ...r.cars.slice(0, j.size)]; }
  return r;
}
if (process.env.LEAGUE_WORKER) {
  process.on('message', async (j: Job) => { process.send!({ key: j.key, r: await play(j) }); });
} else main();

async function run(jobs: Job[]): Promise<Map<string, MatchResult[]>> {
  const out = new Map<string, MatchResult[]>(); let next = 0, left = jobs.length;
  await new Promise<void>((done) => {
    for (let i = 0; i < Number(process.env.WORKERS ?? 2); i++) {
      const p = fork(self, [], { env: { ...process.env, LEAGUE_WORKER: '1' }, execArgv: process.execArgv });
      const feed = () => { if (next < jobs.length) p.send(jobs[next++]); else p.kill(); };
      p.on('message', (m: { key: string; r: MatchResult }) => { if (!out.has(m.key)) out.set(m.key, []); out.get(m.key)!.push(m.r); feed(); if (--left === 0) done(); });
      feed();
    }
  });
  return out;
}
const avg = (rs: MatchResult[], side: number, size: number, k: keyof CarStats, solo = false) => { let s = 0, n = 0; for (const r of rs) for (let i = 0; i < (solo ? 1 : size); i++) { s += r.cars[side * size + i][k]; n++; } return s / n; };
function row(key: string, rs: MatchResult[], size: number, minutes: number) {
  const solo = key.endsWith('+');        // only the one with the style, against his opposite number
  let w = 0, d = 0, ga = 0, gb = 0, ticks = 0, sec = 0;
  for (const r of rs) { if (r.score[0] > r.score[1]) w++; else if (r.score[0] === r.score[1]) d++; ga += r.score[0]; gb += r.score[1]; ticks += r.ticks; sec += r.seconds; }
  const n = rs.length, per5 = 5 / minutes, f = (x: number, k = 1) => x.toFixed(k), s = (k: keyof CarStats, m = 1, dg = 1) => `${f(avg(rs, 0, size, k, solo) * m, dg)}/${f(avg(rs, 1, size, k, solo) * m, dg)}`;
  return { match: key, win: `${Math.round((100 * (w + d / 2)) / n)}% (${w}-${d}-${n - w - d})`, 'goals/5m': `${f((ga / n) * per5)}-${f((gb / n) * per5)}`, touch: s('touches', per5, 0), shots: s('shots', per5), saves: s('saves', per5), own: s('own', per5, 2),
    speed: s('speed', 1, 0), 'boost%': s('boost', 100, 0), 'stuck%': s('stuck', 100, 2), 'roof%': s('roof', 100, 2), 'air%': s('air', 100, 0), aerial: s('aerials', per5), demo: s('demos', per5), hard: s('hard', per5), pass: s('passes', per5), pads: s('pads', per5, 0), 'empty%': s('empty', 100, 0), tank: s('tank', 1, 0), 'wrong%': s('wrong', 100, 0), 'waste%': s('waste', 100, 1), 'carry%': s('carry', 100, 1), 'us/bot': f((sec * 1e6) / ticks / (2 * size), 0) };
}
async function main() {
  const [mode = 'ladder', ...a] = process.argv.slice(2), num = (i: number, d: number) => (a[i] ? Number(a[i]) : d);
  const jobs: Job[] = [], rows: { key: string; size: number; minutes: number }[] = [];
  let old: string | undefined;
  const add = (key: string, A: BotProfile, B: BotProfile, size: number, n: number, minutes: number) => { rows.push({ key, size, minutes }); for (let i = 0; i < n; i++) jobs.push({ key, a: A, b: B, size, minutes, seed: i + 1, old }); };
  if (mode === 'ladder') {
    const n = num(0, 6), m = num(1, 5), only = num(2, 0), step = num(3, 1);
    for (const size of only ? [only] : [1, 2]) for (let l = 1; l + step <= 10; l++) add(`${size}v${size} L${l + step} v L${l}`, { level: l + step, style: 'balanced' }, { level: l, style: 'balanced' }, size, n, m);
  } else if (mode === 'pair') {
    const A = num(0, 7), B = num(1, 5), size = num(4, 1); add(`${size}v${size} L${A} v L${B}`, { level: A, style: 'balanced' }, { level: B, style: 'balanced' }, size, num(2, 6), num(3, 5));
  } else if (mode === 'vs') {
    old = a[0]; const l = num(1, 9), size = num(4, 1), p: BotProfile = { level: l, style: (a[5] as Style) || 'balanced' }; add(`new L${l} v old`, p, p, size, num(2, 10), num(3, 4));
  } else if (mode === 'styles') {
    const l = num(0, 7), size = num(3, 2); for (const st of (a[4] ? a[4].split(',') : STYLES) as Style[]) add(`L${l} ${st}`, { level: l, style: st }, { level: l, style: 'balanced' }, size, num(1, 4), num(2, 5));
  } else if (mode === 'mixed') {      // one player with the style, the rest balanced
    const l = num(0, 7), size = num(3, 2); for (const st of (a[4] ? a[4].split(',') : STYLES) as Style[]) add(`L${l} ${st}+`, { level: l, style: st, solo: true } as BotProfile, { level: l, style: 'balanced' }, size, num(1, 4), num(2, 5));
  }
  const t = Date.now(), res = await run(jobs);
  console.table(rows.map((r) => row(r.key, res.get(r.key) || [], r.size, r.minutes)).reduce((o, r) => { const { match, ...x } = r; o[match] = x; return o; }, {} as Record<string, unknown>));
  console.log(`${jobs.length} matches in ${((Date.now() - t) / 1000).toFixed(0)} s`);
}
