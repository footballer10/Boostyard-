import type { MatchOutcome, MatchRequest } from '../../game/api';
import type { ArenaId } from '../../game/types';
import { btn, stepper, tabs } from '../controls';
import { h, put } from '../dom';
import { icon } from '../icons';
import { profile } from '../profile';
import type { Screen, ScreenFactory, UI } from '../ui';
import { ARENAS, mySlot } from './common';
import { shotLine } from './shot';
import { dailyShot } from '../../training/daily';

interface Entry { id: string; name: string; group: string; blurb: string; level: number; medals?: number[]; attempts?: number }
// Loaded softly, so the menus still open if the training content is missing.
const mod = Object.values(import.meta.glob('../../training/catalog.ts', { eager: true }))[0] as { DRILLS?: Entry[]; TUTORIALS?: Entry[] } | undefined;
export const DRILLS = mod?.DRILLS || [], TUTORIALS = mod?.TUTORIALS || [];
const MEDAL = ['No medal yet', 'Bronze', 'Silver', 'Gold'];
export const medalCount = () => DRILLS.filter((d) => (profile.ui.medals[d.id]?.medal || 0) > 0).length;
const req = (x: Partial<MatchRequest>, arena: ArenaId = 'sunset'): MatchRequest => ({ kind: 'free', arena, mode: 'soccar', minutes: 0, slots: [mySlot(0, 0)], ...x });
async function run(ui: UI, r: MatchRequest): Promise<MatchOutcome | null> { try { return await ui.play(r); } catch (e) { console.error(e); ui.toast('Training could not start.', { kind: 'bad' }); return null; } }
// back = come back to the screen underneath (the results of a match) instead of the training page
const done = (ui: UI, a: Done | null) => { const again = ui.current === 'drilldone'; if (a) ui.go('drilldone', a, { replace: again }); else if (again) ui.back(); else ui.refresh(); };
export async function startDrill(ui: UI, id: string, back = false) {
  const d = DRILLS.find((x) => x.id === id)!, o = await run(ui, req({ kind: 'drill', drill: id, title: d.name }));
  if (back) { done(ui, o?.drill ? { kind: 'drill', id, medal: o.drill.medal, score: o.drill.score, fresh: profile.medal(id, o.drill.medal, o.drill.score), back } : null); return; }
  if (!o?.drill) { ui.home(); ui.go('training', { tab: 'drills', at: id }); return; }
  const fresh = profile.medal(id, o.drill.medal, o.drill.score); ui.home(); ui.go('training', { tab: 'drills', at: id }); ui.go('drilldone', { kind: 'drill', id, medal: o.drill.medal, score: o.drill.score, fresh });
}
export async function startLesson(ui: UI, id: string, back = false) {
  const o = await run(ui, req({ kind: 'tutorial', tutorial: id, title: TUTORIALS.find((x) => x.id === id)?.name })); if (o?.finished) { if (!profile.ui.lessons.includes(id)) profile.ui.lessons.push(id); profile.commit(); }
  if (back) { done(ui, o?.finished ? { kind: 'lesson', id, back } : null); return; }
  ui.home(); ui.go('training', { tab: 'lessons', at: id }); if (o?.finished) { ui.go('drilldone', { kind: 'lesson', id }); }
}
const medalIcon = (m: number) => h('span.md', { class: `m${m}`, title: MEDAL[m] }, icon('medal'));
const dots = (n: number) => h('span.lvd', { 'aria-label': `Difficulty ${n} of 5` }, Array.from({ length: 5 }, (_, i) => h('i', { class: i < n ? 'on' : '' })));

