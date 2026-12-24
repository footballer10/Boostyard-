import type { Car, Controls } from '../sim/car';
import type { World } from '../sim/world';
import { maxCurve } from './drive';
import { clamp, wrap } from './util';

// Carrying the ball on the roof. gx, gy: where to take it.
export function carrying(c: Car, w: World) {
  const b = w.ball, dx = b.px - c.px, dy = b.py - c.py;
  return c.onGround && c.uz > 0.9 && dx * dx + dy * dy < 105 * 105 && b.pz > c.pz + 95 && b.pz < c.pz + 215;
}
export function carry(c: Car, w: World, gx: number, gy: number, speed: number, out: Controls) {
  const b = w.ball, h = Math.atan2(c.fy, c.fx), ch = Math.cos(h), sh = Math.sin(h), v = c.forwardSpeed();
  // ball seen from the car, a moment ahead
  const T = 0.12, rx = b.px - c.px + (b.vx - c.vx) * T, ry = b.py - c.py + (b.vy - c.vy) * T;
  const f = rx * ch + ry * sh, s = -rx * sh + ry * ch, bf = b.vx * ch + b.vy * sh, bs = -b.vx * sh + b.vy * ch;
  // the ball rolls away from the side the car pushes it from: sit a little behind it to speed up, beside it to turn
  const turn = wrap(Math.atan2(gy - b.py, gx - b.px) - Math.atan2(b.vy, b.vx));
  const lean = -clamp(turn * 60, -20, 20) * clamp(Math.hypot(b.vx, b.vy) / 600, 0, 1);
  const wantF = clamp((speed - bf) * 0.05, -16, 24) + 12;       // where on the roof the ball should sit, forwards
  const dv = (f - wantF) * 7 + (bf - v) * 0.6;
  const want = v + dv;
  if (dv > 0) { out.throttle = clamp(dv / 90, 0, 1); out.boost = dv > 190 && c.boost > 0 && v < 2100; } else out.throttle = dv < -160 ? -1 : dv < -30 ? 0 : 0.02;
  void want;
  // steer under the ball: sideways error plus the ball's own sideways speed
  const vv = Math.max(350, v), side = s + lean, need = (side * 6 + bs * 1.0) / vv;
  out.steer = clamp((Math.atan(need) * 9) / (vv * maxCurve(vv)), -1, 1);
  out.slide = false; out.jump = false;
}
