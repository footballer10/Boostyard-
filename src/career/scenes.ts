// The scripts of the career scenes: who is there, what the cars do, what the camera sees and what is said. Played by src/game/scene.ts.
// Coordinates are game units: the pitch is 8192 wide (x) and 10240 long (y), goals at y = 5120 and -5120. Angles in degrees, 90 = towards the far goal.
import type { Act, Beat, SceneDef, Shot, V2 } from '../game/scene';
import type { ArenaId, CarLook } from '../game/types';
import { signature } from '../content/chatter';
import { lookFor } from './catalog';
import { bossOf, DIVISIONS, getTeam } from './divisions';
import { ME, table } from './league';
import { hash } from './rng';
import type { Save } from './types';

// What the characters know. Kept with each scene once it has played, so a replay says the same thing.
export interface SceneFacts { w: number; l: number; pos: number; lucky: boolean; first: string; firstWon: boolean; opp: string; mate: string; rival: string; rw: number; rl: number; last: string; won: boolean; tries: number; score: string; wrecks: number; saves: number }
export const blankFacts = (): SceneFacts => ({ w: 0, l: 0, pos: 1, lucky: false, first: '', firstWon: false, opp: '', mate: '', rival: '', rw: 0, rl: 0, last: '', won: false, tries: 1, score: '', wrecks: 0, saves: 0 });
export function factsFor(s: Save, id: string): SceneFacts {
  const c = s.career, d = +(id.match(/\d$/)?.[0] ?? c.division), old = [...c.history].reverse().find((h) => h.division === d), here = !old || (c.division === d && !id.startsWith('win')), r0 = here ? c.results.find((r) => r.r === 0 && r.a === ME) : undefined, rv = c.rival || '', m = s.rivals[rv], b = s.rivals[bossOf(Math.min(7, d)).id];
  return { w: here ? c.wins : old!.w, l: here ? c.losses : old!.l, pos: here ? c.startPos || table(c).find((r) => r.me)?.pos || 1 : old!.pos, lucky: here ? c.slips > 0 : old!.medal !== 'gold', first: r0 ? `${Math.max(r0.ga, r0.gb)}-${Math.min(r0.ga, r0.gb)}` : '', firstWon: !!r0 && r0.ga > r0.gb, opp: r0?.b || '', mate: s.roster.find((x) => x.id === s.lineup[0])?.name || '', rival: rv, rw: m?.w || 0, rl: m?.l || 0, last: m?.last || '', won: c.duel === 'won', tries: b ? b.l + 1 : 1, score: b?.last || '', wrecks: s.stats.career.demos, saves: s.stats.career.saves };
}

