// The showroom behind the menus: a lit turntable with soft studio panels and a mirrored floor. Also makes thumbnails.
import * as THREE from 'three';
import type { CarLook, CarPose, Quality, Team } from '../../game/types';
import { CarModel } from './car';
import { Pacer } from '../pace';
import { TEAM_COLORS } from './paint';
const POSE: CarPose = { x: 0, y: 0, z: 17, qx: 0, qy: 0, qz: Math.SQRT1_2, qw: Math.SQRT1_2, vx: 0, vy: 0, vz: 0, boost: 0, steer: 0, sus: [25.255, 25.255, 22.755, 22.755], touch: [true, true, true, true], boosting: false, supersonic: false, sliding: false, ground: true, demoed: false };
interface Slot { car: CarModel; mirror: CarModel | null; holder: THREE.Group; flip: THREE.Group; look: string; team: Team; pose: CarPose }
type Entry = { look: CarLook; team: Team };
const WHITE = new THREE.Color('#ffffff');

export class Garage {
  private r: THREE.WebGLRenderer; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(26, 1, 0.1, 60); private env: THREE.Texture;
  private turn = new THREE.Group(); private slots: Slot[] = []; private set = new THREE.Group(); private table = new THREE.Group(); private ringMat: THREE.MeshBasicMaterial; private rims: THREE.SpotLight[] = []; private back: THREE.ShaderMaterial;
  private yaw = -0.62; private spin = 0.16; private tilt = 0; private raf = 0; private last = 0; private drag: { x: number; y: number; t: number } | null = null; private idle = 9;
  private lineup = false; private thumbCar: CarModel | null = null; private thumbs = new Map<string, string>(); private queue: Promise<unknown> = Promise.resolve(); private glow = new THREE.Color();
  private off: (() => void)[] = []; private gone = false;
  autoRotate = true; private pace = new Pacer();

