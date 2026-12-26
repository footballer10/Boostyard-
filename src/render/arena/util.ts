import * as THREE from 'three';
import type { ArenaShape } from '../../sim/arena.ts';

// Everything in this folder is authored in drawing units (metres, y up). Blue's goal is at +z, orange's at -z.
export type V3 = [number, number, number];
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const tmpC = new THREE.Color();
export const col = (hex: string): V3 => { tmpC.set(hex); return [tmpC.r, tmpC.g, tmpC.b]; };
export const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const mul3 = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const vec = (hex: string, k = 1) => { const c = col(hex); return new THREE.Vector3(c[0] * k, c[1] * k, c[2] * k); };

// Collects triangles into one mesh. aux.x says how the shared solid shader treats a face, y/z/w are free parameters.
export class Geo {
  pos: number[] = []; nor: number[] = []; colr: number[] = []; aux: number[] = []; uv: number[] = []; idx: number[] = [];
  color: V3 = [1, 1, 1]; kind: [number, number, number, number] = [0, 0, 0, 0];
  get n() { return this.pos.length / 3; }
  v(p: V3, n: V3, u = 0, w = 0, c: V3 = this.color) {
    this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.colr.push(c[0], c[1], c[2]);
    this.aux.push(this.kind[0], this.kind[1], this.kind[2], this.kind[3]); this.uv.push(u, w); return this.n - 1;
  }
  // Triangle wound to face the way its vertex normals point.
  tri(a: number, b: number, c: number) {
    const p = this.pos, q = this.nor, A = a * 3, B = b * 3, C = c * 3;
    const ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2], vx = p[C] - p[A], vy = p[C + 1] - p[A + 1], vz = p[C + 2] - p[A + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-14) return;
    const d = nx * (q[A] + q[B] + q[C]) + ny * (q[A + 1] + q[B + 1] + q[C + 1]) + nz * (q[A + 2] + q[B + 2] + q[C + 2]);
    if (d >= 0) this.idx.push(a, b, c); else this.idx.push(a, c, b);
  }
  // Flat quad a-b-c-d (in order round the edge) facing n; uv runs a(0,0) b(w,0) c(w,h) d(0,h)
  quad(a: V3, b: V3, c: V3, d: V3, n: V3, w = 1, h = 1, ca?: V3, cb?: V3) {
    const lo = ca ?? this.color, hi = cb ?? lo;
    const i = this.v(a, n, 0, 0, lo); this.v(b, n, w, 0, lo); this.v(c, n, w, h, hi); this.v(d, n, 0, h, hi);
    this.tri(i, i + 1, i + 2); this.tri(i, i + 2, i + 3);
  }
  // Box centred at x,z standing on y0, turned by yaw. Top can be scaled (taper) and darkened at the foot.
  box(x: number, y0: number, z: number, w: number, h: number, d: number, yaw = 0, taper = 1, foot = 1, cap = true) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const P = (sx: number, sy: number, sz: number): V3 => {
      const k = sy ? taper : 1, lx = (sx * w * k) / 2, lz = (sz * d * k) / 2;
      return [x + lx * cs + lz * sn, y0 + sy * h, z - lx * sn + lz * cs];
    };
    const lo = mul3(this.color, foot), hi = this.color;
    const f = (nx: number, nz: number): V3 => [nx * cs + nz * sn, 0, -nx * sn + nz * cs];
    this.quad(P(-1, 0, 1), P(1, 0, 1), P(1, 1, 1), P(-1, 1, 1), f(0, 1), w, h, lo, hi);
    this.quad(P(1, 0, -1), P(-1, 0, -1), P(-1, 1, -1), P(1, 1, -1), f(0, -1), w, h, lo, hi);
    this.quad(P(1, 0, 1), P(1, 0, -1), P(1, 1, -1), P(1, 1, 1), f(1, 0), d, h, lo, hi);
    this.quad(P(-1, 0, -1), P(-1, 0, 1), P(-1, 1, 1), P(-1, 1, -1), f(-1, 0), d, h, lo, hi);
    if (cap) {
      const k = this.kind; this.kind = [k[0] === 1 ? 0 : k[0], k[1], k[2], k[3]];
      this.quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), [0, 1, 0], w, d);
      this.kind = k;
    }
  }
  // Beam with a square section between two points.
  beam(a: V3, b: V3, r: number, r2 = r, sides = 4) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), D = B.clone().sub(A), L = D.length(); D.normalize();
    const U = Math.abs(D.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const R = new THREE.Vector3().crossVectors(D, U).normalize(); U.crossVectors(R, D);
    const flat = sides <= 4;
    for (let i = 0; i < sides; i++) {
      const t0 = ((i + 0.5) / sides) * Math.PI * 2, t1 = ((i + 1.5) / sides) * Math.PI * 2, tm = (t0 + t1) / 2;
      const P = (c: THREE.Vector3, t: number, k: number): V3 => [c.x + (R.x * Math.cos(t) + U.x * Math.sin(t)) * k, c.y + (R.y * Math.cos(t) + U.y * Math.sin(t)) * k, c.z + (R.z * Math.cos(t) + U.z * Math.sin(t)) * k];
      const N = (t: number): V3 => [R.x * Math.cos(t) + U.x * Math.sin(t), R.y * Math.cos(t) + U.y * Math.sin(t), R.z * Math.cos(t) + U.z * Math.sin(t)];
      const n0 = flat ? N(tm) : N(t0), n1 = flat ? N(tm) : N(t1);
      const i0 = this.v(P(A, t0, r), n0, 0, 0); this.v(P(A, t1, r), n1, 1, 0); this.v(P(B, t1, r2), n1, 1, L); this.v(P(B, t0, r2), n0, 0, L);
      this.tri(i0, i0 + 1, i0 + 2); this.tri(i0, i0 + 2, i0 + 3);
    }
  }
  // Solid of revolution around a vertical axis; prof is [radius, y] from bottom to top.
  lathe(x: number, z: number, prof: [number, number][], sides = 12, sx = 1, sz = 1, cols?: V3[], flat = false) {
    for (let j = 0; j + 1 < prof.length; j++) {
      const [r0, y0] = prof[j], [r1, y1] = prof[j + 1], dr = r1 - r0, dy = y1 - y0, L = Math.hypot(dr, dy) || 1, ny = -dr / L, nr = dy / L;
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2, b = ((i + 1) / sides) * Math.PI * 2, m = (a + b) / 2;
        const N = (t: number): V3 => (flat ? [Math.cos(m) * nr, ny, Math.sin(m) * nr] : [Math.cos(t) * nr, ny, Math.sin(t) * nr]);
        const c0 = cols?.[j], c1 = cols?.[j + 1] ?? c0;
        const k = this.v([x + Math.cos(a) * r0 * sx, y0, z + Math.sin(a) * r0 * sz], N(a), i, y0, c0);
        this.v([x + Math.cos(b) * r0 * sx, y0, z + Math.sin(b) * r0 * sz], N(b), i + 1, y0, c0);
        this.v([x + Math.cos(b) * r1 * sx, y1, z + Math.sin(b) * r1 * sz], N(b), i + 1, y1, c1);
        this.v([x + Math.cos(a) * r1 * sx, y1, z + Math.sin(a) * r1 * sz], N(a), i, y1, c1);
        this.tri(k, k + 1, k + 2); this.tri(k, k + 2, k + 3);
      }
    }
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colr, 3));
    g.setAttribute('aux', new THREE.Float32BufferAttribute(this.aux, 4));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    return g;
  }
}

