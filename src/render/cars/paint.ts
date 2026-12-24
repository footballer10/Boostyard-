// One material per car. Colours and shine come from small tables indexed by the material slot baked into the mesh.
import * as THREE from 'three';
import type { CarLook, Quality, Team } from '../../game/types';
import { PAINTS, ACCENTS, type Paint } from '../../content/cosmetics';
import { M, SLOTS } from './mats';
import { maskTexture } from './panels';
export const TEAM_COLORS = ['#0060f2', '#f84200'] as const;
const GLOWS = ['#2f9bff', '#ff7a1c'] as const;
interface U { uPal: { value: THREE.Vector4[] }; uPar: { value: THREE.Vector4[] }; uSecond: { value: THREE.Color }; uTeam: { value: THREE.Color }; uFx: { value: THREE.Vector4 }; uMask: { value: THREE.Texture | null }; uDim: { value: number } }
export type CarMaterial = THREE.MeshStandardMaterial & { u: U };
const tmp = new THREE.Color();

export function makeMaterial(q: Quality): CarMaterial {
  const coat = q === 'high' || q === 'ultra';
  const m = (coat ? new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.045 }) : new THREE.MeshStandardMaterial()) as unknown as CarMaterial;
  m.metalness = 1; m.roughness = 1; m.color.set('#ffffff');
  const vec = () => Array.from({ length: SLOTS }, () => new THREE.Vector4());
  const u: U = m.u = { uPal: { value: vec() }, uPar: { value: vec() }, uSecond: { value: new THREE.Color() }, uTeam: { value: new THREE.Color() }, uFx: { value: new THREE.Vector4() }, uMask: { value: null }, uDim: { value: 1 } };
  m.defines = { ...m.defines, ...(coat ? { CAR_COAT: '' } : {}), };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aData; uniform vec4 uPal[${SLOTS}]; uniform vec4 uPar[${SLOTS}];
      varying vec4 vPal; varying vec4 vPar; varying vec3 vCar; varying vec2 vMuv;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      int slot = int(aData.x + 0.5); vPal = uPal[slot]; vPar = uPar[slot]; vCar = vec3(aData.y / 255.0, slot == ${M.PAINT} ? 1.0 : 0.0, slot <= ${M.TEAM} ? 1.0 : 0.0); vMuv = uv;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vPal; varying vec4 vPar; varying vec3 vCar; varying vec2 vMuv;
      uniform sampler2D uMask; uniform vec3 uSecond; uniform vec3 uTeam; uniform vec4 uFx; uniform float uDim; vec3 carGlow;`)
      .replace('#include <color_fragment>', `vec3 mk = texture2D(uMask, vMuv).rgb; float body = vCar.y;
      vec3 base = vPal.rgb; carGlow = vPal.rgb * vPal.w;
      float ndv0 = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);
      float pat = smoothstep(0.3, 0.7, mk.g); if (uFx.w > 0.5) pat = mk.g;
      vec3 pb = mix(base, uSecond, pat * uFx.y);
      pb = mix(pb, uSecond, uFx.x * pow(1.0 - ndv0, 1.5));
      carGlow += body * uFx.z * uSecond * pat;
      pb = mix(pb, uTeam, smoothstep(0.3, 0.7, mk.b));
      base = mix(base, pb, body) * mix(1.0, mix(0.22, 1.0, mk.r), body);
      diffuseColor.rgb = base; diffuseColor.rgb *= uDim;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vPar.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPar.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += carGlow + diffuseColor.rgb * vCar.z * 0.13;'   // a little fill so team colours never go dark in shade
)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat = vPar.z;
      #endif`)
      .replace('#include <aomap_fragment>', `float cao = vCar.x; reflectedLight.indirectDiffuse *= mix(cao, 1.0, 0.25 * vCar.z); reflectedLight.directDiffuse *= mix(1.0, cao, 0.45);
      float sao = clamp(cao * 1.25 - 0.05, 0.0, 1.0); reflectedLight.indirectSpecular *= sao; reflectedLight.directSpecular *= mix(1.0, sao, 0.6);
      #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect *= sao;
      #endif`);
  };
  m.customProgramCacheKey = () => 'car' + coat;
  return m;
}
const set = (u: U, slot: number, col: string, glow: number, rough: number, metal: number, coat: number) => { tmp.set(col); u.uPal.value[slot].set(tmp.r, tmp.g, tmp.b, glow); u.uPar.value[slot].set(rough, metal, coat, 0); };

export function paintOf(id: string): Paint { return PAINTS.find(p => p.id === id) ?? PAINTS[0]; }
export function applyLook(m: CarMaterial, look: CarLook, team: Team, q: Quality) {
  const u = m.u, p = paintOf(look.paint), tc = TEAM_COLORS[team], col = p.color === 'team' ? tc : p.color, accent = (ACCENTS.find(a => a.id === look.accent) ?? ACCENTS[0]).color, coat = q === 'high' || q === 'ultra';
  const F: Record<string, [number, number, number]> = { gloss: [coat ? 0.42 : 0.2, 0, 1], candy: [0.3, 0.55, 1], metallic: [0.34, 0.75, 1], pearl: [0.32, 0.35, 1], matte: [0.62, 0.1, 0], chrome: [0.09, 1, 0.3], neon: [0.35, 0.2, 1] };
  const f = F[p.finish];
  set(u, M.PAINT, col, 0, ...f);
  set(u, M.ACCENT, accent, 0, 0.32, 0, 1);
  set(u, M.TEAM, tc, 0.06, coat ? 0.4 : 0.2, 0, 1);
  set(u, M.GLASS, '#07090d', 0, 0.06, 0.2, 1);
  set(u, M.BLACK, '#15171b', 0, 0.55, 0, 0.12);
  set(u, M.METAL, '#8d959e', 0, 0.3, 1, 0);
  set(u, M.HEAD, '#f4faff', 1.5, 0.2, 0, 0.6);
  set(u, M.TAIL, '#e8000c', 0.7, 0.25, 0, 0.6);
  set(u, M.NOZZLE, team ? '#ffb070' : '#8fd2ff', 0.5, 0.5, 0, 0);
  set(u, M.NEON, GLOWS[team], 1.6, 0.3, 0, 0.4);
  set(u, M.TYRE, '#17181b', 0, 0.82, 0, 0);
  set(u, M.RIM, '#d5dbe2', 0, 0.24, 0.85, 0.3);
  set(u, M.RIM2, tc, 0.05, 0.3, 0.1, 0.8);
  set(u, M.CHROME, '#e9eef3', 0, 0.1, 1, 0);
  set(u, M.SEAT, '#23262c', 0, 0.7, 0, 0);
  set(u, M.WELL, '#0a0b0d', 0, 0.9, 0, 0);
  u.uTeam.value.set(tc); u.uSecond.value.set(p.second ?? accent);
  const pat = p.pattern ?? 'none';
  u.uFx.value.set(p.finish === 'pearl' ? 0.95 : 0, pat === 'none' ? 0 : 1, p.finish === 'neon' ? 1.3 : 0, pat === 'fade' ? 1 : 0);
  u.uMask.value = maskTexture(look.body, pat, q === 'low' ? 512 : q === 'medium' ? 1024 : 2048);
}
