// Loads the baked car bodies (bake/bake.ts) and unpacks them into geometry shared by every car with that body.
import * as THREE from 'three';
import type { BodyMeta } from './mats';
import { uvOf } from './panels';
const FILES = import.meta.glob('./data/*.bin', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
export interface BodyData { meta: BodyMeta; hi: THREE.BufferGeometry; lo: THREE.BufferGeometry }
const ready = new Map<string, BodyData>(), wait = new Map<string, Promise<BodyData>>();
export const bodyIds = () => Object.keys(FILES).map(f => f.slice(7, -4));
export const bodyNow = (id: string) => ready.get(id);
export function loadBody(id: string): Promise<BodyData> {
  const url = FILES[`./data/${id}.bin`]; if (!url) return loadBody('kicker');
  let p = wait.get(id); if (p) return p;
  p = fetch(url).then(r => { if (!r.ok) throw new Error('car ' + id); return r.arrayBuffer(); }).then(b => { const d = unpack(b); ready.set(id, d); return d; });
  p.catch(() => wait.delete(id)); wait.set(id, p); return p;
}
export const preloadBodies = (ids: string[] = bodyIds()) => Promise.all(ids.map(loadBody)).then(() => {});
function unpack(b: ArrayBuffer): BodyData {
  const hl = new DataView(b).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, hl))) as BodyMeta; let at = 4 + hl; const g: THREE.BufferGeometry[] = [];
  for (const { nv, nt } of meta.lods) {
    const p = new Int16Array(b, at, nv * 4); at += nv * 8; const o = new Int16Array(b, at, nv * 2); at += nv * 4; const ix = new Uint16Array(b, at, nt * 3); at += Math.ceil(nt * 3 / 2) * 4;
    const P = new Float32Array(nv * 6), N = new Int16Array(nv * 8), D = new Uint8Array(nv * 8), T = new Float32Array(nv * 4), I = new Uint16Array(nt * 6), w = { u: 0, v: 0 };
    for (let i = 0; i < nv; i++) for (let s = 0; s < 2; s++) {
      const j = i + s * nv, m = s ? -1 : 1, x = p[i * 4] / 256, y = p[i * 4 + 1] / 256, f = p[i * 4 + 2] / 256, k = p[i * 4 + 3] & 0xffff;
      P[j * 3] = x * m * 0.01; P[j * 3 + 1] = y * 0.01; P[j * 3 + 2] = -f * 0.01;
      let u = o[i * 2] / 32767, v = o[i * 2 + 1] / 32767; const z = 1 - Math.abs(u) - Math.abs(v); if (z < 0) { const a = (1 - Math.abs(v)) * (u < 0 ? -1 : 1), c = (1 - Math.abs(u)) * (v < 0 ? -1 : 1); u = a; v = c; }
      const l = Math.hypot(u, v, z) / 32767; N[j * 4] = u * m / l; N[j * 4 + 1] = v / l; N[j * 4 + 2] = -z / l;
      D[j * 4] = k & 15; D[j * 4 + 1] = k >> 8; uvOf((k >> 4) & 3, s ? -Math.max(x, 1e-4) : x, y, f, w); T[j * 2] = w.u; T[j * 2 + 1] = w.v;
    }
    for (let i = 0; i < nt * 3; i += 3) { I[i] = ix[i]; I[i + 1] = ix[i + 2]; I[i + 2] = ix[i + 1]; const j = nt * 3 + i; I[j] = ix[i] + nv; I[j + 1] = ix[i + 1] + nv; I[j + 2] = ix[i + 2] + nv; }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); q.setAttribute('aData', new THREE.BufferAttribute(D, 4)); q.setAttribute('uv', new THREE.BufferAttribute(T, 2)); q.setIndex(new THREE.BufferAttribute(I, 1));
    q.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.12, -0.13), 0.95); g.push(q);
  }
  return { meta, hi: g[0], lo: g[1] ?? g[0] };
}
