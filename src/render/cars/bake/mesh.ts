// Turns distance functions into clean meshes: dual contouring (keeps sharp edges), hidden face removal,
// quadric simplification, area weighted normals and baked ambient occlusion. Works on the right half (x >= 0) only.
import type { D3 } from './sdf.ts';
const { abs, min, max, hypot, sqrt, floor } = Math;
export interface Raw { pos: number[]; tri: number[]; lab: number[]; part: number[] }   // lab = material per triangle
export interface Part { mat: number; d: D3; cell?: number; label?: (x: number, y: number, f: number, nx: number, ny: number, nf: number) => number | undefined; keep?: boolean; name?: string }

export function grad(d: D3, x: number, y: number, f: number, e = 0.06): [number, number, number] {
  const m = (a: number) => a < 0 ? -a : a;
  let gx = d(m(x + e), y, f) - d(m(x - e), y, f), gy = d(x, y + e, f) - d(x, y - e, f), gf = d(x, y, f + e) - d(x, y, f - e);
  const l = hypot(gx, gy, gf) || 1; return [gx / l, gy / l, gf / l];
}
const B = { x: 58, y0: -18, y1: 62, f0: -72, f1: 88 };

export function contour(part: Part, partId: number, out: Raw, h0: number) {
  const h = part.cell ?? h0, d = part.d, K = 4;
  const nx = Math.ceil(B.x / h / K) * K + 1, ny = Math.ceil((B.y1 - B.y0) / h / K) * K + 1, nf = Math.ceil((B.f1 - B.f0) / h / K) * K + 1;
  // grid node (i,j,k): x = (i-0.5)h so that the first cell is centred on x = 0
  const X = (i: number) => (i - 0.5) * h, Y = (j: number) => B.y0 + j * h, F = (k: number) => B.f0 + k * h;
  const N = nx * ny * nf, val = new Float32Array(N).fill(9), at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const act: number[] = [], done = new Uint8Array(N);
  const R = K * h * 0.88 * 1.7;
  for (let k = 0; k < nf - 1; k += K) for (let j = 0; j < ny - 1; j += K) for (let i = 0; i < nx - 1; i += K) {
    const c = d(abs(X(i) + K * h / 2), Y(j) + K * h / 2, F(k) + K * h / 2);
    if (abs(c) > R) { if (c < 0) for (let c2 = 0; c2 <= K; c2++) for (let b = 0; b <= K; b++) for (let a = 0; a <= K; a++) { const n = at(i + a, j + b, k + c2); if (!done[n]) val[n] = -9; } continue; }
    act.push(i, j, k);
    for (let c2 = 0; c2 <= K; c2++) for (let b = 0; b <= K; b++) for (let a = 0; a <= K; a++) { const n = at(i + a, j + b, k + c2); if (!done[n]) { done[n] = 1; val[n] = d(abs(X(i + a)), Y(j + b), F(k + c2)); } }
  }
  const cell = new Map<number, number>();
  const vertex = (i: number, j: number, k: number): number => {
    const id = at(i, j, k), got = cell.get(id); if (got !== undefined) return got;
    const ps: number[] = [];
    for (let e = 0; e < 12; e++) {
      const ax = e >> 2, u = e & 1, v = (e >> 1) & 1;
      const a = [i, j, k]; a[(ax + 1) % 3] += u; a[(ax + 2) % 3] += v; const b = a.slice(); b[ax]++;
      const va = val[at(a[0], a[1], a[2])], vb = val[at(b[0], b[1], b[2])];
      if ((va < 0) === (vb < 0)) continue;
      const pa = [X(a[0]), Y(a[1]), F(a[2])], pb = [X(b[0]), Y(b[1]), F(b[2])];
      let lo = 0, hi = 1;
      for (let s = 0; s < 12; s++) { const m = (lo + hi) / 2, q = d(abs(pa[0] + (pb[0] - pa[0]) * m), pa[1] + (pb[1] - pa[1]) * m, pa[2] + (pb[2] - pa[2]) * m); if ((q < 0) === (va < 0)) lo = m; else hi = m; }
      const t = (lo + hi) / 2, p = [pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t, pa[2] + (pb[2] - pa[2]) * t];
      const g = grad(d, abs(p[0]), p[1], p[2], 0.03); if (p[0] < 0) g[0] = -g[0];
      ps.push(p[0], p[1], p[2], g[0], g[1], g[2]);
    }
    let n = ps.length / 6, cx = 0, cy = 0, cf = 0;
    if (!n) { n = 1; cx = X(i) + h / 2; cy = Y(j) + h / 2; cf = F(k) + h / 2; }
    else { for (let q = 0; q < n; q++) { cx += ps[q * 6]; cy += ps[q * 6 + 1]; cf += ps[q * 6 + 2]; } cx /= n; cy /= n; cf /= n; }
    const w = 0.04, A = [w, 0, 0, w, 0, w], bb = [0, 0, 0];
    for (let q = 0; q < ps.length; q += 6) {
      const a = ps[q + 3], b = ps[q + 4], c = ps[q + 5], r = a * (ps[q] - cx) + b * (ps[q + 1] - cy) + c * (ps[q + 2] - cf);
      A[0] += a * a; A[1] += a * b; A[2] += a * c; A[3] += b * b; A[4] += b * c; A[5] += c * c; bb[0] += a * r; bb[1] += b * r; bb[2] += c * r;
    }
    const s = solve(A, bb) ?? [0, 0, 0];
    const G = 0.4 * h; let px = max(0, min(max(cx + s[0], X(i) - G), X(i) + h + G)); const py = min(max(cy + s[1], Y(j) - G), Y(j) + h + G), pf = min(max(cf + s[2], F(k) - G), F(k) + h + G);
    if (i === 0) px = 0;
    const v = out.pos.length / 3; out.pos.push(px, py, pf); cell.set(id, v); return v;
  };
  const seen = new Set<number>();
  const quad = (a: number, b: number, c: number, e: number, flip: boolean) => {
    const o = out.pos, dd = (p: number, q: number) => hypot(o[p * 3] - o[q * 3], o[p * 3 + 1] - o[q * 3 + 1], o[p * 3 + 2] - o[q * 3 + 2]);
    if (flip) [b, e] = [e, b];
    // split along the diagonal that follows the surface best
    const m1 = [0, 1, 2].map(i => (o[a * 3 + i] + o[c * 3 + i]) / 2), m2 = [0, 1, 2].map(i => (o[b * 3 + i] + o[e * 3 + i]) / 2);
    const e1 = abs(d(m1[0], m1[1], m1[2])) + 0.01 * dd(a, c), e2 = abs(d(m2[0], m2[1], m2[2])) + 0.01 * dd(b, e);
    if (e1 <= e2) out.tri.push(a, b, c, a, c, e); else out.tri.push(a, b, e, b, c, e);
    out.part.push(partId, partId); out.lab.push(part.mat, part.mat);
  };
  for (let q = 0; q < act.length; q += 3) for (let c = 0; c < K; c++) for (let b = 0; b < K; b++) for (let a = 0; a < K; a++) {
    const i = act[q] + a, j = act[q + 1] + b, k = act[q + 2] + c, id = at(i, j, k); if (seen.has(id)) continue; seen.add(id);
    if (i < 1 || j < 1 || k < 1) continue;
    const v0 = val[id] < 0;
    if ((val[at(i + 1, j, k)] < 0) !== v0) quad(vertex(i, j, k), vertex(i, j - 1, k), vertex(i, j - 1, k - 1), vertex(i, j, k - 1), !v0);
    if ((val[at(i, j + 1, k)] < 0) !== v0) quad(vertex(i, j, k), vertex(i, j, k - 1), vertex(i - 1, j, k - 1), vertex(i - 1, j, k), !v0);
    if ((val[at(i, j, k + 1)] < 0) !== v0) quad(vertex(i, j, k), vertex(i - 1, j, k), vertex(i - 1, j - 1, k), vertex(i, j - 1, k), !v0);
  }
}
function solve(A: number[], b: number[]): number[] | null {
  const [a, c, e, g, i, k] = A, m0 = g * k - i * i, m1 = c * k - i * e, m2 = c * i - g * e, D = a * m0 - c * m1 + e * m2;
  if (abs(D) < 1e-12) return null;
  return [(b[0] * m0 - c * (b[1] * k - i * b[2]) + e * (b[1] * i - g * b[2])) / D,
    (a * (b[1] * k - i * b[2]) - b[0] * m1 + e * (c * b[2] - b[1] * e)) / D,
    (a * (g * b[2] - b[1] * i) - c * (c * b[2] - b[1] * e) + b[0] * m2) / D];
}

