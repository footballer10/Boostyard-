import { count } from './words';
// The career itself. The menu asks nextStep(save) what to show, calls the matching function, and asks again.
// Every function here changes the given save in place; the caller stores it afterwards.
import type { ArenaId, ModeId } from '../game/types';
import { itemsFrom, lookFor, defaultLook } from './catalog';
import { bossOf, DIVISIONS, getTeam, leagueTeams, starsOf, STYLE_NAMES, STYLE_TEXT, STYLE_TIP, WEAKNESS_NAMES, WEAKNESS_TIP } from './divisions';
import { applyEffects, buffText, getEvent, rollEvent } from './events';
import { addStats, advanceChallenges, checkAchievements, CUPS, cupResult, dailyScore, endlessResult, FEATS, refreshChallenges } from './extras';
import { getGoal, goalProgress, pickGoals, offer } from './goals';
import { baseLevel, ME, opponentLevel, pairs, rate, ratingOf, ROUNDS, simMatch, simWinner, table, winChance } from './league';
import { addMate, ATTRS, ATTR_NAMES, growMate, lineupMates, mateLines, mateOffset, mateWeakness, overall, shiftChem, shiftMood } from './mates';
import { dateKey, giveCoins, giveDrop, giveItem, giveTitle, giveXp, levelInfo } from './progress';
import { memory, quoteAfter, quoteBefore, remember, rivalTeam } from './rivals';
import { clamp, hash, rng } from './rng';
import { blankSave } from './save';
import type { Experience } from './save';
import { getTwist, randomTwist, SHOWDOWN } from './twists';
import type { Activity, ActivityKind, BotDriver, Briefing, Contract, DrillSkill, Fixture, MatchResult, MatchSetup, Medal, News, ResultReport, Save, Size, SponsorDeal, StatBucket, StoryCard, StoryEvent, Style, TeamInfo } from './types';

const START: Record<Experience, number> = { new: 1.6, some: 3.6, good: 6 };
// experience only sets the first guess of the skill rating; it finds the right level by itself within a few matches.
export function newSave(name: string, experience: Experience = 'new', seed = hash(name, Date.now(), Math.random())): Save {
  const s = blankSave(name, seed); s.rating = s.ratingPeak = ratingOf(START[experience]); startDivision(s, 0); return s;
}
const CAME_TOO = [
  '{n} leans on your car. "They moved us up as well. Funny, that. I asked for the same division as you." They have a notebook. Your name is on the cover.',
  'There is a familiar car in the car park, parked slightly too close to yours. {n} waves the notebook. It is thicker now.',
  '{n} is already at the hotel. They have asked for the room next to yours, "for research". You can hear pages turning.',
  '{n} has followed you again. They bring a biscuit for Gran and a dirty look for you. Gran says the biscuit is excellent.',
  '{n} arrives without the notebook for once. "I know it by heart," they say. They seem nervous. You have never seen that before.',
  '{n} is here too, of course. "One of us is going to finish this," they say. "I would like it to be me. I would not mind if it was you."',
  '{n} got a ticket to space. Nobody knows how. They have a seat in your corner, if you want them there.',
];
export function startDivision(s: Save, d: number) {
  const c = s.career, div = DIVISIONS[d], r = rng('division', s.seed, c.prestige, d);
  let teams = leagueTeams(d);
  // The rival with the biggest grudge follows you up and takes the weakest team's place.
  let nem = Object.entries(s.rivals).filter(([id, m]) => m.lastDivision === d - 1 && getTeam(id).division >= 0 && !getTeam(id).boss && !teams.some((t) => t.id === id)).sort((a, b) => b[1].grudge + b[1].l - (a[1].grudge + a[1].l))[0]?.[0] || null;
  if (c.rival && !teams.some((t) => t.id === c.rival)) nem = c.rival; else if (!c.rival && !c.prestige) c.rival = nem;      // once somebody holds a grudge, they come along every time
  if (nem) teams = [...teams.filter((t) => t.strength > -1), getTeam(nem)].slice(-7);
  const order = teams.map((t) => ({ t, k: t.strength + r.range(-0.5, 0.5) })).sort((a, b) => a.k - b.k).map((x) => x.t.id);
  Object.assign(c, { division: d, phase: 'season', round: 0, teams: order, results: [], event: null, eventMate: null, activityDone: true, side: null, sideDone: 0, drill: null, opp: null, slips: 0, bossLosses: 0, nemesis: nem, wins: 0, losses: 0, startPos: 0 });
  c.cards.push({ id: `div${d}`, kind: 'division', title: div.name, text: c.prestige ? `Encore ${c.prestige}. ${div.tagline} Everybody here has heard of you now, and everybody has been practising.` : div.hook, who: 'Gran Torque', arena: div.arena });
  if (nem) { const t = getTeam(nem); c.cards.push({ id: `nem${d}`, kind: 'chapter', title: `${t.name} came too`, text: CAME_TOO[(d - 1) % CAME_TOO.length].replace(/\{n\}/g, t.players[0]), who: t.players[0] }); }
  if (s.roster.length < 1) c.event = 'join1'; else if (d >= 1 && s.roster.length < 2) c.event = 'join2';
}
// ---- what to show next ----
export type Step =
  | { kind: 'story'; card: StoryCard } | { kind: 'event'; event: StoryEvent } | { kind: 'drill'; skill: DrillSkill }
  | { kind: 'activity'; activities: Activity[]; next: MatchSetup }        // choose one, then the match
  | { kind: 'match'; fixture: Fixture; setup: MatchSetup }
  | { kind: 'champion'; canPrestige: boolean };                            // the career is won: offer endless mode, cups and an encore
