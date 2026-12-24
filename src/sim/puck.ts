import type { Car } from './car';
import { HITBOX } from './constants';
import type { World } from './world';
// Ice puck: a flat cylinder instead of a ball.
export const PUCK = { h: 62.5 };
const N = 10, C = Array.from({ length: N }, (_, i) => [Math.cos((i / N) * 2 * Math.PI), Math.sin((i / N) * 2 * Math.PI)]);
export function puckWorld(w: World, dt: number) {
  const b = w.ball, A = w.arena, R = b.radius, H = PUCK.h / 2;
  if (A.dist(b.px, b.py, b.pz) > R + H) return;
  let hard = 0, hx = 0, hy = 0, hz = 0, ax = 0, ay = 0, az = 0, any = false;
  for (let i = 0; i < N; i++) for (let s = -1; s <= 1; s += 2) {
    const c = C[i][0] * R, d = C[i][1] * R, ox = b.fx * c + b.rx * d + b.ux * H * s, oy = b.fy * c + b.ry * d + b.uy * H * s, oz = b.fz * c + b.rz * d + b.uz * H * s;
    const q = A.dist(b.px + ox, b.py + oy, b.pz + oz);
    if (q > 1.8) continue;
    any = true; const { nx, ny, nz } = A;
    w.solver.add(b, null, nx, ny, nz, q, ox, oy, oz, 0, 0, 0, w.rules.ballFriction, w.rules.ballBounce, dt);
    const vn = (b.vx + b.wy * oz - b.wz * oy) * nx + (b.vy + b.wz * ox - b.wx * oz) * ny + (b.vz + b.wx * oy - b.wy * ox) * nz;
    if (vn < hard) { hard = vn; hx = b.px + ox; hy = b.py + oy; hz = b.pz + oz; ax = nx; ay = ny; az = nz; }
  }
  // keeps it sliding on the ice instead of tumbling
  if (any) { const k = Math.pow(0.35, dt); b.wx *= k; b.wy *= k; if (A.nz > 0.9 && Math.abs(b.uz) > 0.8) b.vz -= 2.2 * w.rules.gravity * dt * 0.36; }
  if (hard < -150) w.emit({ type: 'bounce', speed: -hard, x: hx, y: hy, z: hz, nx: ax, ny: ay, nz: az });
}
const hit = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };
// Finds the direction in which box and cylinder overlap least and pushes along it.
export function puckCar(w: World, c: Car, dt: number): typeof hit | null {
  const b = w.ball, R = b.radius, h = PUCK.h / 2, X = HITBOX.lx / 2, Y = HITBOX.ly / 2, Z = HITBOX.lz / 2;
  const cx = c.px + c.fx * HITBOX.ox + c.ux * HITBOX.oz, cy = c.py + c.fy * HITBOX.ox + c.uy * HITBOX.oz, cz = c.pz + c.fz * HITBOX.ox + c.uz * HITBOX.oz;
  const dx = b.px - cx, dy = b.py - cy, dz = b.pz - cz;
  if (dx * dx + dy * dy + dz * dz > (R + 110) ** 2) return null;
  let best = -1e9, bx = 0, by = 0, bz = 1;
  const test = (x: number, y: number, z: number): boolean => {
    let L = Math.sqrt(x * x + y * y + z * z); if (L < 1e-4) return true; x /= L; y /= L; z /= L;
    let s = dx * x + dy * y + dz * z; if (s < 0) { x = -x; y = -y; z = -z; s = -s; }
    const rb = X * Math.abs(x * c.fx + y * c.fy + z * c.fz) + Y * Math.abs(x * c.rx + y * c.ry + z * c.rz) + Z * Math.abs(x * c.ux + y * c.uy + z * c.uz);
    const u = x * b.ux + y * b.uy + z * b.uz, rc = h * Math.abs(u) + R * Math.sqrt(Math.max(0, 1 - u * u)), q = s - rb - rc;
    if (q > 1.5) return false;
    if (q > best) { best = q; bx = x; by = y; bz = z; } return true;
  };
  // closest point of the box to the puck, sideways to the puck's own axis: covers the round edge
  const lx = dx * c.fx + dy * c.fy + dz * c.fz, ly = dx * c.rx + dy * c.ry + dz * c.rz, lz = dx * c.ux + dy * c.uy + dz * c.uz;
  const px = Math.max(-X, Math.min(X, lx)), py = Math.max(-Y, Math.min(Y, ly)), pz = Math.max(-Z, Math.min(Z, lz));
  const ex = c.fx * px + c.rx * py + c.ux * pz, ey = c.fy * px + c.ry * py + c.uy * pz, ez = c.fz * px + c.rz * py + c.uz * pz;
  let gx = dx - ex, gy = dy - ey, gz = dz - ez; const g = gx * b.ux + gy * b.uy + gz * b.uz; gx -= b.ux * g; gy -= b.uy * g; gz -= b.uz * g;
  if (!test(b.ux, b.uy, b.uz) || !test(c.fx, c.fy, c.fz) || !test(c.rx, c.ry, c.rz) || !test(c.ux, c.uy, c.uz) || !test(gx, gy, gz)) return null;
  for (const e of [[c.fx, c.fy, c.fz], [c.rx, c.ry, c.rz], [c.ux, c.uy, c.uz]]) if (!test(e[1] * b.uz - e[2] * b.uy, e[2] * b.ux - e[0] * b.uz, e[0] * b.uy - e[1] * b.ux)) return null;
  // contact: the box point nearest the puck, moved onto the box side that faces it
  const k = X * Math.abs(bx * c.fx + by * c.fy + bz * c.fz) + Y * Math.abs(bx * c.rx + by * c.ry + bz * c.rz) + Z * Math.abs(bx * c.ux + by * c.uy + bz * c.uz) - (ex * bx + ey * by + ez * bz);
  const ox = cx + ex + bx * k - c.px, oy = cy + ey + by * k - c.py, oz = cz + ez + bz * k - c.pz;
  w.solver.add(b, c, bx, by, bz, best, c.px + ox - b.px, c.py + oy - b.py, c.pz + oz - b.pz, ox, oy, oz, 0.6, 0, dt);
  hit.x = ox; hit.y = oy; hit.z = oz; hit.nx = bx; hit.ny = by; hit.nz = bz; return hit;
}
