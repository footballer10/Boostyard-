import { SP } from './atlas';
import { clamp, pick, rnd, rr, TAU, TEAM_HOT, TEAM_RGB, WHITE, type RGB } from './core';
import type { Quads } from './quads';
import { RB, Ribbon, type Ribbons } from './ribbons';
import { SH, type Shapes } from './shapes';
import { SL, type Shells } from './shells';
import { SD, type Shards } from './shards';
// Goal explosions. Each one is written once, whole, with every piece's birth time in the future, so it costs nothing to
// run and slows down perfectly with the replay clock. Units are metres and seconds.
export interface Stage { q: Quads; rb: Ribbons; sh: Shapes; sl: Shells; so: Shells; sd: Shards; k: number }
interface G extends Stage { x: number; y: number; z: number; in_: number; team: RGB; hot: RGB; other: RGB }

const GOLD: RGB = [1.7, 0.95, 0.12];
const PARTY: RGB[] = [[1, 0.06, 0.14], [1, 0.6, 0.02], [0.05, 0.75, 0.2], [0.03, 0.38, 1], [0.6, 0.08, 1], [1, 0.15, 0.6], [0.02, 0.8, 0.85]];
const pen = new Ribbon();
const N = (g: Stage, n: number) => Math.max(1, Math.round(n * g.k));

// A glowing arc drawn along a thrown path: used for sparks, rockets and streamers.
function arc(g: Stage, x: number, y: number, z: number, vx: number, vy: number, vz: number, grav: number, drag: number, t0: number, dur: number, steps: number, width: number, life: number, style: number, c: RGB, alpha = 1, add = 0.6) {
  pen.end(); pen.style = style; pen.width = width; pen.life = life; pen.alpha = alpha; pen.add = add; pen.col(c); pen.nx = pen.ny = pen.nz = 0; pen.along = rnd() * 9; pen.fromZero = true;
  for (let i = 0; i <= steps; i++) {
    const t = (dur * i) / steps, e = drag > 0 ? (1 - Math.exp(-drag * t)) / drag : t, py = y + (drag > 0 ? (vy - grav / drag) * e + (grav / drag) * t : vy * t + 0.5 * grav * t * t);
    if (py < 0.05) break;
    g.rb.to(pen, x + vx * e, py, z + vz * e, g.rb.time + t0 + t);
  }
  pen.end();
}
// A jagged lightning bolt between two points, with side branches.
function bolt(g: Stage, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, t0: number, life: number, width: number, c: RGB, jag: number, branch = true) {
  const n = 11; pen.end(); pen.style = 10; pen.life = life; pen.alpha = 1; pen.add = 0.75; pen.col(c); pen.width = width; pen.fromZero = false; pen.nx = pen.ny = pen.nz = 0;
  let bx = 0, by = 0, bz = 0;
  for (let i = 0; i <= n; i++) {
    const f = i / n, j = i === 0 || i === n ? 0 : jag, x = x0 + (x1 - x0) * f + rr(-j, j), y = y0 + (y1 - y0) * f + rr(-j, j) * 0.5, z = z0 + (z1 - z0) * f + rr(-j, j);
    g.rb.to(pen, x, y, z, g.rb.time + t0);
    if (i === 4) { bx = x; by = y; bz = z; }
  }
  pen.end();
  if (branch) bolt(g, bx, by, bz, bx + rr(-6, 6), Math.max(0.2, by - rr(4, 8)), bz + rr(-6, 6), t0, life * 0.7, width * 0.5, c, jag * 0.8, false);
}
const flash = (g: G, t: number, r: number, c: RGB, k = 1.6, life = 0.35) => {
  g.sh.def(SH.flash).at(g.x, g.y, g.z).face().size(r * 0.5, r).col(c, k, c, k * 0.6); g.sh.delay = t; g.sh.life = life; g.sh.add = 0.85; g.sh.seed = rnd(); g.sh.emit();
};
const floorGlow = (g: G, t: number, r: number, c: RGB, life: number, alpha = 0.8, x = g.x, z = g.z) => {
  g.sh.def(SH.glow).at(x, 0.03, z).size(r * 0.7, r).col(c); g.sh.delay = t; g.sh.life = life; g.sh.alpha = alpha; g.sh.add = 0.9; g.sh.emit();
};
const ring = (g: G, t: number, r: number, life: number, c: RGB, c2: RGB, w = 1, y = 0.05, style: number = SH.shock, x = g.x, z = g.z) => {
  g.sh.def(style).at(x, y, z).size(r * 0.06, r).col(c, 1, c2, 1); g.sh.delay = t; g.sh.life = life; g.sh.param = w; g.sh.add = 0.55; g.sh.seed = rnd(); g.sh.grow = 2.6; g.sh.emit();
};
// Rolling smoke and fire bank.
const bank = (g: G, t: number, n: number, sp: number, s: number, c: RGB, c2: RGB, life: number, alpha = 0.85, add = 0) => {
  const q = g.q.def(); q.add = add; q.alpha = alpha; q.drag = 2.6; q.grav = 0.8; q.out = 0.25; q.fadeIn = 0.02; q.col(c, 1, c2, 1); q.grow = 2.4;
  for (let i = N(g, n); i--;) {
    q.at(g.x + rr(-1.5, 1.5), g.y + rr(-0.6, 0.8), g.z + rr(-0.8, 0.8)).burst(sp * 0.35, sp, true); q.vy *= 0.75; q.vz += g.in_ * sp * 0.25;
    q.sprite = rnd() < 0.5 ? SP.puff : SP.puff2; q.delay = t + rnd() * 0.06; q.life = life * rr(0.6, 1); q.size(s * 0.35, s * rr(0.8, 1.3)); q.spin = rr(-0.9, 0.9); q.emit();
  }
};
const sparks = (g: G, t: number, n: number, sp: number, c: RGB, c2: RGB, size = 0.07, life = 1.1, grav = -9) => {
  const q = g.q.def(); q.sprite = SP.spark; q.add = 0.85; q.drag = 1.1; q.grav = grav; q.stretch = 0.035; q.out = 0.5; q.grow = 1; q.col(c, 1, c2, 1);
  for (let i = N(g, n); i--;) { q.at(g.x, g.y, g.z).burst(sp * 0.3, sp, true); q.vz += g.in_ * sp * 0.2; q.delay = t + rnd() * 0.04; q.life = life * rr(0.5, 1); q.size(size, size * 0.4); q.emit(); }
};

// Two shafts of light that shoot up from the goal posts.
function jets(g: G, c: RGB, c2: RGB) {
  const sl = g.sl; for (const k of [1, -1]) { sl.def(SL.beam).at(k * 9.3, 0.2, g.z + g.in_ * 0.4).size(0.35, 2.6, 34).col(c, 1.1, c2, 1); sl.vx = k * 0.22; sl.vy = 1; sl.vz = g.in_ * 0.22; sl.delay = 0.06; sl.life = 1.5; sl.add = 0.85; sl.alpha = 0.85; sl.emit(); }
}
// The opening of every special explosion: light shafts, a fan of sparks, and team smoke bursting out past both posts. The middle stays free for the show itself.
function opening(g: G) {
  const { q } = g, T = g.team, H = g.hot, white: RGB = [H[0] * 0.7 + 0.7, H[1] * 0.7 + 0.7, H[2] * 0.7 + 0.7];
  jets(g, white, H); sparks(g, 0, 90, 44, [2, 1.3, 0.35], GOLD, 0.12, 1.5); sparks(g, 0, 90, 44, white, H, 0.12, 1.5);
  q.def(); q.alpha = 0.95; q.drag = 2.4; q.grav = 0.8; q.out = 0.4; q.fadeIn = 0.02; q.grow = 2.6; q.add = 0.08;
  for (const s of [1, -1]) for (let i = N(g, 20); i--;) { const v = rr(6, 27); q.at(s * 9.6, rr(0.6, 2.5), g.z + g.in_ * rr(0.5, 1.5)).vel(s * v, rr(3, 21) * (1.2 - v / 34), g.in_ * rr(1, 9)); q.sprite = i & 1 ? SP.puff : SP.puff2; q.delay = 0.03 + rnd() * 0.08; q.life = rr(0.9, 1.7); q.size(0.8, rr(1.8, 3.1)); q.rot = rnd() * 0.8; q.spin = rr(-0.25, 0.25); const k = rr(0.6, 1.15); q.col(i % 3 ? H : T, k, T, k * 0.8); q.emit(); }
}

