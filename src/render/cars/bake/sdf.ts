// Solid modelling with distance functions, used only by the offline baker (bake.ts), never by the game.
// Coordinates are game units: x = to the side (0 = centre line, always >= 0), y = up, f = forward.
export type D3 = (x: number, y: number, f: number) => number;
export type D2 = (u: number, v: number) => number;
export type P = [number, number, number?];       // corner with an optional fillet radius
const { min, max, hypot, abs, sqrt, cos, sin, PI } = Math;
export const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const sstep = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Rounded joins (radius r)
export const rmax = (a: number, b: number, r: number) => r <= 0 ? max(a, b) : min(-r, max(a, b)) + hypot(max(r + a, 0), max(r + b, 0));
export const rmin = (a: number, b: number, r: number) => r <= 0 ? min(a, b) : max(r, min(a, b)) - hypot(max(r - a, 0), max(r - b, 0));
export const and = (r: number, ...d: D3[]): D3 => (x, y, f) => { let v = d[0](x, y, f); for (let i = 1; i < d.length; i++) v = rmax(v, d[i](x, y, f), r); return v; };
export const or = (r: number, ...d: D3[]): D3 => (x, y, f) => { let v = d[0](x, y, f); for (let i = 1; i < d.length; i++) v = rmin(v, d[i](x, y, f), r); return v; };
export const cut = (r: number, a: D3, ...d: D3[]): D3 => (x, y, f) => { let v = a(x, y, f); for (const c of d) v = rmax(v, -c(x, y, f), r); return v; };
export const grow = (a: D3, by: number): D3 => (x, y, f) => a(x, y, f) - by;
export const move = (a: D3, dx: number, dy: number, df: number): D3 => (x, y, f) => a(x - dx, y - dy, f - df);

// Smooth curve through points (monotone cubic, flat beyond the ends)
export function crv(...t: [number, number][]): (v: number) => number {
  const n = t.length, m: number[] = [], s: number[] = [];
  for (let i = 0; i < n - 1; i++) s.push((t[i + 1][1] - t[i][1]) / (t[i + 1][0] - t[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : 2 * s[i - 1] * s[i] / (s[i - 1] + s[i]));
  return v => {
    if (v <= t[0][0]) return t[0][1]; if (v >= t[n - 1][0]) return t[n - 1][1];
    let i = 0; while (v > t[i + 1][0]) i++;
    const h = t[i + 1][0] - t[i][0], u = (v - t[i][0]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * t[i][1] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * t[i + 1][1] + (u3 - u2) * h * m[i + 1];
  };
}

export function fillet(pts: P[], defR = 0): [number, number][] {
  const out: [number, number][] = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], r0 = p[2] ?? defR;
    let ax = a[0] - p[0], ay = a[1] - p[1], bx = b[0] - p[0], by = b[1] - p[1];
    const la = hypot(ax, ay), lb = hypot(bx, by); ax /= la; ay /= la; bx /= lb; by /= lb;
    const ang = Math.acos(clamp(ax * bx + ay * by, -1, 1));
    if (r0 <= 0 || ang > PI - 0.02) { out.push([p[0], p[1]]); continue; }
    const th = Math.tan(ang / 2), t = min(r0 / th, la * 0.499, lb * 0.499), r = t * th;
    let mx = ax + bx, my = ay + by; const lm = hypot(mx, my); mx /= lm; my /= lm;
    const cx = p[0] + mx * r / sin(ang / 2), cy = p[1] + my * r / sin(ang / 2);
    const s0 = Math.atan2(p[1] + ay * t - cy, p[0] + ax * t - cx), s1 = Math.atan2(p[1] + by * t - cy, p[0] + bx * t - cx);
    let da = s1 - s0; while (da > PI) da -= 2 * PI; while (da < -PI) da += 2 * PI;
    const k = max(2, Math.ceil(abs(da) / 0.2));
    for (let j = 0; j <= k; j++) out.push([cx + r * cos(s0 + da * j / k), cy + r * sin(s0 + da * j / k)]);
  }
  return out;
}
export function poly(pts: P[], defR = 0): D2 {
  const q = fillet(pts, defR), n = q.length;
  const u0 = min(...q.map(p => p[0])), u1 = max(...q.map(p => p[0])), v0 = min(...q.map(p => p[1])), v1 = max(...q.map(p => p[1]));
  return (u, v) => {
    const far = max(u0 - u, u - u1, v0 - v, v - v1); if (far > 9) return far;   // far away: a rough distance is enough
    let d = 1e18, inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ex = q[j][0] - q[i][0], ey = q[j][1] - q[i][1], wx = u - q[i][0], wy = v - q[i][1];
      const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey + 1e-12)), dx = wx - ex * t, dy = wy - ey * t;
      d = min(d, dx * dx + dy * dy);
      if ((q[i][1] > v) !== (q[j][1] > v) && u < ex * (v - q[i][1]) / ey + q[i][0]) inside = !inside;
    }
    return inside ? -sqrt(d) : sqrt(d);
  };
}
// Extrusions: side view (f,y), front view (x,y), top view (x,f)
export const side = (p: P[], x0 = -99, x1 = 99, defR = 0, r = 0): D3 => { const d = poly(p, defR); return (x, y, f) => rmax(d(f, y), max(x - x1, x0 - x), r); };
export const front = (p: P[], f0 = -99, f1 = 99, defR = 0, r = 0): D3 => { const d = poly(p, defR); return (x, y, f) => rmax(d(x, y), max(f - f1, f0 - f), r); };
export const top = (p: P[], y0 = -99, y1 = 99, defR = 0, r = 0): D3 => { const d = poly(p, defR); return (x, y, f) => rmax(d(x, f), max(y - y1, y0 - y), r); };
export const box = (cx: number, cy: number, cf: number, hx: number, hy: number, hf: number, r = 0): D3 => (x, y, f) => {
  const a = abs(x - cx) - hx + r, b = abs(y - cy) - hy + r, c = abs(f - cf) - hf + r;
  return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - r;
};
// Rotate the space around the x axis through (cy, cf): positive = nose up
export const pitch = (a: D3, deg: number, cy: number, cf: number): D3 => { const c = cos(deg * PI / 180), s = sin(deg * PI / 180); return (x, y, f) => { const Y = y - cy, F = f - cf; return a(x, cy + Y * c - F * s, cf + F * c + Y * s); }; };
export const yaw = (a: D3, deg: number, cx: number, cf: number): D3 => { const c = cos(deg * PI / 180), s = sin(deg * PI / 180); return (x, y, f) => { const X = x - cx, F = f - cf; return a(cx + X * c - F * s, y, cf + F * c + X * s); }; };
export const roll = (a: D3, deg: number, cx: number, cy: number): D3 => { const c = cos(deg * PI / 180), s = sin(deg * PI / 180); return (x, y, f) => { const X = x - cx, Y = y - cy; return a(cx + X * c - Y * s, cy + Y * c + X * s, f); }; };
export const cylX = (cy: number, cf: number, rad: number, x0: number, x1: number, r = 0): D3 => (x, y, f) => rmax(hypot(y - cy, f - cf) - rad, max(x - x1, x0 - x), r);
export const cylF = (cx: number, cy: number, rad: number, f0: number, f1: number, r = 0): D3 => (x, y, f) => rmax(hypot(x - cx, y - cy) - rad, max(f - f1, f0 - f), r);
export const cylY = (cx: number, cf: number, rad: number, y0: number, y1: number, r = 0): D3 => (x, y, f) => rmax(hypot(x - cx, f - cf) - rad, max(y - y1, y0 - y), r);
export const ball = (cx: number, cy: number, cf: number, r: number, sx = 1, sy = 1, sf = 1): D3 => (x, y, f) => (hypot((x - cx) / sx, (y - cy) / sy, (f - cf) / sf) - r) * min(sx, sy, sf);
export const tube = (r: number, ...p: [number, number, number][]): D3 => (x, y, f) => {
  let d = 1e9;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1], ex = b[0] - a[0], ey = b[1] - a[1], ef = b[2] - a[2], wx = x - a[0], wy = y - a[1], wf = f - a[2];
    const t = clamp((wx * ex + wy * ey + wf * ef) / (ex * ex + ey * ey + ef * ef));
    d = min(d, hypot(wx - ex * t, wy - ey * t, wf - ef * t));
  }
  return d - r;
};
export const torusF = (cx: number, cy: number, cf: number, R: number, r: number): D3 => (x, y, f) => hypot(hypot(x - cx, y - cy) - R, f - cf) - r;
export const above = (y0: number): D3 => (_x, y) => y0 - y;
export const below = (y0: number): D3 => (_x, y) => y - y0;
export const ahead = (f0: number): D3 => (_x, _y, f) => f0 - f;
export const behind = (f0: number): D3 => (_x, _y, f) => f - f0;
export const outside = (x0: number): D3 => x => x0 - x;
export const inside = (x0: number): D3 => x => x - x0;

