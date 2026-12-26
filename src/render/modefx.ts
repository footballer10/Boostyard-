import * as THREE from 'three';
import type { BallPose, CarPose } from '../game/types';
import { toV } from './space';
// The golden crown and the thin light over the car everybody is after: the wanted car, or the one with the golden ball.
export class CrownFx {
  private g = new THREE.Group(); private crown = new THREE.Group(); private beam: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>; private k = 0; private y = 0;
  constructor(scene: THREE.Scene) {
    const gold = new THREE.MeshStandardMaterial({ color: 0xffb21e, metalness: 0.4, roughness: 0.28, emissive: 0xff9a10, emissiveIntensity: 0.75 }), gem = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 0.7), toneMapped: false });
    const n = 7, pos: number[] = [], P = (a: number, r: number, y: number) => [Math.cos(a) * r, y, Math.sin(a) * r];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, m = (a + b) / 2, A = P(a, 0.3, 0), B = P(b, 0.3, 0), C = P(b, 0.34, 0.17), D = P(a, 0.34, 0.17), T = P(m, 0.42, 0.44); pos.push(...A, ...D, ...B, ...B, ...D, ...C, ...D, ...T, ...C);
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), gem); s.position.set(T[0], T[1] + 0.03, T[2]); this.crown.add(s);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals(); gold.side = THREE.DoubleSide; const band = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.035, 8, 28), gold); band.rotation.x = Math.PI / 2; band.position.y = 0.02;
    this.crown.add(new THREE.Mesh(geo, gold), band);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 14, 12, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uK: { value: 1 } }, vertexShader: 'varying float h; void main(){ h=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float h; uniform float uK; void main(){ gl_FragColor=vec4(vec3(1.,.72,.2)*pow(1.-h,1.6)*.5*uK,1.); }' }));
    this.beam.position.y = 7.9; this.g.add(this.crown, this.beam); this.g.visible = false; scene.add(this.g);
  }
  // mine: over your own car the light would only be in the way.
  update(c: CarPose | null, b: BallPose, mine: boolean, dt: number, t: number) {
    const on = !!c && !c.demoed; this.k = on ? Math.min(1, this.k + dt * 5) : 0; this.g.visible = on; if (!on || !c) return;
    // above the ball when that is on the roof
    const top = b.visible && b.z > c.z + 60 && Math.hypot(b.x - c.x, b.y - c.y) < 170 ? b.z + 95 : c.z + (mine ? 105 : 135), y = this.y = Math.abs(top - this.y) > 500 ? top : this.y + (top - this.y) * Math.min(1, dt * 14);
    toV(c.x, c.y, y, this.g.position); this.g.position.y += Math.sin(t * 3) * 0.06; this.crown.rotation.y = t * 1.6; this.crown.scale.setScalar((mine ? 0.75 : 1.5) * this.k); this.beam.visible = !mine; this.beam.material.uniforms.uK.value = this.k;
  }
}
