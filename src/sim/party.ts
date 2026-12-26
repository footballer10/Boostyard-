import type { Car } from './car';
import type { ArenaShape } from './arena';
import type { World } from './world';
// Demolition, King of the Ball and Homing Ball. Everything the physics needs to know about them sits in one small
// record, so an online guest can load it, replay a few steps and get the same answer as the host.
export const YARD_SHAPE: ArenaShape = { hx: 2967, hy: 3581, h: 1820, corner: 5650, rCorner: 600, rFloor: 260, rCeil: 340, goalW: 892.755, goalH: 642.775, goalD: 0, goalR: 160, plain: true };
export const KING = { range: 620, loose: 0.7, roofIn: 0.3, target: 100 };
export const DERBY = { wreck: 3, hit: 1, hard: 1200, fast: 1850, guard: 1.2, wantedFrom: 5, again: 1.5 };
export interface Party {
  hold: number; grace: number; roof: number; meter: [number, number];     // king: id of the car in control (-1 nobody), how long the ball has been out of its reach, how long it has been on the roof
  wanted: number; run: number[]; guard: number[];                           // demolition: id of the wanted car, points since each car was last wrecked, seconds each car can't be wrecked
  rally: number; side: number;                                              // homing: how often the ball changed sides since the kickoff, and who it flies for
}
export const newParty = (): Party => ({ hold: -1, grace: 0, roof: 0, meter: [0, 0], wanted: -1, run: [], guard: [], rally: 0, side: -1 });
const byId = (w: World, id: number): Car | undefined => { for (const c of w.cars) if (c.id === id) return c; return undefined; };

// King: the last car to touch the ball controls it for as long as it stays close.
export function kingStep(w: World, dt: number) {
  const P = w.party, b = w.ball, c = byId(w, b.lastCar);
  if (!c || w.ballGone) { P.hold = -1; P.grace = P.roof = 0; return; }
  if (c.demoed) { P.hold = -1; P.grace = 9; P.roof = 0; return; }
  const dx = b.px - c.px, dy = b.py - c.py, dz = b.pz - c.pz, d = Math.sqrt(dx * dx + dy * dy + dz * dz), up = (dx * c.ux + dy * c.uy + dz * c.uz) / (d || 1);
  if (w.tick - c.lastTouch < 3) { P.hold = c.id; P.grace = 0; }
  if (P.hold === c.id) { P.grace = d > KING.range ? P.grace + dt : Math.max(0, P.grace - dt * 2); if (P.grace > KING.loose) { P.hold = -1; P.roof = 0; } } else P.hold = -1;
  P.roof = P.hold >= 0 && up > 0.72 && d < b.radius + 95 && b.pz > c.pz + 100 ? Math.min(1, P.roof + dt) : Math.max(0, P.roof - dt * 3);
  // the golden ball clings a little to the car that has it, so a keyboard can carry it
  if (P.hold >= 0 && d < 330) { const k = Math.min(1, (up > 0.6 ? 2.6 : 1.1) * dt); b.vx += (c.vx - b.vx) * k; b.vy += (c.vy - b.vy) * k; if (up > 0.6) { const q = 3.4 * dt; b.vx -= (dx - c.fx * 12) * q; b.vy -= (dy - c.fy * 12) * q; } }
}
export const onRoof = (w: World) => w.party.roof > KING.roofIn;

export const homingSpeed = (rally: number) => Math.min(3500, 750 + 190 * rally);
// Homing: bends the ball towards the goal the last toucher attacks. Also used when bots look ahead.
export function homingStep(w: World, dt: number) {
  const P = w.party, b = w.ball, t = b.lastTeam; if (t < 0 || w.ballGone) return;
  const s = t === 0 ? 1 : -1;
  if (P.side !== t) {                                                       // caught: whatever it had going for the other side now works for you
    if (P.side >= 0) { P.rally = Math.min(99, P.rally + 1); if (b.vy * s < 0) b.vy *= -0.4; }
    P.side = t;
  }
  const A = w.arena.shape, gx = Math.max(-A.goalW * 0.6, Math.min(A.goalW * 0.6, b.px)) * 0.5 - b.px, gy = s * (A.hy + 300) - b.py, gz = 260 - b.pz, L = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1, near = Math.min(1, L / 1500);
  const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz), want = Math.max(Math.min(v, 2600), homingSpeed(P.rally)), k = Math.min(1, (0.32 + 0.08 * Math.min(9, P.rally)) * dt);
  b.vx += ((gx / L) * want - b.vx) * k; b.vy += ((gy / L) * want - b.vy) * k; b.vz += ((gz / L) * want - b.vz) * k * 0.6 * near + w.rules.gravity * 0.35 * dt;
}

// Demolition: a car that has just come back can't be wrecked straight away.
export function derbyStep(w: World, dt: number) { const g = w.party.guard; for (let i = 0; i < w.cars.length; i++) g[i] = Math.max(0, (g[i] || 0) - dt); }
