// Fixtures, table and the matches nobody watches; and the skill rating that keeps games close.
import { DIVISIONS, getTeam } from './divisions';
import { clamp, rng } from './rng';
import type { CareerState, Fixture, Save, TableResult, TableRow, TeamInfo, Twist } from './types';

export const ME = 'me', ROUNDS = 7;
// ---- table: win 3, overtime win 2, overtime loss 1, loss 0 ----
export function table(c: Pick<CareerState, 'teams' | 'results'>, myName = 'Boostyard'): TableRow[] {
  const rows = [ME, ...c.teams].map((id): TableRow => {
    const t = id === ME ? null : getTeam(id);
    return { pos: 0, id, name: t?.name || myName, short: t?.short || 'YOU', colors: t?.colors || ['#1f8fff', '#ffffff'], me: !t, p: 0, w: 0, otw: 0, otl: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: 0, form: '' };
  });
  for (const r of c.results) for (const [id, f, a] of [[r.a, r.ga, r.gb], [r.b, r.gb, r.ga]] as [string, number, number][]) {
    const x = rows.find((q) => q.id === id); if (!x) continue;
    const w = f > a; x.p++; x.gf += f; x.ga += a; x.gd = x.gf - x.ga; x.form += w ? 'W' : 'L';
    if (w) { x.pts += r.ot ? 2 : 3; if (r.ot) x.otw++; else x.w++; } else { x.pts += r.ot ? 1 : 0; if (r.ot) x.otl++; else x.l++; }
  }
  rows.sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || (a.me ? -1 : b.me ? 1 : a.id < b.id ? -1 : 1));
  rows.forEach((r, i) => { r.pos = i + 1; });
  return rows;
}
// Round r: the player meets teams[r], the other six pair up around the circle. Everybody meets everybody once.
export const pairs = (teams: string[], r: number): [string, string][] => [1, 2, 3].map((i) => [teams[(r + i) % 7], teams[(r - i + 7) % 7]]);
export function simMatch(a: string, b: string, r: number, seed: number): TableResult {
  const g = rng('sim', seed, r, a, b), k = clamp((getTeam(a).strength - getTeam(b).strength) * 0.32, -0.8, 0.8);
  const goals = (m: number) => { let n = 0, p = Math.exp(-m), s = p; const x = g.next(); while (x > s && n < 9) { n++; p *= m / n; s += p; } return n; };
  let ga = goals(2.2 * Math.exp(k)), gb = goals(2.2 * Math.exp(-k)); const ot = ga === gb;
  if (ot) { if (g.chance(0.5 + k * 0.4)) ga++; else gb++; }
  return { r, a, b, ga, gb, ot };
}
export const simWinner = (a: string, b: string, seed: number): string => { const m = simMatch(a, b, 99, seed); return m.ga > m.gb ? a : b; };

// ---- skill rating ----
// Hidden number, about 600 (beginner) to 2040 (best bots). 160 points = one bot level.
export const levelOf = (rating: number) => clamp(1 + (rating - 600) / 160, 1, 10);
export const ratingOf = (level: number) => 600 + (level - 1) * 160;
export const LEAD = 0.4;                         // opponents sit this far below the player's level: about 55-60% wins
const r1 = (n: number) => Math.round(clamp(n, 1, 10) * 10) / 10;
export const baseLevel = (s: Save) => s.fixedLevel || levelOf(s.rating);
// The level opponents should play at. In the career, the division pulls it gently up or down, never by more than half a level.
export function opponentLevel(s: Save, f: Pick<Fixture, 'source' | 'round'>, team: TeamInfo, twist: Twist | null): number {
  const me = baseLevel(s), c = s.career, ease = twist?.ease || 0;
  if (f.source === 'endless') return r1(me - 0.7 + (s.endless.run?.stage || 0) * 0.15 - ease * 0.7);
  if (f.source === 'cup') return r1(me - 0.5 + f.round * 0.25 - ease);
  if (f.source === 'daily') return r1(me - ease);
  const seen = s.rivals[team.id], grudge = seen?.adapted ? 0.15 : 0, tired = f.source === 'league' || f.source === 'friendly' || f.source === 'showdown' ? 0 : 0.25 * Math.min(5, f.source === 'boss' ? c.bossLosses : c.slips);
  const pull = s.fixedLevel ? 0 : clamp(((DIVISIONS[c.division]?.level || 5) - me) * 0.2, -0.4, 0.25);
  return r1(me - (s.fixedLevel ? 0 : LEAD) + pull + (f.source === 'showdown' ? 1 : team.strength) * 0.35 + grudge + c.prestige * 0.2 - tired - ease);
}
export const winChance = (mine: number, theirs: number, edge = 0) => 1 / (1 + 10 ** (((theirs - mine - edge) * 160) / 400));
// Moves the rating. Bigger wins move it more; overtime counts less. The first matches and long streaks move it fast, to find the player's level.
export function rate(s: Save, level: number, edge: number, won: boolean, margin: number, overtime: boolean): number {
  const e = winChance(clamp(1 + (s.rating - 600) / 160, 0, 11), level, edge), k = (s.ratingMatches < 10 ? 90 : s.ratingMatches < 30 ? 44 : 28) * (Math.abs(s.streak) >= 3 && s.streak > 0 === won ? 1.6 : 1);
  const d = k * (overtime ? 0.6 : 1 + 0.2 * Math.min(3, Math.max(0, margin - 1))) * ((won ? 1 : 0) - e);
  s.rating = clamp(s.rating + d, 440, 2300); s.ratingMatches++; s.ratingPeak = Math.max(s.ratingPeak, s.rating);
  return d;
}