function classic(g: G) {
  const { q, sl } = g, T = g.team, H = g.hot, dark: RGB = [T[0] * 0.35 + 0.08, T[1] * 0.35 + 0.08, T[2] * 0.35 + 0.1], white: RGB = [H[0] * 0.7 + 0.7, H[1] * 0.7 + 0.7, H[2] * 0.7 + 0.7];
  flash(g, 0, 16, H, 1.3); floorGlow(g, 0, 30, T, 1.6);
  ring(g, 0.02, 36, 1.15, H, T, 1); ring(g, 0.25, 24, 1, T, T, 0.8); ring(g, 0.55, 42, 1.3, H, T, 0.7, 0.05, SH.thin);
  // an upright ring sweeps out of the goal mouth
  g.sh.def(SH.shock).at(g.x, g.y + 1, g.z + g.in_).norm(0, 0, 1).size(1, 15).col(H, 1, T, 1); g.sh.delay = 0.05; g.sh.life = 0.7; g.sh.param = 0.5; g.sh.alpha = 0.8; g.sh.emit();
  sl.def(SL.dome).at(g.x, 0.2, g.z).size(1, 19).col(H, 1, T, 1); sl.life = 1.05; sl.add = 0.7; sl.seed = rnd() * 9; sl.emit();
  // white heart, a big coloured cloud that rolls upwards, then darker smoke lit from within. Clouds keep nearly upright, so they stay lit from above.
  const cloud = (t: number, n: number, out: number, rise: number, z: number, c: RGB, c2: RGB, life: number, alpha: number, add: number, h0 = 0) => {
    q.def(); q.add = add; q.alpha = alpha; q.drag = 2.3; q.grav = 1.1; q.out = 0.45; q.fadeIn = 0.02; q.grow = 2.6; q.col(c, 1, c2, 1);
    for (let i = N(g, n); i--;) { const a = i * 2.39996, r = Math.sqrt((i + 0.5) / n), s = out * r; q.at(g.x + Math.cos(a) * r * 1.6, g.y + h0 + rr(-0.6, 0.8), g.z + g.in_ * (0.6 + r)).vel(Math.cos(a) * s, rise * (1.15 - r * 0.75) * rr(0.75, 1.1), Math.sin(a) * s * 0.6 + g.in_ * out * 0.3); q.sprite = i & 1 ? SP.puff : SP.puff2; q.delay = t + rnd() * 0.07; q.life = life * rr(0.7, 1); q.size(z * 0.3, z * rr(0.8, 1.2)); q.rot = rnd() * 0.8; q.spin = rr(-0.25, 0.25); const k = rr(0.55, 1.15); q.col(c, k, c2, k); q.emit(); }
  };
  const deep: RGB = [T[0] * 0.5 + 0.02, T[1] * 0.5 + 0.02, T[2] * 0.5 + 0.03];
  cloud(0.08, 26, 26, 20, 4.8, T, deep, 2, 0.92, 0.05); cloud(0.02, 28, 19, 26, 3.9, H, T, 1.6, 1, 0.1); cloud(0, 14, 10, 22, 3.2, white, H, 0.8, 1, 0.35);
  jets(g, white, H); // and gold in every blast, so it stands out from the team colour
  for (let i = N(g, 70); i--;) { const a = rnd() * TAU, s = rr(6, 24), v = g.sd.def(i % 3 ? SD.block : SD.plate).at(g.x, g.y, g.z + g.in_).vel(Math.cos(a) * s, rr(10, 27), Math.sin(a) * s * 0.7 + g.in_ * 8).size(rr(0.12, 0.3)); v.col(i % 4 === 0 ? GOLD : i % 4 === 1 ? [0.9, 0.92, 0.96] : T, 0.95); v.glow = 0.5; v.life = rr(2, 3); v.delay = rnd() * 0.06; v.emit(); }
  // three pops high over the goal, one after the other
  for (let s = 0; s < 3; s++) {
    const X = g.x + [-13, 13, 0][s], Y = [13, 14, 17][s], Z = g.z + g.in_ * [11, 12, 13][s], t = [0.42, 0.62, 0.86][s], c = s === 1 ? GOLD : H, n = N(g, s === 2 ? 130 : 90);
    g.sh.def(SH.flash).at(X, Y, Z).face().size(2, 6 + s).col(white, 1.1, c, 1); g.sh.delay = t; g.sh.life = 0.25; g.sh.add = 0.9; g.sh.seed = rnd(); g.sh.emit();
    q.def(); q.sprite = SP.spark; q.add = 0.75; q.drag = 1.9; q.grav = -3.5; q.stretch = 0.06; q.grow = 1; q.out = 0.55; q.col(c, 1.8, s === 1 ? GOLD : T, 1.3);
    for (let i = 0; i < n; i++) { const u = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996, r = Math.sqrt(1 - u * u), v = (s === 2 ? 20 : 15) * rr(0.9, 1); q.at(X, Y, Z).vel(Math.cos(a) * r * v, u * v, Math.sin(a) * r * v); q.delay = t; q.life = rr(1.1, 1.6); q.size(0.19, 0.07); q.emit(); }
  }
  // rolling front along the pitch
  q.def(); q.drag = 2.1; q.grow = 2; q.out = 0.2; q.alpha = 0.9; q.add = 0.15;
  for (let i = N(g, 46); i--;) { const a = rnd() * TAU, s = rr(24, 44); q.sprite = i & 1 ? SP.puff : SP.puff2; q.at(g.x, 0.7, g.z + g.in_).vel(Math.cos(a) * s, rr(0, 3), Math.abs(Math.sin(a)) * s * g.in_); q.life = rr(0.8, 1.5); q.size(0.7, rr(1.4, 2.4)); q.col(i % 3 ? T : H, 1, dark, 1); q.spin = rr(-1, 1); q.emit(); }
  sparks(g, 0, 170, 46, white, H, 0.13, 1.7); sparks(g, 0.02, 110, 40, [2, 1.3, 0.35], GOLD, 0.13, 1.9);
  for (let i = N(g, 26); i--;) { const a = rnd() * TAU, s = rr(8, 22); arc(g, g.x, g.y, g.z, Math.cos(a) * s, rr(11, 24), Math.sin(a) * s * 0.7 + g.in_ * 7, -17, 0.3, 0, rr(1.4, 2.2), 18, rr(0.16, 0.3), 0.6, i % 3 ? RB.flame : RB.soft, i % 3 === 0 ? GOLD : i & 1 ? H : T, 1, 0.45); }
  q.def(); q.sprite = SP.ember; q.add = 0.8; q.col(H, 1.2, T, 1.2); q.turb = 1.6; q.drag = 1; q.grav = 0.7; q.mode = 3;
  for (let i = N(g, 190); i--;) { q.at(g.x + rr(-12, 12), rr(0.5, 9), g.z + g.in_ * rr(0, 14)).burst(0.5, 4, true); q.delay = rr(0.25, 1); q.life = rr(1.1, 2.2); q.size(rr(0.06, 0.15), 0.02); q.emit(); }
}

function fireworks(g: G) {
  const { q } = g, shells = Math.round(5 + 4 * clamp(g.k));
  flash(g, 0, 8, [1.3, 1, 0.5], 1.2); floorGlow(g, 0, 16, [1.2, 0.7, 0.2], 0.8); bank(g, 0.02, 34, 19, 3.2, g.hot, g.team, 1.7, 0.95, 0.1); ring(g, 0.02, 30, 1.1, g.hot, g.team, 0.9);
  sparks(g, 0, 160, 34, [1.8, 1.3, 0.5], [1.4, 0.4, 0.05], 0.12, 1.4);
  for (let s = 0; s < shells; s++) {
    const f = shells > 1 ? s / (shells - 1) : 0.5, big = s === shells - 1, tx = big ? 0 : (f - 0.5) * 34 + rr(-2, 2), up = big ? 0.62 : 0.5 + rnd() * 0.12, t0 = big ? 0.95 : s * 0.13;
    const H = big ? 13 : rr(6, 12), ez = g.in_ * (big ? 9 : rr(2, 14)), vy = H / up + 0.5 * 12 * up;
    const c = big ? g.hot : s % 3 === 0 ? g.team : pick(PARTY), c2 = s % 3 === 0 ? g.hot : pick(PARTY);
    arc(g, g.x + tx * 0.25, 0.3, g.z, (tx * 0.75) / up, vy, ez / up, -12, 0, t0, up, 12, 0.13, 0.4, RB.soft, [1.6, 1.1, 0.45], 1, 0.75);
    const X = g.x + tx, Y = 0.3 + H, Z = g.z + ez, T = t0 + up, kind = big ? 0 : s % 4, sp = big ? 19 : 13;
    g.sh.def(SH.flash).at(X, Y, Z).face().size(1.5, big ? 9 : 5).col([1.6, 1.4, 1.1], 1, c, 1.3); g.sh.delay = T; g.sh.life = 0.22; g.sh.add = 0.9; g.sh.seed = rnd(); g.sh.emit();
    floorGlow(g, T, big ? 22 : 13, c, 0.7, 0.35, X, Z);
    q.def(); q.sprite = SP.spark; q.add = 0.75; q.drag = kind === 2 ? 1.5 : 2.1; q.grav = kind === 2 ? -4.5 : -2.6; q.stretch = 0.055; q.grow = 1; q.out = 0.55;
    const n = N(g, big ? 190 : 95), ph = rnd() * 9, tilt = rr(-0.7, 0.7);
    for (let i = 0; i < n; i++) {
      // even points on a ball
      const u = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + ph, r = Math.sqrt(1 - u * u); let dx = Math.cos(a) * r, dy = u, dz = Math.sin(a) * r, v = sp * rr(0.93, 1);
      const inner = kind === 0 && i % 3 === 0; if (inner) v *= 0.55;
      if (kind === 1) { const b = (i / n) * TAU; dx = Math.cos(b); dy = Math.sin(b) * Math.sin(tilt); dz = Math.sin(b) * Math.cos(tilt); if (i % 4 === 0) { v *= 0.35; dy += rr(-0.5, 0.5); } }
      if (kind === 3) { const b = (i / n) * TAU, w = Math.sin(b); dx = w * w * w; dy = 0.81 * Math.cos(b) - 0.31 * Math.cos(2 * b) - 0.12 * Math.cos(3 * b) - 0.06 * Math.cos(4 * b); dz = rr(-0.06, 0.06); v = sp; }
      q.at(X, Y, Z).vel(dx * v, dy * v, dz * v); q.delay = T; q.life = (kind === 2 ? 1.9 : 1.35) * rr(0.8, 1); q.size(big ? 0.21 : 0.16, 0.07);
      if (kind === 2) q.col([1.7, 1.15, 0.35], 1, [1.2, 0.35, 0.04], 1); else if (inner) q.col(c2, 1.7, c2, 1.2); else q.col(c, 2, c, 1.3);
      q.emit();
    }
    q.def(); q.sprite = SP.twinkle; q.mode = 3; q.add = 0.9; q.drag = 2; q.grav = -1.6; q.col([1.8, 1.6, 1.2], 1, c, 1.4);
    for (let i = N(g, big ? 50 : 18); i--;) { q.at(X, Y, Z).burst(sp * 0.5, sp * 1.02); q.delay = T + rr(0.35, 0.7); q.at(X + q.vx * 0.32, Y + q.vy * 0.32, Z + q.vz * 0.32); q.vx *= 0.3; q.vy *= 0.3; q.vz *= 0.3; q.life = rr(0.4, 0.9); q.size(0.22, 0.08); q.emit(); }
  }
}

