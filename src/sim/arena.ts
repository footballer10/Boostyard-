// The arena is a signed distance field: distance to the nearest wall, positive inside, with the direction pointing
// back into play. Physics, bots and the renderer all use this one description, so what you see is what you hit.
export interface ArenaShape {
  hx: number; hy: number; h: number;      // half width, half length, height
  corner: number;                         // |x| + |y| limit of the 45 degree corners
  rCorner: number;                        // rounding where the corner planes meet the straight walls
  rFloor: number; rCeil: number;          // wall ramps
  goalW: number; goalH: number; goalD: number; goalR: number;  // goal half width, height, depth (0 = no goals)
  plain?: boolean;                        // no goals and no hoops either
}
export const SOCCAR: ArenaShape = {
  hx: 4096, hy: 5120, h: 2048, corner: 8064, rCorner: 700, rFloor: 290, rCeil: 380,
  goalW: 892.755, goalH: 642.775, goalD: 880, goalR: 160,
};
const S2 = Math.SQRT1_2;

export class Arena {
  // result of the last dist() call
  d = 0; nx = 0; ny = 0; nz = 0;
  // result of the last ray() call
  t = 0;
  private ix: number; private iy: number; private ic: number; private v1y: number; private v2x: number;
  private pw = 0; private pnx = 0; private pny = 0;

  constructor(public shape: ArenaShape = SOCCAR) {
    const s = shape, R = s.rCorner;
    this.ix = s.hx - R; this.iy = s.hy - R; this.ic = s.corner - R * Math.SQRT2;
    this.v1y = this.ic - this.ix; this.v2x = this.ic - this.iy;
  }

  // Horizontal distance to the outer walls (rounded octagon), with ax, ay >= 0.
  private plan(ax: number, ay: number) {
    const R = this.shape.rCorner, ex = ax - this.ix, ey = ay - this.iy, ec = (ax + ay - this.ic) * S2;
    if (ex > 0 && ay <= this.v1y) { this.pw = R - ex; this.pnx = -1; this.pny = 0; return; }
    if (ey > 0 && ax <= this.v2x) { this.pw = R - ey; this.pnx = 0; this.pny = -1; return; }
    if (ec > 0) {
      const px = ax - ec * S2, py = ay - ec * S2;
      let vx = px, vy = py;
      if (px > this.ix) { vx = this.ix; vy = this.v1y; } else if (py > this.iy) { vx = this.v2x; vy = this.iy; }
      const dx = ax - vx, dy = ay - vy, L = Math.sqrt(dx * dx + dy * dy) || 1;
      this.pw = R - L; this.pnx = -dx / L; this.pny = -dy / L; return;
    }
    if (ex >= ey && ex >= ec) { this.pw = R - ex; this.pnx = -1; this.pny = 0; }
    else if (ey >= ec) { this.pw = R - ey; this.pnx = 0; this.pny = -1; }
    else { this.pw = R - ec; this.pnx = -S2; this.pny = -S2; }
  }

  private field(ax: number, ay: number, z: number) {
    const s = this.shape;
    this.plan(ax, ay);
    const w = this.pw;
    if (z < s.rFloor && w < s.rFloor) {
      const a = s.rFloor - w, b = s.rFloor - z, L = Math.sqrt(a * a + b * b) || 1;
      this.d = s.rFloor - L; this.nx = (this.pnx * a) / L; this.ny = (this.pny * a) / L; this.nz = b / L; return;
    }
    const top = s.h - z;
    if (top < s.rCeil && w < s.rCeil) {
      const a = s.rCeil - w, b = s.rCeil - top, L = Math.sqrt(a * a + b * b) || 1;
      this.d = s.rCeil - L; this.nx = (this.pnx * a) / L; this.ny = (this.pny * a) / L; this.nz = -b / L; return;
    }
    if (z <= w && z <= top) { this.d = z; this.nx = 0; this.ny = 0; this.nz = 1; }
    else if (top <= w) { this.d = top; this.nx = 0; this.ny = 0; this.nz = -1; }
    else { this.d = w; this.nx = this.pnx; this.ny = this.pny; this.nz = 0; }
  }

