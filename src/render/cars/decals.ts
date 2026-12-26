// Decals are worked out for every pixel from its place on the car, not from a picture wrapped round it. So they fit every body and never stretch.
// L runs from tail to nose, Q runs from the sill up the side and over the roof to the middle: both carry on without a break over the shoulder of the car.
// The flat tail and nose get their own pair, chosen so that it meets the top exactly at the edge. H runs round the car at one height.
import * as THREE from 'three';
export const DECAL_IDS = ['none', 'racing', 'checks', 'waves', 'number', 'stars', 'splat', 'camo', 'flames', 'lightning', 'circuit'];
export const DECAL_GLSL = /* glsl */ `
  uniform int uDecal; uniform vec3 uTrim; uniform vec4 uEnds; uniform vec4 uSpot; uniform vec3 uSpot2; uniform sampler2D uNumber; uniform float uOwn;
  varying vec3 vObj; varying vec3 vObN;
  float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float h3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float star5(vec2 p, float r) { const vec2 k1 = vec2(0.809017, -0.587785), k2 = vec2(-0.809017, -0.587785); p.x = abs(p.x); p -= 2.0 * max(dot(k1, p), 0.0) * k1; p -= 2.0 * max(dot(k2, p), 0.0) * k2; p.x = abs(p.x); p.y -= r; vec2 ba = 0.48 * vec2(0.587785, 0.809017) - vec2(0, 1); float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r); return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y); }
  // x = how much trim colour, y = how much darker the paint gets, z = glow
  vec3 decal(vec2 marks) {
    vec3 N = normalize(vObN); float x = abs(vObj.x), y = vObj.y, f = -vObj.z, w = max(0.12, length(fwidth(vObj)) * 0.6);
    bool back = N.z > 0.7, front = N.z < -0.7, flat_ = back || front, up = !flat_ && N.y > 0.6; float under = smoothstep(-0.55, -0.35, N.y), d = -1.0;
    float L = back ? uEnds.x + y - uEnds.y : front ? uEnds.z + uEnds.w - y : f, Q = back ? uEnds.y - x : front ? uEnds.w - x : y - x, H = back ? uEnds.x - uSpot.w + x : front ? uEnds.z + uSpot.w - x : f;
    #define EDGE(v) smoothstep(-w, w, v)
    if (uDecal == 1) {
      if (abs(N.x) > 0.75) return vec3(0.0); d = max(4.6 - abs(x - 8.6), 0.8 - abs(x - 16.2));
    } else if (uDecal == 2) {
      float s = 7.0, r = (y - uSpot2.z) / s; if (up && x < 14.0) { vec2 c = vec2(f, x) / s; if (c.y > 2.0) return vec3(0.0); vec2 g = abs(fract(c) - 0.5); float k = mod(floor(c.x) + floor(c.y), 2.0); d = min(0.5 - max(g.x, g.y), 1.0) * s; return vec3(k < 0.5 ? smoothstep(0.0, w, d) : 0.0, 0.0, 0.0); }
      if (up) return vec3(0.0); vec2 c = vec2(H / s, r); if (abs(r) > 1.0) { d = 0.55 - abs(abs(r) * s - s - 1.5); return vec3(EDGE(d) * under, 0.0, 0.0); }
      vec2 g = abs(fract(c) - 0.5); d = (0.5 - max(g.x, g.y)) * s; return vec3(mod(floor(c.x) + floor(c.y), 2.0) < 0.5 ? smoothstep(0.0, w, d) * under : 0.0, 0.0, 0.0);
    } else if (uDecal == 3) {
      float a = abs(sin(H * 0.115 + 0.6)), b = abs(sin(H * 0.115 + 1.25)), t = uSpot2.z - 5.0; d = max(t + 7.0 * a * a * 0.8 - y, 0.9 - abs(y - (t + 4.6 + 6.0 * b * b)));
      
    } else if (uDecal == 4) {
      vec2 c; float R;
      if (abs(N.x) > 0.45 && uSpot.z > 0.0) { c = vec2(f - uSpot.x, y - uSpot.y) * vec2(vObj.x > 0.0 ? 1.0 : -1.0, 1.0); R = uSpot.z; } else if (N.y > 0.45) { c = vec2(vObj.x, f - uSpot2.x); R = uSpot2.y; } else return vec3(0.0);
      if (R <= 0.0) return vec3(0.0); float r = length(c); if (r > R + 2.5) return vec3(0.0); float ink = texture2D(uNumber, clamp(c / (R * 2.0) + 0.5, 0.0, 1.0)).r;
      float disc = EDGE(R - r), ring = EDGE(0.7 - abs(r - R - 1.5)); return vec3(max(disc, ring), smoothstep(0.35, 0.65, ink) * disc, 0.0);
    } else if (uDecal == 5) {
      vec2 p = vec2(L, Q) / 15.0; p.x += 0.5 * mod(floor(p.y), 2.0); vec2 i = floor(p), g = (fract(p) - 0.5) * 15.0; float a = h1(i + 7.0); if (a < 0.18) return vec3(0.0); float r = 3.0 + 3.4 * h1(i + 31.0); vec2 o = (vec2(h1(i + 3.0), h1(i + 5.0)) - 0.5) * (14.0 - 2.0 * r); g -= o;
      float t = a * 6.28; g = mat2(cos(t), sin(t), -sin(t), cos(t)) * g; d = -star5(g, r);
    } else if (uDecal == 6) {
      vec3 p = vObj + 1.6 * vec3(vn(vObj * 0.22), vn(vObj * 0.22 + 9.0), vn(vObj * 0.22 + 17.0)) * 2.0; d = -9.0;
      for (int s = 0; s < 2; s++) { float c = s == 0 ? 21.0 : 8.0; vec3 q = p / c + float(s) * 3.7, b = floor(q - 0.5); for (int k = 0; k < 8; k++) { vec3 i = b + vec3(k & 1, (k >> 1) & 1, k >> 2), h = h33(i + 11.0); float r = s == 0 ? 0.17 + 0.5 * h.x * h.y : 0.36 * h.x * h.x; vec3 o = i + 0.5 + (h.zxy - 0.5) * 0.45; vec3 v = q - o; float m = length(v); if (s == 0 && m < 0.75) r *= 0.62 + 1.25 * pow(vn(v / max(m, 0.01) * 3.4 + i * 1.7), 2.0); float e = (r - m) * c; d = s == 0 ? max(d, e) + 0.35 * exp(-abs(d - e)) : max(d, e); } }
      d -= 0.3;
    } else if (uDecal == 7) {
      vec3 p = vObj * vec3(0.075, 0.095, 0.06); float a = vn(p + 3.0) + 0.3 * vn(p * 2.6 + 8.0), b = vn(p + 21.0) + 0.3 * vn(p * 2.6 + 40.0), e = fwidth(a) * 0.8 + 0.002, g = fwidth(b) * 0.8 + 0.002; return vec3(smoothstep(-e, e, a - 0.79), smoothstep(-g, g, b - 0.68) * 0.75, 0.0);
    } else if (uDecal == 8) {
      if (front) return vec3(0.0); float q = Q / 12.0, i = floor(q), l = uEnds.z - 13.0, core = -9.0; d = -60.0;
      for (int k = -1; k <= 1; k++) { float j = i + float(k), n = 34.0 + 46.0 * h1(vec2(j, 4.0)), u = (l - L) / n, c = abs((q - j - 0.5) * 12.0 + 4.2 * sin(u * 5.0 + j * 2.0) * clamp(u, 0.0, 1.0)), t = pow(clamp(1.0 - u, 0.0, 1.0), 0.8); d = max(d, u < 0.0 ? 7.0 : u < 1.0 ? 6.6 * t - c : -9.0); float v = (u - 0.1) / 0.55; core = max(core, v > 0.0 && v < 1.0 ? 2.9 * sqrt(1.0 - v) * min(1.0, v * 5.0) - c : -9.0); }
      return vec3(EDGE(d) * (1.0 - EDGE(core)) * under, 0.0, 0.0);
    } else if (uDecal == 9) {
      float P = 33.0, a = (Q + 4.0) / P, j = floor(a), s = L + 41.0 * h1(vec2(j, 2.0)), bolt = fract(s / 84.0), u = fract(s / 28.0), z = u < 0.7 ? u / 0.7 : (1.0 - u) / 0.3, m = u < 0.7 ? 0.76 : 1.8, r = bolt < 0.86 ? 6.6 * pow(bolt / 0.86, 0.7) : 0.0; float c = (fract(a) - 0.5) * P - (z - 0.5) * 15.0; d = r <= 0.0 ? -1.0 : (r - abs(c)) / sqrt(1.0 + m * m);
    } else if (uDecal == 10) {
      vec2 p = vec2(L, Q) / 11.0, i = floor(p), g = fract(p) - 0.5; float a = h1(i + 2.0), t; vec2 v = abs(g);
      if (a < 0.46) t = v.y; else if (a < 0.5) t = v.x; else if (a < 0.61) t = abs(abs(g.x + g.y) - 0.5) * 0.7071; else if (a < 0.72) t = abs(abs(g.x - g.y) - 0.5) * 0.7071; else if (a < 0.9) t = 1.0; else t = min(v.x, v.y);
      d = 0.07 - t; float r = length(g); if (a >= 0.9) d = r > 0.13 ? max(d, 0.24 - r) : r - 0.12; if (a >= 0.72 && a < 0.9) d = -1.0; d *= 11.0; float k = EDGE(d) * under; return vec3(k, (1.0 - k) * 0.3, k * 0.55);
    }
    return vec3(EDGE(d) * under, 0.0, 0.0);
  }`;
// The number of the race roundel, shared by every car that wears it.
const cache = new Map<number, THREE.CanvasTexture>();
export function numberTexture(n: number): THREE.CanvasTexture {
  let t = cache.get(n); if (t) return t; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = "900 96px Anybody, 'Arial Black', sans-serif";
  const s = String(n), m = x.measureText(s), k = Math.min(1, 92 / m.width); x.translate(64, 64); x.scale(k, 1); x.fillText(s, 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; cache.set(n, t); return t;
}