function blackhole(g: G) {
  const { q, sl, so, sh } = g, T = 1.45, y = Math.max(4.2, g.y), z = g.z + g.in_ * 3, A: RGB = [1.5, 0.55, 1.9], B: RGB = [0.25, 0.1, 1.3], C: RGB = [1.7, 0.85, 0.25];
  // pull everything in
  so.def(SL.hole).at(g.x, y, z).size(0, 3).col(C, 0.9); so.life = T + 0.08; so.emit();
  sh.def(SH.disk).at(g.x, y, z).norm(0.18, 1, 0.22 * g.in_).size(9.6).col(C, 0.62, A, 0.55); sh.life = T; sh.add = 0.5; sh.emit();
  sh.def(SH.thin).at(g.x, y, z).face().size(3.2, 3.5).col([1.5, 0.95, 0.5]); sh.life = T; sh.param = 2; sh.grow = 1; sh.add = 0.7; sh.emit();
  for (let i = 0; i < 4; i++) { sh.def(SH.thin).at(g.x, 0.05, g.z).size(26 - i * 2, 2).col(B, 1.1); sh.delay = i * 0.3; sh.life = 0.75; sh.param = 1.6; sh.grow = 1; sh.add = 0.6; sh.emit(); }
  floorGlow(g, 0, 15, B, T + 0.3, 0.8, g.x, z);
  q.def(); q.sprite = SP.spark; q.add = 0.75; q.stretch = 0.09; q.grow = 1; q.fadeIn = 0.25; q.out = 0.95; q.px = g.x; q.py = y; q.pz = z;
  for (let i = N(g, 330); i--;) {
    const r = rr(7, 19), a = rnd() * TAU, l = rr(0.45, 0.95), h = rr(-3.4, 7), k = (r - 3.2) / (r * l);
    q.at(g.x + Math.cos(a) * r, Math.max(0.3, y + h), z + Math.sin(a) * r); q.vel((g.x - q.x) * k, (y - q.y) * 0.9 / l, (z - q.z) * k); q.orbit = 2.7; q.life = l; q.delay = rr(0, T - l); q.size(0.13, 0.05);
    q.col(i % 3 ? A : C, 0.9, C, 0.9); q.emit();
  }
  for (let i = N(g, 26); i--;) { const a = rnd() * TAU, r = rr(8, 17), l = rr(0.8, 1.2), X = g.x + Math.cos(a) * r, Z = z + Math.sin(a) * r, Y = rr(0.3, 9), e = (1 - Math.exp(-1.2 * l)) / 1.2; g.sd.def(i % 3 ? SD.plate : SD.rock).at(X, Y, Z).vel((g.x - X) / e, (y - Y) / e, (z - Z) / e).size(rr(0.2, 0.5)).col(i % 2 ? [0.3, 0.2, 0.5] : g.team, 0.7); g.sd.grav = 0; g.sd.delay = rr(0, T - l); g.sd.life = l; g.sd.spin = 7; g.sd.emit(); }
  // the release
  const X = g.x; g.z = z; const oy = g.y; g.y = y;
  sh.def(SH.flash).at(X, y, z).face().size(5, 17).col([1.6, 1.3, 1.9], 1.1, A, 1); sh.delay = T; sh.life = 0.4; sh.add = 0.85; sh.emit();
  sh.def(SH.shock).at(X, y, z).norm(0.1, 1, 0.12 * g.in_).size(2, 38).col(C, 1, A, 1); sh.delay = T; sh.life = 1.3; sh.param = 0.55; sh.add = 0.6; sh.emit();
  sh.def(SH.thin).at(X, y, z).norm(0.1, 1, 0.12 * g.in_).size(2, 46).col(WHITE, 1.2); sh.delay = T; sh.life = 1.1; sh.param = 0.8; sh.add = 0.8; sh.emit();
  ring(g, T, 30, 1.2, A, B, 0.8);
  sl.def(SL.dome).at(X, y, z).size(1, 14).col(A, 1, B, 1); sl.delay = T; sl.life = 0.9; sl.seed = 3; sl.emit();
  for (const s of [1, -1]) { sl.def(SL.beam).at(X, y, z).size(0.5, 1.1, 22).col(A, 1.3, B, 1); sl.vx = 0.1 * s; sl.vy = s; sl.vz = 0.12 * s * g.in_; sl.delay = T; sl.life = 0.8; sl.add = 0.8; sl.emit(); }
  q.def(); q.sprite = SP.spark; q.add = 0.8; q.stretch = 0.06; q.drag = 1.6; q.grow = 1; q.out = 0.5;
  for (let i = N(g, 260); i--;) { q.at(X, y, z).burst(8, 38); if (i % 2) q.vy *= 0.12; q.life = rr(0.7, 1.6); q.delay = T + rnd() * 0.05; q.size(0.13, 0.04); q.col(i % 3 ? A : C, 1.2, i % 2 ? B : A, 1.1); q.emit(); }
  q.def(); q.sprite = SP.twinkle; q.mode = 3; q.add = 0.85; q.drag = 1.8; q.turb = 0.8;
  for (let i = N(g, 90); i--;) { q.at(X, y, z).burst(4, 26); q.life = rr(1, 1.7); q.delay = T; q.size(0.2, 0.06); q.col(i % 2 ? A : WHITE, 1.4, B, 1.3); q.emit(); }
  g.y = oy;
}

