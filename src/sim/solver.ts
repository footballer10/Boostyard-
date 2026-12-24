import type { Body } from './body';
// Contact solver: normal pushes, then friction, repeated; overlap is fixed separately so it never adds speed.
class Contact {
  a!: Body; b: Body | null = null;
  nx = 0; ny = 0; nz = 0; ax = 0; ay = 0; az = 0; bx = 0; by = 0; bz = 0;
  mu = 0; target = 0; jInv = 0; jn = 0; jp = 0; push = 0;
  fx = 0; fy = 0; fz = 0; fInv = 0; jf = 0; hasF = false;
}
export class Solver {
  private pool: Contact[] = [];
  n = 0;
  reset() { this.n = 0; }
  // normal points from b (or the world) towards a. dist < 0 means overlap. ra, rb: contact offsets from the centres.
  add(a: Body, b: Body | null, nx: number, ny: number, nz: number, dist: number,
    ax: number, ay: number, az: number, bx: number, by: number, bz: number, mu: number, rest: number, dt: number) {
    const c = this.pool[this.n] || (this.pool[this.n] = new Contact());
    this.n++;
    c.a = a; c.b = b; c.nx = nx; c.ny = ny; c.nz = nz; c.ax = ax; c.ay = ay; c.az = az; c.bx = bx; c.by = by; c.bz = bz;
    c.mu = mu; c.jn = c.jp = c.jf = 0;
    const den = a.give(nx, ny, nz, ax, ay, az) + (b ? b.give(nx, ny, nz, bx, by, bz) : 0);
    c.jInv = 1 / den;
    // relative velocity before this step's forces
    let rx = a.vx + a.wy * az - a.wz * ay, ry = a.vy + a.wz * ax - a.wx * az, rz = a.vz + a.wx * ay - a.wy * ax;
    if (b) { rx -= b.vx + b.wy * bz - b.wz * by; ry -= b.vy + b.wz * bx - b.wx * bz; rz -= b.vz + b.wx * by - b.wy * bx; }
    const vn = rx * nx + ry * ny + rz * nz;
    c.target = vn < -10 ? -vn * rest : 0;
    c.push = dist < 0 ? (-dist * 0.8) / dt : 0;
    let fx = rx - nx * vn, fy = ry - ny * vn, fz = rz - nz * vn;
    let L = Math.sqrt(fx * fx + fy * fy + fz * fz);
    if (L < 0.01) {
      // any direction in the plane
      if (Math.abs(nz) > 0.7071) { fx = 0; fy = -nz; fz = ny; } else { fx = -ny; fy = nx; fz = 0; }
      L = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1;
    }
    fx /= L; fy /= L; fz /= L;
    c.fx = fx; c.fy = fy; c.fz = fz;
    c.fInv = 1 / (a.give(fx, fy, fz, ax, ay, az) + (b ? b.give(fx, fy, fz, bx, by, bz) : 0));
    c.hasF = mu > 0;
  }
  // call after the step's forces were added to the velocities
  solve(iterations = 10) {
    const n = this.n, P = this.pool;
    if (!n) return;
    for (let it = 0; it < iterations; it++) {
      for (let i = 0; i < n; i++) {
        const c = P[i];
        let dj = (c.target - this.rel(c, c.nx, c.ny, c.nz)) * c.jInv;
        const old = c.jn; c.jn = Math.max(0, old + dj); dj = c.jn - old;
        if (dj !== 0) this.apply(c, c.nx * dj, c.ny * dj, c.nz * dj);
      }
      for (let i = 0; i < n; i++) {
        const c = P[i];
        if (!c.hasF || c.jn <= 0) continue;
        const lim = c.mu * c.jn;
        let dj = -this.rel(c, c.fx, c.fy, c.fz) * c.fInv;
        const old = c.jf; c.jf = Math.max(-lim, Math.min(lim, old + dj)); dj = c.jf - old;
        if (dj !== 0) this.apply(c, c.fx * dj, c.fy * dj, c.fz * dj);
      }
    }
    // overlap correction
    let any = false;
    for (let i = 0; i < n; i++) if (P[i].push > 0) any = true;
    if (!any) return;
    for (let it = 0; it < iterations; it++) {
      for (let i = 0; i < n; i++) {
        const c = P[i];
        if (c.push <= 0) continue;
        const a = c.a, b = c.b, { nx, ny, nz } = c;
        let vn = (a.sx + a.oy * c.az - a.oz * c.ay) * nx + (a.sy + a.oz * c.ax - a.ox * c.az) * ny + (a.sz + a.ox * c.ay - a.oy * c.ax) * nz;
        if (b) vn -= (b.sx + b.oy * c.bz - b.oz * c.by) * nx + (b.sy + b.oz * c.bx - b.ox * c.bz) * ny + (b.sz + b.ox * c.by - b.oy * c.bx) * nz;
        let dj = (c.push - vn) * c.jInv;
        const old = c.jp; c.jp = Math.max(0, old + dj); dj = c.jp - old;
        if (dj === 0) continue;
        push(a, nx * dj, ny * dj, nz * dj, c.ax, c.ay, c.az);
        if (b) push(b, -nx * dj, -ny * dj, -nz * dj, c.bx, c.by, c.bz);
      }
    }
  }
  private rel(c: Contact, nx: number, ny: number, nz: number): number {
    const a = c.a, b = c.b;
    let v = (a.vx + a.wy * c.az - a.wz * c.ay) * nx + (a.vy + a.wz * c.ax - a.wx * c.az) * ny + (a.vz + a.wx * c.ay - a.wy * c.ax) * nz;
    if (b) v -= (b.vx + b.wy * c.bz - b.wz * c.by) * nx + (b.vy + b.wz * c.bx - b.wx * c.bz) * ny + (b.vz + b.wx * c.by - b.wy * c.bx) * nz;
    return v;
  }
  private apply(c: Contact, jx: number, jy: number, jz: number) {
    c.a.impulse(jx, jy, jz, c.ax, c.ay, c.az);
    if (c.b) c.b.impulse(-jx, -jy, -jz, c.bx, c.by, c.bz);
  }
}
function push(p: Body, jx: number, jy: number, jz: number, rx: number, ry: number, rz: number) {
  p.sx += jx * p.invMass; p.sy += jy * p.invMass; p.sz += jz * p.invMass;
  const tx = ry * jz - rz * jy, ty = rz * jx - rx * jz, tz = rx * jy - ry * jx;
  const a = (tx * p.fx + ty * p.fy + tz * p.fz) * p.iix, b = (tx * p.rx + ty * p.ry + tz * p.rz) * p.iiy, c = (tx * p.ux + ty * p.uy + tz * p.uz) * p.iiz;
  p.ox += a * p.fx + b * p.rx + c * p.ux; p.oy += a * p.fy + b * p.ry + c * p.uy; p.oz += a * p.fz + b * p.rz + c * p.uz;
}
