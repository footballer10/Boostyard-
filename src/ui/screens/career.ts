import { applyResult, ATTR_NAMES, ATTRS, careerView, chemWord, chooseActivity, chooseEvent, DIVISIONS, finishDrill, market, matchSetup, moodWord, nextStep, overall, pendingScene, readCard, refund, releaseMate, ROSTER_MAX, setLineup, signMate, startPrestige, storyList, STYLE_NAMES, toMatchRequest, toMatchResult } from '../../career/index';
import type { Activity, Fixture, Mate, MatchSetup, News, Step } from '../../career/index';
import { bar, btn, chip, coins, crest, stars, tabs } from '../controls';
import { h, plural, put } from '../dom';
import { icon } from '../icons';
import { profile } from '../profile';
import { playScene } from '../sceneview';
import type { Screen, ScreenFactory, UI } from '../ui';
import { arenaName, MODES, poster } from './common';
import { NEWS } from './results';
import { DRILLS, medalFor } from './training';

const wide = (p: SVGSVGElement) => { p.setAttribute('preserveAspectRatio', 'xMidYMid slice'); return p; };
export const newsList = (l: News[]) => h('div.rs-n', null, l.map((n) => h('div.nw', { class: n.item ? 'item' : n.good ? 'g' : 'b', 'data-r': n.item?.rarity }, icon(n.item ? 'star' : NEWS[n.kind] || 'news'), h('div', null, h('b', null, n.title), n.text && h('span', null, n.text)))));
export async function tell(ui: UI, text: string, news: News[]) {
  if (news.length === 1 && news[0].title === text && news[0].text && !news[0].item) { ui.toast(text, { kind: 'good', sub: news[0].text }); return; }      // nothing more to say than one line
  if (!news.length) { ui.toast(text, { kind: 'good' }); return; } if (news.some((n) => n.item)) ui.sound('unlock');
  await ui.dialog({ title: text.length < 34 ? text : 'What happened', text: text.length < 34 ? undefined : text, body: newsList(news.slice(0, 5)), buttons: [{ id: 'ok', label: 'Carry on', kind: 'primary' }] });
}
// Plays a prepared match, counts it, shows the result, then returns to `back`.
export async function playSetup(ui: UI, setup: MatchSetup, back: string, arg?: unknown) {
  const r = toMatchRequest(setup, { name: profile.name, look: profile.look, title: profile.titleName }); r.music = true;
  let o; try { o = await ui.play(r); } catch (e) { console.error(e); ui.toast('The match could not start.', { kind: 'bad' }); ui.home(); return; }
  const b = profile.level(), report = applyResult(profile.save, setup, toMatchResult(o)); profile.commit(); profile.flush();
  ui.home(); ui.go(back, arg); ui.go('results', { request: r, outcome: o, report, reward: { level: b.level, k: b.k }, again: null, next: () => ui.back() });
}
// The page before a match: who, where, what is at stake.
export function briefing(s: MatchSetup, play: () => void, extra?: Node | null) {
  const b = s.briefing, t = s.team, mode = s.mode !== 'soccar' && MODES.find((m) => m.id === s.mode);
  const notes: [string, string, string | undefined, string | undefined][] = [['twist', 'burst', b.twistText, s.twist?.name], ['contract', 'pencil', b.contractText, 'Contract'], ['sponsor', 'bag', b.sponsorText, 'Sponsor']];
  const people = (n: string, l: MatchSetup['opponents']) => l.length > 0 && h('div.slab.pad', null, h('h3', null, n), l.map((m) => h('div.of', null, h('span', null, m.name, m.captain && h('span.mvp', null, 'Captain')), h('small', null, STYLE_NAMES[m.style]))));
  return h('div.bf', null, h('div.bf-l', null, wide(poster(s.arena, 'bf-p')), h('div.bf-t', null, crest(t.short, s.colors.them, true), h('div', null, h('small', null, b.kicker), h('h2', null, t.name), h('p', null, `"${b.opponent.motto}"`))),
    h('div.bf-b', null, h('div.bf-k', null, stars(b.opponent.stars), chip(STYLE_NAMES[t.style]), chip(`${s.size} against ${s.size}`), chip(arenaName(s.arena)), chip(`${s.minutes} minutes`), mode && chip(mode.name, 'sun', mode.icon)), h('p', null, b.intro), h('p.bf-tip', null, icon('info'), h('span', null, b.tip)), b.opponent.record && h('p.note', null, b.opponent.record), b.quote && h('blockquote', null, h('p', null, b.quote.text), h('cite', null, b.quote.who)))),
    h('div.bf-r', null, h('div.scroll', null, notes.map(([k, ic, text, n]) => text && h(`div.nw.${k}`, null, icon(ic), h('div', null, h('b', null, n), h('span', null, n && text.startsWith(`${n}: `) ? text.slice(n.length + 2) : text)))),
      h('div.slab.pad', null, h('h3', null, 'Match goals'), s.goals.map((g) => h('div.of', null, h('span', null, g.text), h('small', null, `+${g.xp} XP`), coins(g.coins)))), people('Your side', s.teammates), people('Their side', s.opponents)),
      h('div.btns', null, btn('Play', play, { kind: 'primary', icon: 'play', first: true, cls: 'go' }), extra)));
}
const ACT: Record<string, string> = { train: 'dumbbell', drill: 'target', sponsor: 'bag', friendly: 'cup', contract: 'pencil', scout: 'search', rest: 'moon', fans: 'heart', skip: 'right' };

