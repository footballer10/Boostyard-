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
    { sp: [P.flame, P.flame2], per: 3.64, s: [0.13, 0.2], end: 0.35, life: [0.22, 0.42], c: [mid], c2: outer, a: 0.85, add: 0.4, back: 3, spread: 0.9, stretch: 0.02, drag: 2, out: 0.3, grow: 1 },
    { sp: [P.ember], per: 1.54, s: [0.02, 0.045], end: 0.4, life: [0.4, 0.9], c: [core], c2: mid, add: 0.8, back: 2, spread: 2.2, drag: 1.4, grav: 1.5, grow: 1, turb: 0.2 },
    { sp: [P.puff, P.puff2], per: 0.98, s: [0.1, 0.14], end: 2.6, life: [0.5, 0.85], c: [smoke], a: 0.26, add: 0, back: 1, spread: 0.4, drag: 2, grav: 0.8, spin: 0.8, fadeIn: 0.25, out: 0.2 },
  ],
});
export const CLASSIC: readonly TrailDef[] = [
  classic([0.55, 1.25, 2.2], [0.02, 0.32, 1.9], [0.01, 0.05, 1], [0.3, 0.38, 0.7]),
  classic([2.2, 1.3, 0.35], [1.8, 0.4, 0.02], [1, 0.05, 0.01], [0.6, 0.42, 0.36]),
];
export const CLASSIC_EASY: readonly TrailDef[] = [
  classic([0.45, 0.9, 2.3], [0.02, 0.16, 1.9], [0.01, 0.03, 1], [0.28, 0.34, 0.7]),
  classic([2, 1.8, 0.6], [1.7, 1.02, 0.02], [1, 0.42, 0.01], [0.6, 0.54, 0.36]),
];
export const TRAIL_DEFS: Record<string, TrailDef> = {
  comet: { core: [1.152, 1.512, 1.656], mid: [0.252, 0.864, 1.224], outer: [0.12, 0.4, 1], len: 1.1, width: 0.15, glow: [0.164, 0.656, 0.984],
    rib: { style: RB.soft, w: 0.26, life: 0.75, c: [0.18, 0.697, 1.066], a: 0.6, add: 0.7 },
    em: [
      { sp: [P.glow], per: 2.1, s: [0.2, 0.3], end: 0.3, life: [0.4, 0.7], c: [[0.246, 0.738, 1.148]], c2: [0.08, 0.2, 0.9], a: 0.5, add: 0.9, back: 1, spread: 0.4 },
      { sp: [P.shard], per: 3.08, s: [0.04, 0.09], end: 0.6, life: [0.5, 1.1], c: [[0.451, 0.82, 1.025]], add: 0.3, back: 1.5, spread: 1.6, drag: 1, grav: -1.6, spin: 5 },
    ] },
  snow: { core: [1.224, 1.368, 1.44], mid: [0.574, 0.779, 1.066], outer: [0.4, 0.65, 1], len: 0.9, width: 0.15, glow: [0.5, 0.7, 1], flame: 3,
    em: [
      { sp: [P.puff, P.puff2], per: 2.8, s: [0.12, 0.18], end: 1.9, life: [0.35, 0.6], c: [[0.656, 0.754, 0.902]], c2: [0.5, 0.7, 1], a: 0.6, add: 0, back: 1.5, spread: 0.6, drag: 2, spin: 1 },
      { sp: [P.snow, P.snow2], per: 3.92, s: [0.08, 0.16], end: 0.85, life: [0.8, 1.7], c: [[0.697, 0.902, 1.107], [0.492, 0.779, 1.148]], add: 0.25, back: 0.8, spread: 1.5, drag: 1.6, grav: -1, spin: 2, turb: 0.35, out: 0.6 },
    ] },
  bubbles: { core: [1.008, 1.44, 1.512], mid: [0.164, 0.779, 1.066], outer: [0.574, 0.246, 0.984], len: 0.8, width: 0.15, glow: [0.2, 0.8, 1], flame: 3,
    em: [
      { sp: [P.bubble], per: 4.2, s: [0.08, 0.24], end: 1.25, life: [0.7, 1.5], c: [[0.287, 0.82, 1.066], [0.82, 0.41, 0.984], [0.41, 0.984, 0.656]], add: 0.35, back: 1, spread: 1.3, drag: 2.2, grav: 1.5, turb: 0.3, out: 0.9, spin: 0.2 },
      { sp: [P.bubble], per: 4.2, s: [0.03, 0.07], end: 1, life: [0.4, 0.9], c: [[0.574, 0.984, 1.148]], add: 0.4, back: 2, spread: 1.8, drag: 2, grav: 2, out: 0.8 },
    ] },
  petals: { core: [1.44, 1.008, 1.152], mid: [1.23, 0.287, 0.574], outer: [0.9, 0.12, 0.42], len: 1, width: 0.15, glow: [0.902, 0.246, 0.451],
    rib: { style: RB.soft, w: 0.16, life: 0.4, c: [0.902, 0.205, 0.451], a: 0.55, add: 0.6 },
    em: [
      { sp: [P.petal], per: 6.3, s: [0.08, 0.15], end: 0.9, life: [0.9, 2], c: [[1, 0.42, 0.62], [1, 0.62, 0.76], [0.95, 0.22, 0.45]], add: 0, back: 1.2, spread: 1.9, drag: 1.5, grav: -1.3, spin: 4, mode: 1, turb: 0.4, out: 0.7 },
    ] },
  pixels: { core: [1.584, 1.44, 0.648], mid: [1.224, 0.54, 0.029], outer: [0.984, 0.066, 0.098], len: 1.2, width: 0.2, glow: [1.148, 0.41, 0.041], flame: 1,
    em: [
      { sp: [P.pixel], per: 5.6, s: [0.09, 0.15], end: 0.2, life: [0.3, 0.7], c: [[1.312, 0.984, 0.098]], c2: [0.902, 0.049, 0.098], add: 0.1, back: 2, spread: 1.4, drag: 2, upright: true, grow: 1, out: 0.95 },
      { sp: [P.pixel], per: 2.24, s: [0.05, 0.09], end: 0.6, life: [0.7, 1.2], c: [[0.902, 0.082, 0.369], [0.164, 0.574, 1.148]], add: 0.1, back: 1, spread: 1.8, drag: 1.5, grav: 1.5, upright: true, out: 0.95 },
    ] },
  hearts: { core: [1.584, 0.936, 1.08], mid: [1.224, 0.101, 0.288], outer: [1, 0.02, 0.2], len: 1, width: 0.16, glow: [1.066, 0.098, 0.287],
    rib: { style: RB.soft, w: 0.14, life: 0.35, c: [1.148, 0.082, 0.287], a: 0.5, add: 0.6 },
    em: [{ sp: [P.heart], per: 3.64, s: [0.1, 0.2], end: 1.15, life: [0.7, 1.4], c: [[0.902, 0.025, 0.115], [0.943, 0.18, 0.41], [0.85, 0.05, 0.5]], add: 0.05, back: 1, spread: 1.3, drag: 1.8, grav: 1.4, upright: true, jit: 0.4, turb: 0.25, fadeIn: 0.08, out: 0.7 }] },
  confetti: { core: [1.44, 1.368, 1.008], mid: [1.23, 0.656, 0.123], outer: [0.984, 0.123, 0.41], len: 0.95, width: 0.15, glow: [0.902, 0.492, 0.164],
    em: [{ sp: [P.card], per: 9.8, s: [0.05, 0.095], end: 1, life: [0.9, 1.9], c: PARTY, add: 0, back: 2, spread: 2.4, drag: 1.7, grav: -2.4, spin: 9, mode: 1, turb: 0.35, out: 0.8 }] },
  halo: { core: [1.44, 1.44, 1.44], mid: [0.738, 0.779, 0.984], outer: [0.5, 0.5, 0.75], len: 0.9, width: 0.15, glow: [0.7, 0.75, 1],
    em: [
      { sp: [P.donut], per: 1.19, s: [0.16, 0.18], end: 3, life: [0.8, 1.05], c: [[0.92, 0.94, 1]], c2: [0.62, 0.66, 0.85], a: 0.85, add: 0, back: 0.6, spread: 0.05, drag: 2, ring: true, spin: 1.2, out: 0.3, grow: 1.7 },
      { sp: [P.puff], per: 1.96, s: [0.08, 0.12], end: 0.6, life: [0.25, 0.4], c: [[0.9, 0.9, 1]], a: 0.6, add: 0, back: 2, spread: 0.3, drag: 2 },
    ] },
  notes: { core: [1.44, 1.152, 1.584], mid: [0.576, 0.144, 1.224], outer: [0.082, 0.328, 1.066], len: 0.95, width: 0.15, glow: [0.492, 0.164, 0.984],
    rib: { style: RB.soft, w: 0.09, life: 0.6, c: [0.492, 0.123, 1.23], a: 0.6, add: 0.6 },
    em: [{ sp: [P.note, P.note2], per: 2.66, s: [0.15, 0.24], end: 1.1, life: [0.8, 1.4], c: [[0.082, 0.82, 1.066], [0.984, 0.164, 0.738], [1.066, 0.697, 0.082], [0.41, 0.205, 1.23]], add: 0.1, back: 0.8, spread: 1.2, drag: 1.8, grav: 1.6, upright: true, jit: 0.35, turb: 0.4, fadeIn: 0.08, out: 0.7 }] },
  ink: { core: [0.5, 0.3, 1], mid: [0.09, 0.035, 0.26], outer: [0.02, 0.01, 0.07], len: 0.85, width: 0.19, glow: [0.12, 0.05, 0.4], flame: 3,
    rib: { style: RB.ink, w: 0.27, life: 0.8, c: [0.045, 0.02, 0.16], a: 0.95, add: 0 },
    em: [
      { sp: [P.ink], per: 2.8, s: [0.07, 0.15], end: 1.3, life: [0.6, 1.1], c: [[0.05, 0.02, 0.18], [0.12, 0.03, 0.36], [0.02, 0.05, 0.22]], add: 0, back: 1.2, spread: 1.4, drag: 1.4, grav: -3.5, out: 0.65 },
      { sp: [P.drop], per: 1.96, s: [0.03, 0.06], end: 0.7, life: [0.5, 0.9], c: [[0.08, 0.03, 0.3]], add: 0, back: 2, spread: 2.2, drag: 0.6, grav: -7, out: 0.8 },
    ] },
  plasma: { core: [1.728, 1.224, 1.8], mid: [0.936, 0.086, 1.368], outer: [0.205, 0.033, 1.066], len: 1.35, width: 0.19, glow: [0.738, 0.082, 1.23],
    rib: { style: RB.flame, w: 0.24, life: 0.45, c: [0.684, 0.058, 1.224], a: 0.85, add: 0.6 },
    em: [
      { sp: [P.wisp], per: 2.52, s: [0.14, 0.24], end: 1.5, life: [0.3, 0.55], c: [[1.08, 0.216, 1.296]], c2: [0.123, 0.082, 1.148], a: 0.85, add: 0.7, back: 1.4, spread: 0.7, drag: 2, spin: 9 },
      { sp: [P.twinkle], per: 1.26, s: [0.08, 0.15], end: 0.2, life: [0.3, 0.6], c: [[1.08, 0.576, 1.44]], add: 0.85, back: 1, spread: 1.6, drag: 2, spin: 3, grow: 1 },
    ] },
  toxic: { core: [1.152, 1.656, 0.432], mid: [0.287, 1.189, 0.041], outer: [0.05, 0.6, 0.1], len: 0.95, width: 0.17, glow: [0.246, 0.984, 0.066], flame: 3,
    rib: { style: RB.ink, w: 0.17, life: 0.55, c: [0.22, 0.95, 0.04], a: 0.9, add: 0.15 },
    em: [
      { sp: [P.drop], per: 3.36, s: [0.05, 0.13], end: 0.5, life: [0.6, 1.1], c: [[0.246, 1.025, 0.041], [0.451, 1.066, 0.033]], c2: [0.05, 0.55, 0.12], add: 0.05, back: 1, spread: 1.4, drag: 0.6, grav: -8, out: 0.8, grow: 1 },
      { sp: [P.puff, P.puff2], per: 1.4, s: [0.12, 0.18], end: 2.1, life: [0.6, 1], c: [[0.35, 0.8, 0.15]], c2: [0.12, 0.35, 0.16], a: 0.4, add: 0, back: 0.8, spread: 0.5, drag: 2, grav: 1.4, spin: 1 },
      { sp: [P.bubble], per: 1.12, s: [0.05, 0.1], end: 1.3, life: [0.5, 0.9], c: [[0.574, 1.23, 0.164]], add: 0.3, back: 0.6, spread: 0.8, drag: 2, grav: 2, out: 0.9 },
    ] },
  hologram: { core: [0.864, 1.584, 1.656], mid: [0.041, 0.861, 1.148], outer: [0.738, 0.041, 0.902], len: 0.9, width: 0.14, glow: [0.041, 0.738, 0.984],
    rib: { style: RB.holo, w: 0.24, life: 0.8, c: [0.041, 0.779, 1.107], a: 0.75, add: 0.6, one: true },
    em: [{ sp: [P.cross, P.pixelO], per: 1.68, s: [0.05, 0.09], end: 0.9, life: [0.4, 0.8], c: [[0.984, 0.082, 0.902], [0.082, 0.902, 1.148]], add: 0.4, spread: 1.1, drag: 2, upright: true, mode: 3, out: 0.8 }] },
  stardust: { core: [1.584, 1.368, 1.008], mid: [0.738, 0.41, 1.312], outer: [0.12, 0.08, 0.8], len: 1.05, width: 0.15, glow: [0.492, 0.287, 0.902],
    rib: { style: RB.soft, w: 0.32, life: 0.8, c: [0.2, 0.1, 0.8], a: 0.6, add: 0.6 },
    em: [
      { sp: [P.twinkle], per: 5.88, s: [0.05, 0.17], end: 0.4, life: [0.5, 1.4], c: [[1.312, 1.066, 0.492], [0.576, 0.72, 1.368], [1.23, 0.574, 1.312]], add: 0.8, back: 0.8, spread: 1.1, drag: 2, turb: 0.25, mode: 3, spin: 1 },
      { sp: [P.star], per: 0.84, s: [0.11, 0.17], end: 0.9, life: [0.7, 1.2], c: [[1.025, 0.697, 0.098]], add: 0.05, back: 0.8, spread: 1.3, drag: 1.6, spin: 4, out: 0.7 },
    ] },
  ribbon: { core: [1.44, 1.44, 1.44], mid: [0.902, 0.738, 0.984], outer: [0.492, 0.246, 0.902], len: 0.8, width: 0.15, glow: [0.7, 0.6, 1],
    rib: { style: RB.rainbow, w: 0.3, life: 0.95, c: W, a: 0.92, add: 0.12, one: true },
    em: [{ sp: [P.twinkle], per: 1.82, s: [0.07, 0.13], end: 0.4, life: [0.4, 0.8], c: [[1.312, 1.312, 1.312]], add: 0.8, back: 0.5, spread: 0.9, drag: 2, mode: 3 }] },
  lava: { core: [1.872, 1.368, 0.432], mid: [1.44, 0.324, 0.022], outer: [0.9, 0.03, 0.01], len: 1.05, width: 0.2, glow: [1.312, 0.287, 0.025], flame: 3,
    rib: { style: RB.flame, w: 0.2, life: 0.4, c: [1.312, 0.23, 0.016], a: 0.9, add: 0.3 },
    em: [
      { sp: [P.ink, P.ember], per: 4.2, s: [0.06, 0.14], end: 0.7, life: [0.7, 1.3], c: [[1.512, 0.54, 0.036]], c2: [0.55, 0.02, 0.01], add: 0.1, back: 1.5, spread: 1.8, drag: 0.5, grav: -9, out: 0.8, grow: 1 },
      { sp: [P.puff, P.puff2], per: 1.54, s: [0.1, 0.16], end: 2.6, life: [0.6, 1.1], c: [[0.35, 0.05, 0.02]], c2: [0.03, 0.025, 0.03], a: 0.55, add: 0, back: 0.8, spread: 0.5, drag: 2, grav: 1.6, spin: 1, fadeIn: 0.1 },
      { sp: [P.rock], per: 0.98, s: [0.04, 0.07], end: 0.9, life: [0.6, 1], c: [[0.12, 0.05, 0.04]], add: 0, back: 1, spread: 2, grav: -9, spin: 9, out: 0.9 },
    ] },
  lightning: { core: [1.512, 1.656, 1.872], mid: [0.252, 0.612, 1.512], outer: [0.098, 0.164, 1.23], len: 1.1, width: 0.15, glow: [0.252, 0.504, 1.368],
    rib: { style: RB.bolt, w: 0.42, life: 0.42, c: [0.216, 0.54, 1.44], a: 1, add: 0.75 },
    em: [
      { sp: [P.bolt], per: 1.26, s: [0.14, 0.24], end: 0.9, life: [0.18, 0.4], c: [[0.648, 1.008, 1.584], [1.312, 1.148, 0.328]], add: 0.4, spread: 1.6, drag: 3, mode: 3, out: 0.7 },
      { sp: [P.spark], per: 2.8, s: [0.025, 0.04], end: 0.5, life: [0.2, 0.45], c: [[0.648, 1.008, 1.728]], add: 0.9, back: 3, spread: 4, drag: 2, stretch: 0.05 },
    ] },
  spirit: { core: [1.224, 1.656, 1.44], mid: [0.098, 1.025, 0.697], outer: [0.03, 0.4, 0.6], len: 1.1, width: 0.16, glow: [0.1, 1, 0.7],
    rib: { style: RB.ink, w: 0.2, life: 0.85, c: [0.06, 0.75, 0.55], a: 0.55, add: 0.6 },
    em: [
      { sp: [P.wisp], per: 2.38, s: [0.16, 0.3], end: 1.2, life: [0.7, 1.4], c: [[0.246, 1.23, 0.902]], c2: [0.06, 0.3, 0.8], a: 0.85, add: 0.55, back: 0.6, spread: 0.6, drag: 1.8, grav: 1.2, spin: -5, turb: 0.5, fadeIn: 0.12 },
      { sp: [P.glow], per: 1.4, s: [0.08, 0.14], end: 0.4, life: [0.6, 1.2], c: [[0.36, 1.296, 1.008]], add: 0.9, back: 0.5, spread: 1.2, drag: 2, grav: 0.8, turb: 0.5 },
    ] },
  jackpot: { core: [1.728, 1.512, 0.792], mid: [1.224, 0.72, 0.086], outer: [1, 0.35, 0.02], len: 1.05, width: 0.16, glow: [1.148, 0.656, 0.082],
    rib: { style: RB.soft, w: 0.16, life: 0.4, c: [1.148, 0.615, 0.066], a: 0.6, add: 0.6 },
    em: [
      { sp: [P.coin], per: 3.64, s: [0.08, 0.13], end: 1, life: [0.8, 1.4], c: [[1.025, 0.64, 0.066], [1.066, 0.754, 0.205]], add: 0, back: 1.3, spread: 1.7, drag: 0.7, grav: -5, spin: 8, mode: 1, out: 0.85 },
      { sp: [P.twinkle], per: 2.52, s: [0.06, 0.12], end: 0.3, life: [0.3, 0.7], c: [[1.44, 1.152, 0.432]], add: 0.85, back: 1, spread: 1.4, drag: 2, mode: 3 },
    ] },
};
