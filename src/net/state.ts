import type { Match, Phase } from '../game/match';
import type { Controls } from '../sim/car';
import type { World } from '../sim/world';
import { ITEMS } from '../sim/items';
import type { ItemId } from '../sim/items';
// Packs a whole match moment into bytes, small enough for one network packet.
const CF = ['px', 'py', 'pz', 'qx', 'qy', 'qz', 'qw', 'vx', 'vy', 'vz', 'wx', 'wy', 'wz', 'cx', 'cy', 'cz', 'boost', 'flipX', 'flipY', 'jumpTime', 'flipTime', 'airTime', 'airSinceJump', 'boostTime', 'superTime', 'slideVal', 'autoFlipT', 'wcx', 'wcy', 'wcz', 'bumpCd', 'respawnT'] as const;
const FL = ['onGround', 'jumped', 'doubleJumped', 'flipped', 'flipping', 'jumping', 'jumpHeld', 'boosting', 'supersonic', 'autoFlip', 'worldContact', 'demoed'] as const;
const BF = ['px', 'py', 'pz', 'qx', 'qy', 'qz', 'qw', 'vx', 'vy', 'vz', 'wx', 'wy', 'wz', 'cx', 'cy', 'cz'] as const;
const PH: Phase[] = ['countdown', 'play', 'goal', 'over'];
const ids = Object.keys(ITEMS) as ItemId[], buf = new ArrayBuffer(4096), V = new DataView(buf);
let o = 0;
const f = (x: number) => { V.setFloat32(o, x, true); o += 4; }, u32 = (x: number) => { V.setUint32(o, x >>> 0, true); o += 4; }, u8 = (x: number) => { V.setUint8(o++, x); }, i8 = (x: number) => { V.setInt8(o++, x); }, u16 = (x: number) => { V.setUint16(o, x, true); o += 2; };
export function putControls(D: DataView, at: number, c: Controls) {
  const q = (x: number) => Math.round(Math.max(-1, Math.min(1, x)) * 127);
  D.setInt8(at, q(c.throttle)); D.setInt8(at + 1, q(c.steer)); D.setInt8(at + 2, q(c.pitch)); D.setInt8(at + 3, q(c.yaw)); D.setInt8(at + 4, q(c.roll));
  D.setUint8(at + 5, (c.jump ? 1 : 0) | (c.boost ? 2 : 0) | (c.slide ? 4 : 0) | (c.item ? 8 : 0));
}
export function getControls(D: DataView, at: number, c: Controls) {
  c.throttle = D.getInt8(at) / 127; c.steer = D.getInt8(at + 1) / 127; c.pitch = D.getInt8(at + 2) / 127; c.yaw = D.getInt8(at + 3) / 127; c.roll = D.getInt8(at + 4) / 127;
  const b = D.getUint8(at + 5); c.jump = !!(b & 1); c.boost = !!(b & 2); c.slide = !!(b & 4); c.item = !!(b & 8); return c;
}
const T = new DataView(new ArrayBuffer(6));
export const quantize = (c: Controls) => { putControls(T, 0, c); return getControls(T, 0, c); };

