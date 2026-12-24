// Helpers shared by all car designs.
import { type D3, type P, rmax, or, cut, cylX, cylF, and, grow, hull, below, torusF, box, tube, side } from './sdf.ts';
import type { Part } from './mesh.ts';
import { M, type BodyMeta } from '../mats.ts';
export const WF = 51.25, WR = -33.75, GROUND = -17;

// Where a straight line meets a surface: from the front, from the rear, from the side, from above
const march = (g: (t: number) => number, a: number, b: number) => { const s = Math.sign(b - a) * 0.25; for (let t = a; (b - t) * s > 0; t += s) if (g(t) < 0) { let lo = t - s, hi = t; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (g(m) < 0) hi = m; else lo = m; } return hi; } return b; };
export const noseAt = (d: D3, x: number, y: number) => march(t => d(x, y, t), 90, 0);
export const tailAt = (d: D3, x: number, y: number) => march(t => d(x, y, t), -75, 0);
export const sideAt = (d: D3, y: number, f: number) => march(t => d(t, y, f), 60, 0);
export const topAt = (d: D3, x: number, f: number) => march(t => d(x, t, f), 62, -10);

export class Shell {
  cuts: D3[] = []; pock: { open: D3; depth: number }[] = []; label?: Part['label'];
  constructor(public kit: Kit, public mat: number, public base: D3, public cell?: number) {}
  // Set a piece of another material into the surface: `open` = where, `depth` = how far below the surface.
  inlay(open: D3, depth: number, mat: number, gap = 0.5, opt: Partial<Part> = {}): this {
    const b = this.base; this.pock.push({ open, depth });
    this.kit.parts.push({ mat, d: (x, y, f) => { const q = b(x, y, f); if (q > 5 || q < -9) return Math.abs(q) - 4; return Math.max(q + depth, -(q + depth + 3.6), open(x, y, f) - gap); }, cell: this.cell, ...opt }); return this;
  }
  // A plate standing slightly proud of the surface
  plate(open: D3, height: number, mat: number, r = 0.35): this {
    const b = this.base; this.kit.parts.push({ mat, d: (x, y, f) => { const q = b(x, y, f); if (q > 6 || q < -6) return Math.abs(q) - 4; return rmax(Math.max(-(q + 3), q - height), open(x, y, f), r); }, cell: this.cell }); return this;
  }
  cut(d: D3): this { this.cuts.push(d); return this; }
  solid(): D3 {
    const { base, cuts, pock } = this;
    return (x, y, f) => {
      const q = base(x, y, f); let v = q; if (q > 5) return q;
      for (const c of cuts) { const e = -c(x, y, f); if (e > v) v = e; }
      if (q > -5) for (const p of pock) { const g = q + p.depth + 0.7; if (g > v) { const e = Math.min(g, -p.open(x, y, f)); if (e > v) v = e; } }
      return v;
    };
  }
}
// Bulge around a wheel, ending where the side profile of the body ends
export const fender = (prof: P[], cy: number, cf: number, r: number, x0: number, x1: number, rd = 2.4): D3 => and(rd, cylX(cy, cf, r, x0, x1), side(prof));
export class Kit {
  parts: Part[] = []; shells: Shell[] = []; nozzles: BodyMeta['nozzles'] = [];
  constructor(public id: string, public wheel: BodyMeta['wheel']) {}
  add(mat: number, d: D3, opt: Partial<Part> = {}): this { this.parts.push({ mat, d, ...opt }); return this; }
  shell(mat: number, d: D3, cell?: number): Shell { const s = new Shell(this, mat, d, cell); this.shells.push(s); return s; }
  get cyF() { return this.wheel.fr + GROUND; } get cyR() { return this.wheel.rr + GROUND; }
  // Wheel openings, cut sharply so the dark inside starts at a clean edge
  arches(s: Shell, gapF = 2.6, gapR = 2.6, x0F = 0, lift = 1.2): this {
    const { fr, rr, fx, fw, rx, rw } = this.wheel, x0 = x0F || fx - fw / 2 - 6, x1 = rx - rw / 2 - 2, rf = fr + gapF, rb = rr + gapR, yf = this.cyF + lift, yr = this.cyR + lift;
    s.cut(cylX(yf, WF, rf, x0, 99)).cut(cylX(yr, WR, rb, x1, 99));
    s.label = (x, y, f) => this.inArch(x, y, f, yf, WF, rf, x0) || this.inArch(x, y, f, yr, WR, rb, x1) ? M.WELL : undefined;
    return this;
  }
  private inArch(x: number, y: number, f: number, cy: number, cf: number, r: number, x0: number) { return x > x0 - 0.3 && Math.hypot(y - cy, f - cf) < r + 0.05; }
  nozzle(x: number, y: number, f: number, r: number, len = 9, mat: number = M.METAL): this {
    this.nozzles.push([x, y, f - len * 0.55, r]); if (x > 0) this.nozzles.push([-x, y, f - len * 0.55, r]);
    const bell: D3 = (X, Y, F) => { const t = (f - F) / len, R = r * (0.86 + 0.2 * Math.max(0, t) ** 2); return Math.max(Math.hypot(X - x, Y - y) - R, F - f - 3, f - len - F); };
    const hole: D3 = (X, Y, F) => { const t = (f - F) / len, R = r * (0.68 + 0.2 * Math.max(0, t) ** 2); return Math.max(Math.hypot(X - x, Y - y) - R, F - (f - len * 0.35)); };
    this.add(mat, cut(0.25, bell, hole), { cell: 0.7 });
    this.add(M.NOZZLE, cylF(x, y, r * 0.74, f - len * 0.42, f - len * 0.2, 0.3), { cell: 0.8 });
    this.add(M.BLACK, or(0, torusF(x, y, f - 1.2, r * 0.98, 0.9)), { cell: 0.7 });
    return this;
  }
  finish(): Part[] {
    const out: Part[] = [];
    for (const s of this.shells) out.push({ mat: s.mat, d: s.solid(), label: s.label, cell: s.cell });
    return [...out, ...this.parts];
  }
  wheels(): D3 { const w = this.wheel; return or(0, cylX(this.cyF, WF, w.fr, w.fx - w.fw / 2, w.fx + w.fw / 2, 2), cylX(this.cyR, WR, w.rr, w.rx - w.rw / 2, w.rx + w.rw / 2, 2)); }
}
export { M, hull, or, and, cut, grow, below, box, tube, side };
