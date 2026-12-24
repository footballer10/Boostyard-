import type { Sound } from './bank';
// Stand-in sounds for files that are missing or cannot be decoded: a falling or rising tone plus filtered noise.
export function synth(ctx: BaseAudioContext, s: Sound): AudioBuffer {
  const [d, f0, f1, td, tg, ng, nd, nc] = s.f, sr = 32000, n = Math.floor((s.loop && d === s.loop ? s.loop : d) * sr), b = ctx.createBuffer(1, n, sr), o = b.getChannelData(0);
  const a = 1 - Math.exp((-2 * Math.PI * Math.max(200, nc)) / sr), loop = !!s.loop; let ph = 0, lp = 0, hp = 0, seed = 12345, peak = 1e-6;
  for (let i = 0; i < n; i++) {
    const t = i / sr, k = td ? Math.exp(-t / td) : 1; ph += (f0 ? f1 + (f0 - f1) * Math.exp((-t * 4) / d) : 0) / sr;
    seed = (seed * 1664525 + 1013904223) >>> 0; lp += a * (seed / 2147483648 - 1 - lp); hp += 0.02 * (lp - hp);
    const w = ph % 1, tone = Math.sin(6.2832 * w) + 0.35 * Math.sin(12.566 * w) + (loop ? 0.25 * Math.sin(18.85 * w) : 0);
    o[i] = tone * k * tg * 0.6 + (lp - hp) * (nd ? Math.exp(-t / nd) : 1) * ng * 1.6; peak = Math.max(peak, Math.abs(o[i]));
  }
  if (loop) { const x = Math.min(n >> 2, sr >> 2); for (let i = 0; i < x; i++) { const w = i / x; o[i] = o[i] * w + o[n - x + i] * (1 - w); } for (let i = 0; i < n; i++) o[i] *= 0.6 / peak; const c = ctx.createBuffer(1, n - x, sr); c.copyToChannel(o.subarray(0, n - x), 0); return c; }
  const e = Math.min(n, sr / 100); for (let i = 0; i < n; i++) o[i] *= (0.85 / peak) * Math.min(1, i / 40) * Math.min(1, (n - i) / e);
  return b;
}
