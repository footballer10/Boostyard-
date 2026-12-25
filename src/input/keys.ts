import type { Car, Controls } from '../sim/car';
import { noControls } from '../sim/car';
import { DT } from '../sim/constants';
import { assist } from './assist';

export const ACTIONS = ['throttle', 'reverse', 'left', 'right', 'jump', 'boost', 'slide', 'rollLeft', 'rollRight', 'ballCam', 'item', 'lookBack', 'call1', 'call2', 'call3', 'call4', 'scores', 'reset', 'pause'] as const;
export type Action = (typeof ACTIONS)[number];
export const ACTION_NAMES: Record<Action, string> = {
  throttle: 'Drive forward / nose down', reverse: 'Brake, reverse / nose up', left: 'Steer left', right: 'Steer right', jump: 'Jump, flip', boost: 'Boost',
  slide: 'Powerslide, hold to air roll', rollLeft: 'Air roll left', rollRight: 'Air roll right', ballCam: 'Ball camera on/off', item: 'Use power-up (Power-up mode)', lookBack: 'Look behind',
  call1: 'Call: I got it!', call2: 'Call: Take it!', call3: 'Call: Pass!', call4: 'Call: Defend!', scores: 'Show scores', reset: 'Reset ball (training)', pause: 'Pause',
};
export type Bindings = Record<Action, string[]>;
export const LAYOUTS: Record<'wasd' | 'arrows', { name: string; blurb: string; keys: Bindings }> = {
  wasd: {
    name: 'WASD', blurb: 'Drive with the left hand, act with the right.',
    keys: { throttle: ['KeyW'], reverse: ['KeyS'], left: ['KeyA'], right: ['KeyD'], jump: ['Space'], boost: ['KeyJ'], slide: ['KeyK'], rollLeft: ['KeyQ'], rollRight: ['KeyE'], ballCam: ['KeyL'], item: ['KeyI'], lookBack: ['KeyO'], call1: ['Digit1'], call2: ['Digit2'], call3: ['Digit3'], call4: ['Digit4'], scores: ['KeyU'], reset: ['KeyR'], pause: ['Escape', 'KeyP'] },
  },
  arrows: {
    name: 'Arrow keys', blurb: 'Drive with the right hand, act with the left.',
    keys: { throttle: ['ArrowUp'], reverse: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['Space'], boost: ['KeyD'], slide: ['KeyS'], rollLeft: ['KeyQ'], rollRight: ['KeyE'], ballCam: ['KeyF'], item: ['KeyW'], lookBack: ['KeyA'], call1: ['Digit1'], call2: ['Digit2'], call3: ['Digit3'], call4: ['Digit4'], scores: ['KeyC'], reset: ['KeyR'], pause: ['Escape', 'KeyP'] },
  },
};
export function keyName(code: string): string {
  const m: Record<string, string> = { Space: 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`', Enter: 'Enter', Backspace: 'Backspace', Tab: 'Tab', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Left Alt', AltRight: 'Right Alt', CapsLock: 'Caps Lock' };
  return m[code] || code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
}
// Keys that would open menus, scroll, or trigger Windows accessibility pop-ups.
export const BAD_KEYS = new Set(['ShiftLeft', 'ShiftRight', 'MetaLeft', 'MetaRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'CapsLock', 'F1', 'F3', 'F5', 'F6', 'F7', 'F11', 'F12', 'Tab', 'ContextMenu']);

export interface InputSettings { keys: Bindings; smooth: number /* 0 = off, 1 = softest */; airSmooth: number; aerialAssist: boolean; landingAssist: boolean; toggleBallCam: boolean }
export const defaultInput = (): InputSettings => ({ keys: structuredClone(LAYOUTS.wasd.keys), smooth: 0.35, airSmooth: 0.3, aerialAssist: false, landingAssist: false, toggleBallCam: true });

export class Keyboard {
  held = new Set<string>();
  private pressed = new Set<string>();      // went down since last read, so a very quick tap is never lost
  onPress: ((a: Action) => void) | null = null;
  onAny: ((code: string, down: boolean) => void) | null = null;
  enabled = true;
  private map = new Map<string, Action[]>();
  steer = 0; pitch = 0; yaw = 0; roll = 0;
  private lastDir: Record<string, number> = {};
  constructor(public settings: InputSettings, target: Window = window) {
    this.rebuild();
    target.addEventListener('keydown', (e) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      const acts = this.map.get(e.code);
      if (this.enabled && acts && !e.metaKey && !e.ctrlKey) e.preventDefault();
      if (e.repeat) return;
      this.held.add(e.code); this.pressed.add(e.code); this.lastDir[e.code] = performance.now();
      this.onAny?.(e.code, true);
      if (this.enabled && acts && !e.metaKey && !e.ctrlKey) for (const a of acts) this.onPress?.(a);
    });
    target.addEventListener('keyup', (e) => { this.held.delete(e.code); this.onAny?.(e.code, false); if (e.key === 'Meta') this.held.clear(); /* macOS drops keyup events while Cmd is held */ });
    target.addEventListener('blur', () => this.clear());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.clear(); });
  }
  clear() { this.held.clear(); this.pressed.clear(); }
  rebuild() { this.map.clear(); for (const a of ACTIONS) for (const k of this.settings.keys[a] || []) { const l = this.map.get(k) || []; l.push(a); this.map.set(k, l); } }
  down(a: Action): boolean { for (const k of this.settings.keys[a]) if (this.held.has(k) || this.pressed.has(k)) return true; return false; }
  // With both directions held the newest one wins, which makes quick corrections instant.
  private axis(neg: Action, pos: Action): number {
    const n = this.down(neg), p = this.down(pos);
    if (n && p) { const tn = Math.max(...this.settings.keys[neg].map((k) => this.lastDir[k] || 0)), tp = Math.max(...this.settings.keys[pos].map((k) => this.lastDir[k] || 0)); return tn > tp ? -1 : 1; }
    return n ? -1 : p ? 1 : 0;
  }
  // Keys are on or off. This ramps the value over a few hundredths of a second: a tap stays small, a hold gets full lock.
  private ramp(v: number, to: number, soft: number): number {
    if (soft <= 0.001) return to;
    const attack = 0.04 + soft * 0.45, release = 0.02 + soft * 0.03;          // seconds to full, seconds back to centre
    // starts gently and builds, so a tap is a small nudge; turning the other way never waits for the centre
    if (to !== 0 && Math.sign(v) !== Math.sign(to)) v = to * Math.max(0.2, 1 - soft * 1.65);
    const step = to === 0 ? DT / release : DT / attack;
    return v < to ? Math.min(to, v + step) : Math.max(to, v - step);
  }
  // Called once per physics step.
  read(car: Car | null, ball: { px: number; py: number; pz: number } | null, ballCam: boolean, out: Controls = noControls()): Controls {
    const s = this.settings;
    const x = this.axis('left', 'right'), y = this.axis('reverse', 'throttle');
    const slide = this.down('slide'), jump = this.down('jump'), air = car ? !car.onGround : false;
    const rollKey = this.axis('rollLeft', 'rollRight');
    out.throttle = y; out.jump = jump; out.boost = this.down('boost'); out.slide = slide; out.item = this.down('item');
    this.steer = this.ramp(this.steer, x, s.smooth); out.steer = this.steer;
    const yaw = air && slide ? 0 : x, roll = rollKey || (air && slide ? x : 0);
    this.pitch = this.ramp(this.pitch, -y, s.airSmooth); this.yaw = this.ramp(this.yaw, yaw, s.airSmooth); this.roll = this.ramp(this.roll, roll, s.airSmooth);
    out.pitch = this.pitch; out.yaw = this.yaw; out.roll = this.roll;
    // a flip always gets the full, exact direction
    if (car && jump && !car.jumpHeld && air) { out.pitch = -y; out.yaw = yaw; out.roll = yaw ? 0 : roll; }
    this.pressed.clear();
    if (car && air && (s.aerialAssist || s.landingAssist)) assist(car, ball, ballCam, x, y, roll, s, out);
    return out;
  }
}