export const career: ScreenFactory = (ui, a?: { tab?: string }): Screen => {
  const s = profile.save, body = h('div.cr'); let v = careerView(s);
  const T = tabs([{ id: 'next', name: 'Next up', icon: 'play' }, { id: 'table', name: 'Table', icon: 'chart' }, { id: 'team', name: 'Team', icon: 'people' }, { id: 'map', name: 'Road to the top', icon: 'map' }, { id: 'story', name: 'Story', icon: 'film' }], a?.tab || profile.ui.tab.career || 'next', (id) => { profile.ui.tab.career = id; draw(); ui.keepFocus('.cr [data-first]'); });
  const kick = () => `${v.division.name}${v.prestige ? `, encore ${v.prestige}` : ''}. ${v.phaseText}`, kicker = h('span.kick', null, kick());
  const after = () => { profile.commit(); ui.refresh(); };
  const drawNext = (st: Step): Node => {
    if (st.kind === 'story') { const c = st.card; return h('div.sy', null, poster(c.arena || v.division.arena, 'sy-p'), h('div.sy-t', null, h('small', null, c.who), h('h2', null, c.title), h('p', null, c.text), h('div.btns', null, btn('Carry on', () => { readCard(s); after(); }, { kind: 'primary', icon: 'right', first: true })))); }
    if (st.kind === 'event') {
      const e = st.event, m = s.roster.find((x) => x.id === s.career.eventMate);
      const take = async (id: string) => { const r = chooseEvent(s, id); if (!r.ok) { ui.toast(r.text, { kind: 'bad' }); return; } profile.commit(); await tell(ui, r.text, r.news); after(); };
      return h('div.ev', null, h('div.ev-t', null, h('small', null, m ? m.name : 'Something came up'), h('h2', null, e.title), h('p', null, e.text)), h('div.ev-o', { 'data-group': '' }, e.options.map((o, i) => h('button.opt', { 'data-first': i === 0, 'aria-disabled': (o.cost || 0) > s.coins ? 'true' : undefined, onclick: () => void take(o.id) }, h('b', null, o.label), h('span', null, o.hint), o.cost ? coins(o.cost) : null))));
    }
    if (st.kind === 'drill') {
      const l = DRILLS.filter((d) => d.group.toLowerCase().slice(0, 4) === st.skill.slice(0, 4) && d.level <= 2 + v.index / 2), pool = l.length ? l : DRILLS, d = pool[s.career.steps % Math.max(1, pool.length)];
      const end = async (m: 0 | 1 | 2 | 3) => { const n = finishDrill(s, m); profile.commit(); ui.home(); ui.go('career'); if (n.length) await tell(ui, m === 3 ? 'Gold medal!' : m === 2 ? 'Silver medal!' : 'Bronze medal!', n); };
      return h('div.ev', null, h('div.ev-t', null, h('small', null, 'Practice before the match'), h('h2', null, d?.name || 'Practice'), h('p', null, d?.blurb || ''), d?.medals && h('p.note', null, `Bronze ${d.medals[0]}, silver ${d.medals[1]}, gold ${d.medals[2]}, out of ${d.attempts || 10}. Silver or better means more XP in the next match.`)), h('div.btns', null, d && btn('Start the drill', () => void medalFor(ui, d.id).then(end), { kind: 'primary', icon: 'target', first: true }), btn('Skip it', () => void end(0), { icon: 'right' })));
    }
    if (st.kind === 'activity') return h('div.ac', null, h('div', null, h('h2', null, 'Before the match'), h('p.note', null, 'You have time for one thing.'), h('div.ac-g', { 'data-group': '' }, st.activities.map((x, i) => h('button.act', { 'data-first': i === 0, 'aria-disabled': x.affordable ? undefined : 'true', class: x.kind, onclick: () => void doAct(x) }, icon(ACT[x.kind] || 'star'), h('span.act-t', null, h('b', null, x.title), h('span', null, x.text), x.kind !== 'skip' && h('small', null, x.reward)), x.cost ? coins(x.cost) : null)))), nextCard(st.next));
    if (st.kind === 'match') return briefing(st.setup, () => void playSetup(ui, st.setup, 'career'));
    return h('div.sy', null, poster('orbital', 'sy-p'), h('div.sy-t', null, h('small', null, 'World champions'), h('h2', null, 'You did it'), h('p', null, 'All eight pieces of the Grand Kettle are back at the Boostyard. Endless mode is open, the special cups are waiting, and the league would love an encore against stronger teams.'), h('div.btns', { 'data-group': '' }, btn('Endless', () => ui.go('endless'), { kind: 'primary', icon: 'loop', first: true }), btn('Cups', () => ui.go('cups'), { icon: 'cup' }), btn('Start an encore', async () => { if (await ui.confirm('Start an encore?', 'The career begins again with stronger teams and more twists. You keep your cars, coins, level and team.', 'Start')) { startPrestige(s); after(); } }, { icon: 'refresh' }))));
  };
  const nextCard = (n: MatchSetup) => h('aside.nx.slab.hi', null, poster(n.arena), h('div', null, h('small', null, n.briefing.kicker), h('div.nx-o', null, crest(n.team.short, n.colors.them), h('b', null, n.team.name)), stars(n.briefing.opponent.stars), h('p', null, n.briefing.tip), n.twist && chip(n.twist.name, 'sun', 'burst'), v.buffs.map((b) => h('p.bfx', null, h('b', null, b.title), ' ', b.text)), v.sponsor && h('p.bfx', null, h('b', null, v.sponsor.name), ` ${v.sponsor.progress} of ${v.sponsor.target}, ${plural(v.sponsor.matchesLeft, 'match', 'matches')} left`)));
  const doAct = async (x: Activity) => {
    let mate: string | undefined; if (!x.affordable) { ui.toast(`You need ${x.cost - s.coins} more coins.`, { kind: 'bad' }); return; }
    if (x.needsMate) { const r = await ui.dialog({ title: 'Who trains?', text: x.reward, buttons: s.roster.map((m) => ({ id: m.id, label: `${m.name}${x.attr ? `, ${ATTR_NAMES[x.attr].toLowerCase()} ${m.attrs[x.attr]}` : ''}` })), cls: 'pick' }); if (!r) return; mate = r; }
    const r = chooseActivity(s, x.id, { mate }); if (!r.ok) { ui.toast(r.text, { kind: 'bad' }); return; } profile.commit(); if (x.kind !== 'skip') await tell(ui, r.text, r.news); after();
  };
  const drawTable = () => h('div.tb', null, h('div.scroll', null, h('table.t', null, h('thead', null, h('tr', null, ['', 'Team', 'Played', 'Won', 'Lost', 'Goals +/-', 'Points', 'Lately'].map((x, i) => h(i === 1 ? 'th.l' : 'th', null, x)))), h('tbody', null, v.table.map((r) => h('tr', { class: `${r.me ? 'on' : ''} ${r.pos === 4 ? 'cut' : ''}` }, h('td', null, r.pos), h('td.l', null, h('span.tm', null, crest(r.short, r.colors), r.name)), h('td', null, r.p), h('td', null, r.w + r.otw), h('td', null, r.l + r.otl), h('td', null, `${r.gd > 0 ? '+' : ''}${r.gd}`), h('td', null, h('b', null, r.pts)), h('td', null, h('span.fm', null, [...r.form].slice(-5).map((f) => h('i', { class: /w/i.test(f) ? 'w' : 'x' })))))))), h('p.note.foc', { tabIndex: 0, 'data-first': true }, 'A win is 3 points. After overtime the winner gets 2 and the loser 1. The top four go to the playoffs. Win those and you meet the boss team.')),
    h('div.scroll', null, h('h3.h3', null, 'Your matches'), v.fixtures.map((f) => h('div.fx', { class: f.next ? 'now' : '' }, h('small', null, f.round), crest(f.team.short, f.team.colors), h('b', null, f.team.name, f.nemesis && h('span.mvp', null, 'Rival')), h('span', { class: f.won === null ? '' : f.won ? 'good' : 'bad' }, f.score || (f.next ? 'Next' : `${f.size}v${f.size}`)))), h('div.fx.boss', null, icon('crown'), crest(v.boss.team.short, v.boss.team.colors), h('b', null, v.boss.team.name), h('span', null, 'Boss')), h('p.note', null, v.boss.tip)));
  const drawTeam = (): Node => {
    const side = h('aside.slab.hi.pad.mt'), mk = market(s), attrs = (m: Mate) => ATTRS.map((k) => h('div.at', null, h('span', null, ATTR_NAMES[k]), bar(m.attrs[k] / 100, m.attrs[k] >= 70 ? 'good' : ''), h('b', null, m.attrs[k])));
    const show = (m: Mate, price?: number) => put(side, h('div.mt-h', null, h('b.ov', null, overall(m.attrs)), h('div', null, h('h2', null, m.name), h('small', null, `${STYLE_NAMES[m.style]}. ${m.personality}`))), h('p', null, m.bio), attrs(m), h('p.note', null, price === undefined ? `Mood: ${moodWord(m.mood).toLowerCase()}. Chemistry: ${chemWord(m.chemistry).toLowerCase()}. ${plural(m.matches, 'match', 'matches')}, ${plural(m.goals, 'goal')}.` : `Could reach ${m.potential} with training.`));
    const pick = async (x: Mate) => {
      const i = s.lineup.indexOf(x.id), r = await ui.dialog({ title: x.name, text: i === 0 ? 'First choice: plays in every team match.' : i === 1 ? 'Second choice: plays in three-a-side.' : 'On the bench.', buttons: [...(i !== 0 ? [{ id: '0', label: 'Make first choice', kind: 'primary' as const }] : []), ...(i !== 1 ? [{ id: '1', label: 'Make second choice' }] : []), { id: 'out', label: `Let go${refund(x) ? ` for ${refund(x)} coins` : ''}`, kind: 'danger' as const }], cls: 'pick' });
      if (r === '0' || r === '1') { const l = s.lineup.filter((y) => y !== x.id); l.splice(+r, 0, x.id); setLineup(s, l); after(); } else if (r === 'out' && (await ui.confirm(`Let ${x.name} go?`, 'You may be able to sign them again later.', 'Let go', true))) { const q = releaseMate(s, x.id); ui.toast(q.text, { kind: q.ok ? 'info' : 'bad' }); after(); }
    };
    const sign = async (id: string, name: string, price: number) => { if (s.roster.length >= ROSTER_MAX) { ui.toast('Your team is full.', { kind: 'bad', sub: 'Let somebody go first: choose them under Your team.' }); return; } if (price > s.coins) { ui.toast(`You need ${(price - s.coins).toLocaleString('en-GB')} more coins.`, { kind: 'bad', icon: 'coin' }); return; } if (!(await ui.confirm(`Sign ${name}?`, `${price.toLocaleString('en-GB')} coins. You have ${s.coins.toLocaleString('en-GB')}.`, 'Sign'))) return; const r = signMate(s, id); ui.sound(r.ok ? 'buy' : 'error'); ui.toast(r.text, { kind: r.ok ? 'good' : 'bad' }); if (r.ok) after(); };
    const el = h('div.tm-g', null, h('div.scroll', null, h('h3.h3', null, 'Your team', h('small', null, `${s.roster.length} of ${ROSTER_MAX}`)), s.roster.length ? h('div.tiles', { 'data-group': '' }, s.roster.map((m, i) => h('button.tile.mate', { 'data-k': `m${m.id}`, 'data-first': i === 0, onfocus: () => show(m), onclick: () => void pick(m) }, h('b.ov', null, overall(m.attrs)), h('span', null, h('b', null, m.name), h('small', null, STYLE_NAMES[m.style])), h('em', null, ['First', 'Second'][s.lineup.indexOf(m.id)] || '')))) : h('p.note', null, 'Nobody yet. Someone will turn up soon.'),
      h('h3.h3', null, 'Looking for a team'), h('div.tiles', { 'data-group': '' }, mk.map((e, i) => h('button.tile.mate', { 'data-k': `s${e.mate.id}`, 'data-first': !s.roster.length && i === 0, class: e.affordable ? '' : 'poor', onfocus: () => show(e.mate, e.price), onclick: () => void sign(e.mate.id, e.mate.name, e.price) }, h('b.ov', null, e.overall), h('span', null, h('b', null, e.mate.name), h('small', null, STYLE_NAMES[e.mate.style])), coins(e.price))))), side);
    if (s.roster[0]) show(s.roster[0]); else if (mk[0]) show(mk[0].mate, mk[0].price); return el;
  };
  const drawMap = () => {
    const side = h('div.mp-s'), show = (i: number) => { const d = DIVISIONS[i], m = v.medals[i], far = m.state === 'ahead' && i > v.index + 1; put(side, h('h2', null, far ? 'Still far away' : d.name), h('p', null, far ? 'Win the divisions before this one first.' : d.tagline), h('p.note', null, `${arenaName(d.arena)}. ${m.state === 'done' ? `You won ${m.piece} of the Grand Kettle here.` : `The boss team holds ${m.piece} of the Grand Kettle.`}`)); }; show(v.index);
    return h('div.mp', null, h('div.mp-r', { 'data-group': '' }, v.medals.map((m, i) => h('button.dv', { class: m.state, 'data-first': i === v.index, onfocus: () => show(i), onclick: () => { if (i === v.index) T.go('next'); } }, poster(m.arena), h('b', null, i + 1), h('span', null, m.short), m.state === 'done' ? h(`span.md.m${Math.max(0, ['none', 'bronze', 'silver', 'gold'].indexOf(m.medal))}`, null, icon('medal')) : m.state === 'ahead' ? icon('lock') : h('em', null, 'You are here')))),
      h('div.mp-f', null, side, h('div.slab.pad', null, h('h3', null, 'The Grand Kettle'), h('div.pcs', null, Array.from({ length: 8 }, (_, i) => h('i', { class: i < v.pieces ? 'on' : '' }))), h('p.note', null, `${v.pieces} of 8 pieces found. ${v.pieces >= 8 ? 'The Kettle is whole again.' : v.goldPossible ? 'A gold medal is still possible in this division: do not lose a playoff match.' : 'You slipped once in the playoffs, so gold is gone for this division.'}`))));
  };
  const drawStory = () => h('div.scroll.sty', null, h('div.sty-g', { 'data-group': '' }, storyList(s).map((x, i) => h('button.sty-b', { 'data-k': `sc-${x.id}`, 'data-first': i === 0, class: x.open ? '' : 'shut', onclick: () => { if (x.open) void playScene(ui, x.id, true); else ui.toast('Keep playing the career to see this one.', { icon: 'lock' }); } }, wide(poster(x.arena)), h('span', null, h('small', null, x.kicker), h('b', null, x.open ? x.title : 'Not yet'))))));
  const draw = () => { v = careerView(s); kicker.textContent = kick(); put(body, T.id === 'next' ? drawNext(nextStep(s)) : T.id === 'table' ? drawTable() : T.id === 'team' ? drawTeam() : T.id === 'story' ? drawStory() : drawMap()); };
  draw(); const el = ui.frame('Career', body, { tabs: T }); el.querySelector('.top > div')!.prepend(kicker);
  return { el, tabs: T, music: 'career', shown: () => { setTimeout(() => { const id = ui.current === 'career' && el.isConnected ? pendingScene(s) : null; if (id) void playScene(ui, id); }); } };
};
// One page for any single match outside the league: cups, endless.
export function fixtureScreen(ui: UI, title: string, f: Fixture, back: string, extra?: Node | null): Screen { const m = matchSetup(profile.save, f); return { el: ui.frame(title, h('div.cr.full', null, briefing(m, () => void playSetup(ui, m, back), extra)), { kick: f.label }), music: 'career' }; }
