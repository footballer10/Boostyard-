import { coach, remember } from '../../game/coach';
import type { CoachReport } from '../../game/coach';
import type { Clip } from '../../game/recorder';
import type { MatchOutcome, MatchRequest } from '../../game/api';
import type { QuickInfo, RankChange, ResultReport } from '../../career/index';
import { btn, chip, coins } from '../controls';
import { countUp, h, mmss, put, wait } from '../dom';
import { COLUMNS, kmh, tagName } from '../hud';
import { icon } from '../icons';
import { profile } from '../profile';
import { rankPanel } from '../rankbadge';
import type { Screen, ScreenFactory } from '../ui';
import { DRILLS, startDrill, startLesson, TUTORIALS } from './training';

export interface ResultsArg {
  request: MatchRequest; outcome: MatchOutcome; report?: ResultReport | null; rank?: RankChange | null; reward?: { level: number; k: number }; // progress before the match
  info?: QuickInfo; next?: () => void; again?: (() => void) | null; nextLabel?: string;
  seen?: boolean; coach?: CoachReport | null; clips?: Clip[]; full?: Clip | null;      // kept while the player tries a drill and comes back
}
export const results: ScreenFactory = (ui, a: ResultsArg): Screen => {
  const { request: r, outcome: o, report } = a, names = r.teamNames || ['Blue', ui.game.settings.graphics.colorblind ? 'Yellow' : 'Orange'], watching = !o.slots.some((s) => s.info.me);
  const won = o.finished && o.winner === o.myTeam, head = !o.finished ? (watching ? 'Match stopped' : 'You left early') : watching ? (o.winner < 0 ? 'Draw' : `${names[o.winner as 0 | 1]} win`) : o.winner < 0 ? 'Draw' : won ? 'You win' : 'You lose';
  let alive = true;
  const drill = o.drill, medals = ['No medal yet', 'Bronze medal', 'Silver medal', 'Gold medal'];
  const cols = COLUMNS[r.mode] || COLUMNS.goals;
  const stat = (i: number) => { const s = o.stats[i]; return cols.map(([, f]) => h('td', null, f(s))); };
  const table = (t: 0 | 1) => h(`table.t.rs-t.t${t}`, null, h('thead', null, h('tr', null, h('th.l', null, h('b', null, names[t])), cols.map(([x]) => h('th', null, x)))),
    h('tbody', null, o.slots.map((s, i) => ({ s, i })).filter((x) => x.s.info.team === t).sort((x, y) => o.stats[y.i].score - o.stats[x.i].score).map(({ s, i }) => h('tr', { class: s.info.me ? 'on' : '' }, h('td.l', null, s.info.name, i === o.mvp && h('span.mvp', null, icon('crown'), 'MVP')), stat(i)))));
  const teamGoals = o.goals.map((g) => { const s = o.slots[g.scorer]; return h(`span.rs-g.t${g.team}`, null, h('b', null, mmss(g.time)), s ? s.info.name : 'Goal', g.own ? ' (own goal)' : '', h('small', null, `${kmh(g.speed)} km/h${g.tags[0] ? `, ${tagName(g.tags[0]).toLowerCase()}` : ''}`)); });
  const lv = h('div.me-lv.big'), lbar = h('i'), xp = h('b'), money = h('span'), extra = h('div.rs-n'), objs = h('div.rs-o');
  const goals = report ? report.goals.map((g) => ({ text: g.offer.text, done: g.done, pay: g.offer.coins, note: g.done ? '' : g.value >= g.target && !report.won ? 'Needed a win' : `${Math.floor(g.value)} of ${g.target}` })) : (r.objectives || []).map((x) => ({ text: x.text, done: !!o.objectives.find((d) => d.id === x.id)?.done, pay: 0, note: '' }));
  put(objs, goals.map((g) => h('div.obj', { class: g.done ? 'done' : 'failed' }, h('span.box', null, icon(g.done ? 'check' : 'cross')), h('span', null, g.text), g.pay ? (g.done ? coins(g.pay, true) : h('small', null, g.note)) : null)));
  const clips = (a.clips ??= ui.game.highlights()), full = a.full === undefined ? (a.full = ui.game.lastRecording()) : a.full;
  if (a.coach === undefined) a.coach = drill || watching || o.points || r.kind === 'free' ? null : advice(a);
  const coachBox = a.coach && h('div.slab.pad.hi.coach', { 'data-group': '' }, h('h3', null, icon('whistle'), 'Coach'), h('p.co-p', null, a.coach.praise),
    h('div.co-g', null, a.coach.tips.map((t) => { const x = (t.kind === 'drill' ? DRILLS : TUTORIALS).find((d) => d.id === t.target); return h('div.co-t', null, h('p', null, t.text), x && (r.kind === 'online' ? h('small', null, `Try "${x.name}" in Training.`) : btn(`${t.kind === 'drill' ? 'Drill' : 'Lesson'}: ${x.name}`, () => void (t.kind === 'drill' ? startDrill(ui, x.id, true) : startLesson(ui, x.id, true)), { icon: t.kind === 'drill' ? 'target' : 'info' }))); })));
  const watch = async () => { ui.go('replays', { clips, full, from: 'results' }); };
  const cont = () => { if (a.next) a.next(); else if (r.kind === 'quick' || r.kind === 'watch') ui.go('quick', undefined, { replace: true }); else ui.home(); };
  const again = a.again === null ? null : a.again || (() => void ui.playThen({ ...r }, { info: a.info }));
  const el = h('div.page.rs', { class: won ? 'won' : watching ? '' : 'lost' }, h('header.rs-h', null, h('div', null, h('span.kick', null, r.title || (o.overtime ? 'After overtime' : 'Full time')), h('h1', null, drill ? medals[drill.medal] : report?.headline || head)),
    drill ? h('div.rs-s', null, h('b.num', null, drill.score), drill.best && chip('New best', 'sun', 'star')) : h('div.rs-s', null, h('span.t0', null, names[0]), h('b.t0', null, o.score[0]), h('b.t1', null, o.score[1]), h('span.t1', null, names[1]))),
    h('div.main.rs-m', null, h('div.rs-l.scroll', null, !drill && [table(o.myTeam), table((1 - o.myTeam) as 0 | 1)], teamGoals.length > 0 && h('div.rs-gl', null, teamGoals), coachBox),
      h('div.rs-r.scroll', null, a.rank && rankPanel(a.rank, !!a.seen, (k) => ui.sound(k)), report && h('div.slab.pad.hi', null, h('div.rs-x', null, lv, h('div', null, xp, h('span.bar', null, lbar)), money)), goals.length > 0 && h('div.slab.pad', null, h('h3', null, 'Match goals'), objs), extra, report?.quote && h('blockquote', null, h('p', null, report.quote.text), h('cite', null, report.quote.who)))),
    h('div.rs-f', null, h('div.btns', { 'data-group': '' }, btn(a.nextLabel || 'Continue', cont, { kind: 'primary', icon: 'right', first: true }), again && btn(drill ? 'Try again' : 'Play again', again, { icon: 'refresh' }), (clips.length > 0 || full) && btn(clips.length ? `Highlights (${clips.length})` : 'Watch the match', () => void watch(), { icon: 'film', sub: undefined }))));
  const play = async () => {
    if (!report) return; const p = profile.level(), b = a.reward || { level: p.level, k: 0 };
    if (a.seen) {   // back from a drill: everything is already counted
      lv.textContent = String(p.level); lbar.style.transform = `scaleX(${p.k})`; xp.textContent = `+${report.xp} XP`; put(money, icon('coin'), h('b', null, `+${report.coins}`));
      put(extra, report.unlocks.map(itemLine), report.news.filter((x) => x.kind !== 'unlock').slice(0, 8).map(newsLine)); return;
    }
    a.seen = true; lv.textContent = String(b.level); lbar.style.transform = `scaleX(${b.k})`; xp.textContent = '0 XP'; put(money, icon('coin'), h('b', null, '0'));
    await wait(450); if (!alive) return;
    void countUp(xp, 0, report.xp, 1100, (n) => `+${Math.round(n)} XP`); void countUp(money.querySelector('b')!, 0, report.coins, 1100, (n) => `+${Math.round(n)}`);
    for (let l = b.level; l < p.level; l++) { lbar.style.transform = 'scaleX(1)'; await wait(620); if (!alive) return; lbar.style.transition = 'none'; lbar.style.transform = 'scaleX(0)'; void lbar.offsetWidth; lbar.style.transition = ''; lv.textContent = String(l + 1); lv.classList.remove('up'); void lv.offsetWidth; lv.classList.add('up'); ui.sound('levelup'); }
    lbar.style.transform = `scaleX(${p.k})`; await wait(500); if (!alive) return;
    for (const it of report.unlocks) { extra.append(itemLine(it)); ui.sound('unlock'); await wait(320); if (!alive) return; }
    for (const n of report.news.filter((x) => x.kind !== 'unlock').slice(0, 8)) { extra.append(newsLine(n)); await wait(160); if (!alive) return; }
  };
  return { el, scrim: 'full', arena: true, music: 'menu', leave: () => { alive = false; }, onBack: () => { cont(); return true; }, shown: () => { if (drill?.medal) ui.sound('medal'); void play(); } };
};
const itemLine = (it: ResultReport['unlocks'][number]) => h('div.nw.item', { 'data-r': it.rarity }, icon('star'), h('div', null, h('b', null, it.name), h('span', null, 'New item in your garage')));
const newsLine = (n: ResultReport['news'][number]) => h('div.nw', { class: n.good ? 'g' : 'b' }, icon(NEWS[n.kind] || 'news'), h('div', null, h('b', null, n.title), h('span', null, n.text)));
function advice({ request: r, outcome: o }: ResultsArg): CoachReport | null {
  const me = o.slots.findIndex((s) => s.info.me), medals = Object.fromEntries(Object.entries(profile.ui.medals).map(([k, m]) => [k, m.medal])), recent = profile.ui.coach || [];
  const c = me < 0 ? null : coach({ me, stats: o.stats, teams: o.slots.map((s) => s.info.team), score: o.score, seconds: o.seconds, mode: r.mode, mvp: o.mvp === me, medals, lessons: profile.ui.lessons, recent });
  if (c) { profile.ui.coach = remember(recent, c); profile.commit(); } return c;
}
export const NEWS: Record<string, string> = { story: 'news', coins: 'coin', xp: 'star', level: 'star', unlock: 'star', title: 'crown', achievement: 'medal', challenge: 'calendar', mate: 'people', rival: 'burst', table: 'chart', goal: 'target', sponsor: 'bag', contract: 'pencil', cup: 'cup', record: 'chart', info: 'info', bad: 'warn' };
