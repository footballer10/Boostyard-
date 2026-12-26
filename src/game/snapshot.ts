import type { World } from '../sim/world';
import type { BallPose, CarPose, Frame } from './types';
// Plain-number snapshots of a world: used to smooth drawing between physics steps and to record replays.
export const CAR_N = 23, BALL_N = 14;
const BOOSTING = 1, SUPER = 2, SLIDE = 4, GROUND = 8, DEMO = 16, T0 = 32;
export const snapSize = (cars: number, pads: number) => 1 + BALL_N + cars * CAR_N + pads;

export function capture(w: World, t: number, o: Float32Array, at = 0): void {
  const b = w.ball; let i = at;
  o[i++] = t;
  o[i++] = b.px; o[i++] = b.py; o[i++] = b.pz; o[i++] = b.qx; o[i++] = b.qy; o[i++] = b.qz; o[i++] = b.qw;
  o[i++] = b.vx; o[i++] = b.vy; o[i++] = b.vz; o[i++] = w.ballGone ? 0 : 1; o[i++] = b.lastTeam; o[i++] = 0; o[i++] = 0;
  for (const c of w.cars) {
    o[i++] = c.px; o[i++] = c.py; o[i++] = c.pz; o[i++] = c.qx; o[i++] = c.qy; o[i++] = c.qz; o[i++] = c.qw;
    o[i++] = c.vx; o[i++] = c.vy; o[i++] = c.vz; o[i++] = c.boost; o[i++] = c.steerAngle;
    let f = (c.boosting ? BOOSTING : 0) | (c.supersonic ? SUPER : 0) | (c.slideVal > 0.25 && c.controls.slide ? SLIDE : 0) | (c.onGround ? GROUND : 0) | (c.demoed ? DEMO : 0);
    for (let k = 0; k < 4; k++) { o[i++] = c.wheels[k].sus; if (c.wheels[k].contact) f |= T0 << k; }
    o[i++] = f; o[i++] = c.wx; o[i++] = c.wy; o[i++] = c.wz; o[i++] = c.controls.throttle; o[i++] = 0; o[i++] = 0;
  }
  for (const p of w.pads) o[i++] = p.cd;
}
export function newFrame(cars: number, pads: number): Frame {
  const c = (): CarPose => ({ x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0, boost: 0, steer: 0, sus: [25, 25, 25, 25], touch: [true, true, true, true], boosting: false, supersonic: false, sliding: false, ground: true, demoed: false });
  const b: BallPose = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0, visible: true };
  return { t: 0, ball: b, cars: Array.from({ length: cars }, c), pads: new Array(pads).fill(0) };
}
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
function mix(A: Float32Array, B: Float32Array, i: number, j: number, k: number, o: { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number; vx: number; vy: number; vz: number }) {
  // a big jump (respawn, kickoff) must not be smeared
  const far = Math.abs(A[i] - B[j]) + Math.abs(A[i + 1] - B[j + 1]) + Math.abs(A[i + 2] - B[j + 2]) > 900;
  if (far) k = k < 0.5 ? 0 : 1;
  o.x = lerp(A[i], B[j], k); o.y = lerp(A[i + 1], B[j + 1], k); o.z = lerp(A[i + 2], B[j + 2], k);
  const d = A[i + 3] * B[j + 3] + A[i + 4] * B[j + 4] + A[i + 5] * B[j + 5] + A[i + 6] * B[j + 6], s = d < 0 ? -1 : 1;
  const x = lerp(A[i + 3], B[j + 3] * s, k), y = lerp(A[i + 4], B[j + 4] * s, k), z = lerp(A[i + 5], B[j + 5] * s, k), w = lerp(A[i + 6], B[j + 6] * s, k), L = Math.sqrt(x * x + y * y + z * z + w * w) || 1;
  o.qx = x / L; o.qy = y / L; o.qz = z / L; o.qw = w / L;
  o.vx = lerp(A[i + 7], B[j + 7], k); o.vy = lerp(A[i + 8], B[j + 8], k); o.vz = lerp(A[i + 9], B[j + 9], k);
}
export function blend(A: Float32Array, B: Float32Array, k: number, out: Frame, a0 = 0, b0 = 0): Frame {
  out.t = lerp(A[a0], B[b0], k);
  mix(A, B, a0 + 1, b0 + 1, k, out.ball); out.ball.visible = (k < 0.5 ? A[a0 + 11] : B[b0 + 11]) > 0.5; out.ball.team = k < 0.5 ? A[a0 + 12] : B[b0 + 12];
  let i = a0 + 1 + BALL_N, j = b0 + 1 + BALL_N;
  for (const c of out.cars) {
    mix(A, B, i, j, k, c);
    c.boost = lerp(A[i + 10], B[j + 10], k); c.steer = lerp(A[i + 11], B[j + 11], k);
    const f = k < 0.5 ? A[i + 16] : B[j + 16];
    for (let q = 0; q < 4; q++) { c.sus[q] = lerp(A[i + 12 + q], B[j + 12 + q], k); c.touch[q] = (f & (T0 << q)) !== 0; }
    c.boosting = (f & BOOSTING) !== 0; c.supersonic = (f & SUPER) !== 0; c.sliding = (f & SLIDE) !== 0; c.ground = (f & GROUND) !== 0; c.demoed = (f & DEMO) !== 0;
    i += CAR_N; j += CAR_N;
  }
  for (let p = 0; p < out.pads.length; p++) out.pads[p] = B[j + p];
  return out;
}
