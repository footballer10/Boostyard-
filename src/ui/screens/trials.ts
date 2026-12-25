import { BODIES } from '../../content/cosmetics';
import { DEFAULT_LOOKS } from '../../content/cosmetics';
import type { TrialRun } from '../../game/api';
import type { Clip } from '../../game/recorder';
import { shareClip } from '../../net/clipshare';
import { sendScore, topScores } from '../../net/scores';
import { clockText, course, COURSES, deltaText, devRun, readRun, targets, TRIAL_MEDALS, trialBoard, trialMedal } from '../../training/trials';
import type { Course } from '../../training/trials';
import { btn, chip, stepper } from '../controls';
import { h, put } from '../dom';
import { loadGhost, saveGhost } from '../ghosts';
import { icon } from '../icons';
import { profile } from '../profile';
import type { Screen, ScreenFactory, UI } from '../ui';
import { arenaName, mySlot, poster } from './common';

interface Friend { id: string; name: string; ms: number; splits: number[]; clip: Clip }
type Pick = 'best' | 'dev' | 'friend' | 'none';
let friend: Friend | null = null;
const mine = (id: string) => profile.ui.trials?.[id];
const pickOf = (c: Course): Pick => { const p = profile.ui.tab.trialGhost as Pick; if (friend?.id === c.id && p !== 'none') return p === 'friend' || !p ? 'friend' : p; return p === 'none' || p === 'dev' ? p : mine(c.id) ? 'best' : 'dev'; };
const medalIcon = (m: number) => h('span.md', { class: `m${Math.min(3, m)}${m > 3 ? ' m4' : ''}`, title: m ? `${TRIAL_MEDALS[m - 1]} time` : 'No medal yet' }, icon(m > 3 ? 'crown' : 'medal'));

