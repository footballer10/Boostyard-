// Test page for the effects: /dev/fx.html?scene=boost&trail=lava&cam=chase. Without `shot` it runs live, with buttons.
// Screenshots: open with ?shot=1, then call window.show({ scene, t, cam, trail, goal, team, quality }).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Effects } from '../src/render/fx/fx';
import { EXPLOSIONS, TRAILS } from '../src/content/fxlist';
import { S, toQ } from '../src/render/space';
import type { CarInfo, CarPose, Frame, Quality, Team } from '../src/game/types';
import type { SimEvent } from '../src/sim/world';
import type { ItemId } from '../src/sim/items';

interface Opt { scene: string; t: number; cam: string; trail: string; goal: string; team: Team; quality: Quality; slow: number; ground: string }
const opt: Opt = { scene: 'boost', t: 1, cam: 'chase', trail: 'classic', goal: 'classic', team: 0, quality: 'high', slow: 1, ground: 'dark' };
const url = new URLSearchParams(location.search), shot = url.has('shot');
for (const k of Object.keys(opt) as (keyof Opt)[]) { const v = url.get(k); if (v !== null) (opt as unknown as Record<string, unknown>)[k] = typeof opt[k] === 'number' ? +v : v; }
if (shot) document.body.className = 'shot';

const r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
r.toneMapping = THREE.ACESFilmicToneMapping; r.setPixelRatio(shot ? 1 : Math.min(devicePixelRatio, 1.5)); document.body.append(r.domElement); r.info.autoReset = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
const comp = new EffectComposer(r); comp.addPass(new RenderPass(scene, cam)); const bloom = new UnrealBloomPass(new THREE.Vector2(640, 360), 0.45, 0.5, 1); comp.addPass(bloom); comp.addPass(new OutputPass());
const size = () => { r.setSize(innerWidth, innerHeight); comp.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; size(); addEventListener('resize', size);

// flat pitch, goals and back walls
const cv = document.createElement('canvas'); cv.width = 820; cv.height = 1024;
const floorTex = new THREE.CanvasTexture(cv); floorTex.colorSpace = THREE.SRGBColorSpace; floorTex.anisotropy = 4;
function paintFloor(kind: string) {
  const g = cv.getContext('2d')!, pal = kind === 'grass' ? ['#3f8f3c', '#378436'] : kind === 'snow' ? ['#cfdcea', '#c2d2e4'] : ['#141b2b', '#111725'];
  for (let i = 0; i < 16; i++) { g.fillStyle = pal[i & 1]; g.fillRect(0, i * 64, 820, 64); }
  g.strokeStyle = kind === 'dark' ? '#46567c' : '#f4f8ff'; g.lineWidth = 4; g.strokeRect(8, 8, 804, 1008); g.beginPath(); g.moveTo(0, 512); g.lineTo(820, 512); g.arc(410, 512, 92, 0, 7); g.stroke(); g.strokeRect(320, 8, 180, 90); g.strokeRect(320, 926, 180, 90);
  floorTex.needsUpdate = true; scene.background = new THREE.Color(kind === 'dark' ? '#0a0f1c' : '#7fb2e0');
}
const floor = new THREE.Mesh(new THREE.PlaneGeometry(82, 102.4), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
scene.add(new THREE.HemisphereLight('#cfe0ff', '#334', 1.6)); const sun = new THREE.DirectionalLight('#fff', 2.2); sun.position.set(20, 40, 15); scene.add(sun);
const wallM = new THREE.MeshStandardMaterial({ color: '#1a2338', roughness: 0.7 });
for (const s of [-1, 1]) {
  const f = new THREE.MeshStandardMaterial({ color: s < 0 ? '#ff7a1c' : '#2f7bff', emissive: s < 0 ? '#ff6a10' : '#1b62ff', emissiveIntensity: 0.6 });
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); scene.add(b); };
  add(32, 12, 0.3, -25, 6, s * 51.4, wallM); add(32, 12, 0.3, 25, 6, s * 51.4, wallM); add(18, 5.6, 0.3, 0, 9.2, s * 51.4, wallM); add(18, 6.4, 0.3, 0, 3.2, s * 60, wallM);
  add(0.3, 6.4, 0.3, -8.93, 3.2, s * 51.2, f); add(0.3, 6.4, 0.3, 8.93, 3.2, s * 51.2, f); add(18, 0.3, 0.3, 0, 6.43, s * 51.2, f);
}
const mkCar = (team: Team) => {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: team ? '#ff7a1c' : '#2470ff', roughness: 0.3, metalness: 0.3 }), k = new THREE.MeshStandardMaterial({ color: '#15171c', roughness: 0.6 });
  const box = (w: number, h: number, d: number, y: number, z: number, mm: THREE.Material) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mm); b.position.set(0, y, z); g.add(b); };
  box(0.8, 0.2, 1.2, 0.12, -0.12, m); box(0.6, 0.18, 0.6, 0.3, -0.02, k);
  for (const [x, z, q] of [[0.26, -0.51, 0.125], [-0.26, -0.51, 0.125], [0.3, 0.34, 0.15], [-0.3, 0.34, 0.15]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(q, q, 0.13, 16), k); w.rotation.z = Math.PI / 2; w.position.set(x * 1.35, q - 0.17, z); g.add(w); }
  const nz = [-0.2, 0.2].map((x) => { const o = new THREE.Object3D(); o.position.set(x, 0.14, 0.52); g.add(o); return o; });
  scene.add(g); return { g, nz };
};
const cars = [0, 1, 0, 1, 0, 1].map((t) => mkCar(t as Team));
const ballM = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9125, 4), new THREE.MeshStandardMaterial({ color: '#dfe6f0', roughness: 0.35 })); scene.add(ballM);

