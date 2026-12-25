import type { MatchOutcome, MatchRequest } from '../game/api';
import type { Match } from '../game/match';
import type { Script } from '../game/session';
import type { SimEvent } from '../sim/world';
import { DRILLS, TUTORIALS } from './catalog';
import type { Drill, Setup, Step, Tutorial } from './catalog';
import { shotScript } from './daily';
import { course, TrialScript } from './trials';
import { FIRST_ID, FirstLesson } from './first';

export interface Marker { x: number; y: number; z: number; r: number; on: boolean }
function place(m: Match, s: Setup, spread: number, rnd: () => number) {
  const w = m.world, c = w.cars[0], j = () => (rnd() - 0.5) * 2 * spread, yaw = (s.car[2] * Math.PI) / 180, v = s.car[3] || 0;
  c.place(s.car[0] + j() * 0.5, s.car[1] + j() * 0.5, s.car[4] || 17, yaw, s.boost ?? 100); c.vx = Math.cos(yaw) * v; c.vy = Math.sin(yaw) * v;
  w.resetBall(s.ball[0] + j(), s.ball[1] + j(), s.ball[2]); const b = w.ball; b.vx = (s.ball[3] || 0) * (1 + (rnd() - 0.5) * 0.08); b.vy = (s.ball[4] || 0) * (1 + (rnd() - 0.5) * 0.08); b.vz = s.ball[5] || 0;
  for (const p of w.pads) p.cd = 0;
}
const T = 1 / 120;
export class DrillScript implements Script {
  hint = ''; done = false; hud: Script['hud']; result: MatchOutcome['drill']; markers: Marker[] = [];
  private n = 0; private hits = 0; private t = 0; private wait = 0; private touches = 0; private lastZ = 0; private carry = 0; private banked = false; private ring = 0; private live = false; private touchT = -1; private state: '' | 'ok' | 'miss' = ''; private seed = 7;
  private rnd = () => { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; };
  constructor(private d: Drill) { this.seed = 1 + (Date.now() % 100000); this.hud = { name: d.name, time: d.time, attempt: 1, attempts: d.attempts, score: 0, targets: `Bronze ${d.medals[0]}, silver ${d.medals[1]}, gold ${d.medals[2]}` }; }
  start(m: Match) { this.next(m); }
  reset(m: Match) { if (this.live && !this.wait) { this.state = 'miss'; this.end(false); this.wait = 0.05; } else this.next(m); }
  private next(m: Match) {
    if (this.n >= this.d.attempts) { this.finish(); return; }
    place(m, this.d.setups[this.n % this.d.setups.length], this.d.spread ?? 60, this.rnd); this.n++; this.t = 0; this.touches = 0; this.lastZ = 0; this.carry = 0; this.banked = false; this.ring = 0; this.live = true; this.touchT = -1; this.state = '';
    this.hud!.attempt = this.n; this.hint = this.d.blurb; const g = this.d.goal; this.markers = g.kind === 'rings' ? g.rings.map(([x, y, z]) => ({ x, y, z, r: 190, on: true })) : [];
  }
  private end(ok: boolean) { if (!this.live) return; this.live = false; if (ok) this.hits++; this.state = ok ? 'ok' : 'miss'; this.wait = ok ? 1.5 : 1.1; this.hud!.score = this.hits; this.hint = ok ? 'Yes!' : 'Missed. Next one.'; }
  private finish() { const [a, b, c] = this.d.medals, s = this.hits; this.result = { medal: s >= c ? 3 : s >= b ? 2 : s >= a ? 1 : 0, score: s, best: false }; this.done = true; }
  event(e: SimEvent, m: Match) {
    if (!this.live) return; const g = this.d.goal, w = m.world;
    if (e.type === 'touch') { this.touches++; this.lastZ = w.ball.pz; this.touchT = this.t; this.banked = false; if (g.kind === 'touch' && w.ball.pz >= g.height) this.end(true); if (g.kind === 'score' && g.oneTouch && this.touches > 1) this.end(false); }
    else if (e.type === 'bounce' && Math.abs(e.nz) < 0.4) this.banked = true;
    else if (e.type === 'goal') {
      if (g.kind === 'score') this.end(e.team === 0 && this.lastZ >= (g.air || 0) && (!g.corner || Math.abs(e.x) > 300) && (!g.bank || this.banked)); else this.end(false);
    }
  }
  tick(m: Match) {
    if (this.wait > 0) { this.wait -= T; if (this.wait <= 0) this.next(m); return; }
    if (!this.live) return;
    this.t += T; const g = this.d.goal, w = m.world, b = w.ball, c = w.cars[0]; this.hud!.time = Math.max(0, this.d.time - this.t);
    if (g.kind === 'score' && g.bank && this.touches) { const h = w.arena.shape, off = b.radius + 45; if (Math.abs(b.px) > h.hx - off || (Math.abs(b.py) > h.hy - off && (Math.abs(b.px) > h.goalW + 60 || b.pz > h.goalH + 60))) this.banked = true; }   // rolling up a wall and back counts too
    if (g.kind === 'save') { if (this.t > this.d.time || (this.touchT >= 0 && this.t - this.touchT > 1.6 && (b.vy > -50 || Math.abs(b.px) > 1500))) this.end(this.touches > 0); return; }
    if (g.kind === 'clear' && b.py > 150) this.end(true);
    if (g.kind === 'centre' && Math.abs(b.px) < 1100 && b.py > 2300 && this.touches > 0) this.end(true);
    if (g.kind === 'carry') { if (b.pz > 118 && b.pz < 420 && Math.hypot(b.px - c.px, b.py - c.py) < 150 && w.tick - c.lastTouch < 60) this.carry += T; else if (b.pz < 100) this.carry = 0; this.hint = `On the roof: ${this.carry.toFixed(1)} of ${g.seconds} s`; if (this.carry >= g.seconds) this.end(true); }
    if (g.kind === 'rings') { const r = this.markers[this.ring]; if (Math.hypot(c.px - r.x, c.py - r.y, c.pz - r.z) < r.r + 60) { r.on = false; this.ring++; if (r.z > 200) c.boost = Math.min(100, c.boost + 25); if (this.ring >= this.markers.length) this.end(true); } }
    if (this.t > this.d.time && !(g.kind === 'score' && Math.abs(b.py) > 4000 && b.vy > 300 && this.t < this.d.time + 1.5)) this.end(false);
  }
}

