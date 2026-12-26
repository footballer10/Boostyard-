// The big car in the garage: a turntable for looks, a rolling road for boost trails, and goal explosions on repeat.
import { Pacer } from '../render/pace';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { newFrame } from '../game/snapshot';
import type { CarLook, Team } from '../game/types';
import { CarModel } from '../render/cars/car';
import { Effects } from '../render/fx/fx';
import { calm } from './dom';

export type Show = 'car' | 'wheels' | 'plate' | 'topper' | 'trail' | 'explosion';
export class Turntable {
  private r: THREE.WebGLRenderer; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(30, 1, 0.05, 400); private car: CarModel; private fx: Effects; private f = newFrame(1, 0);
  private raf = 0; private last = 0; private t = 0; private boom = 0; private spin = 0.6; private show: Show = 'car'; private y = 0; private env: THREE.Texture; private disc: THREE.Mesh; private road: THREE.Mesh; private c = { a: 0.6, d: 6.2, h: 1.2 }; private info; private fades: THREE.Texture[] = [];
  constructor(private canvas: HTMLCanvasElement, private look: CarLook, private team: Team = 0) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 0.95; this.r.shadowMap.enabled = true;
    const pm = new THREE.PMREMGenerator(this.r); this.env = pm.fromScene(new RoomEnvironment(), 0.03).texture; pm.dispose(); this.scene.environment = this.env; this.scene.environmentIntensity = 0.7;
    const key = new THREE.DirectionalLight('#fff1dc', 2.6); key.position.set(-4, 7, -4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, far: 20 }); key.shadow.radius = 6; this.scene.add(key, key.target, new THREE.HemisphereLight('#c9d6ff', '#1b2154', 0.8)); this.key = key;
    const rim = new THREE.DirectionalLight('#7fb0ff', 2.2); rim.position.set(5, 3, 6); this.scene.add(rim);
    // fades out at the edge so the car sits in the page, not on a plate
    const g = document.createElement('canvas'); g.width = g.height = 256; const x = g.getContext('2d')!, gr = x.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, '#fff'); gr.addColorStop(0.45, '#999'); gr.addColorStop(1, '#000'); x.fillStyle = gr; x.fillRect(0, 0, 256, 256); const fade = new THREE.CanvasTexture(g);
    const s = document.createElement('canvas'); s.width = 8; s.height = 64; const y = s.getContext('2d')!; y.fillStyle = '#2a3378'; y.fillRect(0, 0, 8, 64); y.fillStyle = '#4553a8'; y.fillRect(0, 0, 8, 10); const lines = new THREE.CanvasTexture(s); lines.wrapS = lines.wrapT = THREE.RepeatWrapping; lines.repeat.set(1, 14); lines.colorSpace = THREE.SRGBColorSpace; this.fades = [fade, lines];
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(2.9, 64), new THREE.MeshStandardMaterial({ color: '#39448f', roughness: 0.42, metalness: 0.2, alphaMap: fade, transparent: true })); this.road = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshStandardMaterial({ map: lines, roughness: 0.6, alphaMap: fade, transparent: true }));
    for (const m of [this.disc, this.road]) { m.rotation.x = -Math.PI / 2; m.receiveShadow = true; this.scene.add(m); }
    this.info = { id: 0, team, name: '', look, bot: false, me: true }; this.car = new CarModel(this.info, 'high'); this.car.setEnv(this.env); this.scene.add(this.car.group); this.fx = new Effects(this.scene, 'high'); this.fx.setup([this.info]);
    const c = this.f.cars[0]; Object.assign(c, { z: 17, qz: Math.SQRT1_2, qw: Math.SQRT1_2, sus: [25.255, 25.255, 22.755, 22.755], touch: [true, true, true, true], ground: true, boost: 100 }); this.f.ball.visible = false; this.f.ball.z = -5000;
    this.raf = requestAnimationFrame(this.loop);
  }
  private key: THREE.DirectionalLight;
  set(look: CarLook, team: Team, show: Show) {
    const fx = look.trail !== this.look.trail || team !== this.team; if (show === 'explosion' && (look.explosion !== this.look.explosion || show !== this.show)) { this.boom = 0.15; this.fx.clear(); }
    if (show !== this.show) this.fx.clear(); this.look = look; this.team = team; this.show = show; this.car.setLook(look, team); this.info.look = look; this.info.team = team; if (fx) this.fx.setup([this.info]);
  }
  turn(d: number) { this.spin += d; }
  private pace = new Pacer();
  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop); if (!this.pace.due(now, 60)) return; const dt = Math.min(0.05, (now - (this.last || now)) / 1000); this.last = now; this.t += dt; const { r, cam, canvas: cv, f, show } = this, p = f.cars[0];
    const dpr = Math.min(1.75, devicePixelRatio), w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr); if (!w || !h) return; if (cv.width !== w || cv.height !== h) { r.setSize(w, h, false); cam.aspect = w / h; cam.setViewOffset(w, h, -w * 0.11, 0, w, h); }
    const drive = show === 'trail'; p.boosting = drive; p.supersonic = false; p.vy = drive ? 1500 : 0; this.y += p.vy * dt; if (this.y > 200000) { this.y = 0; this.fx.clear(); } p.y = this.y; p.steer = show === 'wheels' ? 0.45 : drive ? Math.sin(this.t) * 0.06 : 0.22; f.t = this.t;
    this.car.update(p, dt, this.t); const z = -this.y * 0.01; this.disc.position.z = z; this.road.position.z = z; this.disc.visible = !drive; this.road.visible = drive; this.fades[1].offset.y = (-z / 26) * 14 % 1; this.key.position.set(-4, 7, z - 4); this.key.target.position.set(0, 0, z);
    if (!calm() && !drive && show !== 'explosion') this.spin += dt * 0.28;
    const want = show === 'car' ? { a: this.spin, d: 5.9, h: 1.45 } : show === 'wheels' ? { a: 1.25, d: 4.2, h: 0.6 } : show === 'plate' ? { a: Math.PI + 0.42 + Math.sin(this.t * 0.5) * 0.25, d: 4.3, h: 1.15 } : show === 'topper' ? { a: this.spin, d: 4.9, h: 1.7 } : drive ? { a: 2.45, d: 11, h: 2.3 } : { a: 0.5, d: 26, h: 5 }, k = 1 - Math.exp(-5 * dt); for (const q of ['a', 'd', 'h'] as const) this.c[q] += (want[q] - this.c[q]) * k; if (show === 'wheels' || show === 'plate') this.spin = this.c.a;
    cam.position.set(Math.sin(this.c.a) * this.c.d, this.c.h, z - Math.cos(this.c.a) * this.c.d); cam.lookAt(0, drive ? 0.5 : show === 'explosion' ? 3 : show === 'topper' ? 0.5 : 0.32, z + (drive ? 1.8 : 0)); cam.updateMatrixWorld();
    if (show === 'explosion' && (this.boom -= dt) <= 0) { this.boom = 4; this.fx.goal(this.look.explosion, this.team, 0, 300, 250); }
    this.scene.updateMatrixWorld(); this.fx.update(f, dt, cam, [this.car.nozzle]); r.render(this.scene, cam);
  };
  dispose() { cancelAnimationFrame(this.raf); this.car.dispose(); this.fx.dispose(); this.env.dispose(); for (const t of this.fades) t.dispose(); this.r.dispose(); this.r.forceContextLoss(); }
}
