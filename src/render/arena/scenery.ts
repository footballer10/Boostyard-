import * as THREE from 'three';
import type { Theme } from './themes.ts';
import { COMMON_GLSL, dirOf, type Shared, type Shell } from './shell.ts';
import { norm, type Glow } from './stands.ts';
import { garden, reef, volcano } from './places.ts';
import { gates } from './gates.ts';
import { Geo, clamp01, col, lerp, mix3, mul3, rng, smooth, type V3 } from './util.ts';

export interface Scenery { solid: Geo; extra: THREE.Object3D[]; glows: Glow[]; windows: [string, string, string]; cap: string; tick?: (t: number) => void }
const TAU = Math.PI * 2;
export const polar = (azDeg: number, r: number): [number, number] => { const a = (azDeg * Math.PI) / 180; return [Math.sin(a) * r, -Math.cos(a) * r]; };

// small value noise for shapes built on the processor
const H = (x: number, y: number) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export function vn(x: number, y: number) { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return lerp(lerp(H(i, j), H(i + 1, j), u), lerp(H(i, j + 1), H(i + 1, j + 1), u), v); }
export function fbm(x: number, y: number, o = 5) { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * vn(x, y); [x, y] = [1.6 * x + 1.2 * y + 3.1, -1.2 * x + 1.6 * y + 7.7]; a *= 0.5; } return s; }
export function ridge(x: number, y: number, o = 5) { let a = 0.5, s = 0, w = 1; for (let i = 0; i < o; i++) { const n = (1 - Math.abs(vn(x, y) * 2 - 1)) ** 2 * w; s += a * n; w = clamp01(n * 1.6); [x, y] = [1.6 * x + 1.2 * y + 3.1, -1.2 * x + 1.6 * y + 7.7]; a *= 0.5; } return s; }

