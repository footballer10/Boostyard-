import type { Car } from '../sim/car';
import type { SimEvent, World } from '../sim/world';
// Spots named tricks, for people and bots alike. Each needs clear evidence, so nobody gets one by accident.
export const TRICKS = {
  wavedash: ['Wavedash', 3], halfFlip: ['Half flip', 2], flick: ['Flick', 20], doubleTap: ['Double tap', 25], airDribble: ['Air dribble', 25], ceilingShot: ['Ceiling shot', 25],
  wallShot: ['Off the wall', 10], resetHit: ['Reset hit', 25], bigAir: ['Long flight', 10], carry: ['Dribble', 10], steal: ['Clean pinch', 15], backflipHit: ['Backflip hit', 15],
} as const;
export type Trick = keyof typeof TRICKS;
interface Mem { flipT: number; flipDir: number; yaw0: number; back: boolean; v0: number; airFrom: '' | 'floor' | 'wall' | 'ceiling'; airT: number; airTouches: number; lastTouch: number; carry: number; carried: number; reset: boolean; cool: Partial<Record<Trick, number>>; ground: boolean; dashV: number }
const mem = (): Mem => ({ flipT: -1, flipDir: 0, yaw0: 0, back: false, v0: 0, airFrom: '', airT: 0, airTouches: 0, lastTouch: -9, carry: 0, carried: -9, reset: false, cool: {}, ground: true, dashV: 0 });
const DT = 1 / 120;
export class TrickSpotter {
  private m = new Map<number, Mem>(); private t = 0; private wallAt = -9;
  constructor(private found: (car: number, t: Trick) => void) {}
  clear() { this.m.clear(); this.wallAt = -9; }
  private of(id: number) { let q = this.m.get(id); if (!q) this.m.set(id, (q = mem())); return q; }
  private hit(c: Car, k: Trick, wait = 4) { const q = this.of(c.id); if ((q.cool[k] ?? -99) > this.t - wait) return; q.cool[k] = this.t; this.found(c.id, k); }

  tick(w: World) {
    this.t += DT; const b = w.ball;
    for (const c of w.cars) {
      const q = this.of(c.id); if (c.demoed) { this.m.delete(c.id); continue; }
      if (q.flipT >= 0) q.flipT += DT;
      if (c.onGround) {
        if (!q.ground) {
          // landing out of a very young forward or side flip that added real speed
          if (q.flipT >= 0 && q.flipT < 0.22 && q.airT > 0.12 && c.uz > 0.85 && Math.hypot(c.vx, c.vy) > q.dashV + 300) this.hit(c, 'wavedash', 10);
          if (q.airT > 3 && q.airTouches > 0) this.hit(c, 'bigAir', 8);
          q.airTouches = 0; q.reset = false;
        }
        if (q.back && q.flipT > 0.35 && q.flipT < 2 && c.uz > 0.85) { const d = Math.cos(Math.atan2(c.fy, c.fx) - q.yaw0); if (d < -0.6 && c.forwardSpeed() > 250) this.hit(c, 'halfFlip', 25); if (q.flipT > 1.2) q.back = false; }
        q.airFrom = c.uz < -0.7 ? 'ceiling' : c.uz < 0.45 ? 'wall' : 'floor'; q.airT = 0; q.ground = true;
      } else { if (q.ground) q.ground = false; q.airT += DT; }
      // ball resting on the roof
      const on = !w.ballGone && b.pz > c.pz + 90 && b.pz < c.pz + 190 && Math.hypot(b.px - c.px, b.py - c.py) < 120 && w.tick - c.lastTouch < 40;
      if (on && c.onGround) { q.carry += DT; q.carried = this.t; if (q.carry > 2.5) { this.hit(c, 'carry', 15); q.carry = 0.7; } } else if (this.t - q.carried > 0.6) q.carry = 0;
    }
  }
  event(e: SimEvent, w: World) {
    if (e.type === 'bounce') { if (Math.abs(e.nz) < 0.4 && e.speed > 500) this.wallAt = this.t; return; }
    if (!('car' in e)) return; const c = w.cars.find((x) => x.id === e.car); if (!c) return; const q = this.of(c.id);
    if (e.type === 'dodge') { q.flipT = 0; q.flipDir = c.flipY; q.yaw0 = Math.atan2(c.fy, c.fx); q.back = c.flipY < -0.7; q.dashV = Math.max(0, Math.hypot(c.vx, c.vy) - 480); if (q.carry > 0.5) q.v0 = this.t; }
    else if (e.type === 'flipReset') q.reset = true;
    else if (e.type === 'touch') {
      const b = w.ball, high = b.pz > 420 && !c.onGround, power = e.speed;
      if (this.t - q.v0 < 0.7 && q.v0 > 0 && !c.onGround) { this.hit(c, 'flick', 5); q.v0 = 0; }
      if (high) {
        if (q.lastTouch > 0 && this.wallAt > q.lastTouch && this.t - q.lastTouch < 3.5) this.hit(c, 'doubleTap', 5);
        q.airTouches++; if (q.airTouches === 3) this.hit(c, 'airDribble', 8);
        if (q.airFrom === 'ceiling' && power > 300) this.hit(c, 'ceilingShot', 6); else if (q.airFrom === 'wall' && power > 500) this.hit(c, 'wallShot', 6);
        if (q.reset && q.flipT >= 0 && q.flipT < 0.5) { this.hit(c, 'resetHit', 6); q.reset = false; } else if (q.back && q.flipT < 0.6 && power > 700) this.hit(c, 'backflipHit', 6);
      }
      q.lastTouch = this.t;
      // two cars squeezing the ball at the same moment, and it shoots off
      const o = w.cars.find((x) => x !== c && !x.demoed && w.tick - x.lastTouch < 6 && x.team !== c.team); if (o && b.speed() > 3000) this.hit(c, 'steal', 6);
    }
  }
}
