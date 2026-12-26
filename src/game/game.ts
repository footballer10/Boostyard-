import { Pacer } from '../render/pace';
import { Bot } from '../bots/bot';
import { makeBot } from '../bots/modes';
import { GameAudio } from '../audio/audio';
import { Keyboard } from '../input/keys';
import { pad } from '../input/pad';
import { ChaseCam } from '../render/camera';
import { View } from '../render/view';
import { Arena } from '../sim/arena';
import { World } from '../sim/world';
import { DEFAULT_LOOKS } from '../content/cosmetics';
import type { GameApi, HudApi, MatchOutcome, MatchRequest } from './api';
import { modeConfig, modeBall } from './modes';
import type { Clip } from './recorder';
import { PhotoCam } from './photo';
import { Session } from './session';
import type { NetLink } from './session';
import { makeScript } from '../training/runner';
import { loadSettings, saveSettings } from './settings';
import { newFrame, snapSize, capture, blend } from './snapshot';
import type { ArenaId, CarLook } from './types';
import { ClipViewer } from './viewer';

// Everything the menus can ask the game to do.
export class Game implements GameApi {
  settings = loadSettings(); view: View; audio = new GameAudio() as GameAudio & GameApi['audio']; keyboard: Keyboard; hud!: HudApi;
  session: Session | null = null; onPause: (() => void) | null = null;
  net: NetLink | null = null;
  private lastClip: Clip | null = null; private best: Clip[] = []; private demo: Backdrop | null = null; private viewer: ClipViewer | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.view = new View(canvas, this.settings.graphics.quality);
    void this.view.setAccess(this.settings.graphics.colorblind, this.settings.graphics.reduceFlashes);
    this.keyboard = new Keyboard(this.settings.input);
    this.keyboard.enabled = false;
    pad.inMenu = () => !this.keyboard.enabled; pad.onPress = (a) => this.keyboard.onPress?.(a); pad.onPause = () => { if (this.session && !this.session.paused) this.onPause?.(); };
    const wake = () => this.audio.unlock(); addEventListener('keydown', wake); addEventListener('pointerdown', wake);
    this.audio.setVolumes(this.settings.volume);
    addEventListener('keydown', (e) => { if (this.session && !this.session.paused && this.settings.input.keys.pause.includes(e.code) && !e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); this.onPause?.(); } }, true);
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.session && !this.session.net && !this.session.paused) this.onPause?.(); });
  }
  applySettings() {
    saveSettings(this.settings); this.keyboard.settings = this.settings.input; this.keyboard.rebuild(); this.audio.setVolumes(this.settings.volume); this.view.setQuality(this.settings.graphics.quality); void this.view.setAccess(this.settings.graphics.colorblind, this.settings.graphics.reduceFlashes);
    if (this.session) { this.session.cam.settings = this.settings.camera; this.session.cam.ballCam = this.settings.camera.ballCam; }
  }
  async play(r: MatchRequest, net: NetLink | null = null): Promise<MatchOutcome> {
    this.backdrop(false); this.viewer?.stop();
    const s = (this.session = new Session(r, { view: this.view, audio: this.audio, keys: this.keyboard, hud: this.hud, settings: this.settings, makeBot: (id, slot) => makeBot(id, slot.profile ?? { level: 5, style: 'balanced' }, r.mode), config: modeConfig, ballKind: modeBall }, makeScript(r, () => this.session?.cam.ballCam ?? true), net || this.net));
    if (s.net) s.net.onCall = (car, c) => s.gotCall(car, c);
    await s.start();
    const o = await s.done;
    this.lastClip = s.rec.length > 1 ? s.rec.clip(Math.max(0, s.rec.length - 600), s.rec.length, s.clipMeta('Last match')) : null; this.best = s.highlights();
    if (this.session !== s) return o;                                          // another match has started meanwhile
    this.session = null; this.keyboard.enabled = false; this.audio.music(null, 0.8);
    return o;
  }
  pause(on: boolean) { this.session?.setPaused(on); this.keyboard.enabled = !on; }
  restart() { this.session?.restart(); }
  leave() { this.session?.leave(); }
  async watchClip(c: Clip) { this.backdrop(false); this.viewer = new ClipViewer(c, this.view, this.audio, this.settings); await this.viewer.run(); this.viewer = null; }
  // Photo mode: only while a match is paused or a replay is open, never online (the match would go on).
  photo(): PhotoCam | null {
    this.endPhoto(); const s = this.session, v = this.viewer; if (s ? s.net || !s.paused : !v?.frame) return null;
    if (v && !s) v.playing = false; const p = s ? new PhotoCam(this.view, this.settings, s.match.world.arena, s.frame) : new PhotoCam(this.view, this.settings, v!.arena, v!.frame); (s || v)!.photo = p; return p;
  }
  endPhoto() { for (const o of [this.session, this.viewer]) if (o?.photo) { o.photo.close(); o.photo = null; } }
  get clipViewer() { return this.viewer; }
  lastRecording() { return this.lastClip; }
  highlights() { return this.best; }
  backdrop(on: boolean, look?: CarLook) {
    if (!on) { this.demo?.stop(); this.demo = null; return; }
    if (this.demo || this.session) return;
    this.demo = new Backdrop(this.view, look);
  }
}

