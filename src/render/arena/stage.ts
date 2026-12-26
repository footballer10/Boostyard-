import * as THREE from 'three';
import type { ArenaId, Frame, Quality, Team } from '../../game/types.ts';
import type { ArenaShape } from '../../sim/arena.ts';
import { access } from '../palette.ts';
import { Pads } from './pads.ts';
import { buildScenery, type Scenery } from './scenery.ts';
import { buildShell, sharedUniforms, type Shared, type Shell } from './shell.ts';
import { Sky } from './sky.ts';
import { solidMaterial } from './solid.ts';
import { buildLights, buildStands, type Stands } from './stands.ts';
import { ARENA_NAMES, BLUE, ORANGE, THEMES, type Theme } from './themes.ts';
import { Geo, col, dims, mix3, vec } from './util.ts';
export { ARENA_NAMES };

const Q = {
  low: { sky: 512, crowd: 0.28, big: 1.5, dense: 0.3, shadow: 0, beams: false },
  medium: { sky: 768, crowd: 0.6, big: 1.12, dense: 0.6, shadow: 1024, beams: true },
  high: { sky: 1024, crowd: 1, big: 1, dense: 1, shadow: 2048, beams: true },
  ultra: { sky: 1024, crowd: 1, big: 1, dense: 1, shadow: 2048, beams: true },
} as const;
const nextFrame = () => new Promise<void>((r) => setTimeout(r, 0));

