// Turns what the match engine recorded into the shape the career counts with, and a match setup into a request for the engine.
import { signature } from '../content/chatter';
import type { LiveStats, MatchOutcome, MatchRequest, PlayerSlot } from '../game/api';
import type { CarStats, Goal } from '../game/match';
import type { CarLook } from '../game/types';
import { goalProgress } from './goals';
import type { MatchResult, MatchSetup, Metric, PlayerMatchStats } from './types';

export const METRICS: Metric[] = ['goals', 'assists', 'saves', 'epicSaves', 'shots', 'touches', 'passes', 'clears', 'steals', 'demos', 'demoed', 'bumps', 'aerialGoals', 'aerialTouches', 'longGoals', 'wallGoals', 'bankGoals', 'flipGoals', 'doubleTaps', 'ownGoals', 'boostUsed', 'bigPads', 'smallPads', 'padsStolen', 'distance', 'supersonicTime', 'airTime', 'wallTime', 'ceilingTime', 'slideTime', 'ballTime', 'flips', 'kickoffWins', 'flipResets', 'score'];
export const emptyStats = (): PlayerMatchStats => ({ ...(Object.fromEntries(METRICS.map((m) => [m, 0])) as Record<Metric, number>), topBallSpeed: 0, fastestGoal: 0, topCarSpeed: 0, mvp: false });
const KMH = 0.036;   // game units a second to km/h
const tags = (goals: readonly Goal[], car: number, tag: string) => goals.filter((g) => g.scorer === car && !g.own && g.tags.includes(tag)).length;
export function toPlayerStats(c: CarStats, car: number, goals: readonly Goal[], mvp = false): PlayerMatchStats {
  return {
    goals: c.goals, assists: c.assists, saves: c.saves, epicSaves: c.epicSaves, shots: c.shots, touches: c.touches, passes: c.passes, clears: c.clears, steals: c.steals, demos: c.demos, demoed: c.demoed, bumps: c.bumps,
    aerialGoals: c.aerialGoals, aerialTouches: c.aerialTouches, longGoals: c.longGoals, wallGoals: c.wallGoals, bankGoals: tags(goals, car, 'bank'), flipGoals: tags(goals, car, 'flip'), doubleTaps: c.doubleTaps, ownGoals: c.ownGoals,
    boostUsed: c.boostUsed, bigPads: c.bigPads, smallPads: c.smallPads, padsStolen: c.stolenPads, distance: c.distance / 100, supersonicTime: c.superTime, airTime: c.airTime, wallTime: c.wallTime, ceilingTime: c.ceilingTime,
    slideTime: c.slideTime, ballTime: c.possession, flips: c.dodges, kickoffWins: c.firstTouches, flipResets: c.flipResets, score: c.score, topBallSpeed: c.hardestHit * KMH, fastestGoal: c.fastestGoal * KMH, topCarSpeed: c.topSpeed * KMH, mvp,
  };
}
// The outcome's slots, stats and goals all come straight from the engine. Works for any match with one "me" slot.
export function toMatchResult(o: Pick<MatchOutcome, 'finished' | 'score' | 'myTeam' | 'overtime' | 'goals' | 'slots' | 'stats' | 'seconds' | 'mvp' | 'points'>): MatchResult {
  const t = o.myTeam, all = o.slots.map((s, i) => ({ s, st: toPlayerStats(o.stats[i], s.info.id, o.goals, i === o.mvp) }));
  const me = all.find((a) => a.s.info.me), id = me?.s.info.id ?? -1, ahead = o.score[t] - o.score[1 - t], us = o.points ? (ahead > 0 ? 1 : 0) : o.score[t], them = o.points ? (ahead < 0 ? 1 : 0) : o.score[1 - t] /* points are not goals: only the result counts in the books */, held = (f: (x: number) => boolean) => all.filter((a) => f(a.s.info.team)).reduce((n, a) => n + a.st.ballTime, 0);
  const a = held((x) => x === t), b = held((x) => x !== t);
  return {
    us, them, ...(o.points ? { points: true } : {}), overtime: o.overtime, seconds: o.seconds, forfeit: !o.finished, me: me?.st || emptyStats(),
    mates: all.filter((x) => x.s.info.team === t && !x.s.info.me).map((x) => x.st), opponents: all.filter((x) => x.s.info.team !== t).map((x) => x.st),
    goals: o.goals.map((g) => ({ t: g.time, us: g.team === t, by: g.scorer === id ? 'me' : g.team === t && !g.own ? 'mate' : 'opp', assistMe: g.assist === id && id >= 0, aerial: g.tags.includes('aerial'), long: g.tags.includes('long'), own: g.own, speed: g.speed * KMH })),
    possession: a + b > 0 ? a / (a + b) : 0.5,
  };
}
// Live tracker for the optional goals. The engine's live numbers have no goal list, so goals that need one show up at full time.
const NEEDS_LIST = new Set(['first', 'quick20', 'clean90', 'brace40', 'row3', 'late', 'bank1', 'flick1', 'team3', 'comeback', 'possess', 'mvp']);
export function liveGoal(id: string, l: LiveStats): { done: boolean; progress?: string } {
  if (NEEDS_LIST.has(id)) return { done: false };
  const r: MatchResult = { us: l.mine, them: l.theirs, overtime: l.overtime, seconds: l.time, me: toPlayerStats(l.me, -2, []), mates: [], opponents: [], goals: [], possession: 0.5 }, p = goalProgress(id, r, false);
  return { done: p.done, progress: p.target > 1 ? `${Math.floor(p.value)}/${p.target}` : undefined };
}
// Everything the engine needs to play a career, cup, endless or daily match.
export function toMatchRequest(setup: MatchSetup, me: { name: string; look: CarLook; title?: string }): MatchRequest {
  const slots: PlayerSlot[] = [{ info: { id: 0, team: 0, name: me.name, look: me.look, bot: false, me: true, title: me.title } }];
  const say = setup.briefing.quote;      // the captain says it again on the intro card
  const add = (l: MatchSetup['opponents'], team: 0 | 1) => l.forEach((b, i) => slots.push({ ...(say?.who === b.name ? { taunts: { greeting: [say.text] } } : {}), info: { id: slots.length, team, name: b.name, look: team && b.captain ? signature(b.look, b.name) : b.look, bot: true, me: false }, voice: !!b.captain, profile: { level: b.level, style: b.style, weakness: b.weakness, seed: (setup.seed + i * 7919 + team * 31) >>> 0 } }));
  add(setup.teammates, 0); add(setup.opponents, 1);
  const src = setup.fixture.source;
  return {
    arena: setup.arena, mode: setup.mode, minutes: setup.minutes, slots, rules: setup.rules, startScore: setup.startScore, goalLimit: setup.goalLimit || undefined, teamNames: ['Boostyard', setup.team.name],
    title: setup.briefing.kicker, objectives: setup.goals.map((g) => ({ id: g.id, text: g.text, check: (l: LiveStats) => liveGoal(g.id, l) })), kind: src === 'cup' || src === 'endless' || src === 'daily' ? src : 'career',
  };
}