function crystal(g: G) {
  const { q, sd, sh } = g, T = 1.05, C: RGB[] = [[0.12, 0.75, 1.15], [0.5, 0.25, 1.3], g.team, [0.25, 1, 0.95]];
  flash(g, 0, 7, [0.6, 1.3, 1.7], 1.1); ring(g, 0, 20, 0.8, [0.5, 1.2, 1.6], [0.2, 0.3, 1.2], 0.6); floorGlow(g, 0, 17, [0.12, 0.55, 1.2], T + 0.7, 0.9);
  const n = Math.round(13 + 12 * clamp(g.k));
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, r = Math.sqrt(i / n) * 10, main = i === 0, h = main ? 8.6 : rr(2.4, 5.6) * (1.25 - r / 15), x = g.x + Math.cos(a) * r * 1.15, z = g.z + g.in_ * 2.5 + Math.sin(a) * r * 0.75, c = main ? C[0] : C[i % 4];
    const lx = main ? 0.06 : Math.cos(a) * r * 0.095, lz = main ? 0.05 : Math.sin(a) * r * 0.095, dl = main ? 0 : 0.05 + r * 0.045;
    sd.def(SD.crystal).at(x, -0.3, z).size(main ? 1.9 : h * 0.25, h, main ? 1.9 : h * 0.25).col(c, 0.75); sd.mode = 1; sd.ax = lx; sd.ay = 1; sd.az = lz; sd.delay = dl; sd.growT = 0.22; sd.glow = 0.55; sd.life = T - dl + r * 0.02; sd.emit();
    const tb = T + r * 0.02, L = Math.hypot(lx, 1, lz);
    // shatter along the crystal's own length
    for (let j = N(g, main ? 20 : 8); j--;) {
      const f = rr(0.1, 1.6) * h; sd.def(rnd() < 0.7 ? SD.crystal : SD.block).at(x + (lx / L) * f, f / L, z + (lz / L) * f).vel(lx * 9 + rr(-7, 7), rr(2, 12), lz * 9 + rr(-6, 6) + g.in_ * 3).col(c, 0.95);
      const s = rr(0.18, 0.5) * (main ? 1.5 : 1); sd.size(s * 0.6, s * 1.3, s * 0.6); sd.delay = tb; sd.life = rr(1.1, 2.1); sd.spin = 11; sd.glow = 0.7; sd.emit();
    }
    q.def(); q.sprite = SP.twinkle; q.mode = 3; q.add = 0.85; q.drag = 1.6; q.grav = -1.5; q.col([1.3, 1.6, 1.9], 1, c, 1.6);
    for (let j = N(g, main ? 26 : 8); j--;) { const f = rr(0.1, 1.6) * h; q.at(x + (lx / L) * f, f, z + (lz / L) * f).burst(2, 12, true); q.delay = tb; q.life = rr(0.6, 1.6); q.size(rr(0.14, 0.32), 0.05); q.emit(); }
    q.sprite = SP.puff; q.mode = 0; q.add = 0.15; q.alpha = 0.4; q.grav = 0.3; q.col([0.55, 0.85, 1.05], 1, [0.2, 0.35, 0.6], 1);
    for (let j = N(g, 1.4); j--;) { q.at(x, rr(0.5, h), z).burst(1, 6, true); q.delay = tb; q.life = rr(0.6, 1.2); q.size(0.5, 1.8); q.emit(); }
  }
  g.y = 3; flash(g, T, 14, [0.7, 1.3, 1.7], 1.1); ring(g, T, 32, 1.1, [0.7, 1.4, 1.8], [0.3, 0.3, 1.3], 0.8); ring(g, T + 0.12, 38, 1.2, [0.5, 0.4, 1.5], [0.2, 0.2, 1], 0.5, 0.05, SH.thin);
  sh.def(SH.impact).at(g.x, 3, g.z).face().size(4, 15).col([0.9, 1.5, 1.8], 1, [0.3, 0.4, 1.4], 1); sh.delay = T; sh.life = 0.38; sh.add = 0.7; sh.emit();
}

function tornado(g: G) {
  const { q, sl, sd } = g, life = 2.7, z = g.z + g.in_ * 5, D: RGB = [0.42, 0.46, 0.62], hot = g.hot;
  ring(g, 0, 22, 0.9, [0.8, 0.85, 1], g.team, 0.8, 0.05, SH.shock, g.x, z); floorGlow(g, 0, 15, g.team, life, 0.8, g.x, z);
  sl.def(SL.funnel).at(g.x, 0, z).size(0, 7.6, 18).col([0.5, 0.55, 0.72], 1, [g.team[0] * 0.3 + 0.03, g.team[1] * 0.3 + 0.03, g.team[2] * 0.3 + 0.05], 1); sl.life = life; sl.add = 0.12; sl.seed = 2; sl.wob = 1; sl.alpha = 0.92; sl.emit();
  sl.def(SL.funnel).at(g.x, 0, z).size(0, 5.4, 16).col(hot, 0.7, g.team, 0.8); sl.life = life; sl.add = 0.55; sl.seed = 7; sl.wob = 1; sl.alpha = 0.5; sl.emit();
  // dust skirt and cloud crown
  q.def(); q.px = g.x; q.pz = z; q.grow = 1.4; q.out = 0.35; q.fadeIn = 0.15; q.alpha = 0.6; q.add = 0;
  for (let i = N(g, 80); i--;) { const a = rnd() * TAU, r = rr(1.6, 5), top = i % 3 === 0; q.sprite = i & 1 ? SP.puff : SP.puff2; q.at(g.x + Math.cos(a) * r, top ? rr(12, 16) : rr(0.2, 1.3), z + Math.sin(a) * r); q.vel(Math.cos(a) * (top ? 2.5 : 3.5), top ? 0.3 : rr(0.2, 1.2), Math.sin(a) * (top ? 2.5 : 3.5)); q.orbit = top ? 1.6 : 2.6; q.delay = rr(top ? 0.35 : 0, life - 1.1); q.life = rr(0.7, 1.2); q.size(0.5, top ? 2.2 : 1.5); q.col(D, top ? 0.8 : 1, D, 0.45); q.emit(); }
  // debris riding the spiral
  q.def(); q.px = g.x; q.pz = z; q.grow = 1; q.out = 0.85; q.fadeIn = 0.05; q.mode = 1; q.spin = 7;
  for (let i = N(g, 230); i--;) { const a = rnd() * TAU; q.sprite = i % 3 ? SP.card : SP.leaf; q.at(g.x + Math.cos(a) * 0.9, 0.2, z + Math.sin(a) * 0.9); q.life = rr(1, 1.7); const o = rr(2.2, 5.6) / q.life; q.vel(Math.cos(a) * o, rr(11, 16.5) / q.life, Math.sin(a) * o); q.orbit = rr(4.2, 6); q.delay = rr(0.05, life - q.life); q.size(rr(0.12, 0.22)); q.col(i % 2 ? hot : i % 5 ? g.team : WHITE, i % 2 ? 0.9 : 1.1); q.emit(); }
  q.def(); q.px = g.x; q.pz = z; q.sprite = SP.spark; q.add = 0.8; q.stretch = 0.05; q.grow = 1; q.fadeIn = 0.1;
  for (let i = N(g, 90); i--;) { const a = rnd() * TAU; q.at(g.x + Math.cos(a), 0.3, z + Math.sin(a)); q.life = rr(0.8, 1.4); const o = rr(1.4, 5.2) / q.life; q.vel(Math.cos(a) * o, rr(10, 17) / q.life, Math.sin(a) * o); q.orbit = rr(5, 7.5); q.delay = rr(0, life - q.life); q.size(0.09, 0.05); q.col(hot, 1.2); q.emit(); }
  // flung out when it dies
  g.y = 6; const oz = g.z; g.z = z; ring(g, life - 0.35, 34, 1, hot, g.team, 0.6);
  for (let i = N(g, 26); i--;) { const a = rnd() * TAU, y = rr(2, 13); sd.def(i % 3 ? SD.plate : SD.block).at(g.x + Math.cos(a) * 3, y, z + Math.sin(a) * 3).vel(-Math.sin(a) * rr(6, 15), rr(2, 8), Math.cos(a) * rr(6, 15)); sd.col(i % 2 ? g.team : [0.7, 0.72, 0.8], 0.9); sd.size(rr(0.2, 0.42)); sd.delay = life - 0.5; sd.life = rr(1.1, 1.7); sd.spin = 9; sd.emit(); }
  g.z = oz;
  for (let i = 0; i < 4; i++) { const t = 0.5 + i * 0.5 + rnd() * 0.2, a = rnd() * TAU; bolt(g, g.x + Math.cos(a) * 4, 15, z + Math.sin(a) * 4, g.x + rr(-2, 2), 0.2, z + rr(-2, 2), t, 0.2, 0.28, [1.1, 1.4, 2], 0.9); floorGlow(g, t, 16, [0.8, 1, 1.6], 0.25, 0.6, g.x, z); }
}

function neon(g: G) {
  const { q, sh, sl } = g, A: RGB = [0.05, 1, 1.35], B: RGB = [1.35, 0.06, 0.9], z = g.z + g.in_ * 4;
  sh.def(SH.grid).at(g.x, 0.04, z).size(38).col(A, 1, B, 1.1); sh.life = 2.6; sh.add = 0.7; sh.seed = 3; sh.emit();
  sl.def(SL.wire).at(g.x, 0, z).size(1, 15).col(A, 1, B, 1); sl.life = 1.9; sl.add = 0.7; sl.emit();
  sl.def(SL.wire).at(g.x, 0, z).size(1, 9).col(B, 1.1, g.hot, 1); sl.life = 1.6; sl.delay = 0.35; sl.add = 0.7; sl.emit();
  flash(g, 0, 10, B, 1.2, 0.3); for (let i = 0; i < 3; i++) ring(g, i * 0.42, 34, 1, i & 1 ? B : A, g.team, 1.6, 0.06, SH.thin, g.x, z);
  // equaliser towers sweeping outwards
  for (let i = -6; i <= 6; i++) { const d = Math.abs(i), h = [11, 6.5, 9, 5, 7.5, 4, 5.5][d]; for (let p = 0; p < 2; p++) { sl.def(SL.pillar).at(g.x + i * 2.3, 0, z + g.in_ * (3 - d * 0.75)).size(0.55, 0.42, p ? h * 0.75 : h).col(i % 2 ? A : B, 1.15); sl.delay = 0.1 + d * 0.075 + p * 0.72; sl.life = 0.85; sl.add = 0.6; sl.emit(); } }
  q.def(); q.add = 0.35; q.rot = 0; q.out = 0.8; q.grow = 1;
  for (let i = N(g, 210); i--;) { q.sprite = i % 3 ? SP.pixel : SP.pixelO; q.at(g.x + rr(-1, 1), g.y, g.z).burst(5, 24, true); q.vz = Math.abs(q.vz) * g.in_; q.drag = 2; q.grav = i & 1 ? 1.4 : -4; q.delay = rnd() * 0.08; q.life = rr(0.7, 2); q.size(rr(0.1, 0.27), 0.05); q.col(i % 3 === 0 ? A : i % 3 === 1 ? B : g.hot, 1.1, i & 1 ? A : B, 1); q.emit(); }
  q.def(); q.add = 0.4; q.rot = 0; q.sprite = SP.pixel; q.mode = 3; q.out = 0.8;
  for (let i = N(g, 130); i--;) { q.at(g.x + Math.round(rr(-9, 9)) * 2, 0.1, z + Math.round(rr(-7, 7)) * 2).vel(0, rr(2, 7), 0); q.delay = rr(0.2, 1.5); q.life = rr(0.6, 1.2); q.size(rr(0.08, 0.18)); q.col(i & 1 ? A : B, 1.1); q.emit(); }
}