export class TutorialScript implements Script {
  hint = ''; done = false; hud = undefined; result: MatchOutcome['drill']; markers: Marker[] = [];
  private i = -1; private wait = 0; private v = 0; private setup: Setup | null = null; private cool = 0; private lastYaw = 0; private flipDir = 0; private flipT = -1; private startY = 0; private touched = -1; private wasAir = 0; private hopT = 0;
  constructor(private q: Tutorial, private ballCam: () => boolean) {}
  private text(s: string) { return s; }      // {jump} and friends become the player's own keys, or pad buttons, on screen
  start(m: Match) { this.next(m); }
  reset(m: Match) { if (this.setup) place(m, this.setup, 0, Math.random); this.v = 0; this.touched = -1; }
  private next(m: Match) { this.i++; const s = this.q.steps[this.i]; if (!s) { this.result = { medal: 3, score: 1, best: true }; this.done = true; return; } if (s.setup) this.setup = s.setup; if (s.setup || this.i === 0) this.reset(m); this.v = 0; this.cam = this.ballCam(); this.hint = this.text(`${this.i + 1}/${this.q.steps.length}  ${s.text}`); this.lastYaw = Math.atan2(m.world.cars[0].fy, m.world.cars[0].fx); }
  private cam = true;
  private ok() { if (this.wait) return; this.wait = 1.1; this.hint = ['Nice!', 'That is it!', 'Great!'][this.i % 3]; }
  private get step(): Step { return this.q.steps[this.i]; }
  event(e: SimEvent, m: Match) {
    if (this.wait || !this.step) return; const k = this.step.check, c = m.world.cars[0];
    if (e.type === 'jump') { this.hopT = 0; if (k === 'jump') this.ok(); }
    if (e.type === 'doubleJump' && k === 'doubleJump') this.ok();
    if (e.type === 'dodge') { this.flipT = 0; this.startY = Math.atan2(c.fy, c.fx); this.flipDir = c.flipY; if (k === 'flip' && c.flipY > 0.6) this.ok(); if (k === 'sideFlip' && Math.abs(c.flipX) > 0.6) this.ok(); if (k === 'backFlip' && c.flipY < -0.6) this.ok(); }
    if (e.type === 'goal') { if (k === 'goal' && e.team === 0) this.ok(); else this.cool = 1.3; }
    if (e.type === 'pad' && k === 'pad') this.ok();
    if (e.type === 'flipReset' && k === 'reset') this.ok();
    if (e.type === 'touch') { this.touched = 0; if (k === 'touch' || (k === 'aerialTouch' && m.world.ball.pz > (this.step.value || 0))) this.ok(); }
  }
  tick(m: Match) {
    if (this.wait > 0) { this.wait -= T; if (this.wait <= 0) { this.wait = 0; this.next(m); } return; }
    if (this.cool > 0) { this.cool -= T; if (this.cool <= 0) this.reset(m); return; }
    const s = this.step; if (!s) return; const w = m.world, c = w.cars[0], b = w.ball, x = s.value || 0, k = s.check; c.boost = Math.max(c.boost, k === 'pad' ? 0 : 5);
    if (this.flipT >= 0) this.flipT += T; if (this.touched >= 0) this.touched += T;
    const yaw = Math.atan2(c.fy, c.fx), dy = Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw)); this.lastYaw = yaw;
    if (k === 'speed' && c.speed() > x) this.ok(); else if (k === 'supersonic' && c.supersonic) this.ok(); else if (k === 'boostUsed' && c.boosting) { this.v += T * 33; if (this.v > x) this.ok(); }
    else if (k === 'turn' && c.onGround) { this.v += Math.abs(dy) * 57.3; if (this.v > x) this.ok(); } else if (k === 'slide' && c.onGround && c.controls.slide && Math.abs(c.controls.steer) > 0.3 && c.speed() > 500) { this.v += T; if (this.v > x) this.ok(); }
    else if (k === 'highJump' && !c.onGround && c.pz > x && !c.doubleJumped) this.ok(); else if (k === 'wall' && c.onGround && c.uz < 0.3) { this.v += T; if (this.v > x) this.ok(); } else if (k === 'ceiling' && c.onGround && c.uz < -0.8) this.ok();
    else if (k === 'landed') { if (!c.onGround && c.pz > 150) this.wasAir += T; else if (c.onGround) { if (this.wasAir > 0.5 && c.uz > 0.9) this.ok(); this.wasAir = 0; } }
    else if (k === 'airBoost' && !c.onGround && c.boosting && c.pz > x) this.ok(); else if (k === 'airRoll' && !c.onGround && Math.abs(c.wx * c.fx + c.wy * c.fy + c.wz * c.fz) > 2) { this.v += T; if (this.v > x * 0.6) this.ok(); }
    else if (k === 'halfFlip' && this.flipT > 0.5 && this.flipT < 2.2 && this.flipDir < -0.6 && c.onGround && c.uz > 0.8 && Math.cos(yaw - this.startY) < -0.5) this.ok();
    else if (k === 'wavedash') { if (!c.onGround) this.hopT += T; if (this.flipT >= 0 && this.flipT < 0.25 && c.onGround && this.hopT > 0.2) { this.flipT = -1; this.ok(); } }
    else if (k === 'ballCam' && this.ballCam() !== this.cam) this.ok();
    else if (k === 'save' && this.touched > 1.2 && b.vy > -100 && !w.ballGone) this.ok(); else if (k === 'carry') { if (b.pz > 118 && b.pz < 420 && Math.hypot(b.px - c.px, b.py - c.py) < 150) this.v += T; else if (b.pz < 100) this.v = 0; if (this.v > x) this.ok(); }
    // a lost ball comes back
    if (['goal', 'aerialTouch', 'save', 'carry', 'reset'].includes(k)) { this.idle += T; if ((this.touched > 5 || this.idle > 11) && !this.cool) { this.idle = 0; this.cool = 0.4; } } else this.idle = 0;
  }
  private idle = 0;
}
export function makeScript(r: MatchRequest, ballCam: () => boolean): Script | null {
  if (r.kind === 'drill' && r.drill?.startsWith('shot:')) return shotScript(r.drill);
  if (r.kind === 'drill' && r.drill?.startsWith('trial:')) { const c = course(r.drill.slice(6)); return c ? new TrialScript(c, r.trial?.ghostSplits, r.trial?.best) : null; }
  if (r.kind === 'drill') { const d = DRILLS.find((q) => q.id === r.drill); return d ? new DrillScript(d) : null; }
  if (r.kind === 'tutorial' && r.tutorial === FIRST_ID) return new FirstLesson();
  if (r.kind === 'tutorial') { const t = TUTORIALS.find((q) => q.id === r.tutorial); return t ? new TutorialScript(t, ballCam) : null; }
  return null;
}
