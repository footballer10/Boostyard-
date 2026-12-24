// Material slots stored per vertex in every car mesh. One car = one material; the slot picks colour and shine.
export const M = {
  PAINT: 0, ACCENT: 1, TEAM: 2, GLASS: 3, BLACK: 4, METAL: 5, HEAD: 6, TAIL: 7, NOZZLE: 8, NEON: 9, TYRE: 10, RIM: 11, CHROME: 12, SEAT: 13, WELL: 14, RIM2: 15,
} as const;
export const SLOTS = 16;
export interface BodyMeta {
  id: string;
  wheel: { fr: number; rr: number; fx: number; rx: number; fw: number; rw: number };  // visual radius, centre to the side, width
  nozzles: [number, number, number, number][];   // x, y, forward, radius (game units, both sides listed)
  lods: { nv: number; nt: number }[];
}
