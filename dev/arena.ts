// Arena test page: /dev/arena.html?id=sunset&q=high&view=chase   keys 1-5 arenas, V next view, G goal, drag to orbit view point
import * as THREE from 'three';
import type { ArenaId, Frame, Quality } from '../src/game/types.ts';
import { Post } from '../src/render/post.ts';
import { ARENA_NAMES, Stage } from '../src/render/arena/stage.ts';
import { toV } from '../src/render/space.ts';
import { HOOPS_SHAPE } from '../src/game/modes.ts';
import { SOCCAR } from '../src/sim/arena.ts';
import { BIG_PADS, SMALL_PADS } from '../src/sim/constants.ts';

const P = new URLSearchParams(location.search), ids = Object.keys(ARENA_NAMES) as ArenaId[];
let q = (P.get('q') ?? 'high') as Quality, id = (P.get('id') ?? 'sunset') as ArenaId;
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); document.body.append(renderer.domElement); renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 3000), stage = new Stage(renderer, scene, q), post = new Post(renderer, scene, camera, q); post.setSize(innerWidth, innerHeight, 1);
const pads = [...BIG_PADS.map(([x, y]) => ({ x, y, big: true })), ...SMALL_PADS.map(([x, y]) => ({ x, y, big: false }))];
const shape = P.has('hoops') ? HOOPS_SHAPE : SOCCAR;
const frame: Frame = { t: 0, ball: { x: 0, y: 0, z: 93, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0, visible: true }, cars: [], pads: pads.map((_, i) => (i === 9 ? 2 : i === 1 ? 4 : 0)) };
// stand-in cars and ball
const car = (c: number) => { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: c, metalness: 0.45, roughness: 0.22 }), k = new THREE.MeshStandardMaterial({ color: 0x0b0d14, roughness: 0.25, metalness: 0.2 }); const sh = new THREE.Shape(); sh.moveTo(-0.6, 0.05); sh.lineTo(-0.62, 0.2); sh.quadraticCurveTo(-0.3, 0.27, -0.15, 0.27); sh.lineTo(0.05, 0.42); sh.lineTo(0.38, 0.42); sh.lineTo(0.55, 0.28); sh.lineTo(0.6, 0.26); sh.lineTo(0.6, 0.05); const b = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.6, bevelSize: 0.06, bevelThickness: 0.08, bevelSegments: 4 }), m); b.position.set(0.3, 0.05, 0); b.rotation.y = -Math.PI / 2; g.add(b); for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.14, 20), k); w.rotation.z = Math.PI / 2; w.position.set(x * 0.38, 0.15, z * 0.38); g.add(w); } g.traverse((o) => { o.castShadow = o.receiveShadow = true; }); scene.add(g); return g; };
const cars = [car(0x1166ff), car(0xff5a08), car(0x1166ff), car(0xff5a08)]; const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9125, 4), new THREE.MeshStandardMaterial({ color: 0xe8ecf4, metalness: 0.25, roughness: 0.3 })); ball.castShadow = true; scene.add(ball);
const put = (o: THREE.Object3D, x: number, y: number, z: number, face = 0) => { toV(x, y, z, o.position); o.rotation.set(0, face, 0); };
type V = [number, number, number]; const views: Record<string, { c: V; l: V; f?: number; car?: V; ball?: V; roll?: number }> = {
  chase: { c: [300, -1270, 127], l: [260, 600, 190], car: [300, -1000, 0], ball: [150, 900, 260] },
  kickoff: { c: [0, -4880, 130], l: [0, 0, 200], car: [0, -4608, 0], ball: [0, 0, 93] },
  back: { c: [-300, 1270, 127], l: [-260, -600, 190], car: [-300, 1000, 0], ball: [-150, -900, 260] },
  goal: { c: [200, 2500, 150], l: [0, 5120, 330], car: [190, 2780, 0], ball: [-200, 3900, 120] },
  side: { c: [1500, 300, 130], l: [4096, 700, 380], car: [1770, 330, 0], ball: [2600, 600, 200] },
  wall: { c: [3900, -600, 900], l: [2600, 1800, 300], car: [3960, -330, 850], ball: [1500, 1500, 500] },
  ingoal: { c: [250, 5650, 170], l: [-100, 2000, 260], car: [200, 5380, 0], ball: [0, 3000, 200] },
  air: { c: [-900, 300, 1250], l: [300, 5000, 700], car: [-820, 560, 1150], ball: [-300, 2200, 1100] },
  high: { c: [3300, -4300, 1750], l: [-300, 600, 0], car: [0, -800, 0], ball: [0, 0, 93], f: 70 },
  corner: { c: [1600, 2600, 140], l: [3300, 4500, 520], car: [1750, 2830, 0], ball: [2600, 3900, 150] },
  sky: { c: [0, -800, 200], l: [600, 2500, 1500], car: [0, -500, 0], ball: [300, 700, 900] },
  pads: { c: [-3000, -500, 140], l: [-3584, 1400, 60], car: [-3080, -230, 0], ball: [-2500, 1500, 100] },
};
let view = P.get('view') ?? 'chase', live = !P.has('still'), t = 0, last = performance.now(); const out = document.getElementById('o')!;
const place = () => { const v = views[view]; toV(...v.c, camera.position); const l = toV(...v.l); camera.up.set(0, 1, 0); camera.lookAt(l); camera.fov = v.f ?? 62; camera.updateProjectionMatrix(); if (v.car) { put(cars[0], ...v.car); if (view === 'wall') cars[0].rotation.set(0, 0, -Math.PI / 2); } if (v.ball) toV(...v.ball, ball.position); put(cars[1], 700, 1500, 0, 2.6); put(cars[2], -1100, 1900, 0, 0.6); put(cars[3], -500, 3300, 0, 3); if (v.car) stage.focus(...v.car); };
const draw = (dt: number) => { t += dt; frame.t = t; place(); stage.update(frame, dt, camera); renderer.info.reset(); post.render(dt); };
const load = async (n: ArenaId) => { id = n; stage.setScore(2, 1, '3:47'); await stage.load(n, shape, pads); stage.excite(0.35); };
Object.assign(window, { shot: async (v: string, o: { goal?: number; dt?: number; speed?: number } = {}) => { view = v; if (o.goal !== undefined) stage.goal(o.goal as 0 | 1, 0, o.goal ? -5120 : 5120, 100); post.speed(o.speed ?? 0); draw(o.dt ?? 0.5); draw(0.02); return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; }, loadArena: load, setQ: (x: Quality) => { q = x; stage.setQuality(x); post.setQuality(x); }, stage, scene, renderer });
load(id).then(() => { (window as unknown as { ready: boolean }).ready = true; const loop = () => { if (!live) return; requestAnimationFrame(loop); const n = performance.now(), dt = Math.min(0.1, (n - last) / 1000); last = n; draw(dt); out.textContent = `${id} ${q} ${view}\n${renderer.info.render.calls} calls ${renderer.info.render.triangles} tris\n${(1 / Math.max(dt, 0.001)).toFixed(0)} fps`; }; loop(); });
addEventListener('keydown', (e) => { const k = '12345678'.indexOf(e.key); if (k >= 0) void load(ids[k]); if (e.key === 'v') { const n = Object.keys(views); view = n[(n.indexOf(view) + 1) % n.length]; } if (e.key === 'g') stage.goal(0, 0, 5120, 100); });
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; post.setSize(innerWidth, innerHeight, 1); });
void live;
