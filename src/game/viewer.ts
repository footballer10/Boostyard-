import type { GameAudio } from '../audio/audio';
import { ChaseCam } from '../render/camera';
import type { View } from '../render/view';
import { Arena } from '../sim/arena';
import { defaultRules, World } from '../sim/world';
import type { MatchRequest } from './api';
import { modeBall, modeConfig } from './modes';
import { Recorder } from './recorder';
import type { Clip } from './recorder';
import type { Settings } from './settings';
import { newFrame } from './snapshot';
import type { PhotoCam } from './photo';
import type { Frame } from './types';
// Replay viewer: play, pause, slow motion, jump in time, and three cameras (ball, player, free flight).
export type ViewerCam = 'ball' | 'player' | 'free';
export class ClipViewer {
  t = 0; playing = true; speed = 1; camera: ViewerCam = 'player'; player = 0; readonly length: number; readonly marks: { t: number; team: number }[];
  onTick: ((t: number) => void) | null = null;
  photo: PhotoCam | null = null; arena!: Arena; frame!: Frame;
  private rec: Recorder; private alive = true; private held = new Set<string>(); private x = 0; private y = -3000; private z = 700; private yaw = Math.PI / 2; private pitch = -0.15; private end!: () => void;
  constructor(private clip: Clip, private view: View, private audio: GameAudio, private settings: Settings) { this.player = Math.max(0, clip.cars.findIndex((q) => q.me)); this.rec = Recorder.from(clip); this.length = this.rec.length; this.marks = clip.events.filter((e) => e.e.type === 'goal').map((e) => ({ t: e.t, team: (e.e as { team: number }).team })); }
  seek(t: number) { this.t = Math.max(0, Math.min(this.length, t)); this.view.fx.clear(); }
  stop() { this.alive = false; this.end?.(); }
  async run() {
    const c = this.clip, r = { mode: c.mode } as MatchRequest, cfg = modeConfig(r), A = new Arena(cfg.shape), f = newFrame(c.cars.length, c.pads);
    this.arena = A; this.frame = f;
    const pads = (cfg.makeWorld ? cfg.makeWorld(defaultRules()).pads : World.defaultPads()).slice(0, c.pads);
    await this.view.setup(c.arena, c.cars, A.shape, pads, c.ballRadius, modeBall(r));
    if (!this.alive) return;
    const cam = new ChaseCam(this.view.camera, this.settings.camera, A); let last = performance.now(), sel = this.player;
    const down = (e: KeyboardEvent) => { this.held.add(e.code); if (this.camera === 'free' && /Arrow|Key[WASDQE]/.test(e.code)) e.preventDefault(); }, up = (e: KeyboardEvent) => this.held.delete(e.code);
    addEventListener('keydown', down); addEventListener('keyup', up);
    const wait = new Promise<void>((r) => (this.end = r));
    const loop = (now: number) => {
      if (!this.alive) return; requestAnimationFrame(loop); const real = Math.min(0.1, (now - last) / 1000), dt = this.playing ? real * this.speed : 0; last = now; const t0 = this.t;
      this.t = Math.min(this.length, this.t + dt); if (this.t >= this.length) this.playing = false; this.rec.at(this.t, f);
      if (dt > 0) for (const e of c.events) if (e.t > t0 && e.t <= this.t) { if (e.e.type === 'goal') this.view.goal('classic', e.e.team, e.e.x, e.e.y, e.e.z); else this.view.event(e.e, f); this.audio.event(e.e, -1); }
      if (c.mode === 'homing' && f.ball.team! >= 0) { this.view.ball.tint = 0.8; this.view.ball.setTeamGlow(f.ball.team as 0 | 1, 0.8); }
      if (sel !== this.player) { sel = this.player; cam.cut(); }
      if (this.photo) this.photo.step(real);
      else if (this.camera === 'player') cam.follow(f.cars[this.player % f.cars.length], f.ball, real);
      else if (this.camera === 'ball') { const b = f.ball, s = b.y > 0 ? 1 : -1; cam.look(b.x * 0.4 + (b.x > 0 ? -1500 : 1500), b.y - s * 1700, 700, b.x, b.y, b.z, 75, real); this.x = cam.pos.x; this.y = cam.pos.y; this.z = cam.pos.z; }
      else {
        const h = (k: string) => (this.held.has(k) ? 1 : 0), v = 2200 * real * (h('ShiftLeft') ? 2 : 1), r = 1.6 * real;
        this.yaw -= (h('ArrowLeft') - h('ArrowRight')) * r; this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch + (h('ArrowUp') - h('ArrowDown')) * r));
        const cx = Math.cos(this.yaw), sx = Math.sin(this.yaw), F = h('KeyW') - h('KeyS'), R = h('KeyD') - h('KeyA'); this.x += (cx * F - sx * R) * v; this.y += (sx * F + cx * R) * v; this.z += (h('KeyE') - h('KeyQ')) * v + Math.sin(this.pitch) * F * v;
        const d = A.dist(this.x, this.y, this.z); if (d < 40) { this.x += A.nx * (40 - d); this.y += A.ny * (40 - d); this.z += A.nz * (40 - d); }
        cam.look(this.x, this.y, this.z, this.x + cx * Math.cos(this.pitch) * 100, this.y + sx * Math.cos(this.pitch) * 100, this.z + Math.sin(this.pitch) * 100, 85, real);
      }
      this.view.draw(f, dt, real); this.onTick?.(this.t);
    };
    requestAnimationFrame(loop); await wait; removeEventListener('keydown', down); removeEventListener('keyup', up);
  }
}
