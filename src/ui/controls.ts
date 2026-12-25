import { h, clamp } from './dom';
import type { Kid } from './dom';
import { icon } from './icons';
import { onAct, onNudge } from './nav';

export interface BtnOpts { icon?: string; kind?: 'primary' | 'plain' | 'danger' | 'ghost'; sub?: Kid; first?: boolean; off?: boolean; cls?: string; sound?: string; key?: string }
export function btn(label: Kid, go: () => void, o: BtnOpts = {}): HTMLButtonElement {
  return h<HTMLButtonElement>('button.btn', { class: `${o.kind || 'plain'} ${o.cls || ''}`, onclick: go, 'data-first': o.first, 'aria-disabled': o.off ? 'true' : undefined, 'data-sound': o.sound || (o.off ? 'error' : undefined) },
    o.icon && icon(o.icon), h('span.btn-t', null, label, o.sub && h('small', null, o.sub)), o.key && h('kbd', null, o.key));
}
export const key = (t: string) => h('kbd', null, t);
export interface Opt<T> { v: T; t: string; note?: string }
export interface RowCtl { el: HTMLElement; set(v: unknown): void; help: string }
const row = (cls: string, label: string, ctl: Kid, help = '') => h(`div.row.${cls}`, { tabIndex: 0, 'data-help': help }, h('span.row-l', null, label), h('span.row-c', null, ctl));

