import type { BotProfile } from './types';
import { clamp } from './util';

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
}
const at = (l: number, pts: [number, number][]) => {
  if (l <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (l <= pts[i][0]) { const [a, x] = pts[i - 1], [b, y] = pts[i]; return x + ((y - x) * (l - a)) / (b - a); }
  return pts[pts.length - 1][1];
};
export function skillFor(p: BotProfile): Skill {
  const l = clamp(p.level, 1, 10);
  const s: Skill = {
    level: l,
    react: Math.round(at(l, [[1, 66], [3, 44], [5, 30], [7, 20], [10, 10]])),
    planEvery: Math.round(at(l, [[1, 26], [4, 18], [7, 13], [10, 10]])),
    read: at(l, [[1, 300], [2, 220], [4, 110], [6, 50], [8, 18], [10, 3]]),
    aim: at(l, [[1, 0.34], [2, 0.26], [4, 0.14], [6, 0.075], [8, 0.035], [10, 0.008]]),
    timing: at(l, [[1, 12], [3, 7], [5, 4], [7, 2], [9, 0.8], [10, 0.3]]),
    slew: at(l, [[1, 0.035], [3, 0.06], [5, 0.1], [7, 0.2], [10, 0.5]]),
    tries: at(l, [[1, 0.15], [4, 0.35], [6, 0.6], [8, 1], [10, 1.5]]),
    slices: Math.round(at(l, [[1, 1], [2, 2], [4, 5], [6, 8], [8, 10], [10, 12]])),
    boostSense: at(l, [[1, 0], [2, 0.25], [4, 0.6], [6, 0.85], [8, 1]]),
    topSpeed: at(l, [[1, 1150], [2, 1350], [3, 1600], [5, 2300]]),
    rotate: at(l, [[1, 0.1], [3, 0.4], [5, 0.8], [6, 1]]),
    jump: l >= 2, dodge: l >= 3, double: l >= 5, aerial: l >= 5.8, fastAerial: l >= 7.5, wall: l >= 5.5, halfFlip: l >= 5.8, speedFlip: l >= 7.3,
    slide: l >= 3, airTune: l >= 6, dribble: l >= 7.5, shadow: at(l, [[1, 0], [4, 0.3], [7, 1]]), travelFlip: l >= 3.5, pass: at(l, [[4, 0], [6, 0.12], [8, 0.3]]),
    wavedash: l >= 8, doubleTap: l >= 9,
  };
  if (p.style === 'aerial') { if (l >= 4.5) s.aerial = s.double = true; if (l >= 6.5) s.fastAerial = true; }
  if (p.style === 'dribbler' && l >= 5) s.dribble = true;
  if (p.style === 'passer') s.pass = Math.max(s.pass, l >= 4 ? 0.5 : 0.2);
  if (p.weakness === 'weakAerial') { s.aerial = s.fastAerial = false; }
  return s;
}
