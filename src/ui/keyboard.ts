// A drawn laptop keyboard: shows which keys do what, lights up what is pressed.
import type { Action, Bindings } from '../input/keys';
import { ACTIONS, keyName } from '../input/keys';
import { h } from './dom';
const ROWS: (string | [string, number])[][] = [
  ['Backquote', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal', ['Backspace', 2]],
  [['Tab', 1.5], 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight', ['Backslash', 1.5]],
  [['CapsLock', 1.75], 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote', ['Enter', 2.25]],
  [['ShiftLeft', 2.25], 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash', ['ShiftRight', 2.75]],
  [['', 3.25], ['Space', 6.5], ['', 1.25], 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight'],
];
export const GROUP: Record<Action, string> = {
  throttle: 'drive', reverse: 'drive', left: 'drive', right: 'drive', jump: 'jump', boost: 'boost', slide: 'slide', rollLeft: 'roll', rollRight: 'roll', ballCam: 'cam', lookBack: 'cam', call1: 'call', call2: 'call', call3: 'call', call4: 'call', scores: 'other', reset: 'other', pause: 'other', item: 'jump',
};
export const SHORT: Record<Action, string> = { throttle: 'Go', reverse: 'Back', left: 'Left', right: 'Right', jump: 'Jump', boost: 'Boost', slide: 'Slide', rollLeft: 'Roll', rollRight: 'Roll', ballCam: 'Cam', lookBack: 'Look', call1: 'Call', call2: 'Call', call3: 'Call', call4: 'Call', scores: 'Score', reset: 'Reset', pause: 'Pause', item: 'Use' };
export interface Board { el: HTMLElement; bind(b: Bindings | null, only?: Action[]): void; press(code: string, down: boolean): void; mark(codes: string[], cls: string): void; clear(cls: string): void }
export function drawKeyboard(): Board {
  const keys = new Map<string, HTMLElement>();
  const el = h('div.kbd', { 'aria-hidden': 'true' }, ROWS.map((r) => h('div.kb-r', null, r.map((k) => {
    const [c, w] = typeof k === 'string' ? [k, 1] : k; const n = c === 'Backspace' ? 'Delete' : c === 'CapsLock' ? 'Caps' : c.startsWith('Shift') ? 'Shift' : c ? keyName(c) : '';
    const x = h('span.kb-k', { class: c ? '' : 'gap', style: { flexGrow: w, flexBasis: `${(w - 1) * 0.25}rem` } }, h('b', null, n), h('small')); if (c) keys.set(c, x); return x;
  }))));
  return {
    el,
    bind(b, only) {
      for (const x of keys.values()) { x.removeAttribute('data-g'); x.querySelector('small')!.textContent = ''; }
      if (b) for (const a of ACTIONS) { if (only && !only.includes(a)) continue; for (const k of b[a] || []) { const x = keys.get(k); if (x) { x.dataset.g = GROUP[a]; x.querySelector('small')!.textContent = SHORT[a]; } } }
    },
    press(c, d) { keys.get(c)?.classList.toggle('down', d); },
    mark(l, cls) { for (const c of l) keys.get(c)?.classList.add(cls); }, clear(cls) { for (const x of keys.values()) x.classList.remove(cls); },
  };
}
