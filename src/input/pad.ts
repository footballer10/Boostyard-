import type { Action } from './keys';
// Gamepad: an optional extra. The keyboard stays the main way to play. Standard layout only (Xbox names).
export const PAD_BUTTONS: Partial<Record<Action, number[]>> = {
  jump: [0], boost: [1], slide: [2], ballCam: [3], rollLeft: [4], rollRight: [5], scores: [8], reset: [8], pause: [9], item: [10], lookBack: [11], call1: [12], call2: [15], call3: [14], call4: [13],
};
export const PAD_NAMES: Record<Action, string> = {
  throttle: 'RT', reverse: 'LT', left: 'Stick left', right: 'Stick right', jump: 'A', boost: 'B', slide: 'X', rollLeft: 'LB', rollRight: 'RB', ballCam: 'Y', item: 'L3', lookBack: 'R3',
  call1: '▲', call2: '▶', call3: '◀', call4: '▼', scores: 'View', reset: 'View', pause: 'Menu',
};
// What a button does in the menus, as the key it stands for. Screens can add their own while they are open.
const MENU: Record<number, string> = { 0: 'Enter', 1: 'Escape', 4: 'KeyQ', 5: 'KeyE', 9: 'Escape', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' };
const KEY: Record<string, string> = { Enter: 'Enter', Escape: 'Escape', Space: ' ', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight' };
// Dead zone on the whole stick, then stretched so the edge still gives full lock.
export function stick(x: number, y: number, dead: number): [number, number] {
  const l = Math.hypot(x, y); if (!(l > dead)) return [0, 0]; const k = Math.min(1, (l - dead) / Math.max(0.05, 0.96 - dead)) / l; return [x * k, y * k];
}
const trigger = (v: number) => (v < 0.06 ? 0 : Math.min(1, (v - 0.06) / 0.88));

export class Pad {
  active = false;                              // the pad was used last, so hints show its buttons
  lx = 0; ly = 0; rx = 0; ry = 0; lt = 0; rt = 0; dead = 0.15;
  menuKeys: Record<number, string> | null = null;      // extra or changed menu buttons for the open screen
  stickMoves = true;                           // the left stick moves the highlight in menus
  inMenu: () => boolean = () => true; onPress: ((a: Action) => void) | null = null; onPause: (() => void) | null = null; onActive: ((on: boolean) => void) | null = null;
  private now: boolean[] = []; private was: boolean[] = []; private mute = new Set<number>(); private at = -1; private raf = 0; private dir = ''; private next = 0; private seen = false;
  constructor() {
    if (typeof window === 'undefined' || !('getGamepads' in navigator)) return;
    addEventListener('gamepadconnected', () => { this.seen = true; if (!this.raf) this.raf = requestAnimationFrame(this.loop); });
    addEventListener('keydown', (e) => { if (e.isTrusted) this.use(false); }, true); addEventListener('pointerdown', () => this.use(false), true);
  }
  get connected() { return this.seen; }
  private use(on: boolean) { if (on === this.active) return; this.active = on; this.onActive?.(on); }
  private find(): Gamepad | null { let any: Gamepad | null = null; for (const p of navigator.getGamepads()) if (p?.connected) { if (p.mapping === 'standard') return p; any ??= p; } return any; }
  // Newest picture of the pad. Cheap to call often.
  sample(t = performance.now()) {
    if (!this.seen || t - this.at < 2) return; this.at = t;
    const p = this.find(); if (!p) { this.seen = false; this.now = []; this.lx = this.ly = this.rx = this.ry = this.lt = this.rt = 0; this.use(false); return; }
    [this.lx, this.ly] = stick(p.axes[0] || 0, p.axes[1] || 0, this.dead); [this.rx, this.ry] = stick(p.axes[2] || 0, p.axes[3] || 0, this.dead);
    this.lt = trigger(p.buttons[6]?.value || 0); this.rt = trigger(p.buttons[7]?.value || 0);
    this.now = p.buttons.map((b) => b.pressed || b.value > 0.5); for (const i of this.mute) if (!this.now[i]) this.mute.delete(i);
    if (this.now.some(Boolean) || this.lx || this.ly || this.rx || this.ry || this.lt || this.rt) this.use(true);
  }
  down(a: Action) { return !!PAD_BUTTONS[a]?.some((b) => this.now[b] && !this.mute.has(b)); }
  // Buttons that are held now do nothing until they are let go (choosing "Carry on" must not make the car jump).
  quiet() { this.now.forEach((d, i) => { if (d) this.mute.add(i); }); }
  private send(code: string) {
    const el = document.activeElement, typing = el instanceof HTMLInputElement; if (code === 'Space' && typing) code = 'Enter';
    for (const type of ['keydown', 'keyup']) (el?.isConnected ? el : window).dispatchEvent(new KeyboardEvent(type, { code, key: KEY[code] || code.replace('Key', '').toLowerCase(), bubbles: true, cancelable: true }));
  }
  private loop = (t: number) => {
    this.raf = this.seen ? requestAnimationFrame(this.loop) : 0; this.sample(); const menu = this.inMenu(), edge = this.now.map((d, i) => d && !this.was[i]); this.was = this.now;
    if (!menu) {
      this.dir = ''; if (edge[9]) { this.quiet(); this.onPause?.(); return; }
      edge.forEach((d, i) => { if (d && !this.mute.has(i)) for (const a of Object.keys(PAD_BUTTONS) as Action[]) if (PAD_BUTTONS[a]!.includes(i)) this.onPress?.(a); }); return;
    }
    const map = { ...MENU, ...this.menuKeys };
    // directions repeat while held; everything else is one press, one step
    const arrow = (i: number) => /^Arrow/.test(map[i] || ''), held = [12, 13, 14, 15].find((i) => this.now[i] && arrow(i)), s = !this.stickMoves ? '' : Math.abs(this.lx) > Math.abs(this.ly) ? (this.lx > 0.55 ? 'ArrowRight' : this.lx < -0.55 ? 'ArrowLeft' : '') : this.ly > 0.55 ? 'ArrowDown' : this.ly < -0.55 ? 'ArrowUp' : '';
    const d = held !== undefined ? map[held] : s; if (d !== this.dir) { this.dir = d; this.next = t + 380; if (d) this.send(d); } else if (d && t > this.next) { this.next = t + 110; this.send(d); }
    edge.forEach((on, i) => { if (on && map[i] && !arrow(i)) this.send(map[i]); });
  };
}
export const pad = new Pad();
// Photo mode: left stick moves, right stick looks, bumpers change height, triggers zoom.
export const padAxes = () => ({ lx: pad.lx, ly: pad.ly, rx: pad.rx, ry: pad.ry, up: (pad.down('rollRight') ? 1 : 0) - (pad.down('rollLeft') ? 1 : 0), zoom: pad.rt - pad.lt });
