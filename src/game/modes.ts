import type { ArenaShape } from '../sim/arena';
import { SOCCAR } from '../sim/arena';
import { KING, YARD_SHAPE } from '../sim/party';
import { defaultRules, World } from '../sim/world';
import type { MatchRequest } from './api';
import type { MatchConfig } from './match';
export const HOOPS_SHAPE: ArenaShape = { ...SOCCAR, hx: 2967, hy: 3581, h: 1820, corner: 5650, rCorner: 600, rFloor: 260, rCeil: 340, goalD: 0 };
const HOOP_PADS = [[1536, -1024], [-1280, -2304], [0, -2816], [-1536, -1024], [1280, -2304], [-512, 512], [-1536, 1024], [1536, 1024], [1280, 2304], [0, 2816], [512, 512], [512, -512], [-512, -512], [-1280, 2304]];
const HOOP_BIG = [[-2176, 2944], [2176, -2944], [-2176, -2944], [-2432, 0], [2432, 0], [2176, 2944]];
const H = Math.PI / 2, SP = [[-1536, -3000], [1536, -3000], [-256, -2816], [256, -2816], [0, -3150]].map(([x, y]) => ({ x, y, yaw: H }));
export const MODES: Record<MatchRequest['mode'], { name: string; blurb: string }> = {
  soccar: { name: 'Classic', blurb: 'Cars, one ball, two goals.' }, hoops: { name: 'Hoops', blurb: 'Drop the ball into the ring from above.' },
  puck: { name: 'Ice Puck', blurb: 'A flat puck that slides forever.' }, power: { name: 'Power-ups', blurb: 'A new trick every few seconds.' },
  derby: { name: 'Demolition', blurb: 'No ball. Hit the other team. Wrecks 3, hard hits 1, double for the wanted car.' },
  king: { name: 'King of the Ball', blurb: `Keep the golden ball close: a point a second, two on your roof. First to ${KING.target}.` },
  homing: { name: 'Homing Ball', blurb: 'The ball flies for whoever touched it last, faster with every return.' },
};
// Turns the chosen mode into physics rules, an arena shape and boost pads.
export function modeConfig(r: MatchRequest): Partial<MatchConfig> {
  if (r.mode === 'puck') return { rules: { puck: true, ballRadius: 114.25, ballMass: 50, ballFriction: 0.1, ballBounce: 0.3, ...r.rules } };
  if (r.mode === 'power') return { rules: { items: true, ...r.rules } };
  if (r.mode === 'hoops') return {
    shape: HOOPS_SHAPE, rules: { hoops: true, ballRadius: 96.4, ...r.rules },
    makeWorld: (rules) => { const w = new World({ ...defaultRules(), ...rules }, HOOPS_SHAPE, [...HOOP_BIG.map(([x, y]) => ({ x, y, big: true })), ...HOOP_PADS.map(([x, y]) => ({ x, y, big: false }))]); w.spawns = SP; w.respawns = [-1920, -1152, 1920, 1152].map((x) => ({ x, y: -3000 })); return w; },
  };
  if (r.mode === 'homing') return { rules: { homing: true, ...r.rules } };
  // the smaller yard without goals
  if (r.mode === 'derby') return { ...yard({ ...r.rules, derby: true, demos: 'normal', respawn: 1.6, padAmount: 1.6, startBoost: Math.max(50, r.rules?.startBoost ?? 0), bumpPower: 1.25 }), startScore: undefined, goalLimit: r.goalLimit ? 100 : undefined };
  if (r.mode === 'king') return { ...yard({ hitPower: 0.45, ballBounce: 0.45, respawn: 2, ...r.rules, king: true }), startScore: undefined, goalLimit: KING.target };
  return {};
}
const YARD_SP = [[-1200, -2900], [1200, -2900], [-500, -2700], [500, -2700], [0, -3100]].map(([x, y]) => ({ x, y, yaw: H }));
const yard = (rules: MatchConfig['rules']): Partial<MatchConfig> => ({ shape: YARD_SHAPE, rules, makeWorld: (q) => { const w = new World(q, YARD_SHAPE, [...HOOP_BIG.map(([x, y]) => ({ x, y, big: true })), ...HOOP_PADS.map(([x, y]) => ({ x, y, big: false }))]); w.spawns = YARD_SP; w.respawns = [-1920, -900, 900, 1920].map((x) => ({ x, y: -2950 })); return w; } });
export const modeBall = (r: MatchRequest) => (r.mode === 'puck' ? 'puck' : r.mode === 'hoops' ? 'hoop' : r.mode === 'king' ? 'gold' : 'ball') as 'ball' | 'puck' | 'hoop' | 'gold';
