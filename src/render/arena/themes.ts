import type { ArenaId } from '../../game/types.ts';

export type RoofStyle = 'sail' | 'blade' | 'timber' | 'tent' | 'ring' | 'shell' | 'eave' | 'crag';
export interface Theme {
  id: ArenaId; name: string; blurb: string;
  floorStyle: number; floorA: string; floorB: string; line: string; gloss: number; rough: number;
  wall: string; wallHi: string; frame: string; glass: string; glassLine: number;
  strip: string;                                   // neutral light strips
  sunAz: number; sunEl: number;                    // where the sky's sun or moon is, degrees; azimuth 0 = behind orange's goal (-z), 90 = +x
  sunColor: string; sunPower: number;
  keyAz: number; keyEl: number; key: string; keyPower: number;     // shadow light on the pitch
  sky: string; ground: string; ambient: number;    // fill light from above and below
  haze: string; hazeSun: string; hazeDist: number; // distance haze on scenery, and its colour towards the sun
  roof: RoofStyle; roofTop: string; roofUnder: string; steel: string; seatsA: string; seatsB: string; concrete: string;
  crowd: string[]; beam: string; beamPower: number; envPower: number;
  grade: { exposure: number; contrast: number; saturation: number; lift: [number, number, number]; gain: [number, number, number]; bloom: number; vignette: number };
}