export class Stage {
  env: THREE.Texture | null = null;
  under = 0.3;                                                // light under the cars, stronger where the pitch is dark
  sun = new THREE.DirectionalLight(0xffffff, 2);
  readonly root = new THREE.Group();
  private fill = new THREE.HemisphereLight(0xffffff, 0x444444, 0.5);
  private theme: Theme | null = null; private shared: Shared | null = null; private sky: Sky | null = null; private shell: Shell | null = null;
  private stands: Stands | null = null; private scenery: Scenery | null = null; private pads: Pads | null = null; private beams: THREE.Mesh | null = null; private weather: THREE.Mesh[] = [];
  private time = 0; private excited = 0.25; private want = 0.25; private goalLeft = 0; private blue = 0; private orange = 0; private clock = '5:00'; private showing = '';
  private focusOn = false; private fx = 0; private fy = 0; private fz = 0; private gen = 0; private keyDir = new THREE.Vector3(0, 1, 0);
  private r1 = new THREE.Vector3(); private r2 = new THREE.Vector3();

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private quality: Quality) {
    this.root.name = 'arena'; scene.add(this.root, this.sun, this.sun.target, this.fill);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03; this.applyShadow();
  }
  private applyShadow() {
    const s = Q[this.quality].shadow; this.sun.castShadow = s > 0;
    if (s && this.sun.shadow.mapSize.x !== s) { this.sun.shadow.mapSize.set(s, s); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.sun.shadow.radius = 2.2;
  }

  async load(id: ArenaId, shape: ArenaShape, pads: { x: number; y: number; big: boolean }[]): Promise<void> {
    const my = ++this.gen, t = THEMES[id], q = Q[this.quality]; this.clear(); this.theme = t; { const c = col(t.floorB); this.under = Math.min(0.42, Math.max(0.08, 0.5 - (c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1) * 4)); }
    const d = dims(shape), sky = new Sky(this.renderer, t, q.sky); this.sky = sky;
    const sh = (this.shared = sharedUniforms(t, d, sky.cube.texture)); this.env = sky.makeEnv(sh);
    this.scene.environment = this.env; this.scene.userData.grade = t.grade; this.scene.background = null;
    this.root.add(sky.dome); await nextFrame(); if (my !== this.gen) return;
    const cc = t.crowd.map(col).reduce((a, b) => mix3(a, b, 0.4)), crowdGlow = new THREE.Vector3(...cc).multiplyScalar(0.10).add(vec(t.sky, 0.05));
    this.shell = buildShell(shape, t, sh, crowdGlow); this.root.add(this.shell.group); await nextFrame(); if (my !== this.gen) return;
    const win = ['#ffd08a', '#ffe8c0', '#9fd8ff'].map((c) => vec(c)), cap = vec(id === 'snow' ? '#dcebff' : '#ffffff'), own: Record<string, number> = id === 'reef' ? { CAUST: 1 } : {}, mat = solidMaterial(sh, win, cap, own);
    const sc = (this.scenery = buildScenery(t, this.shell, sh, q.dense, (def) => (def ? solidMaterial(sh, win, cap, { ...own, ...def }) : mat))); sc.windows.forEach((w, i) => win[i].copy(vec(w)));
    await nextFrame(); if (my !== this.gen) return;
    const sg = new Geo(), st = (this.stands = buildStands(this.shell, t, sh, sg));
    const near = new THREE.Mesh(sg.build(), mat), far = new THREE.Mesh(sc.solid.build(), mat); near.name = 'stands'; far.name = 'scenery'; near.renderOrder = 1; far.renderOrder = 2; far.frustumCulled = near.frustumCulled = false;
    this.root.add(near, far, st.group, ...sc.extra); this.weather = sc.extra.filter((o) => o.name === 'weather') as THREE.Mesh[];
    const li = buildLights(st.beams, [...st.glows, ...sc.glows], sh); this.beams = li.beams; this.root.add(li.beams, li.glows);
    this.pads = new Pads(pads, sh); this.root.add(this.pads.group);
    this.keyDir.copy(sh.uKey.value as THREE.Vector3); this.sun.color.copy(new THREE.Color().setRGB(...col(t.key))); this.sun.intensity = t.keyPower * 1.15;
    this.fill.color.setRGB(...col(t.sky)); this.fill.groundColor.setRGB(...col(t.ground)); this.fill.intensity = t.ambient * 0.95; this.placeSun(); this.setQuality(this.quality);
    this.root.traverse((o) => { o.matrixAutoUpdate = !!o.userData.moves; o.updateMatrix(); }); this.showing = ''; this.screen();
  }
  private placeSun() {
    const c = this.sun.shadow.camera, d = this.shell?.d; if (!d) return;
    // Without a focus point the map covers the whole pitch; with one it covers a sharper 88 m square around it.
    const half = this.focusOn ? 44 : Math.hypot(d.hx, d.hz) * 0.94, dist = 110;
    if (c.right !== half) { c.left = c.bottom = -half; c.right = c.top = half; c.near = 10; c.far = 230; c.updateProjectionMatrix(); }
    let x = this.focusOn ? this.fx : 0, z = this.focusOn ? this.fz : 0; const y = 0;
    if (this.focusOn) { // move in whole shadow pixels so edges do not crawl
      const k = this.keyDir, tex = (half * 2) / this.sun.shadow.mapSize.x, r = this.r1.set(k.z, 0, -k.x).normalize(), u = this.r2.crossVectors(k, r); const a = x * r.x + z * r.z, b = x * u.x + z * u.z, da = Math.round(a / tex) * tex - a, db = (Math.round(b / tex) * tex - b) / Math.max(0.2, Math.hypot(u.x, u.z)) ** 2; x += r.x * da + u.x * db; z += r.z * da + u.z * db;
    }
    this.sun.target.position.set(x, y, z); this.sun.position.copy(this.keyDir).multiplyScalar(dist).add(this.sun.target.position); this.sun.target.updateMatrixWorld();
  }
  // Point the shadows should be sharpest around, in game units (usually your own car).
  focus(x: number, y: number, z: number) { this.focusOn = true; this.fx = -x * 0.01; this.fy = z * 0.01; this.fz = -y * 0.01; }

  update(frame: Frame, dt: number, _camera: THREE.Camera): void {
    const s = this.shared; if (!s || !this.pads) return; this.time += dt; s.uTime.value = this.time;
    this.excited += (this.want - this.excited) * Math.min(1, dt * 2.5); s.uExcite.value = this.excited;
    const p = s.uPulse.value as THREE.Vector4; p.z += dt; p.w = (p.z < 4.5 ? Math.min(1, (4.5 - p.z) / 1.8) : 0) * (access.calm ? 0.2 : 1);
    this.pads.update(frame.pads, dt); this.scenery?.tick?.(this.time);
    if (this.goalLeft > 0) { this.goalLeft -= dt; if (this.goalLeft <= 0) this.screen(); }
    this.placeSun();
  }
  goal(team: Team, x: number, y: number, _z: number): void {
    const s = this.shared; if (!s) return; (s.uPulse.value as THREE.Vector4).set(-x * 0.01, -y * 0.01, 0, 1); (s.uPulseCol.value as THREE.Vector3).copy(vec(team === 0 ? BLUE : ORANGE, access.calm ? 0.6 : 1.6)); this.goalLeft = 5;
    this.showing = ''; this.stands?.drawScreen(this.blue, this.orange, this.clock, team);
  }
  excite(v: number) { this.want = Math.min(1, Math.max(0, v)); }
  setScore(blue: number, orange: number, clock: string) { this.blue = blue; this.orange = orange; this.clock = clock; if (this.goalLeft <= 0) this.screen(); }
  private screen() { const k = `${this.blue}|${this.orange}|${this.clock}`; if (k === this.showing || !this.stands) return; this.showing = k; this.stands.drawScreen(this.blue, this.orange, this.clock, -1); }
  setQuality(q: Quality) {
    this.quality = q; this.applyShadow(); const k = Q[q], st = this.stands; if (!st) return;
    (st.crowd.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.round(st.crowdMax * k.crowd); (st.crowd.material as THREE.ShaderMaterial).uniforms.uBig.value = k.big; if (this.beams) this.beams.visible = k.beams;
    for (const w of this.weather) w.visible = q !== 'low';
  }
  private clear() {
    const seen = new Set<THREE.Material>();
    this.root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.geometry.dispose(); for (const x of Array.isArray(m.material) ? m.material : [m.material]) if (!seen.has(x)) { seen.add(x); const u = (x as THREE.ShaderMaterial).uniforms; for (const k of ['uMap']) (u?.[k]?.value as THREE.Texture | undefined)?.dispose(); x.dispose(); } });
    this.root.clear(); this.sky?.dispose(); this.sky = null; this.env = null; if (this.scene.environment) this.scene.environment = null; this.stands = null; this.scenery = null; this.pads = null; this.shell = null; this.shared = null; this.beams = null; this.weather = []; this.goalLeft = 0;
  }
  dispose() { this.gen++; this.clear(); this.sun.shadow.map?.dispose(); this.scene.remove(this.root, this.sun, this.sun.target, this.fill); this.sun.dispose(); this.fill.dispose(); }
}
