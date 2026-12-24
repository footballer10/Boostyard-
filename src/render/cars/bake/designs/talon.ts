// TALON: wedge supercar. Low blade nose, high fenders, cab pushed forward, huge wing.
import { Kit, M, WF, WR, noseAt, tailAt, fender } from '../kit.ts';
import { type P, hull, or, and, box, tube, side, front, facing, top, outside, ahead, behind, above, inside, pitch } from '../sdf.ts';
export default () => {
  const k = new Kit('talon', { fr: 16, rr: 18.5, fx: 38.5, rx: 38, fw: 15, rw: 19 });
  const prof: P[] = [[-54, -6.5], [-55, 4, 2], [-58, 21, 2.5], [-52, 26, 3], [-16, 27, 12], [12, 22, 10], [44, 16.5, 30], [77, 0, 1.6], [78, -4.5, 1], [74, -6.5]];
  const main = hull({ side: prof, plan: [[-58, 41], [-36, 43.5], [-12, 40.5], [8, 38], [30, 40], [54, 42], [78, 38]], sect: [[-6.5, -4], [0, -0.5], [6, 0], [13, -1.8], [19, -3.6], [27, -9]], crown: 0.0008, bowF: 0.0032, bowR: 0.0016, r: 1.8 });
  const fp: P[] = [[16, -6.5], [22, 22, 8], [48, 26, 14], [66, 17, 14], [79, 0.4, 2], [79, -6.5]], ff = hull({ side: fp, plan: [[20, 38], [40, 43.5], [56, 44.5], [78, 42]], sect: [[-6, -2], [4, 0], [12, 0], [18, -1.6], [25, -6]], crown: 0, bowF: 0.0032, r: 2.6 });
  const pont = and(2.6, ff, x => 26 - x);
  const rp: P[] = [[-54, -6.5], [-55, 4, 2], [-58, 22, 3], [-40, 29, 12], [-20, 27, 14], [-6, 12, 6], [-8, -6.5]];
  const base = and(0, or(2, main, pont, fender(rp, k.cyR + 1, WR, 28, 26, 47.5, 2.2)), above(-6.5));
  const cab = hull({ side: [[-46, 16], [-40, 27, 6], [-12, 39.5, 12], [4, 39.5, 16], [40, 14, 6], [40, 8]], plan: [[-46, 24], [-20, 31], [4, 32.5], [38, 27]], sect: [[18, 1], [24, 0], [32, -5], [40, -12]], crown: 0.003, bowF: 0.008, bowR: 0.004, r: 3, mid: 0 });
  const skin = or(1.6, base, cab), s = k.shell(M.PAINT, skin);
  k.arches(s, 2.4, 2.4);
  s.inlay(facing([[-1, -13.5], [-1, 13.5], [18, 13, 3], [24.6, -12.5, 2]], 54, 26.7, 22), 0.7, M.GLASS);
  s.inlay(and(1, side([[-15, 27.5, 1], [-11, 35, 2], [2, 35.6, 3], [20, 23.5, 1.5], [6, 25, 3]]), outside(18)), 0.7, M.GLASS);
  // side blade and intake behind the door
  s.inlay(and(0.8, side([[-13.6, 21, 1.5], [-9, 4, 1.5], [3, 4, 1], [-3, 13, 2], [-1, 21, 1]]), outside(24)), 3, M.BLACK);
  k.add(M.TEAM, and(0.8, side([[-13, -4, 1], [-12, 1.5, 1], [28, -0.5, 1], [31, -5, 1]], 37, 43.4), ), { cell: 0.8 });
  k.add(M.BLACK, box(38, -7, 9, 5.4, 1.4, 25, 0.9));
  // engine deck louvres
  s.inlay(and(1, top([[-1, -44], [-1, -17], [14, -17, 2], [19.5, -44, 3]]), above(22)), 1.4, M.BLACK);
  for (const f of [-21, -26.5, -32, -37.5]) k.add(M.PAINT, pitch(box(0, 29 + (f + 21) * 0.24 + 7.2 * ((f + 40) / 26), f, 14.4 - (f + 21) * 0.2, 0.8, 2.6, 0.5), 16, 29 + (f + 21) * 0.24 + 7.2 * ((f + 40) / 26), f), { cell: 0.8 });
  // face: slit lamps on the fenders, wide mouth, splitter with accent edge
  s.inlay(and(0.6, top([[29.5, 74.4, 0.6], [30.4, 62, 1], [37.4, 56, 1], [40, 64, 1.5], [38, 71.6, 1]]), above(4)), 0.8, M.HEAD);
  s.inlay(and(0.7, front([[-1, -4.6], [-1, -0.8], [20, -0.2, 1], [25, -4.6, 1]]), ahead(60)), 2.2, M.BLACK);
  k.add(M.BLACK, hull({ side: [[56, -9], [56, -6], [80.5, -6, 0.9], [81, -8.4, 0.7]], plan: [[50, 43], [68, 43], [81, 39]], sect: [[-9, 0], [0, 0]], bowF: 0.0032, r: 0.6, crown: 0 }));
  k.add(M.ACCENT, hull({ side: [[76, -6.4], [76, -4.8, 0.5], [80.6, -5, 0.6], [80.6, -6.4]], plan: [[60, 42], [81, 39]], sect: [[-9, 0], [0, 0]], bowF: 0.0032, r: 0.4, crown: 0 }), { cell: 0.7 });
  s.inlay(and(0.8, top([[8, 60, 1], [9.5, 44, 1.5], [18, 42, 1.5], [21, 55, 1.5]]), above(5)), 1.8, M.BLACK);   // bonnet vents
  // tail: full-width light bar, black panel, two big nozzles, fins
  s.inlay(and(0.7, front([[-1, 6], [-1, 21], [37, 21, 2], [39, 9, 3], [30, 6, 2]]), behind(-45)), 1.4, M.BLACK);
  const tf = tailAt(skin, 20, 17); k.add(M.TAIL, (x, y, f) => box(0, 17.6, tf + 0.9, 36, 1.35, 1.4, 0.7)(x, y, f + x * x * -0.0016 + 0.6), { cell: 0.8 });
  k.nozzle(9.6, 7.4, -58.5, 7.6, 11);
  s.inlay(and(0.7, front([[-1, -5], [-1, 1.5], [31, 1.5, 2], [35, -5, 2]]), behind(-45)), 2, M.BLACK);
  for (const x of [5, 15, 25]) k.add(M.BLACK, side([[-60, -9, 1], [-60, -1, 2], [-44, 1], [-44, -9]], x - 0.8, x + 0.8, 0, 0.5), { cell: 0.8 });
  // wing
  k.add(M.TEAM, and(1, side([[-66, 48.5, 1], [-66.5, 52, 1], [-50, 47.4, 3], [-45, 44.6, 1], [-52, 44.6, 3]]), inside(43)), { cell: 0.8 });
  k.add(M.BLACK, side([[-68, 42, 2], [-68.5, 54.5, 2], [-52, 50, 2], [-43.5, 44.5, 1.5], [-47, 41, 1.5]], 42.6, 44.6, 0, 0.8), { cell: 0.8 });
  k.add(M.BLACK, side([[-51, 22], [-60, 46, 1], [-51, 46, 1], [-40, 22]], 17, 19.2, 0, 0.7), { cell: 0.8 });
  k.add(M.BLACK, tube(1, [27, 25.5, 15], [38, 28, 13]), { cell: 0.7 }); k.add(M.PAINT, pitch(box(41, 28.8, 12, 4.4, 2, 3.4, 1.4), -6, 28.8, 12), { cell: 0.8 });
  void noseAt; return k;
};
