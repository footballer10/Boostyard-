// Small seeded random numbers. Same seed, same sequence, on every machine.
export type Rng = { next(): number; int(n: number): number; range(a: number, b: number): number; chance(p: number): boolean; pick<T>(a: readonly T[]): T; shuffle<T>(a: readonly T[]): T[] };
export function hash(...parts: (string | number)[]): number {
  let h = 2166136261;
  for (const ch of parts.join('|')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return h >>> 0;
}
export function rng(...parts: (string | number)[]): Rng {
  let a = hash(...parts);
  const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const int = (n: number) => Math.floor(next() * n);
  return {
    next, int, range: (x, y) => x + (y - x) * next(), chance: (p) => next() < p, pick: (l) => l[int(l.length)],
    shuffle: (l) => { const o = [...l]; for (let i = o.length - 1; i > 0; i--) { const j = int(i + 1); [o[i], o[j]] = [o[j], o[i]]; } return o; },
  };
}
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