const party = (w: World) => w.rules.derby || w.rules.king || w.rules.homing;
export function pack(m: Match, tick: number, margin: number): Uint8Array {
  const w = m.world, b = w.ball; o = 0;
  u8(2); u32(tick); i8(Math.max(-127, Math.min(127, margin))); u8(PH.indexOf(m.phase)); f(m.phaseT); u8(m.score[0]); u8(m.score[1]); f(m.clock); f(m.time); u8(m.overtime ? 1 : 0); u32(w.tick); u32(w.rngState); u32(w.kickTick);
  for (const k of BF) f(b[k]); u8(w.ballGone ? 1 : 0); i8(b.lastCar); i8(b.lastTeam);
  u8(w.cars.length);
  for (const c of w.cars) {
    for (const k of CF) f(c[k]);
    let s = 0; FL.forEach((k, i) => { if (c[k]) s |= 1 << i; }); V.setUint16(o, s, true); o += 2; i8(c.autoFlipDir); i8(c.bumpId); u8(Math.min(255, Math.max(0, w.tick - c.hitTick))); u8(Math.min(255, Math.max(0, w.tick - c.lastTouch)));
    putControls(V, o, c.controls); o += 6;
  }
  u8(w.pads.length); for (const p of w.pads) u8(Math.min(255, Math.ceil(p.cd * 25)));
  if (w.rules.items) { const I = w.items; f(I.freeze); f(I.shield[0]); f(I.shield[1]); for (let i = 0; i < w.cars.length; i++) { i8(ids.indexOf(I.has[i] as ItemId)); f(I.wait[i] ?? 9); u8(I.held[i] ? 1 : 0); i8(ids.indexOf(I.act[i] as ItemId)); f(I.left[i] || 0); } }
  if (party(w)) { const P = w.party; i8(P.hold); i8(P.wanted); i8(P.side); u8(P.rally); u16(m.score[0]); u16(m.score[1]); f(P.grace); f(P.roof); f(P.meter[0]); f(P.meter[1]); for (let i = 0; i < w.cars.length; i++) { u8(P.run[i] || 0); f(P.guard[i] || 0); } }
  return new Uint8Array(buf.slice(0, o));
}
export const peek = (a: ArrayBuffer) => { const D = new DataView(a); return { tick: D.getUint32(1, true), margin: D.getInt8(5), phase: PH[D.getUint8(6)] }; };
export function unpack(a: ArrayBuffer, m: Match) {
  const D = new DataView(a), w = m.world, b = w.ball; let p = 6;
  const f = () => { const v = D.getFloat32(p, true); p += 4; return v; }, u32 = () => { const v = D.getUint32(p, true); p += 4; return v; }, u8 = () => D.getUint8(p++), i8 = () => D.getInt8(p++), u16 = () => { const v = D.getUint16(p, true); p += 2; return v; };
  m.phase = PH[u8()]; m.phaseT = f(); m.score[0] = u8(); m.score[1] = u8(); m.clock = f(); m.time = f(); m.overtime = u8() === 1; w.tick = u32(); w.rngState = u32(); w.kickTick = u32();
  for (const k of BF) b[k] = f(); b.axes(); w.ballGone = u8() === 1; b.lastCar = i8(); b.lastTeam = i8();
  const n = u8();
  for (let i = 0; i < n; i++) {
    const c = w.cars[i]; for (const k of CF) c[k] = f(); c.axes();
    const s = D.getUint16(p, true); p += 2; FL.forEach((k, j) => { c[k] = !!(s & (1 << j)); }); c.autoFlipDir = i8(); c.bumpId = i8(); c.hitTick = w.tick - u8(); c.lastTouch = w.tick - u8();
    getControls(D, p, c.controls); p += 6;
  }
  const q = u8(); for (let i = 0; i < q; i++) { const v = u8() / 25; if (w.pads[i]) w.pads[i].cd = v; }
  if (w.rules.items) { const I = w.items; I.freeze = f(); I.shield[0] = f(); I.shield[1] = f(); for (let i = 0; i < n; i++) { const h = i8(); I.has[i] = h < 0 ? '' : ids[h]; I.wait[i] = f(); I.held[i] = u8() === 1; const t = i8(); I.act[i] = t < 0 ? '' : ids[t]; I.left[i] = f(); } }
  if (party(w)) { const P = w.party; P.hold = i8(); P.wanted = i8(); P.side = i8(); P.rally = u8(); m.score[0] = u16(); m.score[1] = u16(); P.grace = f(); P.roof = f(); P.meter[0] = f(); P.meter[1] = f(); for (let i = 0; i < n; i++) { P.run[i] = u8(); P.guard[i] = f(); } }
}