function lava(g: G) {
  const { q, sh, sl, sd } = g, z = g.z + g.in_ * 4, H: RGB = [1.5, 0.42, 0.03], R: RGB = [0.95, 0.06, 0.005], D: RGB = [0.05, 0.03, 0.035];
  sh.def(SH.crack).at(g.x, 0.04, z).size(3, 15).col(H, 1, R, 1); sh.life = 3; sh.grow = 5; sh.seed = rnd(); sh.emit();
  floorGlow(g, 0, 20, [1.3, 0.25, 0.02], 2.7, 0.9, g.x, z); g.y = 1.5; g.z = z; flash(g, 0.12, 11, H, 1, 0.3); ring(g, 0.12, 27, 1, H, R, 0.9);
  for (let i = 0; i < 3; i++) { const o = [0, -5.2, 5][i], h = [17, 9, 11][i], d = [0.12, 0.42, 0.7][i]; sl.def(SL.column).at(g.x + o, 0, z + g.in_ * (i ? 1.5 : 0)).size(0, i ? 1.3 : 2.4, h).col(H, 1, R, 1); sl.delay = d; sl.life = i ? 1.25 : 1.9; sl.add = 0.12; sl.seed = i; sl.emit(); sl.def(SL.column).at(g.x + o, 0, z + g.in_ * (i ? 1.5 : 0)).size(0, i ? 0.65 : 1.25, h * 0.85).col([1.7, 0.95, 0.18], 1, H, 1); sl.delay = d; sl.life = i ? 1.1 : 1.7; sl.add = 0.4; sl.emit(); }
  for (let i = N(g, 30); i--;) {
    const m = i % 3, ox = [0, -5.2, 5][m], a = rnd() * TAU, s = rr(3, 10), vy = rr(12, 20), t0 = [0.15, 0.45, 0.72][m] + rnd() * 0.8, X = g.x + ox, vx = Math.cos(a) * s, vz = Math.sin(a) * s + g.in_ * 2, T = (2 * vy) / 19;
    arc(g, X, 0.3, z, vx, vy, vz, -19, 0, t0, T, 16, rr(0.24, 0.42), 0.36, RB.flame, [1.7, 0.42, 0.03], 1, 0.15);
    q.def(); q.sprite = SP.ember; q.at(X, 0.3, z).vel(vx, vy, vz); q.grav = -19; q.delay = t0; q.life = T; q.size(rr(0.45, 0.7), 0.4); q.out = 0.97; q.add = 0; q.col([2.3, 1.1, 0.2], 1, R, 1.1); q.emit();
    if (i % 2 === 0) { sh.def(SH.splat).at(X + vx * T, 0.05, z + vz * T).size(0.4, rr(1.1, 2)).col([1.7, 0.5, 0.04], 1, R, 1); sh.delay = t0 + T; sh.life = 1.2; sh.grow = 7; sh.add = 0.1; sh.seed = rnd(); sh.rot = rnd() * 6; sh.emit(); }
  }
  for (let i = N(g, 34); i--;) { const a = rnd() * TAU; sd.def(SD.rock).at(g.x + rr(-1.5, 1.5), 0.5, z).vel(Math.cos(a) * rr(3, 13), rr(8, 19), Math.sin(a) * rr(3, 13) + g.in_ * 3); sd.col([0.06, 0.035, 0.035]); sd.size(rr(0.2, 0.55)); sd.delay = 0.12 + rnd() * 0.15; sd.life = rr(1.8, 2.7); sd.grav = 19; sd.emit(); }
  q.def(); q.grow = 1.6; q.fadeIn = 0.12; q.out = 0.3; q.drag = 1.4; q.grav = 2.2; q.alpha = 0.75; q.add = 0;
  for (let i = N(g, 52); i--;) { q.sprite = i & 1 ? SP.puff : SP.puff2; q.at(g.x + rr(-2, 2), rr(1, 8), z + rr(-2, 2)).burst(2, 7, true); q.delay = rr(0.15, 1.6); q.life = rr(1, 1.8); q.size(0.7, rr(1.8, 3)); q.spin = rr(-0.7, 0.7); q.col([0.5, 0.09, 0.03], 1, D, 1); q.emit(); }
  q.def(); q.sprite = SP.ember; q.add = 0.85; q.turb = 1.6; q.drag = 0.7; q.grav = 1; q.grow = 1; q.mode = 3;
  for (let i = N(g, 170); i--;) { q.at(g.x + rr(-6, 6), rr(0.2, 3), z + rr(-4, 4)).burst(2, 11, true); q.delay = rr(0.1, 1.5); q.life = rr(0.8, 2); q.size(rr(0.05, 0.13), 0.02); q.col(H, 1.1, R, 1.2); q.emit(); }
}

function confettiCannon(g: G) {
  const { q } = g, z = g.z + g.in_ * 1.5;
  floorGlow(g, 0, 16, g.hot, 0.6, 0.5);
  for (let c = 0; c < 4; c++) for (let w = 0; w < 2; w++) {
    const side = [-1, 1, -0.38, 0.38][c], X = g.x + side * 10, t0 = w * 0.75 + (c > 1 ? 0.18 : 0), dx = -side * 0.28, dz = g.in_ * 0.62;
    g.sh.def(SH.impact).at(X, 0.8, z).face().size(1.5, 4.6).col([1.6, 1.4, 1], 1, g.hot, 1.1); g.sh.delay = t0; g.sh.life = 0.24; g.sh.add = 0.6; g.sh.seed = rnd(); g.sh.emit();
    q.def(); q.add = 0; q.col([0.95, 0.95, 1], 1, [0.6, 0.62, 0.75], 1); q.alpha = 0.7; q.drag = 3.5; q.out = 0.2;
    for (let i = N(g, 7); i--;) { q.sprite = SP.puff; q.at(X, 0.8, z).vel(dx * 12 + rr(-3, 3), rr(3, 14), dz * 14 + rr(-3, 3)); q.delay = t0; q.life = rr(0.5, 0.9); q.size(0.4, 1.5); q.spin = rr(-1, 1); q.emit(); }
    q.def(); q.mode = 1; q.drag = 1.5; q.out = 0.85; q.grow = 1; q.turb = 0.9;
    for (let i = N(g, 125); i--;) {
      const s = rr(15, 37); q.sprite = i % 9 === 0 ? SP.star : SP.card; q.at(X, 0.9, z).vel((dx + rr(-0.24, 0.24)) * s, s * rr(0.75, 1.05), (dz + rr(-0.22, 0.22)) * s); q.grav = -rr(4.2, 6.5); q.delay = t0 + rnd() * 0.12; q.life = rr(1.8, 3); q.spin = rr(5, 12);
      q.size(rr(0.15, 0.27)); q.col(i % 3 ? pick(PARTY) : g.team, 1.05); q.emit();
    }
    for (let i = N(g, 6); i--;) { const s = rr(16, 27); arc(g, X, 0.9, z, (dx + rr(-0.25, 0.25)) * s, s, (dz + rr(-0.2, 0.2)) * s, -11, 0.7, t0, 1.5, 24, 0.13, 1.35, RB.cloth, i % 2 ? g.team : pick(PARTY), 1, 0); }
  }
}

