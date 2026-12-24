// Optional match goals. Each one is worked out only from the match result, so the same function can drive a live tracker during play.
import type { Fixture, GoalOffer, GoalRecord, MatchResult, PlayerMatchStats, Save, Size, Style, TeamInfo, Twist } from './types';
import { rng } from './rng';

type R = MatchResult;
export interface GoalDef {
  id: string; text: string; tier: 1 | 2 | 3; target: number;
  value: (r: R) => number;                 // done when value >= target
  win?: boolean;                           // also needs a win
  end?: boolean;                           // can only be judged at full time (can still be lost)
  min?: Size;                              // smallest match size it suits
  div?: number;                            // earliest division (0..7)
  not?: string[];                          // twists it does not work with
  vs?: Style[];                            // more likely against these styles
}
const won = (r: R) => !r.forfeit && r.us > r.them;
export const myGoals = (r: R) => r.goals.filter((g) => g.us && g.by === 'me' && !g.own);
const usGoals = (r: R) => r.goals.filter((g) => g.us);
const yes = (b: boolean) => (b ? 1 : 0);
const sum = (l: PlayerMatchStats[], k: 'goals' | 'assists' | 'saves') => l.reduce((a, s) => a + s[k], 0);
// Works out the starting score from the final one, then replays the goals. up/down: biggest lead and biggest deficit.
export function scoreRun(r: R): { up: number; down: number } {
  let u = r.us - usGoals(r).length, t = r.them - r.goals.filter((g) => !g.us).length, up = Math.max(0, u - t), down = Math.max(0, t - u);
  for (const g of r.goals) { if (g.us) u++; else t++; up = Math.max(up, u - t); down = Math.max(down, t - u); }
  return { up, down };
}
const lateGoal = (r: R, s: number) => myGoals(r).some((g: GoalRecord) => g.t >= r.seconds - s);
const inRow = (r: R) => { let best = 0, n = 0; for (const g of r.goals) { n = g.us ? n + 1 : 0; best = Math.max(best, n); } return best; };
const gapGoals = (r: R, s: number) => { const g = myGoals(r); return g.some((x, i) => i > 0 && x.t - g[i - 1].t <= s); };
const noPads = ['nopads', 'endlessboost'];

