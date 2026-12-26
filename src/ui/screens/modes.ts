import { sendScore, topScores } from '../../net/scores';
import { achievements, buy, challenges, chooseEndless, cupFixture, cupList, dailyFixture, dateKey, endEndless, endlessChoices, endlessFixture, endlessOpen, enterCup, leaveCup, levelTrack, matchSetup, RARITY_NAMES, rivalList, shop as shopList, startEndless, statsView, TIER_NAMES } from '../../career/index';
import { dailyShot } from '../../training/daily';
import type { StatBucket } from '../../career/index';
import { bar, btn, chip, coins, crest, empty, tabs } from '../controls';
import { h, num, plural, put } from '../dom';
import { icon } from '../icons';
import { profile } from '../profile';
import type { Screen, ScreenFactory } from '../ui';
import { fixtureScreen, playSetup } from './career';
import { MODES, poster } from './common';
import { shotLine } from './shot';

export const cups: ScreenFactory = (ui): Screen => {
  const s = profile.save, f = cupFixture(s), list = cupList(s);
  if (f) return fixtureScreen(ui, list.find((x) => x.active)?.name || 'Cup', f, 'cups', btn('Leave the cup', async () => { if (await ui.confirm('Leave this cup?', 'You do not get the entry fee back.', 'Leave', true)) { leaveCup(s); profile.commit(); ui.refresh(); } }, { icon: 'door', kind: 'danger' }));
  const side = h('aside.slab.hi.pad.mt'), show = (c: (typeof list)[number]) => { const it = Array.isArray(c.item) ? c.item[0] : c.item; put(side, h('h2', null, c.name), h('p', null, c.text), h('div.bf-k', null, chip(`${c.size} against ${c.size}`), chip('Three wins'), c.mode && chip(MODES.find((m) => m.id === c.mode)!.name)), h('p', null, 'Prize: ', coins(c.prizeCoins), it && ` and ${it.name}`), h('p.note', null, c.open ? (c.wins ? `You have won it ${plural(c.wins, 'time')}.` : 'You have not won this one yet.') : c.needs)); };
  const enter = async (c: (typeof list)[number]) => { if (!c.open) { ui.toast(c.needs, { kind: 'bad', icon: 'lock' }); return; } if (!(await ui.confirm(c.name, `The entry fee is ${c.fee} coins. Lose once and you are out.`, 'Enter'))) return; const r = enterCup(s, c.id); ui.toast(r.text, { kind: r.ok ? 'good' : 'bad' }); if (r.ok) { profile.commit(); ui.sound('buy'); ui.refresh(); } };
  show(list[0]);
  return { el: ui.frame('Cups', h('div.tm-g.full', null, h('div.scroll', null, h('div.cups', { 'data-group': '' }, list.map((c, i) => h('button.cup', { 'data-first': i === 0, 'data-k': c.id, class: c.open ? '' : 'shut', onfocus: () => show(c), onclick: () => void enter(c) }, poster(c.arena), h('b', null, c.name), h('span', null, c.open ? ['Entry ', coins(c.fee)] : [icon('lock'), c.needs]), c.wins ? h('span.md.m3', null, icon('cup')) : null)))), side)) };
};
export const endless: ScreenFactory = (ui): Screen => {
  const s = profile.save, run = s.endless.run, lives = () => h('span.lives', { 'aria-label': `${run?.hearts || 0} lives` }, [0, 1, 2].map((i) => icon('heart', i < (run?.hearts || 0) ? 'on' : '')));
  const stop = btn('Stop and take the coins', async () => { if (await ui.confirm('End this run?', `You get ${run?.coins || 0} coins.`, 'End it')) { endEndless(s); profile.commit(); ui.sound('buy'); ui.refresh(); } }, { icon: 'door' });
  if (!endlessOpen(s)) return { el: ui.frame('Endless', empty('lock', 'Win the career first', 'Endless mode opens when you are world champion. Three lives, stronger opponents every time, and a new rule every third match.', btn('Go to the career', () => ui.go('career'), { kind: 'primary', icon: 'trophy', first: true }))) };
  if (!run) return { el: ui.frame('Endless', h('div.en', null, h('h2', null, 'Three lives. No finish line.'), h('p', null, 'Every win makes the next team stronger. Every third stage you choose what changes.'), h('div.big3', null, ([[s.endless.best, 'Best stage'], [s.endless.bestStreak, 'Longest streak'], [s.endless.runs, 'Runs']] as [number, string][]).map(([n, t]) => h('div', null, h('b', null, n), h('span', null, t)))), h('div.btns', null, btn('Start a run', () => { startEndless(s); profile.commit(); ui.refresh(); }, { kind: 'primary', icon: 'play', first: true })), boardList('endless', s.endless.best, 'Furthest runs'))) };
  if (run.choosing) return { el: ui.frame('Endless', h('div.en', null, h('h2', null, 'Pick what comes next'), h('p', null, `Stage ${run.stage + 1}  `, lives(), '  ', coins(run.coins)), h('div.ev-o', { 'data-group': '' }, endlessChoices(s).map((c, i) => h('button.opt', { 'data-first': i === 0, onclick: () => { chooseEndless(s, c.id); profile.commit(); ui.refresh(); } }, h('b', null, c.title), h('span', null, c.text)))), h('div.btns', null, stop))) };
  const x = fixtureScreen(ui, 'Endless', endlessFixture(s)!, 'endless', stop); x.el.querySelector('.top .sp')!.after(h('div.tr-c', null, h('span', null, lives(), coins(run.coins)))); return x;
};
// Online top ten. Stays empty and hidden when there is no connection.
export function boardList(board: string, mine: number, title: string): HTMLElement {
  const box = h('div.board', { style: { display: 'none' } }); if (mine > 0) sendScore(board, profile.save.name, mine);
  setTimeout(() => void topScores(board).then((r) => { if (!r?.length) return; box.style.display = ''; put(box, h('h3.h3', null, title), h('ol', { style: { margin: '6px 0 0', paddingLeft: '1.6em', lineHeight: '1.6' } }, r.slice(0, 10).map((q) => h('li', null, h('b', null, q.name), ` ${num(q.score)}`)))); }), mine > 0 ? 700 : 0);
  return box;
}
const left = (n: number) => { const x = Math.max(0, n > 1e11 ? n - Date.now() : n) / 36e5; return x > 48 ? plural(Math.floor(x / 24), 'day') : plural(Math.max(1, Math.round(x)), 'hour'); };
export const challengesScreen: ScreenFactory = (ui): Screen => {
  const s = profile.save, c = challenges(s), m = matchSetup(s, dailyFixture()), today = s.dailyMatch.key === dateKey(); profile.commit();
  const block = (t: string, end: string, l: typeof c.daily) => h('section', null, h('h3.h3', null, t, h('small', null, `New ones in ${end}`)), l.map((x) => h('div.ch', { class: x.done ? 'done' : '' }, h('span.box', null, x.done && icon('check')), h('div', null, h('b', null, x.text), bar(x.progress / x.target, x.done ? 'good' : '')), h('span', null, x.done ? 'Done' : `${num(Math.min(x.progress, x.target))} of ${num(x.target)}`), coins(x.coins))));
  return { el: ui.frame('Challenges', h('div.cg', null, h('div.scroll', null, block('Today', left(c.dayEnds), c.daily), block('This week', left(c.weekEnds), c.weekly)), h('div.dm-c.scroll', null, h('aside.slab.hi.dm', null, poster(m.arena), h('div', null, h('small', null, 'Match of the day'), h('h2', null, m.team.name), h('p', null, m.twist ? `${m.twist.name}. ${m.twist.text}` : m.briefing.intro), h('p.note', null, `The same match for everyone, once a day for the full reward.${today && s.dailyMatch.best ? ` Your best score today is ${num(s.dailyMatch.best)}.` : ''}`), h('div.btns', null, btn(today && s.dailyMatch.done ? 'Play again' : 'Play', () => void playSetup(ui, m, 'challenges'), { kind: 'primary', icon: 'play', first: true })), h('p', null, `Days in a row: ${c.streak}`), boardList(`daily:${dateKey()}`, today ? s.dailyMatch.best : 0, 'Top scores today'))), h('button.opt.sd-b', { 'data-k': 'shot', onclick: () => ui.go('shot') }, h('b', null, icon('target'), 'Shot of the day'), h('span', null, `${dailyShot().name}. ${shotLine()}`)))) ) };
};
const SERVICE: Record<string, string> = { party: 'heart', coach: 'whistle', posters: 'flag', scout: 'search' }, KIND: Record<string, string> = { body: 'car', paint: 'paint', accent: 'pencil', wheels: 'wheel', trail: 'trail', explosion: 'burst', decal: 'decal', plate: 'plate', topper: 'topper' };
export const shop: ScreenFactory = (ui): Screen => {
  const s = profile.save, l = shopList(s);
  const take = async (e: (typeof l)[number]) => {
    if (e.sold) { ui.toast('You already bought this today.'); return; } if (!e.affordable) { ui.toast(`You need ${num(e.price - s.coins)} more coins.`, { kind: 'bad', icon: 'coin' }); return; }
    if (!(await ui.confirm(`Buy ${e.name}?`, `${num(e.price)} coins. You have ${num(s.coins)}.`, 'Buy'))) return; const r = buy(s, e.id); if (!r.ok) { ui.toast(r.text, { kind: 'bad' }); return; } profile.commit(); ui.sound('buy');
    if (r.item) { const it = r.item, q = await ui.dialog({ title: r.text, buttons: [{ id: 'on', label: 'Put it on', kind: 'primary', icon: 'check' }, { id: 'ok', label: 'Later' }] }); if (q === 'on') { profile.look = { ...profile.look, [it.kind]: it.id }; ui.toast('It is on your car', { kind: 'good' }); } } else ui.toast(r.text, { kind: 'good' }); ui.refresh();
  };
  return { el: ui.frame('Shop', h('div.scroll.sh', null, h('p.note', null, 'New things every day. Coins come from matches, goals and challenges, never from real money.'), h('div.sh-g', { 'data-group': '' }, l.map((e, i) => h('button.shp', { 'data-first': i === 0, 'data-k': e.id, 'data-r': e.item?.rarity, class: e.sold ? 'sold' : '', onclick: () => void take(e) }, h('div.shp-i', null, icon(e.item ? KIND[e.item.kind] : SERVICE[e.id] || 'star')), h('small', null, e.item ? RARITY_NAMES[e.item.rarity] : 'Service'), h('b', null, e.name), h('span', null, e.text || e.item?.blurb || ''), h('div.shp-p', null, e.sold ? 'Sold' : coins(e.price), e.fullPrice > e.price && !e.sold && h('s', null, num(e.fullPrice)))))))) };
};
const BUCKETS: [StatBucket, string][] = [['all', 'Everything'], ['career', 'Career'], ['quick', 'Quick match'], ['cup', 'Cups'], ['endless', 'Endless'], ['online', 'With friends'], ['s1', '1 against 1'], ['s2', '2 against 2'], ['s3', '3 against 3']];
export const awards: ScreenFactory = (ui, a?: { tab?: string }): Screen => {
  const s = profile.save, body = h('div.aws'); let bucket: StatBucket = 'all';
  const T = tabs([{ id: 'ach', name: 'Achievements', icon: 'medal' }, { id: 'stats', name: 'Statistics', icon: 'chart' }, { id: 'level', name: 'Level rewards', icon: 'star' }, { id: 'rivals', name: 'Rivals', icon: 'burst' }], a?.tab || 'ach', () => { draw(); ui.keepFocus('.aws [data-first]'); });
  const draw = () => {
    if (T.id === 'ach') {
      const l = achievements(s).sort((x, y) => Number(x.done) - Number(y.done) || y.value / y.target - x.value / x.target), got = l.reduce((n, x) => n + x.tier, 0), all = l.reduce((n, x) => n + x.tiers, 0);
      put(body, h('p.aw-c', null, `${got} of ${all} won`, bar(got / all)), h('div.scroll', null, h('div.tiles.ach', { 'data-group': '' }, l.map((x, i) => h('div.tile', { tabIndex: 0, 'data-first': i === 0 }, h('b', null, x.name), h('span.md', { class: `m${Math.min(3, x.tier)}` }, icon('medal')), h('span', null, x.text), h('div.ach-b', null, bar(x.value / x.target, x.done ? 'good' : ''), h('small', null, x.done ? 'Finished' : `${num(x.value)} of ${num(x.target)}, ${(TIER_NAMES[x.tiers === 1 ? 2 : x.tier] || 'gold').toLowerCase()}`)))))));
    } else if (T.id === 'stats') {
      const g = h('div.st-g'), fill = () => put(g, statsView(s, bucket).map((x) => h('div.slab.pad', { tabIndex: 0 }, h('h3', null, x.title), x.rows.map((r) => h('div.of', null, h('span', null, r.label), h('b', null, r.value)))))); fill();
      put(body, h('div.tabs.sub', { 'data-group': '' }, BUCKETS.map(([id, n]) => h('button.tab', { 'aria-selected': String(id === bucket), 'data-first': id === bucket, onclick: (e: Event) => { bucket = id; const me = (e.target as HTMLElement).closest('button')!; for (const b of me.parentElement!.children) b.setAttribute('aria-selected', String(b === me)); fill(); } }, n))), h('div.scroll', null, g));
    } else if (T.id === 'level') {
      const l = levelTrack(s), at = Math.max(0, l.findIndex((x) => !x.reached));
      put(body, h('div.scroll', null, h('div.lvl', { 'data-group': '' }, l.map((x, i) => h('div.lv-i', { tabIndex: 0, 'data-first': i === at, class: x.reached ? 'got' : i === at ? 'now' : '' }, h('b', null, x.level), coins(x.coins), x.items.map((it) => h('span.lv-t', { 'data-r': it.rarity }, it.name)), x.title && h('span.lv-t.tt', null, icon('crown'), x.title))))));
    } else {
      const l = rivalList(s);
      put(body, l.length ? h('div.scroll', null, h('table.t', null, h('thead', null, h('tr', null, ['Team', 'Won', 'Lost', 'Goals', 'Mood'].map((x, i) => h(i ? 'th' : 'th.l', null, x)))), h('tbody', null, l.map((r) => h('tr', null, h('td.l', null, h('span.tm', null, crest(r.team.short, r.team.colors), r.team.name)), h('td', null, r.w), h('td', null, r.l), h('td', null, `${r.gf}-${r.ga}`), h('td', null, r.grudge > 2 ? 'Wants revenge' : r.grudge > 0 ? 'Annoyed' : 'Calm')))))) : empty('burst', 'No rivals yet', 'Teams you meet in the career appear here. They remember every result.'));
    }
  };
  draw(); return { el: ui.frame('Awards', body, { tabs: T }), tabs: T };
};
