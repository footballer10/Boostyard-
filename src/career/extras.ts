import { count } from './words';
// Daily and weekly challenges, special cups, endless mode, achievements and the statistics page.
import type { ArenaId, ModeId } from '../game/types';
import { itemsFrom, LEVEL_CAP } from './catalog';
import { bossOf, DIVISIONS, getTeam } from './divisions';
import { scoreRun } from './goals';
import { METRICS } from './outcome';
import { dateKey, giveCoins, giveItem, giveTitle, giveXp, levelInfo, levelReward, weekKey } from './progress';
import { rng } from './rng';
import { getTwist, randomTwist, TWISTS } from './twists';
import type { Fixture, MatchResult, Metric, News, Save, Size, StatBucket, Style, SumStats, Twist } from './types';

export const ARENAS: ArenaId[] = ['sunset', 'canyon', 'neon', 'snow', 'reef', 'volcano', 'garden', 'orbital'];
// Arenas open up as the career reaches them.
export const arenasOpen = (s: Save): ArenaId[] => (s.career.finished ? ARENAS : ARENAS.filter((a) => DIVISIONS.slice(0, s.career.division + 1).some((d) => d.arena === a)));

// ---- challenges: made from the date, so everybody gets the same ones ----
type Count = Metric | 'wins' | 'matches' | 'teamGoals' | 'cleanSheets' | 'matchGoals' | 'bigWins';
interface Def { m: Count; text: string; n: [number, number, number] }    // n: easy, medium, hard for one day; a week asks about four times as much
const CH: Def[] = [
  { m: 'goals', text: 'Score {n} goals', n: [3, 5, 8] }, { m: 'assists', text: 'Set up {n} goals', n: [1, 3, 5] }, { m: 'saves', text: 'Make {n} saves', n: [3, 6, 10] }, { m: 'shots', text: 'Have {n} shots on goal', n: [6, 12, 20] },
  { m: 'wins', text: 'Win {n} matches', n: [1, 2, 4] }, { m: 'matches', text: 'Play {n} matches', n: [2, 3, 5] }, { m: 'touches', text: 'Touch the ball {n} times', n: [40, 80, 140] }, { m: 'demos', text: 'Demolish {n} opponents', n: [1, 3, 6] },
  { m: 'bumps', text: 'Bump {n} opponents', n: [4, 8, 14] }, { m: 'aerialTouches', text: 'Touch the ball {n} times while flying', n: [2, 6, 12] }, { m: 'clears', text: 'Clear the ball {n} times', n: [4, 8, 14] }, { m: 'passes', text: 'Complete {n} passes', n: [4, 10, 18] },
  { m: 'bigPads', text: 'Pick up {n} big boost pads', n: [8, 16, 28] }, { m: 'smallPads', text: 'Pick up {n} small boost pads', n: [25, 50, 90] }, { m: 'supersonicTime', text: 'Spend {n} seconds at top speed', n: [40, 90, 160] }, { m: 'wallTime', text: 'Drive on the walls for {n} seconds', n: [15, 35, 70] },
  { m: 'kickoffWins', text: 'Get the first touch at {n} kickoffs', n: [3, 6, 11] }, { m: 'teamGoals', text: 'Your team scores {n} goals', n: [5, 9, 15] }, { m: 'cleanSheets', text: 'Win {n} without letting in a goal', n: [1, 1, 2] }, { m: 'matchGoals', text: 'Complete {n} match goals', n: [2, 4, 7] },
  { m: 'steals', text: 'Win the ball {n} times', n: [5, 12, 22] }, { m: 'flipGoals', text: 'Score {n} goals with a flip', n: [1, 2, 4] }, { m: 'padsStolen', text: 'Take {n} boost pads from their half', n: [5, 12, 22] }, { m: 'bigWins', text: 'Win {n} by 2 goals or more', n: [1, 2, 3] },
];
export interface Challenge { text: string; metric: Count; target: number; progress: number; done: boolean; coins: number; xp: number }
const DAY_PAY = [[40, 60], [70, 110], [120, 180]], WEEK_PAY = [[150, 250], [250, 450], [400, 700]];
export const challengeDefs = (key: string, weekly: boolean) => rng(weekly ? 'week' : 'day', key).shuffle(CH).slice(0, 3).map((d, i) => { const target = weekly ? Math.round(d.n[i] * (d.n[i] < 3 ? 3 : 4)) : d.n[i], [coins, xp] = (weekly ? WEEK_PAY : DAY_PAY)[i]; return { metric: d.m, target, text: d.text.replace('{n}', String(target)).replace(/\b1 matches\b/, '1 match').replace(/\b1 (\w+)s\b/, '1 $1'), coins, xp }; });
export function refreshChallenges(s: Save, now = new Date()) {
  const d = dateKey(now), w = weekKey(now), blank = (key: string) => ({ key, progress: [0, 0, 0], claimed: [false, false, false] });
  if (s.daily.key !== d) s.daily = blank(d);
  if (s.weekly.key !== w) s.weekly = blank(w);
  if (s.dailyMatch.key !== d) s.dailyMatch = { key: d, best: 0, done: false };
}
export function challenges(s: Save, now = new Date()): { daily: Challenge[]; weekly: Challenge[]; dayEnds: number; weekEnds: number; streak: number } {
  refreshChallenges(s, now);
  const view = (weekly: boolean) => { const st = weekly ? s.weekly : s.daily; return challengeDefs(st.key, weekly).map((c, i) => ({ ...c, progress: Math.min(c.target, Math.floor(st.progress[i])), done: st.claimed[i] })); };
  const mid = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n).getTime() - now.getTime();
  return { daily: view(false), weekly: view(true), dayEnds: mid(1), weekEnds: mid(7 - ((now.getDay() + 6) % 7)), streak: s.days.streak };   // dayEnds, weekEnds: milliseconds left
}
function countOf(m: Count, r: MatchResult, goalsDone: number): number {
  const won = r.us > r.them;
  return m === 'wins' ? +won : m === 'matches' ? 1 : m === 'teamGoals' ? r.goals.filter((g) => g.us).length : m === 'cleanSheets' ? +(won && r.them === 0 && !r.points) : m === 'matchGoals' ? goalsDone : m === 'bigWins' ? +(r.us - r.them >= 2) : r.me[m];
}
export function advanceChallenges(s: Save, r: MatchResult, goalsDone: number, now: Date, news: News[]) {
  refreshChallenges(s, now);
  for (const weekly of [false, true]) {
    const st = weekly ? s.weekly : s.daily;
    challengeDefs(st.key, weekly).forEach((c, i) => {
      if (st.claimed[i]) return;
      st.progress[i] += countOf(c.metric, r, goalsDone);
      if (st.progress[i] < c.target) return;
      st.claimed[i] = true; s.feats[weekly ? 'weeklies' : 'dailies'] = (s.feats[weekly ? 'weeklies' : 'dailies'] || 0) + 1;
      giveCoins(s, c.coins); news.push({ kind: 'challenge', title: `${weekly ? 'Weekly' : 'Daily'} challenge done`, text: `${c.text}: ${c.coins} coins, ${c.xp} XP`, good: true }); giveXp(s, c.xp, news);
      if (st.claimed.every(Boolean)) { const b = weekly ? 600 : 100; giveCoins(s, b); news.push({ kind: 'challenge', title: `All ${weekly ? 'weekly' : 'daily'} challenges done`, text: `${b} bonus coins`, good: true }); }
    });
  }
}
// One special match a day, the same for everybody. Only the bot level follows the player, and the score takes that into account.
export function dailyFixture(now = new Date()): Fixture {
  const key = dateKey(now), r = rng('dailymatch', key), mode = r.chance(0.35) ? r.pick(['hoops', 'puck', 'power', 'derby', 'king', 'homing'] as ModeId[]) : 'soccar', size = mode === 'hoops' ? 2 : r.pick([1, 2, 2, 3] as Size[]);
  return { id: `daily:${key}`, source: 'daily', opp: `gen:day${key}`, label: 'Match of the day', size, arena: r.pick(ARENAS), minutes: 3, mode, twist: mode === 'soccar' ? r.pick(TWISTS.filter((t) => (t.minSize || 1) <= size)).id : undefined, round: 0 };
}
export const dailyScore = (r: MatchResult, level: number) => (r.forfeit ? 0 : Math.max(0, Math.round((r.me.score + (r.us - r.them) * 100 + (r.us > r.them ? 300 : 0)) * (0.5 + level / 10))));

