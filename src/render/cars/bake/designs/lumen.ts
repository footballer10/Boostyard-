// LUMEN: electric concept. One unbroken arc, glass bubble with a floating spine, light bars front and back, spats.
import { Kit, M, WF, WR, noseAt, tailAt, fender } from '../kit.ts';
import { type P, type D3, hull, or, and, box, side, front, top, outside, ahead, behind, above, inside, cylX, tube } from '../sdf.ts';
export default () => {
  const k = new Kit('lumen', { fr: 18, rr: 18.5, fx: 38.5, rx: 38.5, fw: 13, rw: 14 });
  const prof: P[] = [[-54, -7], [-58, 6, 8], [-55, 24, 8], [-40, 27, 14], [20, 27, 40], [58, 25.6, 24], [76, 12.5, 12], [78, -1, 6], [73, -7]];
  const main = hull({ side: prof, plan: [[-58, 37], [-34, 43], [-4, 39.6], [22, 40], [52, 43.4], [78, 34]], sect: [[-7, -5], [2, -0.4], [9, 0], [17, -1.4], [27, -7]], crown: 0.0014, bowF: 0.009, bowR: 0.006, r: 6 });
  const base = and(0, or(5, main, fender(prof, k.cyF + 1, WF, 25.4, 24, 45.8, 4.5), fender(prof, k.cyR + 1, WR, 26, 24, 46.2, 4.5)), above(-7));
  const cprof: P[] = [[-55, 16], [-52, 26, 8], [-24, 46, 34], [6, 47, 34], [52, 21, 40], [56, 14]];
  const cab = hull({ side: cprof, plan: [[-55, 22], [-30, 32], [0, 35], [30, 32], [56, 22]], sect: [[18, 1], [26, 0], [36, -4.6], [48, -15]], crown: 0.005, bowF: 0.014, bowR: 0.012, r: 6, mid: 0 });
  const skin = or(1.2, base, cab), s = k.shell(M.PAINT, skin);
  k.arches(s, 2.2, 2.2);
  // the bubble: everything of the cabin above a flowing line, left and right of the spine
  const line = (f: number) => 26.4 + 2.2 * Math.cos((f + 2) / 24);
  const glass: D3 = and(1.4, (_x, y, f) => line(f) - y, x => 7.2 - x, (_x, _y, f) => -38 - f, (x, _y, f) => f - 36 + x * x * 0.018); s.inlay(glass, 0.8, M.GLASS);
  // spine: team colour, slightly proud, runs from nose to tail
  s.plate(and(0.8, (x, _y, f) => x - (3.6 + 1.6 * Math.cos((f - 10) / 40)), above(18), (_x, _y, f) => f - 62, (_x, _y, f) => -50 - f), 0.9, M.TEAM, 0.5);
  // light bars
  s.inlay(and(0.6, front([[-1, 10.6], [-1, 12.7], [33.5, 13.6, 0.7], [34, 11, 0.7]]), ahead(40)), 0.5, M.HEAD);
  s.inlay(and(0.8, front([[-1, 3.6], [-1, 9.4], [27, 9.6, 2], [22, 3.6, 2]]), ahead(50)), 0.7, M.GLASS);
  s.inlay(and(0.7, front([[24, -4, 1], [27, 5, 2], [34, 5.4, 2], [34, -4, 1]]), ahead(50)), 1.8, M.BLACK);
  for (const y of [-2, 1]) k.add(M.NEON, box(30, y + 0.6, noseAt(base, 29.6, y) - 1.4, 3, 0.7, 1.2, 0.5), { cell: 0.65 });
  s.inlay(and(0.7, front([[-1, 16.4], [-1, 18.8], [32.5, 18.8, 0.8], [33.6, 14.6, 0.8]]), behind(-42)), 0.5, M.TAIL);
  s.inlay(and(0.8, front([[-1, -4], [-1, 11], [20, 11, 5], [29, 1, 4], [27, -4, 2]]), behind(-42)), 2, M.BLACK);
  k.nozzle(10, 3.4, -60, 7.2, 10, M.CHROME);
  // floating rear hoop
  k.add(M.TEAM, or(1, hull({ side: [[-62, 35.6, 1], [-62, 38.4, 1], [-46, 39.6, 3], [-44, 37, 1]], plan: [[-62, 33], [-44, 36]], sect: [[30, 0], [40, 0]], crown: 0.002, bowR: 0.004, r: 1.1 }), tube(1.5, [33.6, 36, -53], [38.6, 24, -47])), { cell: 0.8 });
  // lower blades, camera pods
  k.add(M.BLACK, box(39, -7.6, 8, 4.6, 1.7, 25, 1.2)); k.add(M.NEON, box(43.2, -6.6, 8, 0.8, 0.6, 21, 0.4), { cell: 0.7 });
  s.inlay(and(1, side([[-9, 4, 2], [-5, 15, 3], [21, 13, 3], [26, 4, 2]]), outside(30)), 0.9, M.PAINT, -0.45);
  k.add(M.BLACK, or(0.8, tube(0.9, [33, 26, 22], [40, 28, 21]), box(41.5, 28.4, 20, 2, 1.3, 3.4, 1.1)), { cell: 0.7 });
  k.add(M.BLACK, hull({ side: [[56, -9.4], [56, -6], [78, -5.6, 1.2], [79, -8.6, 0.8]], plan: [[50, 41], [79, 33]], sect: [[-9, 0], [0, 0]], bowF: 0.009, r: 0.8, crown: 0 }));
  void tailAt; void top; void inside; void cylX; return k;
};
