// COMET 62: retro racer. Cigar body, teardrop fenders, open cockpit with a wrap screen, dorsal fin, jet tail.
import { Kit, M, WF, WR, topAt, sideAt } from '../kit.ts';
import { type P, type D3, hull, or, and, box, tube, side, cylF, cylX, ahead, above, below, inside, ball, cut, torusF, ellF } from '../sdf.ts';
export default () => {
  const k = new Kit('comet', { fr: 17.5, rr: 18.5, fx: 37.5, rx: 37.5, fw: 14, rw: 15 });
  const rad = [[-62, 12], [-50, 17], [-30, 22.6], [0, 25.4], [30, 24.4], [55, 20], [72, 14.5], [78, 12.6]] as [number, number][];
  const cig = ellF(rad, 1.12, 0.78, 10.5), fus: D3 = and(1.5, cig, x => x - 99, (_x, _y, f) => f - 77, (_x, _y, f) => -58 - f);
  const drop = (cy: number, cf: number, L0: number, L1: number, h: number, x: number, w: number): D3 => (X, y, f) => { const u = f - cf, L = u > 0 ? L1 : L0, a = u / L, b = (y - cy) / h, c = (X - x) / w, r = Math.sqrt(a * a + b * b + Math.abs(c) ** 2.6), g = Math.sqrt((a / L) ** 2 + (b / h) ** 2 + (c / w) ** 2) / Math.max(r, 0.05); return (r - 1) / Math.max(g, 1 / 40); };
  const fF = and(1.4, drop(-1, WF - 2, 38, 25.5, 24.6, 36, 10.6), above(-5)), fR = and(1.4, drop(-1, WR + 3, 29, 32, 26.4, 36, 11.4), above(-5));
  const sill = hull({ side: [[-20, -6], [-20, 5, 3], [36, 5, 3], [36, -6]], plan: [[-20, 35], [36, 35]], sect: [[-6, -3], [0, 0], [6, -2]], r: 2.5 });
  const skin = or(4.5, fus, fF, fR, sill), s = k.shell(M.PAINT, and(0, skin, above(-6)));
  k.arches(s, 2.2, 2.2, 29.4, 0.6); const arch = s.label!;
  // cockpit
  const pit: D3 = and(0, (x, _y, f) => (Math.hypot(x / 14.5, (f + 1) / 15) - 1) * 14, above(16)); s.cut(pit);
  s.label = (x, y, f, a, b, c) => pit(x, y, f) < 0.07 && !(b > 0.4 && y > 20) ? M.SEAT : arch(x, y, f, a, b, c);
  k.add(M.BLACK, (x, y, f) => Math.hypot((Math.hypot(x / 14.9, (f + 1) / 15.4) - 1) * 14.6, y - topAt(skin, Math.min(x, 14.9), f)) - 1.15, { cell: 0.75 });
  k.add(M.SEAT, and(2, side([[-13, 16], [-14, 30, 3], [-9.5, 30, 2], [-5, 18, 2], [6, 17, 2], [6, 14]], -99, 8.5)), { cell: 0.9 });
  k.add(M.CHROME, (x, y, f) => { const Y = y - 26.6, F = f - 7, a = Y * 0.85 - F * 0.5, b = F * 0.85 + Y * 0.5; return Math.hypot(Math.hypot(x, a) - 5, b) - 0.75; }, { cell: 0.6 });
  // wrap-around screen: a thin curved shell
  const sc: D3 = and(0.5, (x, y, f) => { const r = Math.hypot(x / 16.6, (f + 1 + (y - 28) * 0.55) / 18.5); return Math.abs((r - 1) * 16) - 0.75; }, ahead(1), above(24), (x, y, f) => y - (39.5 - Math.max(0, 9 - f) * 0.55));
  k.add(M.GLASS, sc, { cell: 0.65 });
  // headrest flowing into the fin
  k.add(M.PAINT, and(2, hull({ side: [[-52, 14], [-46, 27, 6], [-20, 39, 6], [-14.5, 36, 3], [-14, 20]], plan: [[-52, 2.5], [-14, 10]], sect: [[20, 1], [40, -2.5]], crown: 0.012, r: 2.5 })), { cell: 0.8 });
  k.add(M.TEAM, and(0.9, side([[-60, 22], [-67, 55, 4], [-54, 55, 5], [-24, 34, 14], [-24, 24]]), (x, _y, f) => x - (1.5 + (f + 60) * 0.022)), { cell: 0.8 });
  // nose: chrome-lipped intake with bars
  k.add(M.CHROME, (x, y, f) => { const r = Math.hypot(x / 1.12, (y - 10.5) / 0.78); return Math.hypot(r - 11.4, f - 77) - 1.7; }, { cell: 0.7 });
  s.cut(and(0, (x, y) => (Math.hypot(x / 1.12, (y - 10.5) / 0.78) - 10.6) * 0.8, ahead(70)));
  const l2 = s.label; s.label = (x, y, f, a, b, c) => f > 69.9 && Math.hypot(x / 1.12, (y - 10.5) / 0.78) < 10.75 ? M.WELL : l2(x, y, f, a, b, c);
  k.add(M.CHROME, or(0, box(0, 10.5, 75.5, 0.7, 8, 0.8, 0.5), box(4.6, 10.5, 75.4, 0.6, 7.6, 0.7, 0.4), box(8.6, 10.5, 75.2, 0.6, 5.6, 0.7, 0.4)), { cell: 0.6 });
  // lamps faired into the fenders
  k.add(M.CHROME, torusF(36, 8.4, 71.6, 6, 1.25), { cell: 0.65 }).add(M.HEAD, ball(36, 8.4, 70.8, 5.5, 1, 1, 0.6), { cell: 0.7 }).add(M.PAINT, and(1, cylF(36, 8.4, 6.6, 55, 71.5)), { cell: 0.8 });
  // race roundel, exhaust pipes, bonnet straps and louvres
  const num: D3 = cylX(12.5, 9, 7.6, 10, 50); s.plate(num, 0.25, M.ACCENT, 0.2);
  for (const i of [0, 1, 2]) k.add(M.CHROME, tube(1.7, [23.5, 9 - i * 0.6, 34 - i * 6.5], [29.8, 3.6, 31 - i * 6.5], [31.5, -1.5 - i * 0, 24 - i * 6.5]), { cell: 0.7 });
  k.add(M.CHROME, tube(2.3, [36.6, -3, 28], [37.6, -3, -10]), { cell: 0.8 });
  k.add(M.ACCENT, and(0.4, (x, y, f) => { const q = skin(x, y, f); return Math.max(q - 0.5, -q - 2); }, inside(28), ahead(34), (_x, _y, f) => f - 37, above(13)), { cell: 0.75 });
  // jet tail
  k.add(M.CHROME, (x, y, f) => { const r = Math.hypot(x / 1.12, (y - 10.5) / 0.78); return Math.hypot(r - 12.6, f + 58) - 1.6; }, { cell: 0.7 });
  k.add(M.BLACK, (x, y, f) => Math.max((Math.hypot(x / 1.12, (y - 10.5) / 0.78) - 12.4) * 0.8, f + 57, -59 - f), { cell: 0.8 });
  k.nozzle(0, 10.5, -64, 8.6, 11, M.METAL);
  k.add(M.TAIL, ball(36, 8, -58.2, 4, 1, 1, 0.75), { cell: 0.7 }).add(M.CHROME, torusF(36, 8, -57.4, 4.1, 0.95), { cell: 0.6 });
  k.add(M.BLACK, box(0, -6, 8, 24, 1.5, 44, 1));
  k.add(M.CHROME, tube(1.6, [20, 0, 78], [30, -1, 77], [38, -2.4, 72.5]), { cell: 0.7 });
  void sideAt; void below; void cut; return k;
};