// ---- special cups: three rounds, one theme, enter whenever you like ----
export interface CupDef { id: string; name: string; text: string; size: Size; twist?: string; mode?: ModeId; arena: ArenaId; style?: Style; div: number; fee: number; coins: number; title: string }
export const CUPS: CupDef[] = [
  { id: 'duel', name: 'Lonely Hearts Cup', text: 'One against one. Nobody to pass to, nobody to blame.', size: 1, arena: 'sunset', div: 0, fee: 50, coins: 500, title: 'Solo Act' },
  { id: 'hoops', name: 'Basket Case', text: 'Drop the ball into the ring from above. Harder than it sounds.', size: 2, mode: 'hoops', arena: 'neon', div: 1, fee: 80, coins: 650, title: 'Hoop Dreamer' },
  { id: 'moon', name: 'Moonlight Cup', text: 'Low gravity, big soft ball, no hurry.', size: 2, twist: 'moonball', arena: 'canyon', div: 1, fee: 80, coins: 650, title: 'Moon Walker' },
  { id: 'ice', name: 'Frozen Puck Trophy', text: 'A flat puck on a floor with no manners.', size: 3, mode: 'puck', arena: 'snow', div: 2, fee: 100, coins: 800, title: 'Ice Cold' },
  { id: 'dry', name: 'The Dry Run', text: 'No boost pads. One tank per kickoff. Think first.', size: 2, twist: 'nopads', arena: 'canyon', div: 2, fee: 100, coins: 850, title: 'Economy Class' },
  { id: 'smash', name: 'Dodgem Derby', text: 'Dodgem rules against teams that love dodgem rules.', size: 3, twist: 'dodgems', style: 'demo', arena: 'volcano', div: 3, fee: 120, coins: 950, title: 'Scrap Dealer' },
  { id: 'boomerang', name: 'Boomerang Cup', text: 'The ball flies for whoever touched it last. Send it back.', size: 2, mode: 'homing', arena: 'orbital', div: 1, fee: 80, coins: 650, title: 'Return Policy' },
  { id: 'crown', name: 'Borrowed Crown', text: 'Keep the golden ball close. Closer than that.', size: 2, mode: 'king', arena: 'garden', div: 2, fee: 100, coins: 800, title: 'Your Majesty' },
  { id: 'scrap', name: 'Scrapyard Sunday', text: 'No ball at all. Just cars, corners and bad intentions.', size: 3, mode: 'derby', arena: 'canyon', style: 'demo', div: 3, fee: 120, coins: 950, title: 'Dent Collector' },
  { id: 'party', name: 'Party Trick Cup', text: 'A new power-up every few seconds. Bring a helmet.', size: 2, mode: 'power', arena: 'neon', div: 3, fee: 120, coins: 950, title: 'Party Animal' },
  { id: 'sky', name: 'Cloud Nine Cup', text: 'Spring shoes, and opponents who live in the air.', size: 2, twist: 'springs', style: 'aerial', arena: 'garden', div: 4, fee: 150, coins: 1100, title: 'Cloud Nine' },
  { id: 'gold', name: 'Golden Goal Grand Prix', text: 'Every match ends with the first goal. Every single one.', size: 3, twist: 'golden', arena: 'reef', div: 5, fee: 150, coins: 1100, title: 'Midas Touch' },
  { id: 'bosses', name: 'Boss Rush', text: 'Three bosses you have already beaten, back to back, and not in a good mood.', size: 2, arena: 'orbital', div: 7, fee: 300, coins: 2200, title: 'Boss of Bosses' },
];
export const cupOpen = (s: Save, c: CupDef) => s.career.finished || s.career.division >= c.div;
export const cupList = (s: Save) => CUPS.map((c) => ({ ...c, open: cupOpen(s, c), wins: s.cupWins[c.id] || 0, active: s.cup?.id === c.id, round: s.cup?.id === c.id ? s.cup.round : 0, needs: cupOpen(s, c) ? '' : `Reach the ${DIVISIONS[c.div].name}`, affordable: s.coins >= c.fee, prizeCoins: Math.round(c.coins * (s.cupWins[c.id] ? 0.5 : 1)), item: s.cupWins[c.id] ? undefined : itemsFrom((u) => u.by === 'cup' && u.cup === CUPS.indexOf(c))[0] }));
export function enterCup(s: Save, id: string): { ok: boolean; text: string } {
  const c = CUPS.find((x) => x.id === id);
  if (!c || !cupOpen(s, c)) return { ok: false, text: 'That cup is not open to you yet.' };
  if (s.cup) return { ok: false, text: 'Finish or leave your current cup first.' };
  if (s.coins < c.fee) return { ok: false, text: `The entry fee is ${c.fee} coins.` };
  s.coins -= c.fee; s.feats.cupsEntered = (s.feats.cupsEntered || 0) + 1; s.cup = { id, round: 0, seed: s.feats.cupsEntered };
  return { ok: true, text: `You are in. Three wins for the ${c.name}.` };
}
export const leaveCup = (s: Save) => { s.cup = null; };
export function cupFixture(s: Save): Fixture | null {
  const c = CUPS.find((x) => x.id === s.cup?.id); if (!c || !s.cup) return null;
  const { round, seed } = s.cup, bosses = rng('rush', s.seed, seed).shuffle([0, 1, 2, 4, 5, 7].filter((d) => s.career.finished || d < s.career.division));
  return { id: `cup:${c.id}:${seed}:${round}`, source: 'cup', opp: c.id === 'bosses' ? bossOf(bosses[round]).id : `gen:${c.id}-${s.seed}-${seed}-${round}${c.style ? ':' + c.style : ''}`, label: ['Quarter-final', 'Semi-final', 'Final'][round], size: c.size, arena: c.arena, minutes: 3, twist: c.twist, mode: c.mode, round };
}
export function cupResult(s: Save, won: boolean, news: News[]): number {
  const c = CUPS.find((x) => x.id === s.cup?.id); if (!c || !s.cup) return 0;
  if (!won) { news.push({ kind: 'cup', title: `Out of the ${c.name}`, text: 'You can enter again whenever you like.', good: false }); s.cup = null; return 0; }
  if (++s.cup.round < 3) { news.push({ kind: 'cup', title: `Through to the ${['', 'semi-final', 'final'][s.cup.round]}`, text: c.name, good: true }); return 0; }
  const first = !s.cupWins[c.id], coins = Math.round(c.coins * (first ? 1 : 0.5)); s.cupWins[c.id] = (s.cupWins[c.id] || 0) + 1; s.cup = null;
  news.push({ kind: 'cup', title: `You win the ${c.name}!`, text: `${coins} coins`, good: true });
  if (first) { giveTitle(s, c.title, news); for (const it of itemsFrom((u) => u.by === 'cup' && u.cup === CUPS.indexOf(c))) giveItem(s, it, `Won the ${c.name}`, news); }
  return coins;
}

