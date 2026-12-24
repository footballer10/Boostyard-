// The paint mask of a body: panel lines (red), second-colour pattern (green) and team areas (blue), drawn as flat
// side / top / front / rear views in game units. The baked mesh knows which view each triangle uses.
import * as THREE from 'three';
import type { Pattern } from '../../content/cosmetics';
export const AW = 288, AH = 216;                              // atlas size in game units
type Pt = [number, number];
export type Ctx = CanvasRenderingContext2D;
export interface View { line(p: Pt[], w?: number, close?: boolean): void; team(p: Pt[]): void; second(p: Pt[]): void; dot(u: number, v: number, r: number): void; slots(u: number, v: number, w: number, h: number, n: number, step: number, slant?: number): void; c: Ctx }
export interface Panels { side?(v: View): void; top?(v: View): void; front?(v: View): void; rear?(v: View): void; belt?: number }
// uv of a point: view 0 = side, 1 = top, 2 = front, 3 = rear
export function uvOf(view: number, x: number, y: number, f: number, out: { u: number; v: number }) {
  let a: number, b: number;
  if (view === 0) { a = (x >= 0 ? 0 : 144) + f + 64; b = 58 - y; } else if (view === 1) { a = f + 64; b = 72 + 56 - x; } else { a = 144 + 56 + x; b = (view === 2 ? 72 : 144) + 58 - y; }
  out.u = a / AW; out.v = 1 - b / AH;
}
const VIEWS: [keyof Panels, number, number, number, number, number, number][] = [ // name, clip x y w h, origin u, v
  ['side', 0, 0, 144, 72, 64, 58], ['side', 144, 0, 144, 72, 208, 58], ['top', 0, 72, 144, 112, 64, 128], ['front', 144, 72, 112, 72, 200, 130], ['rear', 144, 144, 112, 72, 200, 202]];