// Bots play quietly behind the main menu while the camera glides around the arena.
class Backdrop {
  private alive = true; private raf = 0;
  constructor(private view: View, look?: CarLook) { void this.run(look); }
  stop() { this.alive = false; cancelAnimationFrame(this.raf); }
  private async run(look?: CarLook) {
    const ids: ArenaId[] = ['sunset', 'neon', 'reef', 'orbital', 'garden', 'canyon', 'volcano', 'snow'], arena = ids[Math.floor(Date.now() / 3.6e6) % ids.length];
    const w = new World(); w.goalsOn = true; const infos = [0, 1, 2, 3].map((i) => ({ id: i, team: (i % 2) as 0 | 1, name: '', look: i === 0 && look ? look : i % 2 ? DEFAULT_LOOKS.orange : DEFAULT_LOOKS.blue, bot: true, me: false }));
    for (const i of infos) w.addCar(i.team, i.id); w.kickoff();
    const bots = infos.map((i) => new Bot(i.id, { level: 7, style: 'balanced', seed: i.id }));
    await this.view.setup(this.view.arenaId ?? arena, infos, w.arena.shape, w.pads); if (!this.alive) return;
    const cam = new ChaseCam(this.view.camera, { ...{ distance: 280, height: 110, angle: -4, fov: 90, stiffness: 0.4, swivel: 0.5, shake: 0, ballCam: true } }, new Arena());
    let A = new Float32Array(snapSize(4, w.pads.length)), B = new Float32Array(A.length); const f = newFrame(4, w.pads.length); capture(w, 0, A); capture(w, 0, B);
    let last = performance.now(), acc = 0, t = 0, gone = 0; const pace = new Pacer();
    const loop = (now: number) => {
      if (!this.alive) return; this.raf = requestAnimationFrame(loop); if (!pace.due(now, 60)) return; const dt = Math.min(0.1, (now - last) / 1000); last = now; acc += dt; t += dt;
      let n = 0; while (acc >= 1 / 120 && n++ < 14) { acc -= 1 / 120; w.cars.forEach((c, i) => Object.assign(c.controls, bots[i].think(w))); w.step(); for (const e of w.events) { this.view.event(e, f); if (e.type === 'goal') this.view.goal('classic', e.team, e.x, e.y, e.z); } w.events.length = 0; if (w.ballGone && (gone += 1 / 120) > 3) { gone = 0; w.kickoff(); bots.forEach((b) => b.reset()); } [A, B] = [B, A]; capture(w, t, B); }
      blend(A, B, Math.min(1, acc * 120), f);
      const a = t * 0.05; cam.look(Math.cos(a) * 2700, Math.sin(a) * 3600, 900 + Math.sin(t * 0.11) * 300, f.ball.x * 0.25, f.ball.y * 0.25, 150, 72, dt);
      this.view.draw(f, dt, dt);
    };
    this.raf = requestAnimationFrame(loop);
  }
}
