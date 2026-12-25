import type { MatchOutcome } from '../game/api';
import type { Goal, Match } from '../game/match';
import type { Script } from '../game/session';
import type { SimEvent } from '../sim/world';
// The very first minute of the game: drive, boost, score. Three tiny steps in one go, with a real goal and its replay at the end.
export const FIRST_ID = 'first';
const T = 1 / 120, UP = Math.PI / 2, SOFT = ['So close! Here it comes again.', 'Nearly! One more, right in front of you.', 'You have got this. Straight ahead!'];
export class FirstLesson implements Script {
  hint = ''; done = false; hud = undefined; result: MatchOutcome['drill']; bigGoals = true; replayFrom = 0;
  step = 0; tries = 0; time = 0; private wait = 0; private t = 0; private used = 0; private say = '';
  start(m: Match) { this.step = 0; this.tries = 0; this.home(m); this.show(m); }
  // The reset key, or "start again" in the pause menu: the same step from its beginning.
  reset(m: Match) { if (this.wait || this.step > 2) return; if (this.step === 2) this.serve(m); else this.home(m); }
  private home(m: Match) { const w = m.world; w.cars[0].place(0, -4300, 17, UP, 100); w.resetBall(0, 4700, 93); this.used = this.t = 0; }
  private show(_m: Match) { this.hint = `${this.step + 1}/3  ${['Hold {throttle} to drive.', 'Now hold {boost} too. Feel that!', 'Drive into the ball! {left} and {right} steer.'][this.step]}`; }
  // An easy ball rolls slowly across the open goal. Every new try starts closer and straighter.
  private serve(m: Match) {
    const w = m.world, k = Math.min(3, this.tries), side = this.tries % 2 ? -1 : 1, x = [210, 140, 60, 0][k], c = w.cars[0];
    c.place(0, [500, 1100, 1600, 1900][k], 17, UP, 100); c.vy = 500; w.resetBall(x * side, 3300, 93); w.ball.vx = -x * 0.35 * side; w.ball.vy = 60; this.t = 0; this.replayFrom = m.recNow(); this.say = '';
  }
  event(e: SimEvent, m: Match) {
    if (this.step !== 2 || e.type !== 'touch' || this.wait) return; const b = m.world.ball, dy = 5250 - b.py;
    // a friendly touch: any hit from this side of the ball ends up between the posts
    const c = m.world.cars[0]; if (c.py > b.py + 60 && b.vy < 150) return; b.vy = Math.max(b.vy, 1500); const at = Math.max(-520, Math.min(520, b.px + (b.vx * dy) / b.vy)); b.vx = ((at - b.px) * b.vy) / dy; b.vz = Math.min(b.vz, 520); this.t = Math.min(this.t, 6);
  }
  // Called by the session once the ball is in.
  goal(g: Goal) { if (g.team !== 0) { this.miss(); return; } this.step = 3; this.wait = 0; this.hint = ''; }
  // The replay is over, and so is the lesson.
  afterReplay() { this.result = { medal: 3, score: 1, best: true }; this.done = true; }
  private miss() { if (this.wait) return; this.say = SOFT[Math.min(this.tries, 2)]; this.hint = this.say; this.tries++; this.wait = 0.9; }
  tick(m: Match) {
    if (this.step > 2) return; const w = m.world, c = w.cars[0], b = w.ball; this.time += T; this.t += T;
    if (this.wait > 0) { this.wait -= T; if (this.wait > 0) return; this.wait = 0; if (this.step === 2) this.serve(m); this.show(m); return; }
    if (this.step === 0) { if (c.speed() > 700) this.next(); }
    else if (this.step === 1) { if (c.boosting) this.used += T; c.boost = Math.max(c.boost, 40); if (this.used > 0.8) this.next(); else if (c.py > 2500) this.home(m); }
    else { c.boost = Math.max(c.boost, 20); if (!w.ballGone && ((c.py > b.py + 350 && b.vy < 400) || this.t > 9 || (c.fy < -0.1 && this.t > 1.2) || (b.vy < -200 && c.py > 1800))) this.miss(); }
    // the ball rolls a little into the path of the car, so a wobbly run still meets it
    if (this.step === 2 && !w.ballGone && b.vy < 400 && c.vy > 200) { const left = (b.py - c.py) / c.vy; if (left > 0 && left < 1.6) { const most = 420 + 220 * Math.min(3, this.tries), want = Math.max(-most, Math.min(most, (c.px + c.vx * left - b.px) / Math.max(0.25, left))); b.vx += (want - b.vx) * T * 5; } }
    if (this.step < 2 && !w.ballGone && b.py < 4400) w.resetBall(0, 4700, 93);
  }
  private next() { this.hint = ['Nice! You are driving.', 'Wow, that is quick!'][this.step]; this.step++; this.wait = 0.9; }
}
