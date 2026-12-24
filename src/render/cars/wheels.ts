// Wheels: one mesh per design with radius 1 and width 1 (outer face towards +X), scaled per axle and drawn instanced.
import * as THREE from 'three';
import { M } from './mats';
const { cos, sin, PI } = Math;
export class Build {
  p: number[] = []; n: number[] = []; m: number[] = []; ao: number[] = [];
  tri(a: number[], b: number[], c: number[], na: number[], nb: number[], nc: number[], mat: number, ao = 1) { this.p.push(...a, ...b, ...c); this.n.push(...na, ...nb, ...nc); this.m.push(mat, mat, mat); this.ao.push(ao, ao, ao); }
  flat(q: number[][], mat: number, ao = 1) {
    const [a, b, c] = q, u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; n[0] /= l; n[1] /= l; n[2] /= l;
    for (let i = 1; i < q.length - 1; i++) this.tri(q[0], q[i], q[i + 1], n, n, n, mat, ao);
  }
  // Surface of revolution around X. prof = [across, radius]; going along it, the outside is on the left-hand side.
  lathe(prof: [number, number][], seg: number, mat: number, ao: number[] | number = 1, smooth = false) {
    const N = prof.length, fn = prof.slice(1).map((b, i) => { const a = prof[i], dx = b[0] - a[0], dr = b[1] - a[1], l = Math.hypot(dx, dr) || 1; return [dr / l, -dx / l]; });
    const nn = (i: number, k: number) => { if (!smooth) return fn[i]; const a = fn[Math.max(0, i + k - 1)], b = fn[Math.min(N - 2, i + k)]; const x = a[0] + b[0], r = a[1] + b[1], l = Math.hypot(x, r) || 1; return [x / l, r / l]; };
    for (let i = 0; i < N - 1; i++) for (let s = 0; s < seg; s++) {
      const a0 = s / seg * 2 * PI, a1 = (s + 1) / seg * 2 * PI, P = (k: number, a: number) => [prof[i + k][0], prof[i + k][1] * cos(a), prof[i + k][1] * sin(a)];
      const n0 = nn(i, 0), n1 = nn(i, 1), Nn = (q: number[], a: number) => [q[0], q[1] * cos(a), q[1] * sin(a)], o = typeof ao === 'number' ? ao : ao[i];
      const A = P(0, a0), B = P(1, a0), C = P(1, a1), D = P(0, a1);
      if (prof[i + 1][1] > 1e-4) this.tri(A, B, C, Nn(n0, a0), Nn(n1, a0), Nn(n1, a1), mat, o);
      if (prof[i][1] > 1e-4) this.tri(A, C, D, Nn(n0, a0), Nn(n1, a1), Nn(n0, a1), mat, o);
    }
  }
  // Same, listed from the rim inwards
  face(prof: [number, number][], seg: number, mat: number, ao: number[] | number = 1, smooth = false) { this.lathe(prof.slice().reverse(), seg, mat, typeof ao === 'number' ? ao : ao.slice().reverse(), smooth); }
  // A plate cut from a polygon in the wheel plane, with a bevelled edge. pts = [radius, angle]; face x may vary with radius.
  plate(pts: [number, number][], face: (r: number) => number, depth: number, bevel: number, mat: number, rot = 0, edgeMat = mat) {
    const q = pts.map(([r, a]) => [r * cos(a + rot), r * sin(a + rot), r]), n = q.length; let cy = 0, cz = 0; for (const v of q) { cy += v[0] / n; cz += v[1] / n; }
    const inn = q.map((v, i) => { const a = q[(i + n - 1) % n], b = q[(i + 1) % n]; let ty = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(ty, tz) || 1; ty /= l; tz /= l; let ny = -tz, nz = ty; if (ny * (cy - v[0]) + nz * (cz - v[1]) < 0) { ny = -ny; nz = -nz; } return [v[0] + ny * bevel, v[1] + nz * bevel, v[2]]; });
    let area = 0; for (let i = 0; i < n; i++) { const a = q[i], b = q[(i + 1) % n]; area += a[0] * b[1] - a[1] * b[0]; }
    const dir = area > 0, T = inn.map(v => [face(v[2]), v[0], v[1]]), E = q.map(v => [face(v[2]) - bevel * 0.8, v[0], v[1]]), F = q.map(v => [face(v[2]) - depth, v[0], v[1]]);
    const put = (a: number[][], m: number, ao = 1) => this.flat(dir ? a : a.slice().reverse(), m, ao);
    put(T, mat);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; put([E[i], E[j], T[j], T[i]], edgeMat); put([F[i], F[j], E[j], E[i]], edgeMat, 0.6); }
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), c = this.m.length, d = new Uint8Array(c * 4), uv = new Float32Array(c * 2);
    for (let i = 0; i < c; i++) { d[i * 4] = this.m[i]; d[i * 4 + 1] = Math.round(this.ao[i] * 255); uv[i * 2] = 0.002; uv[i * 2 + 1] = 0.998; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aData', new THREE.BufferAttribute(d, 4)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.3); return g;
  }
}
const ring = (n: number, f: (a: number, i: number) => void) => { for (let i = 0; i < n; i++) f(i / n * 2 * PI, i); };

