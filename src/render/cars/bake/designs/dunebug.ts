// DUNEBUG: open buggy. Tube cage, bare engine, floating mudguards, light bar and a flag whip.
import { Kit, M, WF, WR, noseAt, topAt } from '../kit.ts';
import { type P, type D3, hull, or, and, box, tube, side, cylF, ahead, behind, above, below, inside, ball, cylX, cylY, cut, torusF } from '../sdf.ts';
export default () => {
  const k = new Kit('dunebug', { fr: 17.5, rr: 20.5, fx: 37, rx: 36, fw: 16, rw: 21 });
  const prof: P[] = [[-33, -6], [-38, 6, 5], [-36, 21, 6], [-12, 23, 8], [20, 21.5, 14], [44, 17.5, 20], [68, 9, 6], [76, 2, 4], [73, -6, 2]];
  const tub = hull({ side: prof, plan: [[-38, 21], [-14, 27], [14, 28.5], [34, 24], [56, 17.5], [76, 14]], sect: [[-6, -4], [4, 0], [12, 0.4], [18, -0.6], [24, -3.5]], crown: 0.002, bowF: 0.012, bowR: 0.004, r: 4 });
  const pods = hull({ side: [[-10, -6], [-13, 4, 3], [-9, 12, 4], [22, 13, 6], [29, 5, 4], [26, -6]], plan: [[-13, 41.5], [28, 41]], sect: [[-6, -3], [2, 0], [8, 0], [13, -3]], bowF: 0.002, bowR: 0.001, r: 3 });
  const skin = or(2.4, tub, pods), s = k.shell(M.PAINT, skin);
  const open = hull({ side: [[-13, 3, 3], [-13, 40], [27, 40], [20, 3, 5]], plan: [[-14, 20.5], [22, 21], [27, 18]], sect: [[0, -1], [20, 0]], r: 2, crown: 0, bowF: 0, bowR: 0 });
  s.cut(open); s.label = (x, y, f, _a, b) => open(x, y, f) < 0.09 && !(b > 0.5 && y > 14) ? M.SEAT : undefined;
  // seats, wheel, dash screen
  k.add(M.SEAT, or(1.5, and(2, side([[-13, 5], [-14, 33, 3], [-8, 34, 3], [-3, 9, 2], [-3, 5]], 2.5, 17.5)), box(10, 6, 2, 7.6, 3, 9, 2)), { cell: 1 });
  k.add(M.ACCENT, and(1, box(10, 24, -9.5, 2.2, 8, 3.2, 1)), { cell: 1 });
  k.add(M.BLACK, (x, y, f) => { const Y = y - 21, F = f - 14, a = Y * 0.8 - F * 0.6, b = F * 0.8 + Y * 0.6; return Math.hypot(Math.hypot(x - 10, a) - 4.6, b) - 0.9; }, { cell: 0.7 });
  k.add(M.GLASS, box(0, 23.2, 24.5, 5, 2.2, 1, 0.8), { cell: 0.8 });
  // cage
  const T = 1.75;
  k.add(M.ACCENT, or(1.2,
    tube(T, [25, 18, -13], [23, 43, -12], [19, 47.5, -12], [0, 48, -12]), tube(T, [23, 43, -12], [21, 43.5, 9], [16, 46, 9], [0, 46.6, 9]), tube(T, [21, 43.5, 9], [22.5, 19, 31]),
    tube(T, [22, 42, -12.5], [20, 21, -46], [0, 21, -47.5]), tube(T, [20, 21, -46], [17, 4, -34]), tube(T, [25, 19, -13], [20.5, 22, -45])), { cell: 0.75 });
  // roof panel in team colour, light bar
  k.add(M.TEAM, hull({ side: [[-15, 48, 0.8], [-15, 51, 1], [10, 50, 2.5], [14, 46.6, 0.8]], plan: [[-15, 21], [12, 19]], sect: [[46, 0], [51, 0]], crown: 0.004, bowF: 0.004, bowR: 0.002, r: 1.2 }), { cell: 0.8 });
  for (const x of [6, 16]) { k.add(M.BLACK, and(1, cylF(x, 53.6, 4.6, 3, 9)), { cell: 0.7 }); k.add(M.HEAD, ball(x, 53.6, 8.6, 3.7, 1, 1, 0.45), { cell: 0.8 }); }
  // mudguards
  const guard = (cy: number, cf: number, r: number, x0: number, x1: number, a: number, b: number): D3 => and(1.2, cut(0, cylX(cy, cf, r + 3, x0, x1), cylX(cy, cf, r, 0, 99)), (_x, y, f) => { const t = Math.atan2(y - cy, f - cf); return Math.max(a - t, t - b) * r; });
  k.add(M.PAINT, guard(k.cyF + 1, WF, 20.6, 28.6, 46, 0.35, 2.75), { cell: 0.85 }).add(M.PAINT, guard(k.cyR + 1, WR, 23.4, 25, 47.5, 0.55, 2.95), { cell: 0.85 });
  k.add(M.BLACK, or(0, tube(1.3, [20, 12, 50], [34, 21.5, 50]), tube(1.3, [22, 14, -33], [30, 26, -33])), { cell: 0.8 });
  // suspension: arms and coil springs
  k.add(M.BLACK, or(0.6, tube(1.5, [14, 6, 58], [32, 1, 52]), tube(1.5, [15, 7, 42], [32, 1, 50]), tube(1.5, [12, -4, 58], [32, -3, 51]), tube(2.4, [18, -1, -34], [30, 3.5, -34]), tube(1.6, [22, 0, -14], [31, 2, -30])), { cell: 0.8 });
  const coil = (x0: number, y0: number, x1: number, y1: number, f: number): D3 => { const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L; return (x, y, F) => { const t = (x - x0) * ux + (y - y0) * uy, d = Math.hypot((x - x0) * uy - (y - y0) * ux, F - f); return Math.max(d - 2.3 - 0.7 * Math.sin(t * 2.1), -t, t - L) * 0.7; }; };
  k.add(M.TEAM, coil(17, 17, 30, 2, 50), { cell: 0.6 }).add(M.TEAM, coil(19, 20, 29, 5, -38), { cell: 0.6 });
  // face: two round lamps, bumper hoop, nose stripe vent
  const lf = noseAt(skin, 11, 6.6);
  k.add(M.BLACK, and(1.2, cylF(11.4, 9.5, 5.8, lf - 9, lf + 0.4)), { cell: 0.7 }).add(M.CHROME, torusF(11.4, 9.5, lf + 0.2, 5.1, 0.9), { cell: 0.6 }).add(M.HEAD, ball(11.4, 9.5, lf - 0.6, 4.6, 1, 1, 0.5), { cell: 0.7 });
  k.add(M.ACCENT, or(1, tube(1.8, [0, 1, 80], [15, 1, 78.5], [21, -4, 70], [14, -5, 60]), tube(1.8, [0, -5.5, 77], [16, -5.5, 74], [21, -4, 70]), tube(1.5, [7, 1, 79.4], [7, -5.5, 76])), { cell: 0.75 });
  s.inlay(and(0.8, (x, _y, f) => Math.max(x - 6, f - 40, 28 - f), above(12)), 1.2, M.BLACK);
  // engine: block, heads, trumpets, big twin pipes
  k.add(M.METAL, or(0.5, box(0, 8, -44, 11, 8, 8, 1.6), cylX(12, -44, 6.5, 8, 17.5, 0.8), cylX(12, -44, 7.6, 10, 11, 0.2), cylX(12, -44, 7.6, 13, 14, 0.2)), { cell: 0.8 });
  for (const f of [-40, -47]) k.add(M.CHROME, cut(0.2, (x, y, F) => Math.max(Math.hypot(x - 5, F - f) - 1.9 - Math.max(0, y - 24) * 0.35, 14 - y, y - 29), (x, y, F) => Math.max(Math.hypot(x - 5, F - f) - 1.1 - Math.max(0, y - 24) * 0.35, 25 - y)), { cell: 0.6 });
  k.nozzle(9.5, 0.5, -56, 7.4, 12, M.CHROME);
  k.add(M.TAIL, box(17, 21.5, -48.4, 4.6, 2, 1.5, 0.9), { cell: 0.7 }); k.add(M.TEAM, box(0, 21.5, -48.4, 10.5, 2.8, 1.4, 1), { cell: 0.8 });
  k.add(M.BLACK, box(0, -6.4, 14, 24, 1.4, 44, 1));
  void cylY; void below; void inside; void ahead; void behind; void topAt; return k;
};