// Drop triangles that are buried inside another part, then set the material of each triangle.
export function cullAndLabel(m: Raw, parts: Part[]): Raw {
  const o: Raw = { pos: [], tri: [], lab: [], part: [] }, map = new Map<number, number>(), E = -0.12;
  const cache = new Map<number, boolean>();
  const buried = (x: number, y: number, f: number, me: number) => { for (let i = 0; i < parts.length; i++) if (i !== me && parts[i].d(x, y, f) < E) return true; return false; };
  for (let t = 0; t < m.lab.length; t++) {
    const v = [m.tri[t * 3], m.tri[t * 3 + 1], m.tri[t * 3 + 2]], p = parts[m.part[t]];
    if (!p.keep) {
      let hid = true;
      for (const i of v) { let c = cache.get(i); if (c === undefined) { c = buried(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2], m.part[t]); cache.set(i, c); } if (!c) { hid = false; break; } }
      if (hid) continue;
    }
    if (p.label) {
      const g = (a: number) => (m.pos[v[0] * 3 + a] + m.pos[v[1] * 3 + a] + m.pos[v[2] * 3 + a]) / 3, x = g(0), y = g(1), f = g(2), n = grad(p.d, x, y, f);
      o.lab.push(p.label(x, y, f, n[0], n[1], n[2]) ?? p.mat);
    } else o.lab.push(p.mat);
    o.part.push(m.part[t]);
    for (const i of v) { let j = map.get(i); if (j === undefined) { j = o.pos.length / 3; o.pos.push(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]); map.set(i, j); } o.tri.push(j); }
  }
  return o;
}

