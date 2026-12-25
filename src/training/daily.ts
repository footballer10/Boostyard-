import { hash, rng } from '../career/rng';
import type { MatchOutcome } from '../game/api';
import type { Match } from '../game/match';
import type { Script } from '../game/session';
import type { ArenaId } from '../game/types';
import type { Rules, SimEvent } from '../sim/world';
import type { Setup } from './catalog';
// Shot of the day: one set-up per date, the same for everyone on Earth (the date is UTC). Ten tries, the best one counts.
export const SHOT_TRIES = 10, SHOT_MEDALS: [number, number, number] = [350, 600, 780];
export interface DailyShot { key: string; name: string; text: string; arena: ArenaId; setup: Setup; time: number; twist: { name: string; text: string } | null; rules: Partial<Rules> }
export const shotKey = (d = new Date()) => d.toISOString().slice(0, 10);
export const shotBoard = (key: string) => `shot:${key}`;
export const msToNextShot = (now = Date.now()) => 864e5 - (now % 864e5);

type R = ReturnType<typeof rng>;
interface Template { id: string; name: string; text: string; time: number; make(r: R): Setup }
const n = (r: R, a: number, b: number) => Math.round(r.range(a, b));
const T: Template[] = [
  { id: 'roller', name: 'Across the goal', text: 'The ball rolls across in front of the goal. Time your run.', time: 8, make: (r) => ({ car: [n(r, -500, 200), n(r, -600, 200), 90, 500], ball: [n(r, 2300, 2900), n(r, 2500, 3200), 93, -n(r, 800, 1200), 0] }) },
  { id: 'dead', name: 'Dead ball', text: 'A still ball, a long way out. All the power comes from you.', time: 8, make: (r) => ({ car: [n(r, -500, 700), n(r, -3600, -2800), 90], ball: [n(r, -300, 500), n(r, -300, 700), 93] }) },
  { id: 'drop', name: 'Out of the sky', text: 'It falls from high up. Meet it as it lands, or before.', time: 8, make: (r) => ({ car: [n(r, -700, 700), n(r, -1400, -700), 90, 500], ball: [n(r, -500, 500), n(r, 1500, 2300), n(r, 1200, 1700), 0, n(r, -120, 160), 0] }) },
  { id: 'meet', name: 'Head on', text: 'It comes straight at you. Hit it hard and it goes back harder.', time: 8, make: (r) => ({ car: [n(r, -300, 300), n(r, -1400, -500), 90, 700], ball: [n(r, -500, 500), n(r, 3000, 3600), 93, n(r, -120, 120), -n(r, 700, 1300)] }) },
  { id: 'runaway', name: 'Runaway', text: 'The ball is already leaving. Catch it before the corner does.', time: 9, make: (r) => ({ car: [n(r, -200, 500), n(r, -2900, -2200), 90, 800], ball: [n(r, 200, 700), n(r, -700, 0), 93, n(r, 80, 260), n(r, 650, 900)] }) },
  { id: 'angle', name: 'Tight angle', text: 'You are out on the side. There is less goal to aim at than you think.', time: 8, make: (r) => ({ car: [n(r, 2500, 2900), n(r, 700, 1300), n(r, 108, 118)], ball: [n(r, 1800, 2100), n(r, 2600, 3000), 93] }) },
  { id: 'bounce', name: 'Big bounces', text: 'It bounces towards the goal. Pick your moment.', time: 9, make: (r) => ({ car: [n(r, -500, 500), n(r, -2300, -1500), 90, 700], ball: [n(r, -400, 400), n(r, 0, 700), n(r, 500, 900), n(r, -100, 100), n(r, 250, 500), n(r, 200, 500)] }) },
  { id: 'wall', name: 'Down the wall', text: 'The ball rolls down the side wall and back into play.', time: 10, make: (r) => ({ car: [n(r, 200, 800), n(r, -900, -200), 80, 400], ball: [3700, n(r, 1500, 2300), n(r, 800, 1200), -n(r, 60, 250), n(r, -60, 160), 0] }) },
  { id: 'rebound', name: 'Off the back wall', text: 'It comes back off the wall above the goal. Be there.', time: 9, make: (r) => ({ car: [n(r, -500, 500), n(r, 0, 900), 90, 400], ball: [n(r, -900, 900), 4000, n(r, 1000, 1400), n(r, -120, 120), 900, n(r, 100, 400)] }) },
  { id: 'turn', name: 'Wrong way round', text: 'You are facing your own goal. Turn first, then shoot.', time: 10, make: (r) => ({ car: [n(r, -400, 400), n(r, -700, 0), 270, 400], ball: [n(r, -700, 700), n(r, 1700, 2500), 93] }) },
];
const TWISTS: { name: string; text: string; rules: Partial<Rules>; not?: string[] }[] = [
  { name: 'Low gravity', text: 'Everything floats.', rules: { gravity: 380 } },
  { name: 'Bigger ball', text: 'Easy to hit, harder to fit in the goal.', rules: { ballRadius: 130, ballMass: 36 } },
  { name: 'Cannonball', text: 'The ball is much heavier today.', rules: { ballMass: 50 } },
  { name: 'Lively ball', text: 'It flies off your bumper.', rules: { hitPower: 1.35, ballMaxSpeed: 7000 } },
  { name: 'Bouncy ball', text: 'It bounces like it has somewhere to be.', rules: { ballBounce: 0.8 } },
  { name: 'Rocket fuel', text: 'Boost pushes half as hard again.', rules: { boostPower: 1.5 } },
  { name: 'Spring shoes', text: 'Your jumps are much stronger.', rules: { jumpPower: 1.4 } },
];
const ARENAS: ArenaId[] = ['sunset', 'neon', 'snow', 'canyon', 'orbital', 'reef', 'garden', 'volcano'];
const flip = (s: Setup): Setup => ({ ...s, car: [-s.car[0], s.car[1], 180 - s.car[2], s.car[3], s.car[4]], ball: [-s.ball[0], s.ball[1], s.ball[2], -(s.ball[3] || 0), s.ball[4], s.ball[5]] });