// The playfield's outline (rounded octagon) in metres, walked once round. Same numbers as the physics field.
export interface OutlinePoint { x: number; z: number; nx: number; nz: number; s: number }   // n points back into play, s = metres along
export interface Dims { plain: boolean; hx: number; hz: number; h: number; R: number; rf: number; rc: number; gw: number; gh: number; gd: number; gr: number; ix: number; iz: number; vx: number; vz: number; corner: number }
export function dims(a: ArenaShape): Dims {
  const k = 0.01, R = a.rCorner * k, hx = a.hx * k, hz = a.hy * k, corner = a.corner * k, ic = corner - R * Math.SQRT2, ix = hx - R, iz = hz - R;
  return { plain: !!a.plain, hx, hz, h: a.h * k, R, rf: a.rFloor * k, rc: a.rCeil * k, gw: a.goalW * k, gh: a.goalH * k, gd: a.goalD * k, gr: a.goalR * k, ix, iz, vz: ic - ix, vx: ic - iz, corner };
}
export function outline(d: Dims, step: number, arcSteps: number, endBreaks: number[] = []): OutlinePoint[] {
  // arc centres in walking order starting on the +x side, angle measured from +x towards +z
  const c: [number, number, number][] = [
    [d.ix, d.vz, 0], [d.vx, d.iz, 45], [-d.vx, d.iz, 90], [-d.ix, d.vz, 135], [-d.ix, -d.vz, 180], [-d.vx, -d.iz, 225], [d.vx, -d.iz, 270], [d.ix, -d.vz, 315]];
  const out: OutlinePoint[] = []; let s = 0;
  const add = (x: number, z: number, nx: number, nz: number) => {
    const l = out[out.length - 1]; if (l) { const q = Math.hypot(x - l.x, z - l.z); if (q < 1e-5) return; s += q; }
    out.push({ x, z, nx, nz, s });
  };
  for (let i = 0; i < 8; i++) {
    const [cx, cz, a0] = c[i];
    for (let j = 0; j <= arcSteps; j++) {
      const a = ((a0 + (45 * j) / arcSteps) * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
      add(cx + ca * d.R, cz + sa * d.R, -ca, -sa);
    }
    const p = out[out.length - 1], q = c[(i + 1) % 8], a1 = ((a0 + 45) * Math.PI) / 180, ca = Math.cos(a1), sa = Math.sin(a1);
    const ex = q[0] + ca * d.R, ez = q[1] + sa * d.R, L = Math.hypot(ex - p.x, ez - p.z), ts: number[] = [];
    const isEnd = i === 1 || i === 5;
    const k = Math.max(1, Math.round(L / step)); for (let j = 1; j <= k; j++) ts.push(j / k);
    if (isEnd) for (const b of endBreaks) for (const bx of [b, -b]) { const t = (bx - p.x) / (ex - p.x); if (t > 0 && t < 1) ts.push(t); }
    ts.sort((a, b) => a - b);
    const px = p.x, pz = p.z;
    let last = 0; for (const t of ts) { if (t - last < 1e-4) continue; last = t; add(lerp(px, ex, t), lerp(pz, ez, t), -ca, -sa); }
  }
  return out;   // last point equals the first one, with s = full length
}

// Tileable noise picture: r fine grain, g soft blotches, b streaks/scratches, a cell noise. Mipmapped, so it never shimmers.
let noiseTex: THREE.DataTexture | null = null;
export function noiseTexture(): THREE.DataTexture {
  if (noiseTex) return noiseTex;
  const N = 256, r = rng(7), data = new Uint8Array(N * N * 4);
  const grid = (n: number) => { const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = r(); return g; };
  const samp = (g: Float32Array, n: number, u: number, v: number) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, a = fx * fx * (3 - 2 * fx), b = fy * fy * (3 - 2 * fy);
    const G = (p: number, q: number) => g[(((q % n) + n) % n) * n + (((p % n) + n) % n)];
    return lerp(lerp(G(i, j), G(i + 1, j), a), lerp(G(i, j + 1), G(i + 1, j + 1), a), b);
  };
  const g4 = grid(4), g8 = grid(8), g16 = grid(16), g32 = grid(32), g64 = grid(64), g128 = grid(128);
  const scr = new Float32Array(N * N);
  for (let k = 0; k < 90; k++) {        // long curved scratches
    let x = r() * N, y = r() * N, a = r() * 6.28; const da = (r() - 0.5) * 0.03, len = 60 + r() * 160, w = 0.25 + r() * 0.75;
    for (let i = 0; i < len; i++) { const f = Math.sin((i / len) * 3.14) * w, q = ((Math.round(y) & 255) * N + (Math.round(x) & 255)); scr[q] = Math.max(scr[q], f); x += Math.cos(a); y += Math.sin(a); a += da; }
  }
  const pts: [number, number][] = []; for (let i = 0; i < 48; i++) pts.push([r() * N, r() * N]);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N, q = j * N + i;
    const bl = samp(g4, 4, u, v) * 0.45 + samp(g8, 8, u, v) * 0.3 + samp(g16, 16, u, v) * 0.17 + samp(g32, 32, u, v) * 0.08;
    const fi = samp(g64, 64, u, v) * 0.35 + samp(g128, 128, u, v) * 0.3 + r() * 0.35;
    let d1 = 1e9, d2 = 1e9;
    for (const p of pts) { let dx = Math.abs(p[0] - i), dy = Math.abs(p[1] - j); if (dx > 128) dx = N - dx; if (dy > 128) dy = N - dy; const d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    data[q * 4] = fi * 255; data[q * 4 + 1] = clamp01((bl - 0.5) * 1.7 + 0.5) * 255; data[q * 4 + 2] = scr[q] * 255; data[q * 4 + 3] = clamp01((Math.sqrt(d2) - Math.sqrt(d1)) / 14) * 255;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return (noiseTex = t);
}

export const NOISE_GLSL = /* glsl */`
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm2(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*n2(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.7; a*=.5; } return s; }
float fbm3(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }
`;