// A body shell: side profile (f,y) x half width. plan = half width along f, sect = change of width with height,
// crown = how much the top falls away to the sides, bow = how much nose and tail are rounded seen from above.
export interface Hull { side: P[]; plan: [number, number][]; sect: [number, number][]; crown?: number; bowF?: number; bowR?: number; r?: number; mid?: number }
export function hull(h: Hull): D3 {
  const s = poly(h.side), w = crv(...h.plan), t = crv(...h.sect), cr = h.crown ?? 0.003, bf = h.bowF ?? 0.004, br = h.bowR ?? 0.003, r = h.r ?? 3, mid = h.mid ?? 10;
  return (x, y, f) => {
    const x2 = x * x, k = sstep(mid - 30, mid + 30, f), ff = f + x2 * (bf * k - br * (1 - k)), yy = y + x2 * cr;
    const W = w(f) + t(y), sl = (w(f + 0.5) - w(f - 0.5)), st = t(y + 0.5) - t(y - 0.5);
    return rmax(s(ff, yy), (x - W) / sqrt(1 + sl * sl + st * st), r);
  };
}
// Round fuselage along f: radius table, stretched sideways (kx) and up (ky), centred at height cy
export function ellF(t: [number, number][], kx: number, ky: number, cy: number): D3 {
  const R = crv(...t);
  return (x, y, f) => { const a = x / kx, b = (y - cy) / ky, r = Math.hypot(a, b) || 1e-6, g = Math.hypot(a / kx, b / ky) / r, s = R(f + 0.5) - R(f - 0.5); return (r - R(f)) / Math.sqrt(g * g + s * s); };
}
// A window seen square-on: points are (sideways, along the slope), pivot (cy, cf), the glass normal leans up by `deg`.
export function facing(p: P[], deg: number, cy: number, cf: number): D3 {
  const d = poly(p), c = cos(deg * PI / 180), s = sin(deg * PI / 180);
  return (x, y, f) => { const a = y - cy, b = f - cf, n = b * c + a * s; return max(d(x, a * c - b * s), -9 - n, n - 14); };
}
