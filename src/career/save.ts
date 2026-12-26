// Making, reading and repairing saves. Reading never throws: whatever is broken goes back to a safe value and the rest is kept.
import { defaultLook } from './catalog';
import { DIVISIONS, leagueTeams, teamExists } from './divisions';
import { emptySum, CUPS } from './extras';
import { ATTRS, mateDef, ROSTER_MAX, signedMate } from './mates';
import { blankFacts } from './scenes';
import { catchUp, fixLook } from './progress';
import { blankRanked, PLACE, TOP_STEP } from './ranked';
import { hash } from './rng';
import { getTwist } from './twists';
import type { CareerState, Mate, Phase, Save, StatBucket } from './types';
export const SAVE_VERSION = 1;
const BUCKETS: StatBucket[] = ['all', 'career', 'quick', 'cup', 'endless', 'online', 's1', 's2', 's3'];
export const newCareer = (): CareerState => ({ division: 0, prestige: 0, phase: 'season', round: 0, teams: leagueTeams(0).map((t) => t.id), results: [], cards: [], event: null, eventMate: null, activityDone: true, side: null, sideDone: 0, drill: null, opp: null, slips: 0, bossLosses: 0, steps: 0, activitySeed: 0, medals: [], nemesis: null, rival: null, duel: '', scenes: [], sceneStep: -1, seenEvents: [], wins: 0, losses: 0, startPos: 0, finished: false, history: [] });
export type Experience = 'new' | 'some' | 'good';
export function blankSave(name: string, seed: number): Save {
  return {
    version: SAVE_VERSION, name: name.trim().slice(0, 16) || 'Rookie', created: new Date().toISOString(), seed, xp: 0, coins: 200, fans: 10, rating: 760, ratingMatches: 0, ratingPeak: 760, fixedLevel: 0,
    owned: [], titles: [], title: '', look: defaultLook(), roster: [], lineup: [], released: [], career: newCareer(), rivals: {}, buffs: [], nextTwist: null, sponsor: null, contract: null,
    stats: Object.fromEntries(BUCKETS.map((b) => [b, emptySum()])) as Save['stats'],
    records: { mostGoals: 0, mostSaves: 0, mostAssists: 0, mostDemos: 0, mostTouches: 0, fastestGoal: 0, topBallSpeed: 0, topCarSpeed: 0, biggestWin: 0, quickestGoal: 0, longestStreak: 0, bestComeback: 0, mostScore: 0, mostSupersonic: 0 }, streak: 0,
    feats: {}, achievements: {}, goalsDone: {}, daily: { key: '', progress: [0, 0, 0], claimed: [false, false, false] }, weekly: { key: '', progress: [0, 0, 0], claimed: [false, false, false] }, dailyMatch: { key: '', best: 0, done: false },
    days: { last: '', streak: 0, best: 0 }, shop: { bought: [] }, coinsEarned: 0, drops: 0, cup: null, cupWins: {}, endless: { run: null, best: 0, bestStreak: 0, runs: 0 }, ranked: blankRanked(), applied: '',
  };
}
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
// Copies v over the template, keeping only values of the same type. null in the template means "decide later".
function merge<T>(tpl: T, v: unknown): T {
  if (typeof tpl === 'number') return (typeof v === 'number' && Number.isFinite(v) ? v : tpl) as T;
  if (Array.isArray(tpl)) return (Array.isArray(v) ? v : tpl) as T;
  if (isObj(tpl)) { if (!isObj(v)) return tpl; const o: Obj = {}; for (const k of Object.keys(tpl)) o[k] = merge((tpl as Obj)[k], v[k]); return o as T; }
  if (tpl === null) return (v ?? null) as T;
  return (typeof v === typeof tpl ? v : tpl) as T;
}
const counts = (v: unknown): Record<string, number> => (isObj(v) ? (Object.fromEntries(Object.entries(v).filter(([, n]) => typeof n === 'number' && Number.isFinite(n) && n >= 0)) as Record<string, number>) : {});
const strs = (v: unknown[]) => [...new Set(v.filter((x): x is string => typeof x === 'string'))];
const lim = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n)), whole = (n: number, a: number, b: number) => Math.round(lim(n, a, b));
const PHASES: Phase[] = ['season', 'playin', 'semi', 'lucky', 'final', 'boss', 'done'];
export function loadSave(json: unknown): Save {
  let v: unknown = json;
  try { if (typeof json === 'string') v = JSON.parse(json); } catch { v = null; }
  const raw: Obj = isObj(v) ? v : {}, tpl = blankSave('Rookie', hash('seed', String(raw.created ?? Date.now()), String(raw.name ?? '')));
  try { return repair(merge(tpl, raw), raw); } catch { return tpl; }
}
function repair(s: Save, raw: Obj): Save {
  s.version = SAVE_VERSION; s.name = s.name.trim().slice(0, 16) || 'Rookie'; s.seed >>>= 0;
  s.xp = whole(s.xp, 0, 1e8); s.coins = whole(s.coins, 0, 1e8); s.fans = whole(s.fans, 0, 1e7); s.coinsEarned = Math.max(0, s.coinsEarned); s.rating = lim(s.rating, 440, 2300); s.ratingMatches = whole(s.ratingMatches, 0, 1e6); s.fixedLevel = whole(s.fixedLevel, 0, 10);
  s.owned = strs(s.owned).filter((k) => /^\w+:.+/.test(k));             // unknown ids are kept: they may belong to a newer version
  s.titles = strs(s.titles); if (s.title && !s.titles.includes(s.title)) s.title = '';
  catchUp(s); s.look = fixLook(s, s.look); s.released = strs(s.released); s.buffs = strs(s.buffs).filter((b) => ['sharp', 'scouted', 'doubleGoals', 'fired-up'].includes(b)) as Save['buffs'];
  const seen = new Set<string>();
  s.roster = (s.roster as unknown[]).filter((m): m is Mate => isObj(m) && typeof m.id === 'string' && !!mateDef(m.id) && !seen.has(m.id) && !!seen.add(m.id)).slice(0, ROSTER_MAX).map((m) => {
    const base = signedMate(m.id, 0), x = { ...merge(base, m), name: base.name, bio: base.bio, personality: base.personality, style: base.style, potential: base.potential };
    for (const a of ATTRS) x.attrs[a] = whole(x.attrs[a], 1, 99); x.mood = whole(x.mood, 0, 100); x.chemistry = whole(x.chemistry, 0, 100); return x;
  });
  s.lineup = strs(s.lineup).filter((id) => s.roster.some((m) => m.id === id)).slice(0, 2); for (const m of s.roster) if (s.lineup.length < 2 && !s.lineup.includes(m.id)) s.lineup.push(m.id);
  s.feats = counts(raw.feats); s.achievements = counts(raw.achievements); s.goalsDone = counts(raw.goalsDone); s.cupWins = counts(raw.cupWins);
  s.rivals = {}; if (isObj(raw.rivals)) for (const [id, m] of Object.entries(raw.rivals)) if (teamExists(id) && isObj(m)) s.rivals[id] = merge({ w: 0, l: 0, gf: 0, ga: 0, streak: 0, last: '', lastDivision: 0, grudge: 0, adapted: false }, m);
  for (const c of [s.daily, s.weekly]) for (let i = 0; i < 3; i++) { if (!(c.progress[i] >= 0)) c.progress[i] = 0; c.claimed[i] = c.claimed[i] === true; }
  s.shop.bought = strs(s.shop.bought); if (!getTwist(s.nextTwist)) s.nextTwist = null;
  const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
  if (!(isObj(s.sponsor) && num(s.sponsor.target) && num(s.sponsor.progress) && num(s.sponsor.matchesLeft) && num(s.sponsor.coins) && typeof s.sponsor.metric === 'string' && typeof s.sponsor.name === 'string')) s.sponsor = null;
  if (!(isObj(s.contract) && typeof s.contract.goal === 'string' && num(s.contract.stake) && num(s.contract.pays))) s.contract = null;
  if (!(isObj(s.cup) && CUPS.some((c) => c.id === s.cup!.id) && [0, 1, 2].includes(s.cup.round) && num(s.cup.seed))) s.cup = null;
  const run = s.endless.run; if (run !== null && !(isObj(run) && num(run.seed) && num(run.stage) && num(run.hearts) && run.hearts > 0)) s.endless.run = null; else if (run) { run.coins = num(run.coins) ? run.coins : 0; run.streak = num(run.streak) ? run.streak : 0; run.choosing = run.choosing === true; if (!getTwist(run.twist)) run.twist = null; }
  const R = s.ranked; if (!/^\d{4}-\d\d$/.test(R.season)) R.season = ''; if (!/^ranked:[123]:\d+$/.test(R.live)) R.live = '';
  for (const r of [R.s1, R.s2, R.s3]) {
    r.points = whole(r.points, 0, 99999); r.placed = whole(r.placed, 0, PLACE); r.strikes = whole(r.strikes, 0, 2); r.best = whole(r.best, -1, TOP_STEP); r.top = Math.max(r.best, whole(r.top, -1, TOP_STEP)); r.streak = Math.round(r.streak);
    r.w = whole(r.w, 0, 1e6); r.l = whole(r.l, 0, 1e6); r.n = whole(r.n, 0, 1e6); r.promo = r.promo && r.placed === PLACE && r.points > 0 && r.points <= 2100 && r.points % 300 === 0;
  }
  R.past = (R.past as unknown[]).filter((x): x is Save['ranked']['past'][0] => isObj(x) && typeof x.key === 'string' && num(x.best) && num(x.coins)).slice(0, 24); R.notes = (R.notes as unknown[]).filter((x): x is Save['ranked']['notes'][0] => isObj(x) && typeof x.title === 'string' && typeof x.text === 'string').slice(-5);
  // The career itself. If the season does not add up, the division starts again; everything won so far stays.
  const c = s.career; c.division = whole(c.division, 0, DIVISIONS.length - 1); c.prestige = whole(c.prestige, 0, 99); c.steps = whole(c.steps, 0, 1e6); c.slips = whole(c.slips, 0, 99); c.bossLosses = whole(c.bossLosses, 0, 99); c.round = whole(c.round, 0, 7);
  c.history = (c.history as unknown[]).filter((h): h is CareerState['history'][0] => isObj(h) && num(h.division) && num(h.prestige)); c.medals = (c.medals as unknown[]).filter((m) => ['none', 'bronze', 'silver', 'gold'].includes(m as string)) as CareerState['medals'];
  c.seenEvents = strs(c.seenEvents); c.cards = (c.cards as unknown[]).filter((x) => isObj(x) && typeof x.title === 'string' && typeof x.text === 'string') as CareerState['cards'];
  if (typeof c.event !== 'string') c.event = null; if (!['shooting', 'saving', 'aerials', 'dribbling', 'driving'].includes(c.drill as string)) c.drill = null;
  if (!(isObj(c.side) && Array.isArray(c.side.opps) && c.side.opps.length === 2 && c.side.opps.every(teamExists) && [0, 1].includes(c.side.round) && ['soccar', 'hoops', 'puck', 'power'].includes(c.side.mode))) c.side = null;
  if (!teamExists(c.rival)) c.rival = c.prestige === 0 && teamExists(c.nemesis) ? c.nemesis : null; if (!['', 'ready', 'won', 'lost'].includes(c.duel) || (c.duel === 'ready' && !c.rival)) c.duel = '';
  c.scenes = (c.scenes as unknown[]).filter((x): x is CareerState['scenes'][0] => isObj(x) && typeof x.id === 'string').map((x) => ({ id: x.id, f: merge(blankFacts(), x.f) }));
  const teamsOk = c.teams.length === 7 && new Set(c.teams).size === 7 && c.teams.every(teamExists), ids = new Set(['me', ...(teamsOk ? c.teams : [])]);
  const rowsOk = teamsOk && c.results.length === Math.min(c.round, 7) * 4 && c.results.every((r) => isObj(r) && ids.has(r.a) && ids.has(r.b) && num(r.ga) && num(r.gb) && num(r.r));
  const phaseOk = PHASES.includes(c.phase) && (c.phase === 'season' ? c.round < 7 : c.round === 7) && (['playin', 'semi', 'lucky', 'final'].includes(c.phase) ? teamExists(c.opp) : true) && (c.phase !== 'done' || c.finished);
  if (!rowsOk || !phaseOk) Object.assign(c, { teams: leagueTeams(c.division).map((t) => t.id), results: [], round: 0, phase: 'season', opp: null, slips: 0, bossLosses: 0, side: null, wins: 0, losses: 0, startPos: 0 });
  return s;
}
export const exportSave = (s: Save): string => JSON.stringify(s);
