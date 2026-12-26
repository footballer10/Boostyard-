// What a touch is worth in the end: who scores next, judged from where the ball and both cars are just after it.
// A very small network, taught from many thousands of touches in bot matches (tools/bots-learn.ts). It sees only what a player can see:
// the opponent's boost is not an input. One against one only, for the best levels (deepFrom in tune.ts).
import { NET } from './afternet';
import { PLAN } from './plannet';
import { TNET } from './teamnet';
import { TPLAN } from './teamplan';
import type { Car } from '../sim/car';

export const INPUTS = 36, H1 = 32, H2 = 16;
export const TEAM = INPUTS + 23, PLANS = INPUTS + 7, TPLANS = TEAM + 7;        // with teammates: more inputs, the same number for 2v2 and 3v3
export const X = new Float32Array(TEAM), Q = new Float32Array(TPLANS);
export interface Body { x: number; y: number; z: number; vx: number; vy: number; vz: number; fx: number; fy: number; air: number; boost: number; d: number }
export const newBody = (): Body => ({ x: 0, y: 0, z: 17, vx: 0, vy: 0, vz: 0, fx: 0, fy: 1, air: 0, boost: 0, d: 0 });

export function fillBody(b: Body, c: Car) { b.x = c.px; b.y = c.py; b.z = c.pz; b.vx = c.vx; b.vy = c.vy; b.vz = c.vz; b.fx = c.fx; b.fy = c.fy; b.air = c.onGround ? 0 : 1; b.boost = c.boost; }

