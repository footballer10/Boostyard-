// KICKER: stubby hot hatch. Upright tail, round eyes, fat arches, big roof wing.
import { Kit, M, WF, WR } from '../kit.ts';
import { hull, or, and, cut, box, tube, side, front, cylF, cylX, torusF, ball, rmin, outside, ahead, behind, above, below, grow, pitch, roll, yaw } from '../sdf.ts';
export default () => {
  const k = new Kit('kicker', { fr: 16.5, rr: 18, fx: 36.5, rx: 37, fw: 16, rw: 17 });
  // lower body
  const main = hull({
    side: [[-49, -7], [-52, 0, 5], [-50.5, 14, 6], [-47, 25, 4], [22, 25.5, 30], [54, 22.5, 22], [72, 17, 9], [77, 6, 8], [75, -7]],
    plan: [[-52, 38], [-34, 40.5], [0, 38.5], [30, 39], [52, 40.5], [76, 37]], sect: [[-7, -2], [2, 0], [12, 0], [20, -1.6], [26, -5]], crown: 0.0028, bowF: 0.0062, bowR: 0.0038, r: 4,
  });
  const blister = (cy: number, cf: number, r: number, x1: number) => and(3.2, cylX(cy, cf, r, 10, x1), above(-7));
  const base = and(0, or(3.5, main, blister(k.cyF + 1, WF, 24, 45.6), blister(k.cyR + 1, WR, 25.6, 46.6)), above(-7));
  // cabin joined to the body
  const cab = hull({
    side: [[-50, 14], [-48.5, 26, 4], [-41, 42.5, 5.5], [2, 44.5, 16], [27, 22, 4], [27, 14]],
    plan: [[-50, 34], [-30, 36], [0, 36], [27, 33]], sect: [[20, 0], [26, -1], [44, -8.5]], crown: 0.0032, bowF: 0.0055, bowR: 0.0035, r: 5, mid: -10,
  });
  const s = k.shell(M.PAINT, or(2.2, base, cab));
  k.arches(s);
  // glass
  s.inlay(and(1.2, side([[-39, 27.2, 2.5], [-33, 38.5, 3], [-9.5, 39.6, 2], [-9.5, 27.2, 1.5]]), outside(20)), 0.75, M.GLASS);
  s.inlay(and(1.2, side([[-6, 27.2, 1.5], [-6, 39.7, 2], [1, 39.8, 4], [16.5, 27.2, 2.5]]), outside(20)), 0.75, M.GLASS);
  const ws = front([[-40, 26.6], [-40, 40.4], [40, 40.4], [40, 26.6]]);
  s.inlay(and(1.5, front([[-1, 26.4], [-1, 40.4], [22.5, 40.4, 3], [29.5, 26.4, 2.5]]), ahead(5)), 0.75, M.GLASS);
  s.inlay(and(1.2, front([[-1, 28.5], [-1, 38.6], [21, 38.6, 3], [26.5, 28.5, 3]]), behind(-40)), 0.75, M.GLASS);
  void ws;
  // face: a dark grille band with round eyes
  s.inlay(and(0.8, front([[-1, 5.5], [-1, 15], [24, 15, 1], [37, 16.5, 5], [38, 4.5, 5], [22, 5.5, 1]]), ahead(60)), 1.2, M.BLACK);
  k.add(M.CHROME, torusF(27.5, 10.6, 69.6, 6.6, 1.15), { cell: 0.7 });
  k.add(M.HEAD, ball(27.5, 10.6, 68.6, 5.6, 1, 1, 0.35), { cell: 0.8 });
  for (const y of [8.2, 12]) k.add(M.ACCENT, box(8, y, 74.6 - (y - 8) * 0.12, 9.5, 0.75, 1.4, 0.5), { cell: 0.7 });
  // front bumper
  const lip = hull({ side: [[56, -9.5], [56, -5], [77, -4.6, 1.5], [80, -8, 1]], plan: [[50, 41], [78, 38]], sect: [[-9, 0], [0, 0]], bowF: 0.0062, r: 0.8, crown: 0 });
  k.add(M.BLACK, lip);
  s.inlay(and(0.8, front([[-1, -3.6], [-1, 2.6], [17, 2.6, 1.5], [21, -3.6, 1.5]]), ahead(60)), 2, M.BLACK);
  s.inlay(and(0.8, front([[26, -3.5, 1], [28, 1.6, 1], [37, 1.6, 2], [37, -3.5, 1]]), ahead(60)), 1.4, M.NEON);
  // hood scoop
  k.add(M.PAINT, and(1.4, side([[28, 20], [30, 27.6, 5], [45, 27.4, 1], [47, 20]]), (x) => x - 11), { cell: 0.8 });
  k.add(M.BLACK, box(0, 25, 46, 9, 1.35, 0.9, 0.5), { cell: 0.7 });
  // side skirts, handles, mirrors
  k.add(M.BLACK, box(38.5, -7.5, 8.6, 4.6, 2, 24, 1.2));
  k.add(M.TEAM, box(42.2, -5.6, 8.6, 1.1, 0.8, 22, 0.5), { cell: 0.8 });
  k.add(M.BLACK, box(38.6, 21, -5, 0.9, 0.9, 3.6, 0.5), { cell: 0.7 });
  k.add(M.BLACK, tube(1.1, [32, 27, 14], [40, 28.5, 14]), { cell: 0.7 });
  k.add(M.PAINT, and(1.4, box(42, 29.8, 13.5, 4.2, 3, 3, 1.6), behind(15.4)), { cell: 0.8 });
  k.add(M.CHROME, box(42, 29.8, 10.4, 3.2, 2.1, 0.6, 0.4), { cell: 0.7 });
  // tail
  s.inlay(and(0.8, front([[-1, 14.5], [-1, 22], [38, 22, 3], [39, 13, 3], [24, 14.5, 1]]), behind(-40)), 1.1, M.BLACK);
  for (const [x, w] of [[33, 4.6], [21.5, 5.2]] as const) k.add(M.TAIL, front([[x - w, 15.8], [x - w + 0.8, 20.6], [x + w, 20.6], [x + w, 15.8]], -55, -49.2 + (33 - x) * -0.17, 1.4, 0.5), { cell: 0.8 });
  s.inlay(and(0.8, front([[-1, -5], [-1, 4], [27, 4, 3], [31, -5, 2]]), behind(-40)), 1.6, M.BLACK);
  k.nozzle(9.5, 1.2, -50, 7.2, 10);
  for (const x of [21, 26.5]) k.add(M.BLACK, box(x, -4.5, -50.5, 0.7, 4.6, 4.5, 0.5), { cell: 0.8 });
  // roof wing
  k.add(M.TEAM, and(1.1, side([[-59, 42.8, 0.8], [-59, 45.4, 0.8], [-37, 46, 3], [-33, 42, 1]]), (x, _y, f) => x - (27.5 - (f + 59) * 0.05)), { cell: 0.8 });
  k.add(M.BLACK, side([[-60, 38.5, 1], [-60.5, 48, 1.5], [-47, 46.5, 2], [-41, 37, 1]], 27.4, 29.2, 0, 0.6), { cell: 0.8 });
  // twin roof stripe ribs
  k.add(M.BLACK, tube(0.7, [22, 44.0, -34], [22.3, 44.6, -8]), { cell: 0.7 });
  return k;
};
