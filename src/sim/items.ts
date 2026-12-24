import type { Car } from './car';
import type { World } from './world';
// Power-up mode: every few seconds each car gets one item to use.
export type ItemId = 'magnet' | 'punch' | 'freeze' | 'hook' | 'shove' | 'turbo' | 'swap' | 'shield' | 'lift';
export const ITEMS: Record<ItemId, { name: string; blurb: string; time: number; range: number }> = {
  magnet: { name: 'Magnet', blurb: 'The ball sticks to you for a few seconds.', time: 4.5, range: 3200 },
  punch: { name: 'Big Punch', blurb: 'Fires the ball away from you, hard.', time: 0, range: 3000 },
  freeze: { name: 'Freeze', blurb: 'Stops the ball dead in place.', time: 2.6, range: 9000 },
  hook: { name: 'Hook', blurb: 'Pulls you straight to the ball.', time: 2, range: 5000 },
  shove: { name: 'Shove', blurb: 'Knocks the nearest opponent flying.', time: 0, range: 3500 },
  turbo: { name: 'Turbo', blurb: 'Endless boost and extra push.', time: 5, range: 1e9 },
  swap: { name: 'Swap', blurb: 'Trades places with the nearest opponent.', time: 0, range: 1e9 },
  shield: { name: 'Goal Shield', blurb: 'Closes your goal for a few seconds.', time: 5, range: 1e9 },
  lift: { name: 'Lift', blurb: 'Pops the ball up high.', time: 0, range: 4000 },
};
const ids = Object.keys(ITEMS) as ItemId[];
export const RECHARGE = 9;
export interface ItemState { has: (ItemId | '')[]; wait: number[]; held: boolean[]; act: (ItemId | '')[]; left: number[]; freeze: number; shield: [number, number] }
export const newItems = (): ItemState => ({ has: [], wait: [], held: [], act: [], left: [], freeze: 0, shield: [0, 0] });
export function canUse(w: World, i: number): boolean {
  const c = w.cars[i], id = w.items.has[i]; if (!id || c.demoed) return false;
  if (id === 'shove' || id === 'swap') return !!nearest(w, c, ITEMS[id].range);
  const b = w.ball; return ITEMS[id].range > 1e8 || (!w.ballGone && Math.hypot(b.px - c.px, b.py - c.py, b.pz - c.pz) < ITEMS[id].range);
}
function nearest(w: World, c: Car, r: number): Car | null { let o: Car | null = null; for (const q of w.cars) if (q.team !== c.team && !q.demoed) { const d = Math.hypot(q.px - c.px, q.py - c.py, q.pz - c.pz); if (d < r) { r = d; o = q; } } return o; }