// ---- which scene is due ----
// At most one between two matches: the step counter goes up with every match, and a scene marks the step it played on.
export function pendingScene(s: Save): string | null {
  const c = s.career, d = c.division, has = (id: string) => c.scenes.some((x) => x.id === id); if (c.prestige) return null;
  const card = c.cards.find((x) => /^win\d$/.test(x.id)); 
  // the one exception to the rule above: a new division is introduced before its first match, even right after a trophy scene
  if (d && !card && c.phase === 'season' && !c.results.length && !has(`hello${d}`)) return `hello${d}`;
  if (c.sceneStep === c.steps) return null;
  if (card) return has(card.id) ? null : card.id;
  if (!d && !c.steps) return has('open') ? null : 'open';
  if ((c.duel === 'won' || c.duel === 'lost') && !has('duel')) return 'duel';
  if (c.duel === 'ready') return has('rival6') ? null : 'rival6';
  if (c.phase === 'boss') return c.bossLosses || has(`boss${d}`) ? null : `boss${d}`;
  // the rival speaks just before your match, or as soon as there is a free moment after it
  if (d && d < 6 && c.rival && c.phase !== 'done' && !has(`rival${d}`) && (c.phase !== 'season' || (c.round >= 2 && c.round >= c.teams.indexOf(c.rival)))) return `rival${d}`;
  return null;
}
export function markScene(s: Save, id: string): SceneFacts { const c = s.career, f = factsFor(s, id); c.sceneStep = c.steps; if (!c.scenes.some((x) => x.id === id)) c.scenes.push({ id, f }); return f; }
export interface StoryEntry { id: string; title: string; kicker: string; arena: ArenaId; open: boolean }
// Everything for the Story page, in order. Scenes missed by an older save open up once that point has passed.
export function storyList(s: Save): StoryEntry[] {
  const c = s.career, seen = new Set(c.scenes.map((x) => x.id)), all = c.finished || c.prestige > 0, d = c.division, out: StoryEntry[] = [];
  const add = (id: string, title: string, k: number, past: boolean) => out.push({ id, title, kicker: k < 0 ? 'The beginning' : DIVISIONS[k].name, arena: id === 'duel' || id === 'rival6' ? 'sunset' : DIVISIONS[Math.max(0, k)].arena, open: seen.has(id) || past || all });
  add('open', 'The spare car', -1, true);
  for (let k = 0; k < 8; k++) {
    if (k) add(`hello${k}`, `Welcome to the ${DIVISIONS[k].short}`, k, d > k);
    if (k && k < 7 && c.rival) add(`rival${k}`, RIVAL_TITLES[k - 1], k, d > k);
    if (k === 6 && c.rival) add('duel', 'The last page', k, d > k && !!c.duel);
    add(`boss${k}`, `Enter ${bossOf(k).players[0]}`, k, d > k); add(`win${k}`, k === 7 ? 'Tea is served' : `${DIVISIONS[k].piece[0].toUpperCase()}${DIVISIONS[k].piece.slice(1)}`, k, d > k);
  }
  return out;
}
const RIVAL_TITLES = ['The notebook', 'Page twelve', 'Next door', 'The man in the coat', 'By heart', 'One last match'];

// ---- the cast ----
export const GRAN: CarLook = { body: 'comet', paint: 'racer', accent: 'gold', wheels: 'dish', trail: 'classic', explosion: 'classic', decal: 'number', number: 62, plate: 'classic', plateText: 'GRAN' };
const VANTAGE: CarLook = { body: 'nimbus', paint: 'ink', accent: 'gold', wheels: 'aero', trail: 'classic', explosion: 'classic', plate: 'trophy', plateText: 'VV1' };
// In a match everybody wears team colours, so that sides are clear. In scenes the characters bring their own car.
type Wear = Partial<CarLook>;
const BOSS_LOOK: Wear[] = [
  { body: 'brawler', paint: 'dawn', accent: 'copper', wheels: 'dish' }, { body: 'bulwark', paint: 'hotlick', accent: 'black', wheels: 'hex' }, { body: 'talon', paint: 'ink', accent: 'sky', wheels: 'halo' }, { body: 'nimbus', paint: 'opal', accent: 'violet', wheels: 'turbine' },
  { body: 'lumen', paint: 'bubblegum', accent: 'white', wheels: 'mesh' }, { body: 'comet', paint: 'twotone', accent: 'copper', wheels: 'dish' }, { body: 'lumen', paint: 'nightcamo', accent: 'white', wheels: 'halo' }, { body: 'nimbus', paint: 'chrome', accent: 'gold', wheels: 'aero' }];
const TWIN: Record<string, Wear> = { 'Little Dolores': { body: 'kicker' }, 'Medium Dolores': { body: 'kicker', paint: 'grape' }, 'Satin Delacroix': { paint: 'opal', accent: 'pink' }, Dent: { body: 'brawler', paint: 'sunny' }, 'Write-Off Wanda': { body: 'dunebug', paint: 'cherry' } };
const OWN = ['grape', 'cherry', 'lime', 'sunny', 'bubblegum', 'emerald', 'toffee', 'twotone', 'dunecamo', 'checkmate', 'beetle', 'hive', 'thunder', 'silver'];
const teamLook = (t: { id: string; division: number }, name: string, boss: boolean): CarLook => {
  if (boss) return { ...signature(lookFor(t.id + name, 1), name), ...BOSS_LOOK[t.division], ...TWIN[name] };
  return { ...lookFor(t.id + name, 0), paint: OWN[hash('own', t.id) % OWN.length] };
};

