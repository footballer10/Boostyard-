// Tiny helpers for building DOM. No framework.
export type Kid = Node | string | number | null | undefined | false | Kid[];
type Props = Record<string, unknown>;
function add(el: Element, kids: Kid[]) {
  for (const k of kids) { if (k === null || k === undefined || k === false) continue; if (Array.isArray(k)) add(el, k); else el.append(k instanceof Node ? k : String(k)); }
}
// h('button.big', { onclick, class, style, 'aria-label' }, ...children)
export function h<T extends HTMLElement = HTMLElement>(sel: string, props?: Props | null, ...kids: Kid[]): T {
  const [tag, ...cls] = sel.split('.');
  const el = document.createElement(tag || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (tag === 'button') (el as HTMLButtonElement).type = 'button';
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') { if (v) el.className += (el.className ? ' ' : '') + v; }
    else if (k === 'style') { for (const [a, b] of Object.entries(v as Record<string, string | number>)) a.startsWith('--') ? el.style.setProperty(a, String(b)) : ((el.style as unknown as Record<string, string>)[a] = String(b)); }
    else if (k.startsWith('on') || k === 'value' || k === 'tabIndex') (el as unknown as Props)[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  add(el, kids);
  return el as T;
}
export const put = (el: Element, ...kids: Kid[]) => { el.replaceChildren(); add(el, kids); return el; };
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const num = (n: number) => Math.round(n).toLocaleString('en-GB');
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const plural = (n: number, one: string, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
export const hoursText = (s: number) => (s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);
// Black or white text on a colour.
export function inkOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})/i.exec(hex); if (!m) return '#fff';
  const n = parseInt(m[1], 16), l = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] > 0.4 ? '#10142f' : '#ffffff';
}
export function countUp(el: HTMLElement, from: number, to: number, ms: number, fmt: (n: number) => string = num, tick?: () => void): Promise<void> {
  if (calm() || from === to) { el.textContent = fmt(to); return Promise.resolve(); }
  return new Promise((ok) => {
    const t0 = performance.now(); let last = 0;
    const f = (t: number) => {
      const k = clamp((t - t0) / ms, 0, 1), e = 1 - (1 - k) ** 3; el.textContent = fmt(from + (to - from) * e);
      if (tick && t - last > 70) { last = t; tick(); }
      if (k < 1 && el.isConnected) requestAnimationFrame(f); else { el.textContent = fmt(to); ok(); }
    };
    requestAnimationFrame(f);
  });
}
export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export function safeStore(key: string, v?: string | null): string | null {
  try { if (v === undefined) return localStorage.getItem(key); if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, v); return v; } catch { return null; }
}
