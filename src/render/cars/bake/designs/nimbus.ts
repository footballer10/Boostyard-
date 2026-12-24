// NIMBUS: hover-look hauler. Wheels sit inside glowing ring housings, cab and cargo pod float on a thin deck.
import { Kit, M, WF, WR, noseAt, tailAt } from '../kit.ts';
import { type P, type D3, hull, or, and, box, side, front, facing, outside, ahead, behind, above, inside, cylX, cut, tube } from '../sdf.ts';
export default () => {
  const k = new Kit('nimbus', { fr: 17, rr: 17.5, fx: 38, rx: 38, fw: 13, rw: 13 });
  const deck = hull({ side: [[-54, -4, 1], [-56, 8, 2], [-52, 13.5, 2], [65, 13.5, 4], [77, 9.4, 2.5], [78.4, 2, 2], [76, -4, 1]], plan: [[-56, 34], [-34, 37], [8, 33], [51, 37], [78, 28]], sect: [[-4, -5], [3, 0], [9, 0], [14, -2]], crown: 0, bowF: 0.004, bowR: 0.001, r: 1.6 });
  // ring housings with chamfered faces
  const ring = (cy: number, cf: number, R: number): D3 => (x, y, f) => { const r = Math.hypot(y - cy, f - cf), a = Math.atan2(y - cy, f - cf), o = r * Math.cos(((a / (Math.PI / 6) + 60.5) % 1 - 0.5) * Math.PI / 6); return Math.max(o - R, x - 46.6, 20 - x, (o + x - R - 41.6) * 0.7071, -6 - y); };
  const cyF = k.cyF + 0.8, cyR = k.cyR + 0.8;
  const skin = or(1, deck, ring(cyF, WF, 25.4), ring(cyR, WR, 25.6)), s = k.shell(M.PAINT, skin);
  k.arches(s, 2.2, 2.2, 13, 0.8);
  const glow = (cy: number, cf: number, r: number): D3 => (x, y, f) => { const d = Math.hypot(y - cy, f - cf); return Math.max(Math.abs(d - r) - 0.95, 40 - x, -5.6 - y); };
  s.inlay(glow(cyF, WF, 21.6), 0.35, M.NEON, 0.4, { cell: 0.7 }); s.inlay(glow(cyR, WR, 22), 0.35, M.NEON, 0.4, { cell: 0.7 });
  // cab: faceted, glass visor wraps the front
  const cp: P[] = [[3, 16, 2], [-1, 40, 3], [6, 49.5, 3], [28, 49.5, 5], [66, 24, 4], [69, 15.6, 2], [60, 15.6, 2]];
  const cab = hull({ side: cp, plan: [[-1, 34], [28, 34], [70, 24]], sect: [[15, -3], [22, 0], [28, 0], [50, -11]], crown: 0.0006, bowF: 0.005, bowR: 0, r: 1.6, mid: 20 }), c = k.shell(M.PAINT, cab);
  c.inlay(facing([[-1, -15.6], [-1, 17], [21.4, 17, 2.5], [22.4, -15.6, 2]], 56, 36.7, 47), 0.8, M.GLASS);
  c.inlay(and(0.8, side([[18.6, 27, 1.5], [18.8, 42.4, 1.5], [27.6, 42.4, 2], [48, 27, 1.5]]), outside(18)), 0.7, M.GLASS);
  c.inlay(and(0.8, side([[5, 27, 1.5], [4.2, 42.4, 1.5], [15.4, 42.4, 1.5], [15.2, 27, 1.5]]), outside(18)), 0.7, M.GLASS);
  c.plate(and(0.8, x => x - 9, (_x, y) => 47 - y, (_x, _y, f) => f - 24, (_x, _y, f) => 6 - f), 1, M.TEAM, 0.5);
  // cargo pod with team spine and lit seam
  const pp: P[] = [[-55, 19, 3], [-56, 37, 4], [-49, 45.5, 3], [-9, 45.5, 3], [-5, 39, 3], [-5, 19, 3]];
  const pod = hull({ side: pp, plan: [[-56, 35], [-5, 35]], sect: [[16, -5], [22, 0], [36, 0], [46, -9]], crown: 0, bowF: 0, bowR: 0.001, r: 1.6 }), p = k.shell(M.PAINT, pod);
  for (const f of [-42.5, -28, -13.5]) p.inlay(and(0.8, side([[f - 5, 22.6, 1.5], [f - 5, 35.4, 1.5], [f + 5, 35.4, 1.5], [f + 5, 22.6, 1.5]]), outside(20)), 1.2, M.BLACK);
  for (const f of [-42.5, -28, -13.5]) k.add(M.ACCENT, and(0.5, box(34.2, 29, f, 1, 5, 3.6, 0.5)), { cell: 0.8 });
  p.plate(and(1, x => x - 15, above(40), (_x, _y, f) => f + 11, (_x, _y, f) => -47 - f), 1.1, M.TEAM, 0.6);
  k.add(M.BLACK, box(0, 16, -14, 27, 4.4, 40, 1)); k.add(M.NEON, box(27.4, 16.6, -24, 1.1, 0.8, 27, 0.5), { cell: 0.75 });
  // front: visor light, intake, chin
  s.inlay(and(0.6, front([[-1, 4.4], [-1, 7], [27, 7, 0.6], [27, 4.4, 0.6]]), ahead(66)), 0.4, M.HEAD);
  s.inlay(and(0.8, front([[-1, -3], [-1, 3], [20, 3, 1], [23, -3, 1]]), ahead(62)), 2, M.BLACK);
  for (const x of [5, 12, 19]) k.add(M.METAL, box(x, 0, noseAt(skin, x, 0) - 0.8, 0.7, 2.6, 1.6, 0.4), { cell: 0.7 });
  // rear: thruster pair on the pod, light columns, ladder of fins
  p.inlay(and(1, front([[-1, 21.5], [-1, 40.5], [24, 40.5, 3], [30.5, 34, 3], [30.5, 21.5, 2]]), behind(-45)), 1.4, M.BLACK);
  k.nozzle(14.4, 31, -61, 9.2, 13);
  const t = tailAt(pod, 28.5, 28); k.add(M.TAIL, box(28.2, 28.4, t + 0.8, 1.5, 6, 1.4, 0.8), { cell: 0.7 });
  s.inlay(and(0.8, front([[-1, 0], [-1, 9.4], [30, 9.4, 1.5], [30, 0, 1.5]]), behind(-45)), 1.2, M.TEAM);
  k.add(M.TAIL, box(24, 4.8, tailAt(skin, 24, 5) + 0.2, 4.6, 1.5, 1.4, 0.8), { cell: 0.7 });
  // twin fins
  k.add(M.TEAM, side([[-62, 53, 2], [-50, 55, 3], [-24, 42, 3], [-24, 38], [-54, 38]], 27.4, 29.8, 0, 0.9), { cell: 0.8 });
  k.add(M.BLACK, or(0.6, tube(1.1, [32, 31, 34], [40, 33, 33]), box(42, 33.4, 32, 2, 3.2, 2.4, 1)), { cell: 0.7 });
  void cut; void cylX; void inside; return k;
};