export function itemStep(w: World, dt: number) {
  const S = w.items, b = w.ball, wake = () => { if (!b.vx && !b.vy && !b.vz) b.vz = 1; };
  for (let i = 0; i < w.cars.length; i++) {
    const c = w.cars[i];
    if (S.wait[i] === undefined) { S.has[i] = ''; S.wait[i] = 5 + i * 0.4; S.held[i] = false; S.act[i] = ''; S.left[i] = 0; }
    if (!S.has[i] && !S.act[i]) { S.wait[i] -= dt; if (S.wait[i] <= 0) S.has[i] = ids[Math.floor(w.rand() * ids.length)]; }
    const press = c.controls.item && !S.held[i]; S.held[i] = c.controls.item;
    if (press && canUse(w, i)) {
      const id = S.has[i] as ItemId; S.has[i] = ''; S.wait[i] = RECHARGE; S.act[i] = ITEMS[id].time ? id : ''; S.left[i] = ITEMS[id].time;
      let tx = b.px, ty = b.py, tz = b.pz; const dx = b.px - c.px, dy = b.py - c.py, dz = b.pz - c.pz, d = Math.hypot(dx, dy, dz) || 1;
      if (id === 'punch') { wake(); b.vx = (dx / d) * 3400 + c.vx * 0.3; b.vy = (dy / d) * 3400 + c.vy * 0.3; b.vz = Math.max(250, (dz / d) * 3400); b.lastCar = c.id; b.lastTeam = c.team; }
      else if (id === 'lift') { wake(); b.vz = Math.max(b.vz, 0) + 1500; b.vx *= 0.4; b.vy *= 0.4; b.lastCar = c.id; b.lastTeam = c.team; }
      else if (id === 'freeze') S.freeze = ITEMS.freeze.time;
      else if (id === 'shield') S.shield[c.team] = ITEMS.shield.time;
      else if (id === 'shove') { const o = nearest(w, c, ITEMS.shove.range)!; const ex = o.px - c.px, ey = o.py - c.py, L = Math.hypot(ex, ey) || 1; o.cx += (ex / L) * 1500; o.cy += (ey / L) * 1500; o.cz += 700; o.wx += (w.rand() - 0.5) * 9; o.wy += (w.rand() - 0.5) * 9; tx = o.px; ty = o.py; tz = o.pz; }
      else if (id === 'swap') { const o = nearest(w, c, 1e9)!; tx = o.px; ty = o.py; tz = o.pz; for (const k of ['px', 'py', 'pz', 'qx', 'qy', 'qz', 'qw', 'vx', 'vy', 'vz', 'wx', 'wy', 'wz'] as const) { const t = c[k]; c[k] = o[k]; o[k] = t; } c.axes(); o.axes(); }
      w.emit({ type: 'item', car: c.id, item: id, x: c.px, y: c.py, z: c.pz, tx, ty, tz });
    }
    if (S.act[i]) {
      S.left[i] -= dt; const id = S.act[i];
      if (S.left[i] <= 0 || c.demoed) { S.act[i] = ''; continue; }
      if (id === 'turbo') { c.boost = 100; if (c.controls.boost) { c.vx += c.fx * 500 * dt; c.vy += c.fy * 500 * dt; c.vz += c.fz * 500 * dt; } }
      if (w.ballGone) continue;
      if (id === 'magnet') {
        // pull towards a point just above and in front of the car
        const gx = c.px + c.fx * 60 + c.ux * 150 - b.px, gy = c.py + c.fy * 60 + c.uy * 150 - b.py, gz = c.pz + c.fz * 60 + c.uz * 150 - b.pz, d = Math.hypot(gx, gy, gz);
        if (d < ITEMS.magnet.range) { wake(); const k = d < 500 ? 9 : 4500 / d; b.vx += (c.vx + gx * k * 0.8 - b.vx) * Math.min(1, 6 * dt); b.vy += (c.vy + gy * k * 0.8 - b.vy) * Math.min(1, 6 * dt); b.vz += (c.vz + gz * k * 0.8 - b.vz) * Math.min(1, 6 * dt) + w.rules.gravity * dt; b.lastCar = c.id; b.lastTeam = c.team; }
      } else if (id === 'hook') {
        const gx = b.px - c.px, gy = b.py - c.py, gz = b.pz - c.pz, d = Math.hypot(gx, gy, gz) || 1;
        c.vx += (gx / d) * 3200 * dt; c.vy += (gy / d) * 3200 * dt; c.vz += ((gz / d) * 3200 + w.rules.gravity) * dt; if (d < 190) S.left[i] = 0;
      }
    }
  }
  if (S.freeze > 0) { S.freeze -= dt; if (S.freeze > 0) { b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; } else wake(); }
  for (const t of [0, 1] as const) if (S.shield[t] > 0) {
    S.shield[t] -= dt; const s = t === 0 ? -1 : 1, y = b.py * s, line = w.arena.shape.hy;
    if (y > line - b.radius && y < line + 200 && b.vy * s > 0) { b.vy = -b.vy * 0.8; }
  }
}
