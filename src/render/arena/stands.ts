import * as THREE from 'three';
import type { Quality } from '../../game/types.ts';
import { SCREEN } from '../palette.ts';
import { BLUE, ORANGE, type Theme } from './themes.ts';
import { COMMON_GLSL, dirOf, type Shared, type Shell } from './shell.ts';
import { Geo, clamp01, col, lerp, mix3, mul3, outline, rng, smooth, type OutlinePoint, type V3 } from './util.ts';

export const SPONSORS = ['BOOSTYARD', 'ZIPPLE', 'TURBOZEST', 'KOLARIO TYRES', 'FIZZWICK', 'MOONWAX', 'GRIPSTER', 'NOODLE JET', 'PLONK BANK', 'HOVERLY'];
const ROW0 = 3.4, RD = 1.15, RH = 0.62, N1 = 9, FASC = 2.1, RD2 = 1.05, RH2 = 0.78, N2 = 14;
const Y0 = 5.9, D1 = ROW0 + N1 * RD, Y1 = Y0 + N1 * RH, Y2 = Y1 + FASC;
export const STAND_BACK = D1 + N2 * RD2, STAND_TOP = Y2 + N2 * RH2;
const rowAt = (i: number): [number, number, number] => (i < N1 ? [ROW0 + i * RD, Y0 + i * RH, RD] : [D1 + (i - N1) * RD2, Y2 + (i - N1) * RH2, RD2]);

export interface Glow { p: V3; size: number; c: V3; blink?: number }
export interface Beam { a: V3; dir: V3; len: number; w0: number; w1: number; c: V3; sway: number }
export interface Stands { group: THREE.Group; solid: Geo; glows: Glow[]; beams: Beam[]; crowd: THREE.Mesh; crowdMax: number; screen: THREE.CanvasTexture; drawScreen: (blue: number, orange: number, clock: string, goal: number) => void }

const at = (p: OutlinePoint, d: number, y: number): V3 => [p.x - p.nx * d, y, p.z - p.nz * d];
const rowsFor = (p: { nx: number }) => N1 + Math.round(N2 * smooth(0.74, 0.985, Math.abs(p.nx)));

