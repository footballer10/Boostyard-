import type { HudState, MatchOutcome } from '../game/api';
import { Match } from '../game/match';
import { REC_HZ, Recorder } from '../game/recorder';
import type { Clip } from '../game/recorder';
import { BALL_N } from '../game/snapshot';
import type { Script } from '../game/session';
import type { ArenaId, CarInfo } from '../game/types';
import type { SimEvent } from '../sim/world';
import { Pilot } from './pilot';
import type { Gate, Line } from './pilot';
// Time trials: eight courses of rings against the clock. Times are whole milliseconds, lower is better.
export interface Course { id: string; name: string; blurb: string; arena: ArenaId; level: 1 | 2 | 3 | 4 | 5; kind: string; start: [x: number, y: number, yawDeg: number]; fuel: number /* boost per ring */; gates: Gate[]; dev: number; lines: Line[] }
const G = (r: number, l: [number, number, number][]): Gate[] => l.map(([x, y, z]) => ({ x, y, z, r: z > 200 ? Math.round(r * 1.4) : r }));      // rings off the ground are bigger
// Missed one? Drive on: reaching any of the next few rings counts, and each ring left out costs time.
export const SKIP = 3, MISS = 3000;
const reach = (c: Course, from: number, x: number, y: number, z: number, extra: number) => { for (let i = from; i <= Math.min(from + SKIP, c.gates.length - 1); i++) { const g = c.gates[i]; if (Math.hypot(x - g.x, y - g.y, z - g.z) <= g.r + extra) return i; } return -1; };;
export const COURSES: Course[] = [
  { id: 'lap', name: 'Sunday Lap', kind: 'Ground', blurb: 'One wide lap around the pitch. Hold the boost and pick a clean line.', arena: 'sunset', level: 1, start: [-2700, -2600, 90], fuel: 20, gates: G(270, [[-2700, -600, 110], [-2700, 1700, 110], [-1500, 3700, 110], [700, 4000, 110], [2600, 2500, 110], [2700, 200, 110], [2500, -2300, 110], [800, -3900, 110], [-1500, -3700, 110], [-2700, -2000, 110]]), dev: 10450, lines: [[125,-35,2300,1155,1350],[38,-26,2300,1269,1396],[203,0,2300,749,1350],[54,5,2300,1100,1350],[34,40,2300,1066,1350],[-167,87,2300,1100,1571],[203,-4,2300,1476,1341],[203,35,2300,943,1350],[203,-39,2300,417,2300],[-36,10,2300,1192,1350]] },
  { id: 'weave', name: 'Night Weave', kind: 'Ground', blurb: 'Left, right, left. Smooth hands are faster than full speed.', arena: 'neon', level: 2, start: [0, -4500, 90], fuel: 16, gates: G(240, [[-700, -3200, 110], [700, -1900, 110], [-700, -600, 110], [700, 700, 110], [-700, 2000, 110], [300, 3500, 110], [2300, 3500, 110], [2900, 1800, 110], [1900, 300, 110], [2900, -1200, 110], [1900, -2700, 110], [0, -3900, 110]]), dev: 15550, lines: [[175,-20,2300,2160,1316],[-146,67,2125,300,743],[180,-24,1739,2400,827],[-180,83,2101,1821,920],[180,-59,2278,1544,1350],[-169,10,2300,1280,1462],[180,-27,2300,1262,2116],[180,100,2277,1602,2164],[-180,180,2255,1993,1890],[180,78,1879,1661,1587],[-180,4,2300,1587,1688],[-17,-52,2300,539,1027]] },
  { id: 'hairpins', name: 'Canyon Hairpins', kind: 'Ground', blurb: 'Tight turns, and one ring is hiding inside each goal. Slide!', arena: 'canyon', level: 3, start: [-2400, -3000, 90], fuel: 16, gates: G(230, [[-2400, 0, 110], [-1200, 2400, 110], [0, 5350, 130], [900, 3000, 110], [2600, 1900, 110], [1300, 300, 110], [2600, -1300, 110], [900, -2900, 110], [0, -5350, 130], [-900, -3000, 110], [-2400, -1500, 110]]), dev: 17483, lines: [[173,111,2240,587,1165],[41,-172,2300,1259,1394],[146,-41,2300,305,2300],[-165,167,1876,1218,1428],[173,159,2054,425,700],[-172,122,2035,308,1097],[173,-167,1814,821,1230],[-163,46,2300,1577,2193],[165,-110,2201,1108,700],[-172,173,2300,398,1398],[0,76,2300,1713,1435]] },
  { id: 'wave', name: 'Snow Wave', kind: 'Walls', blurb: 'Ride the side walls up and down like a wave. Speed keeps you up there.', arena: 'snow', level: 2, start: [1200, -3600, 60], fuel: 22, gates: G(260, [[2900, -2500, 110], [4000, -1500, 800], [4000, -300, 1300], [4000, 900, 700], [4000, 2100, 1200], [2700, 3500, 110], [0, 4200, 110], [-2700, 3500, 110], [-4000, 2100, 900], [-4000, 700, 1400], [-4000, -700, 700], [-2700, -2300, 110]]), dev: 12075, lines: [[154,-195,2300,1106,839],[170,-1,2300,990,1120],[-118,-159,1563,1158,1576],[186,248,2122,1859,1266],[121,-141,2300,2571,1303],[195,88,2150,945,1233],[-171,-32,2300,1020,1960],[-178,165,2300,300,1562],[124,15,2300,1442,1914],[-213,-139,1977,813,2005],[-30,-273,2277,1790,2300],[-195,-176,2300,1167,1592]] },
  { id: 'overtop', name: 'Over the Top', kind: 'Ceiling', blurb: 'Up one wall, touch the roof, then fall across the whole pitch. Twice.', arena: 'orbital', level: 3, start: [0, -3600, 40], fuel: 30, gates: G(280, [[1700, -2600, 110], [4000, -1600, 900], [2700, -1000, 1920], [900, -400, 1650], [-900, 200, 1200], [-2600, 800, 600], [-3000, 2500, 110], [-1200, 3700, 110], [1400, 3500, 110], [4000, 2300, 900], [2700, 1700, 1920], [900, 1000, 1650], [-900, 300, 1200], [-2600, -400, 600]]), dev: 17333, lines: [[-50,-58,2300,781,1350],[23,-63,2283,941,1350],[-173,-27,2300,300,1355],[18,-187,2300,1255,1395],[-139,-23,2300,1427,1430],[213,13,2300,1376,1356],[210,-16,1914,890,1235],[194,23,2300,300,1681],[210,4,2300,955,1528],[44,132,2300,840,1189],[-262,155,2213,594,1281],[-24,-6,1809,1634,1813],[104,-125,2263,723,1444],[13,43,900,2052,1049]] },
  { id: 'hops', name: 'Reef Hops', kind: 'Jumps', blurb: 'Every second ring floats. Jump early, land straight, keep rolling.', arena: 'reef', level: 2, start: [-2500, -4000, 90], fuel: 25, gates: G(260, [[-2500, -2400, 110], [-2500, -500, 380], [-2300, 1500, 110], [-900, 3300, 420], [900, 3300, 110], [2500, 1700, 450], [2700, -100, 110], [2300, -2200, 480], [700, -3700, 110]]), dev: 10342, lines: [[12,-23,2034,865,1182],[199,150,2184,661,2244],[195,-61,2300,1052,1719],[-7,-273,2196,722,1129],[-34,-2,1974,358,1212],[229,-81,1991,2530,825],[-141,-4,2192,1055,1746],[273,-186,2253,1972,1740],[103,195,2300,927,1903]] },
  { id: 'ladder', name: 'Garden Ladder', kind: 'Air', blurb: 'Climb from ring to ring without landing, turn around and do it again.', arena: 'garden', level: 4, start: [0, -4500, 90], fuel: 40, gates: G(280, [[0, -3000, 110], [0, -1600, 500], [150, -300, 900], [-150, 1000, 1150], [100, 2300, 1000], [0, 3700, 500], [1900, 3900, 110], [2600, 2300, 450], [2300, 800, 900], [2600, -800, 1100], [2300, -2400, 750], [1500, -4000, 110]]), dev: 11708, lines: [[-161,-56,2226,1188,1308],[-121,-27,2198,1484,1143],[-62,0,1694,788,1365],[-76,-14,2199,1200,1219],[39,11,1950,1068,1348],[170,4,2283,759,1636],[101,17,1467,1677,1392],[210,-1,1473,2151,1390],[-239,-191,1370,1205,1424],[212,-177,1321,2043,768],[252,66,900,1534,1535],[201,151,1998,835,1236]] },
  { id: 'tour', name: 'The Grand Tour', kind: 'Everything', blurb: 'Pitch, wall, roof and sky in one run. Good luck.', arena: 'volcano', level: 5, start: [-2600, -3600, 90], fuel: 35, gates: G(270, [[-2600, -1500, 110], [-1500, 500, 450], [0, 2600, 110], [2300, 3200, 110], [4000, 2000, 900], [2700, 1300, 1920], [900, 600, 1650], [-900, -100, 1200], [-2600, -800, 600], [-2900, -2600, 110], [-700, -3900, 110], [1500, -3300, 450], [2700, -1500, 110], [2400, 400, 500], [1300, 2100, 900], [200, 3900, 500]]), dev: 19708, lines: [[203,53,2275,1566,1343],[123,145,2237,1294,1370],[-34,-22,2300,1100,1350],[9,-62,2300,1100,1232],[-145,37,2263,873,1704],[133,116,2300,399,2300],[-27,-212,2300,2421,1796],[29,-187,1573,687,1376],[-278,-68,2300,528,1536],[-133,-4,2257,1035,1892],[6,90,2300,883,1602],[103,-258,2162,1842,729],[23,-194,2159,316,1030],[-218,-178,2300,1352,977],[230,-280,1438,1728,1694],[-21,-62,2221,1564,1156]] },
];
export const flies = (g: Gate) => g.z > 200 && g.z < 1800 && Math.abs(g.x) < 3800;
export const course = (id: string) => COURSES.find((c) => c.id === id);
export const trialBoard = (id: string) => `trial:${id}`;
export const TRIAL_MEDALS = ['Bronze', 'Silver', 'Gold', 'Developer'];
// Times to beat, slowest first. Gold needs a clean run, the developer time needs a great one.
export const targets = (c: Course): number[] => (c.gates.filter((g) => g.z > 200).length > 3 ? [3.2, 2.1, 1.45] : [2.4, 1.75, 1.3]).map((k) => c.dev * k).map((t) => Math.ceil(t / 500) * 500).concat(c.dev);
export const trialRank = (t: number[], ms: number) => (ms > 0 ? t.filter((x) => ms <= x).length : 0);
export const trialMedal = (c: Course, ms: number) => (ms > 0 ? targets(c).filter((t) => ms <= t).length : 0);
export const clockText = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.${String(Math.floor(ms % 1000)).padStart(3, '0')}`; };
export const deltaText = (ms: number) => `${ms < 0 ? '-' : '+'}${(Math.abs(ms) / 1000).toFixed(2)}`;

// Every ring faces along the road from the one before to the one after.
const facing = (c: Course) => c.gates.map((g, i) => { const a = c.gates[i - 1] || { x: c.start[0], y: c.start[1], z: 110 }, b = c.gates[i + 1] || g, u = [g.x - a.x, g.y - a.y, g.z - a.z], w = [b.x - g.x, b.y - g.y, b.z - g.z], l = Math.hypot(...u) || 1, k = Math.hypot(...w) || 1, n = u.map((x, j) => x / l + w[j] / k), L = Math.hypot(...n) || 1; return { ...g, nx: n[0] / L, ny: n[1] / L, nz: n[2] / L }; });
const T = 1000 / 120;
export type Cue = 3 | 2 | 1 | 0 | 'ring' | 'finish' | 'best';
export class TrialScript implements Script {
  hint = ''; done = false; result: MatchOutcome['drill']; noBall = true; cues: Cue[] = []; ring = 0; ticks = 0; missed = 0; wait: number; splits: number[] = []; markers: (Gate & { on: boolean; nx: number; ny: number; nz: number })[];
  trial: NonNullable<HudState['trial']>; onFinish: ((ms: number, splits: number[]) => void) | null = null; onStart: ((m: Match) => void) | null = null; private shown = 9; private state: 'ready' | 'go' | 'end' = 'ready'; private chip = 0;
  // against = split times of the ghost being raced
  constructor(readonly c: Course, private against: number[] = [], public best = 0) { this.wait = 3; this.markers = facing(c).map((g) => ({ ...g, on: true })); this.trial = { name: c.name, ms: 0, ring: 0, rings: c.gates.length, delta: '', ahead: false, best, medal: 0, state: 'ready', targets: targets(c) }; }
  get ms() { return Math.round(this.ticks * T) + this.missed * MISS; }
  start(m: Match) { this.line(m, 3); }
  reset(m: Match) { this.line(m, this.state === 'ready' && this.wait > 1.4 ? this.wait : 1.2); }
  setGhost(splits: number[]) { this.against = splits; }
  private line(m: Match, wait: number) {
    const w = m.world, c = w.cars[0], [x, y, yaw] = this.c.start; c.place(x, y, 17, (yaw * Math.PI) / 180, 100); w.resetBall(0, 0, 93); w.ballGone = true; for (const p of w.pads) p.cd = 0;
    this.ring = this.ticks = this.missed = 0; this.splits = []; this.wait = wait; this.shown = 9; this.state = 'ready'; this.chip = 0; this.cues.length = 0; for (const g of this.markers) g.on = true; Object.assign(this.trial, { ms: 0, ring: 0, delta: '', best: this.best, medal: trialMedal(this.c, this.best), state: 'ready' }); this.hint = '';
  }
  event(_e: SimEvent) { /* only the rings matter */ }
  // The car stays on its spot until the start; boost and throttle can be held already.
  before(m: Match) { if (this.state !== 'ready') return; const c = m.world.cars[0]; Object.assign(c.controls, { throttle: 0, steer: 0, jump: false, boost: false, slide: false, pitch: 0, yaw: 0, roll: 0 }); c.jumpHeld = true; }
  tick(m: Match) {
    const w = m.world, c = w.cars[0], h = this.trial; w.ballGone = true;
    if (this.state === 'ready') {
      this.wait -= 1 / 120; const n = Math.ceil(this.wait - 1e-6); if (n !== this.shown && n >= 1 && n <= 3) { this.cues.push(n as Cue); } this.shown = n;
      if (this.wait <= 1e-6) { this.state = h.state = 'go'; this.cues.push(0); this.onStart?.(m); } return;
    }
    if (this.state === 'end') { if ((this.wait -= 1 / 120) <= 0) this.done = true; return; }
    this.ticks++; h.ms = this.ms; if (this.chip > 0 && (this.chip -= 1 / 120) <= 0) h.delta = '';
    const at = reach(this.c, this.ring, c.px, c.py, c.pz, 40); if (at < 0) return; const left = at - this.ring; this.missed += left; h.ms = this.ms;
    while (this.ring <= at) { this.markers[this.ring++].on = false; this.splits.push(this.ms); } h.ring = this.ring; c.boost = Math.min(100, c.boost + this.c.fuel);
    const vs = this.against[this.ring - 1]; if (vs) { h.delta = deltaText(this.ms - vs); h.ahead = this.ms <= vs; this.chip = 1.6; } if (left) { h.delta = `Missed ${left > 1 ? `${left} rings` : 'a ring'}, +${(left * MISS) / 1000} s`; h.ahead = false; this.chip = 1.8; }
    if (this.ring < this.c.gates.length) { this.cues.push('ring'); return; }
    const t = this.ms, better = !this.best || t < this.best; this.state = h.state = 'end'; this.wait = 2.4; h.medal = trialMedal(this.c, t); this.result = { medal: Math.min(3, h.medal) as 0 | 1 | 2 | 3, score: t, best: better }; if (better) this.best = t; this.cues.push('finish'); if (better) this.cues.push('best'); this.onFinish?.(t, [...this.splits]);
  }
}
// Drives a course with the developer's lines. Used by the tests and to make the developer ghost.
export function pilotFor(c: Course, lines = c.lines) { const p = new Pilot(c.gates, lines); return { controls: (m: Match, s: TrialScript) => p.think(m.world.cars[0], s.ring, (i) => flies(c.gates[i])) }; }
// The developer's run as a ghost, driven on the spot (about a twentieth of a second). Null if this browser's sums come out differently and the run goes wrong.
export function devRun(c: Course, info: CarInfo): { ms: number; splits: number[]; clip: Clip } | null {
  const m = new Match({ arena: c.arena, mode: 'soccar', minutes: 0, freeplay: true, seed: 1, cars: [info] }), s = new TrialScript(c), p = pilotFor(c), rec = new Recorder(1, m.world.pads.length); let k = 0; s.start(m); s.wait = 0.01; s.onStart = () => { rec.clear(); k = 0; };
  for (let i = 0; i < 120 * 90 && !s.result; i++) { Object.assign(m.world.cars[0].controls, p.controls(m, s)); s.before(m); m.tick(); s.tick(m); m.world.events.length = 0; m.out.length = 0; if (k++ % 2 === 0) rec.add(m.world, m.time); }
  return s.result ? { ms: s.result.score, splits: [...s.splits], clip: rec.clip(0, rec.length, { name: `trial:${c.id}`, arena: c.arena, mode: 'soccar', cars: [info], ballRadius: 91.25 }) } : null;
}
// Reads the time out of a shared run by following the car through the rings, so nobody has to trust the sender's word.
export function readRun(c: Course, clip: Clip): { ms: number; splits: number[] } | null {
  if (clip.cars.length !== 1) return null; const o = 1 + BALL_N, n = Math.floor(clip.data.length / clip.size), splits: number[] = [];
  let missed = 0;
  for (let f = 0; f < n && splits.length < c.gates.length; f++) {
    const a = f * clip.size + o, k = splits.length, last = c.gates.length - 1, at = reach(c, k, clip.data[a], clip.data[a + 1], clip.data[a + 2], k === last ? 125 : 45); if (at < 0) continue;
    missed += at - k; while (splits.length <= at) splits.push(Math.round((f * 1000) / REC_HZ) + missed * MISS);
  }
  if (splits.length !== c.gates.length) return null; const said = Number(clip.name.split(':')[2]), seen = splits[splits.length - 1], ms = Math.abs(said - seen) <= 70 ? said : seen; splits[splits.length - 1] = ms; return { ms, splits };      // the exact time travels in the name and has to fit
}
