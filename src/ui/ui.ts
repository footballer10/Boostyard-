import './css/base.css';
import './css/menus.css';
import './css/hud.css';
import './css/career.css';
import type { GameApi, HudApi, MatchOutcome, MatchRequest } from '../game/api';
import { applyQuickMatch, toMatchResult } from '../career/index';
import type { QuickInfo } from '../career/index';
import { btn } from './controls';
import type { Tabs } from './controls';
import { h, wait } from './dom';
import type { Kid } from './dom';
import { Hud } from './hud';
import { icon } from './icons';
import { pad } from '../input/pad';
import { act, DIRS, focus, focusables, move } from './nav';
import { profile } from './profile';
import { SCREENS } from './screens/index';

export interface Screen {
  el: HTMLElement;
  scrim?: 'side' | 'full' | 'solid' | 'none';
  music?: string | null;
  arena?: boolean;                       // live arena behind this screen (default yes)
  tabs?: Tabs;                           // Q and E step through these
  onKey?(e: KeyboardEvent): boolean | void;   // return true when used
  onBack?(): boolean | void;             // return true when handled here
  leave?(): void;
  shown?(): void;
}
export type ScreenFactory = (ui: UI, arg: any) => Screen;
export interface DialogButton { id: string; label: string; kind?: 'primary' | 'plain' | 'danger'; icon?: string }
export interface ToastOpts { sub?: string; icon?: string; kind?: 'info' | 'good' | 'bad' | 'reward'; ms?: number }
interface Entry { name: string; arg: any; screen?: Screen; focusAt?: string }

const focusKey = (el: HTMLElement, root: HTMLElement) => el.dataset.k || `#${focusables(root).indexOf(el)}`;

export class UI {
  readonly hud: HudApi; readonly box: HTMLElement; readonly profile = profile;
  private menus: HTMLElement; private scrim: HTMLElement; private host: HTMLElement; private over: HTMLElement; private toasts: HTMLElement;
  private stack: Entry[] = []; private dialogs: { el: HTMLElement; close(v: string | null): void; cancel: boolean; from: Element | null }[] = [];
  private open = false; private track: string | null | undefined; private mx = -1; private my = -1; private quiet = false; private arenaOn = false;
  inMatch = false; watching = false; private request: MatchRequest | null = null;