const RIMS: Record<string, (b: Build, lo: boolean) => void> = {
  fiver(b) { ring(5, a => b.plate([[0.15, -0.75], [0.36, -0.36], [0.675, -0.27], [0.675, 0.27], [0.36, 0.36], [0.15, 0.75]], r => 0.4 - (1 - r) * 0.06 - (r < 0.3 ? 0.03 : 0), 0.2, 0.03, M.RIM, a)); cap(b, 0.17, 0.42, M.ACCENT); },
  dish(b, lo) { b.face([[0.4, 0.66], [0.12, 0.52], [0.1, 0.42], [0.2, 0.4], [0.24, 0.16], [0.24, 0]], lo ? 14 : 26, M.RIM, [0.75, 0.6, 0.7, 1, 1]); if (!lo) ring(10, a => b.plate([[0.42, -0.07], [0.5, -0.06], [0.5, 0.06], [0.42, 0.07]], () => 0.19, 0.1, 0.012, M.CHROME, a)); ring(5, a => b.plate([[0.24, -0.2], [0.34, -0.15], [0.34, 0.15], [0.24, 0.2]], () => 0.26, 0.08, 0.012, M.BLACK, a)); cap(b, 0.14, 0.34, M.ACCENT); },
  tri(b) { ring(3, a => { b.plate([[0.12, -1], [0.34, -0.62], [0.675, -0.46], [0.675, 0.46], [0.34, 0.62], [0.12, 1]], r => 0.36 + r * 0.05, 0.24, 0.035, M.RIM, a); b.plate([[0.36, -0.2], [0.6, -0.24], [0.6, 0.24], [0.36, 0.2]], r => 0.385 + r * 0.05, 0.05, 0.012, M.BLACK, a); }); cap(b, 0.19, 0.43, M.ACCENT); },
  split(b) { ring(6, a => { for (const s of [-1, 1]) b.plate([[0.2, -0.16 * s], [0.36, -0.03 * s], [0.68, 0.2 * s], [0.68, 0.38 * s], [0.38, 0.2 * s], [0.2, 0.3 * s]], r => 0.34 + r * 0.09, 0.16, 0.02, M.RIM, a); }); b.plate(Array.from({ length: 12 }, (_, i) => [0.25, i / 12 * 2 * PI]), () => 0.375, 0.15, 0.03, M.RIM); cap(b, 0.13, 0.42, M.ACCENT); },
  mesh(b, lo) { const n = lo ? 8 : 10; ring(n, a => { for (const s of [-1, 1]) b.plate([[0.17, 0.0 * s], [0.67, 0.42 * s], [0.67, 0.53 * s], [0.17, 0.34 * s]], r => (s > 0 ? 0.33 : 0.315) + r * 0.1, 0.09, 0.014, M.RIM, a); }); cap(b, 0.2, 0.4, M.ACCENT); },
  star(b) { ring(10, a => { const F = (r: number) => 0.44 - (0.68 - r) * 0.28; const c = [F(0.12) + 0.05, 0.12 * cos(a), 0.12 * sin(a)], t = [0.42, 0.68 * cos(a), 0.68 * sin(a)]; for (const s of [-1, 1]) { const e = [0.27, 0.34 * cos(a + s * 0.314), 0.34 * sin(a + s * 0.314)], z = [0.36, 0.1 * cos(a + s * 0.314), 0.1 * sin(a + s * 0.314)], w = [c, t, e, z]; b.flat(s > 0 ? w : w.reverse(), M.RIM); const back = [t, [0.2, t[1], t[2]], [0.05, e[1], e[2]], e]; b.flat(s > 0 ? back : back.reverse(), M.RIM, 0.5); } }); cap(b, 0.15, 0.46, M.ACCENT); },
  turbine(b, lo) { const n = lo ? 10 : 14; ring(n, a => { const A = [0.42, 0.68, 0.34], L = (r: number, t: number, x: number) => [x, r * cos(a + t), r * sin(a + t)], q = [L(0.2, 0, 0.42), L(0.44, 0.1, 0.44), L(0.68, 0.34, 0.42), L(0.68, 0.62, 0.22), L(0.44, 0.42, 0.24), L(0.2, 0.42, 0.3)]; void A; b.flat(q, M.RIM); const e = [L(0.2, 0, 0.42), L(0.2, 0, 0.2), L(0.44, 0.1, 0.2), L(0.44, 0.1, 0.44)], e2 = [L(0.44, 0.1, 0.44), L(0.44, 0.1, 0.2), L(0.68, 0.34, 0.2), L(0.68, 0.34, 0.42)]; b.flat(e, M.RIM, 0.6); b.flat(e2, M.RIM, 0.6); }); cap(b, 0.24, 0.45, M.ACCENT); },
  aero(b, lo) { b.face([[0.43, 0.66], [0.47, 0.5], [0.48, 0.2], [0.48, 0]], lo ? 14 : 28, M.RIM, 1, true); ring(7, a => b.plate([[0.3, -0.16], [0.59, -0.05], [0.59, 0.12], [0.3, 0.06]], r => 0.497 - Math.max(0, r - 0.45) * 0.18, 0.03, 0.01, M.NEON, a)); cap(b, 0.15, 0.51, M.BLACK); },
  hex(b) { const hx = (r: number, o = 0): [number, number][] => Array.from({ length: 6 }, (_, i) => [r, i / 6 * 2 * PI + o]); b.plate(hx(0.655), () => 0.42, 0.2, 0.06, M.RIM); b.plate(hx(0.4, PI / 6), () => 0.465, 0.05, 0.03, M.BLACK); ring(6, a => b.plate([[0.42, -0.16], [0.53, -0.13], [0.53, 0.13], [0.42, 0.16]], () => 0.45, 0.05, 0.012, M.ACCENT, a + PI / 6)); b.plate(hx(0.2), () => 0.5, 0.05, 0.03, M.RIM); },
  halo(b, lo) { const s = lo ? 16 : 30; b.face([[0.38, 0.655], [0.44, 0.62], [0.44, 0.52], [0.36, 0.49]], s, M.NEON); b.face([[0.36, 0.49], [0.28, 0.45], [0.2, 0.2], [0.2, 0]], s, M.BLACK, [0.7, 0.8, 1]); ring(5, a => b.plate([[0.2, -0.2], [0.47, -0.07], [0.47, 0.07], [0.2, 0.2]], r => 0.25 + r * 0.2, 0.08, 0.015, M.RIM, a)); cap(b, 0.2, 0.33, M.ACCENT); },
};
function cap(b: Build, r: number, x: number, mat: number) { b.face([[x - 0.1, r], [x - 0.025, r], [x, r * 0.8], [x + 0.005, 0]], 12, mat); }