// ---- endless: three lives, opponents get stronger, a choice every third stage ----
export const endlessOpen = (s: Save) => s.career.finished;
export function startEndless(s: Save): boolean {
  if (!endlessOpen(s) || s.endless.run) return false;
  s.endless.runs++; s.endless.run = { seed: s.endless.runs, stage: 0, hearts: 3, streak: 0, coins: 0, twist: null, choosing: false }; return true;
}
export interface EndlessChoice { id: string; title: string; text: string }
export function endlessChoices(s: Save): EndlessChoice[] {
  const run = s.endless.run; if (!run?.choosing) return [];
  const a = randomTwist(2, 'end', s.seed, run.seed, run.stage), l = [a]; let k = 0;
  while (l.length < 2) { const t = randomTwist(2, 'end', s.seed, run.seed, run.stage, ++k); if (!l.includes(t)) l.push(t); }
  return [...l.map((id) => ({ id, title: getTwist(id)!.name, text: `${getTwist(id)!.text} Three matches, 60% more coins.` })), run.hearts < 3 ? { id: 'heart', title: 'Repair', text: 'Get one life back and play on as normal.' } : { id: 'plain', title: 'Plain and simple', text: 'No surprises for three matches.' }];
}
export function chooseEndless(s: Save, id: string): boolean {
  const run = s.endless.run; if (!run || !endlessChoices(s).some((c) => c.id === id)) return false;
  run.choosing = false; run.twist = getTwist(id) ? id : null; if (id === 'heart') run.hearts++; return true;
}
export function endlessFixture(s: Save): Fixture | null {
  const run = s.endless.run; if (!run || run.choosing) return null;
  const r = rng('endless', s.seed, run.seed, run.stage), twist = getTwist(run.twist), size = Math.max(twist?.minSize || 1, r.pick([1, 2, 2, 3, 3])) as Size;
  return { id: `endless:${run.seed}:${run.stage}:${run.hearts}`, source: 'endless', opp: `gen:e${s.seed}-${run.seed}-${run.stage}`, label: `Stage ${run.stage + 1}`, size, arena: ARENAS[Math.floor(run.stage / 3) % ARENAS.length], minutes: 3, twist: run.twist || undefined, round: run.stage };
}
export function endlessResult(s: Save, won: boolean, news: News[]) {
  const run = s.endless.run; if (!run) return;
  if (won) {
    run.coins += Math.round((40 + run.stage * 12) * (run.twist ? 1.6 : 1)); run.stage++; run.streak++; s.endless.bestStreak = Math.max(s.endless.bestStreak, run.streak);
    if (run.stage > s.endless.best) { s.endless.best = run.stage; if (run.stage % 5 === 0) news.push({ kind: 'record', title: `New endless record: ${run.stage} stages`, text: '', good: true }); }
    if (run.stage % 3 === 0) { run.choosing = true; run.twist = null; }
  } else { run.hearts--; run.streak = 0; news.push({ kind: 'bad', title: run.hearts ? `${run.hearts} ${run.hearts === 1 ? 'life' : 'lives'} left` : 'The run is over', text: run.hearts ? 'Same stage, one more go.' : `You reached stage ${run.stage + 1}.`, good: false }); if (!run.hearts) endEndless(s, news); }
}
// Leaving early pays out everything earned so far.
export function endEndless(s: Save, news: News[] = []): number {
  const n = s.endless.run?.coins || 0; s.endless.run = null; if (n) { giveCoins(s, n); news.push({ kind: 'coins', title: `${n} coins from endless mode`, text: '', good: true }); } return n;
}

