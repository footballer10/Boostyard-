// Rank badges, drawn in code: a bevelled metal plate per rank, lit from the top left, with three lamps below for the step.
import { RANKS, rankOf, stepName } from '../career/index';
import type { RankChange } from '../career/index';
import { countUp, h, wait } from './dom';
import { svg } from './icons';

type P = [number, number];
const TAU = Math.PI * 2, C = 60, CY = 54;
const ring = (n: number, r: (i: number) => number, turn = 0): P[] => Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * TAU - Math.PI / 2, q = r(i); return [C + Math.cos(a) * q, CY + Math.sin(a) * q]; });
const cog = (teeth: number, R: number, r: number): P[] => { const o: P[] = [], w = TAU / teeth; for (let i = 0; i < teeth; i++) for (const [k, q] of [[-0.3, r], [-0.19, R], [0.19, R], [0.3, r]] as P[]) { const a = (i + k) * w - Math.PI / 2; o.push([C + Math.cos(a) * q, CY + Math.sin(a) * q]); } return o; };
const shield: P[] = [[60, 12], [94, 22], [92, 58], [80, 80], [60, 95], [40, 80], [28, 58], [26, 22]];
const mix = (a: string, b: string, t: number) => { const n = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), x = n(a), y = n(b); return `#${x.map((v, i) => Math.round(v + (y[i] - v) * Math.max(0, Math.min(1, t))).toString(16).padStart(2, '0')).join('')}`; };
const pts = (l: P[]) => l.map((p) => p.map((v) => +v.toFixed(1)).join(' ')).join('L');
// dark, mid, light: the metal. face: the inner plate. mark: the picture on it.
interface Look { shape: P[]; inset: number; dark: string; mid: string; light: string; face: string; mark: string; art: string; wings: 0 | 1 | 2 | 3 }
const LOOKS: Look[] = [
  { shape: ring(6, () => 43), inset: 0.74, dark: '#4d2413', mid: '#95502c', light: '#cf8650', face: '#6b351d', mark: '#e6a673', wings: 0,
    art: '<path fill-rule="evenodd" d="M60 34 77.300 44v20L60 74 42.700 64V44zM60 44a10 10 0 1 0 0 20 10 10 0 0 0 0-20z"/>' },
  { shape: ring(12, () => 43, TAU / 24), inset: 0.8, dark: '#59657a', mid: '#94a3b8', light: '#dfe8f2', face: '#6d7b91', mark: '#eef4fb', wings: 0,
    art: '<path fill-rule="evenodd" d="M46 38h28v32H46zM51 44v5h18v-5zm0 9v3h18v-3zm0 7v5h18v-5z"/><path d="M43 33h34v7H43zM43 68h34v7H43z"/>' },
  { shape: cog(9, 46, 37), inset: 0.74, dark: '#6d2b12', mid: '#c8642f', light: '#ffb27c', face: '#8c3c1b', mark: '#ffd0a6', wings: 0,
    art: '<path d="M55 31h10v7h-10zM51 40h18v6H51zM53 48h14v5H53zM49 55h22v9H49zM54 66h12v4h-5v7h-2v-7h-5z"/>' },
  { shape: shield, inset: 0.78, dark: '#26364f', mid: '#56718f', light: '#a9c3dc', face: '#33496a', mark: '#dceaf8', wings: 0,
    art: '<path d="M43 36h34v7H43zM43 45h34v5H43zM45 52h30v9H45zM55 61h10v9H55zM60 66a8 8 0 1 1 0 16 8 8 0 0 1 0-16z"/>' },
  { shape: shield, inset: 0.78, dark: '#5c6c8f', mid: '#b7c6e2', light: '#ffffff', face: '#2b3a66', mark: '#ffffff', wings: 1,
    art: '<path fill-rule="evenodd" d="M60 30a22 22 0 1 0 0 44 22 22 0 0 0 0-44zm0 6a16 16 0 1 1 0 32 16 16 0 0 1 0-32z"/><path d="m60 38 4 9 9.500 1-7 6.500 2 9.500-8.500-5-8.500 5 2-9.500-7-6.500 9.500-1z"/>' },
  { shape: ring(6, () => 44), inset: 0.76, dark: '#1b1c8c', mid: '#3f5cff', light: '#8fd0ff', face: '#1a1a66', mark: '#7ff0ff', wings: 2,
    art: '<path d="M62 27c3 10 17 17 17 32a19 19 0 0 1-38 0c0-8 5-12 7-19 4 3 5 6 6 9 5-6 8-13 8-22z"/><path fill="#ffffff" d="M61 50c2 6 8 8 8 15a9 9 0 0 1-18 0c0-4 2-6 3-9 2 1 3 2 4 4 2-3 3-6 3-10z"/>' },
  { shape: ring(16, (i) => (i % 2 ? 34 : i % 4 ? 42 : 49)), inset: 0.7, dark: '#8a1450', mid: '#ff4f7b', light: '#ffc36b', face: '#5a0f52', mark: '#ffe08a', wings: 2,
    art: '<path d="m60 31 6.500 15.500L82 53l-15.500 6.500L60 75l-6.500-15.500L38 53l15.500-6.500z"/><path fill="#ffffff" d="m60 42 3.300 7.700L71 53l-7.700 3.300L60 64l-3.300-7.700L49 53l7.700-3.300z"/>' },
  { shape: ring(8, () => 45, TAU / 16), inset: 0.79, dark: '#9a5a00', mid: '#ffc02e', light: '#fff3b0', face: '#2a1a5e', mark: '#ffd12b', wings: 3,
    art: '<path fill-rule="evenodd" d="M57 34h6v4h-6zM48 40h24l2 4H46zM45 46h30l4 24H41zM76 48c10-1 10 14 2 16l-1-4c4-1 4-8 0-8zM44 52l-3 10-10-13 5-1 5 5z"/><path fill="#ffffff" d="M50 50h5l-1 15h-6z"/>' },
];
const FEATHERS: Record<1 | 2 | 3, string[]> = {
  1: ['M30 40 6 30l5 11 20 9z', 'M31 53l-20-7 5 10 17 7z'],
  2: ['M30 33 1 17l5 14 25 13z', 'M30 47 5 35l5 12 21 10z', 'M32 61l-20-9 5 10 18 8z'],
  3: ['M30 29-3 6l5 16 28 18z', 'M29 42 0 25l5 14 25 14z', 'M30 55 5 42l5 12 22 11z', 'M34 68l-20-9 5 10 19 8z'],
};
function draw(rank: number, step: number, lamps: boolean): string {
  const L = LOOKS[rank], n = L.shape.length, inn = L.shape.map(([x, y]): P => [C + (x - C) * L.inset, CY + (y - CY) * L.inset]); let o = '';
  if (L.wings) for (const side of [1, -1]) o += `<g transform="translate(${side < 0 ? 120 : 0} 0) scale(${side} 1)">${FEATHERS[L.wings].map((d, i) => `<path fill="${mix(L.mid, side > 0 ? L.light : L.dark, 0.55 - i * 0.14)}" stroke="#0c1030" stroke-width="2" stroke-linejoin="round" d="${d}"/>`).join('')}</g>`;
  if (rank === 7) o += `<path fill="#ffd12b" stroke="#0c1030" stroke-width="2" stroke-linejoin="round" d="m42 13-5-16 13 8L60-9l10 14 13-8-5 16z"/>`;
  o += `<path fill="#0c1030" stroke="#0c1030" stroke-width="5" stroke-linejoin="round" d="M${pts(L.shape)}z"/>`;
  for (let i = 0; i < n; i++) {   // each edge is a facet, lit by how much it faces the top left
    const a = L.shape[i], b = L.shape[(i + 1) % n], nx = b[1] - a[1], ny = a[0] - b[0], d = Math.hypot(nx, ny) || 1, lit = ((nx / d) * -0.5 + (ny / d) * -0.866 + 1) / 2, c = lit > 0.5 ? mix(L.mid, L.light, (lit - 0.5) * 2) : mix(L.dark, L.mid, lit * 2);
    o += `<path fill="${c}" stroke="${c}" stroke-width=".4" d="M${pts([a, b, inn[(i + 1) % n], inn[i]])}z"/>`;
  }
  o += `<path fill="${L.face}" d="M${pts(inn)}z"/>`;
  const lo = inn.filter((q) => q[1] >= CY - 1); if (lo.length > 2) o += `<path fill="#000" opacity=".16" d="M${pts(lo)}z"/>`;
  o += `<g fill="#0c1030" opacity=".45" transform="translate(0 2.500)">${L.art.replace(/ fill="#ffffff"/g, '')}</g><g fill="${L.mark}">${L.art}</g>`;
  if (lamps) for (let i = 0; i < 3; i++) { const x = 42 + i * 18, on = i <= step; o += `<path stroke="#0c1030" stroke-width="2.500" fill="${on ? mix(L.mid, L.light, 0.7) : '#2b3366'}" d="M${x} 101l7.500 7.500-7.500 7.500-7.500-7.500z"/>${on ? `<path fill="#fff" opacity=".55" d="M${x} 103.500l5 5h-10z"/>` : ''}`; }
  return o;
}
const UNRANKED = '<path fill="#28306f" stroke="#5a66b8" stroke-width="4" stroke-dasharray="9 7" d="M60 12 97 33v42L60 96 23 75V33z"/><path fill="#b3bce6" d="M60 32c9 0 15 5 15 12.500 0 6-3.500 8.500-7 11-2.500 1.800-3.500 3-3.500 6.500h-9c0-7 2.500-9.500 6-12 2.500-1.700 4-2.800 4-5s-2-4-5.500-4-6 2-6.500 5.500l-9-1.500C45.500 37.500 51 32 60 32zM55 67h10v9H55z"/>';
// step: 0..23, or -1 for no rank yet
export function rankBadge(step: number, cls = '', lamps = true): SVGSVGElement {
  const s = svg('-6 -11 132 130', step < 0 ? UNRANKED : draw(rankOf(step), step % 3, lamps), `rkb ${cls}`); s.setAttribute('role', 'img'); s.setAttribute('aria-label', step < 0 ? 'No rank yet' : stepName(step)); return s;
}
export const rankColour = (step: number) => (step < 0 ? '#5a66b8' : LOOKS[rankOf(step)].mid);
export const rankLight = (step: number) => (step < 0 ? '#b3bce6' : LOOKS[rankOf(step)].light);
export const rankTitle = (step: number) => (step < 0 ? 'Not ranked yet' : stepName(step));

