import { rankNews } from './ranked';
import { h, put } from '../dom';
import { icon } from '../icons';
import { onNudge } from '../nav';
import { homeInfo } from './info';
import { logo } from './title';
import type { Screen, ScreenFactory } from '../ui';

export const home: ScreenFactory = (ui): Screen => {
  const info = homeInfo(ui);
  const big: [string, string, string][] = ([['career', 'Career', info.career], ['quick', 'Quick match', 'Pick the size, the bots and the arena, then play.'], ['ranked', 'Ranked', info.ranked], ['friends', 'Play with friends', 'Share a short code. Bots fill any empty places.'], ['training', 'Training', 'Free play, tutorials and drills with medals.']] as [string, string, string][]).filter((x) => ui.has(x[0]));
  const small: [string, string, string, string, (string | number | null)?][] = ([
    ['games', 'Game modes', 'dice', 'Seven ways to play: hoops, ice puck, demolition and more.'], ['trials', 'Time trials', 'clock', 'Eight ring courses against the clock, and against ghosts.'], ['endless', 'Endless', 'loop', 'How long can you keep winning?'], ['cups', 'Cups', 'cup', 'Short knockout cups with a prize at the end.'], ['challenges', 'Challenges', 'calendar', 'New goals every day and every week.', info.challenges], ['garage', 'Garage', 'car', 'Your car, your colours, your trail.'],
    ['shop', 'Shop', 'cart', 'Spend coins. Never real money.'], ['awards', 'Awards', 'medal', 'Achievements, records and statistics.'], ['replays', 'Replays', 'film', 'Watch your saved clips.'], ['settings', 'Settings', 'gear', 'Keys, camera, picture and sound.'],
  ] as [string, string, string, string, (string | number | null)?][]).filter((x) => ui.has(x[0]));
  const blurb = h('p.hm-b');
  const list = h('nav.hm-l', { 'data-group': '' }, big.map(([id, t, b], i) => h('button.hm-i', { 'data-k': id, 'data-first': i === 0, onclick: () => ui.go(id), onfocus: () => { blurb.textContent = b; } }, h('span', null, t))));
  const grid = h('nav.hm-g', { 'data-group': '' }, small.map(([id, t, ic, b, badge]) => h('button.hm-s', { 'data-k': id, onclick: () => ui.go(id), onfocus: () => { blurb.textContent = b; } }, icon(ic), h('span', null, t), badge ? h('em.badge', null, badge) : null)));
  const side = h('aside.hm-r', { 'data-group': '' }); put(side, info.cards);
  const el = h('div.page.home', null, h('header.top', null, logo(), h('div.sp'), ui.badge()), h('div.main', null, h('div.hm-c', null, list, blurb, grid), side), ui.foot(undefined, 'Title screen'));
  for (const x of side.querySelectorAll('button')) onNudge(x, () => false);
  return { el, scrim: 'side', shown: () => rankNews(ui, 'home'), onBack: () => { ui.go('title', undefined, { reset: true }); return true; } };
};