export const THEMES: Record<ArenaId, Theme> = {
  sunset: {
    id: 'sunset', name: 'Harbour Heights', blurb: 'Golden hour on the rooftops above the bay.',
    floorStyle: 0, floorA: '#1f7a40', floorB: '#37a352', line: '#fff3dc', gloss: 0.2, rough: 1,
    wall: '#1c2140', wallHi: '#39406e', frame: '#ffd9b0', glass: '#ffc9a0', glassLine: 0.5, strip: '#ffe2b8',
    sunAz: 24, sunEl: 7, sunColor: '#ffb35a', sunPower: 1,
    keyAz: 40, keyEl: 52, key: '#ffd2a0', keyPower: 2.5, sky: '#8f8fe0', ground: '#7a4a5a', ambient: 0.85,
    haze: '#e58a8c', hazeSun: '#ffb765', hazeDist: 620,
    roof: 'sail', roofTop: '#fff0e0', roofUnder: '#f0a890', steel: '#4a4f7c', seatsA: '#2b3a78', seatsB: '#39519c', concrete: '#6c6390',
    crowd: ['#ffffff', '#ffd166', '#f2f2f2', '#ff8fa3', '#7bdff2', '#cdb4ff'], beam: '#ffe0b0', beamPower: 0.5, envPower: 1.3,
    grade: { exposure: 1, contrast: 1.06, saturation: 1.1, lift: [0.004, 0, 0.012], gain: [1.03, 1, 0.98], bloom: 0.55, vignette: 0.26 },
  },
  neon: {
    id: 'neon', name: 'Voltage Row', blurb: 'Rain, reflections and a city that never powers down.',
    floorStyle: 1, floorA: '#1b1d4a', floorB: '#262a64', line: '#e9f4ff', gloss: 1, rough: 0.22,
    wall: '#0d0f24', wallHi: '#282c5c', frame: '#a8b8ff', glass: '#7a7cff', glassLine: 0.42, strip: '#d14dff',
    sunAz: 200, sunEl: 40, sunColor: '#8f9cff', sunPower: 0.1,
    keyAz: 30, keyEl: 62, key: '#c4d0ff', keyPower: 2.1, sky: '#6a5cff', ground: '#3a1450', ambient: 0.75,
    haze: '#3a1a66', hazeSun: '#7a2a80', hazeDist: 420,
    roof: 'blade', roofTop: '#1a1c3c', roofUnder: '#20224a', steel: '#2a2d5a', seatsA: '#1a1d44', seatsB: '#262a60', concrete: '#24264c',
    crowd: ['#ff4fd8', '#38f2ff', '#b48bff', '#ffffff', '#ffe14d', '#59ffa0'], beam: '#b8a0ff', beamPower: 0.55, envPower: 1.3,
    grade: { exposure: 1.05, contrast: 1.08, saturation: 1.14, lift: [0.004, 0, 0.014], gain: [1, 0.99, 1.04], bloom: 0.75, vignette: 0.32 },
  },
  snow: {
    id: 'snow', name: 'Frostpeak', blurb: 'Thin air, fresh powder and the northern lights.',
    floorStyle: 2, floorA: '#36607f', floorB: '#41708f', line: '#f4fcff', gloss: 0.75, rough: 0.5,
    wall: '#17324c', wallHi: '#33617f', frame: '#e6f7ff', glass: '#cfeeff', glassLine: 0.5, strip: '#dff6ff',
    sunAz: -38, sunEl: 9, sunColor: '#ffc9b8', sunPower: 0.7,
    keyAz: -48, keyEl: 50, key: '#fff0e4', keyPower: 2.6, sky: '#8fc4f5', ground: '#5a7a98', ambient: 1.0,
    haze: '#8fb4dc', hazeSun: '#f3b9b4', hazeDist: 900,
    roof: 'timber', roofTop: '#f4faff', roofUnder: '#8a5a3c', steel: '#50463f', seatsA: '#1f4a6c', seatsB: '#2c6488', concrete: '#7d97ad',
    crowd: ['#ffffff', '#e63946', '#ffd166', '#a8dadc', '#f4f4f4', '#5ad1a0'], beam: '#e8f6ff', beamPower: 0.45, envPower: 1.3,
    grade: { exposure: 1, contrast: 1.07, saturation: 1.12, lift: [0, 0.003, 0.012], gain: [1, 1.01, 1.03], bloom: 0.5, vignette: 0.24 },
  },
  canyon: {
    id: 'canyon', name: 'Redrock Bowl', blurb: 'Late sun, warm dust and mesas on every side.',
    floorStyle: 3, floorA: '#1a4a60', floorB: '#256479', line: '#fff0d2', gloss: 0.22, rough: 1,
    wall: '#3a2230', wallHi: '#6c4048', frame: '#fff0d8', glass: '#ffe6c0', glassLine: 0.5, strip: '#ffe9bd',
    sunAz: 58, sunEl: 24, sunColor: '#fff0c4', sunPower: 0.9,
    keyAz: 58, keyEl: 48, key: '#ffe2b0', keyPower: 2.9, sky: '#8fd0e8', ground: '#a8603c', ambient: 0.95,
    haze: '#c8a6b8', hazeSun: '#ffd0a0', hazeDist: 1900,
    roof: 'tent', roofTop: '#fff2dc', roofUnder: '#e0a878', steel: '#6a4636', seatsA: '#1d6a70', seatsB: '#2a8a88', concrete: '#a86a4c',
    crowd: ['#ffffff', '#ffd166', '#2ec4b6', '#ff6b6b', '#f7ede2', '#9b5de5'], beam: '#fff0c8', beamPower: 0.25, envPower: 1.3,
    grade: { exposure: 1, contrast: 1.07, saturation: 1.12, lift: [0.006, 0.002, 0], gain: [1.02, 1, 0.97], bloom: 0.42, vignette: 0.24 },
  },
  orbital: {
    id: 'orbital', name: 'Halo Station', blurb: 'Full contact, 400 kilometres up.',
    floorStyle: 4, floorA: '#323a4c', floorB: '#3c465b', line: '#eafcff', gloss: 0.8, rough: 0.35,
    wall: '#1a2030', wallHi: '#4a5670', frame: '#d4f4ff', glass: '#9fdcff', glassLine: 0.45, strip: '#8ff0ff',
    sunAz: -62, sunEl: 26, sunColor: '#fff6e8', sunPower: 1,
    keyAz: -55, keyEl: 55, key: '#fffaf0', keyPower: 2.8, sky: '#7fa8e8', ground: '#2c4a7c', ambient: 0.7,
    haze: '#0a1020', hazeSun: '#0a1020', hazeDist: 6000,
    roof: 'ring', roofTop: '#dfe8f2', roofUnder: '#5a6680', steel: '#8a96ac', seatsA: '#24304c', seatsB: '#33446c', concrete: '#59657c',
    crowd: ['#ffffff', '#8ff0ff', '#ffd166', '#c8b6ff', '#f2f2f2', '#7dffb2'], beam: '#c8f0ff', beamPower: 0.4, envPower: 1.3,
    grade: { exposure: 1, contrast: 1.1, saturation: 1.1, lift: [0, 0.002, 0.008], gain: [1, 1.01, 1.03], bloom: 0.6, vignette: 0.3 },
  },
  reef: {
    id: 'reef', name: 'Coral Deep', blurb: 'A glass bowl on the sea bed. The locals are watching.',
    floorStyle: 5, floorA: '#96805a', floorB: '#cbb383', line: '#ffffff', gloss: 0.32, rough: 0.6,
    wall: '#0b3040', wallHi: '#1f6a7a', frame: '#c8fff2', glass: '#8ffff0', glassLine: 0.45, strip: '#9ffff0',
    sunAz: 24, sunEl: 62, sunColor: '#a8fff0', sunPower: 0.75,
    keyAz: 24, keyEl: 62, key: '#fff8ea', keyPower: 2.3, sky: '#48b4c8', ground: '#2a6a70', ambient: 0.9,
    haze: '#0c6486', hazeSun: '#1787a0', hazeDist: 520,
    roof: 'shell', roofTop: '#ffd9cc', roofUnder: '#ff8f86', steel: '#2c5560', seatsA: '#164c70', seatsB: '#1f6c88', concrete: '#3f7480',
    crowd: ['#ffffff', '#ffd166', '#ff8fa3', '#7bffe0', '#f4f1de', '#ffb3c6'], beam: '#c8fff4', beamPower: 0.4, envPower: 1.25,
    grade: { exposure: 1.04, contrast: 1.07, saturation: 1.12, lift: [0, 0.006, 0.012], gain: [1.02, 1.01, 1], bloom: 0.55, vignette: 0.3 },
  },
  garden: {
    id: 'garden', name: 'Petal Isles', blurb: 'Blossom, waterfalls and a very long way down.',
    floorStyle: 6, floorA: '#43803f', floorB: '#74a650', line: '#fffdf0', gloss: 0.2, rough: 1,
    wall: '#2b4656', wallHi: '#5f8f90', frame: '#fff3f6', glass: '#ffe0ea', glassLine: 0.45, strip: '#fff0e0',
    sunAz: -28, sunEl: 17, sunColor: '#ffe2b4', sunPower: 0.9,
    keyAz: -34, keyEl: 50, key: '#fff0d6', keyPower: 2.8, sky: '#a4ccf2', ground: '#8f9a80', ambient: 0.95,
    haze: '#bfd6ee', hazeSun: '#ffe4cc', hazeDist: 900,
    roof: 'eave', roofTop: '#2f6f80', roofUnder: '#e0a27c', steel: '#94423a', seatsA: '#35667e', seatsB: '#4a889a', concrete: '#a89a8e',
    crowd: ['#ffffff', '#ffc2d6', '#ffe08a', '#a8e6cf', '#cdb4ff', '#f7ede2'], beam: '#fff2d8', beamPower: 0.22, envPower: 1.3,
    grade: { exposure: 1, contrast: 1.06, saturation: 1.12, lift: [0.006, 0.004, 0.008], gain: [1.02, 1, 1], bloom: 0.45, vignette: 0.2 },
  },
  volcano: {
    id: 'volcano', name: 'Ember Crater', blurb: 'Lava on every side. Mind the paintwork.',
    floorStyle: 7, floorA: '#2f3a4c', floorB: '#435064', line: '#f2f8ff', gloss: 0.6, rough: 0.45,
    wall: '#171722', wallHi: '#444052', frame: '#ffe9d0', glass: '#ffd9b4', glassLine: 0.45, strip: '#ffe9c4',
    sunAz: 14, sunEl: 7, sunColor: '#ff7a3a', sunPower: 0.55,
    keyAz: -30, keyEl: 58, key: '#fff0e2', keyPower: 2.4, sky: '#7a74a8', ground: '#8a3420', ambient: 0.85,
    haze: '#34101a', hazeSun: '#9a3214', hazeDist: 620,
    roof: 'crag', roofTop: '#35303c', roofUnder: '#5a3e44', steel: '#46414e', seatsA: '#2b2c44', seatsB: '#3d3e5c', concrete: '#524c58',
    crowd: ['#ffffff', '#ffd166', '#9fd8ff', '#f2f2f2', '#c8b6ff', '#ffe9c4'], beam: '#ffe6c8', beamPower: 0.5, envPower: 1.3,
    grade: { exposure: 1.05, contrast: 1.08, saturation: 1.1, lift: [0.008, 0.001, 0.006], gain: [1.02, 1, 0.99], bloom: 0.65, vignette: 0.3 },
  },
};
export const ARENA_NAMES: Record<ArenaId, { name: string; blurb: string }> = THEMES;
export const BLUE = '#1f86ff', ORANGE = '#ff6a10';