// Ground ring made of a polar grid. Rings are spaced further apart with distance.
export function terrain(g: Geo, r0: number, r1: number, nA: number, nR: number, h: (x: number, z: number, r: number) => number, c: (x: number, z: number, y: number, ny: number) => V3) {
  const e = 2.5, base = g.n;
  for (let j = 0; j <= nR; j++) { const r = r0 * (r1 / r0) ** (j / nR);
    for (let i = 0; i <= nA; i++) { const a = (i / nA) * TAU, x = Math.sin(a) * r, z = -Math.cos(a) * r, y = h(x, z, r); const n = norm([h(x - e, z, Math.hypot(x - e, z)) - h(x + e, z, Math.hypot(x + e, z)), 2 * e, h(x, z - e, Math.hypot(x, z - e)) - h(x, z + e, Math.hypot(x, z + e))]); g.v([x, y, z], n, 0, 0, c(x, z, y, n[1])); } }
  for (let j = 0; j < nR; j++) for (let i = 0; i < nA; i++) { const a = base + j * (nA + 1) + i; g.tri(a, a + 1, a + nA + 2); g.tri(a, a + nA + 2, a + nA + 1); }
}
export function plinth(g: Geo, sh: Shell, y0: number, c: V3, line: V3) {
  g.kind = [0, 0, 0, 0]; const rx = sh.d.hx + 46, rz = sh.d.hz + 40; g.color = c; const sides = 40;
  for (let i = 0; i < sides; i++) { const a = (i / sides) * TAU, b = ((i + 1) / sides) * TAU, f = (t: number, k: number, y: number): V3 => [Math.cos(t) * rx * k, y, Math.sin(t) * rz * k], n = (t: number): V3 => norm([Math.cos(t) / rx, 0.1 / rx, Math.sin(t) / rz]);
    const p = g.v(f(a, 1, -0.6), [0, 1, 0]); g.v(f(b, 1, -0.6), [0, 1, 0]); g.v([0, -0.6, 0], [0, 1, 0]); g.tri(p, p + 1, p + 2);
    const m: V3 = n((a + b) / 2), q = g.v(f(a, 1, -0.6), m); g.v(f(b, 1, -0.6), m); g.v(f(b, 1.05, y0), m, 0, 0, mul3(c, 0.4)); g.v(f(a, 1.05, y0), m, 0, 0, mul3(c, 0.4)); g.tri(q, q + 1, q + 2); g.tri(q, q + 2, q + 3);
    g.kind = [2, 1.6, 0, 0]; g.color = line; g.beam(f(a, 1.003, -0.4), f(b, 1.003, -0.4), 0.25); g.kind = [0, 0, 0, 0]; g.color = c; }
}
function tower(g: Geo, r: () => number, glows: Glow[], x: number, z: number, y0: number, w: number, dd: number, h: number, yaw: number, c: V3, lit: number, neon?: V3[]) {
  const seed = r() * 9, ws = 3 + r() * 1.6; const kind = (): void => { g.kind = [1, lit, seed, ws]; }; g.color = c; kind();
  const style = Math.floor(r() * 6), tot = h - y0;
  const foot = 0.55, cs = Math.cos(yaw), sn = Math.sin(yaw);
  let topY = h, tw = w;
  if (style <= 1) { const k = 0.5 + r() * 0.2; g.box(x, y0, z, w, tot * k, dd, yaw, 1, foot); g.box(x, y0 + tot * k, z, w * 0.76, tot * (0.85 - k), dd * 0.76, yaw, 1, 0.9); g.box(x, y0 + tot * 0.85, z, w * 0.5, tot * 0.15, dd * 0.5, yaw, 1, 0.9); tw = w * 0.5; }
  else if (style === 2) { g.box(x, y0, z, w, tot * 0.88, dd, yaw, 1, foot); g.kind = [0, 0, 0, 0]; g.color = mul3(c, 0.8); g.box(x, y0 + tot * 0.88, z, w, tot * 0.12, dd, yaw, 0.02, 1); tw = 0.1; }
  else if (style === 3) { g.box(x, y0, z, w, tot, dd, yaw, 0.72, foot); tw = w * 0.7; }
  else if (style === 4) { g.lathe(x, z, [[w * 0.55, y0], [w * 0.55, h - w * 0.5], [w * 0.5, h - w * 0.2], [w * 0.28, h + w * 0.05], [0, h + w * 0.12]], 14, 1, 1, [mul3(c, foot), c, c, c, c]); topY = h + w * 0.1; tw = 0.2; }
  else { g.box(x, y0, z, w, tot, dd, yaw, 1, foot); g.kind = [0, 0, 0, 0]; g.color = mul3(c, 0.7); g.box(x + w * 0.12, h, z, w * 0.5, 3 + r() * 3, dd * 0.4, yaw); }
  if (r() < 0.45) { g.kind = [0, 0, 0, 0]; g.color = mul3(c, 0.6); const sp = 6 + r() * 16; g.beam([x, topY - 1, z], [x, topY + sp, z], 0.45, 0.12); g.kind = [2, 3, 1.4 + r(), r() * 6]; g.color = [1, 0.12, 0.08]; g.box(x, topY + sp, z, 0.9, 0.9, 0.9); }
  if (neon) { const nc = neon[Math.floor(r() * neon.length)], nc2 = neon[Math.floor(r() * neon.length)];
    if (style !== 4 && r() < 0.75) { g.kind = [2, 1.7, 0, 0]; g.color = nc; const e = style === 3 ? 0.72 : style <= 1 ? 1 : 1, hh = style <= 1 ? y0 + tot * 0.5 : style === 2 ? y0 + tot * 0.88 : h; for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const P = (k: number): [number, number] => { const lx = (sx * w * k) / 2, lz = (sz * dd * k) / 2; return [x + lx * cs + lz * sn, z - lx * sn + lz * cs]; }; const a = P(1.01), b = P(e * 1.01); if (r() < 0.7) g.beam([a[0], y0 + 6, a[1]], [b[0], hh, b[1]], 0.28); } }
    if (r() < 0.62) { // sign facing the stadium
      const L = Math.hypot(x, z), fx = -x / L, fz = -z / L, off = Math.max(w, dd) * 0.72 + 0.6, sxr: V3 = [-fz, 0, fx], vert = r() < 0.6, sw = vert ? 4 + r() * 3 : 11 + r() * 8, shh = vert ? 16 + r() * 16 : 5 + r() * 4, cy = lerp(18, Math.max(24, h * 0.8), r()), cx = x + fx * off, cz = z + fz * off;
      const Q = (u: number, v: number, o = 0): V3 => [cx + sxr[0] * u + fx * o, cy + v, cz + sxr[2] * u + fz * o]; const nn: V3 = [fx, 0, fz];
      g.kind = [0, 0, 0, 0]; g.color = [0.01, 0.01, 0.03]; g.quad(Q(-sw / 2, -shh / 2), Q(sw / 2, -shh / 2), Q(sw / 2, shh / 2), Q(-sw / 2, shh / 2), nn);
      g.kind = [2, 2, 0, 0]; g.color = nc2; const t = 0.28; for (const [a, b] of [[Q(-sw / 2, -shh / 2, 0.3), Q(sw / 2, -shh / 2, 0.3)], [Q(-sw / 2, shh / 2, 0.3), Q(sw / 2, shh / 2, 0.3)], [Q(-sw / 2, -shh / 2, 0.3), Q(-sw / 2, shh / 2, 0.3)], [Q(sw / 2, -shh / 2, 0.3), Q(sw / 2, shh / 2, 0.3)]] as [V3, V3][]) g.beam(a, b, t);
      const n = Math.max(2, Math.round((vert ? shh : sw) / (vert ? sw : shh))), cell = Math.min(sw, shh) * 0.62; g.kind = [2, 1.8, r() < 0.25 ? 3 + r() * 4 : 0, r() * 6]; g.color = r() < 0.5 ? nc : [1, 1, 1];
      for (let i = 0; i < n; i++) { const o = ((i + 0.5) / n - 0.5) * (vert ? shh : sw) * 0.94, ux = vert ? 0 : o, vy = vert ? o : 0; for (let k = 0; k < 4; k++) { const u0 = (r() - 0.5) * cell * 0.6, v0 = (k / 3 - 0.5) * cell * 0.8, l = cell * (0.3 + r() * 0.5); if (r() < 0.6) { const a = Q(ux + u0 - l / 2, vy + v0, 0.35), b = Q(ux + u0 + l / 2, vy + v0, 0.35); g.beam(a, b, 0.2); } else { g.beam(Q(ux + u0, vy + v0 - l * 0.4, 0.35), Q(ux + u0, vy + v0 + l * 0.4, 0.35), 0.2); } } }
      glows.push({ p: Q(0, 0, 1), size: Math.max(sw, shh) * 2.1, c: mul3(nc2, 0.10) });
    } }
}
const discGeo = (r0: number, r1: number, y: number, n = 64) => { const p: number[] = [], ix: number[] = []; for (let i = 0; i <= n; i++) { const a = (i / n) * TAU; p.push(Math.cos(a) * r0, y, Math.sin(a) * r0, Math.cos(a) * r1, y, Math.sin(a) * r1); if (i < n) { const b = i * 2; ix.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; };
function water(shared: Shared, y: number, deep: string, shallow: string): THREE.Mesh {
  const m = new THREE.ShaderMaterial({ uniforms: { ...shared, uD: { value: new THREE.Vector3(...col(deep)) }, uS2: { value: new THREE.Vector3(...col(shallow)) } }, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vW; void main(){ vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `${COMMON_GLSL} uniform sampler2D uNoise; uniform samplerCube uSky; uniform vec3 uD,uS2,uHaze,uHazeSun; varying vec3 vW; void main(){ vec3 V=normalize(cameraPosition-vW); float d=length(vW.xz); vec2 p=vW.xz; float a=texture2D(uNoise,p*.006+uTime*.004).g-.5, b=texture2D(uNoise,p.yx*.021-uTime*.009).g-.5, c2=texture2D(uNoise,p*.0021+.3).g-.5; vec3 N=normalize(vec3((a+b)*.30,1.,(a-b+c2)*.30)); vec3 R=reflect(-V,N); R.y=abs(R.y)+.01; vec3 sk=textureLod(uSky,normalize(R),2.).rgb; sk=sk*sk*2.; float F=.06+.94*pow(1.-max(dot(N,V),0.),4.); vec3 c=mix(mix(uD,uS2,.5+a),sk,F*.85); float gl=pow(max(dot(normalize(R),uSun),0.),90.); c+=uSunCol*gl*2.2; vec3 dir=normalize(vW-cameraPosition); float ts=pow(max(dot(normalize(dir.xz),normalize(uSun.xz))*.5+.5,0.),6.); c=mix(c,mix(uHaze,uHazeSun,ts),smoothstep(250.,1500.,d)*.9); gl_FragColor=vec4(c,1.); }` });
  const me = new THREE.Mesh(discGeo(60, 1700, y), m); me.name = 'water'; return me;
}
// Falling or drifting specks that stay outside the glass, so play is never obscured.
export function weather(shared: Shared, sh: Shell, n: number, kind: 0 | 1 | 2 | 3 | 4 | 5, c: V3): THREE.Mesh {
  const r = rng(5), g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = r();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('ia', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const vel = kind === 0 ? 'vec3(-5.,-46.,3.)' : kind === 1 ? 'vec3(1.6,-2.6,.9)' : kind === 3 ? 'vec3(.2,3.6,.1)' : kind === 4 ? 'vec3(2.6,-1.5,1.4)' : kind === 5 ? 'vec3(1.8,-3.4,1.1)' : 'vec3(2.2,.25,1.2)';
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...shared, uC: { value: new THREE.Vector3(...c) } }, defines: { KIND: kind }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: kind === 4 ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor,
    vertexShader: `uniform float uTime; uniform vec4 uDim; uniform vec3 uC; attribute vec4 ia; varying vec2 u; varying vec3 vC; void main(){ u=position.xy; vec3 bx=vec3(uDim.x*2.+110.,64.,uDim.y*2.+110.); vec3 v=${vel}*(.8+.4*ia.w); vec3 p=mod(ia.xyz*bx+v*uTime,bx)-bx*vec3(.5,0.,.5);
      #if KIND!=0
      p.xz+=vec2(sin(uTime*.7+ia.w*40.),cos(uTime*.6+ia.x*30.))*1.2;
      #endif
      vec4 q=viewMatrix*vec4(p,1.); float d=-q.z;
      #if KIND==4
      { float z=max(.11*(.7+.6*ia.w),d*.0016), a=uTime*(1.+ia.w*2.)+ia.x*40., f=.35+.65*abs(sin(uTime*(1.3+ia.y)+ia.z*30.)); vec2 e=position.xy*vec2(1.,.6*f)*z; q.xy+=vec2(e.x*cos(a)-e.y*sin(a),e.x*sin(a)+e.y*cos(a)); vC=uC*(.75+.35*ia.w)*(.8+.3*f); }
      #elif KIND==5
      { float fl=.55+.45*sin(uTime*(3.+ia.w*6.)+ia.x*50.); q.xy+=position.xy*max(.055*(.6+ia.w),d*.0013); vC=uC*fl*fl*(.4+1.4*ia.w*ia.w); }
      #elif KIND==0
      vec3 a=mat3(viewMatrix)*normalize(v); vec2 s=normalize(vec2(-a.y,a.x)); q.xyz+=a*position.y*1.1; q.xy+=s*position.x*max(.018,d*.0009); vC=uC*.55;
      #else
      float sz=${kind === 1 ? '.075' : kind === 3 ? '.16' : '.05'}*(.6+ia.w); q.xy+=position.xy*max(sz,d*.0014); vC=uC*(.5+.5*ia.w);
      #endif
      bool ins=abs(p.x)<uDim.x+2.5&&abs(p.z)<uDim.y+2.5&&p.y<uDim.z+.5; gl_Position=ins?vec4(2.,2.,2.,1.):projectionMatrix*q; }`,
    fragmentShader: `varying vec2 u; varying vec3 vC; void main(){ ${kind === 0 ? 'float a=(1.-u.x*u.x)*(1.-u.y*u.y);' : kind === 3 ? 'float r=length(u); float a=smoothstep(1.,.85,r)*(.12+.9*smoothstep(.45,.9,r))+1.2*smoothstep(.3,.0,length(u-vec2(-.35,.4)));' : kind === 4 ? 'float a=smoothstep(1.,.8,length(u));' : 'float a=clamp(1.-dot(u,u),0.,1.);'} gl_FragColor=vec4(vC*a,a); }` }));
  m.frustumCulled = false; m.renderOrder = 4; m.name = 'weather'; return m;
}
function balloon(g: Geo, x: number, y: number, z: number, R: number, a: V3, b: V3) {
  const n = 16, pr: [number, number][] = []; for (let i = 0; i <= 10; i++) { const t = i / 10, an = lerp(-1.05, 1.5708, t); pr.push([Math.max(0, Math.cos(an) * R * (t < 0.35 ? lerp(0.5, 1, t / 0.35) : 1)), y + Math.sin(an) * R * 1.12]); }
  g.kind = [0, 0, 0, 0]; const s = g.n; g.lathe(x, z, pr, n); // stripes
  for (let i = s; i < g.n; i++) { const seg = Math.floor((i - s) / 4) % n; const c = seg % 4 < 2 ? a : b; g.colr[i * 3] = c[0]; g.colr[i * 3 + 1] = c[1]; g.colr[i * 3 + 2] = c[2]; }
  g.color = [0.25, 0.14, 0.08]; g.box(x, y - R * 1.75, z, R * 0.34, R * 0.28, R * 0.34); for (const k of [-1, 1]) g.beam([x + k * R * 0.16, y - R * 1.48, z], [x + k * R * 0.3, y - R * 0.95, z], R * 0.012); g.kind = [2, 2.2, 0, 0]; g.color = [1, 0.6, 0.2]; g.box(x, y - R * 1.3, z, R * 0.09, R * 0.12, R * 0.09);
}
export function mover(g: Geo, mat: THREE.Material, name: string) { const m = new THREE.Mesh(g.build(), mat); m.name = name; m.frustumCulled = false; m.userData.moves = true; return m; }
export function blimp(c1: V3, c2: V3, lamp: V3): Geo {
  const g = new Geo(), n = 18, N = 14; const P = (i: number, j: number): V3 => { const t = i / N, x = (t - 0.5) * 34, r = 5.2 * Math.sqrt(Math.max(0, Math.sin(Math.PI * t ** 0.8))), a = (j / n) * TAU; return [x, Math.sin(a) * r, Math.cos(a) * r]; };
  for (let i = 0; i < N; i++) for (let j = 0; j < n; j++) { g.color = i === 3 || i === 4 ? c2 : c1; const q = [P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j)], k = g.n; for (const p of q) g.v(p, norm([(p[0] / 17) * 0.45, p[1] / 5, p[2] / 5])); g.tri(k, k + 1, k + 2); g.tri(k, k + 2, k + 3); }
  g.color = c2; for (const a of [0, 1, 2, 3]) { const y = Math.cos((a * Math.PI) / 2), z = Math.sin((a * Math.PI) / 2); g.beam([12, y * 3, z * 3], [16.5, y * 7, z * 7], 1.6, 0.9); } g.color = mul3(c1, 0.4); g.box(-1, -7, 0, 7, 2, 2.2); g.kind = [2, 2.4, 0, 0]; g.color = lamp; for (const s of [1, -1]) g.quad([-9, -1.6, s * 5.35], [7, -1.6, s * 5.35], [7, 1.6, s * 5.35], [-9, 1.6, s * 5.35], [0, 0, s]); g.kind = [2, 4, 2, 0]; g.color = [1, 0.1, 0.1]; g.box(-1, -7.5, 0, 0.6, 0.5, 0.6); return g;
}

