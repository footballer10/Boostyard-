import type { ModeId } from '../../game/types';
import { btn } from '../controls';
import { h, put } from '../dom';
import { icon, svg } from '../icons';
import { profile } from '../profile';
import type { Screen, ScreenFactory } from '../ui';
import { MODES } from './common';
import { loadQuick } from './quick';

// Every way to play, with a small picture and the rules in a few lines. Choosing one opens the quick match screen.
const car = (x: number, y: number, c: string, s = 1, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})"><path fill="${c}" d="M-17 2c0-5 3-7 8-8l5-6h11l7 6c4 1 5 3 5 8v3h-36z"/><path fill="#0c1030" d="M-7-6-3-10h4v4zM3-10h3l5 4H3z"/><circle cx="-9" cy="6" r="4.500" fill="#0c1030"/><circle cx="11" cy="6" r="4.500" fill="#0c1030"/><circle cx="-9" cy="6" r="1.7" fill="#cfd6ff"/><circle cx="11" cy="6" r="1.7" fill="#cfd6ff"/></g>`;
const ball = (x: number, y: number, r: number, a = '#f4f6ff', b = '#141a48') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${a}"/><path fill="${b}" transform="translate(${x} ${y}) scale(${r / 14})" d="m0-5 5 3.600-2 5.800h-6l-2-5.800zM-3-13.600h6L0-10zM12.600-6l1.300 5.600-4-1.800zM-12.600-6l-1.300 5.600 4-1.800zM8 11.400l-5 2.300 1-4.300zM-8 11.400l5 2.300-1-4.300z"/>`;
const B = '#2a8cff', O = '#ff7a1a', floor = (a: string, b: string) => `<path fill="${a}" d="M0 74h160v26H0z"/><path fill="${b}" d="M0 74h160v3H0z"/>`;
const ART: Record<ModeId, string> = {
  soccar: `<path fill="#1c2b7a" d="M0 0h160v100H0z"/><path fill="#26399a" d="M0 0h160L112 74H48z"/>${floor('#2f8f5b', '#e9f5ff')}<path fill="none" stroke="#fff" stroke-width="4" d="M100 74V34h46v40"/><path stroke="#fff" stroke-opacity=".4" d="M108 34v40M118 34v40M128 34v40M138 34v40M100 44h46M100 54h46M100 64h46"/>${ball(84, 44, 13)}<path stroke="#ffd12b" stroke-width="3" stroke-linecap="round" d="M66 56 54 62M64 48l-14 2"/>${car(38, 72, B, 1.25)}`,
  hoops: `<path fill="#4a1f86" d="M0 0h160v100H0z"/><path fill="#6a2fb4" d="M80 0h80v74H40z"/>${floor('#2b1758', '#ffb15c')}<path stroke="#fff" stroke-opacity=".6" stroke-width="1.5" fill="none" d="m84 42 6 32M96 46l3 28M110 47v27M124 46l-3 28M136 42l-6 32M86 54c14 5 34 5 48 0M88 64c12 4 32 4 44 0"/><ellipse cx="110" cy="40" rx="28" ry="7" fill="none" stroke="${O}" stroke-width="5"/>${ball(104, 18, 13, '#ff9a2e', '#5a2408')}${car(40, 64, B, 1.2, -24)}`,
  puck: `<path fill="#8fd2f6" d="M0 0h160v100H0z"/><path fill="#fff" d="m0 74 34-44 24 28 26-38 34 46 12-14 30 22z"/>${floor('#dff2fd', '#2a6fae')}<path stroke="#2a6fae" stroke-width="2" stroke-opacity=".5" stroke-linecap="round" d="M18 88h44M30 94h30"/><ellipse cx="96" cy="86" rx="24" ry="7" fill="#141a48"/><path fill="#141a48" d="M72 78h48v8H72z"/><ellipse cx="96" cy="78" rx="24" ry="7" fill="#2b3478"/><ellipse cx="96" cy="78" rx="14" ry="3.600" fill="none" stroke="#2ce6ff" stroke-width="2"/>${car(140, 72, O, 1.1)}`,
  power: `<path fill="#0f2a5c" d="M0 0h160v100H0z"/><path fill="#1b4a94" d="m80 40 80-40v30zM80 40 0 0v30zM80 40 40 0h30zM80 40l40-40H90zM80 40 0 70V50zM80 40l80 30V50z"/>${floor('#16224f', '#2ce6ff')}<path fill="#ffd12b" d="M92 6 62 46h16l-6 26 34-40H88z"/>${car(32, 72, B, 1.1)}${car(130, 72, O, 1.1)}`,
  derby: `<path fill="#6e1b2c" d="M0 0h160v100H0z"/><path fill="#a12f33" d="M0 74 40 20h80l40 54z"/>${floor('#3a1a24', '#ffb15c')}<path fill="#ffd12b" d="m80 18 7 17 17-9-7 18 21 4-19 9 11 16-19-5-2 8H71l-2-8-19 5 11-16-19-9 21-4-7-18 17 9z"/><path fill="#fff" d="m80 36 4 9 9-4-4 9 10 3-10 5 4 9-9-3-4 6-4-6-9 3 4-9-10-5 10-3-4-9 9 4z"/>${car(38, 70, B, 1.3, -6)}<g transform="translate(160 0) scale(-1 1)">${car(38, 70, O, 1.3, -6)}</g><g transform="translate(108 20) scale(1.1)"><path fill="#ffd12b" d="m2 6 5.500 4.500L12 3l4.500 7.500L22 6l-2 11H4z"/></g>`,
  king: `<path fill="#1f4f4a" d="M0 0h160v100H0z"/><path fill="#2f7a66" d="M52 0h56l34 74H18z"/>${floor('#173a3c', '#ffd12b')}${car(80, 70, B, 1.7)}${ball(80, 34, 17, '#ffc02e', '#7a4300')}<g stroke="#ffe9a8" stroke-width="3" stroke-linecap="round"><path d="M52 34h-9M108 34h9M60 14l-6-6M100 14l6-6"/></g>${car(142, 72, O, 0.9)}`,
  homing: `<path fill="#171043" d="M0 0h160v100H0z"/>${floor('#241a66', '#ff7a1a')}<path fill="none" stroke="${O}" stroke-width="13" stroke-opacity=".25" stroke-linecap="round" d="M24 64C40 8 92 6 122 40"/><path fill="none" stroke="${O}" stroke-width="6" stroke-linecap="round" d="M34 46C52 12 92 12 122 40"/>${ball(124, 42, 13, '#ffe3cc', '#8a3300')}<path fill="none" stroke="#fff" stroke-width="3.500" d="M148 74V46h12"/>${car(26, 72, O, 1.1)}`,
};
export const modeArt = (id: ModeId) => { const s = svg('0 0 160 100', ART[id], 'poster'); s.setAttribute('preserveAspectRatio', 'xMidYMid slice'); return s; };
const HOW: Record<ModeId, string[]> = {
  soccar: ['Hit the ball into the other goal.', 'Most goals when the clock runs out wins. A draw goes to overtime.'],
  hoops: ['A smaller court with a ring at each end.', 'The ball only counts when it drops in from above, so get it up in the air.'],
  puck: ['The ball is a flat puck on slippery ice.', 'It hardly bounces and hardly stops. Aim before you hit.'],
  power: ['Normal goals, plus a power-up for everybody every few seconds.', 'Use it with your power-up key. The trick you have is shown above the boost.'],
  derby: ['No ball, no goals. Drive into the other team.', 'A wreck is worth 3 points: hit them near top speed. A hard hit is worth 1.', 'Whoever is on the best run wears the crown. Hits on them count double.', 'Level at the end? The next hit wins.'],
  king: ['Touch the golden ball and it is yours for as long as it stays close.', 'Your team gets a point every second, and two while the ball sits on your roof.', 'The others steal it with one touch. Block them, or drive away.', 'First team to 100 wins.'],
  homing: ['Every touch turns the ball towards the other goal.', 'It gets faster each time it is sent back.', 'Get in its way and it works for you. Goals count as usual.'],
};
export const games: ScreenFactory = (ui): Screen => {
  const q = loadQuick(), side = h('aside.slab.hi.pad.mt');
  const go = (id: ModeId) => { q.mode = id; profile.ui.quick = q as unknown as Record<string, unknown>; profile.commit(); ui.go('quick'); };
  const show = (id: ModeId) => { const m = MODES.find((x) => x.id === id)!; put(side, h('h2', null, m.name), h('p', null, m.blurb), h('ul.gm-h', null, HOW[id].map((t) => h('li', null, t))), h('p.note', null, 'Works in quick matches and with friends. Bots at every level know the rules.'), h('div.btns', null, btn('Set up a match', () => go(id), { kind: 'primary', icon: 'right' }))); };
  show(q.mode);
  return { el: ui.frame('Game modes', h('div.tm-g.full', null, h('div.scroll', null, h('div.cups.gm', { 'data-group': '' }, MODES.map((m) => h('button.cup', { 'data-first': m.id === q.mode, 'data-k': m.id, onfocus: () => show(m.id), onclick: () => go(m.id) }, modeArt(m.id), h('b', null, m.name), h('span', null, icon(m.icon), m.blurb))))), side)) };
};