async function race(ui: UI, c: Course) {
  const p = pickOf(c), was = mine(c.id)?.best || 0; let ghost: Clip | undefined, splits: number[] | undefined, tint: TrialRun['tint'];
  if (p === 'friend' && friend) { ghost = friend.clip; splits = friend.splits; tint = [2, 0.6, 1.5]; }
  else if (p === 'best') { ghost = (await loadGhost(c.id)) || undefined; splits = mine(c.id)?.splits; }
  if (p === 'dev' || (p === 'best' && !ghost)) { const d = devRun(c, { id: 9, team: 1, name: 'Developer', look: DEFAULT_LOOKS.orange, bot: true, me: false }); if (d) { ghost = d.clip; splits = d.splits; tint = [2.2, 1.4, 0.3]; } }
  let beat = false; const fr = p === 'friend' ? friend : null;
  const trial: TrialRun = { best: was, ghost, ghostSplits: splits, tint, keep: p !== 'best', onFinish: (ms, sp, clip) => {
    if (fr && ms < fr.ms) beat = true; const b = mine(c.id); if (b && b.best <= ms) return;
    (profile.ui.trials ??= {})[c.id] = { best: ms, splits: sp }; profile.commit(); profile.flush(); void saveGhost(c.id, clip); sendScore(trialBoard(c.id), profile.name, ms);
  } };
  try { await ui.play({ kind: 'drill', drill: `trial:${c.id}`, title: c.name, arena: c.arena, mode: 'soccar', minutes: 0, slots: [mySlot(0, 0)], trial }); } catch (e) { console.error(e); ui.toast('The run could not start.', { kind: 'bad' }); }
  ui.home(); ui.go('trials', { at: c.id }); const now = mine(c.id)?.best || 0;
  if (beat && fr) { ui.sound('medal'); ui.toast(`You beat ${fr.name}!`, { kind: 'reward', icon: 'cup', sub: 'Send them your own run.' }); } else if (now && now !== was) { ui.sound('medal'); ui.toast(`New best: ${clockText(now)}`, { kind: 'reward', icon: 'medal', sub: was ? `${((was - now) / 1000).toFixed(2)} seconds faster` : undefined }); }
}
async function challenge(ui: UI, c: Course) {
  const g = await loadGhost(c.id); if (!g) { ui.toast('Finish a run first.', { kind: 'bad' }); return; }
  try {
    const u = await shareClip({ ...g, name: `trial:${c.id}:${mine(c.id)!.best}`, cars: [{ ...g.cars[0], name: profile.name }], events: [] }, 'race');
    try { await navigator.clipboard.writeText(u); ui.toast('Challenge link copied', { kind: 'good', sub: `Your friend races your ghost: ${clockText(mine(c.id)!.best)}.` }); } catch { await ui.ask('Copy this link', 'Your friend will race your ghost.', u, 120); }
  } catch { ui.toast('The link could not be made.', { kind: 'bad', sub: 'Check your connection and try again.' }); }
}
// A challenge link: checks that the run really goes through every ring before it counts.
export function takeChallenge(clip: Clip): string | null {
  const c = course(/^trial:([a-z]+)(:\d+)?$/.exec(clip.name)?.[1] || ''), r = c && readRun(c, clip); if (!c || !r) return null;
  const who = clip.cars[0], body = BODIES.some((b) => b.id === who.look?.body) ? who.look.body : DEFAULT_LOOKS.blue.body; clip.cars = [{ id: 9, team: 1, name: who.name || 'A friend', look: { ...DEFAULT_LOOKS.orange, body }, bot: true, me: false }];
  friend = { id: c.id, name: clip.cars[0].name, ms: r.ms, splits: r.splits, clip }; profile.ui.tab.trialGhost = 'friend'; return c.id;
}
export const trials: ScreenFactory = (ui, a?: { at?: string }): Screen => {
  const side = h('aside.tr-r.slab.hi.tl-r', { 'data-group': '' }), at = a?.at || friend?.id || COURSES.find((c) => !mine(c.id))?.id || COURSES[0].id; let shown = '', timer = 0;
  const show = (c: Course) => {
    if (shown === c.id) return; shown = c.id; profile.ui.tab.trialAt = c.id;
    const b = mine(c.id), m = trialMedal(c, b?.best || 0), t = targets(c), f = friend?.id === c.id ? friend : null, board = h('div.board.tl-b');
    const opts: { v: Pick; t: string }[] = [f && { v: 'friend' as Pick, t: `${f.name}, ${clockText(f.ms)}` }, b && { v: 'best' as Pick, t: `Your best, ${clockText(b.best)}` }, { v: 'dev' as Pick, t: `Developer, ${clockText(c.dev)}` }, { v: 'none' as Pick, t: 'Nobody' }].filter(Boolean) as { v: Pick; t: string }[];
    put(side, h('small', null, `${c.kind}. ${arenaName(c.arena)}`), h('h2', null, c.name), h('span.lvd', { 'aria-label': `Difficulty ${c.level} of 5` }, Array.from({ length: 5 }, (_, i) => h('i', { class: i < c.level ? 'on' : '' }))), h('p', null, c.blurb),
      f && h('p.good', null, `${f.name} challenges you: ${clockText(f.ms)}.${b ? ` ${b.best < f.ms ? 'You are ahead' : 'You are behind'} by ${deltaText(Math.abs(b.best - f.ms)).slice(1)} s.` : ''}`),
      h('div.tl-m', null, t.map((x, i) => h('div', { class: m > i ? 'got' : '' }, medalIcon(i + 1), h('b.num', null, clockText(x)), h('small', null, TRIAL_MEDALS[i])))),
      stepper('Ghost', opts, pickOf(c), (v) => { profile.ui.tab.trialGhost = v; profile.commit(); }), h('div.btns', null, btn('Race', () => void race(ui, c), { kind: 'primary', icon: 'play' }), b && btn('Challenge a friend', () => void challenge(ui, c), { icon: 'link' })), board);
    clearTimeout(timer); timer = window.setTimeout(() => void topScores(trialBoard(c.id)).then((r) => { if (!r?.length || shown !== c.id) return; put(board, h('h3.h3', null, 'Fastest drivers'), h('ol', null, r.slice(0, 5).map((q) => h('li', null, h('b', null, q.name), h('span.num', null, clockText(q.score)))))); }), 350);
  };
  const tile = (c: Course) => { const b = mine(c.id), m = trialMedal(c, b?.best || 0); return h('button.tile.tl', { 'data-k': c.id, 'data-first': c.id === at, onclick: () => void race(ui, c), onfocus: () => show(c) }, poster(c.arena), h('div', null, h('b', null, c.name), h('small.num', null, b ? clockText(b.best) : c.kind)), friend?.id === c.id ? chip('Challenge', 'sun') : medalIcon(m)); };
  const got = COURSES.reduce((n, c) => n + trialMedal(c, mine(c.id)?.best || 0), 0), body = h('div.tr.tl-p', null, h('div.tr-l.scroll', null, h('div.tiles.two', { 'data-group': '' }, COURSES.map(tile)), h('p.note', null, 'Drive through every ring in order. If you miss one, carry on: it costs 3 seconds. The clock starts on GO. Your reset key starts again at once.')), side);
  show(course(at)!);
  return { el: ui.frame('Time trials', body, { right: h('div.tr-c', null, h('span', null, icon('medal'), `${got} of ${COURSES.length * 4} medals`)) }), leave: () => clearTimeout(timer) };
};