// ◀ value ▶
export function stepper<T>(label: string, opts: Opt<T>[], v: T, on: (v: T) => void, help = '', wrap = true): HTMLElement & { value(v: T): void; options(o: Opt<T>[], v: T): void } {
  let i = Math.max(0, opts.findIndex((o) => o.v === v));
  const val = h('b.step-v'), pips = h('span.pips');
  const step = (d: number) => { const n = opts.length; const j = wrap ? (i + d + n) % n : clamp(i + d, 0, n - 1); if (j === i) return; i = j; draw(); on(opts[i].v); };
  const mk = (d: -1 | 1) => h('span.step-a', { onclick: (e: Event) => { e.stopPropagation(); step(d); el.dispatchEvent(new CustomEvent('tick', { bubbles: true })); } }, icon(d < 0 ? 'left' : 'right'));
  const el = row('step', label, [mk(-1), h('span.step-m', null, val, pips), mk(1)], help) as HTMLElement & { value(v: T): void; options(o: Opt<T>[], v: T): void };
  const draw = () => { val.textContent = opts[i].t; pips.replaceChildren(...(opts.length <= 10 && opts.length > 1 ? opts.map((_, k) => h(`i${k === i ? '.on' : ''}`)) : [])); if (opts[i].note !== undefined) el.dataset.help = opts[i].note || help; };
  el.setAttribute('role', 'spinbutton'); el.setAttribute('aria-label', label);
  el.onclick = () => step(1); onAct(el, () => step(1)); onNudge(el, (d) => step(d));
  el.value = (nv) => { i = Math.max(0, opts.findIndex((o) => o.v === nv)); draw(); };
  el.options = (o, nv) => { opts = o; i = Math.max(0, o.findIndex((x) => x.v === nv)); draw(); };
  draw(); return el;
}
export function slider(label: string, min: number, max: number, stepBy: number, v: number, on: (v: number) => void, fmt: (v: number) => string = String, help = ''): HTMLElement & { value(v: number): void } {
  const fill = h('i.sl-f'), knob = h('i.sl-k'), bar = h('span.sl', null, fill, knob), val = h('b.sl-v');
  const el = row('slide', label, [bar, val], help) as HTMLElement & { value(v: number): void };
  const snap = (x: number) => +clamp(Math.round((x - min) / stepBy) * stepBy + min, min, max).toFixed(4);
  const draw = () => { const k = (v - min) / (max - min); fill.style.transform = `scaleX(${k})`; knob.style.left = `${k * 100}%`; val.textContent = fmt(v); el.setAttribute('aria-valuetext', fmt(v)); };
  const set = (x: number, tell = true) => { x = snap(x); if (x === v) return; v = x; draw(); if (tell) on(v); };
  el.setAttribute('role', 'slider'); el.setAttribute('aria-label', label);
  onNudge(el, (d) => { set(v + d * stepBy); });
  const from = (e: PointerEvent) => { const r = bar.getBoundingClientRect(); set(min + clamp((e.clientX - r.left) / r.width, 0, 1) * (max - min)); };
  bar.onpointerdown = (e) => { bar.setPointerCapture(e.pointerId); from(e); bar.onpointermove = from; };
  bar.onpointerup = bar.onpointercancel = () => { bar.onpointermove = null; };
  el.value = (x) => set(x, false); draw(); return el;
}
export function toggle(label: string, v: boolean, on: (v: boolean) => void, help = ''): HTMLElement & { value(v: boolean): void } {
  const t = h('b.tog-t'), el = row('sw', label, [t, h('span.tog', null, h('i'))], help) as HTMLElement & { value(v: boolean): void };
  const draw = () => { t.textContent = v ? 'On' : 'Off'; el.classList.toggle('on', v); el.setAttribute('aria-checked', String(v)); };
  const flip = () => { v = !v; draw(); on(v); };
  el.setAttribute('role', 'switch'); el.setAttribute('aria-label', label); el.onclick = flip; onAct(el, flip);
  onNudge(el, (d) => { if ((d > 0) === v) return; flip(); });
  el.value = (x) => { v = x; draw(); }; draw(); return el;
}
export interface Tab { id: string; name: string; icon?: string; badge?: number | string | null }
export interface Tabs { el: HTMLElement; go(id: string): void; step(d: number): void; id: string; badge(id: string, n: number | string | null): void }
export function tabs(list: Tab[], id: string, on: (id: string) => void): Tabs {
  const bs = list.map((t) => h('button.tab', { role: 'tab', onclick: () => api.go(t.id), 'data-id': t.id }, t.icon && icon(t.icon), h('span', null, t.name), h('em.badge', { hidden: !t.badge }, t.badge)));
  const el = h('div.tabs', { role: 'tablist', 'data-group': '' }, h('kbd.tab-k', { 'data-pad': 'LB' }, 'Q'), bs, h('kbd.tab-k', { 'data-pad': 'RB' }, 'E'));
  const mark = () => bs.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.id === api.id)));
  const api: Tabs = {
    el, id, go(n) { if (n === api.id) return; api.id = n; mark(); on(n); }, step(d) { const i = list.findIndex((t) => t.id === api.id); api.go(list[(i + d + list.length) % list.length].id); },
    badge(n, v) { const b = bs.find((x) => x.dataset.id === n)?.querySelector<HTMLElement>('.badge'); if (b) { b.textContent = v === null ? '' : String(v); b.hidden = !v; } },
  };
  mark(); return api;
}
export const bar = (k: number, cls = '') => h('span.bar', { class: cls }, h('i', { style: { transform: `scaleX(${clamp(k, 0, 1)})` } }));
export const stars = (n: number, of = 5) => h('span.stars', { 'aria-label': `${n} of ${of} stars` }, Array.from({ length: of }, (_, i) => icon('star', i < Math.round(n) ? 'on' : '')));
export const coins = (n: number | string, plus = false) => h('span.coins', null, icon('coin'), `${plus && Number(n) > 0 ? '+' : ''}${typeof n === 'number' ? n.toLocaleString('en-GB') : n}`);
export const chip = (t: Kid, cls = '', ic?: string) => h('span.chip', { class: cls }, ic && icon(ic), t);
// dark letters on light crests, light letters on dark ones
const light = (c: string) => { const m = /^#(..)(..)(..)/.exec(c); return !!m && parseInt(m[1], 16) * 0.3 + parseInt(m[2], 16) * 0.59 + parseInt(m[3], 16) * 0.11 > 150; };
export const crest = (short: string, c: [string, string] | string[], big = false) => h('span.crest', { class: `${big ? 'big' : ''}${light(c[0]) ? ' lt' : ''}`, style: { '--a': c[0], '--b': c[1] || c[0] } }, h('b', null, short.slice(0, 3)));
export function empty(ic: string, title: string, text: string, ...kids: Kid[]) { return h('div.empty', null, icon(ic), h('h3', null, title), h('p', null, text), kids); }
