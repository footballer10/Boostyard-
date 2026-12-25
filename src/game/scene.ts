// Plays short scenes in the real arena with real cars. The cars drive with the same physics as in a match; a scene only tells them where to go.
import type { GameAudio } from '../audio/audio';
import type { TrackId } from '../audio/music';
import { ChaseCam, defaultCamera } from '../render/camera';
import { Kettle } from '../render/kettle';
import type { View } from '../render/view';
import type { Car } from '../sim/car';
import { noControls } from '../sim/car';
import { DT } from '../sim/constants';
import { World } from '../sim/world';
import { blend, capture, newFrame, snapSize } from './snapshot';
import type { ArenaId, CarInfo, CarLook, Frame, Team } from './types';

export type V2 = [number, number]; export type V3 = [number, number, number];
// A camera shot. Either around a car (on: which one, az: degrees from its nose, d: distance, h: height, drift: degrees a second),
// or from a fixed place (at, gliding to `to`), looking at a point or following a car.
export interface Shot { on?: number; d?: number; az?: number; h?: number; drift?: number; at?: V3; to?: V3; look?: V3 | number; fov?: number }
// What a car does: drive through points, hop, flip. after: seconds into the beat. face: where to point when it has arrived (degrees).
export interface Act { c: number; go?: V2[]; v?: number; boost?: boolean; face?: number; hop?: number; flip?: 'f' | 'b' | 'l' | 'r'; after?: number }
export interface Beat { dur?: number; say?: [number, string]; shot?: Shot; do?: Act[]; fx?: 'confetti' | 'goal' }     // dur left out: as long as the line needs
export interface CastCar { name: string; sub?: string; look: CarLook; team: Team; at: [number, number, number, number?] }   // x, y, degrees, height
export interface SceneDef { id: string; arena: ArenaId; kicker: string; title: string; cast: CastCar[]; beats: Beat[]; ball?: V3; kettle?: { pieces: number; fresh?: number; at: V3 }; music?: TrackId; note?: string }
export interface SceneLine { who: string; sub?: string; text: string; team: Team; face: string; secs: number }
export interface SceneUi { ready(): void; line(l: SceneLine | null): void; end(): void }

// Time to read a line without hurry: a second to look up, then 15 letters a second.
export const lineTime = (t: string) => Math.max(1.8, 1 + t.length / 15);
export const beatTime = (b: Beat) => b.dur ?? (b.say ? lineTime(b.say[1]) : 1);
export const sceneTime = (d: SceneDef) => d.beats.reduce((a, b) => a + beatTime(b), 0);
const wrap = (a: number) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }, RAD = Math.PI / 180;
const yawOf = (q: { qx: number; qy: number; qz: number; qw: number }) => Math.atan2(2 * (q.qx * q.qy + q.qz * q.qw), 1 - 2 * (q.qy * q.qy + q.qz * q.qz));