export function simplify(m: Raw, targets: number[], onLevel: (r: Raw) => void) {
  const pos = Float64Array.from(m.pos), nv = pos.length / 3, tri = Int32Array.from(m.tri), nt = m.lab.length, Q = new Float64Array(nv * 10);
  const alive = new Uint8Array(nt).fill(1), vt: number[][] = Array.from({ length: nv }, () => []), ver = new Uint32Array(nv), dead = new Uint8Array(nv);
  const addQ = (v: number, a: number, b: number, c: number, d: number, w: number) => { const q = v * 10; Q[q] += w * a * a; Q[q + 1] += w * a * b; Q[q + 2] += w * a * c; Q[q + 3] += w * a * d; Q[q + 4] += w * b * b; Q[q + 5] += w * b * c; Q[q + 6] += w * b * d; Q[q + 7] += w * c * c; Q[q + 8] += w * c * d; Q[q + 9] += w * d * d; };
  const nrm = (a: number, b: number, c: number, P = pos) => {
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  };
  const edges = new Map<number, number[]>(), key = (a: number, b: number) => a < b ? a * nv + b : b * nv + a;
  let live = nt;
  for (let t = 0; t < nt; t++) {
    const a = tri[t * 3], b = tri[t * 3 + 1], c = tri[t * 3 + 2], n = nrm(a, b, c), l = hypot(n[0], n[1], n[2]);
    if (l < 1e-9) { alive[t] = 0; live--; continue; }
    vt[a].push(t); vt[b].push(t); vt[c].push(t);
    const x = n[0] / l, y = n[1] / l, z = n[2] / l, d = -(x * pos[a * 3] + y * pos[a * 3 + 1] + z * pos[a * 3 + 2]), w = l / 2;
    for (const v of [a, b, c]) addQ(v, x, y, z, d, w);
    for (const [p, q] of [[a, b], [b, c], [c, a]]) { const k = key(p, q); const e = edges.get(k); if (e) e.push(t); else edges.set(k, [t]); }
  }
  const onMid = new Uint8Array(nv); for (let v = 0; v < nv; v++) if (abs(pos[v * 3]) < 1e-6) { onMid[v] = 1; addQ(v, 1, 0, 0, 0, 50); }
  for (const [k, ts] of edges) {
    const a = floor(k / nv), b = k % nv, border = ts.length === 1 && !(onMid[a] && onMid[b]), seam = ts.length === 2 && m.lab[ts[0]] !== m.lab[ts[1]];
    if (!border && !seam) continue;
    const ex = pos[b * 3] - pos[a * 3], ey = pos[b * 3 + 1] - pos[a * 3 + 1], ez = pos[b * 3 + 2] - pos[a * 3 + 2], n = nrm(tri[ts[0] * 3], tri[ts[0] * 3 + 1], tri[ts[0] * 3 + 2]);
    let x = ey * n[2] - ez * n[1], y = ez * n[0] - ex * n[2], z = ex * n[1] - ey * n[0]; const l = hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    const d = -(x * pos[a * 3] + y * pos[a * 3 + 1] + z * pos[a * 3 + 2]), w = (ex * ex + ey * ey + ez * ez) * (seam ? 6 : 1.2);
    addQ(a, x, y, z, d, w); addQ(b, x, y, z, d, w);
  }
  // heap of edges
  const hc: number[] = [], ha: number[] = [], hb: number[] = [], hv: number[] = [], hp: number[] = [];
  const swap = (i: number, j: number) => { for (const h of [hc, ha, hb, hv]) { const t = h[i]; h[i] = h[j]; h[j] = t; } for (let k = 0; k < 3; k++) { const t = hp[i * 3 + k]; hp[i * 3 + k] = hp[j * 3 + k]; hp[j * 3 + k] = t; } };
  const push = (c: number, a: number, b: number, p: number[]) => { hc.push(c); ha.push(a); hb.push(b); hv.push(ver[a] + ver[b]); hp.push(p[0], p[1], p[2]); let i = hc.length - 1; while (i) { const q = (i - 1) >> 1; if (hc[q] <= hc[i]) break; swap(i, q); i = q; } };
  const pop = () => { const r = { a: ha[0], b: hb[0], v: hv[0], p: [hp[0], hp[1], hp[2]] }; swap(0, hc.length - 1); hc.pop(); ha.pop(); hb.pop(); hv.pop(); hp.length -= 3; let i = 0; const n = hc.length; for (;;) { let s = i; const l = i * 2 + 1; if (l < n && hc[l] < hc[s]) s = l; if (l + 1 < n && hc[l + 1] < hc[s]) s = l + 1; if (s === i) break; swap(i, s); i = s; } return r; };
  const cost = (a: number, b: number) => {
    const q = new Array(10); for (let i = 0; i < 10; i++) q[i] = Q[a * 10 + i] + Q[b * 10 + i];
    const ev = (x: number, y: number, z: number) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
    const mid = onMid[a] || onMid[b], A = [pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]], C = [pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]], len = hypot(A[0] - C[0], A[1] - C[1], A[2] - C[2]);
    const opts = [A, C, [(A[0] + C[0]) / 2, (A[1] + C[1]) / 2, (A[2] + C[2]) / 2]];
    const e = 1e-5 * (q[0] + q[4] + q[7]), M = opts[2], s = solve([q[0] + e, q[1], q[2], q[4] + e, q[5], q[7] + e], [-q[3] + e * M[0], -q[6] + e * M[1], -q[8] + e * M[2]]);
    if (s && hypot(s[0] - M[0], s[1] - M[1], s[2] - M[2]) < len * 1.5) opts.push(s);
    let bc = 1e18, bp = A; for (const o of opts) { const x = mid ? 0 : max(o[0], 0), c = ev(x, o[1], o[2]); if (c < bc) { bc = c; bp = [x, o[1], o[2]]; } }
    return { c: max(bc, 0) + len * len * 2e-5, p: bp };
  };
  for (const k of edges.keys()) { const a = floor(k / nv), b = k % nv, c = cost(a, b); push(c.c, a, b, c.p); }
  const snap = () => { const r: Raw = { pos: [], tri: [], lab: [], part: [] }, map = new Map<number, number>(); for (let t = 0; t < nt; t++) if (alive[t]) { r.lab.push(m.lab[t]); r.part.push(m.part[t]); for (let i = 0; i < 3; i++) { const v = tri[t * 3 + i]; let j = map.get(v); if (j === undefined) { j = r.pos.length / 3; map.set(v, j); r.pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); } r.tri.push(j); } } return r; };
  let lvl = 0;
  while (lvl < targets.length) {
    if (live <= targets[lvl]) { onLevel(snap()); lvl++; continue; }
    if (!hc.length) { onLevel(snap()); lvl++; continue; }
    const { a, b, v, p } = pop();
    if (dead[a] || dead[b] || v !== ver[a] + ver[b]) continue;
    // topology
    const na = new Set<number>(), common = new Set<number>();
    for (const t of vt[a]) for (let i = 0; i < 3; i++) na.add(tri[t * 3 + i]);
    for (const t of vt[b]) for (let i = 0; i < 3; i++) { const q = tri[t * 3 + i]; if (q !== a && q !== b && na.has(q)) common.add(q); }
    let shared = 0; for (const t of vt[a]) if (tri[t * 3] === b || tri[t * 3 + 1] === b || tri[t * 3 + 2] === b) shared++;
    if (common.size !== shared || (onMid[a] && onMid[b] && shared !== 1)) continue;
    let bad = false;
    for (const me of [a, b]) for (const t of vt[me]) {
      const i0 = tri[t * 3], i1 = tri[t * 3 + 1], i2 = tri[t * 3 + 2]; if ((i0 === a || i1 === a || i2 === a) && (i0 === b || i1 === b || i2 === b)) continue;
      const n0 = nrm(i0, i1, i2), sv = [pos[me * 3], pos[me * 3 + 1], pos[me * 3 + 2]]; pos[me * 3] = p[0]; pos[me * 3 + 1] = p[1]; pos[me * 3 + 2] = p[2];
      const n1 = nrm(i0, i1, i2); pos[me * 3] = sv[0]; pos[me * 3 + 1] = sv[1]; pos[me * 3 + 2] = sv[2];
      const l0 = hypot(n0[0], n0[1], n0[2]), l1 = hypot(n1[0], n1[1], n1[2]), dt = n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2];
      if (l1 < 1e-7 || dt < 0.45 * l0 * l1) { bad = true; break; }
    }
    if (bad) continue;
    pos[a * 3] = p[0]; pos[a * 3 + 1] = p[1]; pos[a * 3 + 2] = p[2]; if (onMid[b]) onMid[a] = 1; dead[b] = 1; ver[a] += 1 + ver[b];
    for (let i = 0; i < 10; i++) Q[a * 10 + i] += Q[b * 10 + i];
    for (const t of vt[b]) { const has = tri[t * 3] === a || tri[t * 3 + 1] === a || tri[t * 3 + 2] === a; if (has) { alive[t] = 0; live--; for (let i = 0; i < 3; i++) { const q = tri[t * 3 + i]; if (q !== b) vt[q] = vt[q].filter(z => z !== t); } } else { for (let i = 0; i < 3; i++) if (tri[t * 3 + i] === b) tri[t * 3 + i] = a; vt[a].push(t); } }
    const nb = new Set<number>(); for (const t of vt[a]) for (let i = 0; i < 3; i++) if (tri[t * 3 + i] !== a) nb.add(tri[t * 3 + i]);
    for (const q of nb) { const c = cost(a, q); push(c.c, a, q, c.p); }
  }
}