  // Distance from a point to the arena surface. Result in d, nx, ny, nz.
  dist(x: number, y: number, z: number): number {
    const s = this.shape, ax = x < 0 ? -x : x, ay = y < 0 ? -y : y;
    if (s.goalD > 0 && ay > s.hy - 700 && ax < s.goalW + 700 && z < s.goalH + 700) this.mouth(ax, ay, z);
    else this.field(ax, ay, z);
    if (x < 0) this.nx = -this.nx;
    if (y < 0) this.ny = -this.ny;
    return this.d;
  }

  private mouth(ax: number, ay: number, z: number) {
    const s = this.shape, wx = s.goalW - ax, wz = s.goalH - z;
    if (wx > 0 && wz > 0) {
      if (ay >= s.hy) {
        // inside the goal box
        const back = s.hy + s.goalD - ay;
        let d = wx, nx = -1, nz = 0;
        if (wz < d) { d = wz; nx = 0; nz = -1; }
        if (z < d) { d = z; nx = 0; nz = 1; }
        const r = s.goalR;
        if (back < r && d < r) {
          const a = r - back, b = r - d, L = Math.sqrt(a * a + b * b) || 1;
          this.d = r - L; this.nx = (nx * b) / L; this.ny = -a / L; this.nz = (nz * b) / L; return;
        }
        if (back < d) { this.d = back; this.nx = 0; this.ny = -1; this.nz = 0; }
        else { this.d = d; this.nx = nx; this.ny = 0; this.nz = nz; }
        return;
      }
      // in front of the opening: only the posts, the bar, the cut end of the ramp and the floor are there
      const back = s.hy - ay;
      let df = back, fy = -1, fz = 0;
      if (back < s.rFloor && z < s.rFloor) {
        const a = s.rFloor - back, b = s.rFloor - z, L = Math.sqrt(a * a + b * b) || 1;
        df = s.rFloor - L; fy = -a / L; fz = b / L;
      }
      let side = wx, snx = -1, snz = 0;
      if (wz < side) { side = wz; snx = 0; snz = -1; }
      let d: number, nx: number, ny: number, nz: number;
      if (df > 0) {
        d = Math.sqrt(df * df + side * side) || 1e-6;
        nx = (snx * side) / d; ny = (fy * df) / d; nz = (snz * side + fz * df) / d;
        const L = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= L; ny /= L; nz /= L;
      } else { d = side; nx = snx; ny = 0; nz = snz; }
      if (z < d) { d = z; nx = 0; ny = 0; nz = 1; }
      this.d = d; this.nx = nx; this.ny = ny; this.nz = nz;
      return;
    }
    this.field(ax, ay, z);
    if (this.d < 0) {
      // a point that slipped into the post from the opening goes back into the opening
      const dx = wx < 0 ? -wx : 0, dz = wz < 0 ? -wz : 0, L = Math.sqrt(dx * dx + dz * dz);
      if (L < -this.d) {
        this.d = -L;
        if (L > 1e-6) { this.nx = -dx / L; this.ny = 0; this.nz = -dz / L; } else { this.nx = -1; this.ny = 0; this.nz = 0; }
      }
    }
  }

  // Ray from a point inside the arena along a unit direction. Returns true on a hit within len; t and the normal are set.
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number): boolean {
    let t = 0;
    for (let i = 0; i < 14; i++) {
      const d = this.dist(ox + dx * t, oy + dy * t, oz + dz * t);
      if (i === 0 && d <= 0) return false;
      if (d < 0.01 && d > -0.01) break;
      if (t > len && d > 0) return false;
      const c = -(this.nx * dx + this.ny * dy + this.nz * dz);
      if (d > len - t + 0.02) return false;
      t += c > 0.08 ? d / c : (d > 0 ? Math.max(d, 0.5) : d);
      if (t < 0) t = 0;
    }
    this.t = t;
    return t <= len && this.d < 0.5;
  }
}