interface Actor { path: V2[]; v: number; boost: boolean; face: number | null; flipT: number; flip: 'f' | 'b' | 'l' | 'r' }
export class ScenePlayer {
  private alive = true; private raf = 0; private done!: () => void; private wait = new Promise<void>((r) => (this.done = r)); private kettle: Kettle | null = null; private ending = false;
  readonly w = new World(); readonly actors: Actor[];
  constructor(readonly def: SceneDef) {
    const w = this.w; w.goalsOn = false;
    def.cast.forEach((c, i) => { const car = w.addCar(c.team, i); car.place(c.at[0], c.at[1], c.at[3] ?? 17, c.at[2] * RAD, 100); if (c.at[3]) car.onGround = false; });
    if (def.ball) w.resetBall(...def.ball); else { w.resetBall(0, 4000, 1500); w.ballGone = true; }
    this.actors = def.cast.map(() => ({ path: [], v: 1000, boost: false, face: null, flipT: -1, flip: 'f' }));
  }
  start(a: Act) {
    const k = this.actors[a.c], car = this.w.cars[a.c]; if (!k || !car) return;
    if (a.go) { k.path = a.go.map((p) => [...p] as V2); k.v = a.v ?? 1000; k.boost = !!a.boost; k.face = a.face ?? null; }
    if (a.hop && car.onGround) { car.vz += 210 * a.hop; car.wx += 0.5; }
    if (a.flip) { k.flipT = 0; k.flip = a.flip; }
  }
  // One physics step: steer every car along its path and brake in time.
  tick() {
    this.w.cars.forEach((c, i) => {
      const k = this.actors[i], o = Object.assign(c.controls, noControls()), yaw = yawOf(c), fwd = c.vx * Math.cos(yaw) + c.vy * Math.sin(yaw); c.boost = 100;
      if (k.flipT >= 0) {
        const t = (k.flipT += DT); o.jump = t < 0.1 || (t > 0.16 && t < 0.24); if (t > 0.16 && t < 0.3) { if (k.flip === 'f') o.pitch = -1; else if (k.flip === 'b') o.pitch = 1; else o.yaw = k.flip === 'l' ? -1 : 1; }
        if (t > 0.3 && c.onGround) k.flipT = -1; return;
      }
      const p = k.path[0];
      if (p && c.onGround) {
        const dx = p[0] - c.px, dy = p[1] - c.py, d = Math.hypot(dx, dy), a = wrap(Math.atan2(dy, dx) - yaw), last = k.path.length === 1;
        if (d < (last ? 45 : 260) || (last && d < 220 && Math.abs(a) > 1.4)) { k.path.shift(); return; }
        const want = Math.min(k.v, last ? Math.sqrt(2 * 1500 * Math.max(0, d - 30)) : 1e9) * (Math.abs(a) > 0.9 ? 0.55 : 1), e = want - fwd;
        o.steer = Math.max(-1, Math.min(1, a * 3)); o.throttle = e > 20 ? 1 : e < -90 ? -1 : e < -20 ? 0 : 0.4; o.boost = k.boost && e > 150 && Math.abs(a) < 0.3;
      } else if (c.onGround && !p) {
        if (Math.abs(fwd) > 25) o.throttle = fwd > 0 ? -1 : 1;
        else if (k.face !== null) { const a = wrap(k.face * RAD - yaw); if (Math.abs(a) > 0.12) { c.vz += 150; c.wz = Math.max(-5, Math.min(5, a / 0.46)); } k.face = null; }
      }
    });
    this.w.step();
  }
  skip() { this.ending = true; }
  // Drives the whole scene without drawing: used by the tests.
  rehearse(): { t: number; cars: Car[] } { let t = 0; for (const b of this.def.beats) { const T = beatTime(b), todo = [...(b.do || [])]; for (let q = 0; q < T; q += DT) { for (const a of [...todo]) if ((a.after || 0) <= q) { this.start(a); todo.splice(todo.indexOf(a), 1); } this.tick(); this.w.events.length = 0; t += DT; } } return { t, cars: this.w.cars }; }