export function nextStep(s: Save): Step {
  const c = s.career;
  if (c.cards.length) return { kind: 'story', card: c.cards[0] };
  const e = getEvent(s); if (e && e.options.length) return { kind: 'event', event: e }; c.event = null;
  if (c.drill) return { kind: 'drill', skill: c.drill };
  if (c.phase === 'done') return { kind: 'champion', canPrestige: true };
  const fixture = careerFixture(s), setup = matchSetup(s, fixture);
  return !c.activityDone && !c.side && c.duel !== 'ready' ? { kind: 'activity', activities: activities(s), next: setup } : { kind: 'match', fixture, setup };
}
export const readCard = (s: Save) => { s.career.cards.shift(); };
export function chooseEvent(s: Save, optionId: string): { ok: boolean; text: string; news: News[] } {
  const e = getEvent(s), x = e?.options.find((y) => y.id === optionId), news: News[] = [];
  if (!e || !x) return { ok: false, text: '', news };
  if ((x.cost || 0) > s.coins) return { ok: false, text: `You need ${x.cost! - s.coins} more coins.`, news };
  s.coins -= x.cost || 0; const mate = s.career.eventMate; s.career.event = null; s.career.eventMate = null;
  applyEffects(s, x.effects, mate, `${e.id}/${s.career.steps}`, news); return { ok: true, text: x.text, news };
}
// The next career match. Friendly cup first, then league or playoffs.
export function careerFixture(s: Save): Fixture {
  const c = s.career, div = DIVISIONS[c.division], key = `${c.prestige}.${c.division}.${c.steps}`, r = rng('fixture', s.seed, key);
  const pick = (size: Size, p: number) => s.nextTwist && (getTwist(s.nextTwist)?.minSize || 1) <= size ? s.nextTwist : r.chance(Math.min(0.8, p + c.prestige * 0.15)) ? randomTwist(size, s.seed, key) : undefined;
  if (c.duel === 'ready' && c.rival) return { id: `showdown:${key}`, source: 'showdown', opp: c.rival, label: 'The rival showdown', size: 1, arena: 'sunset', minutes: 10, twist: SHOWDOWN.id, round: 0 };
  if (c.side) return { id: `friendly:${key}`, source: 'friendly', opp: c.side.opps[c.side.round], label: ['Friendly cup: semi-final', 'Friendly cup: final'][c.side.round], size: 2, arena: div.arena, minutes: 3, mode: c.side.mode, round: c.side.round };
  if (c.phase === 'season') {
    const size = div.sizes[c.round], seen = [...new Set(DIVISIONS.slice(0, c.division + 1).map((d) => d.arena))], away = c.round % 3 === 2 && seen.length > 1;
    return { id: `league:${key}`, source: 'league', opp: c.teams[c.round], label: `Round ${c.round + 1} of ${ROUNDS}`, size, arena: (away ? r.pick(seen.filter((a) => a !== div.arena)) : div.arena) as ArenaId, minutes: 4, twist: c.division === 0 && c.round < 2 && !c.prestige ? undefined : pick(size, 0.35), round: c.round };
  }
  const label = { playin: 'Last-chance match', semi: 'Semi-final', lucky: 'Second-chance match', final: 'Final', boss: 'Boss match', season: '', done: '' }[c.phase], source = c.phase === 'done' ? 'boss' : c.phase;
  const boss = source === 'boss', size = boss ? div.bossSize : div.playoffSize;
  return { id: `${source}:${key}`, source, opp: boss ? bossOf(c.division).id : c.opp || c.teams[0], label, size, arena: div.arena, minutes: boss || source === 'final' ? 5 : 4, twist: s.nextTwist ? pick(size, 0) : source === 'semi' ? pick(size, 0.3) : undefined, round: c.slips };
}
// ---- activities between matches ----
const SPONSORS = ['Slurpy Soup', 'Dodgy Dave\'s Tyres', 'Cloudberry Cola', 'The Sock Library', 'Moss & Sons Garden Gnomes', 'Honk Horns', 'Uncle Bun\'s Buns', 'Zip Zap Batteries'];
const DEALS: [SponsorDeal['metric'], string, number][] = [['goals', 'Score {n} goals', 4], ['saves', 'Make {n} saves', 5], ['wins', 'Win {n} matches', 2], ['demos', 'Demolish {n} opponents', 2], ['shots', 'Have {n} shots on goal', 10], ['touches', 'Touch the ball {n} times', 50], ['assists', 'Set up {n} goals', 2], ['clears', 'Clear the ball {n} times', 6]];
const CONTRACTS: [string, number][] = [['win2', 3], ['concede1', 2.5], ['score2', 2.5], ['cleansheet', 5], ['possess', 2.2], ['win3', 5], ['row3', 4]];
const DRILLS: [DrillSkill, string][] = [['shooting', 'Shooting practice'], ['saving', 'Goalkeeping practice'], ['aerials', 'Flying practice'], ['dribbling', 'Ball control practice'], ['driving', 'Driving practice']];
const actRng = (s: Save) => rng('activity', s.seed, s.career.prestige, s.career.division, s.career.steps);
const dealOf = (s: Save): SponsorDeal => { const r = rng('sponsor', s.seed, s.career.steps, s.career.prestige), [metric, , n] = r.pick(DEALS); return { id: `sp${s.career.steps}`, name: r.pick(SPONSORS), metric, target: n, progress: 0, matchesLeft: 3, coins: 180 + 45 * s.career.division }; };
export const sponsorText = (d: SponsorDeal) => count(DEALS.find((x) => x[0] === d.metric)?.[1] || 'Reach {n}', d.target);
function contractOf(s: Save, f: Fixture): Contract { const r = rng('contract', s.seed, s.career.steps, s.career.prestige), tw = getTwist(f.twist), l = CONTRACTS.filter(([g]) => !(tw && getGoal(g)!.not?.includes(tw.id))), [goal, pays] = r.pick(l.length ? l : [['possess', 2.2] as [string, number]]); return { goal, text: getGoal(goal)!.text, stake: 80 + 30 * s.career.division, pays }; }
export function activities(s: Save): Activity[] {
  const c = s.career, r = actRng(s), f = careerFixture(s), d = c.division, attr = r.pick(ATTRS), out: Activity[] = [], cost = 40 + 25 * d;
  const add = (kind: ActivityKind, title: string, text: string, reward: string, price = 0, more: Partial<Activity> = {}) => out.push({ id: kind, kind, title, text, reward, cost: price, affordable: s.coins >= price, ...more });
  if (s.roster.length) add('train', `${ATTR_NAMES[attr]} training`, 'Pick a team mate for a hard session. They improve, but it is tiring.', `+3 ${ATTR_NAMES[attr].toLowerCase()}, mood drops a little`, cost, { needsMate: true, attr });
  const pool: [ActivityKind, number][] = [['drill', 1], ['scout', 1], ['contract', 1.2], ['rest', s.roster.some((m) => m.mood < 50) ? 2.5 : 0.8], ['fans', 0.7]];
  if (!s.sponsor && c.phase === 'season') pool.push(['sponsor', 1.6]);
  if (c.phase === 'season' && c.sideDone < 1 && c.round >= 2) pool.push(['friendly', 1.2]);
  for (let k = 0; k < (d ? 2 : 1) && pool.length; k++) {
    let x = r.next() * pool.reduce((a, p) => a + p[1], 0), i = pool.findIndex((p) => (x -= p[1]) <= 0); if (i < 0) i = 0;
    const kind = pool.splice(i, 1)[0][0];
    if (kind === 'drill') add('drill', r.pick(DRILLS)[1], 'A short drill, just you and the ball. A better medal gives a better bonus.', 'Up to 50% more XP next match, and coins');
    else if (kind === 'scout') add('scout', 'Watch them play', `Sit in the stands with a notebook while ${getTeam(f.opp).name} train.`, 'A full report, and match goals pay double next match', 20 + 10 * d);
    else if (kind === 'contract') { const x2 = contractOf(s, f); add('contract', 'Risky contract', `A man in a long coat bets you cannot do this next match: "${x2.text}."`, `Pays ${Math.round(x2.stake * x2.pays)} coins. If you fail, you lose the ${x2.stake} you put in`, x2.stake); }
    else if (kind === 'rest') add('rest', 'Day off', 'No cars, no boost, no talking about cars or boost.', 'Mood and chemistry go up for everyone');
    else if (kind === 'fans') add('fans', 'Meet the fans', 'Sign posters, judge a cake, hold a baby. In any order.', `+${40 + 20 * d} fans and a few coins. More fans means more coins from every match`);
    else if (kind === 'sponsor') { const x2 = dealOf(s); add('sponsor', x2.name, `They will pay if you do this in the next ${x2.matchesLeft} matches: "${sponsorText(x2)}."`, `${x2.coins} coins, and nothing to lose`); }
    else if (kind === 'friendly') add('friendly', `Friendly cup: ${({ soccar: 'two-a-side', hoops: 'hoops', puck: 'ice puck', power: 'power-ups' } as Record<string, string>)[sideMode(s)]}`, 'Two short matches for fun and money. The league can wait a day.', `Up to ${220 + 60 * d} coins, fans and a present`);
  }
  add('skip', 'Straight to the match', 'You are ready.', 'Nothing');
  return out;
}
const sideMode = (s: Save): ModeId => (s.career.division < 1 ? 'soccar' : rng('side', s.seed, s.career.prestige, s.career.division).pick(['soccar', 'hoops', 'puck', 'power'] as ModeId[]));
// For kind 'train' pass the team mate's id.
export function chooseActivity(s: Save, id: string, opts: { mate?: string } = {}): { ok: boolean; text: string; news: News[] } {
  const c = s.career, news: News[] = [], fail = (text: string) => ({ ok: false, text, news });
  if (c.activityDone || c.side || c.duel === 'ready' || c.phase === 'done') return fail('Nothing to choose right now.');
  const a = activities(s).find((x) => x.id === id); if (!a) return fail('That is not on offer today.');
  if (!a.affordable) return fail(`You need ${a.cost - s.coins} more coins.`);
  const m = s.roster.find((x) => x.id === opts.mate), f = careerFixture(s), d = c.division;
  if (a.kind === 'train' && !m) return fail('Pick a team mate first.');
  let text = 'On to the match.';
  s.coins -= a.cost; c.activityDone = true;
  if (a.kind === 'train') { const n = growMate(m!, a.attr!, 3); shiftMood(m!, m!.personality === 'Eager' || m!.personality === 'Focused' ? 0 : -5); shiftChem(m!, 3); text = n ? `${m!.name}: ${ATTR_NAMES[a.attr!]} +${n}` : `${m!.name} cannot get any better at this, but enjoyed the company.`; news.push({ kind: 'mate', title: text, text: `Overall ${overall(m!.attrs)}`, good: n > 0 }); }
  else if (a.kind === 'drill') { c.drill = DRILLS.find((x) => x[1] === a.title)![0]; text = 'Warm up the car.'; }
  else if (a.kind === 'scout') { applyEffects(s, [{ k: 'buff', buff: 'scouted' }], null, a.id, news); text = 'You come home with eleven pages of notes and one good idea.'; }
  else if (a.kind === 'contract') { s.contract = contractOf(s, f); text = 'You shake hands. His glove is cold.'; }
  else if (a.kind === 'rest') { for (const x of s.roster) { shiftMood(x, 14); shiftChem(x, 5); } text = 'Somebody brought a kite. It was a very good day.'; news.push({ kind: 'mate', title: 'The team feels fresh', text: '', good: true }); }
  else if (a.kind === 'fans') { applyEffects(s, [{ k: 'fans', n: 40 + 20 * d }, { k: 'coins', n: 30 + 10 * d }], null, a.id, news); text = 'You held the baby correctly. The cake was a draw.'; }
  else if (a.kind === 'sponsor') { s.sponsor = dealOf(s); text = `There is now a sticker on your car: ${s.sponsor.name}.`; }
  else if (a.kind === 'friendly') { c.side = { opps: [`gen:f${s.seed}-${c.steps}-a`, `gen:f${s.seed}-${c.steps}-b`], round: 0, mode: sideMode(s) }; c.sideDone++; text = 'You sign up. The trophy appears to be a jug.'; }
  return { ok: true, text, news };
}
// After the practice drill: medal 0 (skipped or missed) to 3 (gold).
export function finishDrill(s: Save, medal: 0 | 1 | 2 | 3): News[] {
  const news: News[] = []; if (!s.career.drill) return news; s.career.drill = null;
  if (medal > 0) { applyEffects(s, [{ k: 'coins', n: 20 * medal }, { k: 'xp', n: 30 * medal }], null, 'drill', news); if (medal > 1) applyEffects(s, [{ k: 'buff', buff: 'sharp' }], null, 'drill', news); }
  return news;
}
// ---- setting up a match ----
const PARTNER: Record<Style, Style> = { balanced: 'balanced', chaser: 'keeper', keeper: 'chaser', demo: 'balanced', aerial: 'passer', dribbler: 'keeper', passer: 'aerial', thief: 'dribbler' };
export function matchSetup(s: Save, f: Fixture): MatchSetup {
  const twist = f.mode && f.mode !== 'soccar' ? null : getTwist(f.twist), inCareer = !['cup', 'endless', 'daily'].includes(f.source), c = s.career, team = rivalTeam(s, f.opp), seed = hash(f.id, f.source === 'daily' ? 0 : s.seed);
  const level = opponentLevel(s, f, team, twist), fancy = team.boss ? 1 : 0, div = c.finished && !inCareer ? 7 : c.division;
  const opponents = team.players.slice(0, f.size).map((name, i): BotDriver => ({ id: `${team.id}:${i}`, name, level: Math.round(clamp(level + (f.size === 1 ? 0 : i === 0 ? 0.2 : f.size === 2 ? -0.2 : -0.1), 1, 10) * 10) / 10, style: i === 1 ? PARTNER[team.style] : team.style, weakness: team.weakness, look: lookFor(team.id + name, fancy), lookWords: `${STYLE_NAMES[i === 1 ? PARTNER[team.style] : team.style]} in ${team.name} colours`, captain: i === 0 }));
  const me = baseLevel(s), mates = lineupMates(s).slice(0, Math.max(0, f.size - 1 - (twist?.teammatesMissing || 0)));
  const teammates = mates.map((m): BotDriver => ({ id: m.id, name: m.name, level: Math.round(clamp(me + mateOffset(m, div), 1, 10) * 10) / 10, style: m.style, weakness: mateWeakness(m), look: { ...lookFor('mate:' + m.id), paint: defaultLook().paint }, lookWords: `${m.personality} ${STYLE_NAMES[m.style].toLowerCase()}` }));
  const firstEver = f.source === 'league' && !c.prestige && !c.division && !c.wins && !c.losses;      // the very first match asks for simple things
  const own = f.mode === 'derby' ? ['bump2', 'demo3', rng('own', seed).pick(['bigpads4', 'super20'])] : f.mode === 'king' ? ['touch15', 'bigpads4', rng('own', seed).pick(['bump2', 'demo1'])] : null;      // no goals to score there
  const goals = own ? own.map((g) => offer(getGoal(g)!)) : firstEver ? ['score1', 'touch15', 'win2'].map((g) => offer(getGoal(g)!)) : pickGoals(s, f, team, twist, div, seed, (s.buffs.includes('scouted') || s.buffs.includes('doubleGoals') ? 2 : 1) * (1 + 0.12 * div)).filter((g) => !f.mode || f.mode === 'soccar' || !['long1', 'wallgoal', 'epic1', 'clears2', 'fast90', 'fast120', 'bank1', 'doubletap', 'slide8'].includes(g.id));
  if (goals.length < 3) for (const id of ['score1', 'win2', 'hat']) if (goals.length < 3 && !goals.some((g) => g.id === id)) goals.push(offer(getGoal(id)!));
  const us: [string, string] = team.colors[0] === '#1f8fff' ? ['#ffb703', '#ffffff'] : ['#1f8fff', '#ffffff'];
  return {
    id: f.id, fixture: f, arena: f.arena, mode: f.mode || 'soccar', size: f.size, minutes: twist?.minutes ? (twist.id === 'short' ? 2 : Math.max(twist.minutes, f.minutes)) : f.minutes, rules: twist?.rules || {}, twist, goals, team, opponents, teammates, startScore: twist?.startScore || [0, 0], goalLimit: twist?.goalLimit || 0,
    colors: { us, them: team.colors }, briefing: briefing(s, f, team, seed), level, mateEdge: f.size > 1 ? teammates.reduce((a, t) => a + t.level - me, 0) / f.size : 0, seed,
  };
}
function briefing(s: Save, f: Fixture, t: TeamInfo, seed: number): Briefing {
  const c = s.career, div = DIVISIONS[c.division], m = memory(s, t.id), scouted = s.buffs.includes('scouted'), twist = getTwist(f.twist), pos = table(c).find((r) => r.me)?.pos || 1;
  const cup = CUPS.find((x) => f.source === 'cup' && x.id === s.cup?.id), left = ROUNDS - c.round;
  const intro = {
    league: c.round === 0 ? 'First match of the season. The top four go through to the playoffs.' : left === 1 ? `Last match of the season. You are ${ord(pos)}, and the top four go through.` : `You are ${ord(pos)} in the table with ${left} matches to go.`, playin: 'You finished outside the top four, so this is the last way in. Win and you are in the semi-final.', semi: 'Win and you play the final. Lose and there is a second chance, but no gold medal.', lucky: 'Win this and you still get your shot at the boss.', final: 'The league title is on the table. Either way, the boss is waiting after this.',
    boss: `Win, and ${div.piece} of the Grand Kettle is yours.${c.bossLosses ? ` Attempt ${c.bossLosses + 1}. You know more than last time.` : ''}`, showdown: 'No table, no trophy, no boss. Just the two of you on the rooftop where it started. Whatever happens, the final is still yours to play afterwards.', friendly: 'Nothing at stake but money, fans and a jug.', cup: cup?.text || '', endless: `${s.endless.run?.hearts || 0} ${s.endless.run?.hearts === 1 ? 'life' : 'lives'} left.`, daily: 'Everyone in the world gets this match today. Play as often as you like; your best score counts.',
  }[f.source];
  // Bosses give a hint from the start and the full answer once you have lost to them or scouted them.
  const known = scouted || m.w + m.l > 0, tip = t.boss ? (known ? div.weaknessTip : `${STYLE_TIP[t.style]} They also have a weak spot. Scout them, or find it the hard way.`) : known ? `${STYLE_TIP[t.style]} Weak spot (${WEAKNESS_NAMES[t.weakness].toLowerCase()}): ${WEAKNESS_TIP[t.weakness]}` : STYLE_TIP[t.style];
  const quote = t.boss ? { who: t.players[0], text: c.bossLosses ? rng('boss', seed).pick(div.bossAgain) : t.motto } : f.source === 'daily' || f.source === 'endless' ? undefined : quoteBefore(s, t, seed), st = f.source === 'showdown' ? 5 : starsOf(t);
  return {
    title: t.name, kicker: f.source === 'showdown' ? f.label : `${cup ? cup.name : f.source === 'daily' ? 'Match of the day' : f.source === 'endless' ? 'Endless' : div.name} · ${f.label}`, intro, tip, quote, twistText: twist ? `${twist.name}: ${twist.text}` : f.mode === 'hoops' ? 'Hoops: drop the ball into the ring from above.' : f.mode === 'puck' ? 'Ice puck: it is flat and it does not stop.' : f.mode === 'power' ? 'Power-ups: a new trick every few seconds.' : f.mode === 'derby' ? 'Demolition: no ball. Wrecks are worth 3, hard hits 1, and double on the wanted car.' : f.mode === 'king' ? 'King of the Ball: a point for every second you keep it close, two while it rides on your roof.' : f.mode === 'homing' ? 'Homing Ball: it flies for whoever touched it last, faster with every return.' : undefined,
    opponent: { name: t.name, motto: t.motto, style: t.style, styleText: `${STYLE_NAMES[t.style]}: ${STYLE_TEXT[t.style]}`, strengthText: t.boss ? 'Division boss' : ['', 'Beatable', 'Decent', 'Good', 'Very good', 'Title favourites'][st], stars: st, record: m.w + m.l ? `You have won ${m.w} and lost ${m.l} against them` : 'You have never met' },
    contractText: s.contract && f.source !== 'friendly' && f.source !== 'cup' && f.source !== 'endless' && f.source !== 'daily' ? `Contract: ${s.contract.text}. Pays ${Math.round(s.contract.stake * s.contract.pays)} coins.` : undefined, sponsorText: s.sponsor ? `${s.sponsor.name}: ${sponsorText(s.sponsor)} (${Math.floor(s.sponsor.progress)}/${s.sponsor.target}, ${s.sponsor.matchesLeft} ${s.sponsor.matchesLeft === 1 ? 'match' : 'matches'} left)` : undefined,
  };
}
export const ord = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

