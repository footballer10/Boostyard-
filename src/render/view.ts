import * as THREE from 'three';
import { SOCCAR } from '../sim/arena';
import type { ArenaShape } from '../sim/arena';
import type { SimEvent } from '../sim/world';
import type { ArenaId, CarInfo, Frame, Quality, Team } from '../game/types';
import { Stage } from './arena/stage';
import { BallModel } from './cars/ball';
import type { BallKind } from './cars/ball';
import { CarModel, preloadBodies } from './cars/car';
import { Effects } from './fx/fx';
import { CrownFx } from './modefx';
import { Post } from './post';
import { access, setTeamColours } from './palette';
import { toV } from './space';
import { GhostCar, TrialRings } from './trialfx';
import type { TrialRing } from './trialfx';

// Puts arena, cars, ball, effects and picture finishing together, and keeps the picture smooth on slow laptops.
const ORDER: Quality[] = ['low', 'medium', 'high', 'ultra'];
const tv = new THREE.Vector3();
export class View {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2600);
  stage: Stage; post: Post; fx: Effects; ball: BallModel; cars: CarModel[] = [];
  quality: Quality; auto = true; scale = 1; fps = 60; drawMs = 0;
  private infos: CarInfo[] = []; private nozzles: THREE.Object3D[][] = [];
  private capped = false; private same = 0; private lastFps = 0; private before: [Quality] | null = null; private slow = 0; private good = 0; private acc = 0; private frames = 0; private lastDrop = -1e9; private raises = 0; private time = 0;
  private tmp = new THREE.Vector3();
  onLost: (() => void) | null = null; arenaId: ArenaId | null = null; private shapeKey = '';

  constructor(public canvas: HTMLCanvasElement, quality: Quality | 'auto') {
    this.auto = quality === 'auto'; this.quality = quality === 'auto' ? guess() : quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.info.autoReset = false;
    this.stage = new Stage(this.renderer, this.scene, this.quality);
    this.fx = new Effects(this.scene, this.quality);
    this.ball = new BallModel(this.quality); this.scene.add(this.ball.mesh);
    this.post = new Post(this.renderer, this.scene, this.camera, this.quality);
    this.resize(); addEventListener('resize', () => this.resize());
    // The browser can take the graphics away (sleep, a full memory). three.js picks up again when they come back; if they don't, say so.
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); const t = setTimeout(() => this.onLost?.(), 4000); canvas.addEventListener('webglcontextrestored', () => { clearTimeout(t); this.resize(); }, { once: true }); });
  }
  async setup(arena: ArenaId, infos: CarInfo[], shape: ArenaShape = SOCCAR, pads: { x: number; y: number; big: boolean }[] = [], ballRadius = 91.25, kind: BallKind = 'ball') {
    this.setGhost(null); this.gates?.hide(); this.crown = -1; this.last = [arena, infos, shape, pads, ballRadius, kind]; const key = arena + JSON.stringify(shape) + pads.length;
    if (key !== this.shapeKey) { await this.stage.load(arena, shape, pads); this.shapeKey = key; this.arenaId = arena; this.fx.under = this.stage.under; }
    await preloadBodies(infos.map((i) => i.look.body)); this.setCars(infos);
    this.ball.tint = 0; this.ball.setKind(kind); this.ball.setRadius(ballRadius); this.ball.setEnv(this.stage.env); this.ball.setTeamGlow(-1, 0);
    await this.warm();
  }
  // Draws everything once behind the loading screen, effects included, so the first boost, wreck or goal doesn't make the picture stop.
  private warmed = '';
  private async warm() {
    const key = this.quality + this.arenaId; this.rest = 2; if (key === this.warmed) return; this.warmed = key;
    try {
      const r = this.renderer; r.setRenderTarget(this.post.target); const ready = r.compileAsync(this.scene, this.camera); r.setRenderTarget(null);
      await Promise.race([ready, new Promise((ok) => setTimeout(ok, 4000))]); const back = this.fx.prime(); this.post.render(0); back();
    } catch { /* then things get prepared when they are first seen */ }
  }
  // Team colours and softer flashes from the settings. New team colours need the arena, cars and trails to be built again.
  private last: Parameters<View['setup']> | null = null;
  async setAccess(easy: boolean, calm: boolean) { access.calm = calm; if (!setTeamColours(easy)) return; this.shapeKey = ''; if (this.last) await this.setup(...this.last); }
  setCars(infos: CarInfo[]) {
    for (const c of this.cars) { this.scene.remove(c.group); c.dispose(); }
    this.infos = infos; this.fx.clear(); this.fx.setup(infos);
    this.cars = infos.map((i) => { const c = new CarModel(i, this.quality); c.setEnv(this.stage.env); this.scene.add(c.group); return c; });
    this.nozzles = this.cars.map((c) => c.nozzle);
  }
  setQuality(q: Quality | 'auto') {
    this.auto = q === 'auto'; const n = q === 'auto' ? guess() : q; this.scale = 1;
    if (n !== this.quality) this.applyQuality(n); this.resize();
  }
  private applyQuality(q: Quality) { this.quality = q; this.stage.setQuality(q); this.fx.setQuality(q); this.ball.setQuality(q); for (const c of this.cars) { c.setQuality(q); c.setEnv(this.stage.env); } this.post.setQuality(q); this.fresh = true; this.rest = 2; }
  resize() {
    const w = Math.max(1, this.canvas.clientWidth || innerWidth), h = Math.max(1, this.canvas.clientHeight || innerHeight);
    const cap = this.quality === 'ultra' ? 5e6 : this.quality === 'high' ? 2.4e6 : this.quality === 'medium' ? 1.7e6 : 1.05e6;
    const pr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(cap / (w * h))) * this.scale;
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); this.post.setSize(w, h, pr);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.fresh = true;
  }
  private gates: TrialRings | null = null; private ghostCar: GhostCar | null = null; ghost: Frame['cars'][number] | null = null;
  // The car of an earlier run, drawn as light. Set `ghost` to its pose before each picture.
  setGhost(info: CarInfo | null, tint: [number, number, number] = [0.5, 1.4, 2]) { this.ghostCar?.dispose(); this.ghostCar = info && new GhostCar(this.scene, info, this.quality, tint); this.ghost = null; }
  private rings: THREE.Mesh[] = [];
  crown = -1; private crownFx: CrownFx | null = null;      // index of the car that wears the crown (demolition and king)
  // Rings for training. The next one is bright, the later ones faint.
  markers(list?: TrialRing[]) {
    if (list?.[0]?.nx !== undefined) { (this.gates ??= new TrialRings(this.scene)).update(list, performance.now() / 1000, 1 / 60); list = undefined; } else this.gates?.hide();
    if (!list?.length) { for (const r of this.rings) r.visible = false; return; }
    let first = true;
    for (let i = 0; i < Math.max(list.length, this.rings.length); i++) {
      let r = this.rings[i]; const m = list[i];
      if (!r) { r = this.rings[i] = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 10, 48), new THREE.MeshBasicMaterial({ color: 0x8dffb0, transparent: true, toneMapped: false })); this.scene.add(r); }
      r.visible = !!m && m.on; if (!m || !m.on) continue;
      toV(m.x, m.y, m.z, r.position); r.scale.setScalar(m.r * 0.01); r.lookAt(this.camera.position);
      const q = r.material as THREE.MeshBasicMaterial; q.opacity = first ? 1 : 0.28; q.color.setRGB(first ? 0.6 : 0.4, first ? 2.2 : 0.8, first ? 1 : 0.9); first = false;
    }
  }
  // While driving, the topper of your own car ducks away when the ball is right behind it on the screen. The session switches this on for the chase view only.
  clearTop = false;
  private topper(me: number, f: Frame) {
    const c = f.cars[me], m = this.cars[me]; if (!this.clearTop || !f.ball.visible) { m.hide = this.clearTop = false; return; }
    const o = this.camera.position, up = tv.set(0, 0.6, 0).applyQuaternion(m.group.quaternion), hx = -c.x * 0.01 + up.x - o.x, hy = c.z * 0.01 + up.y - o.y, hz = -c.y * 0.01 + up.z - o.z, bx = -f.ball.x * 0.01 - o.x, by = f.ball.z * 0.01 - o.y, bz = -f.ball.y * 0.01 - o.z;
    const h = Math.hypot(hx, hy, hz), b = Math.hypot(bx, by, bz), a = Math.acos(Math.min(1, (hx * bx + hy * by + hz * bz) / (h * b || 1))), need = Math.atan2(0.11, h) + Math.atan2(0.92, b); m.hide = b > h && a < need * (m.hide ? 1.15 : 1); this.clearTop = false;
  }
  // A paused match is a still picture, so it is only drawn again when the camera moves (photo mode) or now and then.
  private seen = new THREE.Matrix4(); private drawnAt = -1e9; private fresh = true;
  private unchanged(dt: number, realDt: number): boolean {
    const now = performance.now(); this.camera.updateMatrixWorld(); const same = dt === 0 && realDt === 0 && !this.fresh && now - this.drawnAt < 250 && this.seen.equals(this.camera.matrixWorld);
    if (!same) { this.seen.copy(this.camera.matrixWorld); this.drawnAt = now; this.fresh = false; } return same;
  }
  draw(f: Frame, dt: number, realDt: number) {
    if (this.unchanged(dt, realDt)) return;
    this.time += dt;
    const mine = this.infos.findIndex((c) => c.me); if (mine >= 0) this.topper(mine, f);
    for (let i = 0; i < this.cars.length; i++) this.cars[i].update(f.cars[i], dt, this.time);
    if (this.crown >= 0 || this.crownFx) (this.crownFx ??= new CrownFx(this.scene)).update(f.cars[this.crown] || null, f.ball, this.crown === mine, realDt, performance.now() / 1000);
    this.ball.mesh.visible = f.ball.visible; this.ball.update(f.ball, dt);
    const me = this.infos.findIndex((c) => c.me), q = me >= 0 ? f.cars[me] : f.ball; this.stage.focus(q.x, q.y, q.z);
    this.ghostCar?.update(this.ghost, dt, this.time, this.camera.position, me >= 0 ? f.cars[me] : undefined);
    this.camera.updateMatrixWorld(); this.scene.updateMatrixWorld();
    this.stage.update(f, dt, this.camera); this.fx.update(f, dt, this.camera, this.nozzles);
    this.renderer.info.reset(); const t = performance.now(); this.post.render(dt); this.drawMs = performance.now() - t;
    this.watch(realDt);
  }
  // One picture at an exact size for photo mode. tall = how much of the window's height it shows. grab() copies it before the screen goes back to normal.
  still(f: Frame, w: number, h: number, tall: number, grab: () => void) {
    const c = this.camera, fov = c.fov;
    try {
      this.renderer.setPixelRatio(1); this.renderer.setSize(w, h, false); this.post.setSize(w, h, 1);
      c.aspect = w / h; c.fov = (Math.atan(Math.tan((fov * Math.PI) / 360) * tall) * 360) / Math.PI; c.updateProjectionMatrix(); this.fresh = true; this.draw(f, 0, 0); grab();
    } finally { c.fov = fov; this.resize(); this.draw(f, 0, 0); }
  }
  event(e: SimEvent, f: Frame) {
    this.fx.event(e, f);
    if (e.type === 'touch') { const i = this.infos.findIndex((c) => c.id === e.car); if (i >= 0) this.ball.setTeamGlow(this.infos[i].team, Math.min(1, 0.4 + e.speed / 2000)); }
  }
  goal(explosion: string, team: Team, x: number, y: number, z: number) { this.fx.goal(explosion, team, x, y, z); this.stage.goal(team, x, y, z); this.post.flash(0.32); }
  // Screen position (0..1) of a point in the arena. behind = true when it is behind the camera.
  project(x: number, y: number, z: number, out: { x: number; y: number; behind: boolean }) {
    const v = toV(x, y, z, this.tmp); v.applyMatrix4(this.camera.matrixWorldInverse); out.behind = v.z > -0.05;
    v.applyMatrix4(this.camera.projectionMatrix); out.x = v.x * 0.5 + 0.5; out.y = 0.5 - v.y * 0.5; return out;
  }
  // Lowers the picture size first, then the detail, when the laptop can't hold the frame rate. Physics is never touched.
  // Every change is followed by a pause, because the change itself costs a few slow frames that must not cause the next one.
  private rest = 2; private lastRaise = -1e9;
  private watch(dt: number) {
    if (dt <= 0 || dt > 0.4 || document.hidden) return;
    this.acc += dt; this.frames++;
    if (this.acc < 1) return;
    this.fps = this.frames / this.acc; this.acc = 0; this.frames = 0;
    if (!this.auto) return; if (this.rest > 0) { this.rest--; return; }
    const now = performance.now(), fps = this.fps;
    if (fps < 53) { this.slow++; this.good = 0; } else { this.slow = 0; this.good++; }
    // Some browsers hold the picture at a steady 30 when the laptop saves power, and some screens show 50. A plainer picture can't help then, so give the good one back.
    if (this.capped && fps > 26) { this.slow = 0; return; }
    if (this.slow >= 2 || (this.slow && fps < 36)) {
      if (this.before && steady(fps) && Math.abs(fps - this.lastFps) < 1.5 && ++this.same >= 2) { this.capped = true; this.slow = 0; this.scale = 1; const [q] = this.before; if (q !== this.quality) this.applyQuality(q); this.resize(); return; }
      if (!this.before) this.before = [this.quality]; this.lastFps = fps; this.slow = 0; this.lastDrop = now; if (now - this.lastRaise < 60000) this.raises = 9;      // going up again was a mistake: stay here
      if (this.scale > 0.72) { this.scale = Math.max(0.7, this.scale - (now - this.lastRaise < 60000 ? 0.1 : fps < 42 ? 0.3 : 0.15)); this.resize(); }
      else { const i = ORDER.indexOf(this.quality); if (i > 0) { this.scale = 0.9; this.applyQuality(ORDER[i - 1]); this.resize(); } }
      this.rest = Math.max(this.rest, 1);
    } else if (this.good > 25 && now - this.lastDrop > 40000 && this.scale < 1 && this.raises < 3) { this.good = 0; this.raises++; this.lastRaise = now; this.scale = Math.min(1, this.scale + 0.1); this.resize(); this.rest = 1; }
  }
}
const steady = (fps: number) => Math.abs(fps - 30) < 1.5 || Math.abs(fps - 50) < 1.2;
function guess(): Quality {
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return 'low';
    const x = gl.getExtension('WEBGL_debug_renderer_info'), n = String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/.test(n)) return 'low';
    if (/apple|rtx|radeon rx|geforce gtx 1[06-9]|arc\b/.test(n)) return 'high';
    if (/intel|uhd|iris|vega|radeon|adreno|mali/.test(n)) return 'medium';
    return 'high';
  } catch { return 'medium'; }
}
