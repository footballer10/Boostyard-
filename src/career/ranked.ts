// Solo ranks: a ladder against bots, separate for 1v1, 2v2 and 3v3. Pure logic: every function changes the given save in place.
// 8 ranks of 3 steps, 100 points a step. The points decide how strong the bots are, so a rank always means the same thing.
import { applyQuickMatch } from './career';
import { lookFor } from './catalog';
import { levelOf } from './league';
import { giveCoins, giveDrop, giveTitle } from './progress';
import { clamp, hash, rng } from './rng';
import type { ArenaId } from '../game/types';
import type { BotDriver, MatchResult, News, Rarity, ResultReport, Save, Size, Style, Weakness } from './types';

export const STEP = 100, TOP_STEP = 23, PLACE = 5;
export interface RankState { points: number; placed: number; streak: number; strikes: number; promo: boolean; best: number; top: number; w: number; l: number; n: number }   // best: this season, top: ever, -1 = none. n counts every match, for the next opponents
export interface RankNote { title: string; text: string; good: boolean }
export interface RankedState { season: string; s1: RankState; s2: RankState; s3: RankState; live: string; past: { key: string; best: number; coins: number }[]; notes: RankNote[] }
export const blankRank = (): RankState => ({ points: 0, placed: 0, streak: 0, strikes: 0, promo: false, best: -1, top: -1, w: 0, l: 0, n: 0 });
export const blankRanked = (): RankedState => ({ season: '', s1: blankRank(), s2: blankRank(), s3: blankRank(), live: '', past: [], notes: [] });