export const GOALS: GoalDef[] = [
  { id: 'score1', text: 'Score a goal', tier: 1, target: 1, value: (r) => r.me.goals },
  { id: 'assist1', text: 'Set up a goal for a team mate', tier: 1, target: 1, value: (r) => r.me.assists, min: 2 },
  { id: 'save1', text: 'Make a save', tier: 1, target: 1, value: (r) => r.me.saves },
  { id: 'shots3', text: 'Have 3 shots on goal', tier: 1, target: 3, value: (r) => r.me.shots },
  { id: 'touch15', text: 'Touch the ball 15 times', tier: 1, target: 15, value: (r) => r.me.touches, not: ['short', 'golden'] },
  { id: 'bigpads4', text: 'Pick up 4 big boost pads', tier: 1, target: 4, value: (r) => r.me.bigPads, not: noPads },
  { id: 'smallpads12', text: 'Pick up 12 small boost pads', tier: 1, target: 12, value: (r) => r.me.smallPads, not: noPads },
  { id: 'super20', text: 'Spend 20 seconds at top speed (supersonic)', tier: 1, target: 20, value: (r) => r.me.supersonicTime },
  { id: 'clears2', text: 'Clear the ball away from your goal twice', tier: 1, target: 2, value: (r) => r.me.clears },
  { id: 'first', text: 'Be the first team to score', tier: 1, target: 1, value: (r) => yes(!!r.goals[0]?.us), vs: ['balanced'] },
  { id: 'bump2', text: 'Bump opponents twice', tier: 1, target: 2, value: (r) => r.me.bumps, vs: ['demo'] },
  { id: 'kick2', text: 'Get the first touch at 2 kickoffs', tier: 1, target: 2, value: (r) => r.me.kickoffWins, not: ['golden'] },
  { id: 'air25', text: 'Spend 25 seconds off the ground', tier: 1, target: 25, value: (r) => r.me.airTime },
  { id: 'pass3', text: 'Complete 3 passes', tier: 1, target: 3, value: (r) => r.me.passes, min: 2 },
  { id: 'slide8', text: 'Powerslide for 8 seconds in total', tier: 1, target: 8, value: (r) => r.me.slideTime },
  { id: 'steal2', text: 'Win the ball from an opponent twice', tier: 1, target: 2, value: (r) => r.me.steals },
  { id: 'score2', text: 'Score 2 goals', tier: 2, target: 2, value: (r) => r.me.goals, not: ['golden'] },
  { id: 'saves3', text: 'Make 3 saves', tier: 2, target: 3, value: (r) => r.me.saves, div: 1, not: ['golden'] },
  { id: 'assists2', text: 'Set up 2 goals', tier: 2, target: 2, value: (r) => r.me.assists, min: 2, not: ['golden'] },
  { id: 'demo1', text: 'Demolish an opponent (hit them at top speed)', tier: 2, target: 1, value: (r) => r.me.demos, not: ['bumpers'], vs: ['demo'] },
  { id: 'aerialtouch2', text: 'Touch the ball twice while flying', tier: 2, target: 2, value: (r) => r.me.aerialTouches, div: 1, vs: ['aerial'] },
  { id: 'long1', text: 'Score from your own half', tier: 2, target: 1, value: (r) => r.me.longGoals, div: 1 },
  { id: 'fast90', text: 'Score with a shot faster than 90 km/h', tier: 2, target: 90, value: (r) => r.me.fastestGoal },
  { id: 'hard130', text: 'Hit the ball at 130 km/h', tier: 2, target: 130, value: (r) => r.me.topBallSpeed },
  { id: 'wall15', text: 'Drive on the walls for 15 seconds', tier: 2, target: 15, value: (r) => r.me.wallTime },
  { id: 'padsteal3', text: 'Take 3 boost pads from their half', tier: 2, target: 3, value: (r) => r.me.padsStolen, not: noPads, vs: ['thief'] },
  { id: 'ball50', text: 'Be the last to touch the ball for 50 seconds in total', tier: 2, target: 50, value: (r) => r.me.ballTime, vs: ['dribbler'], not: ['short', 'golden'] },
  { id: 'win2', text: 'Win by 2 goals or more', tier: 2, target: 2, value: (r) => Math.max(0, r.us - r.them), win: true, end: true, not: ['golden'] },
  { id: 'concede1', text: 'Win and let in no more than 1 goal', tier: 2, target: 1, value: (r) => yes(r.them <= 1), win: true, end: true, not: ['golden'] },
  { id: 'mvp', text: 'Win with the best score on the pitch', tier: 2, target: 1, value: (r) => yes(r.me.mvp), win: true, end: true, min: 2 },
  { id: 'late', text: 'Score in the last 30 seconds', tier: 2, target: 1, value: (r) => yes(lateGoal(r, 30)), end: true, not: ['golden', 'firstto3'] },
  { id: 'team3', text: 'Get everyone on your team a goal or an assist', tier: 2, target: 1, value: (r) => yes(r.mates.length > 0 && [r.me, ...r.mates].every((s) => s.goals + s.assists > 0)), min: 2, not: ['golden'] },
  { id: 'possess', text: 'Win, and have more of the ball than they do', tier: 2, target: 1, value: (r) => yes(r.possession > 0.5), win: true, end: true },
  { id: 'clean90', text: 'Let in nothing for the first 90 seconds', tier: 2, target: 1, value: (r) => yes(r.seconds >= 90 && !r.goals.some((g) => !g.us && g.t < 90)), not: ['golden'] },
  { id: 'nodemo', text: 'Win without being demolished', tier: 2, target: 1, value: (r) => yes(r.me.demoed === 0), win: true, end: true, vs: ['demo'], not: ['bumpers'] },
  { id: 'mate1', text: 'Win with a team mate scoring', tier: 2, target: 1, value: (r) => sum(r.mates, 'goals'), win: true, min: 2 },
  { id: 'boost600', text: 'Use 6 full tanks of boost', tier: 2, target: 600, value: (r) => r.me.boostUsed, not: ['nopads', 'short', 'golden'] },
  { id: 'quick20', text: 'See your team score in the first 20 seconds', tier: 2, target: 1, value: (r) => yes(usGoals(r).some((g) => g.t <= 20)) },
  { id: 'bank1', text: 'Score with a bounce off the wall', tier: 2, target: 1, value: (r) => r.me.bankGoals, div: 1 },
  { id: 'flick1', text: 'Score with a flip', tier: 2, target: 1, value: (r) => r.me.flipGoals },
  { id: 'hat', text: 'Score a hat-trick (3 goals)', tier: 3, target: 3, value: (r) => r.me.goals, not: ['golden', 'short'] },
  { id: 'aerial1', text: 'Score while flying', tier: 3, target: 1, value: (r) => r.me.aerialGoals, div: 2, vs: ['aerial'] },
  { id: 'fast120', text: 'Score with a shot faster than 120 km/h', tier: 3, target: 120, value: (r) => r.me.fastestGoal, div: 1 },
  { id: 'cleansheet', text: 'Win without letting in a goal', tier: 3, target: 1, value: (r) => yes(r.them === 0), win: true, end: true, not: ['golden', 'behind'] },
  { id: 'win3', text: 'Win by 3 goals or more', tier: 3, target: 3, value: (r) => Math.max(0, r.us - r.them), win: true, end: true, not: ['golden', 'short'] },
  { id: 'comeback', text: 'Fall behind, then win', tier: 3, target: 1, value: (r) => scoreRun(r).down, win: true, not: ['golden'] },
  { id: 'demo3', text: 'Demolish 3 opponents', tier: 3, target: 3, value: (r) => r.me.demos, not: ['bumpers', 'golden'], vs: ['demo'], div: 1 },
  { id: 'saves5', text: 'Make 5 saves', tier: 3, target: 5, value: (r) => r.me.saves, not: ['golden', 'short'], div: 2 },
  { id: 'epic1', text: 'Save one right on the goal line', tier: 3, target: 1, value: (r) => r.me.epicSaves, div: 1 },
  { id: 'wallgoal', text: 'Score with a hit from the side wall', tier: 3, target: 1, value: (r) => r.me.wallGoals, div: 2 },
  { id: 'reset1', text: 'Touch the ball with all four wheels in the air (a flip reset)', tier: 3, target: 1, value: (r) => r.me.flipResets, div: 5, vs: ['aerial'] },
  { id: 'doubletap', text: 'Hit it, then hit it again off their back wall (a double tap)', tier: 3, target: 1, value: (r) => r.me.doubleTaps, div: 4 },
  { id: 'brace40', text: 'Score twice within 40 seconds', tier: 3, target: 1, value: (r) => yes(gapGoals(r, 40)), not: ['golden'] },
  { id: 'allround', text: 'Score a goal, set one up and make a save', tier: 3, target: 3, value: (r) => yes(r.me.goals > 0) + yes(r.me.assists > 0) + yes(r.me.saves > 0), min: 2, not: ['golden'] },
  { id: 'row3', text: 'Score 3 team goals in a row', tier: 3, target: 3, value: inRow, not: ['golden'] },
  { id: 'ot', text: 'Win in overtime', tier: 3, target: 1, value: (r) => yes(r.overtime), win: true, end: true, not: ['golden', 'firstto3'], div: 2 },
  { id: 'thrifty', text: 'Win using less than 3 full tanks of boost', tier: 3, target: 1, value: (r) => yes(r.me.boostUsed < 300), win: true, end: true, not: ['nopads', 'short', 'golden'] },
  { id: 'score600', text: 'Finish with 600 points on the scoreboard', tier: 3, target: 600, value: (r) => r.me.score, not: ['golden', 'short'] },
];
const map = new Map(GOALS.map((g) => [g.id, g]));
export const getGoal = (id: string) => map.get(id);
// value and target for a tracker. final = the match is over (goals that can still be lost only count then).
export function goalProgress(id: string, r: MatchResult, final = true): { value: number; target: number; done: boolean } {
  const g = map.get(id);
  if (!g) return { value: 0, target: 1, done: false };
  const v = Math.max(0, g.value(r));
  return { value: Math.min(v, g.target), target: g.target, done: !r.forfeit && v >= g.target && (!(g.win || g.end) || final) && (!g.win || won(r)) };
}
const COINS = [0, 25, 50, 90], XP = [0, 20, 40, 70];
export const offer = (g: GoalDef, mult = 1): GoalOffer => ({ id: g.id, text: g.text, tier: g.tier, coins: Math.round((COINS[g.tier] * mult) / 5) * 5, xp: XP[g.tier] });
// One easy, one medium, one hard. Goals the player has finished often come up less, and the opponent's style steers the choice.
export function pickGoals(save: Pick<Save, 'goalsDone'> | null, f: Fixture, team: TeamInfo, twist: Twist | null, division: number, seed: string | number, mult = 1): GoalOffer[] {
  const r = rng('goals', seed), out: GoalOffer[] = [], cars = f.size - (twist?.teammatesMissing || 0);
  const ok = GOALS.filter((g) => (g.min || 1) <= cars && (g.div || 0) <= division && !(twist && g.not?.includes(twist.id)));
  for (const tier of [1, 2, 3] as const) {
    const l = ok.filter((g) => g.tier === tier).map((g) => ({ g, w: (g.vs?.includes(team.style) ? 3 : 1) / (1 + Math.min(4, save?.goalsDone[g.id] || 0) * 0.35) }));
    let x = r.next() * l.reduce((a, e) => a + e.w, 0);
    const got = l.find((e) => (x -= e.w) <= 0) || l[l.length - 1];
    if (got) out.push(offer(got.g, mult));
  }
  return out;
}
