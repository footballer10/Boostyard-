export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const sgn = (x: number) => (x < 0 ? -1 : 1);
export const TAU = Math.PI * 2;
export const wrap = (a: number) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
export const mod2pi = (a: number) => { a %= TAU; return a < 0 ? a + TAU : a; };
export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

// Small seeded random source, so a match can be replayed exactly.
export class Rng {
  private s: number;
  constructor(seed: number) { this.s = (Math.imul(seed + 1, 2654435761) >>> 0) || 1; for (let i = 0; i < 4; i++) this.next(); }
  next() { let s = this.s; s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; this.s = s; return s / 4294967296; }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  // roughly normal, spread 1, never beyond 3
  gauss() { return (this.next() + this.next() + this.next() + this.next() + this.next() + this.next() - 3) * 1.414; }
}