function paint(g: G) {
  const { q, sh, so, sd } = g, z = g.z + g.in_ * 4, C: RGB[] = [g.team, [1, 0.1, 0.45], [1, 0.62, 0.02], [0.02, 0.72, 0.75], [0.35, 0.8, 0.05]];
  so.def(SL.crown).at(g.x, 0, z).size(1.2, 8.4, 7.5).col(g.team, 1.15, [g.team[0] * 0.5, g.team[1] * 0.45, g.team[2] * 0.5], 1); so.life = 1.15; so.seed = 1; so.emit();
  so.def(SL.crown).at(g.x, 0, z).size(0.6, 5, 10.5).col(C[1], 1.1, C[1], 0.45); so.life = 1.2; so.seed = 4; so.delay = 0.1; so.emit();
  so.def(SL.crown).at(g.x, 0, z).size(0.4, 2.8, 12).col(C[2], 1.1, C[2], 0.5); so.life = 1.2; so.seed = 2; so.delay = 0.22; so.emit();
  sh.def(SH.splat).at(g.x, 0.045, z).size(1, 15).col(g.team, 0.95); sh.life = 3.4; sh.grow = 6; sh.add = 0; sh.seed = 0.4; sh.emit();
  sh.def(SH.splat).at(g.x, 0.055, z).size(1, 9).col(C[1], 0.95); sh.life = 3.4; sh.delay = 0.12; sh.grow = 6; sh.add = 0; sh.seed = 0.7; sh.rot = 1; sh.emit();
  for (let i = N(g, 46); i--;) {
    const a = rnd() * TAU, s = rr(4, 15), vy = rr(8, 18), X = g.x, T = (2 * vy) / 17, vx = Math.cos(a) * s, vz = Math.sin(a) * s * 0.85 + g.in_ * 3, c = C[i % 5], t0 = rnd() * 0.3, b = rr(0.25, 0.62);
    sd.def(SD.orb).at(X, 0.6, z).vel(vx, vy, vz).size(b).col(c, 1.05); sd.grav = 17; sd.delay = t0; sd.life = T * 1.02; sd.spin = 0; sd.bounce = 0; sd.emit();
    if (i % 2 === 0) arc(g, X, 0.5, z, vx, vy, vz, -17, 0, t0, T, 14, b * 0.6, 0.2, RB.ink, c, 1, 0);
    sh.def(SH.splat).at(X + vx * T, 0.06 + (i % 7) * 0.006, z + vz * T).size(b, b * rr(3, 4.6)).col(c, 1); sh.delay = t0 + T * 0.98; sh.life = 3.4 - t0 - T; sh.grow = 10; sh.add = 0; sh.seed = rnd(); sh.rot = rnd() * 6; sh.emit();
  }
  q.def(); q.sprite = SP.drop; q.add = 0; q.grav = -14; q.drag = 0.3; q.out = 0.9; q.stretch = 0.012; q.grow = 1;
  for (let i = N(g, 240); i--;) { q.at(g.x + rr(-1, 1), 0.6, z + rr(-1, 1)).burst(7, 21, true); q.vy += 3; q.delay = rnd() * 0.3; q.life = rr(0.8, 1.7); q.size(rr(0.08, 0.24), 0.07); q.col(C[i % 5], 1.1); q.emit(); }
  sh.def(SH.impact).at(g.x, 2, z).face().size(3, 12).col(WHITE, 1.1, g.hot, 1); sh.life = 0.28; sh.add = 0.3; sh.emit();
}

function lightning(g: G) {
  const { q, sh } = g, B: RGB = [0.9, 1.35, 2.2], V: RGB = [0.35, 0.25, 1.7], z = g.z + g.in_ * 5;
  // the cloud rolls in
  q.def(); q.add = 0; q.fadeIn = 0.18; q.out = 0.65; q.drag = 1.5; q.grow = 1.5; q.alpha = 0.92;
  for (let i = N(g, 62); i--;) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * 15; q.sprite = i & 1 ? SP.puff : SP.puff2; q.at(g.x + Math.cos(a) * r, 15.5 + rr(-1.2, 1.6), z + Math.sin(a) * r * 0.7).vel(-Math.cos(a) * 1.5, 0, -Math.sin(a)); q.delay = rnd() * 0.2; q.life = rr(2.4, 3); q.size(1.6, rr(2.6, 4)); q.spin = rr(-0.2, 0.2); q.col([0.17, 0.18, 0.3], 1, [0.09, 0.1, 0.19], 1); q.emit(); }
  const strikes = [0.05, 0.42, 0.62, 0.95, 1.2, 1.42, 1.75, 1.8, 1.85];
  strikes.forEach((t, i) => {
    const main = i === 0 || i >= 6, X = i === 0 ? g.x : g.x + (i >= 6 ? (i - 7) * 7 : rr(-11, 11)), Z = i === 0 ? g.z + g.in_ : z + rr(-4, 6), w = main ? 0.7 : 0.45;
    bolt(g, X + rr(-3, 3), 15, Z + rr(-2, 2), X, 0.1, Z, t, 0.34, w, B, 1.3); bolt(g, X + rr(-3, 3), 15, Z + rr(-2, 2), X, 0.1, Z, t + 0.09, 0.26, w * 0.8, B, 1.3);
    sh.def(SH.flash).at(X, 0.8, Z).face().size(3, main ? 10 : 6).col(B, 1, V, 1); sh.delay = t; sh.life = 0.25; sh.add = 0.85; sh.seed = rnd(); sh.emit();
    sh.def(SH.flash).at(X, 14.5, Z).face().size(5, 9).col(V, 1.2); sh.delay = t; sh.life = 0.25; sh.alpha = 0.7; sh.add = 0.9; sh.emit();
    floorGlow(g, t, main ? 24 : 14, V, 0.5, 0.9, X, Z); ring(g, t, main ? 17 : 10, 0.7, B, V, 0.5, 0.05, SH.shock, X, Z);
    sh.def(SH.scorch).at(X, 0.04, Z).size(main ? 2.6 : 1.7).col(B, 1, V, 1); sh.delay = t; sh.life = 3 - t; sh.seed = rnd(); sh.emit();
    // crawling ground arcs
    for (let k = N(g, 5); k--;) { const a = rnd() * TAU, L = rr(3, 7); bolt(g, X, 0.2, Z, X + Math.cos(a) * L, 0.15, Z + Math.sin(a) * L, t + 0.03 + rnd() * 0.12, 0.28, 0.2, B, 0.45, false); }
    q.def(); q.sprite = SP.spark; q.add = 0.85; q.grav = -13; q.stretch = 0.035; q.drag = 0.6; q.grow = 1; q.col(B, 1.2, V, 1.2);
    for (let k = N(g, main ? 50 : 26); k--;) { q.at(X, 0.2, Z).burst(5, 17, true); q.delay = t; q.life = rr(0.4, 1); q.size(0.08, 0.03); q.emit(); }
  });
  ring(g, 1.8, 36, 1.1, B, g.team, 0.8); g.z = z; g.y = 3; flash(g, 1.8, 14, [0.8, 1.1, 1.9], 1.1);
}

function bubbles(g: G) {
  const { q, sh, sl } = g, C: RGB[] = [[0.08, 0.6, 0.95], [0.95, 0.16, 0.7], [0.15, 0.85, 0.35], g.hot, [0.35, 0.2, 1]], z = g.z + g.in_ * 5;
  ring(g, 0, 20, 0.8, [0.6, 1.2, 1.4], g.team, 0.6); floorGlow(g, 0, 16, g.team, 1.6, 0.6);
  q.def(); q.add = 0.05; q.alpha = 0.9; q.drag = 2.8; q.col([0.9, 1, 1.1], 1, [0.6, 0.8, 1], 1); q.out = 0.4;   // foam
  for (let i = N(g, 34); i--;) { q.sprite = i % 3 ? SP.puff : SP.puff2; q.at(g.x, 0.6, z).burst(6, 17, true); q.vy *= 0.35; q.life = rr(0.6, 1.2); q.size(0.5, 1.4); q.emit(); }
  const n = Math.round(16 + 14 * clamp(g.k));
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, r = Math.sqrt((i + 0.5) / n) * 16, big = i % 7 === 0, R = big ? rr(2.2, 3.1) : rr(0.9, 1.8), pop = 1.15 + (i / n) * 1.25 + rr(-0.08, 0.08), t0 = rnd() * 0.25, c = C[i % 5], vx = (Math.cos(a) * r) / pop, vz = (Math.sin(a) * r * 0.7 + g.in_ * 5) / pop, vy = rr(2, 13) / pop + 0.6, L = pop - t0;
    sl.def(SL.bubble).at(g.x, 1, z).size(0, R).col(c, 1); sl.vx = vx; sl.vy = vy; sl.vz = vz; sl.wob = 0.045; sl.seed = rnd() * 9; sl.delay = t0; sl.life = L; sl.add = 0.55; sl.emit();
    const X = g.x + vx * L, Y = 1 + vy * L, Z = z + vz * L;
    sh.def(SH.thin).at(X, Y, Z).face().size(R, R * 2).col(c, 1.1); sh.delay = pop; sh.life = 0.3; sh.param = 2; sh.add = 0.6; sh.emit();
    if (big) { sh.def(SH.impact).at(X, Y, Z).face().size(R, R * 2.3).col([0.9, 1, 1.1], 1, c, 1.1); sh.delay = pop; sh.life = 0.25; sh.add = 0.5; sh.seed = rnd(); sh.emit(); }
    q.def(); q.sprite = SP.drop; q.add = 0.15; q.grav = -9; q.drag = 1; q.out = 0.8; q.grow = 1;
    for (let j = N(g, big ? 24 : 11); j--;) { q.burst(1, 1); q.at(X + q.vx * R, Y + q.vy * R, Z + q.vz * R); const s = rr(2, 7); q.vx *= s; q.vy *= s; q.vz *= s; q.delay = pop; q.life = rr(0.5, 1); q.size(rr(0.06, 0.15), 0.04); q.col(c, 1); q.emit(); }
    q.def(); q.sprite = SP.bubble; q.add = 0.4; q.grav = 1; q.drag = 1.5; q.turb = 0.4; q.out = 0.95;
    for (let j = N(g, big ? 7 : 3); j--;) { q.at(X, Y, Z).burst(2, 6); q.delay = pop; q.life = rr(0.5, 1.1); q.size(0.1, rr(0.2, 0.4)); q.col(c, 1.1); q.emit(); }
  }
}