  constructor(private canvas: HTMLCanvasElement, private quality: Quality) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = quality !== 'low'; r.shadowMap.type = THREE.PCFShadowMap;
    this.env = studio(r); this.scene.add(this.set, this.turn);
    // backdrop: soft pools of light on a dark curved wall
    this.back = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: { uC: { value: new THREE.Color() } }, vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 p; uniform vec3 uC; float n(vec2 q){ return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){ vec3 d = normalize(p); float h = d.y; float g = exp(-pow((h - 0.02) * 3.4, 2.0)); float side = 0.55 + 0.45 * cos(atan(d.x, -d.z) * 2.0);
        vec3 c = vec3(0.012, 0.016, 0.028) + uC * g * 0.09 * side + vec3(0.05, 0.07, 0.11) * g * 0.3;
        float bars = smoothstep(0.93, 0.97, sin(atan(d.x, d.z) * 26.0)) * smoothstep(0.02, 0.10, h) * smoothstep(0.42, 0.20, h); c += (uC * 0.30 + 0.03) * bars * 0.55;
        c += (n(gl_FragCoord.xy) - 0.5) / 160.0; gl_FragColor = vec4(pow(max(c, 0.0), vec3(0.4545)), 1.0); }` });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(30, 40, 24), this.back); sky.renderOrder = -2;
    const floorMat = new THREE.MeshStandardMaterial({ color: '#0b0e15', roughness: 0.42, metalness: 0.2, envMap: this.env, envMapIntensity: 0.35, transparent: true, opacity: quality === 'low' ? 1 : 0.84 });
    floorMat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <opaque_fragment>', 'diffuseColor.a *= 1.0 - smoothstep(4.0, 13.0, length(vW.xy));\n#include <opaque_fragment>'); };
    const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 64), floorMat); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    // turntable: a ring of light with a soft halo
    this.ringMat = new THREE.MeshBasicMaterial();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.012, 8, 120), this.ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.008;
    const halo = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.75, 96, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: this.glow } }, vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 p; uniform vec3 uC; void main(){ float a = exp(-abs(length(p) - 1.32) * 13.0) * 0.55; gl_FragColor = vec4(uC * a, a); }' })); halo.rotation.x = -Math.PI / 2; halo.position.y = 0.004;
    this.table.add(ring, halo); this.set.add(sky, floor, this.table);
    const key = new THREE.SpotLight('#fff4e6', 95, 0, 0.5, 0.7, 2); key.position.set(-2.6, 5.4, 3.4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.012; key.shadow.radius = 5; this.scene.add(key, key.target);
    for (const [x, z] of [[-3.4, -3.2], [3.6, -2.8]]) { const s = new THREE.SpotLight('#ffffff', 60, 0, 0.27, 0.9, 2); s.position.set(x, 1.9, z); s.target.position.set(0, 0.3, 0); this.scene.add(s, s.target); this.rims.push(s); }
    this.scene.add(new THREE.HemisphereLight('#cfe0ff', '#1a1d26', 0.35));
    const on = (k: string, f: (e: PointerEvent) => void) => { canvas.addEventListener(k, f as EventListener); this.off.push(() => canvas.removeEventListener(k, f as EventListener)); };
    canvas.style.touchAction = 'none'; canvas.style.cursor = 'grab';
    on('pointerdown', e => { this.drag = { x: e.clientX, y: e.clientY, t: performance.now() }; this.spin = 0; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
    on('pointermove', e => { const d = this.drag; if (!d) return; const n = performance.now(), dx = (e.clientX - d.x) * 0.009, dt = Math.max(0.004, (n - d.t) / 1000); this.yaw += dx; this.tilt = Math.min(0.34, Math.max(-0.1, this.tilt + (e.clientY - d.y) * 0.003)); this.spin = this.spin * 0.6 + Math.max(-7, Math.min(7, dx / dt)) * 0.4; d.x = e.clientX; d.y = e.clientY; d.t = n; this.idle = 0; });
    const up = () => { if (this.drag && performance.now() - this.drag.t > 90) this.spin = 0; this.drag = null; canvas.style.cursor = 'grab'; }; on('pointerup', up); on('pointercancel', up);
    this.resize();
  }
  show(look: CarLook, team: Team) { this.put([{ look, team }], false); }
  showLineup(cars: Entry[]) { this.put(cars.slice(0, 6), true); }
  private put(list: Entry[], lineup: boolean) {
    if (lineup !== this.lineup) { this.lineup = lineup; this.yaw = lineup ? 0 : -0.62; this.tilt = 0; this.spin = 0; }
    while (this.slots.length > list.length) { const s = this.slots.pop()!; s.car.dispose(); s.mirror?.dispose(); s.holder.removeFromParent(); s.flip.removeFromParent(); }
    list.forEach((e, i) => {
      const id = JSON.stringify(e); let s = this.slots[i];
      if (!s) {
        const mk = () => { const c = new CarModel({ id: i, team: e.team, name: '', look: e.look, bot: false, me: false }, this.quality); c.setEnv(this.env); return c; };
        const car = mk(), mirror = this.quality === 'low' ? null : mk(), holder = new THREE.Group(), flip = new THREE.Group(); holder.add(car.group); flip.scale.y = -1;
        if (mirror) { flip.add(mirror.group); mirror.group.traverse(o => { o.castShadow = o.receiveShadow = false; }); }
        s = this.slots[i] = { car, mirror, holder, flip, look: id, team: e.team, pose: { ...POSE } }; this.turn.add(holder, flip);
      } else if (s.look !== id) { s.look = id; s.team = e.team; s.car.setLook(e.look, e.team); s.mirror?.setLook(e.look, e.team); }
      const k = i - (list.length - 1) / 2;
      for (const g of [s.holder, s.flip]) { g.position.set(lineup ? k * 1.35 : 0, 0, lineup ? -Math.abs(k) * 0.6 : 0); g.rotation.y = lineup ? Math.PI - 0.42 : Math.PI; }
      s.pose.steer = lineup ? 0 : 0.3; for (let j = 0; j < 12; j++) { s.car.update(s.pose, 0.1, 0); s.mirror?.update(s.pose, 0.1, 0); }
    });
    if (list.length) this.tint(list[0].team); this.table.visible = !lineup; this.frame();
  }
  private tint(team: Team) { this.glow.set(TEAM_COLORS[team]).lerp(WHITE, 0.12); this.ringMat.color.copy(this.glow).multiplyScalar(2.2); (this.back.uniforms.uC.value as THREE.Color).copy(this.glow); this.rims[0].color.copy(this.glow).lerp(WHITE, 0.45); }
  private frame() {
    const n = this.slots.length || 1, wide = this.lineup ? 1.35 * n + 0.5 : 1.75, d = Math.max(this.lineup ? 3.6 : 4.2, wide / (2 * Math.tan(this.cam.fov * Math.PI / 360) * Math.min(this.cam.aspect, 2.1)) + 1);
    this.cam.position.set(0, (0.95 + this.tilt * 3.2) * d / 4.2, d); this.cam.lookAt(0, 0.27, 0);
  }
  resize() { const w = Math.max(1, this.canvas.clientWidth), h = Math.max(1, this.canvas.clientHeight); this.r.setPixelRatio(Math.min(devicePixelRatio || 1, this.quality === 'low' ? 1 : 2, Math.sqrt(3e6 / (w * h)))); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.draw(0); }
  private draw(dt: number) {
    this.idle += dt; const want = this.autoRotate && !this.lineup && this.idle > 2.5 ? 0.22 : 0;
    if (!this.drag) { this.spin += (want - this.spin) * Math.min(1, dt * (this.idle < 2.5 ? 2.2 : 1.2)); this.yaw += this.spin * dt; if (this.lineup) this.yaw *= 1 - Math.min(1, dt * 1.5); if (this.idle > 4) this.tilt *= 1 - Math.min(1, dt); }
    this.turn.rotation.y = this.yaw; this.frame(); for (const s of this.slots) { s.car.update(s.pose, dt, 0); s.mirror?.update(s.pose, dt, 0); }
    this.r.render(this.scene, this.cam);
  }
  start() { if (this.raf || this.gone) return; this.last = performance.now(); const f = (t: number) => { this.raf = requestAnimationFrame(f); if (!this.pace.due(t, 60)) return; const dt = Math.min(0.05, Math.max(0, (t - this.last) / 1000)); this.last = t; this.draw(dt); }; this.raf = requestAnimationFrame(f); }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  // Square picture of a car on a clear background (kept, so asking twice is free)
  thumbnail(look: CarLook, team: Team, size: number): Promise<string> {
    const key = JSON.stringify([look, team, size]);
    const job = this.queue.then(async () => {
      const got = this.thumbs.get(key); if (got || this.gone) return got ?? '';
      if (!this.thumbCar) { this.thumbCar = new CarModel({ id: 0, team, name: '', look, bot: false, me: false }, this.quality); this.thumbCar.setEnv(this.env); } else this.thumbCar.setLook(look, team);
      const c = this.thumbCar; await c.ready; if (this.gone) return '';
      for (let i = 0; i < 6; i++) c.update({ ...POSE, steer: 0.3 }, 0.1, 0);
      const old = this.r.getPixelRatio(), sz = this.r.getSize(new THREE.Vector2()), cam = new THREE.PerspectiveCamera(22, 1, 0.1, 30), g = new THREE.Group(); g.add(c.group); g.rotation.y = Math.PI - 0.72;
      this.set.visible = this.turn.visible = false; this.scene.add(g); cam.position.set(0, 1.25, 4.35); cam.lookAt(0, 0.27, 0); this.tint(team);
      this.r.setPixelRatio(1); this.r.setSize(size, size, false); this.r.setClearColor(0, 0); this.r.render(this.scene, cam); const url = this.canvas.toDataURL('image/png');
      this.scene.remove(g); this.set.visible = this.turn.visible = true; if (this.slots.length) this.tint(this.slots[0].team); this.r.setPixelRatio(old); this.r.setSize(sz.x, sz.y, false); this.draw(0);
      this.thumbs.set(key, url); return url;
    });
    this.queue = job.catch(() => {}); return job;
  }
  dispose() { this.gone = true; this.stop(); this.off.forEach(f => f()); for (const s of this.slots) { s.car.dispose(); s.mirror?.dispose(); } this.slots = []; this.thumbCar?.dispose(); this.env.dispose(); this.set.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); this.r.dispose(); }
}

// Reflections: a dark room with long soft boxes, which draw clean highlights along the paint
export function studio(r: THREE.WebGLRenderer): THREE.Texture {
  const s = new THREE.Scene(), box = new THREE.BoxGeometry(), mats: THREE.Material[] = [], add = (x: number, y: number, z: number, w: number, h: number, d: number, c: string, k: number) => { const mt = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }), m = new THREE.Mesh(box, mt); mats.push(mt); m.position.set(x, y, z); m.scale.set(w, h, d); s.add(m); };
  add(0, 2, 0, 16, 9, 16, '#141a26', 1);
  add(-1.7, 5.6, 0, 1.5, 0.1, 9, '#ffffff', 9); add(1.7, 5.6, 0, 1.5, 0.1, 9, '#eaf2ff', 7);
  add(-7.4, 1.6, 1, 0.1, 1.5, 8, '#fff2e0', 4.5); add(7.4, 1.8, 0, 0.1, 1.2, 9, '#dfeaff', 4); add(0, 1.3, 7.6, 9, 0.9, 0.1, '#ffffff', 3); add(-3.5, 3, -7.6, 3, 1.6, 0.1, '#cfe0ff', 3); add(3.5, 3, -7.6, 3, 1.6, 0.1, '#cfe0ff', 3);
  const p = new THREE.PMREMGenerator(r), t = p.fromScene(s, 0.012).texture; p.dispose(); mats.forEach(m => m.dispose()); box.dispose(); return t;
}
