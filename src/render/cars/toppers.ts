// Little things that stand on the roof. Every topper is one mesh with painted corners, so it costs one draw call.
// Built in game units with the foot at zero and the front towards -z. `move`: 1 = turns round the upright axis, above 1 = waves in the wind.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Quality } from '../../game/types';
type V3 = [number, number, number];
class Kit {
  parts: THREE.BufferGeometry[] = []; constructor(private n: number) {}
  add(g: THREE.BufferGeometry, col: string, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], move = 0, size: V3 = [1, 1, 1], shine = 0.34, metal = 0) {
    const q = g.index ? g.toNonIndexed() : g, c = new THREE.Color(col), n = q.attributes.position.count, C = new Float32Array(n * 3), F = new Float32Array(n * 3);
    q.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...size)));
    for (let i = 0; i < n; i++) { C.set([c.r, c.g, c.b], i * 3); F.set([move, shine, metal], i * 3); } q.setAttribute('color', new THREE.BufferAttribute(C, 3)); q.setAttribute('aFx', new THREE.BufferAttribute(F, 3)); q.deleteAttribute('uv'); this.parts.push(q); return this;
  }
  // round shape from a side line of [radius, height]
  lathe(p: [number, number][], col: string, at?: V3, rot?: V3, move?: number, size?: V3, shine?: number, metal?: number) { return this.add(new THREE.LatheGeometry(p.map((q) => new THREE.Vector2(q[0], q[1])), this.n), col, at, rot, move, size, shine, metal); }
  ball(r: number, col: string, at: V3, size?: V3, move?: number, rot?: V3, shine?: number, metal?: number) { const n = r < 1 ? 6 : r < 3 ? Math.min(12, this.n) : this.n; return this.add(new THREE.SphereGeometry(r, n, Math.ceil(n * 0.6)), col, at, rot, move, size, shine, metal); }
  rod(r: number, h: number, col: string, at: V3, rot?: V3, move?: number, shine?: number, metal?: number) { return this.add(new THREE.CylinderGeometry(r, r, h, Math.max(8, this.n / 2)), col, at, rot, move, undefined, shine, metal); }
  slab(p: [number, number][], depth: number, col: string, at?: V3, rot?: V3, move?: number, round = 0.6) { const g = new THREE.ExtrudeGeometry(new THREE.Shape(p.map((q) => new THREE.Vector2(q[0], q[1]))), { depth, bevelEnabled: round > 0, bevelSize: round, bevelThickness: round, bevelSegments: 2, curveSegments: 6 }); g.translate(0, 0, -depth / 2); return this.add(g, col, at, rot, move); }
  // a rubber foot that also hides the gap on a curved roof
  foot(r = 6.5, col = '#15171b') { return this.lathe([[0, -3], [r + 0.8, -3], [r + 0.8, 0.5], [r, 1.5], [0, 1.6]], col, undefined, undefined, 0, undefined, 0.6); }
}
interface Paints { team: string; trim: string }
const BUILD: Record<string, (k: Kit, p: Paints) => void> = {
  cone(k) {
    k.slab([[-8.5, -8.5], [8.5, -8.5], [8.5, 8.5], [-8.5, 8.5]], 1.4, '#ff5a0a', [0, 0.4, 0], [-Math.PI / 2, 0, 0], 0, 1);
    const o = '#ff5a0a', w = '#f6f8fa'; k.lathe([[6.6, 1], [5.2, 6.5]], o).lathe([[5.3, 6.4], [3.95, 11.6]], w).lathe([[4, 11.5], [2.9, 15.6]], o).lathe([[3, 15.5], [2.35, 18.2]], w).lathe([[2.4, 18.1], [1.5, 21.4], [0.9, 22], [0, 22]], o);
  },
  flag(k, p) { k.foot(4.5); k.rod(0.8, 26, '#e9eef3', [0, 13, 0], undefined, 0, 0.2, 0.8).ball(1.7, '#f0b429', [0, 26.5, 0], undefined, 0, undefined, 0.25, 0.8); const g = new THREE.BoxGeometry(0.7, 10.5, 17, 1, 1, 14); k.add(g, p.team, [0, 19.6, 9], undefined, 2); k.add(new THREE.BoxGeometry(0.95, 2.6, 17, 1, 1, 14), p.trim, [0, 19.6, 9], undefined, 2); },
  party(k, p) {
    k.lathe([[7.4, -1.5], [7.6, 0.8], [6.8, 1.4]], '#ffd12b').lathe([[6.9, 0], [0.5, 21]], p.trim); const dots = ['#ff3d94', '#22b14c', '#ffc814', '#43b7ff'];
    for (let i = 0; i < 15; i++) { const y = 3 + (i % 5) * 3.1, r = 6.9 - (y / 21) * 6.4, a = i * 2.4; k.ball(1.25, dots[i % 4], [Math.cos(a) * r, y, Math.sin(a) * r]); }
    for (let i = 0; i < 9; i++) { const a = i * 2.4, b = (i / 9) * 2 - 1, q = Math.sqrt(1 - b * b); k.ball(1.7, i & 1 ? '#ff3d94' : '#ffd12b', [Math.cos(a) * q * 1.5, 21.6 + b * 1.5, Math.sin(a) * q * 1.5]); }
  },
  duck(k) {
    const y = '#ffcc12'; k.ball(8, y, [0, 5.2, 1], [0.92, 0.78, 1.12]).ball(4, y, [0, 8.6, 9], [0.8, 0.7, 1], 0, [0.6, 0, 0]).ball(5.7, y, [0, 14.6, -4]);
    for (const s of [-1, 1]) { k.ball(4.2, '#ffb800', [s * 6.6, 6.4, 2.2], [0.42, 0.72, 1.25], 0, [0.25, 0, 0]); k.ball(1.15, '#101216', [s * 2.7, 16.2, -8.3], undefined, 0, undefined, 0.1).ball(0.42, '#ffffff', [s * 2.5, 16.8, -9.2]); }
    k.ball(2.7, '#ff6a00', [0, 13.6, -9.6], [1.05, 0.38, 1.15]).ball(2.2, '#e85200', [0, 12.9, -9.1], [0.95, 0.35, 1]);
  },
  propeller(k, p) {
    const cols = [p.team, '#f4f7fa', '#ffc814', '#f4f7fa']; for (let i = 0; i < 8; i++) k.add(new THREE.SphereGeometry(8.6, 5, 10, (i / 8) * Math.PI * 2, Math.PI / 4, 0, Math.PI / 2), i & 1 ? '#f4f7fa' : cols[i % 4], [0, 0.6, 0], undefined, 0, [1, 0.92, 1], 0.5);
    k.lathe([[8.4, -2.5], [8.9, 0], [8.7, 1.4], [8.4, 1.4]], p.team, undefined, undefined, 0, undefined, 0.5); k.add(new THREE.CylinderGeometry(7.4, 7.4, 0.9, 20, 1, false, 0, Math.PI), p.team, [0, 0.3, -5.2], [0, Math.PI / 2, 0], 0, [1, 1, 1]);
    k.rod(0.8, 5, '#d5dbe2', [0, 10.4, 0], undefined, 0, 0.2, 0.9).ball(1.7, '#e0162b', [0, 13.4, 0], undefined, 1); for (const s of [-1, 1]) k.ball(5.6, s > 0 ? '#e0162b' : '#ffc814', [s * 6.2, 13, 0], [1, 0.11, 0.34], 1, [s * 0.35, 0, 0]);
  },
  fin(k) { k.foot(6, '#3d5268'); const up: [number, number][] = [[-9, -2], [-7.5, 3], [-4, 10], [1, 16], [6.5, 20], [8, 19.6], [6.2, 14], [6, 8], [8, 2], [9.5, -2]]; k.slab(up, 1.6, '#5a7590', [0, 0, 0], [0, -Math.PI / 2, 0], 0, 1.2); for (let i = 0; i < 3; i++) k.slab([[-3.4 + i * 2.6, 2.4], [-2.6 + i * 2.6, 2.4], [-1.6 + i * 2.6, 6.2], [-2.4 + i * 2.6, 6.2]], 3.9, '#2f4256', [0, 0, 0], [0, -Math.PI / 2, 0], 0, 0.15); },
  cactus(k) {
    k.lathe([[0, -2], [5, -2], [6.3, 5.4], [7, 5.4], [7, 7.6], [5.9, 7.6], [5.7, 6.8]], '#c8562c', undefined, undefined, 0, undefined, 0.6).lathe([[5.8, 6.7], [0, 7.2]], '#4a3020', undefined, undefined, 0, undefined, 0.9);
    const g = '#2fa04a', rib = '#77cf6d', post = (x: number, y: number, h: number, r: number) => { k.add(new THREE.CapsuleGeometry(r, h, 4, 10), g, [x, y + h / 2 + r * 0.4, 0]); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; k.add(new THREE.CapsuleGeometry(r * 0.13, h, 2, 5), rib, [x + Math.cos(a) * r * 0.96, y + h / 2 + r * 0.4, Math.sin(a) * r * 0.96]); } };
    post(0, 7, 11, 3.7); for (const [s, y, h] of [[1, 11.5, 4], [-1, 14, 3.4]]) { k.add(new THREE.CapsuleGeometry(1.9, 4, 4, 10), g, [s * 4.6, y, 0], [0, 0, Math.PI / 2]); post(s * 7, y - 0.8, h, 1.9); }
    for (let i = 0; i < 6; i++) { const a = i * 1.047; k.ball(1.35, '#ff5fa8', [Math.cos(a) * 1.7, 21.8, Math.sin(a) * 1.7], [1, 0.7, 1]); } k.ball(1.2, '#ffd12b', [0, 22.4, 0]);
  },
  pizza(k) {
    k.foot(4.6); k.rod(1, 5, '#8d959e', [0, 2.5, 0], undefined, 0, 0.3, 0.9); const lean: V3 = [0.3, 0, 0], at: V3 = [0, 3.5, 0];
    k.slab([[-9.4, 18], [9.4, 18], [0.7, 0.4], [-0.7, 0.4]], 1.6, '#eaa845', at, lean).slab([[-8.6, 16.6], [8.6, 16.6], [6.2, 11.4], [5.2, 8.6], [3.6, 8], [2.4, 4.2], [0.5, 1.4], [-0.5, 1.4], [-3, 6], [-4.2, 7], [-5.2, 10.4]], 2.8, '#ffd84a', at, lean);
    k.add(new THREE.CapsuleGeometry(2.3, 17.4, 5, 12), '#c97a2b', [0, 3.5 + 18.4 * Math.cos(0.3), 18.4 * Math.sin(0.3)], [0, 0, Math.PI / 2]);
    for (const [x, y] of [[-3.6, 13.4], [3.4, 12.4], [-0.3, 8.6], [0.6, 15]]) k.add(new THREE.CylinderGeometry(1.95, 1.95, 4.9, 14), '#c8231c', [x, 3.5 + y * Math.cos(0.3), y * Math.sin(0.3)], [Math.PI / 2 + 0.3, 0, 0]);
    for (const [x, y, r] of [[0.9, 11.2, 0.6], [-1.6, 15.6, -0.5], [5.4, 15.2, 0.9]]) k.ball(1.2, '#2f8f3a', [x, 3.5 + y * Math.cos(0.3), y * Math.sin(0.3)], [1.2, 0.45, 2.1], 0, [Math.PI / 2 + 0.3, r, 0]);
  },
  dish(k, p) {
    k.foot(5.5); k.rod(1.5, 8, '#8d959e', [0, 4.5, 0], undefined, 0, 0.3, 0.9).ball(2.5, '#3b424d', [0, 9, 0], undefined, 1);
    const tilt: V3 = [-0.95, 0, 0], at: V3 = [0, 11.2, -1.2], bowl = Array.from({ length: 9 }, (_, i): [number, number] => [(i / 8) * 9.6, (i / 8) ** 2 * 3.6]); k.lathe([...bowl, [9.6, 3.6], [9.9, 4.2], [9.3, 4.4], ...bowl.slice(0, 8).reverse().map((q): [number, number] => [q[0], q[1] + 0.9])], '#f0f4f8', at, tilt, 1).lathe([[9.4, 3.4], [10.2, 3.7], [10.1, 4.6], [9.3, 4.6]], p.team, at, tilt, 1);
    const c = Math.cos(0.95), s = Math.sin(0.95), out = (u: number): V3 => [0, at[1] + u * c, at[2] - u * s]; k.rod(0.55, 9, '#8d959e', out(5), tilt, 1, 0.3, 0.9).ball(1.9, '#e0162b', out(9.8), undefined, 1);
  },
  crown(k) {
    const n = 40, g = new THREE.CylinderGeometry(8.6, 7.6, 12, n, 1, true), o = new THREE.CylinderGeometry(7.6, 6.7, 12, n, 1, true); for (const q of [g, o]) { const a = q.attributes.position as THREE.BufferAttribute; for (let i = 0; i <= n; i++) { const u = (i / n) * 5 % 1, h = Math.abs(u - 0.5) * 2; a.setY(i, -1.6 + 7.6 * h ** 1.3); } q.computeVertexNormals(); }
    o.index!.array.reverse(); o.computeVertexNormals(); const gold = '#f5b01c'; k.add(g, gold, [0, 6, 0], undefined, 0, undefined, 0.22, 0.75).add(o, '#c98a10', [0, 6, 0], undefined, 0, undefined, 0.35, 0.6).lathe([[6.4, -2], [8, -2], [8.6, -0.6], [8.6, 1.8], [7.9, 2.4], [6.8, 2.4]], gold, undefined, undefined, 0, undefined, 0.2, 0.75).ball(6.9, '#a3122e', [0, 0.6, 0], [1, 0.95, 1], 0, undefined, 0.8);
    const gem = ['#e0162b', '#2a8cff', '#22b14c', '#8a3dff', '#ff7a1a']; for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, b = a + Math.PI / 5; k.ball(1.55, gold, [Math.sin(a) * 8.6, 12.9, Math.cos(a) * 8.6], undefined, 0, undefined, 0.2, 0.75).ball(1.6, gem[i], [Math.sin(a) * 8.3, 4.6, Math.cos(a) * 8.3], [1, 1.3, 1], 0, undefined, 0.08).ball(0.8, '#f4f7fa', [Math.sin(b) * 8.5, 0.7, Math.cos(b) * 8.5], undefined, 0, undefined, 0.1); }
  },
};
export const TOPPER_IDS = Object.keys(BUILD);
// How each one moves: turn = turns a second standing still, and per 1000 units of speed; spring = how loosely it stands.
export const TOPPER_MOVES: Record<string, { turn?: [number, number]; spring?: number }> = { propeller: { turn: [0.5, 5], spring: 0.25 }, dish: { turn: [0.12, 0] }, duck: { spring: 1 }, cactus: { spring: 0.7 }, party: { spring: 0.8 }, cone: { spring: 0.5 }, pizza: { spring: 0.6 }, flag: { spring: 0.6 } };
const cache = new Map<string, THREE.BufferGeometry>();
export function topperGeometry(id: string, team: string, trim: string, low: boolean): THREE.BufferGeometry | null {
  const f = BUILD[id]; if (!f) return null; const key = [id, team, trim, low].join(), got = cache.get(key); if (got) return got;
  const k = new Kit(low ? 12 : 22); f(k, { team, trim }); const g = mergeVertices(mergeGeometries(k.parts)!, 1e-3); g.scale(0.01, 0.01, 0.01); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.12, 0), 0.32); cache.set(key, g); return g;
}
export type TopperMaterial = THREE.MeshStandardMaterial & { u: { uTurn: { value: number }; uWind: { value: number } } };
export function topperMaterial(q: Quality): TopperMaterial {
  const coat = q === 'high' || q === 'ultra', m = (coat ? new THREE.MeshPhysicalMaterial({ clearcoat: 0.6, clearcoatRoughness: 0.1 }) : new THREE.MeshStandardMaterial()) as unknown as TopperMaterial; m.vertexColors = true; m.side = THREE.DoubleSide; const u = (m.u = { uTurn: { value: 0 }, uWind: { value: 0 } });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFx; varying vec2 vFx; uniform float uTurn; uniform float uWind;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal; vFx = aFx.yz; float tc = cos(uTurn), ts = sin(uTurn); bool turns = aFx.x > 0.5 && aFx.x < 1.5; if (turns) objectNormal.xz = mat2(tc, ts, -ts, tc) * objectNormal.xz; float wz = max(0.0, position.z - 0.005); if (aFx.x > 1.5) objectNormal.z -= objectNormal.x * cos(position.z * 38.0 - uWind) * min(1.0, wz * 12.0) * 0.7;')
      .replace('#include <begin_vertex>', 'vec3 transformed = position; if (turns) transformed.xz = mat2(tc, ts, -ts, tc) * transformed.xz; if (aFx.x > 1.5) transformed.x += sin(position.z * 38.0 - uWind) * wz * 0.16;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFx;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFx.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFx.y;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.12;');
  };
  m.customProgramCacheKey = () => 'topper' + coat; return m;
}
