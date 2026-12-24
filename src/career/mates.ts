// The bot team mates you can sign, train and swap.
import type { AttrId, Attrs, Mate, Save, Style, Weakness } from './types';
import { clamp, rng } from './rng';

export const ATTRS: AttrId[] = ['pace', 'shooting', 'defence', 'aerial', 'teamwork'];
export const ATTR_NAMES: Record<AttrId, string> = { pace: 'Pace', shooting: 'Shooting', defence: 'Defence', aerial: 'Aerials', teamwork: 'Teamwork' };
export const ATTR_TEXT: Record<AttrId, string> = { pace: 'Gets to the ball first and uses boost well', shooting: 'Hits the target, hard', defence: 'Saves shots and gets back in time', aerial: 'Good at balls in the air', teamwork: 'Passes, covers for you and stays out of your way' };
export interface MateDef { id: string; name: string; personality: string; style: Style; attrs: Attrs; potential: number; fee: number; div: number; bio: string; lines: [string, string] }   // lines: after a win, after a loss
// id|name|personality|style|pace,shooting,defence,aerial,teamwork|potential|fee|division they appear in|bio|win line|loss line
const D = `pip|Pip|Eager|chaser|50,42,38,34,46|80|0|0|Delivers pizza at top speed. Has never once delivered it warm, because the windows are always open.|Did you see it? DID YOU SEE IT?|I'll be faster next time. Is that possible? I'll check.
morag|Morag|Calm|keeper|36,36,54,38,48|78|0|0|Retired lighthouse keeper. Used to sitting still for a long time and then reacting very quickly.|Nothing got past. As it should be.|Tide goes out, tide comes in, dear.
tuner|Tuner|Joker|dribbler|42,48,36,40,44|82|0|0|Fixes radios and tells jokes at the same time. The radios work. The jokes need parts.|I'd like to thank my car. It carried me.|We didn't lose, we scored in reverse.
boltsy|Boltsy|Nervous|passer|46,40,44,38,56|82|500|0|Reads the rule book before every match and has found four spelling mistakes in it.|Statistically that was very unlikely! Hooray!|I knew it. I made a chart. Do you want to see the chart?
clover|Clover|Cheerful|balanced|46,46,46,42,48|79|600|0|Works in a flower shop. Names every ball before kickoff and apologises when she hits it.|Well done, Gerald! Gerald was the ball.|Poor Gerald. He tried so hard.
diesel|Diesel|Gruff|demo|48,44,46,32,36|80|700|1|Used to drive a scrap truck. Says it was mostly the same thing.|Hm. Good.|Hm. Bad.
kestrel|Kestrel|Proud|aerial|50,50,40,58,40|86|1000|1|Learned to fly from birds and is still angry that they are better at it.|The sky was mine.|The sun was in my eyes. At night, yes.
sockeye|Sockeye|Dreamy|passer|46,44,48,44,60|84|900|1|Grew up on a fishing boat and thinks of the pitch as a very small, very loud sea.|The current was with us.|We swam against it today. We still swam.
neonnan|Neon Nan|Fearless|chaser|58,52,38,46,40|84|1200|2|Seventy-one years old. Took up the sport because knitting was "too predictable".|That's how we did it in my day. Louder, though.|Pass me my glasses. And their addresses.
hush|Hush|Quiet|keeper|44,42,62,48,50|88|1400|2|Has said nine words since joining. Three of them were "mine".|Mine.|...Sorry.
pockets|Pockets|Cheeky|thief|56,50,44,44,46|85|1300|2|Can take a boost pad before it exists. Always has spare snacks and nobody asks where from.|I got you a present! It's their boost.|At least I got their boost. And a hubcap.
juniper|Juniper|Focused|balanced|52,54,52,50,52|87|1700|3|A chess champion who found chess too slow and too quiet. Thinks four hits ahead.|Checkmate. Sorry. Habit.|I saw it coming. I just wasn't there.
yeti|Yeti|Gentle|demo|50,50,56,40,54|84|1600|3|Very large, very soft-spoken. Sends a card to everyone he demolishes.|I hope they are okay. I sent cards.|They played nicely. I will send cards.
swiftlet|Swiftlet|Restless|aerial|60,54,42,62,44|89|2100|3|Has never read to the end of a sentence. Lands only to refuel.|Again! Again! When's the next|Bored of losing. Let's go. Now. Go.
marble|Marble|Precise|dribbler|54,60,46,52,48|89|2300|4|Trained as a glass blower. Has the softest touch in the league and a cupboard full of vases.|Smooth. No cracks.|A small chip. We can polish that out.
oats|Captain Oats|Dramatic|passer|54,54,54,48,66|88|2200|4|Was in one school play, twelve years ago, and has been in character since.|Sing of this day, O car park!|Betrayed! By physics! My oldest friend!
ferris|Ferris|Lazy|keeper|46,50,66,54,54|87|2000|4|Slowest starter in the sport. Once saved a shot in his sleep, and there is video.|Is it over? Did we win? Lovely.|I'd be upset, but that's a lot of effort.
ripple|Ripple|Optimist|balanced|60,58,58,56,60|90|3000|5|Has finished second in everything since the age of six and thinks this is a great run of form.|FIRST! What do I do now?|Second again! Consistent!
havoc|Little Havoc|Wild|demo|64,60,50,54,42|90|3100|5|One metre fifty of pure trouble. Banned from two dodgem rides and one library.|Best. Crash. Ever.|I want a rematch and a bigger bumper.
orbit|Orbit|Scientific|aerial|60,60,54,70,56|92|3600|5|Calculates every jump. Is sometimes still calculating when the ball lands.|Precisely as computed.|I forgot to carry the one.
velour|Velour|Vain|dribbler|62,68,50,60,50|92|4000|6|Will not play in the rain. Has a separate car for driving to the car.|Obviously.|My good side was facing the wrong way.
brick|Brick|Loyal|keeper|54,56,74,58,66|91|3800|6|Turned down three champions because "they didn't ask nicely". You asked nicely.|We did that. Us!|I'm not going anywhere. Next one's ours.
zero|Zero|Mysterious|thief|68,64,60,62,58|93|4600|7|Used to drive for Vantage. Left in the middle of a match, and in the middle of a sentence.|They will have noticed that.|They always want you to stop there. Don't.
comma|Comma|Wise|passer|64,66,66,64,76|94|5200|7|Coached half the drivers you have beaten. Says the pause is the most important part, and then pauses.|There. That was the sentence. You were the full stop.|Not an end. Only a pause.`;
export const MATES: MateDef[] = D.split('\n').map((l) => {
  const [id, name, personality, style, a, potential, fee, div, bio, w, x] = l.split('|'), v = a.split(',').map(Number);
  return { id, name, personality, style: style as Style, attrs: { pace: v[0], shooting: v[1], defence: v[2], aerial: v[3], teamwork: v[4] }, potential: +potential, fee: +fee, div: +div, bio, lines: [w, x] };
});
const map = new Map(MATES.map((m) => [m.id, m]));
export const mateDef = (id: string) => map.get(id);
export const ROSTER_MAX = 6;
export const STARTERS = ['pip', 'morag', 'tuner'];
export const overall = (a: Attrs) => Math.round(ATTRS.reduce((s, k) => s + a[k], 0) / 5);
export function signedMate(id: string, division: number, mood = 70): Mate {
  const d = map.get(id) || MATES[0], attrs = { ...d.attrs };
  // People who join late have kept practising, so an early name is still worth signing.
  const up = clamp((division - d.div) * 3.5, 0, 24);
  for (const k of ATTRS) attrs[k] = Math.round(attrs[k] + up);
  while (overall(attrs) > d.potential) for (const k of ATTRS) attrs[k]--;
  return { id: d.id, name: d.name, bio: d.bio, personality: d.personality, style: d.style, attrs, potential: d.potential, mood, chemistry: 20, fee: d.fee, matches: 0, goals: 0, joined: division };
}
const spare = (id: string, name: string): Mate => ({ id, name, bio: 'Sits in the van in case someone is ill.', personality: 'Helpful', style: 'balanced', attrs: { pace: 40, shooting: 40, defence: 40, aerial: 36, teamwork: 44 }, potential: 44, mood: 60, chemistry: 20, fee: 0, matches: 0, goals: 0, joined: 0 });
export const mateLines = (id: string): [string, string] => map.get(id)?.lines || ['Happy to help!', 'Back to the van, then.'];
const FLAW: Record<AttrId, Weakness> = { pace: 'slowTurnaround', shooting: 'weakLeft', defence: 'nearPostGap', aerial: 'weakAerial', teamwork: 'overcommits' };
export const mateWeakness = (m: Mate): Weakness => FLAW[ATTRS.reduce((lo, k) => (m.attrs[k] < m.attrs[lo] ? k : lo), ATTRS[0])];
// How many levels above or below the player's own level this team mate plays. The bar rises each division, so training matters.
export const expectedOverall = (division: number) => 43 + division * 4.5;
export function mateOffset(m: Mate, division: number): number {
  return clamp((overall(m.attrs) - expectedOverall(division)) / 10, -1.2, 1.4) + (m.mood - 60) / 160 + (m.chemistry - 30) / 280;
}
export const moodWord = (n: number) => (n >= 85 ? 'Thrilled' : n >= 65 ? 'Happy' : n >= 45 ? 'Fine' : n >= 25 ? 'Grumpy' : 'Miserable');
export const chemWord = (n: number) => (n >= 85 ? 'Read each other\'s minds' : n >= 60 ? 'Close' : n >= 35 ? 'Getting along' : 'Still strangers');
// Raises an attribute until the team mate reaches their potential. Returns how much it really rose.
export function growMate(m: Mate, attr: AttrId, n: number): number {
  const before = m.attrs[attr];
  for (let i = 0; i < n; i++) if (m.attrs[attr] < 99 && overall({ ...m.attrs, [attr]: m.attrs[attr] + 1 }) <= m.potential) m.attrs[attr]++;
  return m.attrs[attr] - before;
}
export const shiftMood = (m: Mate, n: number) => { m.mood = clamp(Math.round(m.mood + n), 0, 100); };
export const shiftChem = (m: Mate, n: number) => { m.chemistry = clamp(Math.round(m.chemistry + n), 0, 100); };
// The two who play. Stand-ins from the van fill any gap, so a match can always start.
export function lineupMates(s: Save): Mate[] {
  const l = s.lineup.map((id) => s.roster.find((m) => m.id === id)).filter((m): m is Mate => !!m);
  for (const m of s.roster) if (l.length < 2 && !l.includes(m)) l.push(m);
  if (l.length < 2) l.push(spare('standin', 'Spare Wheel'));
  if (l.length < 2) l.push(spare('standin2', 'Other Spare Wheel'));
  return l.slice(0, 2);
}
// ---- signing and releasing ----
export interface MarketEntry { mate: Mate; overall: number; price: number; affordable: boolean; known: boolean }   // known: played for you before
export const refund = (m: Mate) => Math.round((m.fee * 0.4) / 10) * 10;
const priceOf = (d: MateDef) => d.fee || 300;
// Six faces at a time, changing every few matches so there is a reason to look again.
export function market(s: Save): MarketEntry[] {
  const d = s.career.finished ? 7 : s.career.division, r = rng('market', s.seed, s.career.prestige, d, Math.floor(s.career.steps / 8));
  const l = MATES.filter((m) => m.div <= d), fresh = r.shuffle(l.filter((m) => m.div >= d - 1)), rest = r.shuffle(l.filter((m) => m.div < d - 1));
  return [...fresh.slice(0, 5), ...rest, ...fresh.slice(5)].filter((m) => !s.roster.some((x) => x.id === m.id)).slice(0, 6).map((def) => {
    const mate = signedMate(def.id, d), price = priceOf(def);
    return { mate, overall: overall(mate.attrs), price, affordable: s.coins >= price, known: s.released.includes(def.id) };
  });
}
export interface Answer { ok: boolean; text: string }
export function signMate(s: Save, id: string): Answer {
  const e = market(s).find((x) => x.mate.id === id);
  if (!e) return { ok: false, text: 'They are not looking for a team right now.' };
  if (s.roster.length >= ROSTER_MAX) return { ok: false, text: `Your garage is full (${ROSTER_MAX} team mates). Let someone go first.` };
  if (s.coins < e.price) return { ok: false, text: `You need ${e.price - s.coins} more coins.` };
  s.coins -= e.price; addMate(s, id);
  return { ok: true, text: `${e.mate.name} has joined the team!` };
}
export function addMate(s: Save, id: string): boolean {
  if (!map.has(id) || s.roster.some((m) => m.id === id) || s.roster.length >= ROSTER_MAX) return false;
  s.roster.push(signedMate(id, s.career.finished ? 7 : s.career.division));
  if (s.lineup.length < 2) s.lineup.push(id);
  return true;
}
export function releaseMate(s: Save, id: string): Answer {
  const m = s.roster.find((x) => x.id === id);
  if (!m) return { ok: false, text: 'They are not in your team.' };
  if (s.roster.length <= 2) return { ok: false, text: 'You need at least two team mates for three-a-side matches.' };
  s.roster = s.roster.filter((x) => x !== m); s.lineup = s.lineup.filter((x) => x !== id); s.coins += refund(m);
  if (!s.released.includes(id)) s.released.push(id);
  for (const x of s.roster) if (s.lineup.length < 2 && !s.lineup.includes(x.id)) s.lineup.push(x.id);
  return { ok: true, text: `${m.name} waves goodbye.${refund(m) ? ` You get ${refund(m)} coins back.` : ''}` };
}
// The first name plays in two-a-side, both play in three-a-side.
export function setLineup(s: Save, ids: string[]): boolean {
  const l = [...new Set(ids)].filter((id) => s.roster.some((m) => m.id === id)).slice(0, 2);
  if (!l.length) return false;
  for (const m of s.roster) if (l.length < 2 && !l.includes(m.id)) l.push(m.id);
  s.lineup = l; return true;
}
