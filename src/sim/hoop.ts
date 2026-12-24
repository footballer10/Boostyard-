// Hoops mode: a ring in front of each end wall with a net below it down to the floor.
export const HOOP = { r: 716, z: 400, tube: 26, back: 770 };     // back = distance from the end wall to the ring centre
const out = { d: 0, nx: 0, ny: 0, nz: 0 };
// Distance from a point to the ring and net shell nearest to it.
export function clampToRing(x: number, y: number, z: number, hy: number) {
  const s = y < 0 ? -1 : 1, cy = s * (hy - HOOP.back), dy = y - cy, D = Math.sqrt(x * x + dy * dy) || 1e-6, ex = x / D, ey = dy / D;
  const a = D - HOOP.r, b = Math.max(0, z - HOOP.z), L = Math.sqrt(a * a + b * b) || 1e-6;
  out.d = L - HOOP.tube; out.nx = (ex * a) / L; out.ny = (ey * a) / L; out.nz = b / L;
  return out;
}