export function buildStands(sh: Shell, t: Theme, shared: Shared, solid: Geo): Stands {
  const d = sh.d, group = new THREE.Group(), r = rng(11), O = outline(d, 4.2, 6, d.gd > 0 ? [d.gw + 0.6] : []);
  // the goal box pokes through the front of the end stands, so the lowest rows stop there
  const cut = (p: { x: number; z: number }) => d.gd > 0 && Math.abs(p.z) > d.hz - 0.1 && Math.abs(p.x) < d.gw + 0.6, K0 = Math.ceil((d.gh + 0.5 - Y0) / RH) + 1;
  const glows: Glow[] = [], beams: Beam[] = [];
  const sA = col(t.seatsA), sB = col(t.seatsB), con = col(t.concrete), steel = col(t.steel), strip = col(t.strip), under = col(t.roofUnder), top = col(t.roofTop);
  const teamA = (z: number): V3 => mix3(sA, col(z > 0 ? BLUE : ORANGE), 0.2 * smooth(0.1, 0.55, Math.abs(z) / d.hz)), teamB = (z: number): V3 => mix3(sB, col(z > 0 ? BLUE : ORANGE), 0.24 * smooth(0.1, 0.55, Math.abs(z) / d.hz));
  // terraces
  const M: OutlinePoint[] = []; for (let i = 0; i + 1 < O.length; i++) M.push({ x: (O[i].x + O[i + 1].x) / 2, z: (O[i].z + O[i + 1].z) / 2, nx: (O[i].nx + O[i + 1].nx) / 2, nz: (O[i].nz + O[i + 1].nz) / 2, s: 0 });
  const led = new Geo();
  for (let i = 0; i + 1 < O.length; i++) {
    const A = O[i], B = O[i + 1], n = rowsFor(M[i]), nn: V3 = [M[i].nx, 0, M[i].nz], up: V3 = [0, 1, 0], z = M[i].z;
    const face = (d0: number, y0: number, d1: number, y1: number, nrm: V3, lo: V3, hi: V3) => solid.quad(at(A, d0, y0), at(B, d0, y0), at(B, d1, y1), at(A, d1, y1), nrm, 4, 1, lo, hi);
    solid.kind = [3, 0.8, 0, 0];
    const hole = cut(M[i]);
    if (!hole) { face(2.4, -2, 2.4, 4.5, nn, mul3(con, 0.35), mul3(con, 0.6)); face(2.4, 5.9, ROW0, 5.9, up, con, con); }
    // LED ribbon on the front wall
    if (!hole) led.quad(at(A, 2.4, 4.5), at(B, 2.4, 4.5), at(B, 2.4, 5.9), at(A, 2.4, 5.9), nn); if (!hole) { const u = led.uv, q = u.length - 8; u[q] = A.s; u[q + 2] = B.s; u[q + 4] = B.s; u[q + 6] = A.s; }
    for (let k = hole ? K0 : 0; k < n; k++) {
      const [dd, y, w] = rowAt(k), rh = k < N1 ? RH : RH2; const c = (k + i) % 2 ? teamA(z) : teamB(z); solid.kind = [3, k < N1 ? 0.9 : 0.7, 0, 0];
      if (k === N1) { // upper tier front with second ribbon
        solid.color = con; face(dd - 0.35, Y1 - 0.3, dd - 0.35, Y2 + 0.4, nn, mul3(con, 0.5), con); face(dd - 0.35, Y2 + 0.4, dd, Y2 + 0.4, up, con, con);
        led.quad(at(A, dd - 0.4, Y1 + 0.35), at(B, dd - 0.4, Y1 + 0.35), at(B, dd - 0.4, Y1 + 1.75), at(A, dd - 0.4, Y1 + 1.75), nn); const u = led.uv, q = u.length - 8; u[q] = A.s; u[q + 2] = B.s; u[q + 4] = B.s; u[q + 6] = A.s;
      }
      face(dd, y - rh, dd, y + 0.02, nn, mul3(c, 0.35), c); face(dd, y, dd + w, y, up, mul3(c, 0.5), mul3(c, 0.28));
    }
    const [ld, ly, lw] = rowAt(n - 1); solid.kind = [3, 0.5, 0, 0]; face(ld + lw, ly - 0.5, ld + lw, ly + 1.5, nn, mul3(con, 0.7), con); face(ld + lw, ly + 1.5, ld + lw + 0.8, ly + 1.5, up, con, con);
    solid.kind = [2, 1.6, 0, 0]; solid.color = strip; face(ld + lw - 0.02, ly + 1.3, ld + lw - 0.02, ly + 1.48, nn, strip, strip);
    // side walls where the number of rows changes
    const j = (i + 1) % M.length, n2 = rowsFor(M[j]);
    if (n2 !== n) { const P = O[i + 1], hi = Math.max(n, n2), lo = Math.min(n, n2), sg = n2 > n ? -1 : 1, tn: V3 = [-M[i].nz * sg, 0, M[i].nx * sg]; solid.kind = [3, 0.5, 0, 0]; const tn2: V3 = [-tn[0], 0, -tn[2]];
      for (let k = lo; k < hi; k++) { const [dd, y, w] = rowAt(k); for (const q of [tn, tn2]) solid.quad(at(P, dd, Y1 - 2), at(P, dd + w, Y1 - 2), at(P, dd + w, y + 0.9), at(P, dd, y + 0.9), q, 1, 1, mul3(con, 0.45), con); } }
  }
  // roofs over the long sides
  const roofLen = d.vz * 2 + 8, bays = Math.max(2, Math.round(roofLen / 13)), NU = 7, NS = bays * 6;
  const dBack = STAND_BACK + 2.5, dFront = t.roof === 'ring' ? 12 : 8.5;
  const roofY = (u: number, v: number): number => { // u 0 back .. 1 front, v 0..1 along
    const b = v * bays, f = b - Math.floor(b), c = Math.abs(f - 0.5) * 2;
    if (t.roof === 'sail') return STAND_TOP + 5 + 5.5 * Math.sin(u * 2.0) - 2.2 * c * c * (0.35 + u) + 2.2 * u * u;
    if (t.roof === 'blade') return STAND_TOP + 5.5 + 6.5 * u + (Math.floor(b) % 2 ? 0.9 : 0);
    if (t.roof === 'timber') return STAND_TOP + 4.5 + 9 * (1 - Math.abs(u * 1.5 - 0.62)) * 0.8 - 0.2 * c;
    if (t.roof === 'tent') { const pk = Math.exp(-((f - 0.5) ** 2 * 26 + (u - 0.45) ** 2 * 12)); return STAND_TOP + 4 + 2.2 * u + 7.5 * pk - 1.2 * c * c * u; }
    if (t.roof === 'shell') return STAND_TOP + 4 + 7.5 * Math.sin(u * 1.9) + 2.6 * (1 - c * c) * (0.25 + u) + 0.45 * Math.cos(f * Math.PI * 10) * u;
    if (t.roof === 'eave') return STAND_TOP + 4.5 + 8 * (1 - u) ** 1.7 + 3.4 * Math.max(0, u - 0.55) ** 1.6 * 2.2 + 1.5 * c ** 4 * u;
    if (t.roof === 'crag') return STAND_TOP + 5 + 6 * u + (((Math.floor(b) * 7) % 3) - 1) * 1.1 + 2.2 * (f - 0.5) * (Math.floor(b) % 2 ? 1 : -1) * (0.3 + u);
    return STAND_TOP + 6 + 4.5 * Math.sin(u * Math.PI * 0.5);
  };
  for (const sx of [1, -1]) {
    const P = (u: number, v: number, off = 0): V3 => [sx * (d.hx + lerp(dBack, dFront, u) - (t.roof === 'blade' && Math.floor(v * bays - 1e-6) % 2 ? 1.5 * u : 0)), roofY(u, v) + off, lerp(-roofLen / 2, roofLen / 2, v)];
    const N = (u: number, v: number, up: number): V3 => { const e = 0.004, a = P(Math.max(0, u - e), v), b = P(Math.min(1, u + e), v), c = P(u, Math.max(0, v - e)), q = P(u, Math.min(1, v + e)); const n = new THREE.Vector3().crossVectors(new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), new THREE.Vector3(q[0] - c[0], q[1] - c[1], q[2] - c[2])).normalize(); if (n.y * up < 0) n.negate(); return [n.x, n.y, n.z]; };
    for (const up of [1, -1]) {
      solid.kind = up > 0 ? (t.roof === 'timber' ? [4, 0.6, 0, 0] : [0, 0, 0, 0]) : [3, 0.75, 0, 0];
      const base = solid.n; for (let j = 0; j <= NS; j++) for (let i = 0; i <= NU; i++) { const u = i / NU, v = j / NS; solid.color = up > 0 ? top : mul3(under, 0.55 + 0.55 * u); solid.v(P(u, v, up > 0 ? 0.3 : 0), N(u, v, up)); }
      for (let j = 0; j < NS; j++) for (let i = 0; i < NU; i++) { const a = base + j * (NU + 1) + i; solid.tri(a, a + 1, a + NU + 2); solid.tri(a, a + NU + 2, a + NU + 1); }
    }
    for (let j = 0; j < NS; j++) { solid.color = strip; solid.kind = [2, 2.6, 0, 0]; const a = P(1, j / NS, -0.05), b = P(1, (j + 1) / NS, -0.05); solid.quad(a, b, [b[0], b[1] + 0.42, b[2]], [a[0], a[1] + 0.42, a[2]], [-sx, 0, 0]); }
    for (let b = 0; b <= bays; b++) { // ribs, back columns
      const v = clamp01(b / bays); solid.color = steel; solid.kind = [3, 0.7, 0, 0];
      for (let i = 0; i < 4; i++) solid.beam(P(i / 4, v, -0.35), P((i + 1) / 4, v, -0.35), 0.3);
      solid.kind = [2, 1.1, 0, 0]; solid.color = strip; for (let i = 0; i < 4; i++) solid.beam(P(i / 4, v, -0.72), P((i + 1) / 4, v, -0.72), 0.07); solid.color = steel; solid.kind = [3, 0.7, 0, 0];
      const p = P(0, v), q = P(0.42, v, -0.4); solid.beam([p[0], 0, p[2]], p, 0.55); solid.beam([p[0], STAND_TOP - 1, p[2]], q, 0.22);
      if (t.roof === 'tent' && b < bays) { const m = P(0.45, (b + 0.5) / bays, 0); solid.color = steel; solid.beam([m[0], STAND_TOP - 6, m[2]], [m[0], m[1] + 2.2, m[2]], 0.22, 0.1); solid.kind = [2, 2, 1.5, b]; solid.color = strip; solid.box(m[0], m[1] + 2.2, m[2], 0.5, 0.5, 0.5); }
    }
    for (let b = 0; b < bays; b++) for (const k of [0.27, 0.73]) { // lamps under the front edge
      const v = (b + k) / bays, p = P(0.93, v, -0.55); solid.color = [1, 0.97, 0.9]; solid.kind = [2, 5, 0, 0]; solid.box(p[0], p[1] - 0.1, p[2], 0.7, 0.35, 2.4);
      glows.push({ p: [p[0] - sx * 0.6, p[1] - 0.2, p[2]], size: 3.4, c: mul3(col(t.beam), 0.34) });
      if (k < 0.5) { const dx = -sx * 0.62, dz = -p[2] * 0.006; beams.push({ a: [p[0], p[1] - 0.2, p[2]], dir: norm([dx, -0.72, dz]), len: 30, w0: 0.7, w1: 7.5, c: mul3(col(t.beam), t.beamPower * 0.16), sway: 0.05 }); }
    }
  }
  // corner light towers
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const cx = sx * (d.vx + d.ix) / 2, cz = sz * (d.vz + d.iz) / 2, o = d.R + 19, x = cx + (sx * o) * Math.SQRT1_2, z = cz + (sz * o) * Math.SQRT1_2, yaw = Math.atan2(-sx, -sz), H = 35;
    solid.color = steel; solid.kind = [3, 0.6, 0, 0];
    const side: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)], fwd: V3 = [Math.sin(yaw), 0, Math.cos(yaw)];
    for (const k of [-1, 1]) solid.beam([x + side[0] * 3.2 * k - fwd[0] * 2, 0, z + side[2] * 3.2 * k - fwd[2] * 2], [x + side[0] * 1.6 * k, H, z + side[2] * 1.6 * k], 0.55, 0.38);
    for (let k = 0; k < 6; k++) { const y = 6 + k * 5, w = lerp(3, 1.7, y / H), g = lerp(-1.7, -0.3, y / H); solid.beam([x - side[0] * w + fwd[0] * g, y, z - side[2] * w + fwd[2] * g], [x + side[0] * w + fwd[0] * g, y + (k % 2 ? -3.4 : 3.4), z + side[2] * w + fwd[2] * g], 0.16); }
    const W = 9.5, HH = 6.4, tilt = 0.42, Pt = (a: number, b: number, off = 0): V3 => { const oy = b * Math.cos(tilt) - off * Math.sin(tilt), of = b * Math.sin(tilt) + off * Math.cos(tilt); return [x + side[0] * a + fwd[0] * of, H + oy, z + side[2] * a + fwd[2] * of]; };
    const nf = norm([fwd[0] * Math.cos(tilt), -Math.sin(tilt), fwd[2] * Math.cos(tilt)]);
    solid.color = mul3(steel, 0.6); solid.quad(Pt(-W / 2, -HH / 2), Pt(W / 2, -HH / 2), Pt(W / 2, HH / 2), Pt(-W / 2, HH / 2), nf); solid.quad(Pt(-W / 2, -HH / 2, -0.5), Pt(W / 2, -HH / 2, -0.5), Pt(W / 2, HH / 2, -0.5), Pt(-W / 2, HH / 2, -0.5), [-nf[0], -nf[1], -nf[2]]);
    solid.color = [1, 0.97, 0.9]; solid.kind = [2, 5.5, 0, 0]; const lamp = new THREE.Vector3(...nf);
    for (let a = 0; a < 5; a++) for (let b = 0; b < 3; b++) { const ca = (a - 2) * 1.82, cb = (b - 1) * 2, R = 0.76, c0 = solid.v(Pt(ca, cb, 0.14), [lamp.x, lamp.y, lamp.z]); let pv = -1; for (let k = 0; k <= 10; k++) { const an = (k / 10) * Math.PI * 2, v = solid.v(Pt(ca + Math.cos(an) * R, cb + Math.sin(an) * R, 0.14), [lamp.x, lamp.y, lamp.z]); if (pv >= 0) solid.tri(c0, pv, v); pv = v; } }
    glows.push({ p: Pt(0, 0, 1.2), size: 19, c: mul3(col(t.beam), 0.42) });
    for (const k of [-0.32, 0, 0.32]) { const dir = norm([fwd[0] + side[0] * k, -0.5 - Math.abs(k) * 0.15, fwd[2] + side[2] * k]); beams.push({ a: Pt(k * 9, 0, 0.6), dir, len: 58, w0: 1.6, w1: 15, c: mul3(col(t.beam), t.beamPower * 0.13), sway: 0.09 }); }
  }
  // big screens behind each goal
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 416; const g2 = cv.getContext('2d')!;
  const screen = new THREE.CanvasTexture(cv); screen.colorSpace = THREE.SRGBColorSpace; screen.anisotropy = 4;
  const SW = 25, SHh = SW * (416 / 1024), sy = 15.2, scr = new Geo();
  for (const sz of [1, -1]) {
    const z = sz * (d.hz + 17), n: V3 = [0, -0.1, -sz]; const tl = 0.8;
    // seen from the pitch, right is +x when looking to -z
    const rx = sz > 0 ? -1 : 1; const q = (u: number, v: number, e = 0): V3 => [rx * u * (SW / 2 + e), sy + (v * 0.5 + 0.5) * SHh + e * v, z - sz * tl * v * 0.5];
    scr.quad(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), norm(n));
    solid.kind = [3, 0.6, 0, 0]; solid.color = mul3(steel, 0.8); solid.box(0, sy - 0.8, z + sz * 1.35, SW + 2, SHh + 1.6, 1.8, 0);
    solid.kind = [2, 1.9, 0, 0]; solid.color = col(sz > 0 ? BLUE : ORANGE);
    const e = 0.45, fr: [V3, V3][] = [[q(-1, -1, e), q(1, -1, e)], [q(1, -1, e), q(1, 1, e)], [q(1, 1, e), q(-1, 1, e)], [q(-1, 1, e), q(-1, -1, e)]]; for (const [a, b] of fr) solid.beam(a, b, 0.17);
    solid.kind = [3, 0.6, 0, 0]; solid.color = steel; for (const k of [-1, 1]) { solid.beam([k * SW * 0.36, 0, z + sz * 2], [k * SW * 0.36, sy, z + sz * 1.5], 0.7); solid.beam([k * SW * 0.36, 9, z + sz * 5], [k * SW * 0.2, sy + 5, z + sz * 1.6], 0.35); }
    for (const k of [-1, 1]) { const px = k * (SW / 2 + 2.2); solid.color = steel; solid.kind = [3, 0.6, 0, 0]; solid.beam([px, 6, z + sz], [px, sy + SHh + 3, z + sz], 0.32); solid.kind = [2, 3, 1.2, k]; solid.color = strip; solid.box(px, sy + SHh + 3, z + sz, 0.6, 0.6, 0.6); }
  }
  const drawScreen = (blue: number, orange: number, clock: string, goal: number) => {
    const W = 1024, H = 416; const F = (px: number, w = 900) => { g2.font = `italic ${w} ${px}px "Arial Black", Impact, system-ui, sans-serif`; };
    g2.textAlign = 'center'; g2.textBaseline = 'middle';
    if (goal >= 0) {
      const c = SCREEN[goal]; const gr = g2.createLinearGradient(0, 0, W, H); gr.addColorStop(0, c[0]); gr.addColorStop(1, c[1]); g2.fillStyle = gr; g2.fillRect(0, 0, W, H);
      g2.fillStyle = 'rgba(255,255,255,.13)'; for (let i = -2; i < 9; i++) { g2.beginPath(); g2.moveTo(i * 150, H); g2.lineTo(i * 150 + 70, H); g2.lineTo(i * 150 + 260, 0); g2.lineTo(i * 150 + 190, 0); g2.fill(); }
      g2.fillStyle = '#fff'; F(250); g2.fillText('GOAL!', W / 2, H * 0.46); F(58); g2.fillText(`${blue}  -  ${orange}`, W / 2, H * 0.86);
    } else {
      g2.fillStyle = '#070b1c'; g2.fillRect(0, 0, W, H);
      for (const k of [0, 1]) { const x0 = k ? W / 2 + 96 : 0, w = W / 2 - 96, gr = g2.createLinearGradient(x0, 0, x0 + w, 0); if (k) { gr.addColorStop(0, SCREEN[1][0]); gr.addColorStop(1, SCREEN[1][1]); } else { gr.addColorStop(0, SCREEN[0][1]); gr.addColorStop(1, SCREEN[0][0]); } g2.fillStyle = gr; g2.beginPath(); if (k) { g2.moveTo(x0 + 46, 0); g2.lineTo(W, 0); g2.lineTo(W, H - 84); g2.lineTo(x0, H - 84); } else { g2.moveTo(0, 0); g2.lineTo(w, 0); g2.lineTo(w - 46, H - 84); g2.lineTo(0, H - 84); } g2.fill(); }
      g2.fillStyle = '#fff'; F(270); g2.fillText(String(blue), W * 0.19, H * 0.43); g2.fillText(String(orange), W * 0.81, H * 0.43);
      F(94); g2.fillText(clock, W / 2, H * 0.44, 200); F(30); g2.fillStyle = '#9fb4ff'; g2.fillText('TIME', W / 2, H * 0.2); F(46); g2.fillStyle = '#ffffff'; g2.fillText('BOOSTYARD  LIVE', W / 2, H - 40);
    }
    screen.needsUpdate = true;
  };
  drawScreen(0, 0, '5:00', -1);
  const smat = new THREE.ShaderMaterial({ uniforms: { ...shared, uMap: { value: screen } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform sampler2D uMap; varying vec2 u; void main(){ vec3 c=texture2D(uMap,u).rgb; vec2 f=fract(u*vec2(256.,104.)); float fw=max(fwidth(u.x)*256.,1e-3); float px=mix(1.,smoothstep(0.,.25,f.x)*smoothstep(0.,.25,f.y)*1.25,clamp(1.-fw*1.6,0.,1.)); gl_FragColor=vec4(c*1.25*px+.01,1.); }' });
  const screens = new THREE.Mesh(scr.build(), smat); screens.name = 'screens'; group.add(screens);
  // LED ribbon picture
  const lc = document.createElement('canvas'); lc.width = 4096; lc.height = 96; const l2 = lc.getContext('2d')!; l2.fillStyle = '#05070f'; l2.fillRect(0, 0, 4096, 96); l2.textBaseline = 'middle'; l2.textAlign = 'center';
  const cols = ['#ffffff', '#ffcf3f', '#5fe3ff', '#ff6fae', '#8dff9a', '#c9a2ff'];
  SPONSORS.forEach((s, i) => { const w = 4096 / SPONSORS.length, x = (i + 0.5) * w; l2.fillStyle = cols[i % 6]; l2.font = 'italic 900 62px "Arial Black", Impact, system-ui, sans-serif'; l2.fillText(s, x, 52, w - 70); l2.globalAlpha = 0.55; l2.beginPath(); for (let k = 0; k < 2; k++) { const q = (i + 1) * w - 18 + k * 13; l2.moveTo(q, 22); l2.lineTo(q + 10, 48); l2.lineTo(q, 74); l2.lineTo(q + 5, 74); l2.lineTo(q + 15, 48); l2.lineTo(q + 5, 22); } l2.fill(); l2.globalAlpha = 1; });
  const ltx = new THREE.CanvasTexture(lc); ltx.colorSpace = THREE.SRGBColorSpace; ltx.wrapS = THREE.RepeatWrapping; ltx.anisotropy = 8;
  const rep = Math.max(2, Math.round(sh.length / 58));
  const ledm = new THREE.Mesh(led.build(), new THREE.ShaderMaterial({ uniforms: { ...shared, uMap: { value: ltx }, uLen: { value: sh.length / rep } }, vertexShader: 'varying vec2 u; varying vec3 vW; void main(){ u=uv; vW=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `${COMMON_GLSL} uniform sampler2D uMap; uniform float uLen; varying vec2 u; varying vec3 vW; void main(){ vec2 q=vec2(u.x/uLen-uTime*.012,u.y); vec3 c=texture2D(uMap,q).rgb*1.5; vec3 tm=team(vW.z)*smoothstep(.15,.6,abs(vW.z)/uDim.y); c+=tm*.10+uStrip*.02;
      float e=min(u.y,1.-u.y); c+=(tm+uStrip*.4)*smoothstep(.07,.03,e)*.8; float f=clamp(uPulse.w*1.6,0.,1.); float ch=step(.5,fract(u.x*.16+abs(u.y-.5)*.8-uTime*2.2)); c=mix(c,uPulseCol*(.35+1.5*ch),f); gl_FragColor=vec4(c,1.); }` }));
  ledm.name = 'ribbons'; group.add(ledm);

  // crowd: toy pegs drawn as shaded cards that always face the camera
  const off: number[] = [], cc: number[] = [], seed: number[] = []; const pal = t.crowd.map(col), blue = col(BLUE), orange = col(ORANGE), len = O[O.length - 1].s; const people: [V3, V3, number][] = [];
  const maxRows = N1 + N2, hash = (n: number) => { const q = Math.sin(n * 91.7 + 3.1) * 43758.5; return q - Math.floor(q); }; const flags: { p: V3; yaw: number; c: V3; c2: V3; s: number; seed: number }[] = [];
  for (let k = 0; k < maxRows; k++) {
    const [dd, y] = rowAt(k); const sp = 0.98;
    for (let i = 0; i + 1 < O.length; i++) {
      if (rowsFor(M[i]) <= k || (k < K0 && cut(M[i]))) continue; const A = O[i], B = O[i + 1], a = at(A, dd + 0.45, y), b = at(B, dd + 0.45, y), L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / sp));
      for (let j = 0; j < n; j++) {
        if (r() < 0.10) continue; const f = (j + 0.5 + (r() - 0.5) * 0.35) / n, s = lerp(A.s, B.s, f); const ai = Math.abs((((s / len) * sh.ribs) % 1) - 0.5) * (len / sh.ribs); if (ai < 0.62) continue;
        const p: V3 = [lerp(a[0], b[0], f), y - 0.05, lerp(a[2], b[2], f)], side = smooth(0.02, 0.4, Math.abs(p[2]) / d.hz), tc = p[2] > 0 ? blue : orange;
        // supporters sit in blocks between the stairs: solid team blocks, scarves in rows, big chevrons, and mixed blocks with a leading colour
        const pos = (s / len) * sh.ribs, sec = Math.floor(pos) + (k < N1 ? 0 : 977), h1 = hash(sec), h2 = hash(sec + 31), u = pos - Math.floor(pos), lead = pal[Math.floor(h2 * pal.length)], fan = h1 < 0.25 + 0.6 * side; let c: V3;
        const kind = fan ? (h2 < 0.34 ? 1 : h2 < 0.67 ? 2 : 3) : 0, stripe = kind === 2 ? (k >> 1) % 2 === 0 : kind === 3 ? (Math.floor(k * 0.5 + Math.abs(u - 0.5) * 9) & 1) === 0 : r() < 0.14;
        if (r() < 0.12) c = pal[Math.floor(r() * pal.length)]; else if (fan && side > 0.05) c = stripe ? [0.86, 0.88, 0.92] : tc; else c = kind ? (stripe ? [0.86, 0.88, 0.92] : lead) : r() < 0.6 ? lead : mix3(lead, [0.5, 0.5, 0.55], 0.7);
        c = mul3(c, lerp(1, 0.72, k / maxRows));
        people.push([p, mul3(c, 0.72 + r() * 0.28), r()]);
        if (r() < 0.016 && k > 1) flags.push({ p: [p[0], p[1] + 1.2, p[2]], yaw: Math.atan2(M[i].nx, M[i].nz), c: p[2] > 0 ? blue : orange, c2: r() < 0.5 ? [1, 1, 1] : pal[Math.floor(r() * pal.length)], s: 1.3 + r() * 1.1, seed: r() });
      }
    }
  }
  for (let i = people.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const x = people[i]; people[i] = people[j]; people[j] = x; }
  for (const [p, c, s] of people) { off.push(...p); cc.push(...c); seed.push(s); }
  const ig = new THREE.InstancedBufferGeometry(); ig.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); ig.setIndex([0, 1, 2, 0, 2, 3]);
  ig.setAttribute('ip', new THREE.InstancedBufferAttribute(new Float32Array(off), 3)); ig.setAttribute('ic', new THREE.InstancedBufferAttribute(new Float32Array(cc), 3)); ig.setAttribute('is', new THREE.InstancedBufferAttribute(new Float32Array(seed), 1)); ig.instanceCount = people.length;
  const crowd = new THREE.Mesh(ig, new THREE.ShaderMaterial({ uniforms: { ...shared, uBig: { value: 1 } }, alphaToCoverage: true,
    vertexShader: `uniform float uTime,uExcite,uBig; uniform vec4 uPulse; attribute vec3 ip,ic; attribute float is; varying vec2 u; varying vec3 vC,vH,vL; varying float vArm,vFl; uniform vec3 uAmbUp,uKeyCol;
      void main(){ float ph=is*61.7; float hop=max(0.,sin(uTime*(6.+is*3.)+ph)); float wave=.5+.5*sin(uTime*1.1-atan(ip.x,ip.z)*3.); float ex=clamp(uExcite+uPulse.w*.8,0.,1.);
      vec3 c=ip; c.y+=hop*hop*ex*.42*step(fract(is*7.3),ex*1.1); vec3 rt=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])); float w=.62*uBig, h=1.72*uBig*(.9+.2*fract(is*3.7));
      u=vec2(position.x,position.y); vec3 p=c+rt*(position.x*w+sin(uTime*2.+ph)*.05*position.y)+vec3(0.,position.y*h,0.);
      vArm=step(fract(is*13.1),ex*.75+.06)*(.75+.25*sin(uTime*9.+ph)); vFl=step(.9975,fract(is*37.+floor(uTime*5.+is*9.)*.61803))*(.35+ex); vC=ic; float hq=fract(is*91.); vH=hq<.3?vec3(.80,.52,.34):hq<.55?vec3(.42,.22,.13):hq<.8?vec3(.90,.68,.50):vec3(.24,.12,.08);
      vL=uAmbUp*.42+uKeyCol*.20+vec3(.26); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `varying vec2 u; varying vec3 vC,vH,vL; varying float vArm,vFl; float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
      void main(){ vec2 p=vec2(u.x*.62,u.y*1.72); float body=seg(p,vec2(0.,.05),vec2(0.,.72))-mix(.33,.25,clamp(p.y/.9,0.,1.)); float head=length(p-vec2(0.,1.16))-.215;
        float arm=vArm>.1?seg(vec2(abs(p.x),p.y),vec2(.22,.82),vec2(.44,.82+.62*vArm))-.075:1.; float s=min(min(body,head),arm); float f=fwidth(s)+1e-4; float a=clamp(.5-s/f,0.,1.); if(a<.3) discard;
        float nx=head<body?p.x/.215:p.x/.33; float sh=.62+.38*sqrt(max(1.-nx*nx*.8,0.))+nx*.12; vec3 c=head<min(body,arm)?vH:vC; sh*=mix(.45,1.,smoothstep(0.,.75,p.y)); if(body<0.&&head>0.) sh*=.72+.28*smoothstep(0.,.14,head);
        gl_FragColor=vec4(c*sh*vL+vec3(5.)*vFl*exp(-dot(p-vec2(0.,1.),p-vec2(0.,1.))*9.),a); }` }));
  crowd.frustumCulled = false; crowd.name = 'crowd'; group.add(crowd);

  // waving flags in the stands
  for (const sx of [1, -1]) for (let b = 0; b <= bays; b++) { const z = lerp(-roofLen / 2, roofLen / 2, b / bays); flags.push({ p: [sx * (d.hx + dBack - 1), roofY(0, b / bays) + 0.5, z], yaw: sx * Math.PI / 2, c: z > 0 ? blue : orange, c2: [1, 1, 1], s: 3.2, seed: r() }); }
  const fgeo = new THREE.PlaneGeometry(1.6, 1, 8, 3).translate(0.8, 1.2, 0); const pole = new THREE.PlaneGeometry(0.05, 1.75).translate(0, 0.85, 0);
  const fp = [...(fgeo.attributes.position.array as Float32Array), ...(pole.attributes.position.array as Float32Array)], fi = [...Array.from(fgeo.index!.array), ...Array.from(pole.index!.array).map((q) => q + fgeo.attributes.position.count)];
  const fg = new THREE.InstancedBufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setIndex(fi);
  const A4 = new Float32Array(flags.length * 4), B4 = new Float32Array(flags.length * 4), C4 = new Float32Array(flags.length * 3); flags.forEach((f, i) => { A4.set([...f.p, f.yaw], i * 4); B4.set([...f.c, f.s], i * 4); C4.set(f.c2, i * 3); });
  fg.setAttribute('ia', new THREE.InstancedBufferAttribute(A4, 4)); fg.setAttribute('ib', new THREE.InstancedBufferAttribute(B4, 4)); fg.setAttribute('ic', new THREE.InstancedBufferAttribute(C4, 3)); fg.instanceCount = flags.length;
  const flagM = new THREE.Mesh(fg, new THREE.ShaderMaterial({ uniforms: { ...shared }, side: THREE.DoubleSide,
    vertexShader: `uniform float uTime,uExcite; attribute vec4 ia,ib; attribute vec3 ic; varying vec3 vC; varying float vS; varying vec2 q; varying vec3 vC2; void main(){ vec3 p=position; float k=p.x/1.6; float a=ia.x*1.7+ia.z*2.3; float w=sin(p.x*3.6-uTime*7.+a); p.z+=w*.20*k; p.y+=sin(p.x*2.-uTime*5.+a)*.07*k-k*.10; vS=.78+.30*cos(p.x*3.6-uTime*7.+a)*k; q=vec2(p.x<.03?-1.:k,(position.y-.7)); vC=ib.rgb; vC2=ic;
      float y=ia.w+sin(uTime*2.2+a)*.35*(.4+uExcite); vec2 cs=vec2(cos(y),sin(y)); p.xy=mat2(cos(.0),0.,0.,1.)*p.xy; float tl=sin(uTime*2.6+a)*.28*(.3+uExcite); p.xy=vec2(p.x*cos(tl)-p.y*sin(tl),p.x*sin(tl)+p.y*cos(tl)); p*=ib.w; vec3 r=vec3(p.x*cs.x+p.z*cs.y,p.y,-p.x*cs.y+p.z*cs.x); gl_Position=projectionMatrix*viewMatrix*vec4(ia.xyz+r,1.); }`,
    fragmentShader: `uniform vec3 uAmbUp,uKeyCol; varying vec3 vC,vC2; varying float vS; varying vec2 q; void main(){ vec3 c=vC; if(q.x<-.0) c=vec3(.7); else { float d=q.x*1.2+q.y; c=mix(c,vC2,step(.62,d)*step(d,.98)); } gl_FragColor=vec4(c*vS*(uAmbUp*.45+uKeyCol*.22+.22),1.); }` }));
  flagM.frustumCulled = false; flagM.name = 'flags'; group.add(flagM);
  return { group, solid, glows, beams, crowd, crowdMax: people.length, screen, drawScreen };
}
export function norm(v: V3): V3 { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

// Soft light shafts and lamp halos: camera-facing cards, one draw call each.
export function buildLights(beams: Beam[], glows: Glow[], shared: Shared): { beams: THREE.Mesh; glows: THREE.Mesh } {
  const add = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;
  const bg = new THREE.InstancedBufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); bg.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new Float32Array(beams.length * 4), b = new Float32Array(beams.length * 4), c = new Float32Array(beams.length * 4), w = new Float32Array(beams.length);
  beams.forEach((q, i) => { a.set([...q.a, q.len], i * 4); b.set([...q.dir, q.w0], i * 4); c.set([...q.c, q.w1], i * 4); w[i] = q.sway; });
  bg.setAttribute('ia', new THREE.InstancedBufferAttribute(a, 4)); bg.setAttribute('ib', new THREE.InstancedBufferAttribute(b, 4)); bg.setAttribute('ic', new THREE.InstancedBufferAttribute(c, 4)); bg.setAttribute('iw', new THREE.InstancedBufferAttribute(w, 1)); bg.instanceCount = beams.length;
  const bm = new THREE.Mesh(bg, new THREE.ShaderMaterial({ uniforms: { ...shared }, ...add, side: THREE.DoubleSide,
    vertexShader: `uniform float uTime,uExcite; uniform vec4 uPulse; uniform vec3 uPulseCol; attribute vec4 ia,ib,ic; attribute float iw; varying vec2 u; varying vec3 vC; void main(){ float ph=ia.x*1.3+ia.z*.7; float am=iw*(.4+uPulse.w*7.); vec3 d=normalize(ib.xyz+vec3(sin(uTime*(.6+uPulse.w*2.4)+ph),sin(uTime*.5+ph*2.)*.3+uPulse.w*3.,cos(uTime*(.7+uPulse.w*2.)+ph))*am);
      vec3 p=ia.xyz+d*(position.y*ia.w); vec3 v=normalize(cameraPosition-p); vec3 s=cross(d,v); float sl=length(s); s/=max(sl,1e-3); p+=s*position.x*mix(ib.w,ic.w,position.y); u=position.xy; vC=mix(ic.rgb,uPulseCol*.22,min(uPulse.w,1.))*smoothstep(.12,.5,sl); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: 'varying vec2 u; varying vec3 vC; void main(){ float x=1.-u.x*u.x; float y=1.-u.y; gl_FragColor=vec4(vC*x*x*y*y*smoothstep(0.,.03,u.y)*(1.+1.5*exp(-u.y*9.)),1.); }' }));
  bm.frustumCulled = false; bm.renderOrder = 6; bm.name = 'beams';
  const gg = new THREE.InstancedBufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); gg.setIndex([0, 1, 2, 0, 2, 3]);
  const p = new Float32Array(glows.length * 4), k = new Float32Array(glows.length * 4); glows.forEach((q, i) => { p.set([...q.p, q.size], i * 4); k.set([...q.c, q.blink ?? 0], i * 4); });
  gg.setAttribute('ia', new THREE.InstancedBufferAttribute(p, 4)); gg.setAttribute('ib', new THREE.InstancedBufferAttribute(k, 4)); gg.instanceCount = glows.length;
  const gm = new THREE.Mesh(gg, new THREE.ShaderMaterial({ uniforms: { ...shared }, ...add,
    vertexShader: 'uniform float uTime; attribute vec4 ia,ib; varying vec2 u; varying vec3 vC; void main(){ u=position.xy; float b=ib.w>0.?smoothstep(.3,.9,sin(uTime*ib.w+ia.x)):1.; vC=ib.rgb*b; vec4 m=viewMatrix*vec4(ia.xyz,1.); m.xy+=position.xy*ia.w*.5; gl_Position=projectionMatrix*m; }',
    fragmentShader: 'varying vec2 u; varying vec3 vC; void main(){ float r=length(u); float g=max(1.-r,0.); float s=max(1.-abs(u.y)*26.,0.)*max(1.-abs(u.x),0.); gl_FragColor=vec4(vC*(g*g*g*1.2+exp(-r*r*70.)*1.4+s*s*.35*g),1.); }' }));
  gm.frustumCulled = false; gm.renderOrder = 7; gm.name = 'halos';
  return { beams: bm, glows: gm };
}
export { dirOf };