  constructor(root: HTMLElement, readonly game: GameApi) {
    this.box = h('div.by'); const hudBox = h('div.hud-root'); this.hud = new Hud(hudBox, game);
    this.scrim = h('div.scrim'); this.host = h('div.layer'); this.over = h('div.layer.over', { hidden: true }); this.toasts = h('div.toasts', { role: 'status' });
    this.menus = h('div.layer', { hidden: true }, this.scrim, this.host, this.over);
    this.box.append(hudBox, this.menus, this.toasts); root.append(this.box);
    game.onPause = () => this.openPause();
    pad.onActive = (on) => { this.box.classList.toggle('pad', on); (this.hud as Hud).settings(); };
    addEventListener('gamepadconnected', () => this.toast('Gamepad connected', { icon: 'check', kind: 'good', sub: 'The keyboard keeps working too.' }));
    addEventListener('keydown', (e) => this.key(e));
    addEventListener('keyup', (e) => { if (this.open && e.code === 'Space' && !this.typing()) e.preventDefault(); });
    this.menus.addEventListener('pointermove', (e) => {
      if (Math.abs(e.clientX - this.mx) + Math.abs(e.clientY - this.my) < 3) return;
      this.mx = e.clientX; this.my = e.clientY; this.box.classList.add('mouse');
      const t = (e.target as Element).closest<HTMLElement>('button, [tabindex="0"]');
      if (t && t !== document.activeElement && !this.typing()) t.focus({ preventScroll: true });
    });
    this.menus.addEventListener('focusin', (e) => {
      const t = e.target as HTMLElement; if (!this.quiet) this.sound('move'); this.quiet = false;
      const help = this.top().querySelector<HTMLElement>('.help'); if (help) help.textContent = t.dataset.help || '';
    });
    this.menus.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('button, .row, [tabindex="0"]'); if (b) this.sound(b.dataset.sound || 'select'); }, true);
    addEventListener('pagehide', () => profile.flush());
  }
  start() {
    this.applyLook(); this.show(true); const code = /join=([a-z0-9-]+)/i.exec(location.hash + location.search)?.[1];
    const race = /[?&]race=([a-z0-9]{8})/.exec(location.search)?.[1];
    if (race) {
      // a friend's time trial run, as a ghost to beat
      history.replaceState(null, '', location.pathname); this.go('title');
      void (async () => { try { const [{ loadShared }, { takeChallenge }] = await Promise.all([import('../net/clipshare'), import('./screens/trials')]), at = takeChallenge(await loadShared(race)); if (!at) throw new Error('not a run'); this.home(); this.go('trials', { at }); } catch { this.toast('This challenge is not available any more.', { kind: 'bad' }); } })(); return;
    }
    const clip = /[?&]clip=([a-z0-9]{8})/.exec(location.search)?.[1];
    if (clip) {
      // a shared replay: straight to the picture, then on to the game
      history.replaceState(null, '', location.pathname + (/[?&]net=local/.test(location.search) ? '?net=local' : '')); this.go('title');
      void (async () => { try { const [{ loadShared }, { watch }] = await Promise.all([import('../net/clipshare'), import('./screens/replays')]); await watch(this, await loadShared(clip)); } catch { this.toast('This replay is not available any more.', { kind: 'bad' }); } })(); return;
    }
    if (code && this.has('friends')) { history.replaceState(null, '', location.pathname + (/[?&]net=local/.test(location.search) ? '?net=local' : '')); this.home(); this.go('friends', { code }); } else this.go('title');
  }
  applyLook() {
    const s = this.game.settings; this.box.style.setProperty('--hud', String(s.hud.scale)); this.box.classList.toggle('cb', s.graphics.colorblind);
    (this.hud as Hud).settings();
  }
  sound(k: string) { try { this.game.audio.ui(k); } catch { /* sound is never essential */ } }
  private music(t: string | null) { if (t === this.track) return; this.track = t; try { this.game.audio.music(t); } catch { /* same */ } }
  private typing() { const a = document.activeElement; return a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement; }
  private top(): HTMLElement { return this.dialogs.at(-1)?.el || this.host; }
  has(name: string) { return name in SCREENS; }
  get current() { return this.stack.at(-1)?.name; }
  show(on: boolean) { this.open = on; this.menus.hidden = !on; this.box.classList.toggle('menu', on); this.game.keyboard.enabled = !on; if (!on) { (document.activeElement as HTMLElement | null)?.blur?.(); this.track = undefined; } }

  // ---- screens ----
  go(name: string, arg?: unknown, o: { replace?: boolean; reset?: boolean } = {}) {
    const cur = this.stack.at(-1);
    if (cur?.screen) { const a = document.activeElement as HTMLElement | null; if (a && this.host.contains(a)) cur.focusAt = focusKey(a, this.host); }
    if (o.reset) { this.drop(this.stack); this.stack = []; } else if (o.replace) this.drop([this.stack.pop()!]);
    this.stack.push({ name, arg }); this.draw(false);
  }
  back() {
    if (this.stack.length <= 1) return;
    this.drop([this.stack.pop()!]); this.draw(true);
  }
  home() { this.go('home', undefined, { reset: true }); }
  refresh() { const c = this.stack.at(-1), a = document.activeElement as HTMLElement | null; if (!c) return; c.focusAt = a && this.host.contains(a) ? focusKey(a, this.host) : undefined; this.draw(true); }
  private drop(l: (Entry | undefined)[]) { for (const e of l) { e?.screen?.leave?.(); if (e) e.screen = undefined; } }
  private draw(back: boolean) {
    const e = this.stack.at(-1)!; for (const x of this.stack) if (x.screen) { x.screen.leave?.(); x.screen = undefined; }
    const make = SCREENS[e.name]; if (!make) { console.error('No screen called', e.name); return; }
    const s = (e.screen = make(this, e.arg));
    this.scrim.className = `scrim ${s.scrim || 'full'}`; this.host.replaceChildren(s.el); this.host.className = `layer${back ? ' back' : ''}`;
    if (this.watching) this.arenaOn = false; else if (!this.inMatch) { const want = s.arena !== false; if (want !== this.arenaOn) { this.arenaOn = want; this.game.backdrop(want, profile.look); } }
    if (s.music !== undefined) this.music(s.music); else if (!this.inMatch) this.music('menu');
    this.quiet = true;
    const all = focusables(this.host); let f: HTMLElement | undefined;
    if (e.focusAt && back) f = e.focusAt[0] === '#' ? all[+e.focusAt.slice(1)] : all.find((x) => x.dataset.k === e.focusAt);
    focus(f || all.find((x) => x.hasAttribute('data-first')) || all.find((x) => !x.closest('.tabs, .foot, .top')) || all.find((x) => x.getAttribute('aria-selected') === 'true') || all[0]);
    this.quiet = false; s.shown?.();
  }

  // ---- keys ----
  private key(e: KeyboardEvent) {
    if (!this.open || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
    this.box.classList.remove('mouse');
    const s = this.stack.at(-1)?.screen, d = this.dialogs.at(-1), root = this.top();
    if (this.typing()) {
      if (e.code === 'Escape') { e.preventDefault(); (document.activeElement as HTMLElement).blur(); this.doBack(); }
      else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { e.preventDefault(); move(root, DIRS[e.code]); }
      return;
    }
    if (!d && s?.onKey?.(e)) { e.preventDefault(); return; }
    const dir = DIRS[e.code];
    if (dir) { e.preventDefault(); const before = document.activeElement; move(root, dir);
      { const t = document.activeElement as HTMLElement | null, help = root.querySelector<HTMLElement>('.help'); if (help && t === before) help.textContent = t?.dataset.help || ''; }      // a changed value has its own explanation
      // nothing more to highlight that way: scroll a long list instead, so everything can be read without a mouse
      if (before === document.activeElement && (dir === 'up' || dir === 'down')) { const l = [...root.querySelectorAll<HTMLElement>('.scroll')].find((x) => x.scrollHeight > x.clientHeight + 4 && (dir === 'down' ? x.scrollTop + x.clientHeight < x.scrollHeight - 2 : x.scrollTop > 0)); l?.scrollBy({ top: dir === 'down' ? 130 : -130 }); }
      if (before === document.activeElement && before && (dir === 'left' || dir === 'right') && before.classList.contains('row')) this.sound('move'); return; }
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
      e.preventDefault(); if (e.repeat) return;
      const a = document.activeElement as HTMLElement | null;
      if (!a || !root.contains(a)) { move(root, 'down'); return; }
      if (a.tagName === 'BUTTON') a.click(); else { act(a); this.sound('select'); }
      return;
    }
    if (e.repeat) return;
    if (e.code === 'Escape' || e.code === 'Backspace') { e.preventDefault(); this.doBack(); return; }
    if (e.code === 'Tab') { e.preventDefault(); const all = focusables(root), i = all.indexOf(document.activeElement as HTMLElement); focus(all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length]); return; }
    if (!d && s?.tabs && (e.code === 'KeyQ' || e.code === 'KeyE')) { e.preventDefault(); this.sound('move'); s.tabs.step(e.code === 'KeyQ' ? -1 : 1); this.keepFocus(); }
  }
  // After part of a screen was redrawn: make sure something is highlighted.
  keepFocus(sel?: string) {
    this.quiet = true; const a = document.activeElement as HTMLElement | null, root = this.top();
    if (sel) { const el = root.querySelector<HTMLElement>(sel); if (el) { focus(el); this.quiet = false; return; } }
    if (!a || !root.contains(a) || a === document.body) { const all = focusables(root); focus(all.find((x) => x.hasAttribute('data-first')) || all.find((x) => !x.closest('.tabs, .foot, .top')) || all.find((x) => x.getAttribute('aria-selected') === 'true') || all[0]); }
    this.quiet = false;
  }
  doBack() {
    const d = this.dialogs.at(-1); this.sound('back');
    if (d) { if (d.cancel) d.close(null); return; }
    if (this.stack.at(-1)?.screen?.onBack?.()) return;
    this.back();
  }

  // ---- pieces every screen uses ----
  frame(title: string, body: Kid, o: { kick?: string; tabs?: Tabs; hints?: Kid; badge?: boolean; cls?: string; right?: Kid } = {}): HTMLElement {
    return h('div.page', { class: o.cls }, h('header.top', null, h('div', null, o.kick && h('span.kick', null, o.kick), h('h1', null, title)), h('div.sp'), o.right, o.badge !== false && this.badge()), h('div.main', null, o.tabs?.el, body), this.foot(o.hints));
  }
  foot(extra?: Kid, back = 'Back') {
    return h('footer.foot', null, h('span.hint', null, h('span.mv', null, icon('up'), icon('down'), icon('left'), icon('right')), 'Move'), h('span.hint', null, h('kbd', { 'data-pad': 'A' }, 'Enter'), 'Choose'), back && h('button.hint', { tabIndex: -1, onclick: () => this.doBack() }, h('kbd', { 'data-pad': 'B' }, 'Esc'), back), extra, h('span.help'));
  }
  badge() {
    const p = profile.level();
    return h('div.badge-me', null, h('div.me-n', null, h('b', null, profile.name), h('small', null, profile.titleName), h('span.bar', null, h('i', { style: { transform: `scaleX(${p.k})` } }))), h('div.me-lv', { title: 'Your level' }, p.level), h('span.coins', null, icon('coin'), Math.round(profile.coins).toLocaleString('en-GB')));
  }
  toast(text: string, o: ToastOpts = {}) {
    const t = h('div.toast', { class: o.kind || '' }, icon(o.icon || (o.kind === 'bad' ? 'warn' : o.kind === 'good' ? 'check' : 'info')), h('div', null, text, o.sub && h('small', null, o.sub)));
    this.toasts.append(t); while (this.toasts.children.length > 4) this.toasts.firstChild!.remove();
    void wait(o.ms || 3400).then(() => { t.classList.add('out'); return wait(260); }).then(() => t.remove());
  }
  dialog(o: { title: string; text?: string; body?: Kid; buttons: DialogButton[]; cancel?: boolean; onOpen?(el: HTMLElement, close: (v: string | null) => void): void; cls?: string }): Promise<string | null> {
    return new Promise((ok) => {
      const from = document.activeElement;
      const close = (v: string | null) => {
        const i = this.dialogs.findIndex((d) => d.el === el); if (i < 0) return; this.dialogs.splice(i, 1); el.remove();
        const up = this.dialogs.at(-1); if (up) up.el.inert = false; else { this.over.hidden = true; this.host.inert = false; }
        this.quiet = true; if (from instanceof HTMLElement && from.isConnected) focus(from); this.quiet = false; ok(v);
      };
      const el = h('div.dlg', { role: 'dialog', 'aria-label': o.title }, h('div.dlg-b', { class: o.cls }, h('h2', null, o.title), o.text && h('p', null, o.text), o.body, h('div.btns', null, o.buttons.map((b, i) => btn(b.label, () => close(b.id), { kind: b.kind, icon: b.icon, first: i === 0 && !o.body })))));
      const up = this.dialogs.at(-1); if (up) up.el.inert = true; this.host.inert = true; this.over.hidden = false; this.over.append(el);
      this.dialogs.push({ el, close, cancel: o.cancel !== false, from }); o.onOpen?.(el, close);
      this.quiet = true; const all = focusables(el); focus(all.find((x) => x.hasAttribute('data-first')) || all[0]); this.quiet = false;
    });
  }
  async confirm(title: string, text: string, yes = 'Yes', danger = false): Promise<boolean> {
    return (await this.dialog({ title, text, buttons: danger ? [{ id: 'no', label: 'Cancel' }, { id: 'yes', label: yes, kind: 'danger' }] : [{ id: 'yes', label: yes, kind: 'primary' }, { id: 'no', label: 'Cancel' }] })) === 'yes';
  }
  async ask(title: string, text: string, value = '', max = 16): Promise<string | null> {
    const f = h<HTMLInputElement>('input.field', { value, maxlength: max, 'data-first': true, spellcheck: 'false', autocomplete: 'off' });
    const r = await this.dialog({ title, text, body: f, buttons: [{ id: 'ok', label: 'Save', kind: 'primary' }, { id: 'no', label: 'Cancel' }], onOpen: (_, close) => { f.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); close('ok'); } }; setTimeout(() => f.select()); } });
    return r === 'ok' ? f.value.trim() : null;
  }

  // ---- matches ----
  // Hides the menus, plays, and brings them back. The caller decides what to show next.
  async play(r: MatchRequest, net?: unknown): Promise<MatchOutcome> {
    this.request = r; this.arenaOn = false; this.inMatch = true; this.drop(this.stack); this.host.replaceChildren(); this.show(false);
    try { return await this.game.play(r, net as Parameters<GameApi['play']>[1]); } finally { this.inMatch = false; this.closeDialogs(); this.host.inert = false; this.show(true); }
  }
  // Plays and then opens the results screen, which carries on to `next`.
  async playThen(r: MatchRequest, arg: Record<string, unknown> = {}) {
    let o: MatchOutcome;
    try { o = await this.play(r); } catch (e) { console.error(e); this.toast('The match could not start.', { kind: 'bad', sub: 'Please try again.' }); this.draw(true); return; }
    const b = profile.level(), info = arg.info as QuickInfo | undefined, report = info && r.kind !== 'watch' ? applyQuickMatch(profile.save, toMatchResult(o), info) : null; if (report) profile.commit();
    this.home(); this.go('quick'); this.go('results', { request: r, outcome: o, report, reward: { level: b.level, k: b.k }, info, next: () => this.back(), ...arg });
  }
  // Puts the menus away for a career scene and draws the screen again afterwards.
  async cinema(el: HTMLElement, run: () => Promise<void>) {
    this.game.backdrop(false); this.watching = true; this.arenaOn = false; this.drop(this.stack); this.host.replaceChildren(); this.show(false); this.game.keyboard.enabled = false; this.box.append(el);
    try { await run(); } finally { this.watching = false; el.remove(); this.show(true); this.draw(true); }
  }
  get playing() { return this.request; }
  closeDialogs() { for (const d of [...this.dialogs]) d.close(null); }
  openPause() {
    if (!this.inMatch || this.open) return;
    this.game.pause(true); this.sound('select'); this.show(true); this.scrim.className = 'scrim full';
    this.stack.push({ name: 'pause', arg: this.request }); this.draw(false);
  }
  closePause() {
    while (this.stack.length && this.stack.at(-1)!.name !== 'pause') this.drop([this.stack.pop()]);
    if (this.stack.at(-1)?.name === 'pause') this.drop([this.stack.pop()]);
    this.host.replaceChildren(); this.show(false); this.applyLook();
  }
}
