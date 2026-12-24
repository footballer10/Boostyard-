import type { Car } from './car';
import { HITBOX } from './constants';
// Overlap of two car boxes. Normal points from b towards a.
export interface BoxHit { n: number; nx: number; ny: number; nz: number; p: Float64Array /* x,y,z,depth per point, on the surface of b */ }
const H = [HITBOX.lx / 2, HITBOX.ly / 2, HITBOX.lz / 2];
const out: BoxHit = { n: 0, nx: 0, ny: 0, nz: 0, p: new Float64Array(64) };
const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
const ca = [0, 0, 0], cb = [0, 0, 0];
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function load(c: Car, M: number[][], o: number[]) {
  M[0][0] = c.fx; M[0][1] = c.fy; M[0][2] = c.fz; M[1][0] = c.rx; M[1][1] = c.ry; M[1][2] = c.rz; M[2][0] = c.ux; M[2][1] = c.uy; M[2][2] = c.uz;
  o[0] = c.px + c.fx * HITBOX.ox + c.ux * HITBOX.oz; o[1] = c.py + c.fy * HITBOX.ox + c.uy * HITBOX.oz; o[2] = c.pz + c.fz * HITBOX.ox + c.uz * HITBOX.oz;
}
export function boxBox(a: Car, b: Car): BoxHit | null {
  load(a, A, ca); load(b, B, cb);
  const d = [ca[0] - cb[0], ca[1] - cb[1], ca[2] - cb[2]];
  if (dot(d, d) > 24000) return null;
  let best = -1e9, kind = -1, bi = 0, bj = 0, N = [0, 0, 1];
  const test = (ax: number[], bias: number, k: number, i: number, j: number): boolean => {
    let ra = 0, rb = 0;
    for (let q = 0; q < 3; q++) { ra += H[q] * Math.abs(dot(A[q], ax)); rb += H[q] * Math.abs(dot(B[q], ax)); }
    const s = dot(d, ax), sep = Math.abs(s) - ra - rb;
    if (sep > 1) return false;
    if (sep * (sep < 0 ? bias : 1) - (bias > 1 ? 0.5 : 0) > best) {
      best = sep * (sep < 0 ? bias : 1); kind = k; bi = i; bj = j; const g = s < 0 ? -1 : 1; N = [ax[0] * g, ax[1] * g, ax[2] * g];
    }
    return true;
  };
  for (let i = 0; i < 3; i++) if (!test(A[i], 1, 0, i, 0)) return null;
  for (let i = 0; i < 3; i++) if (!test(B[i], 1, 1, i, 0)) return null;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const u = A[i], v = B[j], c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const L = Math.sqrt(dot(c, c)); if (L < 1e-3) continue;
    c[0] /= L; c[1] /= L; c[2] /= L;
    if (!test(c, 1.05, 2, i, j)) return null;
  }
  out.nx = N[0]; out.ny = N[1]; out.nz = N[2]; out.n = 0;
  if (kind === 2) {
    // edge against edge: closest points of the two edges
    const pa = [ca[0], ca[1], ca[2]], pb = [cb[0], cb[1], cb[2]];
    for (let q = 0; q < 3; q++) {
      if (q !== bi) { const s = dot(A[q], N) > 0 ? -H[q] : H[q]; for (let k = 0; k < 3; k++) pa[k] += A[q][k] * s; }
      if (q !== bj) { const s = dot(B[q], N) > 0 ? H[q] : -H[q]; for (let k = 0; k < 3; k++) pb[k] += B[q][k] * s; }
    }
    const u = A[bi], v = B[bj], r = [pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]], uv = dot(u, v), ur = dot(u, r), vr = dot(v, r), den = 1 - uv * uv;
    const t = den > 1e-6 ? (vr - uv * ur) / den : 0;
    let sep = 1e9;
    { let ra = 0, rb = 0; for (let q = 0; q < 3; q++) { ra += H[q] * Math.abs(dot(A[q], N)); rb += H[q] * Math.abs(dot(B[q], N)); } sep = Math.abs(dot(d, N)) - ra - rb; }
    out.p[0] = pb[0] + v[0] * t; out.p[1] = pb[1] + v[1] * t; out.p[2] = pb[2] + v[2] * t; out.p[3] = sep; out.n = 1;
    return out;
  }
  // face contact: clip the other box's facing side against this face
  const refA = kind === 0, R = refA ? A : B, I = refA ? B : A, cr = refA ? ca : cb, ci = refA ? cb : ca;
  const n = refA ? [-N[0], -N[1], -N[2]] : N;      // outward from the reference box
  let f = 0, m = 0;
  for (let q = 0; q < 3; q++) { const s = Math.abs(dot(I[q], n)); if (s > m) { m = s; f = q; } }
  const fs = dot(I[f], n) > 0 ? -1 : 1, i1 = (f + 1) % 3, i2 = (f + 2) % 3;
  let poly: number[][] = [];
  for (const [s1, s2] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    const p = [0, 0, 0];
    for (let k = 0; k < 3; k++) p[k] = ci[k] + I[f][k] * H[f] * fs + I[i1][k] * H[i1] * s1 + I[i2][k] * H[i2] * s2;
    poly.push(p);
  }
  for (const q of [(bi + 1) % 3, (bi + 2) % 3]) for (const s of [1, -1]) {
    const next: number[][] = [], lim = H[q];
    const e = (p: number[]) => ((p[0] - cr[0]) * R[q][0] + (p[1] - cr[1]) * R[q][1] + (p[2] - cr[2]) * R[q][2]) * s - lim;
    for (let k = 0; k < poly.length; k++) {
      const p = poly[k], o = poly[(k + 1) % poly.length], ep = e(p), eo = e(o);
      if (ep <= 0) next.push(p);
      if (ep < 0 !== eo < 0 && ep !== eo) { const t = ep / (ep - eo); next.push([p[0] + (o[0] - p[0]) * t, p[1] + (o[1] - p[1]) * t, p[2] + (o[2] - p[2]) * t]); }
    }
    poly = next; if (!poly.length) return null;
  }
  for (const p of poly) {
    const sep = (p[0] - cr[0]) * n[0] + (p[1] - cr[1]) * n[1] + (p[2] - cr[2]) * n[2] - H[bi];
    if (sep > 1 || out.n >= 8) continue;
    const o = out.n * 4; out.n++;
    // move the point onto the surface of b
    const k = refA ? 0 : -sep;
    out.p[o] = p[0] + n[0] * k; out.p[o + 1] = p[1] + n[1] * k; out.p[o + 2] = p[2] + n[2] * k; out.p[o + 3] = sep;
  }
  return out.n ? out : null;
}