  async run(view: View, audio: GameAudio, ui: SceneUi) {
    const { def, w } = this, n = def.cast.length, P = w.pads.length, infos: CarInfo[] = def.cast.map((c, i) => ({ id: i, team: c.team, name: c.name, look: c.look, bot: true, me: i === 0 }));
    await view.setup(def.arena, infos, w.arena.shape, w.pads); if (this.ending) return;
    const cam = new ChaseCam(view.camera, { ...defaultCamera(), shake: 0.3 }, w.arena), f = newFrame(n, P); let A = new Float32Array(snapSize(n, P)), B = new Float32Array(A.length); capture(w, 0, A); capture(w, 0, B); blend(A, B, 1, f);
    // One portrait of everybody who speaks, taken with the real camera before the curtain opens.
    const faces = def.cast.map((_, i) => (def.beats.some((b, k) => b.say?.[0] === i && def.beats.slice(0, k + 1).reverse().find((q) => q.shot)?.shot?.on !== i) ? this.portrait(view, cam, f, i) : ''));
    if (def.kettle) { this.kettle = new Kettle(def.kettle.pieces, def.kettle.fresh, def.kettle.at, view.stage.env); view.scene.add(this.kettle.group); }
    view.fx.clear(); audio.startMatch(infos, def.arena); audio.music(def.music || 'replay', 0.8); ui.ready();
    let bi = -1, bt = 0, len = 0, shot: Shot = def.beats[0]?.shot || {}, st = 0, sl = 1, yaw0 = 0, todo: Act[] = [], nod = 0, last = performance.now(), acc = 0, T = 0, out = 0, low = false;
    const next = () => {
      bi++; bt = 0; const b = def.beats[bi]; if (!b) { this.ending = true; ui.line(null); return; }
      len = beatTime(b); todo = [...(b.do || [])];
      if (b.shot) { shot = b.shot; st = 0; low = !!b.say; sl = len; for (let k = bi + 1; k < def.beats.length && !def.beats[k].shot; k++) sl += beatTime(def.beats[k]); if (shot.on !== undefined) yaw0 = yawOf(f.cars[shot.on]); cam.cut(); }
      if (b.say) { const c = def.cast[b.say[0]]; ui.line({ who: c.name, sub: c.sub, text: b.say[1], team: c.team, face: shot.on === b.say[0] ? '' : faces[b.say[0]], secs: len }); audio.ui('chat'); this.start({ c: b.say[0], hop: 0.7 }); nod = 0.5; } else ui.line(null);
      if (b.fx === 'confetti') { view.fx.confetti(0); audio.crowd('cheer'); } else if (b.fx === 'goal') { view.goal(def.cast[0].look.explosion, 0, 0, 4900, 500);     // over the far goal: any nearer and the cloud hides the picture
        audio.crowd('cheer'); audio.excite(1); }
    };
    next();
    const loop = (now: number) => {
      if (!this.alive) return; this.raf = requestAnimationFrame(loop); const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
      if (this.ending) { out += dt; if (out > 0.3) { this.stop(view, audio); return; } if (out === dt) ui.end(); } else if ((bt += dt) >= len) next();
      T += dt; st += dt; for (const a of [...todo]) if ((a.after || 0) <= bt) { this.start(a); todo.splice(todo.indexOf(a), 1); }
      const b = def.beats[Math.min(bi, def.beats.length - 1)]; if (b.say && (nod -= dt) < 0 && bt < len - 0.7) { nod = 0.42 + (T % 0.3); const c = w.cars[b.say[0]]; if (c.onGround) { c.vz += 55; c.wx += (bi % 2 ? 1 : -1) * 0.7; } }
      acc += dt; let s = 0; while (acc >= DT && s++ < 14) { acc -= DT; this.tick(); for (const e of w.events) { view.event(e, f); audio.event(e, -1); } w.events.length = 0; [A, B] = [B, A]; capture(w, T, B); } if (s >= 14) acc = 0;
      blend(A, B, Math.min(1, acc / DT), f); this.kettle?.update(dt); this.aim(cam, shot, f, st, sl, yaw0, dt, low);
      view.draw(f, dt, dt); audio.update(f, dt, { x: cam.pos.x, y: cam.pos.y, z: cam.pos.z, rx: cam.right.x, ry: cam.right.y, rz: 0 }, -1, 1);
    };
    this.raf = requestAnimationFrame(loop); await this.wait;
  }
  private aim(cam: ChaseCam, s: Shot, f: Frame, t: number, len: number, yaw0: number, dt: number, low: boolean) {
    let x: number, y: number, z: number, tx = 0, ty = 0, tz = 60; const k0 = Math.min(1, t / Math.max(0.1, len)), k = k0 * k0 * (3 - 2 * k0);
    if (s.on !== undefined) { const c = f.cars[s.on], a = yaw0 + ((s.az ?? 30) + (s.drift ?? 0) * t) * RAD, d = s.d ?? 380; x = c.x + Math.cos(a) * d; y = c.y + Math.sin(a) * d; z = 17 + (s.h ?? 100); tx = c.x; ty = c.y; tz = 22 + (c.z - 17) * 0.5; }
    else { const a = s.at || [0, -1500, 400], b = s.to || a; x = a[0] + (b[0] - a[0]) * k; y = a[1] + (b[1] - a[1]) * k; z = a[2] + (b[2] - a[2]) * k; if (typeof s.look === 'number') { const c = f.cars[s.look]; tx = c.x; ty = c.y; tz = c.z + 10; } else if (s.look) [tx, ty, tz] = s.look; }
    const A = this.w.arena, d = A.dist(x, y, z); if (d < 50) { x += A.nx * (50 - d); y += A.ny * (50 - d); z += A.nz * (50 - d); }
    if (low) tz -= Math.hypot(tx - x, ty - y, tz - z) * Math.tan(((s.fov ?? 60) * RAD) / 2) * 0.14;     // leave room for the box with the words
    cam.look(x, y, z, tx, ty, tz, s.fov ?? 60, dt);
  }
  private portrait(view: View, cam: ChaseCam, f: Frame, i: number): string {
    const c = f.cars[i], a = yawOf(c) + 32 * RAD, dim = 2 ** 0.5; cam.cut(); cam.look(c.x + Math.cos(a) * 215, c.y + Math.sin(a) * 215, c.z + 62, c.x, c.y, c.z + 14, 50, 0); view.draw(f, 0, 0);
    const o = document.createElement('canvas'), q = view.canvas, h = q.height * 0.92, w = Math.min(q.width, h * dim); o.width = 340; o.height = 240; o.getContext('2d')!.drawImage(q, (q.width - w) / 2, (q.height - h) / 2, w, h, 0, 0, 340, 240); return o.toDataURL('image/jpeg', 0.88);
  }
  private stop(view: View, audio: GameAudio) {
    if (!this.alive) return; this.alive = false; cancelAnimationFrame(this.raf); if (this.kettle) { view.scene.remove(this.kettle.group); this.kettle.dispose(); this.kettle = null; } view.fx.clear(); audio.stopMatch(); this.done();
  }
}
