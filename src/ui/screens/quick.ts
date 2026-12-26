import type { MatchRequest, PlayerSlot } from '../../game/api';
import type { ArenaId, ModeId, Team } from '../../game/types';
import { STYLES, STYLE_NAMES } from '../../bots/types';
import type { Style } from '../../bots/types';
import { baseLevel, getTwist, TWISTS } from '../../career/index';
import type { QuickInfo } from '../../career/index';
import { btn, stepper } from '../controls';
import { h, put } from '../dom';
import { icon } from '../icons';
import { onNudge } from '../nav';
import { profile } from '../profile';
import type { Screen, ScreenFactory, UI } from '../ui';
import { ARENAS, botSlot, CAST, LEVEL_TEXT, levelName, MODES, mySlot, poster, shuffled, STYLE_TEXT } from './common';

type Seat = { cast: number; style: Style; level: number } | null;      // level 0 = same as the match, null = empty
interface Quick { mode: ModeId; size: 1 | 2 | 3; team: Team; arena: ArenaId | 'any'; minutes: number; twist: string; level: number; watch: boolean; seats: [Seat[], Seat[]] }
const seat = (cast: number): Seat => ({ cast, style: CAST[cast].style, level: 0 });
export function loadQuick(): Quick {
  const o = shuffled(CAST.map((_, i) => i)), d: Quick = { mode: 'soccar', size: 2, team: 0, arena: 'any', minutes: 5, twist: '', level: 0, watch: false, seats: [[seat(o[0]), seat(o[1]), seat(o[2])], [seat(o[3]), seat(o[4]), seat(o[5])]] };
  const got = profile.ui.quick as Partial<Quick>, q = { ...d, ...got }; if (!Array.isArray(q.seats) || q.seats.length !== 2 || q.seats.some((s) => !Array.isArray(s) || s.length !== 3 || s.some((x) => x && !CAST[x.cast]))) q.seats = d.seats;
  if (!MODES.some((m) => m.id === q.mode)) q.mode = 'soccar'; if (q.arena !== 'any' && !ARENAS.some((x) => x.id === q.arena)) q.arena = 'any'; if (![1, 2, 3].includes(q.size)) q.size = 2; if (q.team !== 1) q.team = 0;
  if (![0, 2, 3, 5, 7, 10].includes(q.minutes)) q.minutes = 5; if (!(q.level >= 0 && q.level <= 10)) q.level = 0; if (!twistsFor(q.mode).some((t) => t.id === q.twist)) q.twist = ''; return q;
}
// Demolition and King of the Ball count points and have no goals, so only some twists mean anything there.
const NO_POINTS = ['nopads', 'behind', 'target', 'firstto3', 'golden'], NO_BALL = ['fastball', 'bigball', 'smallball', 'bouncy', 'heavyball', 'moonball', 'dodgems', 'bumpers'];
const twistsFor = (m: ModeId) => TWISTS.filter((t) => t.id !== 'mandown' && !((m === 'derby' || m === 'king') && NO_POINTS.includes(t.id)) && !(m === 'derby' && NO_BALL.includes(t.id)));
export const myLevel = () => baseLevel(profile.save);
export function quickRequest(q: Quick): MatchRequest {
  const tw = getTwist(q.twist), slots: PlayerSlot[] = [], lvl = q.level || myLevel(); let id = 0;
  for (const t of [0, 1] as Team[]) for (let i = 0; i < q.size; i++) {
    if (t === q.team && i === 0 && !q.watch) { slots.push(mySlot(id++, t)); continue; }
    const s = q.seats[t][i]; if (s) slots.push(botSlot(id++, t, CAST[s.cast], s.level || lvl, s.style));
  }
  return { arena: q.arena === 'any' ? ARENAS[Math.floor(Math.random() * ARENAS.length)].id : q.arena, mode: q.mode, minutes: tw?.minutes && q.minutes ? tw.minutes : q.minutes || 60, goalLimit: q.minutes === 0 ? 5 : tw?.goalLimit, slots, rules: tw?.rules, startScore: tw?.startScore ? (q.team ? [tw.startScore[1], tw.startScore[0]] : tw.startScore) : undefined, title: tw ? tw.name : undefined, kind: q.watch ? 'watch' : 'quick', music: true };
}
export const quickInfo = (q: Quick): QuickInfo => ({ size: q.size, level: q.level || myLevel(), twist: q.twist || undefined, mode: q.mode });
export const quickText = () => { const q = loadQuick(); return `${q.size} against ${q.size}, ${MODES.find((m) => m.id === q.mode)?.name.toLowerCase()}, ${q.arena === 'any' ? 'any arena' : ARENAS.find((a) => a.id === q.arena)?.name}`; };
export const quick: ScreenFactory = (ui: UI): Screen => {
  const q = loadQuick(), save = () => { profile.ui.quick = q as unknown as Record<string, unknown>; profile.commit(); };
  const teams = h('div.qk-t'), arenas = h('div.qk-a', { 'data-group': '' });
  const lvText = (l: number) => (l ? `Level ${l}: ${levelName(l)}` : 'Match my skill');
  const seatRow = (t: Team, i: number) => {
    const me = t === q.team && i === 0 && !q.watch, s = q.seats[t][i];
    if (me) return h('div.seat.mine', null, h('b', null, profile.name), h('span', null, 'You'));
    const b = h('button.seat', { 'data-k': `s${t}${i}`, onclick: () => void edit(t, i), 'data-help': s ? STYLE_TEXT[s.style] : 'Press Enter to add a bot here.' }, s ? [h('b', null, CAST[s.cast].name), h('span', null, STYLE_NAMES[s.style]), h('em', null, s.level ? levelName(s.level) : '')] : [h('b', null, 'Empty place'), h('span', null, 'Add a bot')]);
    onNudge(b, () => false); return b;
  };
  const draw = () => {
    put(teams, ([0, 1] as Team[]).map((t) => h(`div.qk-s.t${t}`, null, h('h3', null, t ? 'Orange' : 'Blue', t === q.team && !q.watch && h('small', null, 'Your team')), h('div.seats', { 'data-group': '' }, Array.from({ length: q.size }, (_, i) => seatRow(t, i))))));
    for (const a of arenas.querySelectorAll<HTMLElement>('button')) a.setAttribute('aria-pressed', String(a.dataset.id === q.arena));
    save();
  };
  const edit = async (t: Team, i: number) => {
    const was = q.seats[t][i], s = { ...(was || seat(Math.floor(Math.random() * CAST.length))!) };
    const about = h('p.note'), say = () => { about.textContent = `${STYLE_TEXT[s.style]} ${s.level ? LEVEL_TEXT[s.level - 1] : ''}`; }; say();
    const style = stepper('Style', STYLES.map((x) => ({ v: x, t: STYLE_NAMES[x] })), s.style, (v) => { s.style = v; say(); });
    const body = h('div', null, stepper('Driver', CAST.map((c, k) => ({ v: k, t: c.name })), s.cast, (v) => { s.cast = v; s.style = CAST[v].style; style.value(s.style); say(); }), style,
      stepper('Level', [{ v: 0, t: 'Same as the match' }, ...Array.from({ length: 10 }, (_, k) => ({ v: k + 1, t: `${k + 1}  ${levelName(k + 1)}` }))], s.level, (v) => { s.level = v; say(); }), about);
    body.firstElementChild!.setAttribute('data-first', '');
    const r = await ui.dialog({ title: was ? CAST[was.cast].name : 'Add a bot', body, buttons: [{ id: 'ok', label: 'Done', kind: 'primary' }, ...(was && q.size > 0 ? [{ id: 'out', label: 'Leave place empty' }] : [])] });
    if (r === 'out') { const left = q.seats[t].slice(0, q.size).filter((x, k) => x && k !== i && !(t === q.team && k === 0 && !q.watch)).length + (t === q.team && !q.watch ? 1 : 0); if (!left) ui.toast('Each side needs at least one car.', { kind: 'bad' }); else q.seats[t][i] = null; } else if (r === 'ok') q.seats[t][i] = s; else return;
    draw(); ui.keepFocus(`[data-k="s${t}${i}"]`);
  };
  const go = () => { const r = quickRequest(q); if (![0, 1].every((t) => r.slots.some((s) => s.info.team === t))) { ui.toast('Each side needs at least one car.', { kind: 'bad' }); return; } save(); void ui.playThen(r, { info: quickInfo(q) }); };
  const lengths = () => [{ v: 2, t: '2 minutes' }, { v: 3, t: '3 minutes' }, { v: 5, t: '5 minutes' }, { v: 7, t: '7 minutes' }, { v: 10, t: '10 minutes' }, { v: 0, t: q.mode === 'derby' ? 'First to 100 points' : q.mode === 'king' ? 'No time limit' : 'First to 5 goals' }];
  const twists = () => [{ v: '', t: 'None', note: 'Normal rules.' }, ...twistsFor(q.mode).map((t) => ({ v: t.id, t: t.name, note: t.text }))], length = stepper('Length', lengths(), q.minutes, (v) => { q.minutes = v; save(); }), twist = stepper('Twist', twists(), q.twist, (v) => { q.twist = v; save(); });
  put(arenas, h('button.ar.any', { 'data-id': 'any', onclick: () => { q.arena = 'any'; draw(); }, 'data-help': 'A different arena each time.' }, icon('dice'), h('span', null, 'Surprise me')), ARENAS.map((a) => h('button.ar', { 'data-id': a.id, onclick: () => { q.arena = a.id; draw(); }, 'data-help': a.blurb }, poster(a.id), h('span', null, a.name))));
  const opts = h('div.qk-o', { 'data-group': '' },
    stepper('Game', MODES.map((m) => ({ v: m.id, t: m.name, note: m.blurb })), q.mode, (v) => { q.mode = v; length.options(lengths(), q.minutes); if (!twistsFor(v).some((t) => t.id === q.twist)) q.twist = ''; twist.options(twists(), q.twist); draw(); }),
    stepper('Cars on each side', [1, 2, 3].map((n) => ({ v: n as 1 | 2 | 3, t: `${n} against ${n}` })), q.size, (v) => { q.size = v; draw(); }, 'Two a side is a good place to start.'),
    stepper('You play for', [{ v: 0, t: 'Blue' }, { v: 1, t: 'Orange' }, { v: 2, t: 'Nobody, just watch' }], q.watch ? 2 : q.team, (v) => { q.watch = v === 2; if (v < 2) q.team = v as Team; draw(); }),
    stepper('Bot level', [{ v: 0, t: lvText(0), note: 'Uses your skill rating, so games stay close.' }, ...Array.from({ length: 10 }, (_, k) => ({ v: k + 1, t: `${k + 1}  ${levelName(k + 1)}`, note: LEVEL_TEXT[k] }))], q.level, (v) => { q.level = v; draw(); }),
    length, twist);
  const el = ui.frame('Quick match', h('div.qk', null, h('div.qk-l', null, opts, h('div.btns', null, btn('Play', go, { kind: 'primary', icon: 'play', first: true, cls: 'go' }), btn('New bots', () => { const o = shuffled(CAST.map((_, i) => i)); let k = 0; for (const t of [0, 1]) for (let i = 0; i < 3; i++) q.seats[t][i] = seat(o[k++]); draw(); }, { icon: 'dice' }))), h('div.qk-r', null, teams, h('div', null, h('h3.h3', null, 'Arena'), arenas))));
  draw(); return { el };
};