// ---- after a match ----
const clean = (r: MatchResult): MatchResult => (r.forfeit ? { ...r, us: 0, them: Math.max(3, r.them) } : r.us === r.them ? { ...r, them: r.them + 1, overtime: true } : r);   // leaving counts as 0-3; a draw cannot stand, so it goes to the other side in overtime
const newReport = (s: Save, r: MatchResult): ResultReport => { const l = levelInfo(s.xp).level, won = r.us > r.them; return { won, score: `${r.us}-${r.them}${r.overtime ? ' (overtime)' : ''}`, headline: '', xp: 0, coins: 0, coinLines: [], xpLines: [], levelBefore: l, levelAfter: l, goals: [], unlocks: [], titles: [], news: [] }; };
function bank(s: Save, rep: ResultReport, r: MatchResult, scale: number, coinMult: number, buckets: StatBucket[], now: Date, goalsDone: number, seed: string) {
  const news = rep.news, sharp = s.buffs.includes('sharp'), full = r.forfeit ? 0 : clamp(r.seconds / 120, 0.25, 1);    // very short matches pay less
  const coin = (label: string, n: number) => { const v = Math.round(n); if (v) { rep.coinLines.push({ label, coins: v }); giveCoins(s, v); } }, xp = (label: string, n: number) => { const v = Math.round(n); if (v > 0) rep.xpLines.push({ label, xp: v }); };
  if (!r.forfeit) {
    coin(rep.won ? 'Win' : 'Match played', (rep.won ? 90 : 40) * scale * full); if (rep.won && r.us - r.them > 1) coin('Big win', 8 * Math.min(5, r.us - r.them) * scale * full);
    if (coinMult > 1) coin('Twist bonus', (rep.won ? 90 : 40) * scale * full * (coinMult - 1)); coin('Fans', Math.min(0.5, s.fans / 6000) * 90 * scale * full); if (s.buffs.includes('fired-up')) coin('Fired up', 25 * scale);
    xp('Match', 80 * full); if (rep.won) xp('Win', 80 * full); xp('How you played', Math.min(120, r.me.score / 5) * full); if (r.me.mvp) xp('Best on the pitch', 25 * full);
    const day = dateKey(now);
    if (s.days.last !== day) { const y = dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)); s.days.streak = s.days.last === y ? s.days.streak + 1 : 1; s.days.last = day; s.days.best = Math.max(s.days.best, s.days.streak); coin('First match of the day', 60 + 10 * Math.min(9, s.days.streak)); }
    s.fans += Math.round((rep.won ? 14 : 4) * scale); addStats(s, buckets, r, news); advanceChallenges(s, r, goalsDone, now, news);
    for (const [id, f] of Object.entries(FEATS)) if (f(r)) s.feats[id] = (s.feats[id] || 0) + 1;
    s.drops++; const p = rng('dropchance', s.seed, seed, s.stats.all.matches); if (s.drops >= 9 || (rep.won && s.drops >= 3 && p.chance(0.2))) { s.drops = 0; giveDrop(s, p.chance(0.08) ? 'epic' : p.chance(0.35) ? 'rare' : 'common', seed, 'A present from the crowd', news); }
    if (sharp) xp('Feeling sharp', rep.xpLines.reduce((a, l) => a + l.xp, 0) * 0.5);
  }
}
function finish(s: Save, rep: ResultReport, before: number) {
  rep.xp = rep.xpLines.reduce((a, l) => a + l.xp, 0); giveXp(s, rep.xp, rep.news); checkAchievements(s, rep.news);
  rep.levelAfter = levelInfo(s.xp).level; rep.coins = s.coins - before; rep.unlocks = rep.news.flatMap((n) => (n.item ? [n.item] : [])); rep.titles = rep.news.filter((n) => n.kind === 'title').map((n) => n.title.replace('New title: ', ''));
}
// Counts a finished career, cup, endless or daily match. Safe to call twice: the second call changes nothing.
export function applyResult(s: Save, setup: MatchSetup, result: MatchResult, now = new Date()): ResultReport {
  const r = clean(result), rep = newReport(s, r), f = setup.fixture, c = s.career, news = rep.news, before = s.coins, src = f.source, inCareer = !['cup', 'endless', 'daily'].includes(src);
  const current = src === 'daily' ? true : inCareer ? c.phase !== 'done' && careerFixture(s).id === f.id : src === 'cup' ? s.cup !== null && f.id.startsWith(`cup:${s.cup.id}:${s.cup.seed}:${s.cup.round}`) : s.endless.run !== null && f.id === `endless:${s.endless.run.seed}:${s.endless.run.stage}:${s.endless.run.hearts}`;
  if (!current || (src !== 'daily' && s.applied === f.id)) return { ...rep, duplicate: true };
  s.applied = f.id;
  const won = rep.won, margin = Math.abs(r.us - r.them), boss = src === 'boss', scale = (1 + 0.1 * (inCareer ? c.division : 3)) * (1 + 0.25 * c.prestige) * (boss ? 1.6 : src === 'final' || src === 'showdown' ? 1.4 : src === 'friendly' ? 0.6 : src === 'daily' ? 0.4 : src === 'endless' ? 0.4 : 1);
  rep.headline = won ? (boss ? 'Boss beaten!' : r.overtime ? 'Won it in overtime!' : margin >= 4 ? 'A thrashing!' : margin === 1 ? 'Just enough!' : 'Victory!') : r.forfeit ? 'You left the match' : r.overtime ? 'So close' : margin >= 4 ? 'A long afternoon' : margin === 1 ? 'Beaten by one' : 'Defeat';
  let done = 0;
  for (const g of setup.goals) { const p = goalProgress(g.id, r); rep.goals.push({ offer: g, done: p.done, value: p.value, target: p.target }); if (p.done) { done++; s.goalsDone[g.id] = (s.goalsDone[g.id] || 0) + 1; s.feats.matchGoals = (s.feats.matchGoals || 0) + 1; } }
  if (done === 3) s.feats.allGoals = (s.feats.allGoals || 0) + 1;
  bank(s, rep, r, scale, setup.twist?.coins || 1, [inCareer ? 'career' : src === 'cup' ? 'cup' : src === 'endless' ? 'endless' : 'quick', `s${f.size}` as StatBucket], now, done, f.id);
  for (const g of rep.goals) if (g.done) { rep.coinLines.push({ label: `Goal: ${g.offer.text}`, coins: g.offer.coins }); giveCoins(s, g.offer.coins); rep.xpLines.push({ label: g.offer.text, xp: g.offer.xp }); }
  if (done === 3) { rep.coinLines.push({ label: 'All three match goals', coins: 60 }); giveCoins(s, 60); }
  if (setup.twist && won) s.feats['twist:' + setup.twist.id] = (s.feats['twist:' + setup.twist.id] || 0) + 1;
  s.buffs = s.buffs.filter((b) => !['sharp', 'scouted', 'doubleGoals', 'fired-up'].includes(b)); if (f.twist && f.twist === s.nextTwist) s.nextTwist = null;
  if (!f.mode || f.mode === 'soccar') rate(s, setup.level, setup.mateEdge + (setup.twist?.ease || 0) * -1, won, margin, r.overtime);
  if (src === 'cup') { const n = cupResult(s, won, news); if (n) { rep.coinLines.push({ label: 'Cup prize', coins: n }); giveCoins(s, n); } }
  else if (src === 'endless') endlessResult(s, won, news);
  else if (src === 'daily') { refreshChallenges(s, now); const n = dailyScore(r, setup.level); if (won && !s.dailyMatch.done) { s.dailyMatch.done = true; rep.coinLines.push({ label: 'Match of the day won', coins: 150 }); giveCoins(s, 150); } if (n > s.dailyMatch.best) { s.dailyMatch.best = n; news.push({ kind: 'record', title: `Daily score: ${n}`, text: 'Your best today', good: true }); } }
  else careerResult(s, setup, r, rep);
  matesAfter(s, setup, r, rep, inCareer);
  finish(s, rep, before); return rep;
}
function matesAfter(s: Save, setup: MatchSetup, r: MatchResult, rep: ResultReport, official: boolean) {
  const g = rng('mates', s.seed, setup.id), played = setup.teammates.map((t) => s.roster.find((m) => m.id === t.id));
  if (!r.forfeit) played.forEach((m, i) => {
    if (!m) return; m.matches++; m.goals += r.mates[i]?.goals || 0; shiftMood(m, rep.won ? 4 : -4); shiftChem(m, rep.won ? 4 : 2);
    if (g.chance(0.5)) { const a = g.pick(ATTRS); if (growMate(m, a, 1)) rep.news.push({ kind: 'mate', title: `${m.name}: ${ATTR_NAMES[a]} +1`, text: 'Learned on the pitch', good: true }); }
  });
  if (official && setup.size > 1) for (const m of s.roster) if (!played.includes(m) && !setup.twist?.teammatesMissing) shiftMood(m, -1);
  const m = played.find((x) => x);
  if (m && !rep.quote && g.chance(0.4)) rep.quote = { who: m.name, text: mateLines(m.id)[rep.won ? 0 : 1] };
}
function careerResult(s: Save, setup: MatchSetup, r: MatchResult, rep: ResultReport) {
  const c = s.career, div = DIVISIONS[c.division], f = setup.fixture, won = rep.won, news = rep.news, t = setup.team, seed = hash(s.seed, c.prestige, c.division, c.steps), r0 = rng('after', seed);
  const coins = (label: string, n: number) => { const v = Math.round(n); rep.coinLines.push({ label, coins: v }); giveCoins(s, v); };
  c.steps++; c.event = null;
  if (s.sponsor) {
    const d = s.sponsor; d.progress += d.metric === 'wins' ? +won : r.me[d.metric]; d.matchesLeft--;
    if (d.progress >= d.target) { coins(d.name, d.coins); s.feats.sponsors = (s.feats.sponsors || 0) + 1; news.push({ kind: 'sponsor', title: `${d.name} is delighted`, text: `${d.coins} coins`, good: true }); s.sponsor = null; }
    else if (d.matchesLeft <= 0) { news.push({ kind: 'sponsor', title: `${d.name} peels off its sticker`, text: 'The deal has run out. No harm done.', good: false }); s.sponsor = null; }
  }
  if (c.side) {
    if (won) { coins('Friendly cup', c.side.round ? 150 + 40 * c.division : 70 + 20 * c.division); if (c.side.round) { s.fans += 60; news.push({ kind: 'cup', title: 'You win the friendly cup', text: 'It is a jug. It is your jug.', good: true }); giveDrop(s, 'common', `jug${c.steps}`, 'Friendly cup winner', news); } }
    else news.push({ kind: 'cup', title: 'Out of the friendly cup', text: 'You keep the team photo.', good: false });
    c.side = won && !c.side.round ? { ...c.side, round: 1 } : null; return;     // the league match after it follows directly
  }
  if (s.contract) { const k = s.contract; s.contract = null; if (goalProgress(k.goal, r).done) { coins('Contract won', k.stake * k.pays); s.feats.contracts = (s.feats.contracts || 0) + 1; news.push({ kind: 'contract', title: 'Contract won', text: `${Math.round(k.stake * k.pays)} coins in a paper bag`, good: true }); } else news.push({ kind: 'contract', title: 'Contract lost', text: `${k.stake} coins gone. The man in the coat nods.`, good: false }); }
  const was = memory(s, t.id).adapted, mem = remember(s, t.id, r.us, r.them);
  rep.quote = t.boss && !won ? { who: t.players[0], text: r0.pick(div.bossAgain) } : t.boss ? undefined : quoteAfter(t, won, Math.abs(r.us - r.them), r.overtime, seed);
  if (!was && mem.adapted && !t.boss) news.push({ kind: 'rival', title: `${t.name} will remember this`, text: 'Expect new tactics next time.', good: false });
  if (f.source === 'showdown') {
    c.duel = won ? 'won' : 'lost'; coins(won ? 'Showdown won' : 'Showdown played', won ? 600 : 250); giveTitle(s, won ? 'The Last Page' : 'Worthy Rival', news); if (won) giveDrop(s, 'epic', 'showdown', `A present from ${t.players[0]}`, news);
    news.push({ kind: 'rival', title: won ? `You beat ${t.players[0]} when it counted` : `${t.players[0]} wins the showdown`, text: 'The notebook is closed. Next up: the final.', good: won }); return;
  }
  if (won) c.wins++; else c.losses++;
  c.activityDone = false;
  const enter = (phase: typeof c.phase, opp: string | null) => { c.phase = phase; c.opp = opp; };
  const say = (title: string, text: string, good = true) => news.push({ kind: 'table', title, text, good });
  const goBoss = () => { enter('boss', bossOf(c.division).id); c.cards.push({ id: `boss${c.division}`, kind: 'boss', title: bossOf(c.division).name, text: div.bossIntro, who: bossOf(c.division).players[0], arena: div.arena }); };
  const others = (skip: (string | null)[]) => c.teams.filter((x) => !skip.includes(x)), pos = () => table(c);
  if (c.phase === 'season') {
    const old = c.round ? pos().find((x) => x.me)!.pos : 0;
    c.results.push({ r: c.round, a: ME, b: t.id, ga: r.us, gb: r.them, ot: r.overtime }, ...pairs(c.teams, c.round).map(([a, b]) => simMatch(a, b, c.round, hash(s.seed, c.prestige, c.division)))); c.round++;
    const tab = pos(), me = tab.find((x) => x.me)!.pos;
    if (c.round < ROUNDS) {
      say(`You are ${ord(me)}`, old && old !== me ? (me < old ? `Up from ${ord(old)}` : `Down from ${ord(old)}`) : `${ROUNDS - c.round} matches to go`, me <= 4);
      if (c.round === 4) c.cards.push({ id: `mid${c.division}`, kind: 'chapter', title: 'Half-time', text: me <= 4 ? `Gran sticks the table on the fridge. You are ${ord(me)}. "Top four gets in," she says, "and after that it is only tea and nerves." Then she lends you the good spanner.` : `Gran turns the table upside down. "Look, you are ${ord(9 - me)} from this side." Three matches left, the top four go through, and even fifth place gets a last chance.`, who: 'Gran Torque' });
    } else {
      c.startPos = me; coins(`Finished ${ord(me)}`, [260, 200, 160, 130, 90, 70, 60, 50][me - 1] * (1 + 0.15 * c.division)); const ids = tab.map((x) => x.id);
      if (me <= 4) { enter('semi', ids[4 - me]); say(`Into the playoffs in ${ord(me)} place`, `Next: ${getTeam(c.opp!).name} in the semi-final.`); } else { c.slips++; enter('playin', ids[3]); say(`${ord(me)} place`, 'Just outside the playoffs, but there is a last-chance match.', false); }
    }
  } else if (c.phase === 'playin') {
    if (won) { enter('semi', pos().find((x) => !x.me && x.id !== t.id)!.id); say('You are in!', 'The semi-final it is.'); } else { c.slips++; enter('playin', r0.pick(others([t.id]))); say('Not this time', 'Someone has dropped out, so there is one more last-chance match. Gran calls it "the last last chance".', false); }
  } else if (c.phase === 'semi') {
    const l = others([t.id]), a = l[l.length - 1], b = l[l.length - 2];
    if (won) { enter('final', simWinner(a, b, seed)); say('Into the final!', `${getTeam(c.opp!).name} won the other semi-final.`); } else { c.slips++; enter('lucky', simWinner(a, b, seed) === a ? b : a); say('Out of the semi-final', 'Win the second-chance match and you still get to play the boss.', false); }
  } else if (c.phase === 'lucky') {
    if (won) { say('Second chance taken', 'The boss has agreed to see you.'); goBoss(); } else { c.slips++; enter('lucky', r0.pick(others([t.id]))); say('Still standing', 'Another team wants a go at you. Win that one and you are through.', false); }
  } else if (c.phase === 'final') {
    if (won) { coins('League champions', 300 * (1 + 0.15 * c.division)); say('League champions!', 'Now for the boss.'); s.feats.leagues = (s.feats.leagues || 0) + 1; } else { c.slips++; say('Runners-up', 'The boss will still play you. Gold is gone, but the Kettle is not.', false); }
    goBoss();
  } else if (c.phase === 'boss') {
    if (!won) { c.slips++; c.bossLosses++; say('The boss holds on', c.bossLosses === 1 ? 'You saw how they play, though. Check the tip before the rematch.' : 'Each time you know a little more, and they get a little more sure of themselves.', false); } else winDivision(s, rep, coins);
  }
  if (c.division === 6 && !c.prestige && c.rival && !c.duel && (c.phase === 'final' || c.phase === 'lucky')) c.duel = 'ready';
  if (c.phase !== 'done' && c.duel !== 'ready' && !c.cards.length && !c.event && r0.chance(c.phase === 'season' ? 0.5 : 0.25)) rollEvent(s);
}
function winDivision(s: Save, rep: ResultReport, coins: (l: string, n: number) => void) {
  const c = s.career, d = c.division, div = DIVISIONS[d], news = rep.news, medal: Medal = c.slips === 0 ? 'gold' : c.slips <= 2 ? 'silver' : 'bronze', order = ['none', 'bronze', 'silver', 'gold'];
  if (order.indexOf(medal) > order.indexOf(c.medals[d] || 'none')) c.medals[d] = medal; for (let i = 0; i < d; i++) c.medals[i] ||= 'bronze';
  c.history.push({ division: d, prestige: c.prestige, medal, pos: c.startPos, w: c.wins, l: c.losses });
  coins(`${medal[0].toUpperCase()}${medal.slice(1)} medal`, { gold: 500, silver: 350, bronze: 220, none: 0 }[medal] * (1 + 0.25 * d));
  for (const it of itemsFrom((u) => u.by === 'boss' && u.division === d)) giveItem(s, it, `Beat ${bossOf(d).name}`, news);
  if (medal === 'gold') for (const it of itemsFrom((u) => u.by === 'medal' && u.division === d)) giveItem(s, it, `Gold medal in the ${div.name}`, news);
  giveTitle(s, div.title, news); if (!c.prestige) news.push({ kind: 'story', title: `You have ${div.piece} of the Grand Kettle`, text: d < 7 ? `${d + 1} of 8 pieces` : 'All eight pieces', good: true });
  c.cards.push({ id: `win${d}`, kind: d === 7 ? 'ending' : 'medal', title: d === 7 ? 'Tea is served' : `${bossOf(d).name} beaten`, text: c.prestige ? `${bossOf(d).players[0]} shakes your hand for longer than last time. "Same again next year?"` : div.bossWin, who: bossOf(d).players[0], arena: div.arena });
  if (d < 7) { startDivision(s, d + 1); return; }
  c.finished = true; c.phase = 'done'; c.opp = null; c.activityDone = true;
  if (c.prestige) { for (const it of itemsFrom((u) => u.by === 'prestige' && u.n <= c.prestige)) giveItem(s, it, `Champion on encore ${c.prestige}`, news); giveTitle(s, `Champion x${c.prestige + 1}`, news); } else news.push({ kind: 'story', title: 'Endless mode is open', text: 'And every arena, every cup, and an encore career if you want one.', good: true });
}
// Start the climb again with stronger teams, more twists and 25% more coins each time. Everything you own stays.
export function startPrestige(s: Save): boolean { if (s.career.phase !== 'done') return false; s.career.prestige++; s.career.rival = null; startDivision(s, 0); return true; }
// Rewards for any match outside the career: quick play, online, modes. level = average opponent bot level (0 when there were people).
export interface QuickInfo { size: Size; level: number; online?: boolean; twist?: string; mode?: ModeId; edge?: number }
export function applyQuickMatch(s: Save, result: MatchResult, info: QuickInfo, now = new Date()): ResultReport {
  const r = clean(result), rep = newReport(s, r), before = s.coins; rep.headline = rep.won ? 'Victory!' : r.forfeit ? 'You left the match' : 'Defeat';
  // Beating bots far below your level pays less, so tough matches are the better deal.
  const hard = info.online || !info.level ? 1 : clamp(1 + (info.level - baseLevel(s)) * 0.15, 0.3, 1.3);
  bank(s, rep, r, 0.8 * hard, getTwist(info.twist)?.coins || 1, [info.online ? 'online' : 'quick', `s${info.size}` as StatBucket], now, 0, 'quick'); s.buffs = s.buffs.filter((b) => b !== 'sharp' && b !== 'fired-up');
  if (rep.won && getTwist(info.twist)) s.feats['twist:' + info.twist] = (s.feats['twist:' + info.twist] || 0) + 1;
  if (info.level && !info.online && !r.forfeit && !info.twist && (!info.mode || info.mode === 'soccar')) rate(s, info.level, info.edge || 0, rep.won, Math.abs(r.us - r.them), r.overtime);
  finish(s, rep, before); return rep;
}
// ---- the career screen ----
export function careerView(s: Save) {
  const c = s.career, div = DIVISIONS[c.division], boss = bossOf(c.division), known = memory(s, boss.id).w + memory(s, boss.id).l > 0;
  return {
    division: div, index: c.division, prestige: c.prestige, phase: c.phase, phaseText: { season: `Round ${Math.min(ROUNDS, c.round + 1)} of ${ROUNDS}`, playin: 'Last-chance match', semi: 'Semi-final', lucky: 'Second-chance match', final: 'Final', boss: 'Boss match', done: 'World champions' }[c.phase],
    table: table(c), fixtures: c.teams.map((id, i) => { const r = c.results.find((x) => x.r === i && x.a === ME); return { round: i + 1, team: rivalTeam(s, id), size: div.sizes[i], score: r ? `${r.ga}-${r.gb}${r.ot ? ' OT' : ''}` : '', won: r ? r.ga > r.gb : null, next: c.phase === 'season' && i === c.round, nemesis: id === c.nemesis }; }),
    boss: { team: boss, tip: known ? div.weaknessTip : 'Weak spot unknown.', size: div.bossSize }, medals: DIVISIONS.map((d, i) => ({ name: d.name, short: d.short, arena: d.arena, medal: c.medals[i] || ('none' as Medal), piece: d.piece, state: i < c.division || c.finished ? 'done' : i === c.division ? 'now' : 'ahead' })), pieces: c.finished ? 8 : Math.max(c.division, c.medals.length),
    sponsor: s.sponsor, contract: s.contract, buffs: s.buffs.map(buffText), record: { w: c.wins, l: c.losses }, goldPossible: c.slips === 0,
  };
}
export const setDifficulty = (s: Save, level: number) => { s.fixedLevel = clamp(Math.round(level), 0, 10); };   // 0 = follow me
export { addMate, winChance };
