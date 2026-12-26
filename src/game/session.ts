import type { SimEvent } from '../sim/world';
import { DT } from '../sim/constants';
import { noControls } from '../sim/car';
import type { Bot } from '../bots/bot';
import type { Call } from '../bots/types';
import type { GameAudio } from '../audio/audio';
import { ChaseCam } from '../render/camera';
import type { View } from '../render/view';
import type { Keyboard } from '../input/keys';
import type { HudApi, HudState, LiveStats, MatchOutcome, MatchRequest } from './api';
import { Match } from './match';
import type { Goal, MatchConfig, MatchEvent } from './match';
import { Recorder } from './recorder';
import type { Clip } from './recorder';
import type { PhotoCam } from './photo';
import type { Settings } from './settings';
import { blend, capture, newFrame, snapSize } from './snapshot';
import type { CarInfo, Frame, Team } from './types';
import { ITEMS, canUse } from '../sim/items';
import { onRoof } from '../sim/party';
import type { Cue, TrialScript } from '../training/trials';
import { clockText, TRIAL_MEDALS } from '../training/trials';
import { Chatter } from './chatter';
import { hornOf } from '../content/chatter';

export interface Script {          // drills and tutorials plug in here
  start(m: Match): void; tick(m: Match): void; event(e: SimEvent, m: Match): void; reset(m: Match): void;
  hint: string; hud?: HudState['drill']; done: boolean; result?: MatchOutcome['drill'];
  markers?: { x: number; y: number; z: number; r: number; on: boolean }[];     // rings to drive or fly through
  bigGoals?: boolean; replayFrom?: number; before?(m: Match): void; noBall?: boolean; cues?: Cue[]; trial?: HudState['trial']; goal?(g: Goal): void; afterReplay?(): void;     // goals get the full stadium and a replay, which never starts before replayFrom
}
export interface NetLink {         // online play plugs in here
  host: boolean; ping: number;
  before(m: Match, me: number): void;          // each physics step, before it runs: send mine, apply theirs
  after(m: Match): void;                       // each physics step, after it ran
  smooth(f: Frame, dt: number): void;          // hide corrections
  call(c: number): void; onCall: ((car: number, c: number) => void) | null;
  rate: number; dirty: boolean;                // dirty = the past was corrected, take the newest picture again
  hostPhase: string | null; idle(m: Match, dt: number): void; voteSkip(): void; endReplay(): void;
  owns(car: number): boolean;                  // does this computer think for that bot
  replaySkip: boolean; pings: number[]; closed: boolean;
}
export interface Deps { view: View; audio: GameAudio; keys: Keyboard; hud: HudApi; settings: Settings; makeBot(id: number, slot: MatchRequest['slots'][number]): Bot; config(r: MatchRequest): Partial<MatchConfig>; ballKind(r: MatchRequest): 'ball' | 'puck' | 'hoop' | 'gold' }

const CALLS: Call[] = ['mine', 'yours', 'pass', 'defend'];
export const CALL_TEXT = ['I got it!', 'Take it!', 'Pass!', 'Defend!'];

