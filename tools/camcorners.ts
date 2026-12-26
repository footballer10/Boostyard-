// Harder camera check: cars resting on ramps, walls and goal sides as well as the floor, then rides through the goal corners with a moving camera.
// Counts pictures where the wall is between the camera and the car, or the camera is outside or touching the wall.
import * as THREE from 'three';
import { ChaseCam, defaultCamera } from '../src/render/camera';
import { Arena } from '../src/sim/arena';
import { newFrame } from '../src/game/snapshot';
const A = new Arena(), f = newFrame(1, 0), c = f.cars[0], b = f.ball;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), F = new THREE.Vector3(), U = new THREE.Vector3(), R = new THREE.Vector3();
// puts the car on the nearest surface, facing roughly `yaw`
function seat(x: number, y: number, z: number, yaw: number, air = false) {
  for (let i = 0; i < 6; i++) { const d = A.dist(x, y, z); if (Math.abs(d - 17) < 0.5) break; if (air && d > 40) break; x += A.nx * (17 - d); y += A.ny * (17 - d); z += A.nz * (17 - d); }
  A.dist(x, y, z); U.set(A.nx, A.ny, A.nz); if (air) U.set(0, 0, 1); F.set(Math.cos(yaw), Math.sin(yaw), 0); F.addScaledVector(U, -F.dot(U)); if (F.length() < 0.1) F.set(0, 0, 1).addScaledVector(U, -U.z); F.normalize(); R.crossVectors(U, F);
  m.makeBasis(F, R, U); q.setFromRotationMatrix(m); Object.assign(c, { x, y, z, qx: q.x, qy: q.y, qz: q.z, qw: q.w, ground: !air, vx: 0, vy: 0, vz: 0 }); return U.z;
}
function look(cam: ChaseCam) {
  const p = cam.pos, d = A.dist(p.x, p.y, p.z); if (d < 5) return 'wall';
  let tx = c.x + U.x * 35, ty = c.y + U.y * 35, tz = c.z + U.z * 35; const n = 60, q = A.dist(tx, ty, tz); if (q < 8) { tx += A.nx * (8 - q); ty += A.ny * (8 - q); tz += A.nz * (8 - q); } let hit = false;
  for (let i = 1; i < n; i++) { const k = i / n; if (A.dist(p.x + (tx - p.x) * k, p.y + (ty - p.y) * k, p.z + (tz - p.z) * k) < -3) { hit = true; break; } }
  if (hit) return 'hidden'; return Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) < 110 ? 'close' : 'ok';
}
for (const distance of [280, 160, 420]) {
  const t: Record<string, number> = { places: 0 }, ex: Record<string, string[]> = {};
  const note = (k: string, where: string, cam: ChaseCam) => { t.places++; if (k === 'ok') return; const id = where + ' ' + k; t[id] = (t[id] || 0) + 1; (ex[id] ||= []).length < 3 && ex[id].push([c.x, c.y, c.z, '/', cam.pos.x, cam.pos.y, cam.pos.z, cam.ballCam ? 'ball' : 'car'].map((v) => typeof v === 'number' ? Math.round(v) : v).join(' ')); };
  const cam = new ChaseCam(new THREE.PerspectiveCamera(60, 16 / 9), { ...defaultCamera(), distance, shake: 0 }, A);
  for (let i = 0; i < 30000; i++) {
    const g = i % 2 === 0, x = (rnd() * 2 - 1) * (g ? 1000 : 4080), y = (rnd() < 0.5 ? -1 : 1) * (g ? 4900 + rnd() * 1080 : rnd() * 5100), z = 20 + rnd() * (g ? 620 : 1900), air = rnd() < 0.3; if (A.dist(x, y, z) < 20) continue;
    seat(x, y, z, rnd() * 6.28, air); Object.assign(b, { x: rnd() * 6000 - 3000, y: rnd() * 9000 - 4500, z: 93 + rnd() * rnd() * 1500, visible: true });
    cam.ballCam = rnd() < 0.5; cam.cut(); for (let k = 0; k < 20; k++) cam.follow(c, b, 1 / 60); note(look(cam), g ? 'goal' : 'field', cam);
  }
  // rides: straight lines at 1500 through the goal area with the camera following
  for (let i = 0; i < 400; i++) {
    let x = (rnd() * 2 - 1) * 1800, y = 3900; const to = (rnd() * 2 - 1) * 860, L = Math.hypot(to - x, 5950 - y); let vx = (to - x) / L, vy = (5950 - y) / L; Object.assign(b, { x: rnd() * 3000 - 1500, y: rnd() * 5000 - 1000, z: 93, visible: true });
    cam.ballCam = rnd() < 0.5; cam.cut(); for (let k = 0; k < 260; k++) { x += vx * 25; y += vy * 25; if (y > 5950) vy = -Math.abs(vy); if (y > 5100 && Math.abs(x) > 850) vx = -vx; if (A.dist(x, y, 17) < 16) { x += A.nx * 20; y += A.ny * 20; } seat(x, y, 17, Math.atan2(vy, vx)); c.vx = vx * 1500; c.vy = vy * 1500; cam.follow(c, b, 1 / 60); note(look(cam), 'ride', cam); }
  }
  console.log('distance', distance, JSON.stringify(t)); for (const k in ex) console.log('  ', k, ex[k].join(' | '));
}
