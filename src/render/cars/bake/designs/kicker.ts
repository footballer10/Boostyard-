// KICKER: stubby hot hatch. Upright tail, round eyes, fat arches, big roof wing.
import { Kit, M, WF, WR, noseAt, tailAt, sideAt, fender } from '../kit.ts';
import { type P, hull, or, and, box, tube, side, front, facing, torusF, ball, outside, ahead, behind, above, inside } from '../sdf.ts';
export default () => {
  const k = new Kit('kicker', { fr: 16.5, rr: 17.5, fx: 38, rx: 38.5, fw: 16, rw: 17 });
  const prof: P[] = [[-54, -7], [-56.5, 2, 4], [-55.5, 15, 6], [-52, 27, 5], [24, 27.5, 30], [56, 24.5, 26], [73, 19.5, 7], [76, 8, 10], [75, -7]];
  const main = hull({
    side: prof, plan: [[-56, 40], [-34, 42.6], [0, 41.2], [30, 41.6], [52, 42.4], [76, 39.5]], sect: [[-7, -2.4], [1, -0.2], [9, 0], [17, 0], [22, -1.6], [28, -5]], crown: 0.0022, bowF: 0.0052, bowR: 0.0036, r: 4.5,
  });
  const base = and(0, or(2.2, main, fender(prof, k.cyF + 1.2, WF, 24.2, 20, 46), fender(prof, k.cyR + 1.2, WR, 24.6, 20, 47)), above(-7));
  const cab = hull({
    side: [[-53, 14], [-52, 28, 4], [-45, 44.5, 6], [0, 47, 18], [29.5, 23, 4], [29, 14]],
    plan: [[-53, 36.5], [-30, 38.5], [0, 38.5], [29, 36]], sect: [[22, 0], [28, -0.8], [38, -4.6], [47, -9.5]], crown: 0.003, bowF: 0.005, bowR: 0.0034, r: 5, mid: -10,
  });
  const skin = or(2, base, cab), s = k.shell(M.PAINT, skin);
  k.arches(s, 2.6, 2.2);
  // glass: side windows with a solid pillar, windscreen, hatch
  s.inlay(and(1.2, side([[-37, 29, 2.5], [-34, 38.8, 3], [-10, 39.8, 1.5], [-10, 29, 1.5]]), outside(20)), 0.8, M.GLASS);
  s.inlay(and(1.2, side([[-6, 29, 1.5], [-6, 39.8, 1.5], [-1.5, 39.6, 4], [12, 29, 3]]), outside(20)), 0.8, M.GLASS);
  s.inlay(facing([[-1, -6.4], [-1, 10.6], [22, 10.4, 3.5], [28.6, -6.4, 3]], 50, 33.2, 17), 0.8, M.GLASS);
  s.inlay(and(1.2, front([[-1, 29.4], [-1, 39.8], [23.5, 39.4, 3.5], [29, 29.4, 3]]), behind(-41)), 0.8, M.GLASS);
  // face: dark band with round eyes
  s.inlay(and(0.8, front([[-1, 6.2], [-1, 15.6], [20, 15.6, 2], [24, 18.2, 3], [36.6, 17.8, 5.5], [36.6, 3, 5.5], [24, 2.6, 3], [20, 6.2, 2]]), ahead(60)), 1.2, M.BLACK);
  const ex = 28.4, ey = 10.4, ef = noseAt(skin, ex, ey) - 0.8;
  k.add(M.CHROME, torusF(ex, ey, ef, 6.5, 1.25), { cell: 0.7 });
  k.add(M.GLASS, ball(ex, ey, ef - 1.2, 5.8, 1, 1, 0.42), { cell: 0.8 });
  k.add(M.HEAD, torusF(ex, ey, ef + 0.7, 4.5, 0.75), { cell: 0.55 }).add(M.CHROME, ball(ex, ey, ef + 0.4, 2.3, 1, 1, 0.7), { cell: 0.6 });
  for (const y of [8.8, 12.9]) { const g = noseAt(skin, 9, y); k.add(M.ACCENT, box(8.5, y, g - 0.2, 10, 0.85, 1.6, 0.6), { cell: 0.7 }); }
  // bumper: intake, corner running lights, splitter
  s.inlay(and(0.8, front([[-1, -4], [-1, 1.8], [16, 1.8, 1.5], [19.5, -4, 1.5]]), ahead(60)), 2, M.BLACK);
  s.inlay(and(0.8, front([[24, -4, 1], [25.5, -0.4, 1], [36.5, -0.4, 1], [36.5, -4, 1]]), ahead(60)), 0.6, M.NEON);
  k.add(M.BLACK, hull({ side: [[56, -9.5], [56, -5.6], [77, -5.4, 1.2], [79.5, -8.2, 1]], plan: [[50, 42], [78, 40]], sect: [[-9, 0], [0, 0]], bowF: 0.0042, r: 0.8, crown: 0 }));
  // bonnet scoop
  k.add(M.PAINT, and(1.6, side([[30, 22], [33, 30.4, 5], [47.5, 29.4, 1.2], [50, 22]]), inside(11.5)), { cell: 0.8 });
  k.add(M.BLACK, box(0, 27.3, 48.6, 9.2, 1.25, 0.9, 0.5), { cell: 0.7 });
  // skirts, handles, mirrors, filler cap side
  k.add(M.BLACK, box(39.6, -7.6, 8.4, 4.6, 2, 24, 1.2));
  k.add(M.TEAM, box(43.6, -5.4, 8.4, 1, 0.85, 21, 0.5), { cell: 0.8 });
  k.add(M.BLACK, box(sideAt(skin, 22, -5), 22, -5, 0.9, 1, 3.6, 0.6), { cell: 0.7 });
  k.add(M.BLACK, tube(1.2, [34, 29, 15], [41, 30.4, 15]), { cell: 0.7 });
  k.add(M.PAINT, and(1.5, box(43, 31.8, 14.5, 4.4, 3.2, 3.2, 1.8), ahead(12.2)), { cell: 0.8 });
  k.add(M.CHROME, box(43, 31.8, 11.9, 3.5, 2.3, 0.6, 0.4), { cell: 0.7 });
  // tail: dark band, twin blocks of light, diffuser, two big nozzles
  s.inlay(and(0.8, front([[-1, 14.8], [-1, 23.4], [35, 23.4, 3], [37.6, 20, 3], [37.2, 13.4, 3], [26, 14.8, 1]]), behind(-40)), 1.1, M.BLACK);
  for (const x of [31.4, 20.4]) { const g = tailAt(skin, x, 18.8); k.add(M.TAIL, front([[x - 4.8, 15.8], [x - 4.2, 21.8], [x + 4.6, 21.8], [x + 4.8, 15.8]], g - 0.9, g + 3, 1.6, 0.6), { cell: 0.8 }); }
  s.inlay(and(0.8, front([[-1, -5.4], [-1, 5.2], [24, 5.2, 4], [31, -5.4, 2]]), behind(-40)), 1.8, M.BLACK);
  k.nozzle(9.8, 0.6, -56, 7.8, 11);
  for (const x of [21.5, 27]) k.add(M.BLACK, box(x, -5.4, -55, 0.8, 4, 3.6, 0.6), { cell: 0.8 });
  // roof wing on end plates
  k.add(M.TEAM, and(1.2, side([[-62, 46.4, 0.9], [-62.4, 49.4, 0.9], [-39, 49.8, 3], [-32, 44, 1]]), (x, _y, f) => x - (29.5 - (f + 59) * 0.05)), { cell: 0.8 });
  k.add(M.BLACK, side([[-62, 41, 1.5], [-63.5, 52, 2], [-47, 50, 2], [-41, 40, 1]], 29.2, 31.2, 0, 0.8), { cell: 0.8 });
  return k;
};
