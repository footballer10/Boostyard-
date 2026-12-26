import { signature } from '../../content/chatter';
import { applyRanked, beginRanked, PLACE, RANKS, rankedSetup, rankOf, rankState, rankStep, rollSeason, seasonBest, seasonEnds, seasonName, seasonPrize, settleRanked, stepName, STYLE_NAMES, toMatchResult } from '../../career/index';
import type { RankChange, RankedSetup, Size } from '../../career/index';
import type { MatchRequest, PlayerSlot } from '../../game/api';
import '../css/ranked.css';
import { btn, tabs } from '../controls';
import { h, plural, put, wait } from '../dom';
import { icon } from '../icons';
import { profile } from '../profile';
import { rankBadge, rankColour, rankLadder, rankLight, rankTitle } from '../rankbadge';
import type { Screen, ScreenFactory, UI } from '../ui';
import { arenaName, mySlot, poster } from './common';

// Pays out an old season and counts a match that was closed half way. Safe to call often.
export function checkRanked() { const s = profile.save, was = s.ranked.season, live = s.ranked.live; if (live) settleRanked(s); rollSeason(s); if (live || was !== s.ranked.season) profile.commit(); }
// The season payout and other rank news, once, on whichever screen comes first.
export const rankNews = (ui: UI, on: string) => { setTimeout(() => { if (ui.current !== on || ui.inMatch) return; const n = profile.save.ranked.notes.splice(0); if (!n.length) return; profile.commit(); if (n.some((x) => x.good)) ui.sound('unlock'); void (async () => { for (const x of n) await ui.dialog({ title: x.title, text: x.text, buttons: [{ id: 'ok', label: 'Carry on', kind: 'primary' }] }); ui.refresh(); })(); }); };
const wide = (p: SVGSVGElement) => { p.setAttribute('preserveAspectRatio', 'xMidYMid slice'); return p; };
const roman = (n: number) => ['I', 'II', 'III'][n % 3];
function request(m: RankedSetup): MatchRequest {
  const st = rankStep(rankState(profile.save, m.size)), their = m.promo ? m.promo * 3 : st, slots: PlayerSlot[] = [mySlot(0, 0)]; slots[0].info.rank = st < 0 ? undefined : st;
  const add = (l: RankedSetup['opponents'], team: 0 | 1) => l.forEach((b, i) => slots.push({ info: { id: slots.length, team, name: b.name, look: { ...(b.captain ? signature(b.look, b.name) : b.look), paint: 'team' }, bot: true, me: false, title: STYLE_NAMES[b.style], rank: (team ? their : st) < 0 ? undefined : team ? their : st }, profile: { level: b.level, style: b.style, weakness: b.weakness, seed: (profile.save.seed + i * 7919 + team * 31 + m.id.length * 97 + rankState(profile.save, m.size).n) >>> 0 }, voice: b.captain, taunts: { greeting: [b.hi] } }));
  add(m.teammates, 0); add(m.opponents, 1);
  return { arena: m.arena, mode: 'soccar', minutes: m.minutes, slots, kind: 'ranked', music: true, teamNames: [m.size === 1 ? profile.name : 'Your team', m.size === 1 ? m.opponents[0].name : m.promo ? 'Gatekeepers' : 'Challengers'], title: m.promo ? `Promotion match: ${RANKS[m.promo].name}` : `Ranked ${m.size} against ${m.size}` };
}
export async function playRanked(ui: UI, size: Size) {
  checkRanked(); const s = profile.save, m = rankedSetup(s, size), r = request(m), b = profile.level(); beginRanked(s, m); profile.commit(); profile.flush();
  let o; try { o = await ui.play(r); } catch (e) { console.error(e); s.ranked.live = ''; profile.commit(); ui.toast('The match could not start.', { kind: 'bad' }); ui.home(); return; }
  const { report, change } = applyRanked(s, m, toMatchResult(o)); profile.commit(); profile.flush();
  const arg = { request: r, outcome: o, report, rank: change, reward: { level: b.level, k: b.k }, next: () => ui.back(), again: () => void playRanked(ui, size) };
  ui.home(); ui.go('ranked', { size });
  if (change && (change.move === 'rank' || change.move === 'placed')) ui.go('rankup', { change, then: () => ui.go('results', arg, { replace: true }) }); else ui.go('results', arg);
}
export const ranked: ScreenFactory = (ui, a?: { size?: Size }): Screen => {
  checkRanked(); const s = profile.save, body = h('div.rk');
  const T = tabs([1, 2, 3].map((n) => ({ id: String(n), name: `${n} against ${n}`, icon: n === 1 ? 'car' : 'people' })), String(a?.size || profile.ui.tab.ranked || 1), (id) => { profile.ui.tab.ranked = id; draw(); ui.keepFocus('.rk [data-first]'); });
  const draw = () => {
    const size = +T.id as Size, r = rankState(s, size), step = rankStep(r), m = rankedSetup(s, size), best = seasonBest(s), prize = seasonPrize(Math.max(0, best)), top = step >= 23;
    const into = step < 0 ? 0 : r.promo ? 100 : r.points - step * 100, days = Math.max(1, Math.ceil(seasonEnds() / 864e5));
    const goal = step < 0 ? `${plural(PLACE - r.placed, 'placement match', 'placement matches')} until you get your first rank.` : r.promo ? `Win one match and you are ${RANKS[m.promo].name}.` : top ? 'Nothing above you but the lid.' : step % 3 === 2 && step < 21 ? `${100 - into} ${100 - into === 1 ? 'point' : 'points'} to a promotion match for ${RANKS[rankOf(step) + 1].name}.` : `${100 - into} points to ${stepName(step + 1)}.`;
    put(body, h('div.rk-me', { style: { '--rk': rankColour(step), '--rl': rankLight(step) } }, h('div.rk-b', null, rankBadge(step)), h('div.rk-n', null, h('h2', null, step < 0 ? 'Placement' : RANKS[rankOf(step)].name, step >= 0 && h('em', null, roman(step))), h('p', null, step < 0 ? 'Five matches decide where you start.' : RANKS[rankOf(step)].text),
        step < 0 ? h('div.rk-pl', { 'aria-label': `${r.placed} of ${PLACE} played` }, Array.from({ length: PLACE }, (_, i) => h('i', { class: i < r.placed ? 'on' : '' }))) : h('span.bar', null, h('i', { style: { transform: `scaleX(${top ? 1 : into / 100})` } })), h('p.rk-g', null, step >= 0 && h('b', null, top ? `${r.points} points.` : `${into} of 100.`), ' ', goal)),
        h('div.rk-s', null, ([[r.w, 'Won'], [r.l, 'Lost'], [r.streak > 0 ? r.streak : 0, 'In a row']] as [number, string][]).map(([n, t]) => h('span', null, h('b', null, n), t)))),
      h('div.rk-nx.slab.hi', { class: m.promo ? 'promo' : '' }, h('div.rk-nh', null, wide(poster(m.arena)), h('div.rk-nt', null, h('small', null, m.promo ? 'Promotion match' : 'Next opponents'), h('h3', null, m.promo ? `The gate to ${RANKS[m.promo].name}` : `${arenaName(m.arena)}, ${m.minutes} minutes`))),
        h('div.rk-o', null, m.opponents.map((o) => h('div', null, h('b', null, o.name, m.promo > 0 && o.captain && h('span.mvp', null, icon('shield'), 'Gatekeeper')), h('small', null, STYLE_NAMES[o.style]), size < 3 && h('q', null, o.hi)))), size > 1 && h('p.rk-w', null, 'With you: ', h('b', null, m.teammates.map((t) => t.name).join(' and ')))),
      h('div.rk-f', null, h('div.btns', null, btn(m.promo ? 'Play for promotion' : 'Play', () => void playRanked(ui, size), { kind: 'primary', icon: 'play', first: true, cls: 'go' })), h('p.note', null, 'Leaving a ranked match counts as a loss.')),
      h('div.rk-ld', null, rankLadder(step), h('p.rk-se', null, h('b', null, `${seasonName(s.ranked.season)} season. `), `${plural(days, 'day')} left. `, best >= 0 ? `Your best is ${stepName(best)}: ${prize.coins.toLocaleString('en-GB')} coins, ${prize.rarity === 'epic' ? 'an' : 'a'} ${prize.rarity} item and a title when it ends.` : 'Your best rank decides the reward: coins, an item and a title.')));
  };
  draw();
  return { el: ui.frame('Ranked', body, { tabs: T }), tabs: T, music: 'menu', shown: () => rankNews(ui, 'ranked') };
};
// Full-screen moment for a new rank.
export const rankup: ScreenFactory = (ui, a: { change: RankChange; then(): void }): Screen => {
  const c = a.change, step = c.stepAfter, def = RANKS[rankOf(step)], first = c.move === 'placed'; let gone = false; const go = () => { if (gone) return; gone = true; a.then(); };
  // flakes of the new metal, thrown out when the badge lands
  const bits = Array.from({ length: 34 }, (_, i) => { const t = i * 2.4, q = 14 + ((i * 37) % 23); return h('i', { style: { background: [rankLight(step), rankColour(step), '#ffd12b', '#f5f7ff'][i % 4], '--x': `${Math.cos(t) * q * 1.5}rem`, '--y': `${Math.sin(t) * q}rem`, '--r': `${(i % 2 ? 1 : -1) * (200 + i * 23)}deg`, '--d': first ? '.35s' : '1.1s' } }); });
  const el = h('div.page.ru', { style: { '--rk': rankColour(step), '--rl': rankLight(step) } }, h('div.ru-band', { 'aria-hidden': 'true' }), h('div.ru-c', null, h('div.ru-b', null, !first && rankBadge(c.stepBefore, 'old'), h('i.ru-flash'), h('div.ru-x', { 'aria-hidden': 'true' }, bits), rankBadge(step, 'new')),
    h('div.ru-t', null, h('small', null, first ? 'Placement done. You are' : 'Promoted to'), h('h1', null, def.name, h('em', null, roman(step))), h('p', null, def.text), h('p.ru-o', null, `From here you face ${def.cast.slice(0, 3).map((x) => x[0]).join(', ')} and friends. ${first ? '' : 'They are better than the last lot.'}`), h('div.btns', null, btn('Carry on', go, { kind: 'primary', icon: 'right', first: true })))));
  return { el, scrim: 'full', music: 'menu', onBack: () => { go(); return true; }, shown: () => { void wait(first ? 250 : 900).then(() => { if (!gone) { ui.sound('levelup'); ui.sound('unlock'); } }); } };
};