function sakura(g: G) {
  const { q, sh } = g, P1: RGB = [1, 0.36, 0.56], P2: RGB = [1, 0.7, 0.8], y = Math.max(5.5, g.y), z = g.z + g.in_ * 2.5;
  // three-layer flower that opens facing the pitch
  sh.def(SH.flower).at(g.x, y, z).norm(0, 0.12, g.in_).size(0.5, 8.6).col(P1, 0.95, [0.85, 0.06, 0.25], 1); sh.life = 1.55; sh.grow = 4; sh.add = 0; sh.spin = 0.35; sh.seed = 0.3; sh.emit();
  floorGlow(g, 0, 20, [1, 0.25, 0.45], 2, 0.75); ring(g, 0, 24, 1, P2, P1, 0.6);
  sh.def(SH.thin).at(g.x, y, z).norm(0, 0.12, g.in_).size(2, 13).col(P2, 1.1); sh.life = 0.9; sh.param = 1.4; sh.emit();
  q.def(); q.sprite = SP.petal; q.mode = 1; q.out = 0.8; q.grow = 1; q.drag = 1.7;
  const n = N(g, 620);
  for (let i = 0; i < n; i++) {
    // petals leave along a five-lobed rose, so the burst keeps the flower's outline
    const a = i * 2.39996, lobe = 0.45 + 0.55 * Math.abs(Math.cos(a * 2.5)), s = 30 * lobe * Math.sqrt((i + 1) / n), late = i % 3 === 0;
    q.at(g.x + Math.cos(a) * lobe * 3, y + Math.sin(a) * lobe * 3, z).vel(Math.cos(a) * s * (late ? 0.7 : 1), Math.sin(a) * s * (late ? 0.6 : 1) + 1, g.in_ * rr(1, 9)); q.turb = rr(0.5, 1.8); q.delay = late ? rr(0.9, 1.3) : rnd() * 0.05; q.life = rr(1.8, 3); q.grav = -rr(2.2, 4); q.spin = rr(2, 6);
    q.size(rr(0.2, 0.46)); q.col(i % 4 === 0 ? [0.95, 0.16, 0.38] : i & 1 ? P1 : P2, 1); q.emit();
  }
  // swirl drifting over the pitch
  q.px = g.x; q.pz = z + g.in_ * 6; q.drag = 0; q.turb = 1; q.grav = -0.4; q.fadeIn = 0.15;
  for (let i = N(g, 150); i--;) { const a = rnd() * TAU, r = rr(3, 12); q.at(q.px + Math.cos(a) * r, rr(0.5, 9), q.pz + Math.sin(a) * r).vel(0, rr(0.3, 2.4), 0); q.orbit = rr(0.7, 1.6); q.delay = rr(0.3, 1); q.life = rr(1.5, 2.2); q.size(rr(0.13, 0.28)); q.col(i & 1 ? P1 : P2); q.emit(); }
  q.def(); q.sprite = SP.twinkle; q.mode = 3; q.add = 0.8; q.drag = 1.6; q.col([1.5, 1, 1.1], 1, [1.3, 0.4, 0.7], 1);
  for (let i = N(g, 70); i--;) { q.at(g.x, y, z).burst(3, 22); q.life = rr(0.6, 1.6); q.size(0.22, 0.06); q.emit(); }
}

function disco(g: G) {
  const { q, sh, sl, so } = g, y = 9.5, z = g.z + g.in_ * 6, life = 2.9;
  so.def(SL.mirror).at(g.x, y, z).size(0, 2.2).col(WHITE, 1.1, g.hot, 1.1); so.life = life; so.seed = 5; so.emit();
  pen.end(); pen.style = RB.soft; pen.width = 0.05; pen.life = life; pen.alpha = 0.6; pen.add = 0.3; pen.col([0.7, 0.75, 0.9]); pen.fromZero = false; g.rb.to(pen, g.x, 20, z); g.rb.to(pen, g.x, y + 2, z); pen.end();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU, dn = i % 3 === 2 ? 0.35 : -0.62 - (i % 2) * 0.35, w = i % 2 ? 0.75 : -0.6, c = i % 4 === 0 ? g.team : PARTY[i % PARTY.length];
    sl.def(SL.beam).at(g.x, y, z).size(0.35, 1.5, dn < 0 ? y / Math.sin(Math.atan(-dn)) : 20).col(c, 1.25); sl.vx = Math.cos(a); sl.vy = dn; sl.vz = Math.sin(a); sl.wob = w; sl.delay = 0.25 + (i % 4) * 0.05; sl.life = life - 0.4; sl.add = 0.75; sl.alpha = 0.85; sl.emit();
  }
  // light spots wheeling over the grass
  for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, r = 5 + (i % 4) * 4.6; for (let k = 0; k < 5; k++) { const b = a + k * 0.26 * (i & 1 ? 1 : -1); sh.def(SH.glow).at(g.x + Math.cos(b) * r, 0.05, z + Math.sin(b) * r).size(1.5, 1.7).col(PARTY[(i + k) % 7], 1.5); sh.delay = 0.3 + k * 0.48; sh.life = 0.62; sh.add = 0.6; sh.alpha = 1; sh.emit(); } }
  for (let i = 0; i < 5; i++) ring(g, i * 0.5, 26, 0.9, PARTY[(i * 2) % 7], g.team, 0.8, 0.06, i & 1 ? SH.tech : SH.thin, g.x, z);
  g.y = y; g.z = z; flash(g, 0.1, 9, [1.3, 1.25, 1.5], 1.1); flash(g, life - 0.3, 13, g.hot, 1.2);
  q.def(); q.sprite = SP.card; q.mode = 1; q.add = 0.15; q.drag = 1.4; q.grav = -4; q.out = 0.8; q.grow = 1;
  for (let i = N(g, 210); i--;) { const end = i % 2 === 0; q.at(g.x, y, z).burst(4, end ? 20 : 11); q.delay = end ? life - 0.3 : 0.1 + rnd() * 1.6; q.life = rr(0.9, 1.7); q.spin = 9; q.size(rr(0.08, 0.17)); q.col(i % 3 ? [0.95, 1, 1.15] : PARTY[i % 7], 1.15); q.emit(); }
  q.def(); q.mode = 3; q.sprite = SP.twinkle; q.add = 0.85;
  for (let i = N(g, 80); i--;) { q.burst(1, 1); q.at(g.x + q.vx * 2.25, y + q.vy * 2.25, z + q.vz * 2.25).vel(0, 0, 0); q.delay = rr(0.3, life - 0.5); q.life = rr(0.2, 0.4); q.size(0.5, 0.1); q.col(WHITE, 1.5); q.emit(); }
}

