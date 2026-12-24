// Test page for cars, ball and garage. ?view=sheet&body=kicker | lineup | chase | wheels | ball | garage | garagelineup
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CarModel, preloadBodies } from '../src/render/cars/car';
import { bodyIds } from '../src/render/cars/bodies';
import type { CarPose, Quality, Team } from '../src/game/types';
const q = new URLSearchParams(location.search), get = (k: string, d: string) => q.get(k) ?? d, w = window as unknown as Record<string, unknown>;
const canvas = document.getElementById('c') as HTMLCanvasElement, quality = get('q', 'high') as Quality, view = get('view', 'sheet');
const pose = (o: Partial<CarPose> = {}): CarPose => ({ x: 0, y: 0, z: 17, qx: 0, qy: 0, qz: Math.SQRT1_2, qw: Math.SQRT1_2, vx: 0, vy: 0, vz: 0, boost: 0, steer: 0, sus: [25.255, 25.255, 22.755, 22.755], touch: [true, true, true, true], boosting: false, supersonic: false, sliding: false, ground: true, demoed: false, ...o });
const look = (o: Record<string, string> = {}) => ({ body: get('body', 'kicker'), paint: get('paint', 'team'), accent: get('accent', 'white'), wheels: get('wheels', 'fiver'), trail: 'classic', explosion: 'classic', ...o });
async function main() {
  if (view.startsWith('garage') || view === 'thumbs') {
    const { Garage } = await import('../src/render/cars/garage'); await preloadBodies(); const g = new Garage(canvas, quality); w.garage = g;
    if (view === 'garagelineup') g.showLineup([{ look: look({ body: 'talon' }), team: 0 }, { look: look(), team: 0 }, { look: look({ body: 'brawler', paint: 'cloud' }), team: 0 }]); else g.show(look(), +get('team', '0') as Team);
    if (view === 'thumbs') { const { PAINTS } = await import('../src/content/cosmetics'), d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;background:#1b2230;display:flex;flex-wrap:wrap;align-content:flex-start'; document.body.append(d); for (const p of PAINTS) { const i = new Image(); i.src = await g.thumbnail(look({ paint: p.id }), +get('team', '0') as Team, 176); i.style.width = '156px'; d.append(i); } await new Promise(r => setTimeout(r, 300)); }
    else { g.start(); await new Promise(r => setTimeout(r, 1500)); g.stop(); }
    w.done = true; return;
  }
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); r.setSize(innerWidth, innerHeight, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#3c4c60'); scene.environmentIntensity = 0.6; r.toneMappingExposure = 0.8; const env = get('env', '1') === '1' ? new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.02).texture : null;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: view === 'chase' ? '#2f7d3a' : '#3a4450', roughness: 0.8 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  scene.add(new THREE.HemisphereLight('#dfeaff', '#4a5560', env ? 0.3 : 1.2)); const sun = new THREE.DirectionalLight('#fff3e0', 2.2); sun.position.set(-3, 7, -4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = sc.bottom = -5; sc.right = sc.top = 5; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.01; scene.add(sun); floor.material.envMap = env; floor.material.envMapIntensity = 0.3;
  const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 300);
  const add = (l: ReturnType<typeof look>, team: Team, p: CarPose) => { const c = new CarModel({ id: 0, team, name: '', look: l, bot: false, me: false }, quality); c.setEnv(env); scene.add(c.group); return c.ready.then(() => { for (let i = 0; i < 30; i++) c.update(p, 0.03, 0); return c; }); };
  const team = +get('team', '0') as Team; await preloadBodies(view === 'sheet' || view === 'wheels' ? [get('body', 'kicker')] : undefined);
  r.setScissorTest(true);
  const shot = (x: number, y: number, W: number, H: number, p: number[], t: number[], fov = 30) => { r.setViewport(x, y, W, H); r.setScissor(x, y, W, H); cam.fov = fov; cam.aspect = W / H; cam.position.set(p[0], p[1], p[2]); cam.lookAt(t[0], t[1], t[2]); cam.updateProjectionMatrix(); r.render(scene, cam); };
  const A = innerWidth / 2, B = innerHeight / 2;
  if (view === 'sheet') {
    await add(look(), team, pose({ steer: +get('steer', '0.25'), boosting: q.has('boost') }));
    const c = [0, 0.3, -0.13]; w.info = () => r.info.render;
    if (q.has('one')) { const a = +get('one', '35') * Math.PI / 180, d = +get('d', '3.3'), h = +get('h', '1.0'); shot(0, 0, innerWidth, innerHeight, [Math.sin(a) * d, h, -0.13 - Math.cos(a) * d], c); }
    else { shot(0, B, A, B, [1.75, 0.85, -2.7], c, 23); shot(A, B, A, B, [3.4, 0.45, -0.13], c, 23); shot(0, 0, A, B, [-1.5, 1.0, 2.4], c, 23); shot(A, 0, A, B, [0.3, 1.5, -3.0], c, 21); }
  } else if (view === 'chase') {
    const ids = bodyIds(); await Promise.all(ids.slice(0, 8).map((b, i) => add(look({ body: b }), (i % 2) as Team, pose({ x: (i % 4 - 1.5) * 190, y: Math.floor(i / 4) * 480, boosting: i === 1 })))); shot(0, 0, innerWidth, innerHeight, [0, 1.27 + 0.4, 2.7 + 2.2], [0, 0.6, -2], 62);
  } else if (view === 'lineup') {
    const ids = bodyIds(), paints = get('paints', '').split(',').filter(Boolean); await Promise.all(ids.map((b, i) => add(look({ body: b, paint: paints[i] ?? get('paint', 'team') }), (get('team', '') ? team : i % 2) as Team, pose({ x: ((ids.length - 1) / 2 - i) * 0 , y: 0, z: 17 })).then(c => { c.group.position.set((i % 4 - 1.5) * 1.55, 0.17, Math.floor(i / 4) * 2.1); c.group.rotation.set(0, get('rear', '') ? 0.5 : -0.55, 0); })));
    if (get('rear', '')) shot(0, 0, innerWidth, innerHeight, [0, 3.4, 8.2], [0, 0.1, 1.05]); scene.updateMatrixWorld(); if (!get('rear', '')) shot(0, 0, innerWidth, innerHeight, [0, 3.4, -6.2], [0, 0.1, 1.05]);
  } else if (view === 'wheels') {
    const { WHEELS_LIST } = await import('../src/content/cosmetics'); const { wheelGeometry } = await import('../src/render/cars/wheels'), { makeMaterial, applyLook } = await import('../src/render/cars/paint');
    WHEELS_LIST.forEach((it, i) => { const m = makeMaterial(quality); m.envMap = env; applyLook(m, look({ wheels: it.id }), team, quality); const g = wheelGeometry(it.id, false); console.log(it.id, g.attributes.position.count / 3, wheelGeometry(it.id, true).attributes.position.count / 3); const o = new THREE.InstancedMesh(g, m, 1); o.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3((i % 5 - 2) * 0.5, i < 5 ? 0.75 : 0.25, 0), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2 + 0.5 - (i % 5) * 0.12), new THREE.Vector3(0.18, 0.2, 0.2))); scene.add(o); });
    shot(0, 0, innerWidth, innerHeight, [0, 0.6, -2.6], [0, 0.5, 0]);
  }
  else if (view === 'ball') {
    const { BallModel } = await import('../src/render/cars/ball'); let i = 0; scene.background = new THREE.Color(get('dark', '') ? '#080a10' : '#8fa3b5');
    for (const [k, tm] of [['ball', -1], ['ball', 0], ['ball', 1], ['hoop', -1], ['puck', -1], ['puck', 0]] as const) { const b = new BallModel(quality); b.setKind(k); b.setRadius(k === 'puck' ? 110 : 91.25); b.setEnv(env); b.setTeamGlow(tm, 1); scene.add(b.mesh); for (let n = 0; n < 9; n++) { b.setTeamGlow(tm, 1); b.update({ x: (1 - i % 3) * 240, y: i < 3 ? 260 : 0, z: i < 3 ? 160 : 100, qx: 0.25, qy: k === 'puck' ? -0.35 : 0.3, qz: 0.2, qw: 0.9, vx: 0, vy: 0, vz: 0, visible: true }, 0.05); } i++; }
    shot(0, 0, innerWidth, innerHeight, [0, 2.6, 10], [0, 1.0, 0], 34);
  }
  w.done = true;
}
main().catch(e => { console.error(e); w.done = 'error'; });