export interface RankDef { name: string; text: string; keeper: { name: string; style: Style; weakness: Weakness; hi: string }; cast: [string, Style, string][] }
// keeper: who guards the way into this rank (the promotion match).
const k = (name: string, style: Style, weakness: Weakness, hi: string) => ({ name, style, weakness, hi });
export const RANKS: RankDef[] = [
  { name: 'Rustbucket', text: 'It starts. Most mornings.', keeper: k('Creaky Colin', 'balanced', 'sleepyKickoff', 'Is this thing on?'), cast: [['Wobbly Wilf', 'chaser', 'Which pedal is go?'], ['Squeaks', 'balanced', 'Do not mind the noise.'], ['Handbrake Hattie', 'keeper', 'I have parked. That counts.'], ['Drizzle', 'balanced', 'My wipers are winning.'], ['Bucket Bev', 'chaser', 'I brought a mop.'], ['Two-Door Theo', 'demo', 'Sorry in advance.'], ['Lumpy', 'balanced', 'The seat is a crate.']] },
  { name: 'Tinplate', text: 'Thin, shiny and surprisingly loud.', keeper: k('Tinny Tina', 'keeper', 'nearPostGap', 'You must be this shiny to enter.'), cast: [['Can-Do Carlos', 'chaser', 'I can do it!'], ['Rattle', 'demo', 'Hear me coming.'], ['Sardine Sid', 'passer', 'Room for one more.'], ['Ring Pull', 'thief', 'Snack break.'], ['Bean', 'balanced', 'Full of beans.'], ['Foil', 'dribbler', 'Handle with care.'], ['Lidia', 'keeper', 'Lid stays on.']] },
  { name: 'Copper', text: 'Warm, quick to react, turns green under pressure.', keeper: k('Sparky Mags', 'chaser', 'overcommits', 'Mind the current, love.'), cast: [['Penny Farthing', 'thief', 'Every pad counts.'], ['Kettlewell', 'balanced', 'Nearly boiling.'], ['Wirework', 'passer', 'Connected.'], ['Verdi Gris', 'keeper', 'I only get better with age.'], ['Pipes', 'dribbler', 'Smooth flow.'], ['Bobbin', 'chaser', 'Round and round we go.'], ['Socket', 'demo', 'Shocking, I know.']] },
  { name: 'Steel', text: 'Solid. People lean on you.', keeper: k('Girder Greta', 'keeper', 'slowTurnaround', 'I hold up buildings. You are a car.'), cast: [['Rivet', 'demo', 'This will stick.'], ['Forge', 'balanced', 'Made for this.'], ['Ingot Ingrid', 'keeper', 'Heavy traffic ahead.'], ['Temper', 'chaser', 'I never lose mine. Much.'], ['Beam', 'aerial', 'Going up.'], ['Magnet Moe', 'dribbler', 'It just follows me.'], ['Crowbar', 'thief', 'Is this open?']] },
  { name: 'Chrome', text: 'Everyone can see themselves losing in your doors.', keeper: k('Mirror Mira', 'dribbler', 'weakLeft', 'Lovely. Two of me to beat.'), cast: [['Polish', 'passer', 'Tidy play, please.'], ['Glint', 'aerial', 'Look at me. Look up at me.'], ['Hubcap Harriet', 'balanced', 'Spinning nicely.'], ['Slick', 'dribbler', 'Try holding on.'], ['Reflex', 'keeper', 'I saw that yesterday.'], ['Dazzle', 'chaser', 'Sunglasses on.'], ['Vain Wayne', 'demo', 'You scratched it. Now I scratch you.']] },
  { name: 'Nitro', text: 'Loud, blue and gone.', keeper: k('Fuse Fontaine', 'aerial', 'jumpsEarly', 'Stand back. Further.'), cast: [['Afterburn Abi', 'aerial', 'See you on the ceiling.'], ['Redline', 'chaser', 'I do not have a slow.'], ['Octane Otis', 'demo', 'Coming through you.'], ['Vapour', 'dribbler', 'You will grab nothing.'], ['Pressure Pam', 'passer', 'Now. NOW.'], ['Blowtorch', 'thief', 'Your boost burns well.'], ['Gauge', 'keeper', 'All readings normal. For me.']] },
  { name: 'Starfire', text: 'You stopped landing some time ago.', keeper: k('Nova Nightingale', 'aerial', 'weakLeft', 'I will try to make it quick and pretty.'), cast: [['Perihelia', 'aerial', 'Gravity is a suggestion.'], ['Flare', 'chaser', 'Blink and it is in.'], ['Eclipse Eddie', 'keeper', 'Lights out.'], ['Corona Cole', 'dribbler', 'Orbiting the ball.'], ['Pulsar', 'passer', 'On the beat, every beat.'], ['Umbra', 'thief', 'You had boost. Had.'], ['Solstice', 'balanced', 'The longest day of your life.']] },
  { name: 'Grand Kettle', text: 'The name on the cup, and the tea in it.', keeper: k('The Tea Lady', 'balanced', 'sleepyKickoff', 'One lump or two, dear?'), cast: [['Darjeeling', 'dribbler', 'Elegant, and slightly bitter.'], ['Earl of Grey', 'passer', 'After you. No, after me.'], ['Samovar', 'keeper', 'Nothing has gone in since spring.'], ['Oolong Way Home', 'aerial', 'You will need a longer ladder.'], ['Whistler', 'chaser', 'Fweee. That is your warning.'], ['Scald', 'demo', 'Too hot for you.'], ['Last Biscuit', 'thief', 'Mine. Always.']] },
];
export const rankOf = (step: number) => clamp(Math.floor(step / 3), 0, 7);
export const stepName = (step: number) => `${RANKS[rankOf(step)].name} ${['I', 'II', 'III'][clamp(step, 0, TOP_STEP) % 3]}`;
export const stepOf = (points: number) => clamp(Math.floor(points / STEP), 0, TOP_STEP);
// Bots at this many points: level 1 at the bottom, 9.2 on entering the top rank, 10 on its last step.
export const rankLevel = (points: number) => clamp(1 + (points / 2100) * 8.2, 1, 10);
const pointsAt = (level: number) => ((level - 1) / 8.2) * 2100;
const key = (size: Size) => `s${size}` as 's1' | 's2' | 's3';
export const rankState = (s: Save, size: Size): RankState => s.ranked[key(size)];
// The step to show, or -1 before the five placement matches are done. Waiting for a promotion match still shows the old rank.
export const rankStep = (r: RankState) => (r.placed < PLACE ? -1 : r.promo ? stepOf(r.points) - 1 : stepOf(r.points));
export const bestSize = (s: Save): Size => ([1, 2, 3] as Size[]).reduce((a, b) => (rankStep(rankState(s, b)) > rankStep(rankState(s, a)) ? b : a), 1 as Size);