function meteor(g: G) {
  const { q, sh, sl, sd } = g, T = 0.55, z = g.z + g.in_ * 4, H: RGB = [1.6, 0.6, 0.08], R: RGB = [1.1, 0.12, 0.01], sx = g.x + 17, sy = 26, sz = z + g.in_ * 15, vx = (g.x - sx) / T, vy = (0.8 - sy) / T, vz = (z - sz) / T;
  sd.def(SD.rock).at(sx, sy, sz).vel(vx * 1.17, vy * 1.17 * 0.86, vz * 1.17).size(1.5).col([0.4, 0.13, 0.06]); sd.grav = 0; sd.glow = 1.2; sd.life = T; sd.spin = 10; sd.emit();
  for (const [w, c, l] of [[1.9, R, 0.5], [1.0, H, 0.34]] as [number, RGB, number][]) arc(g, sx, sy, sz, vx, vy, vz, 0, 0, 0, T, 18, w, l, RB.flame, c, 1, 0.4);
  q.def(); q.grow = 2; q.drag = 1; q.add = 0; q.alpha = 0.7; q.out = 0.2;
  for (let i = N(g, 34); i--;) { const f = i / N(g, 34); q.sprite = i & 1 ? SP.puff : SP.puff2; q.at(sx + vx * T * f, sy + vy * T * f, sz + vz * T * f).burst(0.5, 2); q.delay = f * T + 0.04; q.life = rr(0.8, 1.5); q.size(0.8, 2.1); q.col([1.1, 0.3, 0.05], 1, [0.1, 0.09, 0.11], 1); q.emit(); }
  sh.def(SH.marker).at(g.x, 0.06, z).size(9, 4).col(R, 1.2); sh.life = T; sh.param = 0.5; sh.grow = 1; sh.emit();
  g.z = z; g.y = 1.5; flash(g, T, 17, H, 1, 0.4); floorGlow(g, T, 26, [1.3, 0.3, 0.03], 1.7, 1);
  ring(g, T, 38, 1.2, H, R, 1.1); ring(g, T + 0.12, 26, 1, [0.55, 0.45, 0.42], [0.25, 0.2, 0.2], 1.6);
  sh.def(SH.crack).at(g.x, 0.045, z).size(5, 12).col(H, 1, R, 1); sh.delay = T; sh.life = 2.5; sh.grow = 9; sh.seed = 0.37; sh.emit();
  sl.def(SL.dome).at(g.x, 0, z).size(1, 15).col(H, 0.8, R, 0.9); sl.delay = T; sl.life = 0.75; sl.seed = 5; sl.emit();
  for (let i = N(g, 64); i--;) { const a = rnd() * TAU, s = rr(4, 19); sd.def(i % 4 ? SD.rock : SD.block).at(g.x + Math.cos(a), 0.5, z + Math.sin(a)).vel(Math.cos(a) * s, rr(7, 20), Math.sin(a) * s); sd.col(i % 3 ? [0.075, 0.05, 0.05] : [0.16, 0.09, 0.06]); sd.size(rr(0.2, 0.8)); sd.glow = 1; if (i % 3 === 0) sd.col([0.8, 0.2, 0.04]); sd.grav = 20; sd.delay = T; sd.life = rr(1.5, 2.4); sd.spin = 9; sd.emit(); }
  q.def(); q.drag = 2.4; q.grow = 2.4; q.out = 0.25; q.alpha = 0.9;   // dirt wall and mushroom
  for (let i = N(g, 84); i--;) { const a = rnd() * TAU, w = i % 3; q.sprite = i & 1 ? SP.puff : SP.puff2; q.at(g.x + Math.cos(a) * 1.5, 0.8, z + Math.sin(a) * 1.5); if (w) q.vel(Math.cos(a) * rr(14, 30), rr(1, 6), Math.sin(a) * rr(14, 30)); else q.vel(rr(-4, 4), rr(10, 28), rr(-4, 4)); q.delay = T + rnd() * 0.05; q.life = rr(1.1, 2.1); q.size(0.8, rr(1.6, 2.9)); q.add = w ? 0 : 0.15; q.col(w ? [0.5, 0.33, 0.24] : [1.6, 0.5, 0.06], 1, w ? [0.17, 0.13, 0.13] : [0.12, 0.07, 0.07], 1); q.spin = rr(-0.8, 0.8); q.emit(); }
  sparks(g, T, 170, 36, H, R, 0.11, 1.6, -13);
}

function phoenix(g: G) {
  const { q, sh } = g, T0 = 0.4, z = g.z + g.in_ * 5, H: RGB = [1.6, 0.75, 0.1], O: RGB = [1.4, 0.28, 0.015], R: RGB = [0.95, 0.03, 0.03];
  flash(g, 0, 9, H, 1); floorGlow(g, 0, 22, [1.3, 0.35, 0.03], 2.6, 0.9, g.x, z); ring(g, 0.05, 26, 1, H, O, 0.8);
  q.def(); q.sprite = SP.flame; q.add = 0.35; q.grav = 9; q.drag = 1; q.stretch = 0.02; q.grow = 1; q.out = 0.4; q.col(H, 1, R, 1);
  for (let i = N(g, 60); i--;) { const a = rnd() * TAU, r = rr(0.5, 5); q.at(g.x + Math.cos(a) * r, 0.3, z + Math.sin(a) * r * 0.6).vel(-Math.cos(a) * r * 0.8, rr(3, 9), 0); q.delay = rnd() * 0.5; q.life = rr(0.4, 0.8); q.size(rr(0.5, 0.95), 0.2); q.emit(); }
  // Wing feathers: each one flies along its own line from the body, timed so the wings unfold, beat once and dissolve.
  const beats = Math.max(8, Math.round(20 * clamp(g.k, 0.4, 1))), hov = 2.0;
  for (let b = 0; b < beats; b++) {
    const f = b / (beats - 1), t = T0 + f * hov, by = 4 + 6 * Math.sqrt(f) + 0.8 * Math.sin(f * 9), bz = z + g.in_ * f * 5, open = Math.min(1, f * 3.2), flap = Math.sin(f * 11 + 0.6) * 0.55 + 0.3;
    for (const s of [-1, 1]) {
      const m = Math.round(30 * clamp(g.k, 0.45, 1));
      for (let j = 0; j < m; j++) {
        const u = (j + rnd() * 0.7) / m, span = u * 13 * open, lift = Math.sin(u * 2.2) * 5 * (flap + 0.35) - u * u * 1.6, row = j % 3;
        q.def(); q.sprite = row ? SP.flame : SP.spark; q.add = 0.3; q.out = 0.25; q.grow = 1; q.stretch = row ? 0.09 : 0.12; q.fadeIn = 0.1;
        q.at(g.x + s * (0.4 + span), by + lift * open + 0.6, bz - g.in_ * u * 0.8); q.vel(s * (1 + u * 4.5), -(2.6 + (1 - Math.abs(u - 0.55)) * 5) * (0.45 + open * 0.55), -g.in_ * 1.2); q.drag = 1.6; q.delay = t; q.life = rr(0.34, 0.5); q.size((row ? 0.85 : 0.4) * (1.1 - u * 0.45), 0.14);
        q.col(u < 0.35 ? H : O, 1, u > 0.7 ? R : O, 1); q.emit();
      }
    }
    q.def(); q.add = 0.25; q.grow = 1; q.sprite = SP.flame; q.stretch = 0.05; q.out = 0.3;      // body, neck, head and tail
    for (let j = 0; j < 9; j++) { const u = j / 8; q.at(g.x + rr(-0.1, 0.1), by - 1.4 + u * 4.4, bz + g.in_ * Math.max(0, u - 0.6) * 3.4).vel(0, -2.5, -g.in_); q.delay = t; q.life = 0.3; q.size(0.45 + 0.9 * Math.sin((0.15 + u * 0.75) * Math.PI) * (u > 0.75 ? 0.75 : 1), 0.25); q.col([1.7, 0.95, 0.25], 1, O, 1); q.emit(); }
    for (let j = 0; j < 7; j++) { const u = (j + 0.5) / 7, w = (j % 3) - 1; q.at(g.x + w * u * 2.2, by - 1.6 - u * 4.6, bz - g.in_ * u * 2).vel(w * 1.4, -4, -g.in_); q.delay = t; q.life = rr(0.35, 0.55); q.size(0.55 - u * 0.25, 0.1); q.col(O, 1.1, R, 1); q.emit(); }
  }
  const te = T0 + hov; g.y = 9; g.z = z + g.in_ * 5; flash(g, te, 13, H, 1, 0.4); ring(g, te, 34, 1, H, O, 0.6);
  q.def(); q.sprite = SP.leaf; q.mode = 1; q.drag = 1.7; q.grav = -2.4; q.turb = 1.2; q.out = 0.6;
  for (let i = N(g, 120); i--;) { q.at(g.x + rr(-6, 6), 9 + rr(-2, 2), g.z).burst(2, 15); q.delay = te - rnd() * 0.1; q.life = rr(0.9, 1.7); q.size(rr(0.15, 0.32)); q.spin = 4; q.col(O, 1, R, 0.8); q.emit(); }
  q.def(); q.sprite = SP.ember; q.mode = 3; q.add = 0.85; q.turb = 1.5; q.grav = 1; q.drag = 0.8; q.grow = 1;
  for (let i = N(g, 200); i--;) { q.at(g.x + rr(-9, 9), rr(1, 11), z + g.in_ * rr(-1, 6)).burst(0.5, 3, true); q.delay = rr(0.2, 2.5); q.life = rr(0.7, 1.5); q.size(rr(0.06, 0.14), 0.02); q.col(H, 1.1, R, 1.3); q.emit(); }
}

const ALL: Record<string, (g: G) => void> = { classic, fireworks, blackhole, crystal, tornado, neon, lava, confetti: confettiCannon, paint, lightning, bubbles, sakura, disco, meteor, phoenix };
const g: G = { q: null!, rb: null!, sh: null!, sl: null!, so: null!, sd: null!, k: 1, x: 0, y: 0, z: 0, in_: 1, team: WHITE, hot: WHITE, other: WHITE };
export function explode(s: Stage, id: string, team: 0 | 1, x: number, y: number, z: number) {
  g.q = s.q; g.rb = s.rb; g.sh = s.sh; g.sl = s.sl; g.so = s.so; g.sd = s.sd; g.k = s.k; g.in_ = z < 0 ? 1 : -1;
  g.x = clamp(x, -7, 7); g.y = clamp(y, 1.2, 5); g.z = (Math.abs(z) > 40 ? Math.sign(z) * 50 : z); g.team = TEAM_RGB[team]; g.hot = TEAM_HOT[team]; g.other = TEAM_RGB[1 - team];
  if (id !== 'classic' && ALL[id]) opening(g);
  (ALL[id] || ALL.classic)(g);
}