// Everything seen from the player who touched the ball: forward is +y, and the ball is always on the right half.
export function look(f: number, bx: number, by: number, bz: number, vx: number, vy: number, vz: number, me: Body, boost: number, foe: Body, rate: number, on: number, pGoal: number, pOwn: number) {
  const m = bx < 0 ? -1 : 1, x = X; let n = 0;
  bx *= m; by *= f; vx *= m; vy *= f;
  x[n++] = bx / 2500; x[n++] = by / 3000; x[n++] = bz / 500; x[n++] = vx / 1500; x[n++] = vy / 1500; x[n++] = vz / 800;
  // where the ball will be a little later, with the walls
  let ax = bx + vx * 1.2, ay = by + vy * 1.2;
  if (ax > 4000) ax = 4000 - (ax - 4000) * 0.6; else if (ax < -4000) ax = -4000 - (ax + 4000) * 0.6;
  if (ay > 5020) ay = 5020 - (ay - 5020) * 0.6; else if (ay < -5020) ay = -5020 - (ay + 5020) * 0.6;
  x[n++] = ax / 2500; x[n++] = ay / 3000;
  for (let i = 0; i < 2; i++) {
    const p = i ? foe : me, px = p.x * m, py = p.y * f, ux = p.vx * m, uy = p.vy * f;
    x[n++] = px / 2500; x[n++] = py / 3000; x[n++] = p.z / 300; x[n++] = ux / 1500; x[n++] = uy / 1500; x[n++] = p.vz / 500; x[n++] = p.fx * m; x[n++] = p.fy * f; x[n++] = p.air;
    x[n++] = len(ax - px - ux * 0.6, ay - py - uy * 0.6) / 2000; x[n++] = (py + uy * 0.6 - ay) / 2000;        // to the ball, and past it
  }
  x[n++] = boost / 50; x[n++] = rate; x[n++] = on; x[n++] = pGoal; x[n++] = pOwn;
  x[n++] = len(bx - foe.x * m, by - foe.y * f) / 1500;
}
// With teammates: the opponent nearest to where the ball goes takes the place of the only one, and the second nearest, the two nearest teammates and
// how many of each side are behind the ball are added. Both lists are put in order here. A teammate's boost is on everybody's screen, an opponent's is not.
export function lookTeam(f: number, bx: number, by: number, bz: number, vx: number, vy: number, vz: number, me: Body, boost: number, foes: Body[], nf: number, mates: Body[], nm: number, rate: number, on: number, pGoal: number, pOwn: number) {
  let ax = bx + vx * 1.2, ay = by + vy * 1.2;
  if (ax > 4000) ax = 4000 - (ax - 4000) * 0.6; else if (ax < -4000) ax = -4000 - (ax + 4000) * 0.6;
  if (ay > 5020) ay = 5020 - (ay - 5020) * 0.6; else if (ay < -5020) ay = -5020 - (ay + 5020) * 0.6;
  order(foes, nf, ax, ay); order(mates, nm, ax, ay);
  look(f, bx, by, bz, vx, vy, vz, me, boost, foes[0], rate, on, pGoal, pOwn);
  const m = bx < 0 ? -1 : 1, x = X; let n = INPUTS;
  for (let i = 0; i < 3; i++) {
    const p = i < 2 ? (i < nm ? mates[i] : null) : nf > 1 ? foes[1] : null;
    if (!p) { for (let k = 0; k < 6; k++) x[n++] = 0; continue; }
    x[n++] = (p.x * m) / 2500; x[n++] = (p.y * f) / 3000; x[n++] = (p.vx * m) / 1500; x[n++] = (p.vy * f) / 1500; x[n++] = p.d / 2000; x[n++] = ((p.y + p.vy * 0.6 - ay) * f) / 2000;
  }
  x[n++] = nm > 1 ? 1 : 0; x[n++] = nf > 2 ? 1 : 0;
  let a = 0, b = 0; for (let i = 0; i < nf; i++) if ((foes[i].y + foes[i].vy * 0.5 - by) * f > 0) a++; for (let i = 0; i < nm; i++) if ((by - mates[i].y - mates[i].vy * 0.5) * f > 0) b++;
  x[n++] = a; x[n++] = b; x[n++] = nm ? mates[0].boost / 50 : 0;
}
function order(L: Body[], n: number, ax: number, ay: number) {
  for (let i = 0; i < n; i++) { const p = L[i]; p.d = len(ax - p.x - p.vx * 0.6, ay - p.y - p.vy * 0.6); }
  for (let i = 1; i < n; i++) for (let j = i; j > 0 && L[j].d < L[j - 1].d; j--) { const t = L[j]; L[j] = L[j - 1]; L[j - 1] = t; }
}
const len = (a: number, b: number) => Math.sqrt(a * a + b * b);        // much quicker than Math.hypot
const h1 = new Float32Array(H1), h2 = new Float32Array(H2);
// Two hidden layers. -1: the other side surely scores next and soon, +1: we do.
function net(W: Float32Array, x: Float32Array, n: number): number {
  let k = 0;
  for (let i = 0; i < H1; i++) { let s = W[k++]; for (let j = 0; j < n; j++) s += W[k++] * x[j]; h1[i] = s > 0 ? s : 0.05 * s; }
  for (let i = 0; i < H2; i++) { let s = W[k++]; for (let j = 0; j < H1; j++) s += W[k++] * h1[j]; h2[i] = s > 0 ? s : 0.05 * s; }
  let s = W[k++]; for (let j = 0; j < H2; j++) s += W[k++] * h2[j];
  return s < -1 ? -1 : s > 1 ? 1 : s;
}
export const worth = (team: boolean) => team ? net(TNET, X, TEAM) : net(NET, X, INPUTS);
// The same for a touch that is only planned: X as expected at the touch, t seconds away, chance of being there first, seconds in hand, and the kind of touch
// (0 ground, 1 jump, 2 double jump, 3 aerial, 4 wall).
export function planned(t: number, first: number, slack: number, kind: number, team: boolean) {
  Q.set(X); let n = team ? TEAM : INPUTS; Q[n++] = t; Q[n++] = first; Q[n++] = slack > 1 ? 1 : slack; for (let k = 1; k < 5; k++) Q[n++] = kind === k ? 1 : 0;
}
export const planWorth = (team: boolean) => team ? net(TPLAN, Q, TPLANS) : net(PLAN, Q, PLANS);
