// BRAWLER: muscle pickup. Tall bluff nose, blower through the bonnet, short cab, open bed with gas tanks and a light bar.
import { Kit, M, WF, WR, noseAt, tailAt, sideAt, fender } from '../kit.ts';
import { type P, hull, or, and, box, tube, side, front, facing, cylF, outside, ahead, behind, above, inside, ball, cylX, cut } from '../sdf.ts';
export default () => {
  const k = new Kit('brawler', { fr: 17.5, rr: 19.5, fx: 38, rx: 38, fw: 16.5, rw: 19 });
  const prof: P[] = [[-55, -5], [-57.5, 0, 2], [-57, 28.5, 2.5], [-14, 28.5, 4], [22, 29.5, 20], [58, 29.5, 24], [74.5, 26.5, 4], [77, 18, 6], [76, -5]];
  const main = hull({ side: prof, plan: [[-57, 41], [-40, 42.6], [0, 41], [30, 41], [54, 42.6], [77, 41]], sect: [[-5, -2.6], [2, 0], [15, 0], [21, -1.2], [24.5, -2.4], [29, -4]], crown: 0.0014, bowF: 0.0022, bowR: 0.0012, r: 3 });
  const base = and(0, or(1.8, main, fender([...prof.slice(0, 2), [-57, 31, 3], [74, 30, 5], ...prof.slice(7)], k.cyF + 1.4, WF, 25.2, 20, 47, 2.8), fender([...prof.slice(0, 2), [-57, 32, 3], [74, 30, 5], ...prof.slice(7)], k.cyR + 1.4, WR, 27, 20, 48.5, 2.8)), above(-5));
  const cab = hull({ side: [[-13, 14], [-12, 47, 4.5], [9, 48.5, 7], [27, 26, 4], [27, 14]], plan: [[-14, 37], [0, 37.5], [27, 36]], sect: [[24, 0], [30, -0.8], [40, -4], [50, -8.5]], crown: 0.0022, bowF: 0.0036, bowR: 0.0004, r: 4.5, mid: 6 });
  const skin = or(1.6, base, cab), s = k.shell(M.PAINT, skin);
  k.arches(s, 3, 2.6); const arch = s.label!;
  const bx = 33, b0 = -52, b1 = -17, by = 9;
  s.cut(box(0, by + 30, (b0 + b1) / 2, bx, 30, (b1 - b0) / 2));
  s.label = (x, y, f, a, b, c) => x < bx + 0.06 && f > b0 - 0.06 && f < b1 + 0.06 && y < 28 && b < 0.99 + (y < by + 1 ? 1 : 0) ? M.BLACK : arch(x, y, f, a, b, c);
  s.inlay(and(1.2, side([[-8, 31.5, 1.5], [-7.6, 42.2, 2], [2.5, 42.6, 3], [12, 31.5, 3]]), outside(20)), 0.8, M.GLASS);
  s.inlay(facing([[-1, -7], [-1, 8.4], [24.4, 8, 3.5], [29, -7, 3]], 39, 37.2, 18), 0.8, M.GLASS);
  s.inlay(and(1.2, front([[-1, 33], [-1, 42.6], [23, 42.4, 3], [25.5, 33, 3]]), and(0, behind(-5), ahead(-16))), 0.8, M.GLASS);
  // grille: deep slot with vertical teeth, square lamps
  s.inlay(and(0.8, front([[-1, 4], [-1, 21.5], [36.8, 21.5, 2.5], [36.8, 9, 3], [23, 4, 2]]), ahead(60)), 2.4, M.BLACK);
  const g = noseAt(skin, 10, 13);
  for (const x of [3.2, 9.4, 15.6, 21.8]) k.add(M.CHROME, box(x, 12.8, g - 1.4, 1.35, 7.4, 1.6, 0.9), { cell: 0.7 });
  const lf = noseAt(skin, 31, 15.5) - 1.2;
  k.add(M.CHROME, cut(0.4, box(30.6, 15.4, lf, 5.4, 5, 1.8, 1.6), box(30.6, 15.4, lf + 2, 4.2, 3.8, 1.6, 1)), { cell: 0.6 });
  k.add(M.HEAD, box(30.6, 15.4, lf + 0.3, 4, 3.6, 0.8, 0.8), { cell: 0.7 });
  // bumper with tow hooks and running lights
  k.add(M.BLACK, hull({ side: [[62, -10, 2], [62, 2.5, 1], [79.5, 2, 2.5], [80.5, -7, 3], [76, -10, 2]], plan: [[60, 43.5], [80, 41]], sect: [[-9, 0], [0, 0]], bowF: 0.0022, r: 1.6, crown: 0 }));
  k.add(M.NEON, box(28, -3.2, 78.2, 6.5, 1.3, 1.6, 0.8), { cell: 0.8 });
  k.add(M.ACCENT, box(9, -3.4, 80.4, 1.7, 3, 1.6, 1), { cell: 0.7 });
  // blower: block, belt drive, butterfly scoop
  k.add(M.METAL, box(0, 31.5, 44, 9.2, 4.6, 11, 1.6), { cell: 0.8 });
  for (const f of [36, 40, 44, 48, 52]) k.add(M.METAL, box(0, 35.2, f, 7.8, 2, 1.1, 0.7), { cell: 0.8 });
  k.add(M.ACCENT, and(1.8, side([[33, 36], [34, 46.5, 3], [53, 45.5, 1.5], [55, 38.5, 1.5], [52, 36]]), inside(8.6)), { cell: 0.8 });
  k.add(M.BLACK, box(0, 42, 53.8, 6.8, 2.2, 0.9, 0.7), { cell: 0.7 });
  // bed: tanks, hoop with lamps
  k.add(M.ACCENT, and(4, cylF(13, 18, 8.2, -49, -22)), { cell: 0.8 });
  for (const f of [-43, -28]) k.add(M.METAL, cylF(13, 18, 8.7, f - 1.3, f + 1.3, 0.3), { cell: 0.8 });
  k.add(M.METAL, cylF(13, 18, 3, -52, -48, 0.8), { cell: 0.8 });
  k.add(M.BLACK, tube(2, [0, 51, -17.5], [21, 51, -17.5], [28.5, 47, -17.5], [34, 27, -17.5]), { cell: 0.8 });
  k.add(M.BLACK, tube(1.7, [29, 45, -18], [35.5, 27, -38]), { cell: 0.8 });
  for (const x of [6.4, 18]) { k.add(M.BLACK, and(1, cylF(x, 55, 4.7, -20, -14.6)), { cell: 0.7 }); k.add(M.HEAD, ball(x, 55, -15, 3.8, 1, 1, 0.45), { cell: 0.8 }); }
  // tailgate, lights, bumper, nozzles
  k.shells[0].inlay(and(1, front([[-1, 8.5], [-1, 24.5], [28.5, 24.5, 2], [28.5, 8.5, 2]]), behind(-45)), 0.9, M.TEAM);
  const t = tailAt(skin, 34.5, 16);
  k.add(M.BLACK, box(35, 16.4, t + 0.4, 4.6, 9.2, 1.5, 0.9), { cell: 0.8 });
  for (const y of [20.7, 12.2]) k.add(M.TAIL, box(35, y, t - 0.6, 3.4, 3.5, 1.4, 0.9), { cell: 0.7 });
  k.add(M.BLACK, hull({ side: [[-61.5, -7, 2], [-62, 3.5, 2], [-48, 4, 1], [-48, -7]], plan: [[-60, 42], [-40, 43]], sect: [[-9, 0], [0, 0]], bowR: 0.0012, r: 1.5, crown: 0 }));
  k.nozzle(20, -1.2, -61, 7.4, 11);
  // side pipes
  k.add(M.CHROME, tube(2.5, [43.2, -3.6, -9], [43.2, -3.6, 27]), { cell: 0.8 });
  k.add(M.BLACK, box(39, -5.2, 8.6, 4.4, 2.2, 22, 1.2));
  k.add(M.BLACK, box(sideAt(skin, 24, -6), 24, -6, 0.9, 1.1, 3.8, 0.6), { cell: 0.7 });
  k.add(M.BLACK, tube(1.2, [34, 31, 16], [42, 33, 16]), { cell: 0.7 });
  k.add(M.PAINT, and(1.4, box(44.5, 35, 15.5, 4.2, 4.8, 3, 1.7), ahead(13.4)), { cell: 0.8 }); k.add(M.CHROME, box(44.5, 35, 13.2, 3.4, 3.9, 0.6, 0.4), { cell: 0.7 });
  void cylX; return k;
};