export interface Final { pos: number[]; nor: number[]; mat: number[]; ao: number[]; proj: number[]; idx: number[] }
export function finish(m: Raw, parts: Part[], occ: D3): Final {
  const nt = m.lab.length, P = m.pos, cn: number[] = [], area: number[] = [], prj: number[] = [], byV: number[][] = Array.from({ length: P.length / 3 }, () => []);
  for (let t = 0; t < nt; t++) {
    const v = [m.tri[t * 3], m.tri[t * 3 + 1], m.tri[t * 3 + 2]], d = parts[m.part[t]].d;
    const g = (a: number) => (P[v[0] * 3 + a] + P[v[1] * 3 + a] + P[v[2] * 3 + a]) / 3, cx = g(0), cy = g(1), cf = g(2);
    const u = [0, 1, 2].map(i => P[v[1] * 3 + i] - P[v[0] * 3 + i]), w = [0, 1, 2].map(i => P[v[2] * 3 + i] - P[v[0] * 3 + i]);
    let fn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = hypot(fn[0], fn[1], fn[2]) || 1; fn = fn.map(q => q / l); area.push(l);
    const an = fn.map(abs); prj.push(an[0] >= an[1] * 0.85 && an[0] >= an[2] * 0.9 ? 0 : an[1] >= an[2] * 0.8 ? 1 : fn[2] > 0 ? 2 : 3);
    for (let i = 0; i < 3; i++) {
      const k = 0.28, x = P[v[i] * 3] * (1 - k) + cx * k, y = P[v[i] * 3 + 1] * (1 - k) + cy * k, f = P[v[i] * 3 + 2] * (1 - k) + cf * k;
      let n = grad(d, x, y, f, 0.1); if (n[0] * fn[0] + n[1] * fn[1] + n[2] * fn[2] < 0.55) n = fn as [number, number, number];
      cn.push(n[0], n[1], n[2]); byV[v[i]].push(t * 3 + i);
    }
  }
  const o: Final = { pos: [], nor: [], mat: [], ao: [], proj: [], idx: new Array(nt * 3) };
  for (let v = 0; v < byV.length; v++) {
    const cs = byV[v], cl: { n: number[]; s: number[]; c: number[] }[] = [];
    cs.sort((a, b) => area[floor(b / 3)] - area[floor(a / 3)]);
    for (const c of cs) {
      const n = [cn[c * 3], cn[c * 3 + 1], cn[c * 3 + 2]], w = area[floor(c / 3)] + 0.02; let hit = cl.find(q => { const l = hypot(q.s[0], q.s[1], q.s[2]); return (q.s[0] * n[0] + q.s[1] * n[1] + q.s[2] * n[2]) / l > 0.72; });
      if (!hit) cl.push(hit = { n, s: [0, 0, 0], c: [] });
      hit.s[0] += n[0] * w; hit.s[1] += n[1] * w; hit.s[2] += n[2] * w; hit.c.push(c);
    }
    const x = P[v * 3], y = P[v * 3 + 1], f = P[v * 3 + 2];
    for (const q of cl) {
      if (x < 1e-6 && abs(q.s[0]) < 0.75 * hypot(q.s[0], q.s[1], q.s[2])) q.s[0] = 0;
      const l = hypot(q.s[0], q.s[1], q.s[2]) || 1, n = q.s.map(a => a / l);
      let occl = 0, wt = 0; for (let i = 0, s = 1.4; i < 5; i++, s *= 1.75) { const w = 1 / (1 + i * 0.35), dd = occ(abs(x + n[0] * s), y + n[1] * s, f + n[2] * s); occl += w * min(1, max(0, (s * 0.92 - dd) / s)); wt += w; }
      const ao = max(0.12, 1 - 1.15 * occl / wt), keys = new Map<string, number>();
      for (const c of q.c) { const t = floor(c / 3), k = m.lab[t] + '|' + prj[t]; let j = keys.get(k); if (j === undefined) { j = o.pos.length / 3; keys.set(k, j); o.pos.push(x, y, f); o.nor.push(n[0], n[1], n[2]); o.mat.push(m.lab[t]); o.ao.push(ao); o.proj.push(prj[t]); } o.idx[c] = j; }
    }
  }
  return o;
}