// ---- small helpers, so that the scripts below read like scripts ----
const go = (c: number, to: V2 | V2[], v = 1100, more: Partial<Act> = {}): Act => ({ c, go: (Array.isArray(to[0]) ? to : [to]) as V2[], v, ...more });
const hop = (c: number, after = 0): Act => ({ c, hop: 1, after }), flip = (c: number, dir: 'f' | 'b' | 'l' | 'r' = 'f', after = 0): Act => ({ c, flip: dir, after });
const say = (who: number, text: string, shot?: Shot, more: Partial<Beat> = {}): Beat => ({ say: [who, text], shot, ...more });
// Close shot of one car, from its front corner. side: 1 = from its right, -1 = from its left.
const close = (on: number, side = 1, more: Partial<Shot> = {}): Shot => ({ on, d: 410, az: 34 * side, h: 62, drift: -5 * side, fov: 58, ...more });
const from = (at: Shot['at'], look: Shot['look'], to?: Shot['at'], fov = 62): Shot => ({ at, look, to, fov });
const YOU: V2 = [-110, -420], G: V2 = [-570, -430];

// Boss arrivals. 0 = you, 1 = Gran, 2 = the boss, then the rest of the team.
interface Enter { at: [number, number, number, number?][]; you?: [number, number, number]; gran?: [number, number, number]; beats: Beat[]; ball?: [number, number, number] }
const ENTER: Enter[] = [
  { at: [[0, 4760, -90], [-560, 4500, -60], [560, 4500, -120]], you: [0, 2500, 90], gran: [-330, 2420, 90], beats: [{ dur: 2.6, shot: from([900, 1500, 420], [0, 4300, 80], [420, 3000, 210], 60), do: [go(0, [0, 3780], 1000), go(1, [-330, 3700], 900)] }] },
  { at: [[300, 4600, -90], [-700, 4700, -90], [1200, 4700, -90]], ball: [150, 700, 93], beats: [{ dur: 1.9, shot: from([-420, -900, 110], 2, [-420, -820, 130], 66), do: [go(2, [170, 0], 2300, { boost: true }), go(3, [-420, 420], 1900, { boost: true, after: 0.2 }), go(4, [760, 420], 1900, { boost: true, after: 0.35 })] }, { dur: 0.9, shot: from([-560, -620, 170], 2, [-520, -580, 170], 50), do: [] }] },
  { at: [[3400, 3000, -90]], beats: [{ dur: 2.8, shot: from([2650, -420, 170], 2, [1000, -900, 170], 56), do: [go(2, [[3584, 300], [1700, -250], [240, -60]], 1900, { boost: true })] }] },
  { at: [[120, 60, -90, 1650]], beats: [{ dur: 2.5, shot: from([-520, -560, 60], 2, [-470, -500, 80], 46), do: [] }] },
  { at: [[2300, 2700, -120], [-2300, 2700, -60]], beats: [{ dur: 3, shot: from([0, -1500, 520], [0, 700, 60], [0, -1100, 260], 58), do: [go(2, [[700, 1500], [260, 60]], 1450, { face: -120 }), go(3, [[-700, 1550], [-60, 90]], 1420, { face: -110 })] }] },
  { at: [[0, 3300, -90], [-420, 3600, -90], [420, 3600, -90]], beats: [{ dur: 2.7, shot: from([1000, -300, 200], 2, [700, -500, 150], 60), do: [go(2, [60, 60], 1500), go(3, [-300, 380], 1500), go(4, [420, 380], 1500)] }, { dur: 1, shot: from([60, -330, 260], [60, 250, 30]), do: [hop(3), hop(2, 0.33), hop(4, 0.66)] }] },
  { at: [[-3300, 2600, -30]], beats: [{ dur: 3.1, shot: from([-900, -1000, 230], 2, [-600, -900, 130], 56), do: [go(2, [[-900, 1500], [150, 40]], 1500), flip(2, 'f', 1.1)] }] },
  { at: [[0, 3000, -90], [-520, 3000, -90], [520, 3000, -90]], beats: [{ dur: 3.1, shot: from([0, -1300, 150], [0, 900, 60], [0, -950, 110], 52), do: [go(2, [60, 60], 1300), go(3, [-320, 60], 1300), go(4, [440, 60], 1300)] }] },
];
// What the boss says, what Gran says back (this one knows your season), and the last word.
const rec = (f: SceneFacts) => `${f.w} won, ${f.l} lost`;
const BANTER: ((f: SceneFacts) => [string, string, string?])[] = [
  (f) => ['Eleven years I have parked here. You are blocking my view of nothing.', f.lucky ? `They took the scenic route here, Dolores. ${rec(f)}. Still came.` : `${rec(f)}, Dolores. I would put the toast down.`, 'The toast stays.'],
  (f) => ['Is that the ball? I thought it was a warning light.', f.wrecks > 5 ? `Careful, Rex. This one has wrecked ${f.wrecks} cars already, and apologised to most of them.` : `${rec(f)}, and hardly a scratch. They go round people, Rex. You should try it.`, 'Round? What is round?'],
  (f) => ['Lovely boost you had there. Past tense.', f.pos === 1 ? 'First place in the league, Magpie. You cannot put that in your pocket.' : `${f.pos === 2 ? 'Second' : f.pos === 3 ? 'Third' : 'They only just made the top four'}, and they still found you. Count your spoons.`, 'I already counted yours.'],
  (f) => ['Oh, hello. I could not see you from up there. Nobody could.', f.l > 2 ? `They have fallen down ${f.l} times this season, Astrid. That is how you learn where the ground is.` : `${rec(f)}. And they did it with the wheels on the floor.`, 'Fweeeet. That was for me.'],
  (f) => ['You must be the ones who', f.lucky ? `Came in by the back door? Yes. ${f.mate || 'We'} held it open.` : `${f.w > 6 ? 'Beat everybody' : 'Beat enough of them'}. ${rec(f)}. Do sit down.`, 'finish other people\'s sentences. How rude.'],
  (f) => [`${rec(f)}. I had you down for one more win. Explain.`, `They stopped for ice cream, Clockwork. ${f.mate ? `${f.mate} had two.` : 'It was not on your plan.'}`, 'Ice cream. Noted.'],
  (f) => ['...', f.lucky ? `It says you nearly did not make it. It says it is glad you did.` : `It says ${rec(f)} is not bad. I think. It might have said "nice hat".`, '...'],
  (f) => ['The result has been calculated. You may go home.', `They have won ${f.w} up here and brought seven bits of a kettle, love. Nobody is going home.`, 'Error. Nobody has said "love" to us before.'],
];
// After the win: the boss hands over the piece. The last line is Gran's.
const TROPHY: ((f: SceneFacts) => [string, string])[] = [
  (f) => [f.tries > 1 ? `${f.tries} goes it took you. That is commitment. Here. Mind the crumbs.` : 'First try. In eleven years, nobody even knocked. Here is the lid.', 'One piece. Forty years I have waited to be this pleased about a lid.'],
  (f) => [`${f.score ? `${f.score}! ` : ''}You drove round us! Is that allowed? Take the handle, it was only holding my bumper on.`, 'Now it has a lid and a handle. That is nearly a saucepan.'],
  () => ['I have checked twice. You really did take it from me. I have never been so proud.', 'Three pieces. And my watch back. A good night.'],
  (f) => [f.tries > 2 ? 'You kept coming back until I came down. Take the whistle. My ears need a rest too.' : 'So this is the ground. You have it very nice down here. Take the whistle.', 'Give me that before anybody blows it. Too late.'],
  () => ['We have never been beaten so politely. The base is yours. The fish say goodbye.', 'Halfway round the Kettle and past it. Something is bothering that Mr Vantage.'],
  (f) => [`You did something new, in minute three. I have written down ${f.score || 'the score'} and underlined it.`, 'A strainer, a photo, and a small boy with an oil can. Now I know who he is.'],
  () => ['Hello, Torque. You found someone, then. It took you long enough.', 'Forty years she has been out here not saying a word. I missed that.'],
  () => ['I only wanted to keep it safe. I was the boy with the oil can.', 'I know, Victor. Sit down. You take the first cup.'],
];
const HELLO: string[] = ['', 'Bigger pitch, louder horns. Drink water, and do not trust the cactus.', 'Nice lights. My eyes are older than this league, so you will have to do the looking.', 'I am on the radio from the soup station. If I go quiet, the soup is good.', 'Valet parking! A man took my car and I have decided to trust him.', 'Nationals. My old team stood right there. We had better hats.', 'Mr Vantage bought the snack bar. A sandwich is now a signed agreement.', 'We are in space. The kettle rule is on the wall. I have hung my coat over it.'];
const BEATEN = ['{s}. Welcome to the division. I hate it already.', 'You beat us {s} on your first day. We made you a cake, too. It is a sad cake now.', '{s}. My mum was watching. She has asked for your autograph.'], WINNERS = ['{s} to us. Welcome! We mean that. Please come again.', 'We won {s}. Do not worry, everyone here starts like that. Except us.', '{s}. We saved you a parking space. It is a small one.'];
// The rival's story: a grudge that turns into something else.
const RIVAL: ((f: SceneFacts) => [string, string, string?])[] = [
  (f) => [`Remember me? ${f.last || 'That match'}. I wrote it down. I have started a notebook about you.`, 'How sweet. Is there a chapter about me?', 'There is a footnote.'],
  (f) => [`Page twelve: "Turns early when nervous." ${f.rw > f.rl ? `${f.rw} times you have beaten me. Count them, I do.` : `And I have ${f.rl} wins to prove it.`}`, 'Page thirteen: "Buy a second hobby."', 'This IS the second hobby.'],
  () => ['I took the room next to yours. You hum in your sleep. It is the goal music.', 'They followed us up a mountain with a pencil. That is not hate, dear.', 'It is research!'],
  () => ['A man in a long coat offered me money. A lot. I just have to make sure you lose.', 'And what did you say, dear?', 'That if anyone beats you, it is me. For free.'],
  (f) => [`I left the notebook at home. ${f.rw + f.rl} matches. I know it all by heart.`, 'You look tired, love. When did you last play for fun?', '...What page is that on?'],
  () => ['One match before your final. You and me, on the rooftop where it started. There is one page left in the book.', 'No trophy in it. No money either.', 'I know. That is why I want it.'],
];