export function buildScenery(t: Theme, sh: Shell, shared: Shared, dense: number, moverMat: (defines?: Record<string, number>) => THREE.Material): Scenery {
  const g = new Geo(), r = rng(t.id.length * 101 + 3), glows: Glow[] = [], extra: THREE.Object3D[] = []; let windows: [string, string, string] = ['#ffd08a', '#ffe8c0', '#9fd8ff'], cap = '#ffffff', tick: Scenery['tick'];
  const city = (rings: [number, number, number, number, number][], y0: number, pal: V3[], lit: number, keep: (az: number, r: number) => number, neon?: V3[]) => {
    for (const [r0, r1, n, h0, h1] of rings) for (let i = 0; i < n; i++) { const az = ((i + r() * 0.8) / n) * 360, R = lerp(r0, r1, r()), k = keep(az, R); if (k <= 0) continue; const [x, z] = polar(az, R); if (Math.abs(x) < sh.d.hx + 62 && Math.abs(z) < sh.d.hz + 60) continue;
      const sc = R / 300, w = (13 + r() * 13) * (0.75 + 0.4 * sc), cl = vn(az * 0.06, R * 0.01), h = lerp(h0, h1, r() ** 1.7 * 0.55 + cl * 0.45) * k; tower(g, r, glows, x, z, y0, w, w * (0.7 + r() * 0.5), h, Math.atan2(x, z) + (r() - 0.5) * 0.5, mul3(pal[Math.floor(r() * pal.length)], 0.8 + r() * 0.35), lit * (0.5 + r()), neon); }
  };
  if (t.id === 'sunset') {
    const W = -34; extra.push(water(shared, W, '#1c2a5c', '#3a4f94')); plinth(g, sh, W, col('#6a5478'), col('#ffc080'));
    const pal = ['#d08a78', '#b8708a', '#7d68a8', '#dca088', '#5f6cae', '#a05c80', '#e6b898'].map(col);
    const toSun = (az: number) => Math.abs(((az - t.sunAz + 540) % 360) - 180);
    city([[165, 245, 46, 30, 92], [280, 420, 84, 44, 150], [500, 760, 120, 60, 215]], W, pal, 0.36, (az, R) => { const s = toSun(az); return R < 260 ? (s < 26 ? 0 : 1) : R < 450 ? (s < 19 ? 0 : 1) : s < 10 ? 0.3 : 1; });
    // quays the towers stand on
    g.kind = [0, 0, 0, 0]; for (const [R, w, gap] of [[212, 100, 40], [360, 170, 26], [640, 280, 9]]) for (let a = gap; a < 360 - gap; a += 6) { const [x, z] = polar(t.sunAz + a + 3, R); g.color = col('#4a3f6a'); g.box(x, W - 1, z, (R * TAU * 6) / 360 + 2, 3 + (a % 4) * 0.4, w, Math.atan2(x, z)); }
    // suspension bridge towards the sun
    { const c = col('#c8503c'), dk = mul3(c, 0.7), B0 = polar(t.sunAz - 25, 520), B1 = polar(t.sunAz + 24, 430), P = (u: number, y: number, o = 0): V3 => { const dx = B1[0] - B0[0], dz = B1[1] - B0[1], L = Math.hypot(dx, dz); return [lerp(B0[0], B1[0], u) - (dz / L) * o, y, lerp(B0[1], B1[1], u) + (dx / L) * o]; };
      g.color = dk; g.beam(P(-0.25, 6), P(1.25, 6), 2.4); g.color = c; const T = [0.2, 0.8]; for (const u of T) { for (const o of [-7, 7]) g.beam(P(u, W, o), P(u, 84, o * 0.8), 3.2, 2.2); for (const y of [26, 50, 74]) g.beam(P(u, y, -7), P(u, y, 7), 1.7); }
      const cy = (u: number) => (u < 0.2 ? lerp(8, 82, (u + 0.25) / 0.45) : u > 0.8 ? lerp(82, 8, (u - 0.8) / 0.45) : 12 + 70 * ((u - 0.5) / 0.3) ** 2); for (const o of [-6, 6]) for (let i = 0; i < 36; i++) { const a = -0.25 + (i / 36) * 1.5, b = -0.25 + ((i + 1) / 36) * 1.5; g.beam(P(a, cy(a), o), P(b, cy(b), o), 0.7); if (o > 0) g.beam(P(a, 6, o), P(a, cy(a), o), 0.28); } g.kind = [2, 3, 0, 0]; g.color = [1, 0.75, 0.4]; for (const u of T) g.box(P(u, 0)[0], 86, P(u, 0)[2], 2.2, 2.2, 2.2); g.kind = [0, 0, 0, 0]; }
    // harbour cranes on the opposite side
    for (let i = 0; i < 5; i++) { const [x, z] = polar(t.sunAz + 172 + i * 13, 178 + (i % 2) * 16); g.color = col(i % 2 ? '#e0654a' : '#e8a03c'); for (const [a, b] of [[-6, -5], [6, -5], [-6, 5], [6, 5]]) g.beam([x + a, W, z + b], [x + a * 0.7, 30, z + b * 0.7], 0.9); const n = norm([-x, 0, -z]); g.beam([x - n[0] * 16, 31, z - n[2] * 16], [x + n[0] * 38, 34, z + n[2] * 38], 1.1); g.beam([x, 30, z], [x, 48, z], 0.9); g.beam([x, 48, z], [x + n[0] * 34, 34.5, z + n[2] * 34], 0.3); g.beam([x, 48, z], [x - n[0] * 15, 32, z - n[2] * 15], 0.3); g.kind = [2, 3, 1.3, i]; g.color = [1, 0.15, 0.1]; g.box(x, 48, z, 1.2, 1.2, 1.2); g.kind = [0, 0, 0, 0]; }
    // hills
    terrain(g, 900, 1500, 140, 5, (x, z, R) => W + Math.max(0, fbm(x * 0.004 + 9, z * 0.004, 5) * 330 - 60) * smooth(880, 1150, R) * (1 - smooth(1250, 1500, R)), (_x, _z, y) => mix3(col('#5a4a80'), col('#8a5a86'), clamp01(y / 130)));
    // sailing boats
    for (let i = 0; i < 14; i++) { const [x, z] = polar(t.sunAz + (r() - 0.5) * 70, 190 + r() * 200); g.color = [0.9, 0.85, 0.85]; g.box(x, W, z, 7, 1.4, 2.4, r() * 3); g.beam([x, W + 1, z], [x, W + 13, z], 0.12); const k = g.v([x, W + 13, z], [0, 0, 1], 0, 0, [1, 0.9, 0.8]); g.v([x, W + 2, z], [0, 0, 1], 0, 0, [1, 0.9, 0.8]); g.v([x + 5, W + 2, z], [0, 0, 1], 0, 0, [1, 0.9, 0.8]); g.idx.push(k, k + 1, k + 2, k, k + 2, k + 1); }
    const bl = mover(blimp([0.95, 0.9, 0.88], col('#ff5a3c'), [1, 0.8, 0.5]), moverMat(), 'blimp'); extra.push(bl); tick = (T) => { const a = T * 0.012 - 0.5; bl.position.set(Math.sin(a) * 165, 74 + Math.sin(T * 0.3) * 1.5, -Math.cos(a) * 165); bl.rotation.y = -a + Math.PI; };
  } else if (t.id === 'neon') {
    windows = ['#7fb8ff', '#ff9ae0', '#ffe0a0']; plinth(g, sh, -40, col('#15183a'), col('#ff2fc0'));
    const pal = ['#232a5e', '#2c2360', '#1c2f5c', '#341f58', '#1f2348'].map(col), neon = ['#ff2fb0', '#22e0ff', '#8a5cff', '#ff5a3c', '#3dffb0', '#ffd23c'].map(col);
    city([[128, 165, 30, 30, 78], [185, 260, 50, 46, 140], [300, 470, 80, 70, 250]], -40, pal, 0.5, () => 1, neon);
    g.kind = [0, 0, 0, 0]; g.color = col('#0c0e26'); g.box(0, -42, 0, 1400, 2, 1400);
    // sky bridges and a holo ring
    for (let i = 0; i < 7; i++) { const a = i * 51 + 12, A = polar(a, 150), B = polar(a + 21, 175), y = 26 + (i % 3) * 13; g.kind = [0, 0, 0, 0]; g.color = col('#2a2e62'); g.beam([A[0], y, A[1]], [B[0], y + 3, B[1]], 1.8); g.kind = [2, 2, 0, 0]; g.color = neon[i % 6]; g.beam([A[0], y + 2.2, A[1]], [B[0], y + 5.2, B[1]], 0.3); }
    // air traffic: beads of light running along looping lanes
    const n = 260, ig = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([i % 9, r(), r(), r()], i * 4);
    ig.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); ig.setIndex([0, 1, 2, 0, 2, 3]); ig.setAttribute('ia', new THREE.InstancedBufferAttribute(a, 4)); ig.instanceCount = n;
    const tr = new THREE.Mesh(ig, new THREE.ShaderMaterial({ uniforms: { ...shared }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'uniform float uTime; attribute vec4 ia; varying vec2 u; varying vec3 vC; void main(){ u=position.xy; float L=ia.x; float dr=mod(L,2.)<.5?1.:-1.; float a=ia.y*6.2832+dr*uTime*(.05+.012*L); float R=118.+L*15.+sin(a*3.+L)*7.; vec3 p=vec3(sin(a)*R*.95,36.+L*8.+sin(a*2.+L*2.)*8.+ia.z*1.6,-cos(a)*R*1.05); vec3 tn=vec3(cos(a),0.,sin(a))*dr; vec4 q=viewMatrix*vec4(p,1.); vec3 tv=mat3(viewMatrix)*tn; q.xyz+=tv*position.x*1.5; q.y+=position.y*.42; vC=(dr>0.?vec3(1.,.95,.8):vec3(1.,.12,.2))*(tv.z>0.?1.6:1.1); gl_Position=projectionMatrix*q; }', fragmentShader: 'varying vec2 u; varying vec3 vC; void main(){ float a=(1.-u.x*u.x)*(1.-u.y*u.y); gl_FragColor=vec4(vC*a*a*1.5,1.); }' })); tr.frustumCulled = false; tr.renderOrder = 4; tr.name = 'traffic'; extra.push(tr);
    extra.push(weather(shared, sh, Math.round(2600 * dense), 0, [0.55, 0.62, 1]));
    const bl = mover(blimp([0.1, 0.1, 0.22], col('#ff2fb0'), [0.3, 0.9, 1]), moverMat(), 'blimp'); extra.push(bl); tick = (T) => { const a = -T * 0.014 + 2.6; bl.position.set(Math.sin(a) * 112, 62 + Math.sin(T * 0.3) * 1.5, -Math.cos(a) * 122); bl.rotation.y = -a; };
  } else if (t.id === 'snow') {
    windows = ['#ffb860', '#ffd89a', '#ffb860']; const B = -14;
    const hgt = (x: number, z: number, R: number) => { const v = smooth(120, 420, R), m = ridge(x * 0.0040 + 5, z * 0.0040 + 2, 6); return B + fbm(x * 0.02, z * 0.02, 3) * 14 * smooth(90, 170, R) + v * (m * 330 - 40) * (0.55 + 0.75 * vn(x * 0.0026 + 1, z * 0.0026 + 4)); };
    g.kind = [4, 0.54, 1, 0]; terrain(g, 84, 1150, 230, 52, hgt, (x, z, y) => mix3(col('#2c4480'), col('#5272b0'), vn(x * 0.05, y * 0.12 + z * 0.05)));
    plinth(g, sh, B - 4, col('#5d7288'), col('#bfeaff'));
    g.kind = [4, 0.62, 0, 0]; let trees = 0; for (let i = 0; i < 2600 && trees < 620 * (0.5 + dense * 0.5); i++) { const az = r() * 360, R = 104 + r() ** 1.6 * 330, [x, z] = polar(az, R); if (Math.abs(x) < sh.d.hx + 50 && Math.abs(z) < sh.d.hz + 44) continue; if (vn(x * 0.02 + 40, z * 0.02) < 0.42) continue; const y = hgt(x, z, R); if (y > 120) continue; const h = 7 + r() * 11, c = mix3(col('#173c40'), col('#2a5f58'), r()); trees++; for (let k = 0; k < 3; k++) { const y0 = y + h * (0.10 + k * 0.27), w = h * (0.29 - k * 0.075); g.lathe(x, z, [[w, y0], [0, y0 + h * 0.42]], 6, 1, 1, [mul3(c, 0.55), mix3(c, [0.85, 0.93, 1], 0.55)], true); } }
    // lodges with warm windows
    for (let i = 0; i < 22; i++) { const az = i < 11 ? -34 + i * 7 : 148 + (i - 11) * 6.4, R = 122 + (i % 3) * 18, [x, z] = polar(az, R), y = hgt(x, z, R) - 1, yaw = Math.atan2(x, z), w = 10 + r() * 5, h = 7 + r() * 4; g.kind = [1, 0.85, i, 2.8]; g.color = col('#6a4230'); g.box(x, y, z, w, h, 8, yaw); g.kind = [4, 0.7, 0, 0]; g.color = col('#e8f2ff'); const cs = Math.cos(yaw), sn = Math.sin(yaw), P = (a: number, b: number, c: number): V3 => [x + a * cs + b * sn, y + c, z - a * sn + b * cs]; for (const s of [1, -1]) g.quad(P(-w * 0.62, s * 6, h - 1.4), P(w * 0.62, s * 6, h - 1.4), P(w * 0.62, 0, h + 5), P(-w * 0.62, 0, h + 5), norm([sn * s, 0.9, cs * s])); g.kind = [1, 0.7, i + 3, 2.4]; g.color = col('#6a4230'); for (const s of [1, -1]) { const k = g.v(P(s * w * 0.5, -4, h - 0.2), [cs * s, 0, -sn * s]); g.v(P(s * w * 0.5, 4, h - 0.2), [cs * s, 0, -sn * s]); g.v(P(s * w * 0.5, 0, h + 4.4), [cs * s, 0, -sn * s]); g.tri(k, k + 1, k + 2); } glows.push({ p: P(0, -5, h * 0.5), size: 13, c: [0.20, 0.10, 0.03] }); }
    // cable car
    for (const [a0, a1] of [[-60, -10], [130, 172]]) { const A = polar(a0, 150), Bb = polar(a1, 330), ya = 34, yb = 120; g.kind = [0, 0, 0, 0]; g.color = col('#2c3448'); for (const o of [-2, 2]) g.beam([A[0] + o, ya, A[1]], [Bb[0] + o, yb, Bb[1]], 0.16); for (let i = 0; i < 6; i++) { const u = (i + 0.5) / 6, x = lerp(A[0], Bb[0], u) + (i % 2 ? 2 : -2), z = lerp(A[1], Bb[1], u), y = lerp(ya, yb, u); g.kind = [0, 0, 0, 0]; g.color = i % 2 ? col('#e0443a') : col('#ffc23c'); g.box(x, y - 6, z, 4.6, 3.8, 3.4, 0.5); g.beam([x, y - 2.4, z], [x, y, z], 0.15); g.kind = [2, 1.6, 0, 0]; g.color = [1, 0.8, 0.45]; g.box(x, y - 4.9, z, 4.7, 1.4, 3.5, 0.5); } for (const u of [0.02, 0.4, 0.75]) { const x = lerp(A[0], Bb[0], u), z = lerp(A[1], Bb[1], u), y = lerp(ya, yb, u); g.kind = [0, 0, 0, 0]; g.color = col('#59647c'); g.beam([x, -20, z], [x, y + 1, z], 1.1, 0.6); g.beam([x - 3.4, y + 0.6, z], [x + 3.4, y + 0.6, z], 0.4); } }
    // northern lights: hanging curtains
    const ap: number[] = [], au: number[] = [], ai: number[] = []; for (let c = 0; c < 4; c++) { const N = 70, base = ap.length / 3, az0 = [150, 215, -20, 60][c], span = [105, 80, 95, 60][c], R0 = [560, 640, 720, 600][c]; for (let i = 0; i <= N; i++) { const u = i / N, az = az0 + (u - 0.5) * span, R = R0 + Math.sin(u * 9 + c * 2) * 80 + Math.sin(u * 23 + c) * 24, [x, z] = polar(az, R); for (const v of [0, 1]) { ap.push(x, 210 + c * 25 + Math.sin(u * 7 + c) * 28 + v * (230 + 60 * Math.sin(u * 5 + c * 3)), z); au.push(u * span * 0.1 + c * 7, v, u, c); } if (i < N) { const b = base + i * 2; ai.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); } } }
    const ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.Float32BufferAttribute(ap, 3)); ag.setAttribute('ua', new THREE.Float32BufferAttribute(au, 4)); ag.setIndex(ai);
    const am = new THREE.Mesh(ag, new THREE.ShaderMaterial({ uniforms: { ...shared }, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: 'attribute vec4 ua; varying vec4 a; void main(){ a=ua; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform sampler2D uNoise; uniform float uTime; varying vec4 a; void main(){ float r=texture2D(uNoise,vec2(a.x*.10+uTime*.0035,.3+a.w*.2)).g, s=texture2D(uNoise,vec2(a.x*.55-uTime*.006,.1+a.w*.3+a.y*.02)).r; float b=smoothstep(.28,.72,r)*(.35+s); float v=smoothstep(0.,.10,a.y)*pow(1.-a.y,1.7); vec3 c=mix(vec3(.08,1.,.52),mix(vec3(.12,.55,1.),vec3(.75,.18,.85),smoothstep(.45,.95,a.y)),smoothstep(.06,.5,a.y)); float e=smoothstep(0.,.15,a.z)*smoothstep(1.,.85,a.z); gl_FragColor=vec4(c*b*v*e*.85,1.); }' })); am.frustumCulled = false; am.renderOrder = 4; am.name = 'aurora'; extra.push(am);
    extra.push(weather(shared, sh, Math.round(3000 * dense), 1, [0.75, 0.85, 1]));
  } else if (t.id === 'canyon') {
    windows = ['#ffd08a', '#ffe8c0', '#ffd08a']; const B = -16;
    const hgt = (x: number, z: number, R: number) => B + (fbm(x * 0.012 + 3, z * 0.012, 4) - 0.35) * 26 * smooth(95, 220, R) + smooth(850, 1250, R) * fbm(x * 0.004, z * 0.004, 4) * 190;
    const sandA = col('#c4703c'), sandB = col('#e09a5a'); g.kind = [0, 0, 0, 0]; terrain(g, 84, 1500, 160, 30, hgt, (x, z) => mix3(sandA, sandB, vn(x * 0.03, z * 0.03) * 0.6 + vn(x * 0.11, z * 0.11) * 0.4)); plinth(g, sh, B - 5, col('#a8643f'), col('#ffd9a0'));
    const strata = ['#8a3a28', '#c05c34', '#a8482c', '#d8824a', '#b8542f', '#e0a066', '#9c4229', '#cf7440'].map(col);
    const mesa = (x: number, z: number, R: number, h: number, sd: number) => { g.kind = [10, 0, sd % 7, 0]; const n = 22, L = 11, rad = (a: number, l: number) => { const k = l / L, talus = k < 0.34 ? 1.42 - k * 1.15 : 1.03 - (k - 0.34) * 0.12; const gully = 0.80 + 0.42 * vn(a * 3.2 + sd * 7, sd * 3) + 0.10 * vn(a * 9 + sd, l * 0.5); return R * talus * gully * (l % 2 && k > 0.34 && k < 0.99 ? 0.955 : 1); };
      const P = (i: number, l: number): V3 => { const a = ((i % n) / n) * TAU, q = rad(a, l), k = l / L; return [x + Math.cos(a) * q * 1.25, B - 6 + (h + 6) * k ** (k < 0.34 ? 1.25 : 0.98) + (l === L ? vn(a * 2 + sd, 1) * h * 0.07 : 0), z + Math.sin(a) * q]; };
      for (let l = 0; l < L; l++) for (let i = 0; i < n; i++) { const a = P(i, l), b = P(i + 1, l), c = P(i + 1, l + 1), d = P(i, l + 1), nn = new THREE.Vector3().crossVectors(new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]), new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])).normalize(); const cc = mul3(strata[(l + Math.floor(sd)) % 8], 0.86 + 0.28 * H(i, l)); g.quad(a, b, c, d, [nn.x, nn.y, nn.z], 1, 1, l < 4 ? mix3(cc, sandA, 0.45) : cc, cc); }
      const c = g.v([x, B + h * 1.02, z], [0, 1, 0], 0, 0, sandB); let pv = -1; for (let i = 0; i <= n; i++) { const v = g.v(P(i, L), [0, 1, 0], 0, 0, mul3(sandB, 0.95)); if (pv >= 0) g.tri(c, pv, v); pv = v; } g.kind = [0, 0, 0, 0]; };
    const spots: [number, number, number, number][] = [[-16, 300, 46, 104], [12, 420, 60, 128], [-42, 380, 52, 92], [34, 330, 30, 116], [70, 300, 44, 82], [100, 380, 70, 120], [140, 290, 40, 98], [165, 380, 64, 124], [188, 270, 30, 108], [206, 380, 54, 96], [236, 330, 50, 112], [270, 300, 46, 88], [300, 400, 66, 130]];
    spots.forEach(([a, R, w, h], i) => { const [x, z] = polar(a, R); mesa(x, z, w, h, i * 1.7 + 0.3); }); for (let i = 0; i < 26; i++) { const [x, z] = polar(i * 13.8 + r() * 8, 560 + r() * 420); mesa(x, z, 40 + r() * 80, 80 + r() * 120, i + 20); }
    for (let i = 0; i < 12; i++) { const [x, z] = polar(i * 30 + r() * 20, 165 + r() * 70); mesa(x, z, 6 + r() * 7, 34 + r() * 34, i + 60); }
    // natural arch
    { const [x, z] = polar(-29, 235), c0 = col('#b8542f'); g.kind = [0, 0, 0, 0]; for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI, b = ((i + 1) / 14) * Math.PI, q = (k: number): V3 => [x - Math.cos(k) * 30, B - 4 + Math.sin(k) ** 0.8 * 62, z + Math.cos(k) * 9]; g.color = mul3(i % 2 ? c0 : col('#cf7440'), 0.95); g.beam(q(a), q(b), 9 - 3.6 * Math.sin(a), 9 - 3.6 * Math.sin(b), 7); } }
    // saguaros and boulders
    for (let i = 0; i < 90; i++) { const [x, z] = polar(r() * 360, 106 + r() * 130); if (Math.abs(x) < sh.d.hx + 50 && Math.abs(z) < sh.d.hz + 44) continue; const y = hgt(x, z, Math.hypot(x, z)); if (i % 3) { const h = 6 + r() * 7; g.color = mix3(col('#2f6a4a'), col('#4c8a55'), r()); g.lathe(x, z, [[0.7, y - 1], [0.8, y + h * 0.8], [0.5, y + h * 0.97], [0, y + h]], 7); for (const s of [1, -1]) if (r() < 0.8) { const k = 0.35 + r() * 0.25; g.beam([x, y + h * k, z], [x + s * 2.1, y + h * k + 0.4, z], 0.45, 0.45, 6); g.beam([x + s * 2.1, y + h * k, z], [x + s * 2.1, y + h * (k + 0.32), z], 0.48, 0.34, 6); } } else { g.color = mul3(strata[i % 8], 0.9); const s = 2 + r() * 4; g.lathe(x, z, [[s, y - 1], [s * 1.1, y + s * 0.5], [s * 0.7, y + s * 1.1], [0, y + s * 1.3]], 6, 1.2, 0.9, undefined, true); } }
    const bc = [['#ff5a4a', '#ffe2b0'], ['#1fa8a0', '#fff2dc'], ['#ffb52e', '#d8432e'], ['#6a4ad0', '#ffc4e0'], ['#2a8cff', '#ffffff'], ['#ff7ab0', '#ffe14d']]; ([[-22, 200, 62, 13], [18, 260, 88, 12], [48, 210, 70, 10], [158, 220, 66, 13], [200, 250, 92, 12], [182, 175, 54, 9], [-75, 230, 80, 12], [100, 240, 86, 13], [2, 360, 120, 13]] as const).forEach(([a, R, y, s], i) => { const [x, z] = polar(a, R), c = bc[i % 6]; balloon(g, x, y, z, s, col(c[0]), col(c[1])); });
    extra.push(weather(shared, sh, Math.round(900 * dense), 2, [0.9, 0.62, 0.32]));
  } else if (t.id !== 'orbital') { const p = (t.id === 'reef' ? reef : t.id === 'garden' ? garden : volcano)({ g, t, sh, shared, dense, moverMat, glows, extra, r }); windows = p.windows; tick = p.tick;
  } else {
    windows = ['#bff0ff', '#ffe2b0', '#8fdcff']; const hull = col('#8e9ab0'), dark = col('#38435a'), white = col('#d6dee8'), cy = col('#7ff0ff');
    plinth(g, sh, -14, col('#2c3650'), cy);
    // habitation ring round the stadium with windows and spokes
    const ring = (R: number, y: number, rad: number, n: number, c: V3, win: boolean, sq = 1) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; for (let k = 0; k < 8; k++) { const p = (k / 8) * TAU, q = ((k + 1) / 8) * TAU, P = (t0: number, f: number): V3 => [Math.sin(t0) * (R + Math.cos(f) * rad), y + Math.sin(f) * rad * sq, -Math.cos(t0) * (R + Math.cos(f) * rad)], m = (a + b) / 2, f = (p + q) / 2, nn: V3 = norm([Math.sin(m) * Math.cos(f), Math.sin(f) / sq, -Math.cos(m) * Math.cos(f)]); const L = ((b - a) * R); g.kind = win && (k === 3 || k === 4) ? [1, 0.7, 3 + k, 2.4] : [0, 0, 0, 0]; const s = i % 6 === 0 ? 0.55 : 1; g.quad(P(a, p), P(b, p), P(b, q), P(a, q), nn, L, rad * 0.8, mul3(c, s), mul3(c, s)); for (let z = 0; z < 4; z++) g.uv[g.uv.length - 8 + z * 2] += i * L; } } };
    ring(168, 26, 9, 72, hull, true, 0.8); ring(168, 36.5, 1.2, 72, cy, false); g.kind = [2, 1.8, 0, 0]; ring(330, 8, 13, 96, white, true, 0.7);
    for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU, b = ((i + 1) / 72) * TAU; g.kind = [2, 1.7, 0, 0]; g.color = cy; g.beam([Math.sin(a) * 159, 26, -Math.cos(a) * 159], [Math.sin(b) * 159, 26, -Math.cos(b) * 159], 0.3); }
    for (let i = 0; i < 8; i++) { const a = i * 45 + 22.5, A = polar(a, 96), Bb = polar(a, 162), C = polar(a, 320); g.kind = [0, 0, 0, 0]; g.color = dark; g.beam([A[0], 4, A[1]], [Bb[0], 24, Bb[1]], 2.2, 2.2, 8); g.color = hull; g.beam([Bb[0], 26, Bb[1]], [C[0], 9, C[1]], 1.8, 1.8, 6); for (let k = 0; k < 4; k++) { const u = (k + 1) / 5; g.color = white; const x = lerp(Bb[0], C[0], u), z = lerp(Bb[1], C[1], u), y = lerp(26, 9, u); g.lathe(x, z, [[3, y - 2], [3, y + 2]], 8); } }
    // docking towers with solar wings
    for (let i = 0; i < 8; i++) { const a = i * 45, [x, z] = polar(a, 178), h = 62 + (i % 3) * 14; g.kind = [1, 0.35, i, 3]; g.color = white; g.lathe(x, z, [[6, -30], [6, 30], [4.4, 34], [4.4, h - 8], [6.5, h - 5], [6.5, h], [2, h + 3], [0, h + 4]], 12); g.kind = [0, 0, 0, 0]; g.color = hull; g.beam([x, h, z], [x, h + 16, z], 0.5, 0.15); g.kind = [2, 4, 1.5, i]; g.color = [1, 0.2, 0.15]; g.box(x, h + 16, z, 1.1, 1.1, 1.1);
      const s: V3 = [Math.cos((a * Math.PI) / 180), 0, Math.sin((a * Math.PI) / 180)], fw = norm([-x, 0.7 * 178, -z]); for (const sg of [1, -1]) { g.kind = [0, 0, 0, 0]; g.color = hull; g.beam([x, h - 14, z], [x + s[0] * sg * 50, h - 14, z + s[2] * sg * 50], 0.6); for (let k = 0; k < 4; k++) { const u = 9 + k * 10.6, w = 9.4, hh = 7.4, c: V3 = [x + s[0] * sg * (u + w / 2), h - 14, z + s[2] * sg * (u + w / 2)], up = norm([x * 0.6, 178 * 0.8, z * 0.6]); for (let q = 0; q < 6; q++) { const u0 = -w / 2 + ((q % 3) * w) / 3, v0 = q < 3 ? -hh : 0.25, Q = (uu: number, vv: number): V3 => [c[0] + s[0] * uu + up[0] * vv, c[1] + up[1] * vv, c[2] + s[2] * uu + up[2] * vv]; for (const o of [1, -1]) g.quad(Q(u0, v0), Q(u0 + w / 3 - 0.25, v0), Q(u0 + w / 3 - 0.25, v0 + hh - 0.25), Q(u0, v0 + hh - 0.25), mul3(fw, o), 1, 1, o > 0 ? col('#17409c') : col('#8a7038'), o > 0 ? col('#3f86e8') : col('#c8a860')); } } } }
    // freighters
    for (let i = 0; i < 5; i++) { const [x, z] = polar([-30, 48, 118, 205, 290][i], 420 + i * 50), y = 80 + i * 26, yaw = i * 1.3; g.kind = [1, 0.4, i, 4]; g.color = i % 2 ? white : hull; g.box(x, y, z, 74, 11, 15, yaw); g.box(x + Math.cos(yaw) * 26, y + 11, z - Math.sin(yaw) * 26, 14, 9, 11, yaw); g.kind = [0, 0, 0, 0]; for (let k = -2; k < 2; k++) { g.color = col(['#e0653c', '#3c8ae0', '#e0b03c', '#58b08a'][k + 2]); g.box(x + Math.cos(yaw) * k * 13, y - 9, z - Math.sin(yaw) * k * 13, 11, 9, 13, yaw); } g.kind = [2, 5, 0, 0]; g.color = cy; const e: V3 = [x - Math.cos(yaw) * 38, y + 5, z + Math.sin(yaw) * 38]; g.box(e[0], e[1] - 3, e[2], 2, 6, 11, yaw); glows.push({ p: e, size: 60, c: [0.10, 0.30, 0.42] }); }
    const sg = new Geo(); sg.color = white; sg.lathe(0, 0, [[0, 0], [0, 0.01]], 3); sg.beam([-5, 0, 0], [3, 0, 0], 1.3, 1.1, 8); sg.beam([3, 0, 0], [6.4, -0.3, 0], 1.1, 0.2, 8); sg.color = col('#e0653c'); sg.beam([-4.5, 0, -4.6], [-1, 0, 0], 0.2, 0.7); sg.beam([-4.5, 0, 4.6], [-1, 0, 0], 0.2, 0.7); sg.beam([-4.6, 2.9, 0], [-2.6, 0.8, 0], 0.4, 0.6); sg.kind = [2, 6, 0, 0]; sg.color = [0.5, 0.9, 1]; sg.beam([-5.9, 0, 0], [-5, 0, 0], 0.5, 1, 8); const ss = mover(sg, moverMat(), 'shuttle'); extra.push(ss); tick = (T) => { const a = T * 0.05; ss.position.set(Math.sin(a) * 128, 58 + Math.sin(a * 2) * 9, -Math.cos(a) * 138); ss.rotation.y = -a; };
  }
  gates(g, t, sh.d, glows, shared);
  return { solid: g, extra, glows, windows, cap, tick };
}
export { dirOf };
