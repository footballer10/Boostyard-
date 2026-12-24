// BULWARK: armoured van. Slab sides, slit windows, bolted plates, ram bar, roof beacon.
import { Kit, M, WF, WR, noseAt, tailAt, sideAt, topAt } from '../kit.ts';
import { type P, hull, or, and, box, tube, side, front, facing, top, outside, ahead, behind, above, inside, cylX, cylY, cylF, ball, pitch } from '../sdf.ts';
export default () => {
  const k = new Kit('bulwark', { fr: 18, rr: 18.5, fx: 37.5, rx: 37.5, fw: 18, rw: 18 });
  const prof: P[] = [[-55, -5], [-57, 2, 1.5], [-56, 42, 3], [-50, 49, 3], [8, 50.5, 4], [22, 48, 3], [37, 31.5, 3], [68, 27, 5], [75.5, 21, 3], [77, 0, 2], [74, -5]];
  const main = hull({ side: prof, plan: [[-57, 42], [40, 42], [60, 41], [77, 36]], sect: [[-5, -4], [4, 0], [22, 0], [24, -0.6], [50, -8]], crown: 0.0003, bowF: 0.0018, bowR: 0.0003, r: 2.2 });
  const hex = (cy: number, cf: number, a: number, h: number): P[] => [[cf - a - 5, -5], [cf - a * 0.72, cy + h, 2], [cf + a * 0.72, cy + h, 2], [cf + a + 5, -5]];
  const arF = and(1.4, side(hex(k.cyF, WF, 23.5, 25)), inside(47), outside(20), (_x, _y, f) => f - 76), arR = and(1.4, side(hex(k.cyR, WR, 23.5, 25)), inside(47), outside(20), (_x, _y, f) => -57 - f);
  const skin = and(0, or(0.8, main, arF, arR), above(-5)), s = k.shell(M.PAINT, skin);
  k.arches(s, 2.8, 2.6);
  // slit glass
  s.inlay(facing([[-1, -6.4], [-1, 5.6], [28, 5.6, 1.6], [30.6, -6.4, 1.6]], 42, 39.7, 29.5), 1.6, M.GLASS);
  k.add(M.PAINT, and(0.8, side([[22, 47], [22.5, 51.5, 1], [32, 48, 1], [31, 46, 0.5]]), inside(34)), { cell: 0.8 });   // brow
  s.inlay(and(0.8, side([[2, 33.5, 1.5], [2, 42, 1.5], [15.5, 42, 2], [23, 33.5, 1.5]]), outside(20)), 1.4, M.GLASS);
  for (const f of [-36, -15]) s.inlay(and(0.8, side([[f - 7.5, 34.5, 1.4], [f - 7.5, 40.5, 1.4], [f + 7.5, 40.5, 1.4], [f + 7.5, 34.5, 1.4]]), outside(20)), 1.6, M.GLASS);
  // bolted armour
  s.plate(and(1, side([[-49, 20.5, 2], [-49, 31, 2], [-4, 31, 2], [-4, 20.5, 2]]), outside(20)), 1.3, M.PAINT, 0.6);
  s.plate(and(1, side([[-3, 0, 2], [0, 30, 2], [23, 30, 2], [26, 21, 2], [20, 0, 2]]), outside(20)), 1.1, M.PAINT, 0.6);
  for (const f of [-46.6, -26.5, -6.4]) for (const y of [23, 28.6]) k.add(M.METAL, ball(sideAt(skin, y, f) + 1.1, y, f, 1.35, 0.7, 1, 1), { cell: 0.65 });
  k.add(M.TEAM, and(0.6, box(43.4, 14.6, -4.5, 1, 1.7, 13, 0.6)), { cell: 0.8 });
  k.add(M.BLACK, and(1.4, box(40.5, -6, 9, 6, 2.6, 23.5, 1.4))); k.add(M.METAL, box(44, -3.2, 9, 3.2, 0.7, 20, 0.5), { cell: 0.8 });
  // front: lamps in deep boxes, slatted grille, ram bar with accent stripes
  s.inlay(and(0.8, front([[-1, 7], [-1, 19.5], [18, 19.5, 1.5], [18, 7, 1.5]]), ahead(60)), 2.4, M.BLACK);
  const g = noseAt(skin, 8, 13); for (const y of [9.4, 13.2, 17]) k.add(M.METAL, box(0, y, g - 1.2 - (y - 13) * 0.05, 17, 1, 1.5, 0.6), { cell: 0.75 });
  s.inlay(and(0.8, front([[21, 7.5, 1.5], [21, 19, 1.5], [33.4, 19, 1.5], [33.4, 7.5, 1.5]]), ahead(55)), 2.2, M.BLACK);
  const lf = noseAt(skin, 27, 13); for (const [x, y] of [[24.6, 13.2], [30.2, 13.2]]) k.add(M.HEAD, box(x, y, lf - 1.8, 2.3, 4, 1.4, 0.9), { cell: 0.7 });
  k.add(M.BLACK, hull({ side: [[66, -10, 1.5], [66, 3.6, 1], [80, 4.4, 1.5], [83, -2, 1.5], [80, -10, 1.5]], plan: [[60, 45], [72, 44], [83, 33]], sect: [[-10, 0], [5, 0]], bowF: 0.0018, r: 1.2, crown: 0 }));
  for (const x of [0, 12, 24]) k.add(M.ACCENT, front([[x - 3.4, -6.5], [x + 1.6, 1.6], [x + 5.4, 1.6], [x + 0.4, -6.5]], 78, 83.2 - x * x * 0.0018 - (x > 20 ? 0.7 : 0), 0.6, 0.3), { cell: 0.8 });
  k.add(M.METAL, or(0.8, tube(1.9, [0, 21, 81], [17, 21, 80.4], [19.5, 18, 80.2], [19.5, 2, 80]), tube(1.6, [0, 12, 81.4], [19.5, 12, 80.2])), { cell: 0.75 });
  // roof: team slab, hatch, beacons, rack
  s.plate(and(1, top([[-1, -46], [-1, -8], [23, -8, 3], [23, -46, 3]]), above(40)), 1.4, M.TEAM, 0.7);
  k.add(M.BLACK, and(1, cylY(0, 3, 9.5, 48, 53)), { cell: 0.8 }).add(M.METAL, tube(0.9, [-1, 54.4, 3], [5, 54.4, 3], [5, 52, 3]), { cell: 0.7 });
  k.add(M.BLACK, box(0, 52.6, 15, 26, 1.5, 3.4, 1), { cell: 0.8 }); for (const x of [8, 20]) k.add(M.NEON, and(1.3, box(x, 55, 15, 5, 2.4, 2.8, 1.3)), { cell: 0.75 });
  // back doors
  s.inlay(and(1, front([[1.1, 6], [1.1, 40], [29, 40, 2.5], [33.5, 28, 3], [33.5, 6, 2]]), behind(-45)), -0.9, M.TEAM);
  for (const y of [12, 33]) k.add(M.METAL, box(33.4, y, tailAt(skin, 33, y), 2.2, 2, 1.6, 0.7), { cell: 0.75 });
  k.add(M.CHROME, tube(0.9, [4.4, 14, -59.5], [4.4, 26, -59.4]), { cell: 0.7 });
  const t2 = tailAt(skin, 15, 33); s.plate(and(0.8, front([[7, 30.5, 1.2], [7, 37.5, 1.2], [24, 37.5, 1.2], [27, 30.5, 1.2]]), behind(-45)), 1.3, M.GLASS, 0.4); void t2;
  for (const y of [12, 20.5]) { k.add(M.BLACK, box(39.4, y, -56.6, 3.6, 4, 1.6, 0.8), { cell: 0.8 }); k.add(M.TAIL, box(39.4, y, -57.8, 2.6, 3, 1.3, 0.8), { cell: 0.7 }); }
  k.add(M.BLACK, and(1.4, box(0, -4, -56, 43, 4, 5, 1.4)));
  k.nozzle(20, -2.2, -62, 7.4, 10);
  // mirrors, snorkel
  k.add(M.BLACK, tube(1.2, [38, 32, 27], [44, 34, 27]), { cell: 0.7 }); k.add(M.PAINT, box(45, 37, 26.6, 2.6, 6, 2.6, 1.2), { cell: 0.8 });
  k.add(M.BLACK, or(1, tube(2.1, [39, 26, 39], [38, 44, 25], [37, 52, 20]), cylF(37, 54, 3.4, 16.5, 23, 1)), { cell: 0.8 });
  void WF; void cylX; void topAt; void pitch; return k;
};
