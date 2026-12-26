import * as THREE from 'three';
import { TAU } from './core';
// All sprite shapes, drawn once into one picture. Red = brightness, green = extra shine, alpha = shape.
export const SP = {
  glow: 0, puff: 1, puff2: 2, spark: 3, twinkle: 4, star: 5, bubble: 6, ink: 7,
  pixel: 8, snow: 9, heart: 10, note: 11, petal: 12, leaf: 13, flame: 14, chevron: 15,
  halo: 16, donut: 17, shard: 18, card: 19, drop: 20, bolt: 21, hex: 22, wisp: 23,
  // icons that pop over a car when it uses a power-up
  iMagnet: 32, iPunch: 33, iFreeze: 34, iHook: 35, iShove: 36, iTurbo: 37, iSwap: 38, iShield: 39, iLift: 40,
  coin: 24, pixelO: 25, cross: 26, ember: 27, snow2: 28, note2: 29, flame2: 30, rock: 31,
} as const;
const N = 8, C = 128;

export function makeAtlas(): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = N * C; cv.height = N * C;
  const g = cv.getContext('2d')!;
  const col = (r: number, s = 0, a = 1) => `rgba(${Math.round(r * 255)},${Math.round(s * 255)},0,${a})`;
  let sd = 7; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const cell = (i: number, f: () => void) => {
    g.save(); g.beginPath(); g.rect((i % N) * C + 1, Math.floor(i / N) * C + 1, C - 2, C - 2); g.clip();
    g.translate((i % N) * C + C / 2, Math.floor(i / N) * C + C / 2); g.scale(C / 2 - 5, C / 2 - 5); f(); g.restore();
  };
  const disc = (x: number, y: number, r: number, fill: string | CanvasGradient) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const rad = (r: number, ...st: [number, string][]) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, r); for (const s of st) q.addColorStop(s[0], s[1]); return q; };
  const poly = (p: number[], fill: string | CanvasGradient) => { g.fillStyle = fill; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
  const starP = (n: number, a: number, b: number, rot = -Math.PI / 2) => { const p: number[] = []; for (let i = 0; i < n * 2; i++) { const r = i & 1 ? b : a, t = rot + (i * Math.PI) / n; p.push(Math.cos(t) * r, Math.sin(t) * r); } return p; };

  cell(SP.glow, () => disc(0, 0, 1, rad(1, [0, col(1, 0.6, 1)], [0.12, col(1, 0.25, 0.8)], [0.35, col(1, 0, 0.32)], [0.65, col(1, 0, 0.08)], [1, col(1, 0, 0)])));
  // Cartoon smoke: a bunch of balls, each lit from above, with a crisp soft edge.
  const puff = (s: number) => () => {
    sd = s; const b: number[][] = [];
    for (let i = 0; i < 9; i++) { const t = (i / 9) * TAU + R() * 0.4, d = 0.42 + R() * 0.12; b.push([Math.cos(t) * d, Math.sin(t) * d, 0.32 + R() * 0.14]); }
    for (let i = 0; i < 4; i++) b.push([(R() - 0.5) * 0.6, (R() - 0.55) * 0.6, 0.32 + R() * 0.14]);
    b.sort((p, q) => q[1] - p[1]);
    disc(0, 0, 0.6, col(0.5));
    for (const [x, y, r] of b) {
      const q = g.createRadialGradient(x - r * 0.25, y - r * 0.45, r * 0.05, x, y, r);
      q.addColorStop(0, col(1, 0.22, 1)); q.addColorStop(0.4, col(0.88, 0.04, 1)); q.addColorStop(0.78, col(0.58, 0, 0.82)); q.addColorStop(1, col(0.42, 0, 0));
      disc(x, y, r, q);
    }
  };
  cell(SP.puff, puff(11)); cell(SP.puff2, puff(977));
  cell(SP.spark, () => { g.scale(0.34, 1); disc(0, 0, 1, rad(1, [0, col(1, 1, 1)], [0.35, col(1, 0.5, 0.95)], [0.7, col(1, 0, 0.45)], [1, col(1, 0, 0)])); });
  cell(SP.twinkle, () => {
    disc(0, 0, 0.55, rad(0.55, [0, col(1, 0.4, 0.55)], [1, col(1, 0, 0)]));
    const p = (a: number, w: number) => { g.save(); g.rotate(a); g.fillStyle = col(1, 1); g.beginPath(); g.moveTo(0, -1 * w); g.quadraticCurveTo(0.06, -0.06, 1 * w, 0); g.quadraticCurveTo(0.06, 0.06, 0, 1 * w); g.quadraticCurveTo(-0.06, 0.06, -1 * w, 0); g.quadraticCurveTo(-0.06, -0.06, 0, -1 * w); g.fill(); g.restore(); };
    p(0, 0.98); p(Math.PI / 4, 0.45);
  });
  cell(SP.star, () => { g.lineJoin = 'round'; poly(starP(5, 0.92, 0.45), col(0.62)); g.lineWidth = 0.12; g.strokeStyle = col(0.62); g.stroke(); poly(starP(5, 0.72, 0.37), col(1, 0.1)); poly([0, -0.72, 0.22, -0.3, 0, 0, -0.22, -0.3], col(1, 0.6)); });
  cell(SP.bubble, () => {
    disc(0, 0, 0.94, rad(0.94, [0, col(1, 0, 0.05)], [0.72, col(1, 0, 0.12)], [0.88, col(1, 0.15, 0.75)], [0.95, col(1, 0.5, 1)], [1, col(1, 0, 0)]));
    g.strokeStyle = col(1, 1, 0.95); g.lineWidth = 0.12; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, 0.66, 3.5, 4.5); g.stroke();
    disc(0.42, 0.46, 0.08, col(1, 1, 0.9));
  });
  cell(SP.ink, () => { sd = 5; for (let i = 0; i < 12; i++) { const t = (i / 12) * TAU, d = 0.5 + R() * 0.2; disc(Math.cos(t) * d, Math.sin(t) * d, 0.12 + R() * 0.16, col(0.75)); } disc(0, 0, 0.62, col(0.75)); disc(-0.18, -0.24, 0.2, col(1, 0.35, 0.9)); disc(0.8, -0.5, 0.08, col(0.75)); disc(-0.75, 0.62, 0.1, col(0.75)); });
  cell(SP.pixel, () => { g.fillStyle = col(0.6); g.fillRect(-0.8, -0.8, 1.6, 1.6); g.fillStyle = col(1); g.fillRect(-0.8, -0.8, 1.35, 1.35); g.fillStyle = col(1, 0.8); g.fillRect(-0.6, -0.6, 0.4, 0.4); });
  cell(SP.pixelO, () => { g.strokeStyle = col(1, 0.3); g.lineWidth = 0.2; g.strokeRect(-0.75, -0.75, 1.5, 1.5); g.fillStyle = col(1, 0, 0.18); g.fillRect(-0.7, -0.7, 1.4, 1.4); });
  const flake = (n: number, br: number[]) => () => { g.strokeStyle = col(1, 0.5); g.lineCap = 'round'; g.lineWidth = 0.13; for (let i = 0; i < n; i++) { g.save(); g.rotate((i * TAU) / n); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -0.88); for (const b of br) { g.moveTo(0, -b); g.lineTo(0.24, -b - 0.2); g.moveTo(0, -b); g.lineTo(-0.24, -b - 0.2); } g.stroke(); g.restore(); } };
  cell(SP.snow, flake(6, [0.35, 0.6])); cell(SP.snow2, () => { flake(6, [0.55])(); disc(0, 0, 0.3, col(1, 0.6)); });
  cell(SP.heart, () => {
    const h = (s: number, y: number, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, 0.85 * s + y); g.bezierCurveTo(-1.35 * s, -0.05 * s + y, -0.75 * s, -1.1 * s + y, 0, -0.42 * s + y); g.bezierCurveTo(0.75 * s, -1.1 * s + y, 1.35 * s, -0.05 * s + y, 0, 0.85 * s + y); g.fill(); };
    h(1, 0, col(0.6)); h(0.8, -0.02, col(1, 0.05)); g.save(); g.translate(-0.4, -0.36); g.rotate(-0.6); g.scale(1, 0.55); disc(0, 0, 0.2, col(1, 0.95)); g.restore();
  });
  cell(SP.note, () => { g.fillStyle = col(1, 0.2); g.save(); g.translate(-0.25, 0.6); g.rotate(-0.35); g.scale(1, 0.72); g.beginPath(); g.arc(0, 0, 0.36, 0, TAU); g.fill(); g.restore(); g.fillRect(-0.03, -0.85, 0.15, 1.4); poly([0.05, -0.88, 0.62, -0.45, 0.6, 0.02, 0.05, -0.42], col(1, 0.2)); });
  cell(SP.note2, () => { const c = col(1, 0.2); for (const x of [-0.5, 0.42]) { g.save(); g.fillStyle = c; g.translate(x, 0.6); g.rotate(-0.35); g.scale(1, 0.72); g.beginPath(); g.arc(0, 0, 0.3, 0, TAU); g.fill(); g.restore(); g.fillStyle = c; g.fillRect(x + 0.16, -0.7, 0.13, 1.25); } poly([-0.34, -0.72, 0.71, -0.9, 0.71, -0.52, -0.34, -0.34], c); });
  cell(SP.petal, () => { const q = g.createLinearGradient(0, -0.9, 0, 0.9); q.addColorStop(0, col(1, 0.35)); q.addColorStop(0.6, col(0.95, 0.05)); q.addColorStop(1, col(0.6)); g.fillStyle = q; g.beginPath(); g.moveTo(0, 0.92); g.bezierCurveTo(-0.95, 0.3, -0.75, -0.8, -0.22, -0.92); g.lineTo(0, -0.68); g.lineTo(0.22, -0.92); g.bezierCurveTo(0.75, -0.8, 0.95, 0.3, 0, 0.92); g.fill(); });
  cell(SP.leaf, () => { g.fillStyle = col(1, 0.05); g.beginPath(); g.moveTo(0, -0.95); g.quadraticCurveTo(0.8, -0.1, 0, 0.9); g.quadraticCurveTo(-0.8, -0.1, 0, -0.95); g.fill(); g.fillStyle = col(0.7); g.beginPath(); g.moveTo(0, -0.95); g.quadraticCurveTo(0.8, -0.1, 0, 0.9); g.fill(); g.strokeStyle = col(1, 0.6); g.lineWidth = 0.06; g.beginPath(); g.moveTo(0, -0.7); g.lineTo(0, 0.95); g.stroke(); });
  const lick = (m: number) => () => {
    const f = (s: number, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(0.1 * m, -0.95 * s + 0.1); g.bezierCurveTo(0.15 * m * s, -0.4 * s, 0.8 * s, -0.1 * s, 0.6 * s, 0.45 * s + 0.1); g.bezierCurveTo(0.45 * s, 0.95 * s, -0.45 * s, 0.95 * s, -0.6 * s, 0.45 * s + 0.1); g.bezierCurveTo(-0.75 * s, 0, -0.3 * m * s, -0.25 * s, 0.1 * m, -0.95 * s + 0.1); g.fill(); };
    f(1, col(0.62, 0, 0.9)); f(0.72, col(1, 0, 1)); f(0.4, col(1, 0.8, 1));
  };
  cell(SP.flame, lick(1)); cell(SP.flame2, lick(-1));
  cell(SP.chevron, () => { for (const [y, a] of [[-0.45, 1], [0.15, 0.6]]) poly([-0.8, y + 0.5, 0, y - 0.3, 0.8, y + 0.5, 0.8, y + 0.8, 0, y, -0.8, y + 0.8], col(1, 0.4 * a, a)); });
  cell(SP.halo, () => disc(0, 0, 1, rad(1, [0, col(1, 0, 0)], [0.66, col(1, 0, 0.05)], [0.8, col(1, 0.6, 1)], [0.88, col(1, 0.2, 0.7)], [1, col(1, 0, 0)])));
  cell(SP.donut, () => { sd = 31; for (let i = 0; i < 14; i++) { const t = (i / 14) * TAU, x = Math.cos(t) * 0.62, y = Math.sin(t) * 0.62, r = 0.24 + R() * 0.09, q = g.createRadialGradient(x - r * 0.2, y - r * 0.45, 0.02, x, y, r); q.addColorStop(0, col(1, 0.15)); q.addColorStop(0.6, col(0.8, 0, 0.9)); q.addColorStop(1, col(0.55, 0, 0)); disc(x, y, r, q); } });
  cell(SP.shard, () => { poly([0, -0.95, 0.42, 0.1, 0.05, 0.95, -0.38, 0.2], col(0.6)); poly([0, -0.95, 0.05, 0.95, -0.38, 0.2], col(1, 0.15)); poly([0, -0.95, -0.1, 0.1, -0.38, 0.2], col(1, 0.85)); });
  cell(SP.card, () => { g.fillStyle = col(1, 0.03); g.fillRect(-0.55, -0.85, 1.1, 1.7); g.fillStyle = col(1, 0.3); g.fillRect(-0.55, -0.85, 1.1, 0.35); });
  cell(SP.drop, () => { disc(0, 0, 0.9, col(0.62)); disc(-0.06, -0.08, 0.76, col(1)); g.save(); g.translate(-0.34, -0.42); g.rotate(-0.7); g.scale(1, 0.55); disc(0, 0, 0.26, col(1, 1)); g.restore(); disc(0.4, 0.44, 0.09, col(1, 0.5)); });
  cell(SP.bolt, () => { poly([0.18, -0.98, -0.5, 0.12, -0.05, 0.12, -0.22, 0.98, 0.52, -0.22, 0.05, -0.22, 0.42, -0.98], col(0.8)); poly([0.2, -0.86, -0.32, 0.02, 0.1, 0.02, -0.06, 0.6, 0.34, -0.12, -0.08, -0.12, 0.28, -0.86], col(1, 0.9)); });
  cell(SP.hex, () => { const p: number[] = []; for (let i = 0; i < 6; i++) p.push(Math.cos((i * TAU) / 6) * 0.86, Math.sin((i * TAU) / 6) * 0.86); poly(p, col(1, 0, 0.16)); g.strokeStyle = col(1, 0.4); g.lineWidth = 0.13; g.stroke(); });
  cell(SP.wisp, () => { g.lineCap = 'round'; for (let i = 0; i < 30; i++) { const t = i / 29, a = t * 4.6, r = 0.12 + t * 0.62; disc(Math.cos(a) * r * 0.95, Math.sin(a) * r, 0.2 * (1 - t) + 0.03, col(1, 0.6 * (1 - t), 0.8)); } });
  cell(SP.coin, () => { disc(0, 0, 0.92, col(0.55)); disc(-0.04, -0.05, 0.82, col(1, 0.1)); disc(0, 0, 0.62, col(0.7)); disc(-0.03, -0.03, 0.56, col(0.95, 0.05)); poly([0.1, -0.42, -0.24, 0.06, 0, 0.06, -0.1, 0.42, 0.26, -0.08, 0.02, -0.08], col(1, 0.8)); });
  cell(SP.cross, () => { g.fillStyle = col(1, 0.5); g.fillRect(-0.18, -0.85, 0.36, 1.7); g.fillRect(-0.85, -0.18, 1.7, 0.36); });
  cell(SP.ember, () => disc(0, 0, 0.8, rad(0.8, [0, col(1, 1, 1)], [0.35, col(1, 0.6, 1)], [0.6, col(0.9, 0, 0.8)], [0.8, col(0.7, 0, 0.2)], [1, col(0.6, 0, 0)])));
  cell(SP.rock, () => { poly([-0.7, 0.2, -0.5, -0.6, 0.2, -0.85, 0.75, -0.3, 0.6, 0.55, -0.1, 0.85], col(0.55)); poly([-0.7, 0.2, -0.5, -0.6, 0.2, -0.85, 0.1, -0.1], col(1)); poly([0.2, -0.85, 0.75, -0.3, 0.1, -0.1], col(0.8)); });

  // power-up icons: white shape on a round badge
  const badge = (i: number, f: () => void) => cell(i, () => { disc(0, 0, 0.98, col(0.95, 1)); disc(0, 0, 0.86, col(0.5)); disc(0, -0.06, 0.8, col(0.72)); g.fillStyle = g.strokeStyle = col(1, 1); g.lineCap = g.lineJoin = 'round'; g.lineWidth = 0.17; f(); });
  const line = (...p: number[]) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const W = col(1, 1);
  badge(SP.iMagnet, () => { g.lineCap = 'butt'; g.lineWidth = 0.24; g.beginPath(); g.moveTo(-0.32, -0.42); g.lineTo(-0.32, 0.08); g.arc(0, 0.08, 0.32, Math.PI, 0, true); g.lineTo(0.32, -0.42); g.stroke(); g.strokeStyle = col(0.3); g.lineWidth = 0.07; line(-0.46, -0.2, -0.18, -0.2); line(0.18, -0.2, 0.46, -0.2); });
  badge(SP.iPunch, () => { for (const x of [-0.34, -0.12, 0.1, 0.32]) { g.beginPath(); g.roundRect(x - 0.1, -0.42, 0.2, 0.46, 0.09); g.fill(); } g.beginPath(); g.roundRect(-0.44, -0.12, 0.86, 0.52, 0.14); g.fill(); g.strokeStyle = col(0.4); g.lineWidth = 0.06; line(-0.36, 0.1, 0.1, 0.1, 0.16, -0.02); });
  badge(SP.iFreeze, () => { g.lineWidth = 0.11; for (let i = 0; i < 6; i++) { g.save(); g.rotate((i * TAU) / 6); line(0, 0, 0, -0.56); line(-0.15, -0.5, 0, -0.34, 0.15, -0.5); g.restore(); } });
  badge(SP.iHook, () => { g.beginPath(); g.arc(0, -0.42, 0.12, 0, TAU); g.stroke(); line(0, -0.28, 0, 0.44); g.beginPath(); g.arc(0, 0.04, 0.42, 0.25, Math.PI - 0.25); g.stroke(); line(-0.5, 0.12, -0.41, -0.06); line(0.5, 0.12, 0.41, -0.06); });
  badge(SP.iShove, () => { for (const x of [-0.42, -0.08]) line(x, -0.36, x + 0.3, 0, x, 0.36); g.lineWidth = 0.14; line(0.5, -0.42, 0.5, 0.42); });
  badge(SP.iTurbo, () => { for (const y of [-0.4, -0.02, 0.36]) line(-0.36, y + 0.12, 0, y - 0.18, 0.36, y + 0.12); });
  badge(SP.iSwap, () => { line(-0.42, -0.2, 0.36, -0.2); line(0.14, -0.42, 0.4, -0.2, 0.14, 0.02); line(0.42, 0.24, -0.36, 0.24); line(-0.14, 0.02, -0.4, 0.24, -0.14, 0.46); });
  badge(SP.iShield, () => { g.beginPath(); g.moveTo(0, -0.56); g.quadraticCurveTo(0.25, -0.38, 0.48, -0.38); g.quadraticCurveTo(0.5, 0.3, 0, 0.56); g.quadraticCurveTo(-0.5, 0.3, -0.48, -0.38); g.quadraticCurveTo(-0.25, -0.38, 0, -0.56); g.fillStyle = W; g.fill(); });
  badge(SP.iLift, () => { g.beginPath(); g.arc(0, -0.18, 0.25, 0, TAU); g.fill(); line(-0.42, 0.5, -0.42, 0.18); line(0.42, 0.5, 0.42, 0.18); line(-0.22, 0.42, 0, 0.22, 0.22, 0.42); });

  const t = new THREE.CanvasTexture(cv);
  t.premultiplyAlpha = true; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 2;
  return t;
}
