import type { World } from '../sim/world';
import { HOOP } from '../sim/hoop';
// The one place that says where to score. Other modes can give a world its own targets with setGoals().
export interface Goal {
  kind: 'mouth' | 'ring';       // mouth: upright opening in an end wall. ring: flat hoop, scored from above
  x: number; y: number; z: number;   // middle of the opening
  w: number; h: number;         // half width and height of a mouth; w is the radius of a ring
}
const custom = new WeakMap<World, [Goal, Goal]>(), made = new WeakMap<World, [Goal, Goal]>();
// goals[t] is the goal that team t defends.
export function setGoals(w: World, goals: [Goal, Goal]) { custom.set(w, goals); }
export function goalsOf(w: World): [Goal, Goal] {
  const c = custom.get(w) || made.get(w);
  if (c) return c;
  const s = w.arena.shape;
  if (w.rules.hoops) { const y = s.hy - HOOP.back, r: [Goal, Goal] = [{ kind: 'ring', x: 0, y: -y, z: HOOP.z, w: HOOP.r, h: 0 }, { kind: 'ring', x: 0, y, z: HOOP.z, w: HOOP.r, h: 0 }]; made.set(w, r); return r; }
  const W = s.goalD > 0 ? s.goalW : 900, H = s.goalD > 0 ? s.goalH : 640;
  const g: [Goal, Goal] = [{ kind: 'mouth', x: 0, y: -s.hy, z: H / 2, w: W, h: H }, { kind: 'mouth', x: 0, y: s.hy, z: H / 2, w: W, h: H }];
  made.set(w, g); return g;
}
