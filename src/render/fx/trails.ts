import { SP } from './atlas';
import { RB } from './ribbons';
import type { RGB } from './core';
// What each boost trail is made of. Sizes in metres (half width), speeds in metres a second, `per` = pieces per metre travelled.
export interface Emit {
  sp: readonly number[]; per: number; s: readonly [number, number]; end: number; life: readonly [number, number]; c: readonly RGB[]; c2?: RGB;
  a?: number; add?: number; back?: number; spread?: number; drag?: number; grav?: number; spin?: number; stretch?: number; mode?: number; turb?: number;
  grow?: number; fadeIn?: number; out?: number; upright?: boolean; ring?: boolean; jit?: number; swirl?: number;
}
export interface TrailDef {
  core: RGB; mid: RGB; outer: RGB; len: number; width: number; flame?: number;
  rib?: { style: number; w: number; life: number; c: RGB; a: number; add: number; one?: boolean };
  em: Emit[]; glow: RGB;
}
const P = SP, W: RGB = [1, 1, 1];
const PARTY: RGB[] = [[1, 0.08, 0.16], [1, 0.62, 0.02], [0.05, 0.75, 0.2], [0.03, 0.4, 1], [0.6, 0.1, 1], [1, 0.15, 0.6]];
const classic = (core: RGB, mid: RGB, outer: RGB, smoke: RGB): TrailDef => ({
  core, mid, outer, len: 1.25, width: 0.17, glow: mid,
  rib: { style: RB.flame, w: 0.2, life: 0.34, c: mid, a: 0.8, add: 0.55 },
  em: [
    { sp: [P.flame, P.flame2], per: 2.6, s: [0.13, 0.2], end: 0.35, life: [0.22, 0.42], c: [mid], c2: outer, a: 0.85, add: 0.4, back: 3, spread: 0.9, stretch: 0.02, drag: 2, out: 0.3, grow: 1 },
    { sp: [P.ember], per: 1.1, s: [0.02, 0.045], end: 0.4, life: [0.4, 0.9], c: [core], c2: mid, add: 0.8, back: 2, spread: 2.2, drag: 1.4, grav: 1.5, grow: 1, turb: 0.2 },
    { sp: [P.puff, P.puff2], per: 0.7, s: [0.1, 0.14], end: 2.6, life: [0.5, 0.85], c: [smoke], a: 0.26, add: 0, back: 1, spread: 0.4, drag: 2, grav: 0.8, spin: 0.8, fadeIn: 0.25, out: 0.2 },
  ],
});
export const CLASSIC: readonly TrailDef[] = [
  classic([1.1, 1.8, 2.4], [0.08, 0.55, 1.9], [0.02, 0.08, 1.1], [0.35, 0.45, 0.75]),
  classic([2.4, 1.75, 0.8], [1.9, 0.55, 0.06], [1.1, 0.07, 0.015], [0.6, 0.42, 0.36]),
];
export const TRAIL_DEFS: Record<string, TrailDef> = {
  comet: { core: [1.6, 2.1, 2.3], mid: [0.35, 1.2, 1.7], outer: [0.12, 0.4, 1], len: 1.1, width: 0.15, glow: [0.2, 0.8, 1.2],
    rib: { style: RB.soft, w: 0.26, life: 0.75, c: [0.22, 0.85, 1.3], a: 0.6, add: 0.7 },
    em: [
      { sp: [P.glow], per: 1.5, s: [0.2, 0.3], end: 0.3, life: [0.4, 0.7], c: [[0.3, 0.9, 1.4]], c2: [0.08, 0.2, 0.9], a: 0.5, add: 0.9, back: 1, spread: 0.4 },
      { sp: [P.shard], per: 2.2, s: [0.04, 0.09], end: 0.6, life: [0.5, 1.1], c: [[0.55, 1, 1.25]], add: 0.3, back: 1.5, spread: 1.6, drag: 1, grav: -1.6, spin: 5 },
    ] },
  snow: { core: [1.7, 1.9, 2], mid: [0.7, 0.95, 1.3], outer: [0.4, 0.65, 1], len: 0.9, width: 0.15, glow: [0.5, 0.7, 1], flame: 3,
    em: [
      { sp: [P.puff, P.puff2], per: 2, s: [0.12, 0.18], end: 1.9, life: [0.35, 0.6], c: [[0.8, 0.92, 1.1]], c2: [0.5, 0.7, 1], a: 0.6, add: 0, back: 1.5, spread: 0.6, drag: 2, spin: 1 },
      { sp: [P.snow, P.snow2], per: 2.8, s: [0.08, 0.16], end: 0.85, life: [0.8, 1.7], c: [[0.85, 1.1, 1.35], [0.6, 0.95, 1.4]], add: 0.25, back: 0.8, spread: 1.5, drag: 1.6, grav: -1, spin: 2, turb: 0.35, out: 0.6 },
    ] },
  bubbles: { core: [1.4, 2, 2.1], mid: [0.2, 0.95, 1.3], outer: [0.7, 0.3, 1.2], len: 0.8, width: 0.15, glow: [0.2, 0.8, 1], flame: 3,
    em: [
      { sp: [P.bubble], per: 3, s: [0.08, 0.24], end: 1.25, life: [0.7, 1.5], c: [[0.35, 1, 1.3], [1, 0.5, 1.2], [0.5, 1.2, 0.8]], add: 0.35, back: 1, spread: 1.3, drag: 2.2, grav: 1.5, turb: 0.3, out: 0.9, spin: 0.2 },
      { sp: [P.bubble], per: 3, s: [0.03, 0.07], end: 1, life: [0.4, 0.9], c: [[0.7, 1.2, 1.4]], add: 0.4, back: 2, spread: 1.8, drag: 2, grav: 2, out: 0.8 },
    ] },
  petals: { core: [2, 1.4, 1.6], mid: [1.5, 0.35, 0.7], outer: [0.9, 0.12, 0.42], len: 1, width: 0.15, glow: [1.1, 0.3, 0.55],
    rib: { style: RB.soft, w: 0.16, life: 0.4, c: [1.1, 0.25, 0.55], a: 0.55, add: 0.6 },
    em: [
      { sp: [P.petal], per: 4.5, s: [0.08, 0.15], end: 0.9, life: [0.9, 2], c: [[1, 0.42, 0.62], [1, 0.62, 0.76], [0.95, 0.22, 0.45]], add: 0, back: 1.2, spread: 1.9, drag: 1.5, grav: -1.3, spin: 4, mode: 1, turb: 0.4, out: 0.7 },
    ] },
  pixels: { core: [2.2, 2, 0.9], mid: [1.7, 0.75, 0.04], outer: [1.2, 0.08, 0.12], len: 1.2, width: 0.2, glow: [1.4, 0.5, 0.05], flame: 1,
    em: [
      { sp: [P.pixel], per: 4, s: [0.09, 0.15], end: 0.2, life: [0.3, 0.7], c: [[1.6, 1.2, 0.12]], c2: [1.1, 0.06, 0.12], add: 0.1, back: 2, spread: 1.4, drag: 2, upright: true, grow: 1, out: 0.95 },
      { sp: [P.pixel], per: 1.6, s: [0.05, 0.09], end: 0.6, life: [0.7, 1.2], c: [[1.1, 0.1, 0.45], [0.2, 0.7, 1.4]], add: 0.1, back: 1, spread: 1.8, drag: 1.5, grav: 1.5, upright: true, out: 0.95 },
    ] },
  hearts: { core: [2.2, 1.3, 1.5], mid: [1.7, 0.14, 0.4], outer: [1, 0.02, 0.2], len: 1, width: 0.16, glow: [1.3, 0.12, 0.35],
    rib: { style: RB.soft, w: 0.14, life: 0.35, c: [1.4, 0.1, 0.35], a: 0.5, add: 0.6 },
    em: [{ sp: [P.heart], per: 2.6, s: [0.1, 0.2], end: 1.15, life: [0.7, 1.4], c: [[1.1, 0.03, 0.14], [1.15, 0.22, 0.5], [0.85, 0.05, 0.5]], add: 0.05, back: 1, spread: 1.3, drag: 1.8, grav: 1.4, upright: true, jit: 0.4, turb: 0.25, fadeIn: 0.08, out: 0.7 }] },
  confetti: { core: [2, 1.9, 1.4], mid: [1.5, 0.8, 0.15], outer: [1.2, 0.15, 0.5], len: 0.95, width: 0.15, glow: [1.1, 0.6, 0.2],
    em: [{ sp: [P.card], per: 7, s: [0.05, 0.095], end: 1, life: [0.9, 1.9], c: PARTY, add: 0, back: 2, spread: 2.4, drag: 1.7, grav: -2.4, spin: 9, mode: 1, turb: 0.35, out: 0.8 }] },
  halo: { core: [2, 2, 2], mid: [0.9, 0.95, 1.2], outer: [0.5, 0.5, 0.75], len: 0.9, width: 0.15, glow: [0.7, 0.75, 1],
    em: [
      { sp: [P.donut], per: 0.85, s: [0.16, 0.18], end: 3, life: [0.8, 1.05], c: [[0.92, 0.94, 1]], c2: [0.62, 0.66, 0.85], a: 0.85, add: 0, back: 0.6, spread: 0.05, drag: 2, ring: true, spin: 1.2, out: 0.3, grow: 1.7 },
      { sp: [P.puff], per: 1.4, s: [0.08, 0.12], end: 0.6, life: [0.25, 0.4], c: [[0.9, 0.9, 1]], a: 0.6, add: 0, back: 2, spread: 0.3, drag: 2 },
    ] },
  notes: { core: [2, 1.6, 2.2], mid: [0.8, 0.2, 1.7], outer: [0.1, 0.4, 1.3], len: 0.95, width: 0.15, glow: [0.6, 0.2, 1.2],
    rib: { style: RB.soft, w: 0.09, life: 0.6, c: [0.6, 0.15, 1.5], a: 0.6, add: 0.6 },
    em: [{ sp: [P.note, P.note2], per: 1.9, s: [0.15, 0.24], end: 1.1, life: [0.8, 1.4], c: [[0.1, 1, 1.3], [1.2, 0.2, 0.9], [1.3, 0.85, 0.1], [0.5, 0.25, 1.5]], add: 0.1, back: 0.8, spread: 1.2, drag: 1.8, grav: 1.6, upright: true, jit: 0.35, turb: 0.4, fadeIn: 0.08, out: 0.7 }] },
  ink: { core: [0.5, 0.3, 1], mid: [0.09, 0.035, 0.26], outer: [0.02, 0.01, 0.07], len: 0.85, width: 0.19, glow: [0.12, 0.05, 0.4], flame: 3,
    rib: { style: RB.ink, w: 0.27, life: 0.8, c: [0.045, 0.02, 0.16], a: 0.95, add: 0 },
    em: [
      { sp: [P.ink], per: 2, s: [0.07, 0.15], end: 1.3, life: [0.6, 1.1], c: [[0.05, 0.02, 0.18], [0.12, 0.03, 0.36], [0.02, 0.05, 0.22]], add: 0, back: 1.2, spread: 1.4, drag: 1.4, grav: -3.5, out: 0.65 },
      { sp: [P.drop], per: 1.4, s: [0.03, 0.06], end: 0.7, life: [0.5, 0.9], c: [[0.08, 0.03, 0.3]], add: 0, back: 2, spread: 2.2, drag: 0.6, grav: -7, out: 0.8 },
    ] },
  plasma: { core: [2.4, 1.7, 2.5], mid: [1.3, 0.12, 1.9], outer: [0.25, 0.04, 1.3], len: 1.35, width: 0.19, glow: [0.9, 0.1, 1.5],
    rib: { style: RB.flame, w: 0.24, life: 0.45, c: [0.95, 0.08, 1.7], a: 0.85, add: 0.6 },
    em: [
      { sp: [P.wisp], per: 1.8, s: [0.14, 0.24], end: 1.5, life: [0.3, 0.55], c: [[1.5, 0.3, 1.8]], c2: [0.15, 0.1, 1.4], a: 0.85, add: 0.7, back: 1.4, spread: 0.7, drag: 2, spin: 9 },
      { sp: [P.twinkle], per: 0.9, s: [0.08, 0.15], end: 0.2, life: [0.3, 0.6], c: [[1.5, 0.8, 2]], add: 0.85, back: 1, spread: 1.6, drag: 2, spin: 3, grow: 1 },
    ] },
  toxic: { core: [1.6, 2.3, 0.6], mid: [0.35, 1.45, 0.05], outer: [0.05, 0.6, 0.1], len: 0.95, width: 0.17, glow: [0.3, 1.2, 0.08], flame: 3,
    rib: { style: RB.ink, w: 0.17, life: 0.55, c: [0.22, 0.95, 0.04], a: 0.9, add: 0.15 },
    em: [
      { sp: [P.drop], per: 2.4, s: [0.05, 0.13], end: 0.5, life: [0.6, 1.1], c: [[0.3, 1.25, 0.05], [0.55, 1.3, 0.04]], c2: [0.05, 0.55, 0.12], add: 0.05, back: 1, spread: 1.4, drag: 0.6, grav: -8, out: 0.8, grow: 1 },
      { sp: [P.puff, P.puff2], per: 1, s: [0.12, 0.18], end: 2.1, life: [0.6, 1], c: [[0.35, 0.8, 0.15]], c2: [0.12, 0.35, 0.16], a: 0.4, add: 0, back: 0.8, spread: 0.5, drag: 2, grav: 1.4, spin: 1 },
      { sp: [P.bubble], per: 0.8, s: [0.05, 0.1], end: 1.3, life: [0.5, 0.9], c: [[0.7, 1.5, 0.2]], add: 0.3, back: 0.6, spread: 0.8, drag: 2, grav: 2, out: 0.9 },
    ] },
  hologram: { core: [1.2, 2.2, 2.3], mid: [0.05, 1.05, 1.4], outer: [0.9, 0.05, 1.1], len: 0.9, width: 0.14, glow: [0.05, 0.9, 1.2],
    rib: { style: RB.holo, w: 0.24, life: 0.8, c: [0.05, 0.95, 1.35], a: 0.75, add: 0.6, one: true },
    em: [{ sp: [P.cross, P.pixelO], per: 1.2, s: [0.05, 0.09], end: 0.9, life: [0.4, 0.8], c: [[1.2, 0.1, 1.1], [0.1, 1.1, 1.4]], add: 0.4, spread: 1.1, drag: 2, upright: true, mode: 3, out: 0.8 }] },
  stardust: { core: [2.2, 1.9, 1.4], mid: [0.9, 0.5, 1.6], outer: [0.12, 0.08, 0.8], len: 1.05, width: 0.15, glow: [0.6, 0.35, 1.1],
    rib: { style: RB.soft, w: 0.32, life: 0.8, c: [0.2, 0.1, 0.8], a: 0.6, add: 0.6 },
    em: [
      { sp: [P.twinkle], per: 4.2, s: [0.05, 0.17], end: 0.4, life: [0.5, 1.4], c: [[1.6, 1.3, 0.6], [0.8, 1, 1.9], [1.5, 0.7, 1.6]], add: 0.8, back: 0.8, spread: 1.1, drag: 2, turb: 0.25, mode: 3, spin: 1 },
      { sp: [P.star], per: 0.6, s: [0.11, 0.17], end: 0.9, life: [0.7, 1.2], c: [[1.25, 0.85, 0.12]], add: 0.05, back: 0.8, spread: 1.3, drag: 1.6, spin: 4, out: 0.7 },
    ] },
  ribbon: { core: [2, 2, 2], mid: [1.1, 0.9, 1.2], outer: [0.6, 0.3, 1.1], len: 0.8, width: 0.15, glow: [0.7, 0.6, 1],
    rib: { style: RB.rainbow, w: 0.3, life: 0.95, c: W, a: 0.92, add: 0.12, one: true },
    em: [{ sp: [P.twinkle], per: 1.3, s: [0.07, 0.13], end: 0.4, life: [0.4, 0.8], c: [[1.6, 1.6, 1.6]], add: 0.8, back: 0.5, spread: 0.9, drag: 2, mode: 3 }] },
  lava: { core: [2.6, 1.9, 0.6], mid: [2, 0.45, 0.03], outer: [0.9, 0.03, 0.01], len: 1.05, width: 0.2, glow: [1.6, 0.35, 0.03], flame: 3,
    rib: { style: RB.flame, w: 0.2, life: 0.4, c: [1.6, 0.28, 0.02], a: 0.9, add: 0.3 },
    em: [
      { sp: [P.ink, P.ember], per: 3, s: [0.06, 0.14], end: 0.7, life: [0.7, 1.3], c: [[2.1, 0.75, 0.05]], c2: [0.55, 0.02, 0.01], add: 0.1, back: 1.5, spread: 1.8, drag: 0.5, grav: -9, out: 0.8, grow: 1 },
      { sp: [P.puff, P.puff2], per: 1.1, s: [0.1, 0.16], end: 2.6, life: [0.6, 1.1], c: [[0.35, 0.05, 0.02]], c2: [0.03, 0.025, 0.03], a: 0.55, add: 0, back: 0.8, spread: 0.5, drag: 2, grav: 1.6, spin: 1, fadeIn: 0.1 },
      { sp: [P.rock], per: 0.7, s: [0.04, 0.07], end: 0.9, life: [0.6, 1], c: [[0.12, 0.05, 0.04]], add: 0, back: 1, spread: 2, grav: -9, spin: 9, out: 0.9 },
    ] },
  lightning: { core: [2.1, 2.3, 2.6], mid: [0.35, 0.85, 2.1], outer: [0.12, 0.2, 1.5], len: 1.1, width: 0.15, glow: [0.35, 0.7, 1.9],
    rib: { style: RB.bolt, w: 0.42, life: 0.42, c: [0.3, 0.75, 2], a: 1, add: 0.75 },
    em: [
      { sp: [P.bolt], per: 0.9, s: [0.14, 0.24], end: 0.9, life: [0.18, 0.4], c: [[0.9, 1.4, 2.2], [1.6, 1.4, 0.4]], add: 0.4, spread: 1.6, drag: 3, mode: 3, out: 0.7 },
      { sp: [P.spark], per: 2, s: [0.025, 0.04], end: 0.5, life: [0.2, 0.45], c: [[0.9, 1.4, 2.4]], add: 0.9, back: 3, spread: 4, drag: 2, stretch: 0.05 },
    ] },
  spirit: { core: [1.7, 2.3, 2], mid: [0.12, 1.25, 0.85], outer: [0.03, 0.4, 0.6], len: 1.1, width: 0.16, glow: [0.1, 1, 0.7],
    rib: { style: RB.ink, w: 0.2, life: 0.85, c: [0.06, 0.75, 0.55], a: 0.55, add: 0.6 },
    em: [
      { sp: [P.wisp], per: 1.7, s: [0.16, 0.3], end: 1.2, life: [0.7, 1.4], c: [[0.3, 1.5, 1.1]], c2: [0.06, 0.3, 0.8], a: 0.85, add: 0.55, back: 0.6, spread: 0.6, drag: 1.8, grav: 1.2, spin: -5, turb: 0.5, fadeIn: 0.12 },
      { sp: [P.glow], per: 1, s: [0.08, 0.14], end: 0.4, life: [0.6, 1.2], c: [[0.5, 1.8, 1.4]], add: 0.9, back: 0.5, spread: 1.2, drag: 2, grav: 0.8, turb: 0.5 },
    ] },
  jackpot: { core: [2.4, 2.1, 1.1], mid: [1.7, 1, 0.12], outer: [1, 0.35, 0.02], len: 1.05, width: 0.16, glow: [1.4, 0.8, 0.1],
    rib: { style: RB.soft, w: 0.16, life: 0.4, c: [1.4, 0.75, 0.08], a: 0.6, add: 0.6 },
    em: [
      { sp: [P.coin], per: 2.6, s: [0.08, 0.13], end: 1, life: [0.8, 1.4], c: [[1.25, 0.78, 0.08], [1.3, 0.92, 0.25]], add: 0, back: 1.3, spread: 1.7, drag: 0.7, grav: -5, spin: 8, mode: 1, out: 0.85 },
      { sp: [P.twinkle], per: 1.8, s: [0.06, 0.12], end: 0.3, life: [0.3, 0.7], c: [[2, 1.6, 0.6]], add: 0.85, back: 1, spread: 1.4, drag: 2, mode: 3 },
    ] },
};