// ---- seasons: one a month ----
export const seasonKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const seasonName = (kk: string) => `${MONTHS[+kk.slice(5) - 1] || 'This'} ${kk.slice(0, 4)}`;
export const seasonEnds = (d = new Date()) => +new Date(d.getFullYear(), d.getMonth() + 1, 1) - +d;
const PRIZE: Rarity[] = ['common', 'common', 'rare', 'rare', 'rare', 'epic', 'epic', 'legendary'];
export const seasonPrize = (step: number) => ({ coins: 150 + 75 * step, rarity: PRIZE[rankOf(step)] });
export const seasonTitle = (step: number, kk: string) => `${RANKS[rankOf(step)].name} of ${MONTHS[+kk.slice(5) - 1]}`;
export const seasonBest = (s: Save) => Math.max(s.ranked.s1.best, s.ranked.s2.best, s.ranked.s3.best);
// Pays out the last season and eases everyone a step or so down. A clock set back never starts a season.
export function rollSeason(s: Save, now = new Date()): News[] {
  const R = s.ranked, kk = seasonKey(now), news: News[] = []; if (R.season && kk <= R.season) return news;
  const best = seasonBest(s), old = R.season; R.season = kk; if (!old) return news;
  if (best >= 0) {
    const p = seasonPrize(best); giveCoins(s, p.coins); news.push({ kind: 'coins', title: `${p.coins} coins`, text: `Best rank: ${stepName(best)}`, good: true });
    giveTitle(s, seasonTitle(best, old), news); giveDrop(s, p.rarity, `season${old}`, `${seasonName(old)} season`, news);
    R.past = [{ key: old, best, coins: p.coins }, ...R.past].slice(0, 24);
    const it = news.find((n) => n.item)?.item, more = news.at(-1)!;      // with every item owned already, the present is coins
    R.notes.push({ title: `${seasonName(old)} is over`, text: `Your best rank was ${stepName(best)}. You get ${p.coins.toLocaleString('en-GB')} coins, the title "${seasonTitle(best, old)}" and ${it ? `a present: ${it.name}` : `another ${more.title}`}.`, good: true });
  }
  for (const z of [1, 2, 3] as Size[]) { const r = rankState(s, z); if (r.placed >= PLACE) r.points = Math.max(0, stepOf(r.points - (r.promo ? 1 : 0)) * STEP - 60); Object.assign(r, { promo: false, strikes: 0, streak: 0, best: -1, w: 0, l: 0 }); }
  return news;
}

