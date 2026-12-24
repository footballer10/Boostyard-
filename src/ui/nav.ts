// Moves the highlight around any screen with arrows or WASD. Real DOM focus is used, so there is always exactly one highlighted thing.
const SEL = 'button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), textarea:not([disabled]), [tabindex="0"]';
const nudges = new WeakMap<Element, (dir: -1 | 1) => boolean | void>(), acts = new WeakMap<Element, () => void>();
// Left and right change this control instead of moving away from it. Return false to let the highlight move.
export const onNudge = (el: Element, f: (dir: -1 | 1) => boolean | void) => { nudges.set(el, f); };
export const onAct = (el: Element, f: () => void) => { acts.set(el, f); };
export const act = (el: Element) => acts.get(el)?.();
export type Dir = 'up' | 'down' | 'left' | 'right';
const visible = (r: DOMRect) => r.width > 0 && r.height > 0;
export function focusables(root: HTMLElement): HTMLElement[] { return [...root.querySelectorAll<HTMLElement>(SEL)].filter((e) => !e.closest('[inert]') && visible(e.getBoundingClientRect())); }
export function focus(el: HTMLElement | null | undefined) {
  if (!el) return;
  el.focus({ preventScroll: true });
  // keep a margin around the highlight inside scrolling lists
  for (let p = el.parentElement; p; p = p.parentElement) {
    const cs = p.scrollHeight > p.clientHeight + 1 ? getComputedStyle(p).overflowY : '';
    if (cs === 'auto' || cs === 'scroll') {
      const a = el.getBoundingClientRect(), b = p.getBoundingClientRect(), m = Math.min(70, b.height * 0.18);
      if (a.top < b.top + m) p.scrollTop -= b.top + m - a.top; else if (a.bottom > b.bottom - m) p.scrollTop += Math.min(a.bottom - b.bottom + m, a.top - b.top - m);
    }
    const cx = p.scrollWidth > p.clientWidth + 1 ? getComputedStyle(p).overflowX : '';
    if (cx === 'auto' || cx === 'scroll') { const a = el.getBoundingClientRect(), b = p.getBoundingClientRect(); if (a.left < b.left + 30) p.scrollLeft -= b.left + 30 - a.left; else if (a.right > b.right - 30) p.scrollLeft += a.right - b.right + 30; }
  }
}
export function move(root: HTMLElement, dir: Dir): boolean {
  const cur = document.activeElement as HTMLElement | null, all = focusables(root);
  if (!all.length) return false;
  if (!cur || !root.contains(cur) || cur === root) { focus(all.find((e) => e.hasAttribute('data-first')) || all[0]); return true; }
  if (dir === 'left' || dir === 'right') { const n = nudges.get(cur); if (n && n(dir === 'left' ? -1 : 1) !== false) return true; }
  const a = cur.getBoundingClientRect(), horiz = dir === 'left' || dir === 'right', s = dir === 'left' || dir === 'up' ? -1 : 1;
  const group = cur.closest('[data-group]');
  let best: HTMLElement | null = null, bs = Infinity;
  for (const e of all) {
    if (e === cur || cur.contains(e) || e.contains(cur)) continue;
    const b = e.getBoundingClientRect();
    const gap = horiz ? (s > 0 ? b.left - a.right : a.left - b.right) : s > 0 ? b.top - a.bottom : a.top - b.bottom;
    if (gap < -6) continue;
    const lo = horiz ? Math.max(a.top, b.top) : Math.max(a.left, b.left), hi = horiz ? Math.min(a.bottom, b.bottom) : Math.min(a.right, b.right);
    const over = hi - lo, off = over > 4 ? 0 : -over + 8;
    if (horiz && off > a.height * 3) continue;
    const mid = horiz ? Math.abs(b.top + b.height / 2 - a.top - a.height / 2) : Math.abs(b.left - a.left);
    let score = Math.max(0, gap) + off * (horiz ? 6 : 2.2) + mid * 0.12;
    if (group && e.closest('[data-group]') !== group) score += horiz ? 30 : 40;
    if (score < bs) { bs = score; best = e; }
  }
  if (!best) return false;
  // entering a tab bar or a list with a chosen item lands on that item
  const g = best.closest('[data-group]');
  if (g && g !== group) { const on = g.querySelector<HTMLElement>('[aria-selected="true"], [aria-pressed="true"], [data-home]'); if (on && visible(on.getBoundingClientRect())) best = on; }
  focus(best); return true;
}
export const DIRS: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