export function dailyShot(key = shotKey()): DailyShot {
  // walk through all templates before any repeats, in an order that changes every round
  const day = Math.floor(Date.parse(key) / 864e5), round = Math.floor(day / T.length), t = rng('shot-order', round).shuffle(T)[((day % T.length) + T.length) % T.length], r = rng('shot', key);
  let setup = t.make(r); if (r.chance(0.5)) setup = flip(setup);
  const tw = r.chance(0.45) ? r.pick(TWISTS) : null, rules: Partial<Rules> = { unlimitedBoost: false, pads: false, startBoost: 100, ...tw?.rules };
  if (tw?.rules.ballRadius) setup.ball[2] += tw.rules.ballRadius - 90;
  setup.boost = r.pick([100, 100, 60]);
  return { key, name: t.name, text: t.text, arena: ARENAS[(hash('shot-arena', round) + day) % ARENAS.length], setup, time: t.time, twist: tw && { name: tw.name, text: tw.text }, rules };
}
// 300 for the goal, up to 400 for the speed of the ball, up to 300 for being quick.
export function shotScore(speed: number, used: number, limit: number): number {
  const c = (v: number) => Math.max(0, Math.min(1, v)); return Math.round(300 + 400 * c(speed / 4200) + 300 * c((limit - used) / (limit - 1.8)));
}

const DT = 1 / 120;
export class ShotScript implements Script {
  hint = ''; done = false; hud: Script['hud']; result: NonNullable<MatchOutcome['drill']> & { tries: number };
  private n: number; private t = 0; private wait = 0; private live = false; private touched = false; private last = '';
  // used = tries already spent today, practice = nothing is counted
  constructor(private s: DailyShot, private used: number, private best: number, private practice = false) {
    this.n = practice ? 0 : used; this.result = { medal: 0, score: 0, best: false, tries: this.n };
    this.hud = { name: s.name, time: s.time, attempt: this.n + 1, attempts: practice ? 0 : SHOT_TRIES, score: practice ? 0 : best, targets: '' };
  }
  start(m: Match) { this.next(m); }
  reset(m: Match) { if (this.live) { this.end(0, 'Try given up.'); this.wait = 0.05; } else if (this.wait > 0) this.wait = 0.01; else this.next(m); }
  private next(m: Match) {
    if (!this.practice && this.n >= SHOT_TRIES) { this.done = true; return; }
    const w = m.world, c = w.cars[0], s = this.s.setup, yaw = (s.car[2] * Math.PI) / 180, v = s.car[3] || 0, b = w.ball;
    c.place(s.car[0], s.car[1], s.car[4] || 17, yaw, s.boost ?? 100); c.vx = Math.cos(yaw) * v; c.vy = Math.sin(yaw) * v;
    w.resetBall(s.ball[0], s.ball[1], s.ball[2]); b.vx = s.ball[3] || 0; b.vy = s.ball[4] || 0; b.vz = s.ball[5] || 0;
    this.n++; this.t = 0; this.live = true; this.touched = false; this.result.tries = this.n;
    this.hud!.attempt = this.n; this.hud!.time = this.s.time; this.hint = this.s.text; this.hud!.targets = this.last || (this.practice ? 'Practice. Nothing counts.' : 'Goal 300, speed 400, time 300');
  }
  private end(score: number, text: string) {
    this.live = false; this.wait = score ? 2 : 1.2; this.hint = text; this.last = score ? `Last try: ${score}` : 'Last try: no goal';
    if (score > this.result.score) this.result.score = score; if (score > this.hud!.score) { this.hud!.score = score; if (!this.practice) this.result.best = true; }
    const [a, b, c] = SHOT_MEDALS, s = Math.max(this.practice ? 0 : this.best, this.result.score); this.result.medal = s >= c ? 3 : s >= b ? 2 : s >= a ? 1 : 0; this.hud!.targets = this.last;
  }
  event(e: SimEvent) {
    if (!this.live) return;
    if (e.type === 'touch') this.touched = true;
    else if (e.type === 'goal') { if (e.team !== 0) this.end(0, 'Wrong goal!'); else if (!this.touched) this.end(0, 'It has to come off your car.'); else { const p = shotScore(e.speed, this.t, this.s.time); this.end(p, `${p} points! ${Math.round(e.speed * 0.036)} km/h after ${this.t.toFixed(1)} seconds.`); } }
  }
  tick(m: Match) {
    if (this.wait > 0) { this.wait -= DT; if (this.wait <= 0) { this.wait = 0; this.next(m); } return; }
    if (!this.live) return;
    this.t += DT; this.hud!.time = Math.max(0, this.s.time - this.t); const b = m.world.ball;
    // a shot already on its way over the line may still land
    if (this.t > this.s.time && !(this.touched && b.py > 4000 && b.vy > 300 && this.t < this.s.time + 1)) this.end(0, 'Out of time. Next try.');
  }
}
// The id in a match request: shot:<date>:<tries used>:<best so far>, or shot:<date>:p for practice.
export const shotDrill = (key: string, used: number, best: number, practice: boolean) => `shot:${key}:${practice ? 'p' : `${used}:${best}`}`;
export function shotScript(id: string): ShotScript | null {
  const m = /^shot:(\d{4}-\d\d-\d\d):(?:(p)|(\d+):(\d+))$/.exec(id); return m ? new ShotScript(dailyShot(m[1]), +(m[3] || 0), +(m[4] || 0), !!m[2]) : null;
}