// ---- the next match ----
export interface RankedSetup { id: string; size: Size; arena: ArenaId; minutes: number; level: number; edge: number; promo: number; opponents: (BotDriver & { hi: string })[]; teammates: (BotDriver & { hi: string })[] }   // promo: the rank you play for, 0 = ordinary match
const ARENAS: ArenaId[] = ['sunset', 'neon', 'snow', 'canyon', 'orbital', 'reef', 'garden', 'volcano'], WEAK: Weakness[] = ['slowTurnaround', 'overcommits', 'boostHungry', 'weakAerial', 'nearPostGap', 'panicsUnderPressure', 'jumpsEarly', 'weakLeft', 'sleepyKickoff'];
const r1 = (n: number) => Math.round(clamp(n, 1, 10) * 10) / 10;
// First match ever at this size: start a little under what the game already knows about the player.
export const startPoints = (s: Save) => Math.round(clamp(pointsAt(levelOf(s.rating)) - 120, 0, 1300));
export function rankedSetup(s: Save, size: Size): RankedSetup {
  const st = rankState(s, size), pts = st.placed || st.n ? st.points : startPoints(s), promo = st.promo ? rankOf(stepOf(st.points)) : 0, id = `ranked:${size}:${st.n}`, r = rng(id, s.seed);
  const level = r1(rankLevel(pts) + (promo ? 0.15 : 0)), own = RANKS[promo ? promo : rankOf(stepOf(pts))], fancy = Math.floor(rankOf(stepOf(pts)) / 3), pool = [...own.cast], take = () => pool.splice(r.int(pool.length), 1)[0];
  const driver = (name: string, style: Style, hi: string, lv: number, weakness: Weakness, captain = false) => ({ id: `rk:${name}`, name, level: r1(lv), style, weakness, look: lookFor(name, fancy), lookWords: '', captain, hi });
  const cast = (lv: number, cap = false) => { const [n, style, hi] = take(); return driver(n, style, hi, lv, WEAK[hash('weak', n) % WEAK.length], cap); };
  const opponents = Array.from({ length: size }, (_, i) => (promo && !i ? driver(own.keeper.name, own.keeper.style, own.keeper.hi, level + 0.2, own.keeper.weakness, true) : cast(level + (size === 1 ? 0 : i ? -0.1 : 0.1), !i)));
  const teammates = Array.from({ length: size - 1 }, () => cast(level));
  return { id, size, arena: r.pick(ARENAS), minutes: 4, level, edge: ((level - levelOf(s.rating)) * (size - 1)) / size, promo, opponents, teammates };
}