// ---- achievements ----
export const FEATS: Record<string, (r: MatchResult) => boolean> = {
  perfect: (r) => r.us > r.them && r.them === 0 && r.us >= 5, back2: (r) => r.us > r.them && scoreRun(r).down >= 2, back3: (r) => r.us > r.them && scoreRun(r).down >= 3, five: (r) => r.me.goals >= 5, busy: (r) => r.me.goals > 0 && r.me.assists > 0 && r.me.saves > 0 && r.me.demos > 0,
  wall: (r) => r.me.saves >= 7, buzzer: (r) => r.us - r.them === 1 && r.goals.length > 0 && r.goals[r.goals.length - 1].us && r.goals[r.goals.length - 1].t >= r.seconds - 5 && !r.overtime, flash: (r) => r.goals.some((g) => g.us && g.by === 'me' && g.t <= 8), rocket: (r) => r.me.fastestGoal >= 150,
  pacifist: (r) => r.us > r.them && r.me.bumps + r.me.demos === 0, oops: (r) => r.me.ownGoals > 0, groundhog: (r) => r.us > r.them && r.me.airTime < 10 && r.me.goals > 0, playmaker: (r) => r.me.assists >= 3, thriller: (r) => r.us + r.them >= 10, unlucky: (r) => r.us < r.them && r.me.mvp,
};
export interface AchievementDef { id: string; name: string; text: string; value: (s: Save) => number; tiers: number[] }
const st = (m: keyof SumStats) => (s: Save) => s.stats.all[m], ft = (id: string) => (s: Save) => s.feats[id] || 0, A = (id: string, name: string, text: string, value: (s: Save) => number, ...tiers: number[]): AchievementDef => ({ id, name, text, value, tiers });
export const ACHIEVEMENTS: AchievementDef[] = [
  A('goals', 'On the Scoresheet', 'Score {n} goals', st('goals'), 10, 100, 500, 1500), A('assists', 'After You', 'Set up {n} goals', st('assists'), 5, 50, 250), A('saves', 'Not Today', 'Make {n} saves', st('saves'), 10, 100, 500), A('epic', 'By a Whisker', 'Make {n} saves right on the line', st('epicSaves'), 1, 15, 75),
  A('wins', 'Winning Habit', 'Win {n} matches', st('wins'), 5, 50, 200, 500), A('matches', 'Regular', 'Play {n} matches', st('matches'), 10, 100, 400, 1000), A('hats', 'Three of a Kind', 'Score {n} hat-tricks', st('hatTricks'), 1, 15, 60), A('clean', 'Spotless', 'Win {n} without letting in a goal', st('cleanSheets'), 1, 15, 60),
  A('ot', 'Extra Helpings', 'Win {n} matches in overtime', st('overtimeWins'), 1, 10, 40), A('come', 'Never Over', 'Win {n} matches after falling behind', st('comebacks'), 1, 20, 80), A('mvp', 'Best on the Pitch', 'Be the best player {n} times', st('mvps'), 5, 50, 200), A('demos', 'Scrap Value', 'Demolish {n} cars', st('demos'), 5, 75, 300),
  A('bumps', 'Excuse Me', 'Bump {n} opponents', st('bumps'), 25, 250, 1000), A('aerial', 'Head in the Clouds', 'Score {n} goals while flying', st('aerialGoals'), 1, 25, 150), A('airtouch', 'Air Traffic', 'Touch the ball {n} times while flying', st('aerialTouches'), 10, 150, 800), A('long', 'From Way Out', 'Score {n} goals from your own half', st('longGoals'), 1, 15, 60),
  A('wallg', 'Off the Wall', 'Score {n} goals from the side wall', st('wallGoals'), 1, 15, 60), A('bank', 'Snooker', 'Score {n} goals off a wall', st('bankGoals'), 1, 20, 80), A('flip', 'Flip Side', 'Score {n} goals with a flip', st('flipGoals'), 5, 50, 250), A('double', 'Same Again', 'Hit {n} double taps', st('doubleTaps'), 1, 15, 60),
  A('reset', 'Four on the Ball', 'Get {n} flip resets', st('flipResets'), 1, 15, 75), A('touch', 'Ball Friend', 'Touch the ball {n} times', st('touches'), 250, 2500, 12000), A('pass', 'Sharing', 'Complete {n} passes', st('passes'), 20, 250, 1200), A('clear', 'Get It Out', 'Clear the ball {n} times', st('clears'), 20, 250, 1200),
  A('steal', 'Mine Now', 'Win the ball {n} times', st('steals'), 25, 300, 1500), A('kick', 'Quick Off the Line', 'Get the first touch at {n} kickoffs', st('kickoffWins'), 10, 150, 700), A('small', 'Breadcrumbs', 'Pick up {n} small boost pads', st('smallPads'), 100, 1500, 7000), A('big', 'Full Tank', 'Pick up {n} big boost pads', st('bigPads'), 50, 600, 3000),
  A('padst', 'Light Fingers', 'Take {n} boost pads from their half', st('padsStolen'), 20, 250, 1200), A('boost', 'Thirsty', 'Use {n} points of boost', st('boostUsed'), 5000, 60000, 300000), A('dist', 'Road Trip', 'Drive {n} km', (s) => s.stats.all.distance / 1000, 25, 300, 1500), A('super', 'Blink and Miss It', 'Spend {n} minutes at top speed', (s) => s.stats.all.supersonicTime / 60, 5, 60, 300),
  A('air', 'Frequent Flyer', 'Spend {n} minutes off the ground', (s) => s.stats.all.airTime / 60, 5, 60, 300), A('walls', 'Which Way Is Up', 'Spend {n} minutes on the walls', (s) => s.stats.all.wallTime / 60, 2, 25, 120), A('ceil', 'Spider', 'Spend {n} seconds on the ceiling', st('ceilingTime'), 5, 90, 400), A('slide', 'Sideways', 'Powerslide for {n} minutes', (s) => s.stats.all.slideTime / 60, 2, 25, 120), A('flips', 'Dizzy', 'Flip {n} times', st('flips'), 100, 1500, 7000),
  A('streak', 'On a Roll', 'Win {n} matches in a row', (s) => s.records.longestStreak, 3, 7, 12), A('fast', 'Speed Camera', 'Score at {n} km/h', (s) => s.records.fastestGoal, 90, 130, 170), A('rout', 'Mercy Rule', 'Win by {n} goals', (s) => s.records.biggestWin, 3, 6, 9), A('one', 'Quite a Night', 'Score {n} goals in one match', (s) => s.records.mostGoals, 3, 5, 7), A('gate', 'Gatekeeper', 'Make {n} saves in one match', (s) => s.records.mostSaves, 4, 7, 10), A('score', 'High Score', 'Finish a match with {n} points', (s) => s.records.mostScore, 400, 800, 1200),
  A('div', 'Climbing', 'Beat {n} division bosses', (s) => Math.max(s.career.history.filter((h) => !h.prestige).length, 0), 1, 4, 8), A('gold', 'Gold Standard', 'Win {n} gold medals', (s) => s.career.history.filter((h) => h.medal === 'gold').length, 1, 4, 8), A('encore', 'One More Time', 'Win the championship {n} times', (s) => s.career.history.filter((h) => h.division === 7).length, 1, 2, 4), A('goalsdone', 'To-Do List', 'Complete {n} match goals', ft('matchGoals'), 10, 100, 400), A('allgoals', 'Show-Off', 'Complete all three match goals in {n} matches', ft('allGoals'), 1, 15, 60),
  A('variety', 'A Bit of Everything', 'Complete {n} different match goals', (s) => Object.keys(s.goalsDone).length, 10, 30, 50), A('twists', 'Rule Bender', 'Win with {n} different twists', (s) => TWISTS.filter((t) => s.feats['twist:' + t.id]).length, 5, 12, 20), A('cup', 'Silverware', 'Win {n} special cups', (s) => Object.values(s.cupWins).reduce((a, b) => a + b, 0), 1, 5, 20), A('cupall', 'Trophy Cabinet', 'Win {n} different special cups', (s) => Object.keys(s.cupWins).length, 3, 6, 10),
  A('endless', 'Still Going', 'Reach stage {n} in endless mode', (s) => s.endless.best, 5, 12, 25), A('daily', 'Every Little Helps', 'Finish {n} daily challenges', ft('dailies'), 3, 30, 150), A('weekly', 'Long Haul', 'Finish {n} weekly challenges', ft('weeklies'), 1, 12, 50), A('days', 'See You Tomorrow', 'Play {n} days in a row', (s) => s.days.best, 3, 7, 30),
  A('items', 'Collector', 'Own {n} items for your car', (s) => s.owned.length, 5, 25, 60), A('titles', 'What Do I Call You?', 'Earn {n} titles', (s) => s.titles.length, 3, 12, 25), A('level', 'Growing Up', 'Reach level {n}', (s) => levelInfo(s.xp).level, 10, 50, LEVEL_CAP), A('coins', 'Piggy Bank', 'Earn {n} coins in total', (s) => s.coinsEarned, 2000, 25000, 100000), A('fans', 'Famous', 'Have {n} fans', (s) => s.fans, 500, 3000, 10000),
  A('friends', 'Full Garage', 'Have {n} team mates at once', (s) => s.roster.length, 3, 5, 6), A('bestmate', 'Star Pupil', 'Train a team mate to {n} in any skill', (s) => Math.max(0, ...s.roster.flatMap((m) => Object.values(m.attrs))), 65, 80, 95), A('close', 'Mind Readers', 'Get chemistry of {n} with a team mate', (s) => Math.max(0, ...s.roster.map((m) => m.chemistry)), 60, 85, 100), A('grudge', 'Popular With Rivals', 'Beat the same rival {n} times', (s) => Math.max(0, ...Object.values(s.rivals).map((r) => r.w)), 2, 4, 8),
  A('contract', 'Fine Print', 'Win {n} contracts', ft('contracts'), 1, 10, 40), A('sponsor', 'Your Logo Here', 'Finish {n} sponsor deals', ft('sponsors'), 1, 10, 40), A('online', 'Better Together', 'Play {n} matches with friends', (s) => s.stats.online.matches, 1, 20, 100),
  A('perfect', 'Five Star', 'Win 5-0 or better', ft('perfect'), 1), A('back2', 'Great Escape', 'Win after being 2 goals behind', ft('back2'), 1), A('back3', 'Miracle Worker', 'Win after being 3 goals behind', ft('back3'), 1), A('busy', 'Full House', 'Goal, assist, save and demolition in one match', ft('busy'), 1), A('buzzer', 'Last Gasp', 'Score the winner in the last 5 seconds', ft('buzzer'), 1), A('flash', 'Still Sitting Down', 'Score within 8 seconds of the start', ft('flash'), 1),
  A('pacifist', 'Perfect Manners', 'Win without bumping anyone', ft('pacifist'), 1), A('oops', 'Wrong Way', 'Score an own goal. It happens', ft('oops'), 1), A('grounded', 'Down to Earth', 'Score and win with less than 10 seconds in the air', ft('groundhog'), 1), A('thriller', 'Value for Money', 'Play a match with 10 goals or more', ft('thriller'), 1), A('unlucky', 'Not My Fault', 'Lose as the best player on the pitch', ft('unlucky'), 1), A('playmaker', 'Generous', 'Set up 3 goals in one match', ft('playmaker'), 1), A('kettle', 'Tea Time', 'Put the Grand Kettle back together', (s) => +s.career.finished, 1),
];
export const TIER_NAMES = ['Bronze', 'Silver', 'Gold', 'Platinum'];
const TIER_COINS = [30, 80, 200, 400], big = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
export interface AchievementView { id: string; name: string; text: string; tier: number; tiers: number; value: number; target: number; done: boolean; coins: number }   // tier: how many are won; text and target: the next one
export const achievements = (s: Save): AchievementView[] => ACHIEVEMENTS.map((a) => { const tier = s.achievements[a.id] || 0, i = Math.min(tier, a.tiers.length - 1), v = a.value(s); return { id: a.id, name: a.name, text: count(a.text, a.tiers[i], big(a.tiers[i])), tier, tiers: a.tiers.length, value: Math.min(Math.floor(v), a.tiers[i]), target: a.tiers[i], done: tier >= a.tiers.length, coins: TIER_COINS[i] }; });
export function checkAchievements(s: Save, news: News[]) {
  for (const a of ACHIEVEMENTS) {
    const v = a.value(s); let t = s.achievements[a.id] || 0;
    while (t < a.tiers.length && v >= a.tiers[t]) {
      giveCoins(s, TIER_COINS[t]); t++; s.achievements[a.id] = t;
      news.push({ kind: 'achievement', title: a.name + (a.tiers.length > 1 ? ` (${TIER_NAMES[t - 1]})` : ''), text: `${count(a.text, a.tiers[t - 1], big(a.tiers[t - 1]))}: ${TIER_COINS[t - 1]} coins`, good: true });
      if (t === a.tiers.length && t >= 3) giveTitle(s, a.name, news);
    }
  }
}
// ---- statistics ----
export const emptySum = (): SumStats => ({ ...(Object.fromEntries(METRICS.map((m) => [m, 0])) as Record<Metric, number>), matches: 0, wins: 0, losses: 0, overtimeWins: 0, seconds: 0, mvps: 0, goalsFor: 0, goalsAgainst: 0, hatTricks: 0, cleanSheets: 0, comebacks: 0 });
export function addStats(s: Save, buckets: StatBucket[], r: MatchResult, news: News[]) {
  const won = r.us > r.them, m = r.me, run = scoreRun(r);
  for (const b of new Set<StatBucket>(['all', ...buckets])) {
    const t = s.stats[b]; for (const k of METRICS) t[k] += m[k];
    t.matches++; t.seconds += r.seconds; if (!r.points) { t.goalsFor += r.us; t.goalsAgainst += r.them; } t.mvps += +m.mvp; t.hatTricks += +(m.goals >= 3);
    if (won) { t.wins++; t.overtimeWins += +r.overtime; t.cleanSheets += +(r.them === 0 && !r.points); t.comebacks += +(run.down > 0); } else t.losses++;
  }
  s.streak = won ? Math.max(0, s.streak) + 1 : Math.min(0, s.streak) - 1;
  const R = s.records, old = s.stats.all.matches > 5, mine = r.goals.filter((g) => g.us && g.by === 'me' && !g.own), first = mine.length ? mine[0].t : 0;
  const up = (k: keyof typeof R, v: number, text: string) => { if (v > R[k]) { if (old && R[k] > 0) news.push({ kind: 'record', title: 'New personal best', text, good: true }); R[k] = Math.round(v * 10) / 10; } };
  up('mostGoals', m.goals, `${m.goals} goals in a match`); up('mostSaves', m.saves, `${m.saves} saves in a match`); up('mostAssists', m.assists, `${m.assists} assists in a match`); up('mostDemos', m.demos, `${m.demos} demolitions in a match`); up('mostTouches', m.touches, `${m.touches} touches in a match`);
  up('fastestGoal', m.fastestGoal, `Fastest goal: ${Math.round(m.fastestGoal)} km/h`); up('topBallSpeed', m.topBallSpeed, `Hardest hit: ${Math.round(m.topBallSpeed)} km/h`); if (m.topCarSpeed > R.topCarSpeed) R.topCarSpeed = Math.round(m.topCarSpeed);
  up('mostScore', m.score, `${m.score} points in a match`); if (m.supersonicTime > R.mostSupersonic) R.mostSupersonic = Math.round(m.supersonicTime);
  if (won) { if (!r.points) up('biggestWin', r.us - r.them, `Biggest win: ${r.us}-${r.them}`); up('bestComeback', run.down, `Won from ${run.down} behind`); up('longestStreak', s.streak, `${s.streak} wins in a row`); }
  if (mine.length && first > 0 && (!R.quickestGoal || first < R.quickestGoal)) { if (R.quickestGoal && old) news.push({ kind: 'record', title: 'New personal best', text: `Quickest goal: ${first.toFixed(1)} s`, good: true }); R.quickestGoal = Math.round(first * 10) / 10; }
}
export interface StatGroup { title: string; rows: { label: string; value: string }[] }
export function statsView(s: Save, bucket: StatBucket = 'all'): StatGroup[] {
  const t = s.stats[bucket], n = Math.max(1, t.matches), R = s.records, row = (label: string, v: number | string, per = false) => ({ label, value: typeof v === 'string' ? v : big(Math.round(v)) + (per && t.matches ? ` (${(v / n).toFixed(1)} a match)` : '') }), min = (x: number) => (x >= 3600 ? `${Math.floor(x / 3600)} h ${Math.floor((x % 3600) / 60)} min` : `${Math.floor(x / 60)} min`);
  const g: StatGroup[] = [
    { title: 'Results', rows: [row('Matches', t.matches), row('Wins', t.wins), row('Losses', t.losses), row('Win rate', `${t.matches ? Math.round((t.wins / n) * 100) : 0}%`), row('Overtime wins', t.overtimeWins), row('Wins after falling behind', t.comebacks), row('Team goals', `${t.goalsFor} for, ${t.goalsAgainst} against`), row('Time on the pitch', min(t.seconds))] },
    { title: 'Attack', rows: [row('Goals', t.goals, true), row('Assists', t.assists, true), row('Shots', t.shots, true), row('Shots that go in', `${t.shots ? Math.min(100, Math.round((t.goals / t.shots) * 100)) : 0}%`), row('Hat-tricks', t.hatTricks), row('Goals while flying', t.aerialGoals), row('Goals from your own half', t.longGoals), row('Goals with a flip', t.flipGoals), row('Passes', t.passes, true)] },
    { title: 'Defence', rows: [row('Saves', t.saves, true), row('Saves on the line', t.epicSaves), row('Clearances', t.clears, true), row('Balls won', t.steals, true), row('Wins without conceding', t.cleanSheets), row('Own goals', t.ownGoals)] },
    { title: 'Driving', rows: [row('Distance', `${big(Math.round(t.distance / 1000))} km`), row('At top speed', min(t.supersonicTime)), row('In the air', min(t.airTime)), row('On the walls', min(t.wallTime)), row('Flips', t.flips, true), row('Boost used', `${big(Math.round(t.boostUsed / 100))} tanks`), row('Demolitions', t.demos, true), row('Times demolished', t.demoed, true)] },
  ];
  if (bucket === 'all') g.push({ title: 'Personal bests', rows: [row('Most goals', R.mostGoals), row('Most saves', R.mostSaves), row('Most assists', R.mostAssists), row('Highest score', R.mostScore), row('Fastest goal', `${Math.round(R.fastestGoal)} km/h`), row('Hardest hit', `${Math.round(R.topBallSpeed)} km/h`), row('Quickest goal', R.quickestGoal ? `${R.quickestGoal} s` : '-'), row('Biggest win', R.biggestWin ? `by ${R.biggestWin}` : '-'), row('Best comeback', R.bestComeback ? `from ${R.bestComeback} behind` : '-'), row('Longest winning streak', R.longestStreak)] });
  return g;
}
export function rivalList(s: Save) { return Object.entries(s.rivals).map(([id, m]) => ({ team: getTeam(id), ...m })).filter((x) => x.team.division >= 0).sort((a, b) => b.w + b.l - a.w - a.l); }
// The closest small goals, for the main menu: something is always nearly done.
export interface NearGoal { title: string; text: string; frac: number; screen: 'awards' | 'challenges' | 'garage' }
export function nearGoals(s: Save, now = new Date(), n = 4): NearGoal[] {
  const l = levelInfo(s.xp), nx = levelReward(l.level + 1), out: NearGoal[] = [];
  if (l.level < LEVEL_CAP) out.push({ title: `Level ${l.level + 1}`, text: `${l.need - l.into} XP to go${nx.items[0] ? `, wins you: ${nx.items[0].name}` : ''}`, frac: l.frac, screen: 'garage' });
  for (const c of challenges(s, now).daily) if (!c.done) out.push({ title: 'Daily challenge', text: `${c.text} (${c.progress}/${c.target})`, frac: c.progress / c.target, screen: 'challenges' });
  const a = achievements(s).filter((x) => !x.done && x.tiers > 1 && x.value < x.target).sort((x, y) => y.value / y.target - x.value / x.target).slice(0, 3).map((x): NearGoal => ({ title: x.name, text: `${x.text} (${big(x.value)}/${big(x.target)})`, frac: x.value / x.target, screen: 'awards' }));
  return [...out, ...a].sort((x, y) => y.frac - x.frac).slice(0, n);
}
export type { Twist };