const pose = (): CarPose => ({ x: 0, y: 0, z: 17, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0, boost: 100, steer: 0, sus: [0, 0, 0, 0], touch: [true, true, true, true], boosting: false, supersonic: false, sliding: false, ground: true, demoed: false });
const frame: Frame = { t: 0, ball: { x: 0, y: 0, z: 92, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0, visible: true }, cars: cars.map(pose), pads: [] };
// yaw (about z), pitch (nose up) and roll as a quaternion
const Q = new THREE.Quaternion(), E = new THREE.Euler();
const aim = (c: CarPose, yaw: number, pitch = 0, roll = 0) => { E.set(roll, -pitch, yaw, 'ZYX'); Q.setFromEuler(E); c.qx = Q.x; c.qy = Q.y; c.qz = Q.z; c.qw = Q.w; };
let fx: Effects, T = 0;
const fire = (at: number, dt: number, e: SimEvent) => { if (T - dt < at && T >= at) fx.event(e, frame); };

const SCENES: Record<string, (t: number, dt: number) => void> = {
  boost(t) { const c = frame.cars[0], w = 0.35; c.x = -300 + 900 * Math.sin(t * w); c.y = -3500 + 2300 * t; const vx = 900 * w * Math.cos(t * w), v = Math.hypot(vx, 2300); c.vx = vx; c.vy = 2300; aim(c, Math.atan2(2300, vx)); c.boosting = true; c.supersonic = t > 0.5 && opt.cam !== 'plain'; frame.ball.y = c.y + 900; frame.ball.x = c.x + 150; void v; },
  air(t) { const c = frame.cars[0]; c.ground = false; c.touch = [false, false, false, false]; c.x = -900 + 700 * t; c.y = -2600 + 1500 * t; c.z = 500 + 500 * t; c.vx = 700; c.vy = 1500; c.vz = 500; aim(c, Math.atan2(1500, 700), 0.5); c.boosting = true; const b = frame.ball; b.x = c.x + 420; b.y = c.y + 700; b.z = c.z + 230; b.vx = 700; b.vy = 1500; b.vz = 500; },
  six(t) { frame.cars.forEach((c, i) => { const s = i & 1 ? -1 : 1; c.x = (i - 2.5) * 500; c.y = s * (-3000 + 2100 * t); c.vx = 0; c.vy = s * 2100; aim(c, (s * Math.PI) / 2); c.boosting = true; c.supersonic = true; }); },
  slide(t) { const c = frame.cars[0], w = 1.9, R = 620, a = t * w; c.x = R * Math.cos(a); c.y = -2200 + R * Math.sin(a); c.vx = -R * w * Math.sin(a); c.vy = R * w * Math.cos(a); aim(c, a + Math.PI / 2 + 0.75); c.sliding = true; },
  ball(t) { const b = frame.ball, u = t % 3; b.x = -1500 + 1100 * u; b.y = -1500 + 700 * u; b.vx = 1100; b.vy = 700; b.vz = 1450 - 650 * u * 1.5; b.z = 92 + 1450 * u - 487 * u * u; frame.cars[0].x = -1500; frame.cars[0].y = -2300; aim(frame.cars[0], 1.2); },
  shot(t, dt) { const b = frame.ball, u = Math.max(0, t - 0.3); b.x = -200 + 500 * u; b.y = -1000 + 3800 * u; b.z = 120 + 900 * u - 200 * u * u; if (u > 0) { b.vx = 500; b.vy = 3800; b.vz = 900; } const c = frame.cars[0]; c.x = -220; c.y = -1000 - 160 + Math.min(0, t - 0.3) * 2200 + u * 1500; c.vy = 1900; aim(c, Math.PI / 2); c.boosting = true; fire(0.3, dt, { type: 'touch', car: 0, speed: 2900, x: -212, y: -1090, z: 60, nx: 0.06, ny: 0.95, nz: 0.28 }); },
  events(t, dt) {   // one of each, side by side
    const n = ['jump', 'doubleJump', 'dodge', 'land', 'flipReset', 'pad'] as const;
    frame.cars.forEach((c, i) => { c.x = 900 - i * 360; c.y = -1500; const air = i === 1 || i === 2 || i === 4, u = Math.max(0, t - 0.3); c.z = air ? 260 : i === 0 ? 17 + 500 * u : 17; c.ground = !air; c.vy = i === 2 ? 900 : 0; c.vz = i === 0 ? 400 : 0; if (i === 2) c.y += 900 * u; aim(c, Math.PI / 2, i === 2 ? -u * 5 : 0); });
    n.forEach((k, i) => fire(0.3, dt, k === 'land' ? { type: 'land', car: i, speed: 1000 } : k === 'pad' ? { type: 'pad', car: i, pad: 0, big: true } : { type: k, car: i }));
  },
  hits(t, dt) {
    [600, 1500, 3000].forEach((v, i) => fire(0.3, dt, { type: 'touch', car: i & 1, speed: v, x: 700 - i * 700, y: -1500, z: 150, nx: 0.3, ny: 0.6, nz: 0.75 }));
    [500, 1200, 2500].forEach((v, i) => fire(0.3, dt, { type: 'bounce', speed: v, x: 700 - i * 700, y: -900, z: 0, nx: 0, ny: 0, nz: 1 }));
    fire(0.3, dt, { type: 'bump', car: 0, other: 1, speed: 1400, x: 1200, y: -1900, z: 40 }); if (t > 0.3) fx.event({ type: 'scrape', car: 0, speed: 900, x: -1100, y: -1900, z: 5 }, frame); frame.ball.visible = false;
    fire(0.3, dt, { type: 'respawn', car: 2 }); frame.cars[2].x = -1500; frame.cars[2].y = -900;
  },
  demo(t, dt) { const a = frame.cars[0], b = frame.cars[1]; a.y = -2600 + 2250 * t; a.vy = 2250; aim(a, Math.PI / 2); a.boosting = true; a.supersonic = true; b.x = 20; b.y = -1800 + 100; aim(b, 0.4); b.demoed = t >= 0.35; fire(0.35, dt, { type: 'demo', car: 0, other: 1, speed: 2250, x: 10, y: -1760, z: 40 }); },
  goal(t, dt) { const s = opt.team ? -1 : 1, b = frame.ball; b.visible = t < 0.2; b.y = s * (5300 - (0.2 - t) * 3000); b.x = 150; b.z = 250; b.vy = s * 3000; frame.cars.forEach((c, i) => { c.x = (i - 2.5) * 420 + 100; c.y = s * (2700 - (i % 3) * 500); aim(c, (s * Math.PI) / 2 + (i - 2) * 0.2); }); if (T - dt < 0.2 && T >= 0.2) fx.goal(opt.goal, opt.team, b.x, s * 5215, b.z); },
  item(t, dt) {   // ?scene=item&goal=<item id>
    const a = frame.cars[0], o = frame.cars[1], b = frame.ball, id = opt.goal as ItemId, sh = id === 'shield', y0 = sh ? 3700 : 600, u = Math.max(0, t - 0.3); a.y = -y0 + (sh ? 0 : id === 'turbo' ? 2300 * t - 900 : 500 * t); a.x = 250; a.vy = id === 'turbo' ? 2300 : 500; aim(a, sh ? -Math.PI / 2 : Math.PI / 2 + 0.2); a.boosting = id === 'turbo'; o.x = -500; o.y = -200; aim(o, -1);
    b.x = -100; b.y = 300; b.z = 260; b.visible = true; if (id === 'punch' && u > 0.1) { b.y += 3400 * (u - 0.1); b.vy = 3400; } if (id === 'lift') { b.z = 92 + 1500 * u - 325 * u * u; }
    const tgt = id === 'shove' || id === 'swap' ? { x: o.x, y: o.y, z: 17 } : id === 'lift' ? { x: b.x, y: b.y, z: 92 } : b; fire(0.3, dt, { type: 'item', car: 0, item: id, x: a.x, y: a.y, z: a.z, tx: tgt.x, ty: tgt.y, tz: tgt.z });
  },
  win(_t, dt) { frame.cars.forEach((c, i) => { c.x = (i - 2.5) * 200; c.y = -600; aim(c, -Math.PI / 2); }); frame.ball.visible = false; if (T - dt < 0.1 && T >= 0.1) fx.confetti(opt.team); },
};
const v = new THREE.Vector3(), w = new THREE.Vector3();
function place() {
  frame.cars.forEach((p, i) => { const c = cars[i].g; c.visible = !p.demoed; c.position.set(-p.x * S, p.z * S, -p.y * S); toQ(p.qx, p.qy, p.qz, p.qw, c.quaternion); c.updateMatrixWorld(true); });
  const b = frame.ball; ballM.visible = b.visible; ballM.position.set(-b.x * S, b.z * S, -b.y * S);
  const c = cars[0].g, s = opt.team ? 1 : -1; cam.fov = 62;
  switch (opt.cam) {
    case 'side': cam.position.copy(c.position).add(v.set(3.4, 1.3, 3.4)); cam.lookAt(w.copy(c.position).add(v.set(0, 0.1, 1.8))); break;
    case 'front': cam.position.copy(c.position).add(v.set(-2.2, 1.1, -3)); cam.lookAt(c.position); break;
    case 'near': cam.position.set(-3, 3.2, s * 24); cam.lookAt(0, 5, s * 50); break;
    case 'mid': cam.position.set(14, 7, s * 12); cam.lookAt(0, 6, s * 48); break;
    case 'far': cam.position.set(-6, 3, -s * 25); cam.lookAt(0, 5, s * 50); break;
    case 'row': cam.position.set(0, 4.5, 24); cam.lookAt(0, 1.2, 14); break;
    case 'item': cam.position.set(6.5, 4, 13); cam.lookAt(0.2, 1.7, 0); break;
    case 'net': cam.position.set(7, 4.5, 30); cam.lookAt(-1, 2.6, 51); break;
    case 'high': cam.position.set(9, 7, 32); cam.lookAt(2, 3, 14); break;
    default: { v.set(0, 0, 1).applyQuaternion(c.quaternion); if (Math.abs(v.y) > 0.01 && opt.scene === 'air') v.set(-frame.ball.x + frame.cars[0].x, 0, -frame.ball.y + frame.cars[0].y).multiplyScalar(-1).normalize(); v.y = 0; v.normalize(); cam.position.copy(c.position).addScaledVector(v, 2.8); cam.position.y += 1.15; w.copy(c.position).addScaledVector(v, -3); w.y += 0.55; if (opt.scene === 'air') w.copy(ballM.position); cam.lookAt(w); }
  }
  cam.updateMatrixWorld();
}
function start() {
  frame.cars.forEach((c, i) => Object.assign(c, pose(), { x: 3000 - i * 300, y: 4600 })); Object.assign(frame.ball, { x: 0, y: 0, z: 92, vx: 0, vy: 0, vz: 0, visible: true });
  const list: CarInfo[] = cars.map((_, i) => ({ id: i, team: (i & 1) as Team, name: 'Car ' + i, bot: i > 0, me: i === 0, look: { body: '', paint: '', accent: '', wheels: '', trail: i === 0 || url.has('all') ? opt.trail : i === 1 ? opt.trail : 'classic', explosion: 'classic' } }));
  if (!fx) fx = new Effects(scene, opt.quality); fx.setQuality(opt.quality); fx.setup(list); paintFloor(opt.ground); T = 0;
}
const nz = cars.map((c) => c.nz);
function step(dt: number) { T += dt; frame.t = T; SCENES[opt.scene](T, dt); place(); fx.update(frame, dt, cam, nz); }
const live = () => { const f = fx as unknown as Record<string, { data: Float32Array; cap: number; mesh: THREE.Mesh }>; const n = (p: { data: Float32Array }, st: number, b: number, l: number) => { let k = 0; for (let i = 0; i < p.data.length; i += st) { const a = T - p.data[i + b]; if (a >= 0 && a < p.data[i + l]) k++; } return k; }; return { game: n(f.q, 32, 3, 7), goal: n(f.gq, 32, 3, 7), ribbon: n(f.rb, 28, 7, 23), shards: n(f.sd, 24, 3, 7), shapes: n(f.sh, 24, 3, 7), shells: n(f.sl, 24, 3, 7), pools: fx.stats.pools }; };
function draw() { r.info.reset(); comp.render(); }
Object.assign(window, {
  show(o: Partial<Opt>) { const again = Object.keys(o).every((k) => k === 't' || k === 'cam' || (opt as unknown as Record<string, unknown>)[k] === (o as Record<string, unknown>)[k]) && (o.t || 0) > T; Object.assign(opt, o); if (!again || !fx) start(); while (T < opt.t - 1e-6) step(Math.min(1 / 60, opt.t - T)); draw(); return { calls: r.info.render.calls, ...live() }; },
  ready: true, trails: TRAILS.map((t) => t.id), goals: EXPLOSIONS.map((t) => t.id),
});
if (!shot) {
  start(); const ui = document.getElementById('ui')!, info = document.getElementById('info')!;
  const sel = (k: keyof Opt, vals: string[]) => { const s = document.createElement('select'); s.append(...vals.map((x) => new Option(k + ': ' + x, x, false, String(opt[k]) === x))); s.onchange = () => { (opt as unknown as Record<string, unknown>)[k] = typeof opt[k] === 'number' ? +s.value : s.value; start(); s.blur(); }; ui.append(s); };
  sel('scene', Object.keys(SCENES)); sel('cam', ['chase', 'side', 'front', 'near', 'mid', 'far', 'row', 'high']); sel('trail', TRAILS.map((x) => x.id)); sel('goal', EXPLOSIONS.map((x) => x.id)); sel('team', ['0', '1']); sel('quality', ['low', 'medium', 'high', 'ultra']); sel('slow', ['1', '0.25']); sel('ground', ['dark', 'grass', 'snow']);
  addEventListener('keydown', (e) => { if (e.code === 'Space') start(); });
  let last = performance.now(), n = 0, acc = 0, worst = 0;
  const loop = (now: number) => { const real = Math.min(0.1, (now - last) / 1000); last = now; const t0 = performance.now(); step(real * +opt.slow); draw(); worst = Math.max(worst, performance.now() - t0); acc += real; if (++n % 30 === 0) { info.textContent = `${Math.round(30 / acc)} fps, cpu max ${worst.toFixed(1)} ms\n${JSON.stringify(live()).replace(/[{}"]/g, '').replace(/,/g, '\n')}\ncalls ${r.info.render.calls}`; acc = 0; worst = 0; } if (T > 4) start(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