export const training: ScreenFactory = (ui, a?: { tab?: string; at?: string }): Screen => {
  const body = h('div.tr'), side = h('aside.tr-r.slab.hi'); let free: ArenaId = (profile.ui.tab.freeArena as ArenaId) || 'sunset', boost = profile.ui.tab.freeBoost !== 'no';
  const T = tabs([{ id: 'lessons', name: 'Lessons', icon: 'info' }, { id: 'drills', name: 'Drills', icon: 'target' }, { id: 'trials', name: 'Time trials', icon: 'clock' }, { id: 'free', name: 'Free play', icon: 'car' }], a?.tab || profile.ui.tab.training || 'lessons', (id) => { if (id === 'trials') { ui.go('trials'); return; } profile.ui.tab.training = id; profile.commit(); draw(); ui.keepFocus('.tr [data-first]'); });
  const goFree = () => void run(ui, req({ title: 'Free play', rules: { unlimitedBoost: boost } }, free)).then(() => { ui.home(); ui.go('training', { tab: 'free' }); });
  const show = (e: Entry, drill: boolean) => {
    const m = profile.ui.medals[e.id], done = profile.ui.lessons.includes(e.id);
    put(side, h('small', null, e.group), h('h2', null, e.name), dots(e.level), h('p', null, e.blurb),
      drill ? [h('div.tr-m', null, [1, 2, 3].map((k) => h('div', { class: (m?.medal || 0) >= k ? 'got' : '' }, medalIcon(k), h('b', null, e.medals?.[k - 1] ?? ''), h('small', null, MEDAL[k])))), h('p.note', null, `Successful tries out of ${e.attempts || 10}. ${m ? `Your best is ${m.best}.` : 'You have not tried this one yet.'}`)] : done && h('p.good', null, 'You have finished this lesson.'),
      h('span.hint', null, h('kbd', { 'data-pad': 'A' }, 'Enter'), 'Start'));
  };
  const tile = (e: Entry, drill: boolean, first: boolean) => {
    const m = profile.ui.medals[e.id]?.medal || 0, done = profile.ui.lessons.includes(e.id);
    return h('button.tile', { 'data-k': e.id, 'data-first': first, onclick: () => void (drill ? startDrill(ui, e.id) : startLesson(ui, e.id)), onfocus: () => show(e, drill) }, h('b', null, e.name), dots(e.level), drill ? medalIcon(m) : done && icon('check', 'ok'));
  };
  const draw = () => {
    if (T.id === 'free') {
      put(body, h('div.fr', null, h('h2', null, 'The pitch is yours'), h('p', null, 'No clock and no opponents. Your reset key puts the ball back.'), stepper('Arena', ARENAS.map((x) => ({ v: x.id, t: x.name, note: x.blurb })), free, (v) => { free = v; profile.ui.tab.freeArena = v; profile.commit(); }), stepper('Boost', [{ v: true, t: 'Never runs out' }, { v: false, t: 'Collect it' }], boost, (v) => { boost = v; profile.ui.tab.freeBoost = v ? 'yes' : 'no'; profile.commit(); }), h('div.btns', null, btn('Drive', goFree, { kind: 'primary', icon: 'play', first: true })))); return;
    }
    const drill = T.id === 'drills', list = drill ? DRILLS : TUTORIALS, groups = [...new Set(list.map((x) => x.group))], at = list.find((x) => x.id === a?.at) || list.find((x) => (drill ? !profile.ui.medals[x.id]?.medal : !profile.ui.lessons.includes(x.id))) || list[0];
    const today = drill && h('section', { 'data-group': '' }, h('h3.h3', null, 'Today'), h('div.tiles', null, h('button.tile', { 'data-k': 'shot', onclick: () => ui.go('shot'), onfocus: () => put(side, h('small', null, 'Changes every day'), h('h2', null, 'Shot of the day'), h('p', null, `${dailyShot().name}. ${dailyShot().text}`), h('p.note', null, shotLine()), h('span.hint', null, h('kbd', { 'data-pad': 'A' }, 'Enter'), 'Open')) }, h('b', null, 'Shot of the day'), icon('calendar'))));
    put(body, h('div.tr-l.scroll', null, today, groups.map((g) => { const l = list.filter((x) => x.group === g); return h('section', { 'data-group': '' }, h('h3.h3', null, g, drill && h('small', null, `${l.filter((x) => profile.ui.medals[x.id]?.medal).length} of ${l.length}`)), h('div.tiles', null, l.map((e) => tile(e, drill, e === at)))); })), side);
    if (at) show(at, drill);
  };
  draw(); return { el: ui.frame('Training', body, { tabs: T, right: h('div.tr-c', null, h('span', null, icon('medal'), `${medalCount()} of ${DRILLS.length} drills`)) }), tabs: T };
};
interface Done { kind: 'drill' | 'lesson'; id: string; medal?: number; score?: number; fresh?: boolean; back?: boolean }
// After the very first goal there is one obvious thing to do next.
function firstGoal(ui: UI): Screen {
  const played = profile.save.stats.all.matches > 0;
  const el = h('div.page.dd', null, h('div'), h('div.main', null, h('div.dd-m.m3', null, icon('ball')), h('div', null, h('span.kick', null, 'Drive, boost, score'), h('h1', null, 'What a goal!'),
    h('p', null, `That is the whole game, ${profile.name}: drive, boost, score. The rest is style.`),
    h('div.btns', { 'data-group': '' }, btn(played ? 'To the career' : 'Play your first match', () => { ui.home(); ui.go('career'); }, { kind: 'primary', icon: 'play', first: true })),
    h('div.btns', { 'data-group': '', style: { marginTop: '14px' } }, btn('Learn more first', () => void startLesson(ui, 'driving'), { icon: 'info' }), btn('Check my keyboard', () => ui.go('keycheck'), { icon: 'gear' }), btn('Again', () => void startLesson(ui, 'first'), { icon: 'refresh' })))), ui.foot());
  return { el, shown: () => ui.sound('medal') };
}
export const drilldone: ScreenFactory = (ui, a: Done): Screen => {
  if (a.kind === 'lesson' && a.id === 'first' && !a.back) return firstGoal(ui);
  const drill = a.kind === 'drill', list = drill ? DRILLS : TUTORIALS, i = list.findIndex((x) => x.id === a.id), e = list[i], n = list[i + 1], go = (id: string) => void (drill ? startDrill(ui, id, a.back) : startLesson(ui, id, a.back)), m = a.medal || 0, next = a.back || (drill && !m) ? null : n, want = e?.medals?.[m];
  const el = h('div.page.dd', null, h('div'), h('div.main', null, drill ? h('div.dd-m', { class: `m${m}` }, icon('medal')) : h('div.dd-m.ok', null, icon('check')), h('div', null, h('span.kick', null, e?.name), h('h1', null, drill ? (m ? `${MEDAL[m]} medal` : 'Not this time') : 'Lesson finished'),
    h('p', null, drill ? `${a.score} out of ${e?.attempts || 10}. ${m < 3 && want ? `You need ${want} for ${MEDAL[m + 1].toLowerCase()}.` : 'Nothing left to prove here.'}` : a.back ? 'Now try it in your next match.' : n ? `Next up: ${n.name}. ${n.blurb}` : 'That was the last lesson. Time for a real match.'),
    h('div.btns', { 'data-group': '' }, a.back && btn('Back to the match result', () => ui.back(), { kind: 'primary', icon: 'left', first: true }), next && btn(drill ? `Next: ${n.name}` : 'Next lesson', () => go(n.id), { kind: 'primary', icon: 'right', first: true }), !a.back && !drill && n && i > 0 && !profile.save.stats.career.matches && btn('Play your first match', () => { ui.home(); ui.go('career'); }, { icon: 'play' }), !a.back && !drill && !n && btn('Quick match', () => { ui.home(); ui.go('quick'); }, { kind: 'primary', icon: 'play', first: true }), btn('Try again', () => go(a.id), { icon: 'refresh', kind: a.back || next || !drill ? 'plain' : 'primary', first: !a.back && !next && drill }), !a.back && btn('All training', () => ui.back(), { icon: 'target' })))), ui.foot());
  return { el, shown: () => { if (drill ? m : true) ui.sound('medal'); if (a.fresh) ui.toast('New best medal', { kind: 'reward', icon: 'medal' }); } };
};
// A drill as part of the career: gives back only the medal.
export async function medalFor(ui: UI, id: string): Promise<0 | 1 | 2 | 3> { const d = DRILLS.find((x) => x.id === id)!, o = await run(ui, req({ kind: 'drill', drill: id, title: d.name })); if (!o?.drill) return 0; profile.medal(id, o.drill.medal, o.drill.score); return o.drill.medal; }
