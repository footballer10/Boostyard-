// What rivals remember and what they say about it.
import { getTeam, STYLES, WEAKNESSES } from './divisions';
import { rng } from './rng';
import type { RivalMemory, Save, TeamInfo } from './types';
export const memory = (s: Save, id: string): RivalMemory => s.rivals[id] || { w: 0, l: 0, gf: 0, ga: 0, streak: 0, last: '', lastDivision: 0, grudge: 0, adapted: false };   // w, l, gf, ga, streak: from the player's side
// A rival you have beaten well comes back with a new style and without the old weakness. Bosses never change: learning them is the point.
export function rivalTeam(s: Save, id: string): TeamInfo {
  const t = getTeam(id), m = s.rivals[id];
  if (!m?.adapted || t.boss) return t;
  const r = rng('adapt', s.seed, id, s.career.prestige);
  return { ...t, style: r.pick(STYLES.filter((x) => x !== t.style)), weakness: r.pick(WEAKNESSES.filter((x) => x !== t.weakness)) };
}
const BEFORE: Record<string, string[]> = {
  first: ['So you are the new one. Nice bumper. Shame about what happens next.', 'I have not heard of you. Is that your real car?', 'Welcome! We are very friendly until kickoff.', 'My cousin says you are good. My cousin is often wrong.', 'Let us have a nice clean match. You go first.'],
  beaten: ['{s} last time. I have it written on my dashboard.', 'We have been practising. All of us. Even at weekends.', 'You won {s}. Enjoy the memory, it is about to be replaced.', 'I told everyone last time was luck. Please do not make me a liar.'],
  adapted: ['Forget how we used to play. We did.', 'New plan, new tyres, same grudge.', 'You learned our weak spot, so we fixed it. Find another one.', 'We watched your last match eleven times. Eleven.'],
  winning: ['{s} to us last time. Same again?', 'Oh good, it is you!', 'I saved you the losing changing room. It has a nice window.', 'No pressure. We only beat you last time.'],
  even: ['One each so far, more or less. Shall we settle it?', 'You and us again. I have started to look forward to it.', 'I never know how this one ends. That is why I like it.'],
};
const AFTER: Record<string, string[]> = {
  lost: ['Good match. I hate it.', 'Fine. FINE. See you next time.', 'You got better while we were watching. Rude.', 'I would like to speak to the ball\'s manager.', 'We will remember this. I have bought a notebook.'],
  crushed: ['We are going home to think about our lives.', 'Did anyone get the number plate of that team?', 'All right. Everything changes on Monday.', 'I have turned off my phone.'],
  won: ['Close! Well, not that close.', 'Chin up. You had some lovely moments between our goals.', 'That one is going on the fridge.', 'You will get us one day. Not today, though!'],
  overtime: ['My hands are still shaking. Again some time?', 'Nobody deserved to lose that. Somebody did, though.', 'I aged a year in that overtime.'],
};
export function quoteBefore(s: Save, t: TeamInfo, seed: number): { who: string; text: string } {
  const m = memory(s, t.id), k = !m.w && !m.l ? 'first' : m.adapted ? 'adapted' : m.streak > 0 ? 'beaten' : m.streak < 0 && m.l > m.w ? 'winning' : 'even';
  return { who: t.players[0], text: rng('say', seed, t.id).pick(BEFORE[k]).replace('{s}', m.last) };
}
export const quoteAfter = (t: TeamInfo, won: boolean, margin: number, ot: boolean, seed: number) => ({ who: t.players[0], text: rng('after', seed, t.id).pick(AFTER[ot ? 'overtime' : won ? (margin >= 3 ? 'crushed' : 'lost') : 'won']) });
export function remember(s: Save, id: string, us: number, them: number): RivalMemory {
  const m = { ...memory(s, id) }, won = us > them;
  if (won) { m.w++; m.streak = Math.max(0, m.streak) + 1; m.grudge += us - them >= 3 ? 2 : 1; } else { m.l++; m.streak = Math.min(0, m.streak) - 1; m.grudge = Math.max(0, m.grudge - 1); }
  m.gf += us; m.ga += them; m.last = `${Math.max(us, them)}-${Math.min(us, them)}`; m.lastDivision = s.career.division;
  m.adapted = m.grudge >= 2 && m.w >= 2 || (m.grudge >= 2 && us - them >= 3);
  return (s.rivals[id] = m);
}