// ---- putting a scene together ----
export function buildScene(id: string, f: SceneFacts, me: { name: string; look: CarLook }): SceneDef {
  const d = +(id.match(/\d$/)?.[0] ?? 0), div = DIVISIONS[d], you = { name: me.name, look: me.look, team: 0 as const, at: [YOU[0], YOU[1], 80] as [number, number, number] }, gran = { name: 'Gran Torque', look: GRAN, team: 0 as const, at: [G[0], G[1], 65] as [number, number, number] };
  const them = (teamId: string, i: number, at: [number, number, number, number?]) => { const t = getTeam(teamId), n = t.players[i]; return { name: n, sub: t.name, look: teamLook(t, n, !!t.boss), team: 1 as const, at }; };
  if (id === 'open') return { id, arena: 'sunset', kicker: 'Boostyard', title: 'The spare car', cast: [{ ...you, at: [-1900, -2500, 50] }, { ...gran, at: [150, 60, -120] }], kettle: { pieces: 0, at: [0, 700, 330] }, beats: [
    say(1, 'Forty years ago I won the Grand Kettle. Then I made tea in it.', close(1, 1)),
    say(1, 'People got upset. They split it between the eight worst drivers I know.', from([-640, -420, 240], [0, 700, 330], [-470, -240, 280], 52)),
    { dur: 1.7, shot: from([-620, 60, 90], 0, [-520, 60, 110], 48), do: [go(0, [[-900, -1200], [-170, -190]], 1900, { boost: true })] },
    say(1, 'I have a spare car. Shall we go and be a nuisance?', close(1, 1), { do: [hop(0, 1.6)] }),
    { dur: 1.1, shot: close(0, 1, { d: 380 }), do: [flip(0, 'b')] }] };
  if (id.startsWith('hello')) {
    const t = f.opp || DIV_FALLBACK(d), line = (f.first ? (f.firstWon ? BEATEN : WINNERS)[d % 3].replace('{s}', f.first) : 'New here? The good parking is mine. The bad parking is also mine.');
    return { id, arena: div.arena, kicker: `Division ${d + 1} of 8`, title: div.name, cast: [{ ...you, at: [-1500, -2700, 60] }, { ...gran, at: [-1900, -2600, 60] }, them(t, 0, [260, 60, -130])], beats: [
      { dur: 2.4, shot: from([2600, -2900, 1500], [0, 600, 500], [1300, -1900, 520], 74), do: [go(0, [YOU], 1500, { face: 60 }), go(1, [G], 1400, { face: 60 })] }, say(1, HELLO[d], close(1, -1)), say(2, line, close(2, 1), { do: [hop(0, 1)] })] };
  }
  if (id.startsWith('boss')) {
    const E = ENTER[d], b = bossOf(d), [x, y, z] = BANTER[d](f), last = 1 + E.at.length;
    return { id, arena: div.arena, kicker: `Boss of the ${div.name}`, title: b.name, ball: E.ball, cast: [{ ...you, ...(E.you && { at: E.you }) }, { ...gran, ...(E.gran && { at: E.gran }) }, ...E.at.map((at, i) => them(b.id, i, at)), ...(d === 7 ? [{ name: 'Victor Vantage', look: VANTAGE, team: 1 as const, at: [1500, 900, -140] as [number, number, number] }] : [])], beats: [...E.beats,
      say(2, x, close(2, 1)), say(1, y, close(1, -1), { do: [hop(0, 0.8)] }), ...(z ? [say(d === 4 ? 3 : 2, z, close(d === 4 ? 3 : 2, -1, { d: 370 }))] : []), { dur: 0.9, shot: from(d ? [-900, -300, 60] : [-900, 4000, 60], d ? [60, -180, 50] : [0, 4200, 50], undefined, 56), do: [hop(0), ...Array.from({ length: last - 1 }, (_, i) => hop(2 + i, 0.15 * i))] }] };
  }
  if (id.startsWith('win')) {
    const b = bossOf(d), [x, y] = TROPHY[d](f), end = d === 7, extra = end ? [{ name: 'Victor Vantage', look: VANTAGE, team: 1 as const, at: [330, -200, 130] as [number, number, number] }, ...(f.rival ? [them(f.rival, 0, [-700, -250, 50])] : [])] : [];
    return { id, arena: div.arena, kicker: end ? 'World champions' : `${d + 1} of 8 pieces`, title: end ? 'Tea is served' : div.piece[0].toUpperCase() + div.piece.slice(1), music: 'victory', cast: [{ ...you, at: [-60, -520, 90] }, { ...gran, at: [-380, -430, 65] }, them(b.id, 0, [300 + (end ? 330 : 0), 40, -150]), ...extra], kettle: { pieces: d + 1, fresh: d, at: [0, 330, 300] }, beats: [
      { dur: 2.3, shot: from([-700, -620, 190], [0, 330, 330], [-470, -380, 260], 54), fx: 'confetti', do: [hop(0, 0.4), hop(0, 1)] }, say(end ? 3 : 2, x, close(end ? 3 : 2, 1)), say(1, y, close(1, -1), { do: [hop(0, 0.6)] }),
      ...(end ? [...(f.rival ? [say(4, 'Last page: "Well played." Milk, no sugar.', close(4, 1))] : []), say(1, 'Now then. Who is washing up?', from([700, -1400, 330], [0, -140, 110], [900, -1900, 620], 62), { fx: 'goal', do: [flip(0, 'b', 0.2), hop(3, 0.4), hop(2, 0.7), hop(1, 1)] }), { dur: 1.8, fx: 'confetti' as const, do: [flip(0, 'f', 0.2), hop(3), hop(2, 0.4), hop(1, 0.8)] }] : [{ dur: 1.4, shot: from([260, -900, 90], [0, 100, 210], [360, -1100, 130], 62), fx: 'goal' as const, do: [flip(0, 'b')] }])] };
  }
  const t = f.rival || 'chimney', name = getTeam(t).players[0];
  if (id === 'duel') return { id, arena: 'sunset', kicker: 'The rival showdown', title: 'The last page', music: 'victory', cast: [{ ...you, at: [-110, -260, 60] }, { ...gran, at: [-1200, -500, 20] }, them(t, 0, [190, 60, -120])], beats: [
    { dur: 1.9, shot: from([-1000, -1100, 420], [40, -100, 60], [-560, -760, 170], 56), do: [go(1, [-430, -330], 900)] },
    say(2, f.won ? 'You win. The notebook just says "better than me, and nice about it".' : 'I won. I finally won! ...So why do I want to play again?', close(2, 1)),
    say(1, f.won ? 'That is the best page in it, dear.' : 'Because that was the whole point, dear.', close(1, -1)),
    say(2, 'Take it. The Constant fall asleep at kickoff. Go and win it for both of us.', from([520, -640, 170], [40, -90, 50], [430, -560, 140], 52), { do: [hop(0, 1.4)] }), { dur: 1.3, shot: from([700, -900, 170], [0, -80, 90], [760, -980, 200], 56), fx: 'confetti', do: [flip(0, 'b'), flip(2, 'b', 0.1)] }] };
  const [x, y, z] = RIVAL[Math.max(1, Math.min(6, d)) - 1](f), A = d === 6, R: { at: [number, number, number]; act: Act[] } = d % 3 === 1 ? { at: [2500, 1700, 180], act: [go(2, [[900, 500], [190, 40]], 1700, { boost: true })] } : d % 3 === 2 ? { at: [-2500, 2100, -40], act: [go(2, [[-600, 900], [190, 40]], 1500), flip(2, 'f', 0.7)] } : { at: [300, 2600, -90], act: [go(2, [200, 40], 1300)] };
  return { id, arena: A ? 'sunset' : div.arena, kicker: `Your rival, part ${d} of 6`, title: RIVAL_TITLES[Math.max(1, d) - 1], cast: [you, gran, them(t, 0, R.at)], beats: [
    { dur: 2.4, shot: from([-520, -900, 130], 2, [-420, -760, 110], 58), do: R.act }, say(2, x, close(2, 1)), say(1, y, close(1, -1)), ...(z ? [say(2, z, close(2, -1, { d: 360 }), { do: [hop(0, 0.5)] })] : []), { dur: 0.9, shot: from([-820, -260, 70], [40, -180, 45], [-760, -240, 70], 50), do: A ? [flip(2, 'l'), hop(0, 0.2)] : [hop(0)] }], note: name };
}
const DIV_FALLBACK = (d: number) => ['gutter', 'cactus', 'arcadia', 'yodel', 'surf', 'quarry', 'opera', 'comet'][d];