// ---- after a match ----
export interface RankChange { size: Size; before: number; after: number; stepBefore: number; stepAfter: number; delta: number; lines: { label: string; n: number }[]; move: 'rank' | 'step' | 'placed' | 'down' | null; promoReady: boolean; promo: 'won' | 'lost' | null; saved: boolean; placed: number; text: string }
export function moveRank(s: Save, size: Size, m: RankedSetup, won: boolean, margin: number, overtime: boolean, forfeit = false): RankChange {
  const r = rankState(s, size), lines: RankChange['lines'] = [], add = (label: string, n: number) => { if (n) lines.push({ label, n: Math.round(n) }); };
  if (!r.n) r.points = startPoints(s);
  const before = r.points, stepBefore = rankStep(r); let move: RankChange['move'] = null, promo: RankChange['promo'] = null, saved = false, text = '';
  const m3 = forfeit ? 3 : clamp(margin - 1, 0, 3); r.n++; r.streak = won ? Math.max(0, r.streak) + 1 : Math.min(0, r.streak) - 1; if (won) r.w++; else r.l++;
  if (r.placed < PLACE) {
    const f = [1.9, 1.6, 1.3, 1, 0.8][r.placed]; add(won ? 'Placement win' : 'Placement loss', (won ? 100 : -90) * f); add(won ? 'Winning margin' : forfeit ? 'Left the match' : 'Losing margin', (won ? 8 : -8) * m3 * f);
    r.placed++; r.points = clamp(before + lines.reduce((a, l) => a + l.n, 0), 0, 1799);
    if (r.placed === PLACE) { move = 'placed'; r.points = stepOf(r.points) * STEP + Math.max(20, r.points % STEP); r.strikes = 0; text = `Your first rank: ${stepName(stepOf(r.points))}.`; } else text = `${PLACE - r.placed} placement ${PLACE - r.placed === 1 ? 'match' : 'matches'} to go.`;
  } else if (r.promo) {
    const gate = Math.floor(before / 300) * 300; r.promo = false; r.strikes = 0;
    if (won) { promo = 'won'; move = 'rank'; add('Promotion', 20); r.points = gate + 20; text = `Promoted to ${RANKS[rankOf(stepOf(gate))].name}.`; }
    else { promo = 'lost'; add(forfeit ? 'Left the promotion match' : 'Promotion match lost', forfeit ? -60 : -35); r.points = gate - (forfeit ? 60 : 35); text = 'The gate stays shut for now. Win a match or two and you get another go.'; }
  } else {
    if (won) { add(overtime ? 'Win in overtime' : 'Win', overtime ? 20 : 24); add('Winning margin', 3 * m3); if (r.streak > 2) add(`${r.streak} wins in a row`, 5 * Math.min(5, r.streak - 2)); add('Playing above your rank', clamp((levelOf(s.rating) - m.level - 0.3) * 14, 0, 40)); }
    else if (forfeit) add('Left the match', -32); else { add(overtime ? 'Loss in overtime' : 'Loss', overtime ? -12 : -22); add('Losing margin', -2 * m3); if (r.streak < -3) add(`${-r.streak} losses in a row`, -4 * Math.min(4, -r.streak - 3)); }
    let d = lines.reduce((a, l) => a + l.n, 0); if (won && before >= 2300) d = Math.max(4, Math.round(d * 0.5));     // the very top is a slow climb
    const floor = stepOf(before) * STEP, gate = (Math.floor(before / 300) + 1) * 300; let p = before + d;
    if (won) { r.strikes = 0; if (p >= gate && gate <= 2100) { p = gate; r.promo = true; text = `Next up: a promotion match for ${RANKS[rankOf(stepOf(gate))].name}.`; } }
    else if (p < floor) {
      // One bad game never costs a step. At the bottom of a step it takes three losses in a row.
      if (floor > 0 && ++r.strikes >= 3) { p = floor - 35; r.strikes = 0; } else { p = floor; saved = floor > 0; if (saved) text = r.strikes === 2 ? 'Your step holds, but one more loss drops it.' : 'Your step is safe. One bad game never costs you a step.'; }
    }
    r.points = Math.max(0, p); const a = rankStep(r);
    if (a > stepBefore) { move = 'step'; text = `Up to ${stepName(a)}.`; } else if (a < stepBefore) { move = 'down'; text = `Down to ${stepName(a)}. It is a short way back up.`; }
  }
  const stepAfter = rankStep(r); r.best = Math.max(r.best, stepAfter); r.top = Math.max(r.top, stepAfter);
  return { size, before, after: r.points, stepBefore, stepAfter, delta: r.points - before, lines, move, promoReady: r.promo, promo, saved, placed: r.placed, text };
}
// Call when the match starts. If the page is closed before the end, settleRanked counts it as a loss next time.
export const beginRanked = (s: Save, m: RankedSetup) => { s.ranked.live = m.id; };
export function settleRanked(s: Save): RankChange | null {
  const id = s.ranked.live, size = +id.split(':')[1] as Size; s.ranked.live = ''; if (![1, 2, 3].includes(size)) return null;
  const m = rankedSetup(s, size); if (m.id !== id) return null;
  const c = moveRank(s, size, m, false, 3, false, true); s.ranked.notes.push({ title: 'You left a ranked match', text: `The ${size} against ${size} match counts as a loss: ${c.delta} points.`, good: false }); return c;
}
// Counts a finished ranked match once: coins, XP and statistics like any match, then the ladder.
export function applyRanked(s: Save, m: RankedSetup, result: MatchResult, now = new Date()): { report: ResultReport; change: RankChange | null } {
  const size = m.size, fresh = s.ranked.live === m.id && rankedSetup(s, size).id === m.id;
  if (!fresh) return { report: { won: result.us > result.them, score: '', headline: '', xp: 0, coins: 0, coinLines: [], xpLines: [], levelBefore: 0, levelAfter: 0, goals: [], unlocks: [], titles: [], news: [], duplicate: true }, change: null };
  s.ranked.live = ''; rollSeason(s, now);
  const won = !result.forfeit && result.us > result.them, change = moveRank(s, size, m, won, Math.abs(result.us - result.them), result.overtime, result.forfeit);
  const report = applyQuickMatch(s, result, { size, level: m.level, edge: m.edge }, now);
  return { report, change };
}
