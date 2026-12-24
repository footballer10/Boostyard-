import { LAYOUTS } from '../../input/keys';
import { btn, toggle } from '../controls';
import { h, put } from '../dom';
import { icon, mark } from '../icons';
import { drawKeyboard } from '../keyboard';
import { profile } from '../profile';
import type { Screen, ScreenFactory, UI } from '../ui';
import { KeyTest } from './keycheck';
import { startLesson } from './training';

export const logo = () => h('div.logo', null, mark(), h('span', null, 'Boostyard'));
export const title: ScreenFactory = (ui): Screen => {
  let gone = false;
  const go = () => { if (gone) return; gone = true; ui.sound('select'); if (profile.ui.onboarded) ui.home(); else ui.go('welcome', undefined, { reset: true }); };
  const el = h('div.title', { onclick: go }, h('div.ti-l', null, mark('mark big'), h('h1', null, 'Boostyard'), h('p', null, 'Rocket cars. One ball. No brakes needed.')), h('button.ti-p', { 'data-first': true, 'data-sound': 'none' }, h('span', null, 'Press any key')));
  return { el, scrim: 'none', onKey: (e) => { if (!['ShiftLeft', 'ShiftRight', 'Tab'].includes(e.code)) go(); return true; } };
};

// First run: four short steps, all doable with the keyboard.
export const welcome: ScreenFactory = (ui): Screen => {
  const s = ui.game.settings; let step = 0; let test: KeyTest | null = null, lv = 0;
  const body = h('div.wl-b'), dots = h('div.wl-d'), el = h('div.page.welcome', null, h('header.top', null, logo()), h('div.main', null, dots, body), ui.foot(undefined, 'Back'));
  const steps = ['Your name', 'Your keys', 'Keyboard check', 'Your start'];
  const next = () => { step++; draw(); }, sound = () => ui.sound('select');
  const finish = (tutorial: boolean) => { profile.ui.onboarded = true; profile.begin((['new', 'some', 'good'] as const)[lv]); profile.commit(); ui.game.applySettings(); ui.home(); if (tutorial) void startLesson(ui, 'driving'); };
  const draw = () => {
    test?.stop(); test = null;
    put(dots, steps.map((n, i) => h('span', { class: i === step ? 'on' : i < step ? 'done' : '' }, h('b', null, i < step ? icon('check') : i + 1), n)));
    if (step === 0) {
      const f = h<HTMLInputElement>('input.field', { value: profile.save.name === 'Rookie' ? '' : profile.name, maxlength: 16, placeholder: 'Type your name', 'data-first': true, spellcheck: 'false', autocomplete: 'off' });
      const ok = () => { profile.name = f.value; sound(); next(); };
      f.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); ok(); } };
      put(body, h('h2', null, 'Who is driving?'), h('p', null, 'This name goes on the scoreboard. You can change it later.'), f, h('div.btns', null, btn('Next', ok, { kind: 'primary', icon: 'right' })));
    } else if (step === 1) {
      const kb = drawKeyboard(); const pick = (id: 'wasd' | 'arrows') => { s.input.keys = structuredClone(LAYOUTS[id].keys); ui.game.applySettings(); next(); };
      const card = (id: 'wasd' | 'arrows') => h('button.pickc', { 'data-first': id === 'wasd', onclick: () => pick(id), onfocus: () => kb.bind(LAYOUTS[id].keys) }, h('b', null, LAYOUTS[id].name), h('span', null, LAYOUTS[id].blurb));
      kb.bind(LAYOUTS.wasd.keys);
      put(body, h('h2', null, 'Pick your keys'), h('p', null, 'You never need the trackpad in a match. Every key can be changed later in Settings.'), h('div.picks', { 'data-group': '' }, card('wasd'), card('arrows')), kb.el, legend());
    } else if (step === 2) {
      const done = () => next(); test = new KeyTest(ui, done, true);
      put(body, h('h2', null, 'Quick keyboard check'), h('p', null, 'Some laptops miss a key when several are held down. Hold these together and see. It takes about 20 seconds.'), test.el, h('div.btns', null, btn('Skip this', done, { first: true })));
    } else {
      const card = (n: number, t: string, x: string) => h('button.pickc', { 'aria-pressed': String(lv === n), 'data-first': n === 0, onclick: () => { lv = n; s.input.aerialAssist = s.input.landingAssist = n === 0; s.hud.hints = n < 2; ui.game.applySettings(); draw(); ui.keepFocus('.btn.primary'); } }, h('b', null, t), h('span', null, x));
      if (lv === 0 && !s.input.landingAssist) { s.input.landingAssist = s.input.aerialAssist = true; ui.game.applySettings(); }
      put(body, h('h2', null, 'Have you played car soccer before?'), h('p', null, 'This sets the helpers and tips. Bots adjust to you either way.'), h('div.picks', { 'data-group': '' }, card(0, 'First time', 'Helpers on. The car levels itself in the air.'), card(1, 'A little', 'Helpers off, tips on.'), card(2, 'A lot', 'Helpers off, tips off.')),
        toggle('Help me land on my wheels', s.input.landingAssist, (v) => { s.input.landingAssist = v; ui.game.applySettings(); }), toggle('Help me aim in the air', s.input.aerialAssist, (v) => { s.input.aerialAssist = v; ui.game.applySettings(); }),
        h('div.btns', null, btn('Start with the tutorial', () => finish(true), { kind: 'primary', icon: 'play', sub: 'One trick at a time' }), btn('Go to the main menu', () => finish(false))));
    }
    ui.keepFocus('.wl-b [data-first]');
  };
  queueMicrotask(() => { if (!el.isConnected) return; draw(); });
  return { el, scrim: 'full', leave: () => test?.stop(), onBack: () => { if (step > 0) { step--; draw(); } else ui.go('title', undefined, { reset: true }); return true; }, onKey: (e) => !!test?.key(e) };
};
export const legend = () => h('div.lg', null, [['drive', 'Drive and steer'], ['jump', 'Jump and flip'], ['boost', 'Boost'], ['slide', 'Powerslide, air roll'], ['roll', 'Roll left, right'], ['cam', 'Camera'], ['call', 'Quick calls']].map(([g, t]) => h('span', { 'data-g': g }, h('i'), t)));
export type { UI };