const cache = new Map<string, THREE.BufferGeometry>();
export function wheelGeometry(id: string, lo: boolean): THREE.BufferGeometry {
  const key = id + lo, got = cache.get(key); if (got) return got;
  const b = new Build(), seg = lo ? 16 : 28;
  // tyre: bulging side walls, rounded shoulders, two rows of tread blocks either side of a groove
  b.lathe([[-0.36, 0.7], [-0.47, 0.8], [-0.47, 0.88], [-0.38, 0.955], [0.38, 0.955], [0.47, 0.88], [0.495, 0.8], [0.47, 0.735], [0.41, 0.7]].reverse() as [number, number][], seg, M.TYRE, lo ? 1 : [0.8, 1, 1, 0.95, 0.55, 0.9, 1, 0.8], true);
  if (!lo) { const n = 20, w = PI / n * 0.74; ring(n, (a, i) => { for (const s of [-1, 1]) { const o = a + (s > 0 ? PI / n : 0), R = (x: number, r: number, t: number) => [x * s, r * cos(o + t), r * sin(o + t)]; const q = [R(0.05, 1, -w), R(0.33, 1, -w), R(0.33, 1, w), R(0.05, 1, w)], lo2 = [R(0.03, 0.94, -w), R(0.45, 0.9, -w), R(0.45, 0.9, w), R(0.03, 0.94, w)], f = (z: number[][], ao = 1) => b.flat(s > 0 ? z : z.reverse(), M.TYRE, ao); f([q[0], q[3], q[2], q[1]].reverse()); f([q[1], lo2[1], lo2[2], q[2]]); f([q[0], lo2[0], lo2[1], q[1]], 0.6); f([q[2], lo2[2], lo2[3], q[3]], 0.6); } void i; }); }
  // rim: raised lip, barrel, dark back
  b.lathe([[0.36, 0.655], [0.45, 0.665], [0.475, 0.69], [0.465, 0.73], [0.41, 0.745]], seg, M.RIM2, [0.8, 1, 1, 1]);
  b.lathe([[-0.02, 0.01], [-0.02, 0.655], [0.38, 0.655]], lo ? 12 : seg, M.WELL, [0.7, 0.5]);
  if (!lo) b.lathe([[0.05, 0.12], [0.05, 0.5], [0.0, 0.5]], 18, M.METAL, [0.7, 0.7]);
  b.lathe([[-0.4, 0.7], [-0.3, 0.6], [-0.25, 0]], 12, M.WELL, 0.8);
  (RIMS[id] ?? RIMS.fiver)(b, lo);
  const g = b.done(); cache.set(key, g); return g;
}
