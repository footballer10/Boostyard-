import { ACTIONS, ACTION_NAMES, BAD_KEYS, keyName } from '../../input/keys';
import type { Action, Bindings } from '../../input/keys';
import { btn } from '../controls';
import { h, put } from '../dom';
import { icon } from '../icons';
import { drawKeyboard } from '../keyboard';
import type { Screen, ScreenFactory, UI } from '../ui';

const COMBOS: { a: Action[]; why: string }[] = [
  { a: ['throttle', 'left', 'jump', 'boost'], why: 'Jump and boost while turning left' },
  { a: ['throttle', 'right', 'boost', 'slide'], why: 'Slide around a corner with boost' },
  { a: ['reverse', 'jump', 'boost', 'rollLeft'], why: 'Take off and roll left' },
  { a: ['reverse', 'boost', 'rollRight', 'right'], why: 'Turn and roll right in the air' },
];
// Other homes for an action, best first, on the same side of the keyboard.
const ALT = {
  right: ['KeyJ', 'KeyK', 'KeyL', 'KeyI', 'KeyO', 'KeyU', 'KeyN', 'KeyM', 'Comma', 'KeyH', 'Semicolon', 'Period', 'Slash'],
  left: ['KeyD', 'KeyS', 'KeyF', 'KeyA', 'KeyE', 'KeyQ', 'KeyW', 'KeyV', 'KeyC', 'KeyX', 'KeyZ', 'KeyG', 'KeyB'],
};
// Asks the player to hold keys together and watches which ones the keyboard drops. When one is dropped it tries another key for that action.
export class KeyTest {
  el: HTMLElement; private held = new Set<string>(); private b: Bindings; private i = 0; private t = 0; private hold = 0; private tried = new Set<string>(); private res: ('ok' | 'fixed' | 'bad' | null)[] = COMBOS.map(() => null); private changed: Partial<Record<Action, string>> = {};
  private box = h('div.kt-b'); private list = h('div.kt-l'); private msg = h('p.kt-m'); private kb = drawKeyboard(); private live = true; private off: () => void; finished = false;
  constructor(private ui: UI, private done: () => void, private small = false) {
    this.b = structuredClone(ui.game.settings.input.keys); this.el = h('div.kt', null, h('div.kt-t', null, this.box, this.msg), !small && this.kb.el, this.list);
    const dn = (e: KeyboardEvent) => { if (!this.live || e.repeat) return; this.held.add(e.code); this.kb.press(e.code, true); this.see(); }, up = (e: KeyboardEvent) => { this.held.delete(e.code); this.kb.press(e.code, false); this.see(); }, bl = () => { this.held.clear(); this.see(); };
    addEventListener('keydown', dn, true); addEventListener('keyup', up, true); addEventListener('blur', bl);
    this.off = () => { removeEventListener('keydown', dn, true); removeEventListener('keyup', up, true); removeEventListener('blur', bl); clearTimeout(this.t); clearTimeout(this.hold); };
    this.draw();
  }
  stop() { this.live = false; this.off(); }
  // While testing, driving keys must not move the highlight. Enter and Esc still work as in any menu.
  key(e: KeyboardEvent) { return this.live && !this.finished && !['Enter', 'Escape', 'Tab'].includes(e.code) && (e.code !== 'ArrowUp' && e.code !== 'ArrowDown' || this.want().includes(e.code)); }
  private want() { return COMBOS[this.i].a.map((a) => this.b[a][0]); }
  private draw() {
    if (this.finished) return this.end();
    const c = COMBOS[this.i], w = this.want(); this.kb.bind(this.b, c.a);
    put(this.box, h('small', null, `${this.i + 1} of ${COMBOS.length}. ${c.why}`), h('div.kt-k', null, c.a.map((a, i) => [i > 0 && h('em', null, '+'), h('span', { 'data-c': w[i] }, h('kbd', null, keyName(w[i])), h('small', null, ACTION_NAMES[a].split(/[,/]/)[0].trim()))])));
    if (!this.msg.textContent) this.msg.textContent = 'Hold all of them down at the same time.';
    put(this.list, COMBOS.map((x, i) => h('span', { class: this.res[i] || (i === this.i ? 'now' : '') }, icon(this.res[i] === 'bad' ? 'cross' : this.res[i] ? 'check' : 'keyboard'), x.a.map((a) => keyName(this.b[a][0])).join(' + ')))); this.see();
  }
  private see() {
    if (!this.live || this.finished) return;
    const w = this.want(); let n = 0; for (const s of this.box.querySelectorAll<HTMLElement>('[data-c]')) { const on = this.held.has(s.dataset.c!); s.classList.toggle('on', on); if (on) n++; }
    clearTimeout(this.t);
    if (n === w.length) { this.pass(); return; }
    // several keys are down and nothing new arrives: the rest are being dropped (or not pressed yet, so wait a good moment)
    if (n >= 2) this.t = window.setTimeout(() => this.drop(w.filter((k) => !this.held.has(k))), 2600);
  }
  private pass() {
    this.res[this.i] = Object.keys(this.changed).length && COMBOS[this.i].a.some((a) => this.changed[a]) ? 'fixed' : 'ok'; this.ui.sound('unlock'); this.msg.textContent = 'All of them got through.'; this.live = false;
    this.t = window.setTimeout(() => { this.live = true; this.next(); }, 700);
  }
  private next() { const j = this.res.findIndex((r) => r === null); this.msg.textContent = ''; if (j < 0) { this.finished = true; this.end(); return; } this.i = j; this.draw(); }
  private async drop(miss: string[]) {
    if (!this.live) return; this.live = false; const names = miss.map(keyName).join(' and '); this.held.clear();
    const r = await this.ui.dialog({ title: `${names} did not get through`, text: `If you were holding ${miss.length > 1 ? 'them' : 'it'} down, your keyboard drops ${miss.length > 1 ? 'those keys' : 'that key'} when the others are held. We can try a different key.`, buttons: [{ id: 'swap', label: 'Try another key', kind: 'primary' }, { id: 'again', label: 'I missed it, try again' }, { id: 'skip', label: 'Skip' }], cancel: false });
    if (!this.el.isConnected) return;
    if (r === 'skip') this.res[this.i] = 'bad';
    else if (r === 'swap') this.swap(miss[0]);
    this.live = true; this.held.clear(); if (r === 'skip') this.next(); else this.draw();
  }
  private swap(code: string) {
    const acts = COMBOS[this.i].a, order: Action[] = ['boost', 'slide', 'rollLeft', 'rollRight', 'jump'], miss = acts.find((a) => this.b[a][0] === code)!;
    const act = order.includes(miss) ? miss : order.find((a) => acts.includes(a))!; this.tried.add(this.b[act][0]);
    const used = new Set(ACTIONS.flatMap((a) => this.b[a])), side = ALT.left.includes(this.b[act][0]) ? ALT.left : ALT.right, alt = side.find((k) => !used.has(k) && !this.tried.has(k) && !BAD_KEYS.has(k));
    if (!alt) { this.res[this.i] = 'bad'; this.msg.textContent = 'No spare key left to try on that side.'; const j = this.res.findIndex((r) => r === null); if (j >= 0) this.i = j; else this.finished = true; return; }
    this.b[act] = [alt, ...this.b[act].slice(1)]; this.changed[act] = alt; COMBOS.forEach((c, i) => { if (c.a.includes(act)) this.res[i] = null; });
    this.msg.textContent = `${ACTION_NAMES[act].split(',')[0]} is on ${keyName(alt)} for now. Hold them all again.`;
  }
  private end() {
    this.finished = true; const ch = Object.entries(this.changed) as [Action, string][], bad = this.res.includes('bad'); this.kb.bind(this.b);
    put(this.list, COMBOS.map((x, i) => h('span', { class: this.res[i] || '' }, icon(this.res[i] === 'bad' ? 'cross' : 'check'), x.a.map((a) => keyName(this.b[a][0])).join(' + '))));
    const save = () => { this.ui.game.settings.input.keys = this.b; this.ui.game.applySettings(); this.ui.toast('New keys saved', { kind: 'good' }); this.done(); };
    this.msg.textContent = '';
    put(this.box, h('h3', null, ch.length ? 'These keys work on your keyboard' : bad ? 'Some combinations are dropped' : 'Your keyboard handles everything'),
      h('p', null, ch.length ? ch.map(([a, k]) => `${ACTION_NAMES[a].split(',')[0]} moves to ${keyName(k)}`).join('. ') + '.' : bad ? 'Most play is fine. If a move will not come out, try the other layout or change that key in Settings.' : 'No keys were dropped. You are ready to drive.'),
      h('div.btns', null, ch.length ? [btn('Use these keys', save, { kind: 'primary', icon: 'check', first: true }), btn('Keep my old keys', () => this.done())] : btn(this.small ? 'Next' : 'Done', () => this.done(), { kind: 'primary', icon: 'right', first: true })));
    this.ui.keepFocus('.kt [data-first]');
  }
}
export const keycheck: ScreenFactory = (ui): Screen => {
  const t = new KeyTest(ui, () => ui.back());
  return { el: ui.frame('Keyboard check', h('div.kc', null, h('p.note', null, 'Some keyboards miss a key when three or four are held. This finds out which, and suggests keys that work. Press Esc to stop.'), t.el), { badge: false }), leave: () => t.stop(), onKey: (e) => t.key(e) };
};
