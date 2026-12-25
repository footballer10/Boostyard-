import * as THREE from 'three';
import { toV } from './space';
// The Grand Kettle: eight pieces, in the order they are won. Pieces still missing are drawn as blue ghosts.
export class Kettle {
  readonly group = new THREE.Group(); private parts: THREE.Object3D[] = []; private mats: THREE.Material[] = []; private t = 0; private fresh: number; private base: THREE.Vector3; private ring: THREE.Mesh;
  constructor(pieces: number, fresh: number | undefined, at: [number, number, number], env: THREE.Texture | null) {
    const gold = new THREE.MeshStandardMaterial({ color: '#ffc23a', metalness: 1, roughness: 0.2, envMap: env, envMapIntensity: 1.5, emissive: '#5a3000', emissiveIntensity: 0.35, side: THREE.DoubleSide }), brass = gold.clone(); brass.color.set('#ff9a3d');
    const ghost = new THREE.MeshBasicMaterial({ color: '#59b8ff', transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide }); this.mats = [gold, brass, ghost]; this.fresh = fresh ?? -1;
    const V = (l: number[][]) => l.map(([x, y]) => new THREE.Vector2(x, y)), lathe = (l: number[][], seg = 40) => new THREE.LatheGeometry(V(l), seg), tube = (l: number[][], r: number, seg = 28) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l.map((p) => new THREE.Vector3(...(p as [number, number, number])))), seg, r, 12);
    const at3 = (g: THREE.BufferGeometry, x: number, y: number, z = 0) => g.translate(x, y, z), geo: THREE.BufferGeometry[][] = [
      [lathe([[0.62, 0.72], [0.6, 0.8], [0.4, 0.93], [0.12, 0.99], [0.09, 1.06], [0.16, 1.14], [0.12, 1.24], [0, 1.27]])],                    // lid
      [tube([[-0.72, 0.62, 0], [-0.72, 1.35, 0], [0, 1.72, 0], [0.72, 1.35, 0], [0.72, 0.62, 0]], 0.075)],                                 // handle
      [tube([[0.78, 0.05, 0], [1.2, 0.18, 0], [1.38, 0.55, 0], [1.62, 0.72, 0]], 0.13)],                                                     // spout
      [at3(new THREE.SphereGeometry(0.17, 18, 12), 1.7, 0.78), at3(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 10), 1.7, 0.98)],             // whistle
      [lathe([[0, -0.66], [0.78, -0.66], [0.86, -0.58], [0.86, -0.46], [0.9, -0.42]])],                                                        // base
      [lathe([[0.64, 0.7], [0.68, 0.68], [0.68, 0.74], [0.64, 0.74]]), at3(new THREE.TorusGeometry(0.66, 0.035, 8, 36).rotateX(Math.PI / 2), 0, 0.68)],   // strainer: the rim it hangs in
      [0, 1, 2, 3].map((i) => at3(new THREE.SphereGeometry(0.14, 14, 10), Math.cos(i * 1.5708 + 0.785) * 0.66, -0.74, Math.sin(i * 1.5708 + 0.785) * 0.66)),   // feet
      [lathe([[0.86, -0.46], [0.98, -0.2], [0.98, 0.12], [0.88, 0.44], [0.68, 0.68]], 48)],                                                 // body
    ];
    geo.forEach((l, i) => { const g = new THREE.Group(); for (const q of l) { const m = new THREE.Mesh(q, i < pieces ? (i % 3 === 1 ? brass : gold) : ghost); m.castShadow = i < pieces; g.add(m); } this.parts.push(g); this.group.add(g); });
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.025, 8, 72), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.4), toneMapped: false })); this.ring.rotation.x = Math.PI / 2; this.ring.position.y = -0.95; this.mats.push(this.ring.material as THREE.Material); this.group.add(this.ring);
    this.base = toV(at[0], at[1], at[2], new THREE.Vector3()); this.group.position.copy(this.base); this.group.scale.setScalar(0.85);
  }
  update(dt: number) {
    this.t += dt; this.group.rotation.y = 0.5 + this.t * 0.7; this.group.position.y = this.base.y + Math.sin(this.t * 1.6) * 0.09; this.ring.scale.setScalar(1 + Math.sin(this.t * 3) * 0.03);
    const p = this.parts[this.fresh]; if (p) { const k = Math.min(1, Math.max(0, (this.t - 0.35) / 0.9)), e = 1 - (1 - k) ** 3; p.position.set(0, (1 - e) * 3.2, 0); p.rotation.y = (1 - e) * 9; p.scale.setScalar(1 + (k < 1 ? 0.5 * (1 - e) : 0.22 * Math.max(0, Math.sin((this.t - 1.25) * 9)) * Math.exp(-(this.t - 1.25) * 4))); }
  }
  dispose() { this.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); for (const m of this.mats) m.dispose(); }
}