function view(c: Ctx): View {
  const path = (p: Pt[], close: boolean) => { c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); if (close) c.closePath(); };
  return {
    c,
    line(p, w = 0.75, close = false) { c.globalCompositeOperation = 'darken'; c.strokeStyle = '#00ffff'; c.lineWidth = w; c.lineJoin = 'round'; c.lineCap = 'round'; path(p, close); c.stroke(); },
    team(p) { c.globalCompositeOperation = 'lighter'; c.fillStyle = '#0000ff'; path(p, true); c.fill(); },
    second(p) { c.globalCompositeOperation = 'lighter'; c.fillStyle = '#00ff00'; path(p, true); c.fill(); },
    dot(u, v, r) { c.globalCompositeOperation = 'darken'; c.fillStyle = '#30ffff'; c.beginPath(); c.arc(u, v, r, 0, 7); c.fill(); },
    slots(u, v, w, h, n, step, slant = 0) { for (let i = 0; i < n; i++) this.line([[u + i * step, v], [u + i * step + slant, v + h]], w); },
  };
}
const rnd = (s: number) => { let a = s; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; };
function pattern(v: View, name: keyof Panels, p: Pattern, belt: number) {
  const c = v.c; c.globalCompositeOperation = 'lighter'; c.fillStyle = '#00ff00'; c.strokeStyle = '#00ff00';
  const R = (x: number, y: number, w: number, h: number) => c.fillRect(x, y, w, h);
  if (p === 'stripes') { if (name === 'top') { for (const s of [-1, 1]) { R(-70, s * 7.2 - 4.4, 160, 8.8); R(-70, s * 14.4 - 0.7, 160, 1.4); } } else if (name !== 'side') { for (const s of [-1, 1]) { R(s * 7.2 - 4.4, -20, 8.8, 90); R(s * 14.4 - 0.7, -20, 1.4, 90); } } }
  if (p === 'split') { if (name === 'top') return; R(-70, -20, 160, belt + 20); R(-70, belt + 1, 160, 1); }
  if (p === 'fade') { const top = name === 'top'; const g = top ? c.createLinearGradient(-50, 0, 76, 0) : c.createLinearGradient(-50, 0, 76, 0); g.addColorStop(0.1, '#000000'); g.addColorStop(0.95, '#00ff00'); c.fillStyle = name === 'rear' ? '#000000' : name === 'front' ? '#00f000' : g; R(-70, -60, 160, 120); }
  if (p === 'checker') { const s = 9; if (name === 'side') { for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) if ((i + j) & 1) R(-64 + i * s, belt - 14 + j * s * 0.72, s, s * 0.72); } else if (name === 'top') { for (let i = -8; i < 10; i++) for (let j = -3; j < 3; j++) if ((i + j) & 1 && (j === -1 || j === 0)) R(i * s, j * s, s, s); } }
  if (p === 'hex') { const s = 5.2; for (let i = -10; i < 14; i++) for (let j = -9; j < 9; j++) { const u = i * s * 1.5 + 0, w = (j + (i & 1) / 2) * s * 1.732, k = name === 'side' || name === 'top' ? Math.min(1, Math.max(0, (36 - u) / 60)) : name === 'rear' ? 1 : 0; const r = s * 0.95 * k; if (r < 0.5) continue; c.beginPath(); for (let q = 0; q < 6; q++) c.lineTo(u + r * Math.cos(q * Math.PI / 3), w + r * Math.sin(q * Math.PI / 3)); c.closePath(); c.fill(); } }
  if (p === 'camo') { const r = rnd(name === 'side' ? 77 : 5123); for (let i = 0; i < 16; i++) { const u = -60 + r() * 136, w = name === 'side' ? -8 + r() * 48 : -46 + r() * 92; c.beginPath(); const n = 9, s = 6 + r() * 6; const q: Pt[] = []; for (let k = 0; k < n; k++) { const a = k / n * 6.283, d = s * (0.55 + r() * 0.7); q.push([u + Math.cos(a) * d * 1.7, w + Math.sin(a) * d * 0.8]); } for (let k = 0; k <= n; k++) { const a = q[k % n], b = q[(k + 1) % n]; const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (k) c.quadraticCurveTo(a[0], a[1], m[0], m[1]); else c.moveTo(m[0], m[1]); } c.globalCompositeOperation = 'lighten'; c.fill(); } }
  if (p === 'bolt') { if (name === 'side') { c.beginPath(); for (const q of [[78, 12], [34, 21], [36, 15], [-4, 20], [0, 13], [-60, 21], [-60, 12], [6, 5], [2, 11], [40, 6], [38, 12], [78, 8]]) c.lineTo(q[0], q[1]); c.closePath(); c.fill(); } if (name === 'top') for (const s of [-1, 1]) { c.beginPath(); for (const q of [[80, 3], [40, 17], [44, 9], [8, 22], [10, 13], [-60, 30], [-60, 20], [16, 6], [12, 14], [48, 3], [44, 10]]) c.lineTo(q[0], q[1] * s); c.closePath(); c.fill(); } }
  if (p === 'flames') {
    const lick = (u0: number, y0: number, h: number, len: number, up: number) => { c.beginPath(); c.moveTo(u0, y0 - h / 2); c.bezierCurveTo(u0 - len * 0.35, y0 - h * 0.7, u0 - len * 0.5, y0 + up, u0 - len, y0 + up * 1.4); c.bezierCurveTo(u0 - len * 0.55, y0 + up + h * 0.7, u0 - len * 0.3, y0 + h * 0.75, u0, y0 + h / 2); c.fill(); };
    c.globalCompositeOperation = 'lighten';
    if (name === 'side') { R(64, -10, 20, 50); lick(68, 21, 10, 54, 1); lick(68, 14, 11, 84, 3); lick(68, 7, 11, 66, 4); lick(68, 0, 10, 48, 4); lick(20, 14, 6, 52, 3); }
    if (name === 'top') { R(66, -60, 30, 120); for (let i = -4; i <= 4; i++) lick(70, i * 9, 9.5, i & 1 ? 60 : 42, i * 0.7); }
    if (name === 'front') R(-60, -20, 120, 80);
  }
  if (p === 'burst') { const [u, w] = name === 'side' ? [70, 6] : name === 'top' ? [74, 0] : [0, 10]; for (let i = 0; i < 24; i += 2) { const a = i / 24 * 6.283, b = (i + 0.9) / 24 * 6.283; c.beginPath(); c.moveTo(u, w); c.lineTo(u + 200 * Math.cos(a), w + 200 * Math.sin(a)); c.lineTo(u + 200 * Math.cos(b), w + 200 * Math.sin(b)); c.fill(); } }
}
const cache = new Map<string, THREE.CanvasTexture>();
export function maskTexture(id: string, pat: Pattern, size: number): THREE.CanvasTexture {
  const key = id + pat + size, got = cache.get(key); if (got) return got;
  const cv = document.createElement('canvas'); cv.width = size; cv.height = size * AH / AW; const c = cv.getContext('2d')!, k = size / AW, p = PANELS[id] ?? {};
  c.fillStyle = '#ff0000'; c.fillRect(0, 0, cv.width, cv.height);
  for (const [name, x, y, w, h, ou, ov] of VIEWS) {
    c.save(); c.setTransform(k, 0, 0, k, 0, 0); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(ou, ov); c.scale(1, -1);
    const v = view(c); if (pat !== 'none') { c.save(); pattern(v, name, pat, p.belt ?? 12); c.restore(); }
    const draw = p[name]; if (typeof draw === 'function') (draw as (v: View) => void)(v);
    c.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; cache.set(key, t); return t;
}
const sym = (f: (s: number) => void) => { f(1); f(-1); };

// Coordinates: side and top (forward, up / sideways), front and rear (sideways, up).
export const PANELS: Record<string, Panels> = {
  kicker: {
    belt: 11,
    side(v) {
      v.line([[-8, 26], [-8, 22], [-9.5, 6], [-13, -3], [22, -3], [25, 4], [25, 17], [22, 23], [16, 26]]);   // door
      v.line([[25, 17], [33, 20]]); v.line([[-49, 12.5], [-36, 22], [-36, 25.5]]);
      v.line([[-25, 21.4], [-19.4, 21.4], [-19.4, 16.6], [-25, 16.6]], 0.45, true);
    },
    top(v) {
      sym(s => { v.line([[27, 33.5 * s], [44, 32 * s], [66, 25 * s]]); v.line([[-7, 10 * s], [-32, 10 * s]], 0.4); });
      v.line([[66, -25], [67.5, 0], [66, 25]]); v.line([[-6, -22], [-6, 22]], 0.4); v.line([[-33, -10], [-33, 10]], 0.4);
      v.team([[-60, -11], [3, -11], [6, 0], [3, 11], [-60, 11]]);
    },
    rear(v) { v.line([[-34, 13], [-31, 9], [31, 9], [34, 13]]); v.line([[-34, 13], [-34, 25], [-30, 27]]); v.line([[34, 13], [34, 25], [30, 27]]); v.team([[-60, 22.4], [-60, 13], [-36, 13], [-32, 8.5], [32, 8.5], [36, 13], [60, 13], [60, 22.4]]); },
  },
  brawler: {
    belt: 14,
    side(v) { v.line([[-9, 30], [-9, 6], [-12, 0], [26, 0], [29, 10], [28, 29]]); v.line([[-14, 28], [-14, 4]]); v.line([[28, 21], [36, 24]]); },
    top(v) { sym(s => v.line([[27, 31 * s], [50, 31 * s], [70, 28 * s]])); v.line([[70, -28], [71, 0], [70, 28]]); },
  },
  dunebug: { belt: 9, side(v) { v.line([[30, 21], [32, 4], [28, -4]]); v.line([[-9, 8], [24, 9]]); }, top(v) { v.line([[44, -22], [46, 0], [44, 22]]); } },
  talon: {
    belt: 9,
    side(v) { v.line([[-14, 26], [-15, 6], [-10, -2], [22, -2], [26, 8], [20, 21]]); v.line([[-56, 12], [-50, 14]]); },
    top(v) { sym(s => { v.line([[38, 5 * s], [58, 7 * s], [74, 24 * s]]); v.line([[-46, 22 * s], [-14, 17 * s]]); }); v.team([[-60, -3.2], [80, -3.2], [80, 3.2], [-60, 3.2]]); },
  },
  comet: { belt: 9, side(v) { v.line([[36, 26], [36, 4]], 0.6); v.line([[-22, 26], [-22, 8]], 0.6); v.slots(42, 18, 0.9, -7, 6, 2.6, -1.5); v.team([[-60, 8.4], [-24, 9.2], [-24, 12.2], [-60, 11.4]]); }, top(v) { v.line([[36, -24], [36, 24]], 0.6); v.line([[37, 0], [74, 0]], 0.5); } },
  bulwark: {
    belt: 20,
    side(v) { v.line([[-52, 18], [36, 18]]); v.line([[-24, 18], [-24, 2]]); v.line([[27, 30], [30, 18], [30, 6]]); },
    top(v) { v.line([[40, -34], [40, 34]]); sym(s => { v.line([[40, 26 * s], [66, 24 * s]]); }); v.line([[66, -24], [66, 24]]); v.slots(46, -8, 1, 16, 4, 4); },
  },
  lumen: { belt: 13, side(v) { v.line([[-8, 25], [-11, 12], [-6, 1], [24, 1], [29, 12], [22, 24]]); }, top(v) { v.line([[52, -34], [58, -16], [59, 0], [58, 16], [52, 34]]); } },
  nimbus: {
    belt: 28,
    side(v) { v.line([[17, 48], [17, 18]]); v.line([[-52, 20.6], [-8, 20.6]], 0.6); v.line([[-20.7, 21], [-20.7, 44]], 0.6); v.line([[-35.2, 21], [-35.2, 44]], 0.6); },
    top(v) { sym(s => v.line([[-52, 20 * s], [-10, 20 * s]])); },
  },
};
