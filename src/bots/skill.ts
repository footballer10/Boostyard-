import type { BotProfile } from './types';
import { clamp } from './util';
import { T as K } from './tune';

// Everything that makes a level 1 different from a level 10. No level gets extra speed, boost or grip.
export interface Skill {
  level: number;
  react: number;          // ticks before a change of the ball's path is noticed
  planEvery: number;      // ticks between decisions
  read: number;           // how wrong it judges the ball, units per second of looking ahead
  aim: number;            // aiming fault, radians
  timing: number;         // jump timing fault, ticks
  slew: number;           // how fast the steering key can move, per tick
  tries: number;          // how carefully it picks a jump (moves tried in the head per tick)
  slices: number;         // how many meeting points it compares
  boostSense: number;     // 0..1 how well it uses boost
  topSpeed: number;       // speed it is comfortable with when it isn't sure
  rotate: number;         // 0..1 how well it plays its role in a team
  jump: boolean; dodge: boolean; double: boolean; aerial: boolean; fastAerial: boolean; wall: boolean; halfFlip: boolean; speedFlip: boolean;
  slide: boolean; airTune: boolean; dribble: boolean; shadow: number; travelFlip: boolean; pass: number; wavedash: boolean; doubleTap: boolean;
  dodgeOdds: number;                      // still learning to flip into the ball: how often it dares to
  saveHigh: number; saveAir: number;      // how often a double jump, or flying, comes to mind for a shot at the own goal (decided once per shot)
}
const at = (l: number, pts: [number, number][]) => {
  if (l <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (l <= pts[i][0]) { const [a, x] = pts[i - 1], [b, y] = pts[i]; return x + ((y - x) * (l - a)) / (b - a); }
  return pts[pts.length - 1][1];
};
// Level on the box against how good it really is: spaced so that every level beats the one below about three times in four.
const REAL: [number, number][] = [[1, 1], [2, 2.15], [3, 2.96], [4, 3.02], [5, 4.55], [6, 5.5], [7, 6.3], [8, 7.3], [9, 9], [10, 10]];
export function skillFor(p: BotProfile): Skill {
  const l = at(clamp(p.level, 1, 10), REAL);
  const s: Skill = {
    level: l,
    react: Math.round(at(l, [[1, 66], [3, 46], [5, 32], [7, 25], [8, 21], [9, 15], [10, 8]])),
    planEvery: Math.round(at(l, [[1, 26], [4, 19], [7, 14], [9, 11], [10, 8]])),
    read: at(l, [[1, 300], [2, 230], [3, 185], [4, 140], [5, 105], [6, 80], [7, 60], [8, 42], [9, 22], [10, 2]]),
    aim: at(l, [[1, 0.34], [2, 0.27], [3, 0.22], [4, 0.17], [5, 0.135], [6, 0.105], [7, 0.082], [8, 0.06], [9, 0.035], [10, 0.005]]),
    timing: at(l, [[1, 12], [3, 8], [5, 5], [7, 3], [8, 2.2], [9, 1.2], [10, 0.2]]),
    slew: at(l, [[1, 0.035], [3, 0.06], [5, 0.1], [7, 0.2], [10, 0.5]]),
    tries: at(l, [[1, 0.15], [4, 0.35], [6, 0.55], [8, 0.9], [9, 1.2], [10, 2]]),
    slices: Math.round(at(l, [[1, 1], [2, 2], [4, 5], [6, 8], [8, 10], [10, 12]])),
    boostSense: at(l, [[1, 0], [2, 0.25], [4, 0.6], [6, 0.85], [8, 1]]),
    topSpeed: at(l, [[1, 1150], [2, 1350], [3, 1600], [5, 2300]]),
    rotate: at(l, [[1, 0.1], [3, 0.4], [5, 0.8], [6, 1]]),
    jump: l >= 2, dodge: l >= 3, double: l >= 4, aerial: l >= 5.2, fastAerial: l >= 7.5, wall: l >= 5.5, halfFlip: l >= 5.2, speedFlip: l >= 7.8,
    slide: l >= 3, airTune: l >= 6, dribble: l >= 7.5, shadow: at(l, [[1, 0], [4, 0.3], [7, 1]]), travelFlip: l >= 3.5, pass: at(l, [[4, 0], [6, 0.12], [8, 0.3]]),
    wavedash: l >= 8, doubleTap: l >= 9,
    dodgeOdds: l >= 3 ? 1 : at(l, [[2.7, 0], [2.96, 0.3]]),
    saveHigh: at(l, K.saveHigh), saveAir: at(l, K.saveAir),
  };
  if (p.style === 'aerial') { if (l >= 3.9) s.aerial = s.double = true; if (l >= 5.8) s.fastAerial = true; }
  if (p.style === 'dribbler' && l >= 4) s.dribble = true;
  if (p.style === 'passer') s.pass = Math.max(s.pass, l >= 3 ? K.passLove : 0.3);
  if (p.weakness === 'weakAerial') { s.aerial = s.fastAerial = false; }
  return s;
}