// Runs one match on screen: fixed physics steps, smooth drawing, goal replays, HUD, sound.
export class Session {
  match: Match; cam: ChaseCam; rec: Recorder; bots: (Bot | null)[] = []; me: number; frame: Frame; script: Script | null = null; net: NetLink | null = null;
  paused = false; private A: Float32Array; private B: Float32Array; private acc = 0; private raf = 0; private last = 0; private alive = true;
  private mode: 'intro' | 'live' | 'replay' = 'intro'; private modeT = 0; private slowT = 0; private replay: { goal: Goal; t: number; from: number; to: number; ev: number; skip: number; armed: boolean } | null = null;
  private replayAt = -1; private pendingGoal: Goal | null = null; private hud: HudState; private overT = -1; private worst = 0; private resolve!: (o: MatchOutcome) => void;
  private p = { x: 0, y: 0, behind: false }; private canFlip = true; private recTick = 0; private excite = 0; private cine = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0 }; private callCd = 0; private introCar = 0;
  private outcome: MatchOutcome | null = null; private objectivesDone: boolean[]; private watchIdx = 0; private hudT = 0; private slowDraw = 0;
  readonly done: Promise<MatchOutcome>;

  constructor(public req: MatchRequest, private d: Deps, script: Script | null = null, net: NetLink | null = null) {
    this.done = new Promise((r) => (this.resolve = r));
    const cars: CarInfo[] = req.slots.map((s) => s.info);
    this.me = cars.findIndex((c) => c.me); this.script = script; this.net = net;
    const free = req.kind === 'free' || req.kind === 'drill' || req.kind === 'tutorial';
    this.match = new Match({ arena: req.arena, mode: req.mode, minutes: free ? 0 : req.minutes, cars, rules: req.rules, startScore: req.startScore, goalLimit: req.goalLimit, noOvertime: req.noOvertime, freeplay: free, ...d.config(req) });
    const w = this.match.world, n = cars.length, P = w.pads.length;
    this.rec = new Recorder(n, P); this.match.recNow = () => this.rec.length;
    this.A = new Float32Array(snapSize(n, P)); this.B = new Float32Array(snapSize(n, P)); this.frame = newFrame(n, P);
    this.bots = req.slots.map((s) => (s.info.bot && s.profile ? d.makeBot(s.info.id, s) : null));
    if (net && !net.host) { this.match.remote = true; w.goalsOn = false; }
    const people = cars.filter((c) => !c.bot).map((c) => c.id); for (const b of this.bots) if (b) b.humans = people;      // team mates leave shared kickoffs to a person
    this.cam = new ChaseCam(d.view.camera, d.settings.camera, w.arena);
    this.objectivesDone = (req.objectives || []).map(() => false);
    if (!free) this.chat = new Chatter(req.slots, this.me >= 0 ? cars[this.me].team : 0);
    this.hud = { phase: 'intro', score: [0, 0], clock: '', overtime: false, lastTen: false, timed: this.match.timed, boost: 0, boosting: false, unlimited: this.match.rules.unlimitedBoost, speed: 0, supersonic: false, canFlip: true, inAir: false, ballCam: true, me: this.me,
      cars: cars.map((c) => ({ name: c.name, team: c.team, boost: 0, demoed: false, me: c.me, bot: c.bot, respawn: 0, sx: 0, sy: 0, onScreen: false, dist: 0 })), ball: { sx: 0.5, sy: 0.5, onScreen: true, angle: 0, dist: 0, height: 0 }, fps: 60, ping: 0, showScores: false, skipHold: 0,
      stats: this.match.stats, objectives: (req.objectives || []).map((o) => ({ text: o.text, done: false, failed: false, progress: '' })), hint: '' };
  }
  async start() {
    const { view, audio, hud, req } = { ...this.d, req: this.req }, w = this.match.world, kind = this.d.ballKind(req);
    await view.setup(req.arena, req.slots.map((s) => s.info), w.arena.shape, w.pads, w.ball.radius, kind);
    if (!this.alive) return;
    audio.startMatch(req.slots.map((s) => s.info), req.arena); audio.music(req.kind === 'free' ? null : 'match', 1);
    this.script?.start(this.match); this.startTrial(); this.snap(); this.snap();
    this.mode = this.match.cfg.freeplay || this.net ? 'live' : 'intro'; hud.show(true); hud.event({ type: 'intro', request: req });   // show() clears the screen, so it comes first
    this.d.keys.enabled = true; this.d.keys.clear(); this.d.keys.onPress = (a) => this.press(a);
    this.last = performance.now();
    const loop = (t: number) => { if (!this.alive) return; this.raf = requestAnimationFrame(loop); const cap = this.d.settings.graphics.maxFps; if (cap && t - this.slowDraw < 1000 / cap - 2) return; this.slowDraw = t; this.step(t); };
    this.raf = requestAnimationFrame(loop);
    if (this.net) {
      // browsers stop drawing hidden tabs; a worker clock keeps the online match running for the others
      try { this.clock = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),16)'], { type: 'text/javascript' }))); this.clock.onmessage = () => { if (document.hidden && this.alive) this.step(performance.now()); }; } catch { /* only matters for hidden tabs */ }
    }
  }
  // ---- time trials: the ghost, the countdown and the sound of every ring ----
  private ghost: { rec: Recorder; f: Frame } | null = null;
  private haunt(c: Clip | undefined, tint?: [number, number, number]) {
    this.ghost = c && c.cars.length === 1 ? { rec: Recorder.from(c), f: newFrame(1, c.pads) } : null; this.d.view.setGhost(this.ghost && c ? { ...c.cars[0], me: false } : null, tint);
  }
  private startTrial() {
    const t = this.req.trial, s = this.script as TrialScript | null; if (!t || !s) return; this.haunt(t.ghost, t.tint); this.cam.ballCam = false;
    s.onStart = () => this.rec.clear();
    s.onFinish = (ms, splits) => { const c = this.rec.clip(0, this.rec.length, this.clipMeta(this.req.drill!)); c.events = []; const up = !t.best || ms < t.best; t.onFinish(ms, splits, c); if (up) { t.best = ms; if (!t.keep) { t.ghost = c; t.ghostSplits = splits; s.setGhost(splits); this.haunt(c, t.tint); } } };
  }
  private trialFrame() {
    const s = this.script!, h = s.trial!, a = this.d.audio, hud = this.d.hud;
    for (const c of s.cues!.splice(0)) {
      if (typeof c === 'number') { hud.event({ type: 'count', n: c }); a.countdown(c); } else if (c === 'ring') a.ring(h.ring / h.rings);
      else if (c === 'finish') { a.ring(1); a.crowd('cheer'); a.ui('medal'); this.d.view.fx.confetti(this.myTeam()); this.cam.punch(4); hud.event({ type: 'banner', text: clockText(h.ms), sub: h.medal ? `${TRIAL_MEDALS[h.medal - 1]} time${s.cues!.length || this.req.trial?.best === h.ms ? '. Your new best!' : ''}` : 'No medal yet. Go again!', tone: h.medal === 4 ? 'epic' : h.medal ? 'good' : 'info' }); }
    }
    if (this.ghost) { const g = this.ghost, on = h.state === 'go' && h.ms / 1000 < g.rec.length; if (on) g.rec.at(h.ms / 1000 + this.acc, g.f); this.d.view.ghost = on ? g.f.cars[0] : null; }
  }
  private chat: Chatter | null = null; private party: { cars: number[]; t: number } | null = null;
  // Rivals talk, and the car that scored hops, spins and honks. Online the host moves the bots; everybody hears them.
  private lively(real: number) {
    const said = this.chat?.tick(real); if (said && this.d.settings.hud.chatter) { const s = this.req.slots[said.who].info; this.d.hud.event({ type: 'call', from: s.name, team: s.team, text: said.text }); this.d.audio.ui('chat'); }
    const p = this.party; if (!p || (p.t += real) < 0.4) return; const [i] = p.cars.splice(0, 1); if (i === undefined || this.match.phase === 'play' || this.match.phase === 'countdown') { this.party = null; return; } p.t = 0.15;
    this.honk(i); const c = this.match.world.cars[i]; if (c.demoed || (this.net && !this.net.host)) return; c.vz = Math.max(c.vz, 0) + 380; if (i % 2) c.wz += 6; else { c.wz -= 4.5; c.wx += c.fx * 4; c.wy += c.fy * 4; }
  }
  private honk(i: number) { const s = this.req.slots[i], c = this.frame.cars[i]; if (s?.info.bot) this.d.audio.honk(hornOf(s.info.name), c.x, c.y, c.z); }
  photo: PhotoCam | null = null;               // photo mode moves the camera while the match is stopped
  private clock: Worker | null = null;
  stop() { this.clock?.terminate(); this.alive = false; cancelAnimationFrame(this.raf); this.d.keys.onPress = null; this.d.audio.stopMatch(); this.d.hud.show(false); }
  leave() { if (!this.outcome) { this.outcome = this.makeOutcome(false); } const o = this.outcome; this.stop(); this.resolve(o); }
  setPaused(p: boolean) { if (this.net) p = false; this.paused = p; this.d.audio.setPaused(p); this.d.keys.clear(); this.last = performance.now(); this.acc = 0; }
  restart() {
    if (this.match.cfg.freeplay) this.match.world.kickoff(); else {
      this.chat?.reset(); this.party = null; this.match.reset(); if (this.mode === 'replay') { this.d.hud.event({ type: 'replay', on: false }); this.d.audio.music('match', 0.6); } this.mode = 'live'; this.replay = null; this.pendingGoal = null; this.replayAt = -1; this.slowT = 0; this.worst = 0; this.overT = -1; this.outcome = null; this.objectivesDone.fill(false);
      this.rec.clear(); this.d.view.fx.clear();
    }
    this.script?.reset(this.match); this.cam.cut(); this.snap(); this.snap();
  }

  private snap() { const t = this.A; this.A = this.B; this.B = t; capture(this.match.world, this.match.time, this.B); }
  private press(a: string) {
    if (a === 'ballCam' && this.script?.noBall) return;
    if (a === 'ballCam') { if (this.me >= 0) { this.cam.ballCam = !this.cam.ballCam; this.d.audio.ui('move'); } else this.watchIdx++; }
    else if (a.startsWith('call')) this.call(+a[4] - 1);
    else if (a === 'reset' && this.match.cfg.freeplay) { if (this.script) { this.script.reset(this.match); if (this.script.noBall) { this.cam.cut(); this.d.view.fx.clear(); this.snap(); this.snap(); } } else this.resetBall(); }
    else if (a === 'jump' && this.mode === 'intro' && this.modeT > 0.5) this.modeT = 99;
    else if (a === 'jump' && this.overT > 1.5) this.overT = 99;
  }
  private resetBall() {
    const w = this.match.world, c = w.cars[this.me]; if (!c) return;
    const d = 900, x = Math.max(-3200, Math.min(3200, c.px + c.fx * d)), y = Math.max(-4200, Math.min(4200, c.py + c.fy * d));
    w.resetBall(x, y, 250); w.ball.vz = 250; c.boost = 100;
  }
  private call(i: number) {
    if (i < 0 || i > 3 || this.me < 0 || this.callCd > 0) return; this.callCd = 0.8;
    this.net?.call(i); this.gotCall(this.me, i);
  }
  // Online: a player who joined late drives this car now.
  rename(i: number, name: string) { const s = this.req.slots[i], h = this.hud.cars[i]; if (s) { s.info.name = h.name = name; s.info.bot = h.bot = false; } }
  gotCall(from: number, i: number) {
    const s = this.req.slots[from]; if (!s) return;
    this.d.hud.event({ type: 'call', from: s.info.name, team: s.info.team, text: CALL_TEXT[i] }); this.d.audio.ui('chat');
    this.bots.forEach((b, k) => { if (b && this.req.slots[k].info.team === s.info.team) b.call(CALLS[i], s.info.id); });
  }

  private step(t: number) {
    let real = (t - this.last) / 1000; this.last = t;
    if (real > 0.25) real = 0.25; if (real < 0) real = 0;
    if (this.paused) { this.photo?.step(real); this.d.view.draw(this.frame, 0, 0); return; }
    if (this.callCd > 0) this.callCd -= real;
    this.modeT += real;
    if (this.mode === 'intro') { this.intro(real); return; }
    if (this.mode === 'replay') { this.playReplay(real); return; }
    let scale = 1; if (this.slowT > 0) { this.slowT -= real; scale = 0.3; }
    this.acc += real * scale * (this.net?.rate ?? 1);
    // never fall into a spiral when the laptop hiccups
    let steps = 0; while (this.acc >= DT && steps < 30) { this.tick(); this.acc -= DT; steps++; if ((this.mode as string) !== 'live' || !this.alive) return; } if (steps >= 30) this.acc = 0;
    blend(this.A, this.B, this.acc / DT, this.frame); this.net?.smooth(this.frame, real); this.special(real);
    this.liveCamera(real);
    this.d.view.markers(this.script?.markers); if (this.script?.trial) this.trialFrame();
    this.d.view.draw(this.frame, real * scale, real);
    this.sound(real, scale); this.hudFrame(real); this.lively(real);
    if (this.replayAt >= 0) { this.replayAt -= real; if (this.replayAt < 0) this.beginReplay(); }
    if (this.overT >= 0) { this.overT += real; if (this.overT > 1.2 && !this.podiumOn && (!this.net || this.net.host)) this.podium(); if (this.podiumOn) this.cheer(real); if (this.overT > 7) this.finish(); }
  }

  // ---- demolition, king and homing ball ----
  private eye: Frame['ball'] | null = null; private aim = -1; private aimT = 0;      // demolition has no ball: the ball camera and the arrow follow an opponent instead
  private special(dt: number) {
    const w = this.match.world, R = w.rules, P = w.party, v = this.d.view, f = this.frame; if (!R.derby && !R.king && !R.homing) return;
    const live = this.match.phase === 'play' || this.match.phase === 'countdown', at = (id: number) => (id < 0 ? -1 : w.cars.findIndex((c) => c.id === id));
    if (R.homing) { v.ball.tint = 0.8; if (live && w.ball.lastTeam >= 0) v.ball.setTeamGlow(w.ball.lastTeam as Team, Math.min(1, 0.45 + 0.08 * P.rally)); return; }
    v.crown = live ? at(R.king ? P.hold : P.wanted) : -1;
    if (R.king) { const c = w.cars[at(P.hold)]; v.ball.setTeamGlow(c ? c.team : -1, onRoof(w) ? 1 : 0.55); return; }
    const me = this.me >= 0 ? f.cars[this.me] : f.cars[this.watchIdx % f.cars.length], team = this.me >= 0 ? this.myTeam() : this.req.slots[this.watchIdx % f.cars.length].info.team; this.aimT -= dt;
    if (this.aimT <= 0 || !f.cars[this.aim] || f.cars[this.aim].demoed) {
      let low = 1e9, k = -1; const fx = 1 - 2 * (me.qy * me.qy + me.qz * me.qz), fy = 2 * (me.qx * me.qy + me.qz * me.qw);
      f.cars.forEach((q, i) => { if (q.demoed || this.req.slots[i].info.team === team) return; const dx = q.x - me.x, dy = q.y - me.y, d = Math.hypot(dx, dy), s = d * (1.35 - (0.35 * (dx * fx + dy * fy)) / (d || 1)) - (i === this.aim ? 900 : 0) - (i === v.crown ? 1300 : 0); if (s < low) { low = s; k = i; } });
      this.aim = k; this.aimT = 0.7;
    }
    const q = f.cars[this.aim]; if (!q) { this.eye = null; return; } const e = (this.eye ??= { ...f.ball, vx: 0, vy: 0, vz: 0 }), g = Math.hypot(q.x - e.x, q.y - e.y) > 400 ? 1 - Math.exp(-7 * dt) : 1 - Math.exp(-22 * dt);
    e.x += (q.x - e.x) * g; e.y += (q.y - e.y) * g; e.z += (q.z + 30 - e.z) * g; e.visible = true;
  }
  private modeHud() {
    const w = this.match.world, R = w.rules, P = w.party; if (!R.derby && !R.king && !R.homing) return; const h = (this.hud.mode ??= { id: R.derby ? 'derby' : R.king ? 'king' : 'homing', car: -1, roof: false, target: this.match.cfg.goalLimit || 0, rally: 0, team: -1 }), id = R.king ? P.hold : R.derby ? P.wanted : -1;
    h.car = id < 0 ? -1 : w.cars.findIndex((c) => c.id === id); h.roof = R.king && onRoof(w); h.rally = P.rally; h.team = R.homing ? (w.ball.lastTeam as Team | -1) : -1;
  }

  private tick() {
    const m = this.match, w = m.world, me = this.me >= 0 ? w.cars[this.me] : null;
    if (me && m.phase !== 'over') this.d.keys.read(me, w.ball, this.cam.ballCam, me.controls);
    if (this.bots.length && m.phase !== 'over') for (let i = 0; i < this.bots.length; i++) { if (!this.bots[i] && this.net?.owns(i)) this.bots[i] = this.d.makeBot(this.req.slots[i].info.id, this.req.slots[i]); const b = this.bots[i]; if (b && (!this.net || this.net.owns(i))) { const c = w.cars[i]; if (m.phase === 'countdown') { Object.assign(c.controls, noControls()); c.controls.boost = m.phaseT > 2.6; } else Object.assign(c.controls, b.think(w)); } }
    if (this.net) { this.net.before(m, this.me); if (this.net.dirty) { this.net.dirty = false; capture(w, m.time, this.B); } }
    this.script?.before?.(m); m.tick(); this.net?.after(m); this.script?.tick(m);
    for (const e of w.events) this.simEvent(e);
    w.events.length = 0;
    for (const e of m.out) this.matchEvent(e);
    m.out.length = 0;
    this.snap();
    if (m.phase !== 'countdown' && this.recTick++ % 2 === 0) this.rec.add(w, m.time);
  }

  private simEvent(e: SimEvent) {
    const v = this.d.view, w = this.match.world;
    this.rec.event(e); this.script?.event(e, this.match); if (e.type === 'demo') this.chat?.demo(e.car, e.other);
    v.event(e, this.frame); this.d.audio.event(e, this.req.slots[this.me]?.info.id ?? -1);
    const mine = this.me >= 0 && 'car' in e && e.car === w.cars[this.me].id;
    if (mine) {
      if (e.type === 'touch') { this.cam.shake(Math.min(0.55, e.speed / 4200)); if (e.speed > 900) this.cam.punch(3); }
      else if (e.type === 'demo') this.cam.shake(0.7); else if (e.type === 'bump') this.cam.shake(0.35);
      else if (e.type === 'land') this.cam.shake(0.12); else if (e.type === 'scrape') this.cam.shake(Math.min(0.3, e.speed / 4000)); else if (e.type === 'dodge') this.cam.punch(2);
      else if (e.type === 'flipReset') this.d.hud.event({ type: 'flipReady' });
    }
    if ((e.type === 'demo' || e.type === 'bump') && this.me >= 0 && e.other === w.cars[this.me].id) this.cam.shake(e.type === 'demo' ? 1 : 0.6);
    if (e.type === 'demo') this.d.hud.event({ type: 'feed', text: `${this.name(e.car)} demolished ${this.name(e.other)}`, team: this.info(e.car)?.team ?? -1 });
    if (e.type === 'goal') {
      const scorer = this.info(w.ball.lastCar);
      if (!this.match.cfg.freeplay) v.stage.setScore(this.match.score[0], this.match.score[1], this.clockText());
      v.goal(scorer && scorer.team === e.team ? scorer.look.explosion : 'classic', e.team, e.x, e.y, e.z);
      this.d.audio.goal(e.team, this.myTeam() === e.team, scorer?.look.explosion || 'classic');
      const d = this.me >= 0 ? Math.hypot(w.cars[this.me].px - e.x, w.cars[this.me].py - e.y) : 4000; this.cam.shake(Math.max(0.25, 1 - d / 6000));
      if (this.match.cfg.freeplay && !this.script) setTimeout(() => { if (this.alive && w.ballGone) w.resetBall(0, 0, 400); }, 1600);
    }
  }
  private info(id: number) { return this.req.slots.find((s) => s.info.id === id)?.info; }
  private name(id: number) { return this.info(id)?.name || 'Someone'; }
  private myTeam(): Team { return this.me >= 0 ? this.req.slots[this.me].info.team : 0; }

  private matchEvent(e: MatchEvent) {
    const { hud, audio, view } = this.d, m = this.match;
    if (e.type === 'count') { hud.event({ type: 'count', n: e.n }); audio.countdown(e.n); if (e.n === 3) { this.cam.cut(); for (const b of this.bots) b?.reset(); view.fx.clear(); view.ball.setTeamGlow(-1, 0); } }
    else if (e.type === 'kickoff') { hud.event({ type: 'count', n: 0 }); this.chat?.kickoff(); }
    else if (e.type === 'goalScored') {
      const g = e.goal, mine = g.team === this.myTeam();
      if (m.cfg.freeplay) { if (this.script?.bigGoals) this.bigGoal(g); return; }
      hud.event({ type: 'goal', goal: g, scorer: g.scorer >= 0 ? this.name(g.scorer) : '', assist: g.assist >= 0 ? this.name(g.assist) : '', mine });
      const my = this.myTeam(); this.worst = Math.max(this.worst, m.score[1 - my] - m.score[my]);
      this.chat?.goal(g); const by = this.req.slots.findIndex((s) => s.info.id === g.scorer); this.party = { t: 0, cars: this.req.slots.map((_, i) => i).filter((i) => this.req.slots[i].info.bot && this.req.slots[i].info.team === g.team).sort((a, b) => +(b === by) - +(a === by)) };
      if (!this.net) this.slowT = 0.45;
      // homing ball has goals every few seconds, so only a real rally, your own goal or the winner is worth seeing again
      if (this.d.settings.hud.replays && (!m.rules.homing || m.world.party.rally >= 4 || g.overtime || g.scorer === this.req.slots[this.me]?.info.id)) { this.pendingGoal = g; this.replayAt = 1.3; m.hold = true; }
      view.stage.setScore(m.score[0], m.score[1], this.clockText());
    } else if (e.type === 'overtime') { hud.event({ type: 'overtime' }); audio.crowd('chant'); this.chat?.overtime(); }
    else if (e.type === 'final') hud.event({ type: 'final' });
    else if (e.type === 'lastSeconds') audio.tenSeconds();
    else if (e.type === 'nearMiss') { audio.crowd('gasp'); }
    else if (e.type === 'award') {
      const mine = this.me >= 0 && e.car === m.world.cars[this.me].id;
      const T: Record<string, string> = { shot: 'Shot on goal', save: 'Save', epicSave: 'Epic save', assist: 'Assist', goal: 'Goal', demo: 'Demolition', clear: 'Clearance', flipReset: 'Flip reset', aerialHit: 'Aerial hit', hatTrick: 'Hat trick', centre: 'Centre ball', firstTouch: 'First touch' };
      if (mine) { hud.event({ type: 'award', text: T[e.kind], points: e.points }); if (e.kind === 'epicSave' || e.kind === 'save' || e.kind === 'hatTrick') audio.ui('medal'); }
      else if (e.kind === 'epicSave' || e.kind === 'hatTrick') hud.event({ type: 'feed', text: `${this.name(e.car)}: ${T[e.kind]}`, team: this.info(e.car)?.team ?? -1 });
      if (e.kind === 'save' || e.kind === 'epicSave') { audio.crowd('cheer'); this.chat?.save(e.car); }
    } else if (e.type === 'trick') {
      if (this.me >= 0 && e.car === m.world.cars[this.me].id) { hud.event({ type: 'award', text: e.name, points: e.points }); if (e.points >= 20) audio.ui('medal'); } else if (e.points >= 20) hud.event({ type: 'feed', text: `${this.name(e.car)}: ${e.name}`, team: this.info(e.car)?.team ?? -1 });
    } else if (e.type === 'hit') {
      const mine = this.me >= 0 && e.car === m.world.cars[this.me].id, meHit = this.me >= 0 && e.other === m.world.cars[this.me].id;
      if (mine) { hud.event({ type: 'award', text: e.wreck ? (e.wanted ? 'Wanted car wrecked' : 'Wreck') : e.wanted ? 'Hit the wanted car' : 'Hard hit', points: e.points }); if (e.wreck) audio.ui('medal'); else audio.ring(0.5); }
      else if (meHit && e.wreck) hud.event({ type: 'banner', text: `${this.name(e.car)} wrecked you`, sub: 'Back in a moment', tone: 'bad' });
      if (e.wreck && e.wanted) { audio.crowd('cheer'); }
    } else if (e.type === 'wanted') {
      if (e.car < 0) return; if (this.me >= 0 && e.car === m.world.cars[this.me].id) { hud.event({ type: 'banner', text: 'You are wanted!', sub: 'Hits on you count double. Keep moving.', tone: 'epic' }); audio.crowd('chant'); }
      else { hud.event({ type: 'feed', text: `${this.name(e.car)} is wanted: hits count double`, team: this.info(e.car)?.team ?? -1 }); audio.ring(0.1); }
    } else if (e.type === 'hold') {
      const mine = this.me >= 0 && e.car === m.world.cars[this.me].id, ours = this.info(e.car)?.team === this.myTeam(); if (!e.steal) return;
      if (mine) hud.event({ type: 'award', text: 'Stolen', points: 0 }); audio.ring(ours ? 0.9 : 0); if (!ours && m.score[1 - this.myTeam()] > (m.cfg.goalLimit || 1e9) * 0.85) audio.crowd('gasp');
    } else if (e.type === 'rally') {
      audio.ring(Math.min(1, e.n / 10)); if (this.me >= 0 && e.car === m.world.cars[this.me].id) hud.event({ type: 'award', text: 'Sent it back', points: 0 });
      if (e.n >= 5 && e.n % 5 === 0) { hud.event({ type: 'banner', text: `${e.n} returns`, sub: 'And it keeps getting faster', tone: 'epic' }); audio.crowd('cheer'); }
    } else if (e.type === 'over') {
      this.outcome = this.makeOutcome(true); this.overT = 0; this.d.keys.clear(); this.chat?.over(e.winner);
      const won = e.winner === -1 ? null : e.winner === this.myTeam(); audio.whistle(); audio.matchEnd(won); if (e.winner !== -1) view.fx.confetti(e.winner);
      hud.event({ type: 'over', outcome: this.outcome });
    }
  }
  // A goal in a lesson that deserves the whole show: slow motion, confetti, cheers and the replay.
  private bigGoal(g: Goal) {
    const { hud, audio, view } = this.d; this.script!.goal?.(g); if (g.team !== this.myTeam()) return;
    hud.event({ type: 'goal', goal: g, scorer: this.name(this.req.slots[this.me].info.id), assist: '', mine: true }); hud.event({ type: 'banner', text: 'Your first goal!', sub: 'The whole stadium saw that', tone: 'epic' });
    view.fx.confetti(g.team); audio.crowd('cheer'); audio.ui('medal'); this.slowT = 0.45; this.pendingGoal = g; this.replayAt = 1.6; this.match.score[0] = 1; view.stage.setScore(1, 0, '');
  }
  // The winners line up in the centre circle, best player in front. After a draw everyone does.
  private podiumOn = false; private hopT = 0.6;
  private podium() {
    this.podiumOn = true; const m = this.match, w = m.world, mvp = this.outcome?.mvp ?? 0, up = w.cars.map((c, i) => ({ c, i })).filter((q) => m.winner === -1 || q.c.team === m.winner), side = up.filter((q) => q.i !== mvp);
    w.ballGone = true; for (const c of w.cars) if (m.winner !== -1 && c.team !== m.winner) { c.demoed = true; c.respawnT = 99; c.boosting = false; }
    for (const { c, i } of up) { const k = side.findIndex((q) => q.i === i), x = i === mvp ? 0 : (k % 2 ? -1 : 1) * (190 + Math.floor(k / 2) * 190), y = i === mvp ? -130 : 40 + Math.floor(k / 2) * 60; c.demoed = false; c.place(x, y, 17, -Math.PI / 2 + x * 0.0009, 100); }
    this.d.view.fx.clear(); this.cam.cut(); this.snap(); this.snap(); if (m.winner !== -1) this.d.view.fx.confetti(m.winner);
  }
  private cheer(dt: number) {
    this.hopT -= dt; if (this.hopT > 0) return; this.hopT = 0.45;
    const on = this.match.world.cars.filter((c) => !c.demoed && c.onGround), c = on[Math.floor(Math.random() * on.length)]; if (c) { if (Math.random() < 0.35) this.honk(this.match.world.cars.indexOf(c)); c.vz += 330; c.wz += (Math.random() - 0.5) * 3; c.wy += (Math.random() - 0.5) * 1.5; }
  }

  private liveCamera(dt: number) {
    const f = this.frame, m = this.match;
    if (this.overT >= 0 && (this.podiumOn || (this.net && !this.net.host && this.overT > 1.2))) {
      const a = -1.95 + this.overT * 0.13, r = 840 - this.overT * 45; this.cam.look(Math.cos(a) * r, Math.sin(a) * r, 190, 0, 0, 95, 62, dt); return;
    }
    let i = this.me; if (i < 0) i = this.watchIdx % f.cars.length;
    this.cam.lookBack = this.me >= 0 && this.d.keys.down('lookBack');
    const c = f.cars[i];
    if (c.demoed) { this.cam.look(this.cam.pos.x, this.cam.pos.y, this.cam.pos.z, (this.eye || f.ball).x, (this.eye || f.ball).y, (this.eye || f.ball).z, 95, dt); return; }
    this.cam.follow(c, this.eye || f.ball, dt); this.d.view.clearTop = i === this.me;
  }
  private intro(dt: number) {
    const len = 4.6, t = this.modeT, f = this.frame; blend(this.A, this.B, 1, f);
    const k = Math.min(1, t / len), a = -2.4 + k * 1.5, r = 5200 - k * 1900;
    this.cam.look(Math.cos(a) * r * 0.68, Math.sin(a) * r, 1250 - k * 800, 0, 0, 300 - k * 150, 75, dt);
    this.d.view.draw(f, dt, dt); this.sound(dt, 1); this.hudFrame(dt, 'intro');
    if (t >= len) { this.mode = 'live'; this.modeT = 0; this.acc = 0; this.cam.cut(); }
  }

  private beginReplay() {
    const g = this.pendingGoal; this.replayAt = -1; if (!g || this.rec.length < 2) { this.match.hold = false; return; }
    this.mode = 'replay'; this.modeT = 0; const from = Math.max(0, g.recTime - 2.4, this.script?.replayFrom || 0);
    let ev = 0; while (ev < this.rec.events.length && this.rec.events[ev].t < from) ev++;
    this.replay = { goal: g, t: from, from, to: g.recTime + 0.65, ev, skip: 0, armed: false };
    this.d.view.fx.clear(); this.cam.cut(); this.d.audio.music('replay', 0.4); this.cine.x = 1e9;
    this.d.hud.event({ type: 'replay', on: true, goal: g, scorer: g.scorer >= 0 ? this.name(g.scorer) : '' });
  }
  private playReplay(real: number) {
    const r = this.replay!, k = this.d.keys, left = r.goal.recTime - r.t;
    if (!k.down('jump')) { r.armed = true; r.skip = Math.max(0, r.skip - real * 3); } else if (r.armed) r.skip += real / 0.3;
    k.read(null, null, false);
    const N = this.net; if (N) { N.idle(this.match, real); if (r.skip >= 1) N.voteSkip(); r.skip = Math.min(r.skip, N.host && N.replaySkip ? 1 : 0.99); if (!N.host && N.hostPhase && N.hostPhase !== 'goal') r.skip = 1; else if (!N.host) r.t = Math.min(r.t, r.to - 0.05); }
    const speed = left < 0.35 && left > -0.2 ? 0.35 : 1, dt = real * speed; r.t += dt;
    const f = this.frame; this.rec.at(r.t, f); if (this.match.rules.homing && f.ball.team! >= 0) this.d.view.ball.setTeamGlow(f.ball.team as Team, 0.8);
    const ev = this.rec.events; while (r.ev < ev.length && ev[r.ev].t <= r.t) { const e = ev[r.ev++].e; if (e.type === 'goal') this.d.view.goal(this.info(r.goal.scorer)?.look.explosion || 'classic', e.team, e.x, e.y, e.z); else this.d.view.event(e, f); this.d.audio.event(e, -1); if (e.type === 'goal') this.d.audio.goal(e.team, false, 'classic'); }
    const idx = this.req.slots.findIndex((s) => s.info.id === r.goal.scorer);
    if (left > 0.95 && idx >= 0) { this.cam.ballCam = true; this.cam.lookBack = false; this.cam.follow(f.cars[idx], f.ball, real); }
    else this.goalCam(f, r.goal.team, real);
    this.d.view.draw(f, dt, real); this.sound(real, speed); this.hudFrame(real, 'replay', Math.min(1, r.skip)); this.lively(real);
    if (r.t >= r.to || r.skip >= 1) {
      this.mode = 'live'; this.modeT = 0; this.replay = null; this.net?.endReplay(); this.match.hold = false; this.match.phaseT = 99; this.acc = 0; this.last = performance.now(); k.clear();
      this.d.view.fx.clear(); this.cam.cut(); this.cam.ballCam = this.d.settings.camera.ballCam; this.d.audio.music('match', 0.6); this.d.hud.event({ type: 'replay', on: false }); this.script?.afterReplay?.();
    }
  }
  // Beside the goal, turning with the ball.
  private goalCam(f: Frame, team: Team, dt: number) {
    const s = team === 0 ? 1 : -1, c = this.cine, b = f.ball;
    if (c.x > 1e8) { const side = b.x > 0 ? -1 : 1; c.x = side * 1650; c.y = s * 3950; c.z = 420; c.tx = b.x; c.ty = b.y; c.tz = b.z; }
    if (b.visible) { const k = 1 - Math.exp(-9 * dt); c.tx += (b.x - c.tx) * k; c.ty += (b.y - c.ty) * k; c.tz += (b.z - c.tz) * k; }
    this.cam.look(c.x, c.y, c.z, c.tx, c.ty, c.tz * 0.8 + 60, 82, dt);
  }

  private sound(dt: number, scale: number) {
    const b = this.frame.ball, c = this.cam, s = this.match.world.arena.shape;
    const near = b.visible ? Math.max(0, (Math.abs(b.y) - s.hy * 0.45) / (s.hy * 0.55)) * Math.min(1, 0.4 + Math.hypot(b.vx, b.vy) / 2500) : 0;
    this.excite += (Math.max(near, this.match.phase === 'goal' ? 1 : 0) - this.excite) * (1 - Math.exp(-2.5 * dt));
    this.d.view.stage.excite(this.excite); this.d.audio.excite(this.excite);
    this.d.audio.update(this.frame, dt, { x: c.pos.x, y: c.pos.y, z: c.pos.z, rx: c.right.x, ry: c.right.y, rz: 0 }, this.me, scale);
  }
  private clockText() { const m = this.match; if (!m.timed) return ''; if (m.cfg.minutes >= 60 && !m.overtime) { const t = Math.floor(m.cfg.minutes * 60 - m.clock); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }      /* no time limit: count up */ const s = m.overtime ? Math.floor(m.clock) : Math.ceil(m.clock); return (m.overtime ? '+' : '') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  live(): LiveStats { const m = this.match, t = this.myTeam(); return { me: m.stats[Math.max(0, this.me)], mine: m.score[t], theirs: m.score[1 - t], clock: m.clock, overtime: m.overtime, all: m.stats, time: m.time }; }

  private hudFrame(dt: number, show?: HudState['phase'], skip = 0) {
    const h = this.hud, m = this.match, f = this.frame, v = this.d.view, w = m.world, me = this.me >= 0 ? w.cars[this.me] : null;
    h.phase = show || (this.script ? 'drill' : m.cfg.freeplay ? 'free' : m.phase); h.score[0] = m.score[0]; h.score[1] = m.score[1]; h.clock = this.clockText(); h.overtime = m.overtime; h.lastTen = m.timed && !m.overtime && m.clock <= 10;
    const i = this.me >= 0 ? this.me : this.watchIdx % f.cars.length, c = f.cars[i];
    h.boost = c.boost; h.boosting = c.boosting; h.speed = Math.hypot(c.vx, c.vy, c.vz); h.supersonic = c.supersonic; h.inAir = !c.ground; h.canFlip = me ? me.canFlip() : true; h.ballCam = this.cam.ballCam;
    this.canFlip = h.canFlip;
    const P = this.cam.pos;
    for (let k = 0; k < f.cars.length; k++) {
      const q = f.cars[k], o = h.cars[k]; v.project(q.x, q.y, q.z + 95, this.p); o.boost = q.boost; o.demoed = q.demoed; o.respawn = w.cars[k].respawnT; o.sx = this.p.x; o.sy = this.p.y;
      o.onScreen = !this.p.behind && !q.demoed && this.p.x > 0 && this.p.x < 1 && this.p.y > 0 && this.p.y < 1; o.dist = Math.hypot(q.x - P.x, q.y - P.y, q.z - P.z); o.ping = this.net?.pings[k];
    }
    const goal = this.script?.noBall ? this.script.markers!.find((q) => q.on) : undefined, b = goal ? { ...goal, visible: true } : this.eye || f.ball; v.project(b.x, b.y, b.z, this.p); h.ball.sx = this.p.x; h.ball.sy = this.p.y; h.ball.onScreen = !b.visible || (!this.p.behind && this.p.x > 0.02 && this.p.x < 0.98 && this.p.y > 0.02 && this.p.y < 0.98);
    h.ball.angle = Math.atan2((this.p.x - 0.5) * (this.p.behind ? -1 : 1), (0.5 - this.p.y) * (this.p.behind ? -1 : 1)); h.ball.dist = Math.hypot(b.x - c.x, b.y - c.y, b.z - c.z); h.ball.height = b.z;
    h.fps = v.fps; h.ping = this.net?.ping || 0; h.showScores = this.d.keys.down('scores'); h.skipHold = skip; h.hint = this.script?.hint || ''; h.drill = this.script?.hud; h.trial = this.script?.trial;
    this.modeHud();
    if (w.rules.items && me) {
      const I = w.items, k = this.me, id = I.has[k] || I.act[k] || '', o = (h.item ??= { id: '', name: '', ready: false, wait: 0, active: 0 });
      o.id = id; o.name = id ? ITEMS[id].name : ''; o.ready = !!I.has[k] && canUse(w, k); o.wait = I.has[k] ? 0 : Math.max(0, I.wait[k] ?? 0); o.active = I.act[k] ? I.left[k] : 0;
    }
    this.hudT += dt;
    if (this.hudT > 0.25) {
      this.hudT = 0; if (m.phase === 'play' && m.timed && m.cfg.minutes > 1.5 && !m.overtime) this.chat?.clock(m.clock, m.score); v.stage.setScore(m.score[0], m.score[1], h.clock);
      if (this.req.objectives && this.me >= 0) { const L = this.live(); this.req.objectives.forEach((o, k) => { const r = o.check?.(L); if (!r) return; const q = h.objectives[k]; if (r.done && !this.objectivesDone[k]) this.d.audio.ui('medal'); q.done = this.objectivesDone[k] = r.done; q.failed = !!r.failed; q.progress = r.progress || ''; }); }
    }
    this.d.hud.update(h);
    if (this.script?.done && this.overT < 0 && this.mode === 'live') { this.outcome = this.makeOutcome(true); this.finish(); }
  }

  makeOutcome(finished: boolean): MatchOutcome {
    const m = this.match, t = this.myTeam(); let mvp = 0, best = -1;
    m.stats.forEach((s, i) => { const v = s.score + (m.winner === this.req.slots[i].info.team ? 1e6 : 0) /* the best of the winners */; if (v > best) { best = v; mvp = i; } });
    return { finished, score: [m.score[0], m.score[1]], winner: finished ? m.winner : ((1 - t) as Team), myTeam: t, overtime: m.overtime, goals: m.goals, slots: this.req.slots, stats: m.stats, seconds: m.time, mvp, worstDeficit: this.worst, objectives: (this.req.objectives || []).map((o, i) => ({ id: o.id, done: this.objectivesDone[i] })), drill: this.script?.result, ...(m.points ? { points: true } : null) };
  }
  private finish() { const o = this.outcome || this.makeOutcome(true); this.stop(); this.resolve(o); }
  clipMeta(name: string) { return { name, arena: this.req.arena, mode: this.req.mode, cars: this.req.slots.map((s) => s.info), ballRadius: this.match.world.ball.radius }; }
  highlights(): Clip[] { return this.match.goals.map((g) => this.rec.clip(g.recTime - 6, g.recTime + 2, this.clipMeta(`${g.scorer >= 0 ? this.name(g.scorer) : 'Goal'}, ${Math.floor(g.time / 60)}:${String(Math.floor(g.time % 60)).padStart(2, '0')}`))); }
}