// The ladder part of the results page: badge, bar and where the points came from.
export function rankPanel(c: RankChange, seen: boolean, sound: (k: string) => void): HTMLElement {
  const frac = (p: number, step: number) => (step < 0 ? 0 : Math.max(0, Math.min(1, (p - step * 100) / 100))), fill = h('i'), pts = h('b.rkp-d', { class: c.delta < 0 ? 'down' : '' }), slot = h('div.rkp-b', null, rankBadge(seen ? c.stepAfter : c.stepBefore)), name = h('b.rkp-n', null, rankTitle(seen ? c.stepAfter : c.stepBefore));
  const placing = c.placed < 5, end = () => { fill.style.transform = `scaleX(${placing ? c.placed / 5 : frac(c.after, c.stepAfter)})`; };
  const el = h('div.slab.pad.hi.rkp', null, slot, h('div.rkp-t', null, h('div.rkp-h', null, name, pts), h('span.bar', null, fill), h('p', null, c.text || (c.stepAfter >= 23 ? 'The top of the ladder.' : `${Math.max(0, (c.stepAfter + 1) * 100 - c.after)} points to ${rankTitle(c.stepAfter + 1)}.`))), h('ul.rkp-l', null, c.lines.map((l) => h('li', null, l.label, h('b', null, `${l.n > 0 ? '+' : ''}${l.n}`)))));
  const d = `${c.delta > 0 ? '+' : ''}${c.delta}`; if (placing || c.move === 'placed') { pts.hidden = true; el.querySelector('.rkp-l')!.remove(); }
  if (seen) { pts.textContent = d; end(); return el; }
  fill.style.transform = `scaleX(${placing ? (c.placed - 1) / 5 : frac(c.before, c.stepBefore)})`; pts.textContent = '0';
  void (async () => {
    await wait(700); if (!el.isConnected) return; void countUp(pts, 0, c.delta, 900, (n) => `${n > 0 ? '+' : ''}${Math.round(n)}`);
    const up = c.stepAfter > c.stepBefore; if (up && c.stepBefore >= 0) { fill.style.transform = 'scaleX(1)'; await wait(750); if (!el.isConnected) return; fill.style.transition = 'none'; fill.style.transform = 'scaleX(0)'; void fill.offsetWidth; fill.style.transition = ''; }
    if (c.stepAfter !== c.stepBefore) { slot.replaceChildren(rankBadge(c.stepAfter)); name.textContent = rankTitle(c.stepAfter); slot.classList.add(up ? 'up' : 'dn'); if (up) sound('levelup'); }
    end();
  })();
  return el;
}
export const rankLadder = (at: number) => h('div.rkl', null, RANKS.map((r, i) => h('div', { class: at >= 0 && rankOf(at) === i ? 'on' : at >= 0 && rankOf(at) > i ? 'past' : '' }, rankBadge(i * 3, '', false), h('b', null, r.name))));
