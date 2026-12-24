// A rigid body with plain number fields (no allocation while simulating).
export class Body {
  px = 0; py = 0; pz = 0;
  vx = 0; vy = 0; vz = 0;
  wx = 0; wy = 0; wz = 0;
  qx = 0; qy = 0; qz = 0; qw = 1;
  // axes in world space: forward, right, up
  fx = 1; fy = 0; fz = 0; rx = 0; ry = 1; rz = 0; ux = 0; uy = 0; uz = 1;
  invMass = 1; iix = 1; iiy = 1; iiz = 1;   // inverse inertia on the local axes
  // forces gathered for this step (as accelerations)
  ax = 0; ay = 0; az = 0; tx = 0; ty = 0; tz = 0;
  // velocity added at the end of the step
  cx = 0; cy = 0; cz = 0;
  // position correction (never becomes speed)
  sx = 0; sy = 0; sz = 0; ox = 0; oy = 0; oz = 0;

  axes() {
    const { qx: x, qy: y, qz: z, qw: w } = this;
    this.fx = 1 - 2 * (y * y + z * z); this.fy = 2 * (x * y + z * w); this.fz = 2 * (x * z - y * w);
    this.rx = 2 * (x * y - z * w); this.ry = 1 - 2 * (x * x + z * z); this.rz = 2 * (y * z + x * w);
    this.ux = 2 * (x * z + y * w); this.uy = 2 * (y * z - x * w); this.uz = 1 - 2 * (x * x + y * y);
  }
  setAngles(yaw: number, pitch = 0, roll = 0) {
    // pitch up is positive, roll to the right is positive
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    const fx = cp * cy, fy = cp * sy, fz = sp;
    const rx = cy * sp * sr - cr * sy, ry = sy * sp * sr + cr * cy, rz = -cp * sr;
    const ux = -cr * cy * sp - sr * sy, uy = -cr * sy * sp + sr * cy, uz = cp * cr;
    this.setAxes(fx, fy, fz, rx, ry, rz, ux, uy, uz);
  }
  setAxes(fx: number, fy: number, fz: number, rx: number, ry: number, rz: number, ux: number, uy: number, uz: number) {
    const tr = fx + ry + uz;
    let x, y, z, w;
    if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = s / 4; x = (rz - uy) / s; y = (ux - fz) / s; z = (fy - rx) / s; }
    else if (fx > ry && fx > uz) { const s = Math.sqrt(1 + fx - ry - uz) * 2; w = (rz - uy) / s; x = s / 4; y = (rx + fy) / s; z = (ux + fz) / s; }
    else if (ry > uz) { const s = Math.sqrt(1 + ry - fx - uz) * 2; w = (ux - fz) / s; x = (rx + fy) / s; y = s / 4; z = (uy + rz) / s; }
    else { const s = Math.sqrt(1 + uz - fx - ry) * 2; w = (fy - rx) / s; x = (ux + fz) / s; y = (uy + rz) / s; z = s / 4; }
    const L = Math.hypot(x, y, z, w); this.qx = x / L; this.qy = y / L; this.qz = z / L; this.qw = w / L;
    this.axes();
  }
  speed() { return Math.sqrt(this.vx * this.vx + this.vy * this.vy + this.vz * this.vz); }
  forwardSpeed() { return this.vx * this.fx + this.vy * this.fy + this.vz * this.fz; }

  // Impulse J at offset r from the centre of mass, applied at once.
  impulse(jx: number, jy: number, jz: number, rx: number, ry: number, rz: number) {
    this.vx += jx * this.invMass; this.vy += jy * this.invMass; this.vz += jz * this.invMass;
    const tx = ry * jz - rz * jy, ty = rz * jx - rx * jz, tz = rx * jy - ry * jx;
    const a = (tx * this.fx + ty * this.fy + tz * this.fz) * this.iix;
    const b = (tx * this.rx + ty * this.ry + tz * this.rz) * this.iiy;
    const c = (tx * this.ux + ty * this.uy + tz * this.uz) * this.iiz;
    this.wx += a * this.fx + b * this.rx + c * this.ux;
    this.wy += a * this.fy + b * this.ry + c * this.uy;
    this.wz += a * this.fz + b * this.rz + c * this.uz;
  }
  // n . (I^-1 (r x n)) x r + 1/m : how easily a push along n at r moves the body
  give(nx: number, ny: number, nz: number, rx: number, ry: number, rz: number): number {
    const tx = ry * nz - rz * ny, ty = rz * nx - rx * nz, tz = rx * ny - ry * nx;
    const a = tx * this.fx + ty * this.fy + tz * this.fz, b = tx * this.rx + ty * this.ry + tz * this.rz, c = tx * this.ux + ty * this.uy + tz * this.uz;
    return this.invMass + a * a * this.iix + b * b * this.iiy + c * c * this.iiz;
  }
  integrate(dt: number) {
    // position correction first, like the reference solver
    if (this.sx !== 0 || this.sy !== 0 || this.sz !== 0 || this.ox !== 0 || this.oy !== 0 || this.oz !== 0) {
      this.move(this.sx, this.sy, this.sz, this.ox * 0.1, this.oy * 0.1, this.oz * 0.1, dt);
      this.sx = this.sy = this.sz = this.ox = this.oy = this.oz = 0;
    }
    this.move(this.vx, this.vy, this.vz, this.wx, this.wy, this.wz, dt);
    this.axes();
  }
  private move(vx: number, vy: number, vz: number, wx: number, wy: number, wz: number, dt: number) {
    this.px += vx * dt; this.py += vy * dt; this.pz += vz * dt;
    let a = Math.sqrt(wx * wx + wy * wy + wz * wz);
    if (a < 1e-9) return;
    if (a * dt > Math.PI / 4) a = Math.PI / 4 / dt;
    const s = a < 0.001 ? 0.5 * dt - dt * dt * dt * 0.020833333333 * a * a : Math.sin(0.5 * a * dt) / a;
    const x = wx * s, y = wy * s, z = wz * s, w = Math.cos(a * dt * 0.5);
    const { qx, qy, qz, qw } = this;
    const nx = w * qx + x * qw + y * qz - z * qy, ny = w * qy + y * qw + z * qx - x * qz;
    const nz = w * qz + z * qw + x * qy - y * qx, nw = w * qw - x * qx - y * qy - z * qz;
    const L = Math.sqrt(nx * nx + ny * ny + nz * nz + nw * nw) || 1;
    this.qx = nx / L; this.qy = ny / L; this.qz = nz / L; this.qw = nw / L;
  }
  limit(maxV: number, maxW: number) {
    let s = this.vx * this.vx + this.vy * this.vy + this.vz * this.vz;
    if (s > maxV * maxV) { s = maxV / Math.sqrt(s); this.vx *= s; this.vy *= s; this.vz *= s; }
    s = this.wx * this.wx + this.wy * this.wy + this.wz * this.wz;
    if (s > maxW * maxW) { s = maxW / Math.sqrt(s); this.wx *= s; this.wy *= s; this.wz *= s; }
  }
}
