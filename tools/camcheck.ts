// Finds places where the chase camera ends up too close to the car or outside the arena.
import * as THREE from 'three';
import { ChaseCam, defaultCamera } from '../src/render/camera';
import { Arena } from '../src/sim/arena';
import { newFrame } from '../src/game/snapshot';
import { Body } from '../src/sim/body';
const A = new Arena(), cam = new ChaseCam(new THREE.PerspectiveCamera(60, 16 / 9), { ...defaultCamera(), shake: 0 }, A), f = newFrame(1, 0), c = f.cars[0], b = f.ball, bad: string[] = []; let n = 0, min = 1e9, out = 0, hid = 0; const hidden: string[] = [];
for (const bc of [true, false]) for (let x = -4050; x <= 4050; x += 180) for (let y = -5900; y <= 5900; y += 190) for (const yaw of [0, 1.57, 3.14, 4.71]) for (const [bx, by, bz] of [[0, 0, 93], [3000, 3000, 900], [-3000, -4500, 93]]) {
  if (A.dist(x, y, 40) < 38) continue; const q = new Body(); q.setAngles(yaw); Object.assign(c, { x, y, z: 17, qx: q.qx, qy: q.qy, qz: q.qz, qw: q.qw, ground: true, vx: 0, vy: 0, vz: 0 }); Object.assign(b, { x: bx, y: by, z: bz, visible: true });
  cam.ballCam = bc; cam.cut(); for (let i = 0; i < 30; i++) cam.follow(c, b, 1 / 60); const d = Math.hypot(cam.pos.x - x, cam.pos.y - y, cam.pos.z - 37); n++; min = Math.min(min, d); if (A.dist(cam.pos.x, cam.pos.y, cam.pos.z) < 8) out++; { const L = Math.hypot(x - cam.pos.x, y - cam.pos.y, 60 - cam.pos.z); if (A.ray(cam.pos.x, cam.pos.y, cam.pos.z, (x - cam.pos.x) / L, (y - cam.pos.y) / L, (60 - cam.pos.z) / L, L - 30)) { hid++; if (hidden.length < 6) hidden.push([bc ? 'ball' : 'car', x, y, yaw, 'cam', cam.pos.x | 0, cam.pos.y | 0, cam.pos.z | 0].join(' ')); } }
  if (d < 120) bad.push([bc ? 'ball' : 'car', x, y, yaw, 'd', d | 0].join(' '));
}
console.log(n, 'places, closest', min | 0, 'too close', bad.length, 'near a wall', out, bad.slice(0, 5), 'car hidden', hid, hidden);
