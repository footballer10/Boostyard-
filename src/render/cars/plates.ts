// Rear plates with a few letters of the player's own. One small mesh and one small picture per car.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { plateWords } from '../../content/cosmetics';
interface Style { back: string; ink: string; edge: string; glow?: number; metal?: number; strip?: boolean }
const STYLES: Record<string, (team: string, trim: string) => Style> = {
  classic: (team) => ({ back: '#f3f5f7', ink: '#12151c', edge: '#12151c', strip: !!team }), sunny: () => ({ back: '#ffc414', ink: '#14110a', edge: '#14110a' }), club: (team) => ({ back: team, ink: '#ffffff', edge: '#ffffff' }),
  midnight: (_, trim) => ({ back: '#0b0e18', ink: lift(trim), edge: lift(trim), glow: 1.5 }), trophy: () => ({ back: '#e2a122', ink: '#2a1804', edge: '#7a4c08', metal: 0.75 }),
};
export const PLATE_IDS = Object.keys(STYLES);
// very dark trim colours would not show as light
const lift = (c: string) => { const q = new THREE.Color(c), l = q.r * 0.3 + q.g * 0.6 + q.b * 0.1; return l < 0.08 ? '#dfe8ff' : c; };
let box: THREE.BufferGeometry | null = null;
export class Plate {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; private key = ''; private cv = document.createElement('canvas'); private tex: THREE.CanvasTexture;
  constructor() {
    if (!box) { box = new RoundedBoxGeometry(1, 1, 1, 3, 0.12); const p = box.attributes.position, uv = box.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + 0.5, p.getY(i) + 0.5); }
    this.cv.width = 384; this.cv.height = 144; this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8; this.mesh = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.35 })); this.mesh.receiveShadow = true;
  }
  draw(id: string, text: unknown, team: string, trim: string, wide: number) {
    const words = plateWords(text), key = [id, words, team, trim, wide].join('|'); if (key === this.key) return; this.key = key; const s = STYLES[id](team, trim), c = this.cv.getContext('2d')!, W = 384, H = 144, x0 = s.strip ? 46 : 0, m = this.mesh.material;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = s.back; c.fillRect(0, 0, W, H); if (s.strip) { c.fillStyle = team; c.fillRect(0, 0, x0 + 8, H); }
    c.strokeStyle = s.edge; c.lineWidth = 9; c.beginPath(); c.roundRect(9, 9, W - 18, H - 18, 18); c.stroke();
    c.fillStyle = s.ink; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = "900 118px Anybody, 'Arial Black', sans-serif"; const q = c.measureText(words), room = W - 56 - x0, asc = q.actualBoundingBoxAscent; c.translate((W + x0) / 2, H / 2); c.scale(Math.min(1.25, room / q.width), Math.min(1.15, (H - 48) / asc)); c.fillText(words, 0, asc / 2);
    this.tex.needsUpdate = true; m.metalness = s.metal ?? 0; m.roughness = s.metal ? 0.34 : 0.6; m.envMapIntensity = s.metal ? 1 : 0.5; m.emissive.set('#ffffff'); m.emissiveMap = this.tex; m.emissiveIntensity = s.glow ?? 0.12; m.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}
