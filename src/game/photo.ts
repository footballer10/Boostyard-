import type { Settings } from './settings';
import type { Frame } from './types';
import { ChaseCam } from '../render/camera';
import type { View } from '../render/view';
import type { Arena } from '../sim/arena';
import { padAxes } from '../input/pad';
// Photo mode: a frozen moment and a camera that flies around it. The filters are plain colour sums, so the live preview
// (an SVG filter) and the saved picture (done on the pixels) are the same in every browser.
export type FilterId = 'none' | 'warm' | 'cold' | 'mono' | 'vivid';
export const FILTERS: { id: FilterId; name: string; m: number[] }[] = [      // rows: red, green, blue; last number is added (0..1)
  { id: 'none', name: 'None', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] },
  { id: 'warm', name: 'Warm', m: [1.1, 0.06, 0, 0.02, 0.02, 1.0, 0, 0.005, 0, 0.04, 0.78, 0] },
  { id: 'cold', name: 'Cold', m: [0.82, 0.04, 0, 0, 0, 0.98, 0.04, 0.005, 0, 0.06, 1.12, 0.03] },
  { id: 'mono', name: 'Black and white', m: [0.36, 0.72, 0.1, -0.06, 0.36, 0.72, 0.1, -0.06, 0.36, 0.72, 0.1, -0.06] },
  { id: 'vivid', name: 'Vivid', m: [1.42, -0.27, -0.06, -0.03, -0.14, 1.29, -0.06, -0.03, -0.14, -0.27, 1.5, -0.03] },
];
export const svgMatrix = (m: number[]) => `${m[0]} ${m[1]} ${m[2]} 0 ${m[3]} ${m[4]} ${m[5]} ${m[6]} 0 ${m[7]} ${m[8]} ${m[9]} ${m[10]} 0 ${m[11]} 0 0 0 1 0`;
export function applyFilter(d: Uint8ClampedArray, m: number[]) {
  const a = m[3] * 255, b = m[7] * 255, c = m[11] * 255;
  for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], q = d[i + 2]; d[i] = r * m[0] + g * m[1] + q * m[2] + a; d[i + 1] = r * m[4] + g * m[5] + q * m[6] + b; d[i + 2] = r * m[8] + g * m[9] + q * m[10] + c; }
}
export type PhotoSize = 'hd' | 'double';
// Picture size in pixels. 'double' follows the window, twice as sharp, kept within what every graphics chip can draw.
export function photoPixels(size: PhotoSize, w: number, h: number): [number, number] { if (size === 'hd') return [1920, 1080]; const k = Math.min(2, 3840 / w, 2400 / h); return [Math.round(w * k), Math.round(h * k)]; }
// The part of the window that ends up in the picture, 0..1 of the window's width and height.
export function photoBox(size: PhotoSize, w: number, h: number): { w: number; h: number } { if (size === 'double') return { w: 1, h: 1 }; const a = w / h, p = 16 / 9; return a > p ? { w: p / a, h: 1 } : { w: 1, h: a / p }; }

const KEYS = /^(Arrow(Up|Down|Left|Right)|Key[WASDQEZX])$/;
export class PhotoCam {
  fov = 75; private x: number; private y: number; private z: number; private yaw: number; private pitch: number; private held = new Map<string, number>(); private cam: ChaseCam;
  private down = (e: KeyboardEvent) => { if (!KEYS.test(e.code) || e.metaKey || e.ctrlKey) return; if (!this.held.has(e.code)) this.held.set(e.code, 0); };
  private up = (e: KeyboardEvent) => { this.held.delete(e.code); }; private clear = () => this.held.clear();
  private old: { p: number[]; q: number[]; fov: number };
  constructor(private view: View, settings: Settings, private arena: Arena, private frame: Frame) {
    const c = view.camera; this.old = { p: c.position.toArray(), q: c.quaternion.toArray() as number[], fov: c.fov };
    // start exactly where the game was looking
    const d = c.getWorldDirection(c.position.clone()); this.x = -c.position.x * 100; this.y = -c.position.z * 100; this.z = c.position.y * 100;
    this.yaw = Math.atan2(-d.z, -d.x); this.pitch = Math.max(-1.45, Math.min(1.45, Math.asin(Math.max(-1, Math.min(1, d.y)))));
    this.fov = Math.max(20, Math.min(115, (2 * Math.atan(Math.tan((c.fov * Math.PI) / 360) * Math.max(1.2, c.aspect)) * 180) / Math.PI));
    this.cam = new ChaseCam(c, { ...settings.camera, shake: 0 }, arena);
    addEventListener('keydown', this.down); addEventListener('keyup', this.up); addEventListener('blur', this.clear);
  }
  // Moves and points the camera. The key gets faster the longer it is held, so small steps stay small.
  step(dt: number) {
    let fast = 0; for (const [k, t] of this.held) { this.held.set(k, t + dt); if (/Key[WASDQE]/.test(k)) fast = Math.max(fast, t); }
    const h = (k: string) => (this.held.has(k) ? 1 : 0), p = padAxes(), F = h('KeyW') - h('KeyS') - p.ly, R = h('KeyD') - h('KeyA') + p.lx, U = h('KeyE') - h('KeyQ') + p.up, Z = h('KeyZ') - h('KeyX') + p.zoom;
    const v = (350 + 2000 * Math.min(1, fast / 1.4) + (p.lx || p.ly || p.up ? 900 : 0)) * dt, r = 1.15 * dt * (this.fov / 75);
    this.yaw += (h('ArrowRight') - h('ArrowLeft') + p.rx) * r; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch + (h('ArrowUp') - h('ArrowDown') - p.ry) * r)); this.fov = Math.max(20, Math.min(115, this.fov - Z * 45 * dt));
    const cx = Math.cos(this.yaw), sx = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    this.x += (cx * cp * F - sx * R) * v; this.y += (sx * cp * F + cx * R) * v; this.z += (sp * F + U) * v;
    const A = this.arena; for (let i = 0; i < 3; i++) { const d = A.dist(this.x, this.y, this.z); if (d < 30) { this.x += A.nx * (30 - d); this.y += A.ny * (30 - d); this.z += A.nz * (30 - d); } }
    this.cam.look(this.x, this.y, this.z, this.x + cx * cp * 100, this.y + sx * cp * 100, this.z + sp * 100, this.fov, dt);
  }
  // Draws the moment once at the wanted size and returns it as a flat picture.
  shoot(size: PhotoSize, filter: FilterId): HTMLCanvasElement {
    const cv = this.view.canvas, [w, h] = photoPixels(size, cv.clientWidth, cv.clientHeight), box = photoBox(size, cv.clientWidth, cv.clientHeight);
    const out = document.createElement('canvas'); out.width = w; out.height = h; const g = out.getContext('2d')!;
    this.view.still(this.frame, w, h, box.h, () => g.drawImage(cv, 0, 0, w, h));
    if (filter !== 'none') { const d = g.getImageData(0, 0, w, h); applyFilter(d.data, FILTERS.find((f) => f.id === filter)!.m); g.putImageData(d, 0, 0); }
    return out;
  }
  close() {
    removeEventListener('keydown', this.down); removeEventListener('keyup', this.up); removeEventListener('blur', this.clear);
    const c = this.view.camera; c.position.fromArray(this.old.p); c.quaternion.fromArray(this.old.q as [number, number, number, number]); c.fov = this.old.fov; c.updateProjectionMatrix();
  }
}
