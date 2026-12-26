import * as THREE from 'three';
import type { CarInfo, CarPose, Frame, Quality, Team } from '../../game/types';
import type { SimEvent } from '../../sim/world';
import { WHEELS } from '../../sim/constants';
import { ITEMS, type ItemId } from '../../sim/items';
import { S, toQ } from '../space';
import { makeAtlas, SP } from './atlas';
import { clamp, pick, reseed, rnd, rr, TAU, TEAM_HOT, TEAM_RGB, WHITE, type InstPool, type RGB, type Shared } from './core';
import { Flames } from './flames';
import { explode, type Stage } from './goals';
import { Quads } from './quads';
import { RB, Ribbon, Ribbons } from './ribbons';
import { SD, Shards } from './shards';
import { SH, Shapes } from './shapes';
import { Shells, SL } from './shells';
import { access } from '../palette';
import { CLASSIC, CLASSIC_EASY, TRAIL_DEFS, type TrailDef } from './trails';

const AMOUNT: Record<Quality, number> = { low: 0.32, medium: 0.65, high: 1, ultra: 1.3 };
const CARS = 8, NOZ = 4, BEAM = 12;
const MARK = 0, BALLSH = 1, CARSH = 2, GLOW = CARSH + CARS, AURA = GLOW + CARS, SLOTS = AURA + CARS;
const PARTY: RGB[] = [[1, 0.06, 0.14], [1, 0.6, 0.02], [0.05, 0.75, 0.2], [0.03, 0.38, 1], [0.6, 0.08, 1], [1, 0.15, 0.6]];
const GOLD: RGB = [1.7, 1.05, 0.15], DUST: RGB = [0.62, 0.62, 0.68], DUST2: RGB = [0.34, 0.35, 0.42], SPARK: RGB = [2, 1.35, 0.5], SPARK2: RGB = [1.6, 0.4, 0.05], NONE: RGB = [0.75, 0.85, 1], RESET: RGB = [0.2, 1.3, 0.85], TURBO_A: RGB = [0.1, 0.95, 1.4], TURBO_B: RGB = [1.3, 0.1, 0.8];
const ITEM_LOOK: Record<ItemId, readonly [number, RGB, RGB]> = {   // badge, main colour, second colour
  magnet: [SP.iMagnet, [1.2, 0.05, 0.14], [0.05, 0.25, 1.2]], punch: [SP.iPunch, [1.35, 0.32, 0.03], [1.1, 0.06, 0.02]], freeze: [SP.iFreeze, [0.15, 0.75, 1.25], [0.05, 0.25, 1]],
  hook: [SP.iHook, [1.25, 0.6, 0.04], [0.9, 0.2, 0.01]], shove: [SP.iShove, [0.6, 0.15, 1.35], [1.2, 0.08, 0.7]], turbo: [SP.iTurbo, TURBO_A, TURBO_B],
  swap: [SP.iSwap, [0.04, 1, 0.75], [1.25, 0.12, 0.65]], shield: [SP.iShield, [0.15, 0.45, 1.3], [0.9, 0.9, 1]], lift: [SP.iLift, [0.3, 1.1, 0.08], [0.05, 0.6, 0.5]],
};

const AX = new THREE.Vector3(), AY = new THREE.Vector3();
// Everything remembered about one car between frames.
class CarFx {
  def: TrailDef = CLASSIC[0]; team: Team = 0; id = 0; me = false;
  p = new THREE.Vector3(); last = new THREE.Vector3(); v = new THREE.Vector3(); q = new THREE.Quaternion();
  right = new THREE.Vector3(); up = new THREE.Vector3(); back = new THREE.Vector3();
  noz: THREE.Vector3[] = []; prev: THREE.Vector3[] = []; acc = new Float32Array(6); ribs = [new Ribbon(), new Ribbon()];
  streak = [new Ribbon(), new Ribbon()]; skid = [new Ribbon(), new Ribbon(), new Ribbon(), new Ribbon()];
  power = 0; ss = false; ssAge = 0; smoke = 0; aura = 9; auraC: RGB = RESET; scrape = 0; item: ItemId | '' = ''; left = 0; itemAcc = 0; seen = false; turn = 0;
  constructor() { for (let i = 0; i < NOZ; i++) { this.noz.push(new THREE.Vector3()); this.prev.push(new THREE.Vector3()); } }
  end() { for (const r of this.ribs) r.end(); for (const r of this.streak) r.end(); for (const r of this.skid) r.end(); }
}

/** All in-match effects. Call `event`/`goal` first and `update` once per drawn frame. */
export class Effects {
  private shared: Shared = { uTime: { value: 0 }, uMap: { value: null }, uFar: { value: 200 } };
  private q: Quads; private gq: Quads; private rb: Ribbons; private st: Ribbons; private sk: Ribbons; private sh: Shapes; private sl: Shells; private so: Shells; private sd: Shards; private fl: Flames;
  private pools: (InstPool & { time: number })[];
  private cars: CarFx[] = []; private byId = new Map<number, number>(); private stage: Stage;
  private k = 1; private quality: Quality = 'high'; private time = 0;
  private ballRib = new Ribbon(); private ballTeam = -1; private ballLast = new THREE.Vector3(); private ballOn = false; private ballAcc = 0; private ballR = 0.9125;
  private cam = new THREE.Vector3(0, 6, 20); private look = new THREE.Vector3(0, 0, -1); private W = new THREE.Vector3();
  constructor(private scene: THREE.Scene, quality: Quality) {
    const s = this.shared; s.uMap.value = makeAtlas(); reseed(20261224);
    this.sk = new Ribbons(s, 2400, 10, scene);
    this.sh = new Shapes(s, 420, 11, scene, SLOTS);
    this.sl = new Shells(s, 72, 12, scene);
    this.so = new Shells(s, 8, 0, scene, true);
    this.rb = new Ribbons(s, 3600, 13, scene);
    this.st = new Ribbons(s, 1800, 12.5, scene, CARS * BEAM);
    this.fl = new Flames(s, CARS * NOZ, 14, scene);
    this.q = new Quads(s, 3000, 15, scene);
    this.gq = new Quads(s, 3000, 16, scene);
    this.sd = new Shards(s, 520, 0, scene);
    this.pools = [this.st, this.sk, this.sh, this.sl, this.so, this.rb, this.fl, this.q, this.gq, this.sd];
    this.stage = { q: this.gq, rb: this.rb, sh: this.sh, sl: this.sl, so: this.so, sd: this.sd, k: 1 };
    this.setQuality(quality);
  }
  setQuality(q: Quality) { this.quality = q; this.k = AMOUNT[q]; }

  /** Strength of the light under the cars: more on dark pitches. */
  under = 0.3;
  /** Ball radius in metres, for modes with a bigger ball. */
  setBallRadius(gameUnits: number) { this.ballR = gameUnits * S; }

  setup(cars: CarInfo[]) {
    this.cars = []; this.byId.clear();
    cars.slice(0, CARS).forEach((c, i) => {
      const f = new CarFx(); f.team = c.team; f.id = c.id; f.me = c.me; this.byId.set(c.id, i);
      f.def = TRAIL_DEFS[c.look.trail] || (access.easy ? CLASSIC_EASY : CLASSIC)[c.team];
      f.ribs.forEach((r) => { const d = f.def.rib; if (!d) return; r.style = d.style; r.width = d.w; r.life = d.life; r.alpha = d.a; r.add = d.add; r.col(d.c); });
      f.streak.forEach((r) => { r.style = RB.streak; r.width = 0.055; r.life = 0.45; r.alpha = 0.6; r.add = 0.7; r.col(TEAM_HOT[c.team], 0.8); });
      f.skid.forEach((r) => { r.style = RB.skid; r.width = 0.105; r.life = 4.5; r.alpha = 1; r.add = 0; r.col(TEAM_HOT[c.team], 1.1); });
      this.cars.push(f);
    });
    this.clear();
  }

  clear() {
    this.time = 0; for (const p of this.pools) p.clear();
    for (const c of this.cars) { c.end(); c.power = 0; c.ss = false; c.seen = false; c.aura = 9; c.item = ''; c.acc.fill(0); }
    this.ballRib.end(); this.ballTeam = -1; this.ballOn = false; this.tick();
  }
  dispose() { for (const p of this.pools) p.dispose(); this.shared.uMap.value?.dispose(); }
  /** Pieces written so far and pools currently drawn, for tests. */
  get stats() { let live = 0; for (const p of this.pools) if (p.mesh.visible) live++; return { pools: live, quads: this.q.spawned, goalQuads: this.gq.spawned }; }

  /** Shows one empty piece of every pool, to have the graphics card get ready. Returns the way back. */
  prime(): () => void {
    const was = this.pools.map((p) => [p.mesh.visible, p.geo.instanceCount] as const); for (const p of this.pools) { p.mesh.visible = true; p.geo.instanceCount = Math.max(1, p.geo.instanceCount); }
    return () => this.pools.forEach((p, i) => { [p.mesh.visible, p.geo.instanceCount] = was[i]; });
  }

  private tick() { this.shared.uTime.value = this.time; for (const p of this.pools) p.time = this.time; }

  private pose(c: CarFx, p: CarPose) {
    c.p.set(-p.x * S, p.z * S, -p.y * S); c.v.set(-p.vx * S, p.vz * S, -p.vy * S); toQ(p.qx, p.qy, p.qz, p.qw, c.q);
    c.right.set(1, 0, 0).applyQuaternion(c.q); c.up.set(0, 1, 0).applyQuaternion(c.q); c.back.set(0, 0, 1).applyQuaternion(c.q);
  }
  // A point fixed to the car: forward, right, up in metres.
  private on(c: CarFx, f: number, r: number, u: number, out: THREE.Vector3) { return out.copy(c.p).addScaledVector(c.back, -f).addScaledVector(c.right, r).addScaledVector(c.up, u); }

  update(frame: Frame, dt: number, camera: THREE.Camera, nozzles: THREE.Object3D[][]) {
    this.time += dt; this.tick();
    const e = camera.matrixWorld.elements; this.cam.set(e[12], e[13], e[14]); this.look.set(-e[8], -e[9], -e[10]);
    for (let i = 0; i < this.cars.length; i++) {
      const p = frame.cars[i], c = this.cars[i];
      if (p) this.car(c, p, dt, i, nozzles[i]);
    }
    this.ball(frame, dt);
    for (const p of this.pools) p.flush(this.time);
  }

  private car(c: CarFx, p: CarPose, dt: number, i: number, nozzles: THREE.Object3D[] | undefined) {
    this.pose(c, p);
    const sh = this.sh, W = this.W, sp = c.v.length();
    if (p.demoed) { c.end(); this.endItem(c, i); c.seen = false; c.power = 0; c.ss = false; for (let n = 0; n < NOZ; n++) this.fl.hide(i * NOZ + n); sh.hide(CARSH + i); sh.hide(GLOW + i); sh.hide(AURA + i); return; }
    // nozzles in the world
    let n = nozzles ? Math.min(NOZ, nozzles.length) : 0;
    if (n) for (let k = 0; k < n; k++) { const o = nozzles![k]; o.updateWorldMatrix(true, false); c.noz[k].setFromMatrixPosition(o.matrixWorld); }
    else { n = 1; this.on(c, -0.48, 0, 0.2, c.noz[0]); }
    const jumped = c.seen && c.p.distanceToSquared(c.last) > 16 + (sp * dt * 3) ** 2;
    if (jumped || !c.seen) { c.end(); for (let k = 0; k < n; k++) c.prev[k].copy(c.noz[k]); c.seen = true; }

    // --- boost
    c.power += clamp((p.boosting ? 1 : 0) - c.power, -dt * 9, dt * 14);
    const d = c.def, flick = 0.9 + 0.1 * Math.sin(this.time * 61 + i);
    for (let k = 0; k < NOZ; k++) {
      if (k < n && c.power > 0.02) { const N = c.noz[k]; this.fl.set(i * NOZ + k, N.x, N.y, N.z, c.back.x, c.back.y, c.back.z, c.power, d.len * (c.item === 'turbo' ? 1.7 : 1), d.width * (n > 2 ? 0.8 : 1) * (c.item === 'turbo' ? 1.3 : 1), d.flame || 0, d.core, d.mid, d.outer); }
      else this.fl.hide(i * NOZ + k);
    }
    if (c.power > 0.05 && c.p.y < 4 && this.quality !== 'low') {   // light thrown on the floor
      this.on(c, -1, 0, 0, W); const f = 1 - W.y / 4.5;
      sh.def(SH.glow).at(W.x, 0.025, W.z).size(1.9 + W.y * 0.4).col(d.glow); sh.alpha = c.power * f * f * 0.42 * flick; sh.add = 0.92; if (sh.alpha > 0.01) sh.hold(GLOW + i); else sh.hide(GLOW + i);
    } else sh.hide(GLOW + i);
    const two = n > 1 && !(d.rib && d.rib.one);
    if (p.boosting && dt > 0) {
      if (d.rib) {
        if (two) { const a = c.noz[0], b = c.noz[n - 1]; this.rb.to(c.ribs[0], a.x, a.y, a.z); this.rb.to(c.ribs[1], b.x, b.y, b.z); }
        else { W.set(0, 0, 0); for (let k = 0; k < n; k++) W.add(c.noz[k]); W.multiplyScalar(1 / n); this.rb.to(c.ribs[0], W.x, W.y, W.z); }
      }
      this.trail(c, d, n, sp, dt);
    } else { c.ribs[0].end(); c.ribs[1].end(); }
    for (let k = 0; k < n; k++) c.prev[k].copy(c.noz[k]);

    if (c.item && dt > 0) this.itemFrame(c, i, dt, n);

    // --- supersonic
    if (p.supersonic) {
      if (!c.ss) { c.ss = true; c.ssAge = 0; this.sonic(c); }
      c.ssAge += dt;
      for (let k = 0; k < 2; k++) { const w = WHEELS[2 + k]; this.on(c, w.x * S - 0.1, w.y * S * 1.25, 0.03, W); this.st.to(c.streak[k], W.x, W.y, W.z); }
    } else { c.ss = false; c.streak[0].end(); c.streak[1].end(); }

    // --- powerslide: smoke by sideways speed, glowing marks from the wheels that touch
    const side = Math.abs(c.v.dot(c.right)), slip = p.sliding && p.ground ? clamp((side - 2) / 9) : 0;
    if (slip > 0 && dt > 0) {
      c.smoke += (0.35 + slip) * Math.max(sp, 5) * dt * 3.4 * this.k;
      while (c.smoke > 1) {
        c.smoke -= 1; const w = WHEELS[2 + (c.turn++ & 1)], q = this.q.def(), b = rnd();
        this.on(c, w.x * S, w.y * S, -0.1, W); q.at(W.x - c.v.x * dt * b, W.y - c.v.y * dt * b, W.z - c.v.z * dt * b).vel(c.v.x * 0.22 + rr(-0.7, 0.7), c.v.y * 0.2 + rr(0.2, 0.9), c.v.z * 0.22 + rr(-0.7, 0.7));
        q.vx += c.up.x * 0.6; q.vy += c.up.y * 0.4; q.vz += c.up.z * 0.6; q.sprite = rnd() < 0.5 ? SP.puff : SP.puff2; q.drag = 2; q.grav = 0.7; q.life = rr(0.55, 1.05); q.size(0.13, rr(0.4, 0.68)); q.spin = rr(-1.2, 1.2);
        q.add = 0; q.alpha = 0.34 + 0.3 * slip; q.fadeIn = 0.05; q.out = 0.15; q.col([0.85, 0.86, 0.92], 1, [0.55, 0.57, 0.66], 1); q.emit();
      }
    }
    for (let k = 0; k < 4; k++) {
      if (slip > 0.04 && p.touch[k] && this.quality !== 'low' && (k > 1 || slip > 0.45)) {
        const w = WHEELS[k], r = c.skid[k]; this.on(c, w.x * S, w.y * S, -0.155, W); r.nx = c.up.x; r.ny = c.up.y; r.nz = c.up.z; r.alpha = 0.45 + 0.55 * slip; this.sk.to(r, W.x, W.y, W.z, this.time, 0.3);
      } else c.skid[k].end();
    }

    // --- flip-reset aura stays with the car
    if (c.aura < 1) {
      c.aura += dt / 0.7; if (c.aura < 1) { this.on(c, 0.14, 0, 0.1, W); sh.def(SH.tech).at(W.x, W.y, W.z).norm(c.up.x, c.up.y, c.up.z).size(0.5, 2).col(c.auraC, 1.1); sh.rot = c.aura * 2.4; sh.add = 0.6; sh.hold(AURA + i, c.aura); } else sh.hide(AURA + i);
    }
    // --- where the car meets the ground: a tight dark patch and a rim of team light, so it never floats or melts into the pitch
    const low = p.ground ? 1 : clamp(1 - (c.p.y - 0.2) / 1.6);
    if (p.ground || low > 0) {
      if (p.ground) sh.def(SH.contact).at(c.p.x - c.up.x * 0.15, c.p.y - c.up.y * 0.15, c.p.z - c.up.z * 0.15).norm(c.up.x, c.up.y, c.up.z); else sh.def(SH.contact).at(c.p.x, 0.02, c.p.z);
      // turn the patch the way the car points, in the same frame the shader builds from the normal
      const n = W.set(sh.nx, sh.ny, sh.nz).normalize(), flat = Math.abs(n.y) < 0.95, X = AX.set(flat ? 0 : 1, flat ? 1 : 0, 0).cross(n).normalize(), Y = AY.crossVectors(n, X);
      sh.rot = Math.atan2(-c.back.dot(X), c.back.dot(Y)); sh.param = 0.86; sh.size(1.35); sh.col(TEAM_HOT[c.team], this.under * (c.me ? 1.25 : 1)); sh.alpha = low * low; sh.hold(CARSH + i);
    } else if (this.quality === 'low' && c.p.y < 9) { // simple shadow when real ones are off
      const h = clamp(1 - c.p.y / 9); sh.def(SH.shadow).at(c.p.x, 0.02, c.p.z).size(0.95 + c.p.y * 0.06); sh.alpha = 0.75 * h * h; sh.add = 0; sh.hold(CARSH + i);
    } else sh.hide(CARSH + i);
    c.scrape -= dt; c.last.copy(c.p);
  }

  // Pieces are laid down per metre travelled and back-dated within the frame, so the trail is even at any speed or frame rate.
  private trail(c: CarFx, d: TrailDef, n: number, sp: number, dt: number) {
    const q = this.q, amount = this.k * (c.me ? 0.9 : 1), dist = Math.max(sp, 7) * dt, inh = 0.12;
    for (let e = 0; e < d.em.length; e++) {
      const E = d.em[e], step = 1 / (E.per * amount); let a = c.acc[e] + dist;
      while (a >= step) {
        a -= step; const f = clamp(a / dist), k = c.turn++ % n, A = c.prev[k], B = c.noz[k];   // f = how long ago in this frame
        q.def(); q.sprite = E.sp.length > 1 ? pick(E.sp) : E.sp[0];
        const back = (E.back || 0) * (0.7 + rnd() * 0.6), s = E.spread || 0, ju = rr(-s, s), jr = rr(-s, s);
        q.at(B.x + (A.x - B.x) * f, B.y + (A.y - B.y) * f, B.z + (A.z - B.z) * f);
        if (!E.ring) { const w = d.width * 0.45; q.x += rr(-w, w); q.y += rr(-w, w); q.z += rr(-w, w); }
        q.vel(c.v.x * inh + c.back.x * back + c.up.x * ju + c.right.x * jr, c.v.y * inh + c.back.y * back + c.up.y * ju + c.right.y * jr, c.v.z * inh + c.back.z * back + c.up.z * ju + c.right.z * jr);
        q.delay = -dt * f; q.life = rr(E.life[0], E.life[1]); const z = rr(E.s[0], E.s[1]); q.size(z, z * E.end);
        q.drag = E.drag || 0; q.grav = E.grav || 0; q.stretch = E.stretch || 0; q.mode = E.ring ? 2 : E.mode || 0; q.turb = E.turb || 0; q.grow = E.grow || 2; q.fadeIn = E.fadeIn || 0; q.out = E.out === undefined ? 0.4 : E.out;
        q.spin = E.spin ? rr(0.4, 1) * E.spin * (rnd() < 0.5 ? -1 : 1) : 0; q.add = E.add === undefined ? 0.5 : E.add; q.alpha = E.a === undefined ? 1 : E.a;
        if (E.upright) { q.rot = E.jit ? rnd() * E.jit : 0; q.spin = 0; }
        if (E.ring) { q.px = c.back.x; q.py = c.back.y; q.pz = c.back.z; }
        const col = E.c.length > 1 ? pick(E.c) : E.c[0]; q.col(col, 1, E.c2 || col, 1); q.emit();
      }
      c.acc[e] = a;
    }
  }

  private sonic(c: CarFx) {
    const s = c.v.length() || 1, x = c.v.x / s, y = c.v.y / s, z = c.v.z / s, sh = this.sh, h = TEAM_HOT[c.team], t = TEAM_RGB[c.team];
    for (let i = 0; i < 2; i++) { sh.def(i ? SH.thin : SH.shock).at(c.p.x - x * 0.5, c.p.y + 0.25, c.p.z - z * 0.5).norm(x, y, z).size(0.5, i ? 3 : 2.2).col(h, 1, t, 1); sh.delay = i * 0.05; sh.life = 0.4; sh.param = i ? 1 : 0.7; sh.alpha = 0.8; sh.emit(); }
    const q = this.q.def(); q.sprite = SP.spark; q.add = 0.85; q.drag = 2; q.stretch = 0.03; q.col(h, 1.2, t, 1);
    for (let i = this.cnt(16); i--;) { q.at(c.p.x, c.p.y + 0.2, c.p.z).burst(3, 7); q.vx += c.v.x * 0.35; q.vy += c.v.y * 0.35; q.vz += c.v.z * 0.35; q.life = rr(0.25, 0.5); q.size(0.045, 0.02); q.emit(); }
  }
  private cnt(n: number) { return Math.max(1, Math.round(n * this.k)); }

  private ball(frame: Frame, dt: number) {
    const b = frame.ball, sh = this.sh, x = -b.x * S, y = b.z * S, z = -b.y * S, R = this.ballR, sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz) * S;
    if (!b.visible) { sh.hide(MARK); sh.hide(BALLSH); this.ballRib.end(); this.ballOn = false; return; }
    const h = y - R;
    if (h > 0.35) {
      // Landing marker. The inner ring opens until it meets the outer one as the ball touches down.
      const near = clamp(1 - h / 14), a = clamp((h - 0.35) / 0.8);
      sh.def(SH.marker).at(x, 0.03, z).size(R * (1.25 + 0.25 * (1 - near))).col(this.ballTeam < 0 ? WHITE : TEAM_HOT[this.ballTeam], 1); sh.r = sh.r * 0.35 + 0.72; sh.g = sh.g * 0.35 + 0.72; sh.b = sh.b * 0.35 + 0.72;
      sh.param = near * near; sh.alpha = a * 0.95; sh.add = 0; sh.hold(MARK);
    } else sh.hide(MARK);
    sh.def(SH.shadow).at(x, 0.02, z).size(R * (1.15 + h * 0.03)); sh.alpha = clamp(0.8 - h * 0.05, 0.2, 0.8) * (this.quality === 'low' ? 1 : 0.55); sh.add = 0; sh.hold(BALLSH);
    // trail
    const col = this.ballTeam < 0 ? NONE : TEAM_RGB[this.ballTeam], hot = this.ballTeam < 0 ? WHITE : TEAM_HOT[this.ballTeam], f = clamp((sp - 13) / 22), r = this.ballRib;
    if (this.ballOn && this.ballLast.distanceToSquared(this.W.set(x, y, z)) > 36 + (sp * dt * 3) ** 2) r.end();
    if (f > 0 && dt > 0) {
      const q = this.q;
      r.style = RB.ball; r.width = R * 0.86; r.life = 0.3 + 0.35 * f; r.alpha = 0.18 + 0.5 * f; r.add = 0.7; r.fromZero = false; r.r = (col[0] + hot[0]) * 0.6; r.g = (col[1] + hot[1]) * 0.6; r.b = (col[2] + hot[2]) * 0.6; this.st.to(r, x, y, z);
      this.ballAcc += sp * dt * (0.25 + 1.5 * f) * this.k;
      while (this.ballAcc > 1) {
        this.ballAcc -= 1; const t = rnd(), a = rnd() * TAU; q.def(); q.sprite = f > 0.6 && rnd() < 0.4 ? SP.twinkle : SP.spark; q.add = 0.85; q.col(hot, 1.1, col, 1);
        q.at(x + b.vx * S * dt * t + Math.cos(a) * R * 0.75, y - b.vz * S * dt * t + Math.sin(a) * R * 0.75, z + b.vy * S * dt * t).vel(-b.vx * S * 0.12, b.vz * S * 0.12, -b.vy * S * 0.12); q.life = rr(0.25, 0.6); q.size(0.075, 0.02); q.stretch = q.sprite === SP.spark ? 0.12 : 0; q.emit();
      }
    } else r.end();
    this.ballLast.set(x, y, z); this.ballOn = true;
  }

  private ix(id: number): CarFx | undefined { const i = this.byId.get(id); return i === undefined ? undefined : this.cars[i]; }

  event(e: SimEvent, frame: Frame) {
    const q = this.q, sh = this.sh, W = this.W;
    if (e.type === 'goal') return;
    if (e.type === 'bounce') {
      const x = -e.x * S, y = e.z * S, z = -e.y * S, nx = -e.nx, ny = e.nz, nz = -e.ny, f = clamp((e.speed - 250) / 2200);
      if (e.speed < 250) return;
      const col = this.ballTeam < 0 ? NONE : TEAM_RGB[this.ballTeam], hot = this.ballTeam < 0 ? WHITE : TEAM_HOT[this.ballTeam];
      sh.def(SH.shock).at(x + nx * 0.03, y + ny * 0.03, z + nz * 0.03).norm(nx, ny, nz).size(0.6, 1.5 + 3.6 * f).col(hot, 0.95, col, 0.9); sh.life = 0.35 + 0.3 * f; sh.param = 0.7; sh.alpha = 0.5 + 0.5 * f; sh.seed = rnd(); sh.emit();
      this.puffs(x, y, z, nx, ny, nz, 3 + 9 * f, 2 + 5 * f, 0.18 + 0.22 * f, 0.35 + 0.2 * f);
      if (f > 0.25) this.sparks(x, y, z, nx, ny, nz, 4 + 22 * f, 5 + 10 * f, hot, col, 0.05);
      return;
    }
    const c = this.ix(e.car); if (!c) return;
    const p = frame.cars[this.byId.get(e.car)!]; if (p) this.pose(c, p);
    const team = TEAM_RGB[c.team], hot = TEAM_HOT[c.team];
    switch (e.type) {
      case 'item': this.item(e, c); return;
      case 'touch': {
        this.ballTeam = c.team;
        const x = -e.x * S, y = e.z * S, z = -e.y * S, nx = -e.nx, ny = e.nz, nz = -e.ny, f = clamp((e.speed - 150) / 2600); if (e.speed < 150) return;
        sh.def(SH.shock).at(x + nx * 0.15, y + ny * 0.15, z + nz * 0.15).norm(nx, ny, nz).size(0.25, 1 + 3.8 * f).col(hot, 1, team, 1); sh.life = 0.28 + 0.34 * f; sh.param = 0.8; sh.alpha = 0.45 + 0.55 * f; sh.seed = rnd(); sh.emit();
        this.sparks(x, y, z, nx, ny, nz, 5 + 30 * f, 4 + 15 * f, hot, team, 0.05 + 0.035 * f);
        if (f > 0.22) {
          sh.def(SH.impact).at(x, y, z).face().size(0.5 + f * 0.6, 1.3 + 2.6 * f).col([1.5, 1.45, 1.3], 1, hot, 1.1); sh.life = 0.16 + 0.12 * f; sh.add = 0.5; sh.seed = rnd(); sh.rot = rnd() * 6; sh.emit();
          sh.def(SH.thin).at(x + nx * 0.4, y + ny * 0.4, z + nz * 0.4).norm(nx, ny, nz).size(0.5, 2 + 5 * f).col(hot, 1); sh.delay = 0.05; sh.life = 0.45; sh.alpha = f; sh.emit();
        }
        if (f > 0.6) { sh.def(SH.flash).at(x, y, z).face().size(2, 4.5 * f).col(hot, 1.2, team, 1); sh.life = 0.18; sh.add = 0.85; sh.seed = rnd(); sh.emit(); this.puffs(x, y, z, nx, ny, nz, 8, 5, 0.25, 0.4); }
        return;
      }
      case 'bump': case 'demo': {
        const x = -e.x * S, y = e.z * S, z = -e.y * S;
        if (e.type === 'demo') { this.demo(x, y, z, e.other, c); return; }
        const f = clamp((e.speed - 200) / 1800); if (e.speed < 200) return;
        sh.def(SH.impact).at(x, y, z).face().size(0.35, 0.9 + 1.3 * f).col([1.6, 1.3, 0.8], 1, SPARK2, 1); sh.life = 0.2; sh.add = 0.45; sh.seed = rnd(); sh.emit();
        this.sparks(x, y, z, 0, 1, 0, 8 + 20 * f, 4 + 8 * f, SPARK, SPARK2, 0.045); this.puffs(x, y, z, 0, 1, 0, 4, 2.5, 0.2, 0.35);
        return;
      }
      case 'scrape': {
        if (c.scrape > 0) return; c.scrape = 0.035;
        const x = -e.x * S, y = e.z * S, z = -e.y * S, f = clamp((e.speed - 200) / 1200), s = c.v.length() || 1;
        this.sparks(x, y, z, -c.v.x / s * 0.6, 0.6, -c.v.z / s * 0.6, 4 + 12 * f, 3 + 6 * f, SPARK, SPARK2, 0.038);
        if (f > 0.5) this.puffs(x, y, z, 0, 1, 0, 2, 1.5, 0.16, 0.3);
        return;
      }
      case 'land': {
        const f = clamp((e.speed - 180) / 1000); if (e.speed < 180) return;
        for (let k = 0; k < 4; k++) { const w = WHEELS[k]; this.on(c, w.x * S, w.y * S, -0.12, W); const ox = c.right.x * Math.sign(w.y), oz = c.right.z * Math.sign(w.y), oy = c.right.y * Math.sign(w.y);
          for (let j = this.cnt(1 + 3 * f); j--;) { q.def(); q.sprite = j & 1 ? SP.puff : SP.puff2; q.add = 0; q.alpha = 0.3 + 0.3 * f; q.col(DUST, 1, DUST2, 1); q.drag = 3; q.grav = 0.5; q.out = 0.2; const v = rr(1.5, 4.5) * (0.5 + f); q.at(W.x, W.y, W.z).vel(ox * v + c.v.x * 0.25 + rr(-0.8, 0.8), oy * v + rr(0.1, 0.8), oz * v + c.v.z * 0.25 + rr(-0.8, 0.8)); q.life = rr(0.35, 0.7); q.size(0.1, rr(0.3, 0.55)); q.spin = rr(-1.5, 1.5); q.emit(); } }
        if (f > 0.25) { sh.def(SH.shock).at(c.p.x - c.up.x * 0.14, c.p.y - c.up.y * 0.14, c.p.z - c.up.z * 0.14).norm(c.up.x, c.up.y, c.up.z).size(0.7, 1.6 + 1.6 * f).col([0.9, 0.95, 1.05], 1, DUST, 1); sh.life = 0.35; sh.param = 0.5; sh.alpha = 0.55 * f; sh.add = 0.3; sh.emit(); }
        if (f > 0.6) this.sparks(c.p.x, c.p.y - 0.1, c.p.z, c.up.x, c.up.y, c.up.z, 14 * f, 5, SPARK, SPARK2, 0.04);
        return;
      }
      case 'jump': case 'doubleJump': {
        const air = e.type === 'doubleJump'; this.on(c, 0.1, 0, air ? -0.1 : -0.14, W);
        sh.def(air ? SH.shock : SH.thin).at(W.x, W.y, W.z).norm(c.up.x, c.up.y, c.up.z).size(0.45, air ? 1.75 : 1.4).col(air ? hot : WHITE, air ? 1 : 0.9, team, 1); sh.life = air ? 0.4 : 0.28; sh.param = air ? 0.65 : 1.4; sh.alpha = air ? 0.9 : 0.6; sh.emit();
        for (let k = 0; k < 4; k++) { const w = WHEELS[k]; this.on(c, w.x * S, w.y * S, -0.1, W);
          for (let j = this.cnt(air ? 2.5 : 2); j--;) { q.def(); q.sprite = j & 1 ? SP.puff : SP.puff2; q.add = air ? 0.25 : 0; q.alpha = 0.55; if (air) q.col([0.9, 0.95, 1.1], 1, team, 0.9); else q.col(DUST, 1.15, DUST2, 1); q.drag = 4; q.out = 0.25; const v = air ? rr(2, 5) : rr(0.3, 1.2), r = air ? 0.6 : rr(1.5, 3); q.at(W.x, W.y, W.z).vel(-c.up.x * v + c.right.x * Math.sign(w.y) * r + c.v.x * 0.35, -c.up.y * v + c.right.y * Math.sign(w.y) * r + c.v.y * 0.2, -c.up.z * v + c.right.z * Math.sign(w.y) * r + c.v.z * 0.35); q.life = rr(0.25, 0.5); q.size(0.09, rr(0.24, 0.4)); q.spin = rr(-2, 2); q.emit(); } }
        return;
      }
      case 'dodge': {
        // speed lines curling round the car in its direction of travel, plus an air burst
        const s = c.v.length() || 1, dx = c.v.x / s, dy = c.v.y / s * 0.4, dz = c.v.z / s;
        sh.def(SH.shock).at(c.p.x - dx * 0.7, c.p.y + 0.15 - dy * 0.7, c.p.z - dz * 0.7).norm(dx, dy, dz).size(0.4, 1.9).col(hot, 1, team, 1); sh.life = 0.38; sh.param = 0.7; sh.alpha = 0.85; sh.emit();
        q.def(); q.sprite = SP.spark; q.add = 0.75; q.stretch = 0.06; q.drag = 1.5; q.col([1.1, 1.2, 1.35], 1, hot, 1);
        for (let i = this.cnt(16); i--;) { const a = rnd() * TAU, r = rr(0.5, 0.95), ux = -dz, uz = dx; q.at(c.p.x + ux * Math.cos(a) * r - dx * rr(0, 1), c.p.y + 0.2 + Math.sin(a) * r, c.p.z + uz * Math.cos(a) * r - dz * rr(0, 1)).vel(dx * s * 0.45, c.v.y * 0.45, dz * s * 0.45); q.life = rr(0.2, 0.42); q.size(0.04, 0.015); q.emit(); }
        this.puffs(c.p.x - dx * 0.5, c.p.y + 0.1, c.p.z - dz * 0.5, -dx, 0.2, -dz, 6, 3.5, 0.18, 0.4);
        return;
      }
      case 'flipReset': {
        c.aura = 0; c.auraC = RESET;
        for (let k = 0; k < 4; k++) { const w = WHEELS[k]; this.on(c, w.x * S, w.y * S, -0.12, W); sh.def(SH.flash).at(W.x, W.y, W.z).face().size(0.5, 0.95).col(RESET, 1.1); sh.life = 0.25; sh.add = 0.8; sh.seed = rnd(); sh.emit();
          for (let j = this.cnt(4); j--;) { q.def(); q.sprite = j & 1 ? SP.twinkle : SP.star; q.add = j & 1 ? 0.85 : 0.1; q.col(j & 1 ? RESET : GOLD, 1); q.at(W.x, W.y, W.z).burst(0.8, 2.6); q.vx += c.v.x; q.vy += c.v.y + 0.8; q.vz += c.v.z; q.grav = -4; q.life = rr(0.5, 0.9); q.size(rr(0.12, 0.2), 0.05); q.spin = rr(-4, 4); q.out = 0.6; q.emit(); } }
        q.def(); q.sprite = SP.chevron; q.add = 0.45; q.rot = 0; q.col(RESET, 1); q.grow = 3; q.out = 0.5;
        for (let i = 0; i < 3; i++) { q.at(c.p.x, c.p.y + 0.75 + i * 0.1, c.p.z).vel(c.v.x, c.v.y + 1.6, c.v.z); q.grav = -3; q.delay = i * 0.1; q.x += c.v.x * q.delay; q.y += c.v.y * q.delay; q.z += c.v.z * q.delay; q.life = 0.6; q.size(0.16, 0.36); q.emit(); }
        return;
      }
      case 'pad': {
        const n = e.big ? 34 : 9, r = e.big ? 1.6 : 0.7, X = c.p.x, Z = c.p.z;
        sh.def(SH.shock).at(X, 0.05, Z).size(0.3, e.big ? 3.4 : 1.5).col(GOLD, 1, SPARK2, 1); sh.life = e.big ? 0.55 : 0.32; sh.param = 0.7; sh.alpha = e.big ? 0.95 : 0.6; sh.emit();
        if (e.big) { sh.def(SH.tech).at(X, 0.07, Z).size(0.6, 2.5).col(GOLD, 1); sh.life = 0.7; sh.spin = 2; sh.emit(); const L = this.sl.def(SL.pillar).at(X, 0, Z).size(1.5, 0.9, 5).col(GOLD, 0.9); L.life = 0.5; L.alpha = 0.6; L.add = 0.75; L.emit(); }
        q.def(); q.add = 0.75; q.col(GOLD, 1.1, SPARK2, 1.1); q.drag = 1.2; q.out = 0.5;      // orbs swirl up around the car and travel with it
        for (let i = this.cnt(n); i--;) { const a = rnd() * TAU; q.sprite = i % 3 ? SP.ember : SP.twinkle; q.at(X + Math.cos(a) * r, 0.1 + rnd() * 0.4, Z + Math.sin(a) * r).vel(c.v.x * 0.75 - Math.cos(a) * r * 1.2, rr(1.2, e.big ? 5.5 : 3), c.v.z * 0.75 - Math.sin(a) * r * 1.2); q.life = rr(0.35, e.big ? 0.95 : 0.55); q.size(rr(0.06, e.big ? 0.16 : 0.1), 0.02); q.emit(); }
        return;
      }
      case 'respawn': {
        c.seen = false; const L = this.sl.def(SL.pillar).at(c.p.x, 0, c.p.z).size(1.7, 0.7, 9).col(hot, 0.95); L.life = 0.8; L.alpha = 0.8; L.add = 0.7; L.emit();
        for (let i = 0; i < 2; i++) { sh.def(i ? SH.shock : SH.tech).at(c.p.x, 0.05, c.p.z).size(i ? 0.4 : 2.6, i ? 3.6 : 1.3).col(hot, 1, team, 1); sh.life = 0.6 + (1 - i) * 0.2; sh.spin = i ? 0 : 3; sh.param = 0.7; sh.emit(); }
        q.def(); q.sprite = SP.ember; q.add = 0.8; q.col(hot, 1.1, team, 1);
        for (let i = this.cnt(26); i--;) { const a = rnd() * TAU, r = rr(0.8, 1.6); q.at(c.p.x + Math.cos(a) * r, rnd() * 0.5, c.p.z + Math.sin(a) * r).vel(0, rr(2, 7), 0); q.life = rr(0.4, 0.9); q.size(0.09, 0.02); q.emit(); }
        return;
      }
    }
  }

  private sparks(x: number, y: number, z: number, nx: number, ny: number, nz: number, n: number, sp: number, c: RGB, c2: RGB, size: number) {
    const q = this.q.def(); q.sprite = SP.spark; q.add = 0.85; q.drag = 1.6; q.grav = -9; q.stretch = 0.035; q.grow = 1; q.out = 0.5; q.col(c, 1.3, c2, 1.1);
    for (let i = this.cnt(n); i--;) { q.at(x, y, z).burst(sp * 0.25, sp * 0.9); q.vx += nx * sp * 0.55; q.vy += ny * sp * 0.55; q.vz += nz * sp * 0.55; q.life = rr(0.25, 0.65); q.size(size, size * 0.4); q.emit(); }
  }
  // A ring of dust pushed out sideways along a surface.
  private puffs(x: number, y: number, z: number, nx: number, ny: number, nz: number, n: number, sp: number, s: number, alpha: number) {
    const q = this.q.def(); q.add = 0; q.alpha = alpha; q.drag = 3.2; q.grav = 0.4; q.out = 0.2; q.fadeIn = 0.04; q.col(DUST, 1.1, DUST2, 1);
    for (let i = this.cnt(n); i--;) { q.at(x, y, z).burst(sp * 0.6, sp); const d = (q.vx * nx + q.vy * ny + q.vz * nz) * 0.85; q.vx -= nx * d; q.vy -= ny * d; q.vz -= nz * d; q.sprite = i & 1 ? SP.puff : SP.puff2; q.life = rr(0.4, 0.75); q.size(s * 0.5, s * rr(1.4, 2.4)); q.spin = rr(-1.5, 1.5); q.emit(); }
  }

  // ---- power-up mode. Every use pops a badge over the car; each item then has its own shape, colour and motion.
  private item(e: Extract<SimEvent, { type: 'item' }>, c: CarFx) {
    const q = this.q, sh = this.sh, sl = this.sl, sd = this.sd, x = -e.x * S, y = e.z * S, z = -e.y * S, X = -e.tx * S, Y = e.tz * S, Z = -e.ty * S, T = ITEMS[e.item].time;
    const [icon, A, B] = ITEM_LOOK[e.item], hot = TEAM_HOT[c.team], R = this.ballR; let dx = X - x, dy = Y - y, dz = Z - z; const D = Math.hypot(dx, dy, dz) || 1; dx /= D; dy /= D; dz /= D;
    const i = this.cars.indexOf(c); this.endItem(c, i); if (T) { c.item = e.item; c.left = T; c.itemAcc = 0; }
    q.def(); q.sprite = icon; q.rot = 0; q.add = 0; q.at(x, y + 0.95, z).vel(c.v.x, c.v.y + 1.4, c.v.z); q.drag = 0.6; q.life = 0.95; q.size(0.12, 0.4); q.grow = 9; q.out = 0.75; q.col(A, 0.9); q.emit();
    sh.def(SH.thin).at(x, y + 0.1, z).norm(c.up.x, c.up.y, c.up.z).size(0.5, 2.4).col(A); sh.life = 0.4; sh.param = 2; sh.emit();
    switch (e.item) {
      case 'punch': case 'shove': {
        const n = e.item === 'punch' ? 5 : 4, big = e.item === 'punch' ? 1 : 1.25;   // rings run from the car to the target like a piston
        for (let k = 0; k < n; k++) { const f = (k + 0.6) / n; sh.def(SH.shock).at(x + dx * D * f, Math.max(0.3, y + dy * D * f), z + dz * D * f).norm(dx, dy, dz).size(0.4, (0.9 + f * 1.8) * big).col(A, 1, B, 1); sh.delay = f * 0.12; sh.life = 0.38; sh.param = 0.9; sh.emit(); }
        const t = 0.1; sh.def(SH.impact).at(X, Y, Z).face().size(1.4, 4.4 * big).col([1.3, 1.2, 1], 1, B, 1.1); sh.delay = t; sh.life = 0.3; sh.add = 0.3; sh.seed = rnd(); sh.emit();
        sh.def(SH.flash).at(X, Y, Z).face().size(2, 5).col(A, 1, B, 1); sh.delay = t; sh.life = 0.25; sh.add = 0.8; sh.emit();
        this.sparks(X, Y, Z, dx, dy + 0.2, dz, 44, 17, A, B, 0.08); this.puffs(x, y, z, dx, dy, dz, 9, 6, 0.25, 0.5);
        q.def(); q.sprite = icon; q.rot = 0; q.add = 0; q.col(A, 1); q.at(x + dx, y + 0.5, z + dz).vel(dx * D / 0.13, dy * D / 0.13, dz * D / 0.13); q.life = 0.14; q.size(0.35, 1.1); q.out = 0.95; q.grow = 1; q.emit();
        break;
      }
      case 'lift': {
        const L = this.sl.def(SL.pillar).at(X, 0, Z).size(R * 1.5, R * 0.9, 15).col(A, 0.9); L.life = 0.85; L.alpha = 0.8; L.add = 0.6; L.emit();
        for (let k = 0; k < 3; k++) { sh.def(k ? SH.thin : SH.shock).at(X, 0.05, Z).size(0.5, 3 + k * 1.4).col(A, 1, B, 1); sh.delay = k * 0.09; sh.life = 0.55; sh.param = 1.4; sh.emit(); }
        for (let k = 0; k < 5; k++) { q.def(); q.sprite = SP.chevron; q.rot = 0; q.add = 0.4; q.at(X, Math.max(0.4, Y - 1.4) - k * 0.2, Z).vel(0, 15 - k, 0); q.drag = 0.8; q.grav = -8; q.delay = 0.05 + k * 0.07; q.life = 0.75; q.size(0.75, 0.45); q.col(A, 1); q.emit(); }
        q.def(); q.sprite = SP.spark; q.stretch = 0.05; q.add = 0.8; q.drag = 0.9; q.col(A, 1.1, B, 1); for (let k = this.cnt(34); k--;) { const a = rnd() * TAU, r = R * rr(0.7, 1.4); q.at(X + Math.cos(a) * r, rnd() * 0.6, Z + Math.sin(a) * r).vel(0, rr(7, 19), 0); q.life = rr(0.4, 0.8); q.size(0.06, 0.02); q.emit(); }
        break;
      }
      case 'swap': {
        for (let s = 0; s < 2; s++) {
          const px = s ? X : x, py = s ? Y : y, pz = s ? Z : z, a = s ? B : A, b = s ? A : B;
          sh.def(SH.tech).at(px, py, pz).face().size(2.6, 0.4).col(a); sh.life = 0.45; sh.spin = 8; sh.emit(); sh.def(SH.thin).at(px, py, pz).face().size(0.4, 3).col(b); sh.delay = 0.12; sh.life = 0.4; sh.param = 2; sh.emit();
          q.def(); q.sprite = SP.ember; q.add = 0.6; q.px = px; q.py = py; q.pz = pz; q.orbit = s ? -9 : 9; q.grow = 1; q.col(a, 1.1, b, 1);
          for (let k = this.cnt(36); k--;) { const an = rnd() * TAU, r = rr(0.6, 1.5); q.at(px + Math.cos(an) * r, py + rr(-0.4, 0.5), pz + Math.sin(an) * r).vel(-Math.cos(an) * r * 0.7, rr(1, 4), -Math.sin(an) * r * 0.7); q.life = rr(0.4, 0.9); q.size(0.11, 0.03); q.emit(); }
          // two arcs that pass each other
          const r = this.scratch, w = Math.min(4, D * 0.22), sx = -dz * w * (s ? 1 : -1), sz = dx * w * (s ? 1 : -1); r.end(); r.style = RB.holo; r.width = 0.3; r.life = 0.55; r.alpha = 1; r.add = 0.45; r.col(a); r.fromZero = false; r.nx = r.ny = r.nz = 0; const s0 = s ? 1 : 0;
          for (let k = 0; k <= 16; k++) { const f = k / 16, g = s0 ? 1 - f : f, h = Math.sin(f * Math.PI); this.rb.to(r, x + (X - x) * g + sx * h, y + (Y - y) * g + h * Math.min(3, D * 0.15) + 0.4, z + (Z - z) * g + sz * h, this.time + f * 0.22); } r.end();
        }
        break;
      }
      case 'freeze': {
        // an ice shell grows on the ball, holds, then shatters when time is up
        for (let k = 0; k < 15; k++) { const u = 1 - (2 * (k + 0.5)) / 15, a = k * 2.39996, r = Math.sqrt(1 - u * u), ax = Math.cos(a) * r, az = Math.sin(a) * r, h = rr(0.4, 0.8) * R; sd.def(SD.crystal).at(X + ax * R * 0.8, Y + u * R * 0.8, Z + az * R * 0.8).size(h * 0.42, h, h * 0.42).col([0.25, 0.75, 1.1], 0.85); sd.mode = 1; sd.ax = ax; sd.ay = u; sd.az = az; sd.growT = 0.2; sd.delay = rnd() * 0.12; sd.glow = 0.5; sd.life = T - sd.delay; sd.emit(); }
        for (let k = this.cnt(30); k--;) { sd.def(k % 3 ? SD.crystal : SD.block); q.burst(1, 1); sd.at(X + q.vx * R, Y + q.vy * R, Z + q.vz * R).vel(q.vx * rr(3, 8), q.vy * 5 + 3, q.vz * rr(3, 8)); const b = rr(0.08, 0.2); sd.size(b * 0.7, b * 1.4, b * 0.7).col([0.3, 0.8, 1.1], 0.9); sd.glow = 0.4; sd.delay = T; sd.life = rr(0.7, 1.3); sd.emit(); }
        sh.def(SH.tech).at(X, 0.05, Z).size(0.6, 3.2).col(A, 0.9); sh.life = T; sh.grow = 14; sh.spin = 0.7; sh.emit(); sh.def(SH.glow).at(X, 0.04, Z).size(3.6).col(A, 0.8); sh.life = T; sh.add = 0.7; sh.emit();
        sh.def(SH.shock).at(X, Y, Z).face().size(0.8, 3.6).col(A, 1, B, 1); sh.life = 0.4; sh.emit(); sh.def(SH.impact).at(X, Y, Z).face().size(1, 3).col([1, 1.2, 1.3], 1, A, 1); sh.delay = T; sh.life = 0.25; sh.add = 0.3; sh.emit();
        q.def(); q.add = 0.3; q.turb = 0.5; q.grav = -0.8; q.out = 0.6; q.col(A, 1, WHITE, 0.9); for (let k = this.cnt(46); k--;) { const a = rnd() * TAU, r = R * rr(1, 2.2); q.sprite = k & 1 ? SP.snow : SP.snow2; q.at(X + Math.cos(a) * r, Y + rr(-0.6, 1.6), Z + Math.sin(a) * r).vel(0, 0, 0); q.delay = rnd() * (T - 0.6); q.life = rr(0.7, 1.4); q.size(rr(0.08, 0.17)); q.spin = rr(-2, 2); q.emit(); }
        break;
      }
      case 'shield': {
        const s = c.team === 0 ? 1 : -1, W = sh.def(SH.wall).at(0, 3.22, s * 51.1).norm(0, 0, s).size(8.93).col(TEAM_RGB[c.team], 0.9, hot, 0.95); W.param = 0.36; W.life = T; W.add = 0.55; W.emit();
        sh.def(SH.glow).at(0, 0.04, s * 49.5).size(13).col(TEAM_RGB[c.team]); sh.life = T; sh.alpha = 0.7; sh.add = 0.85; sh.emit();
        q.def(); q.sprite = SP.hex; q.add = 0.5; q.col(hot, 1); q.out = 0.5; q.rot = 0; for (let k = this.cnt(26); k--;) { q.at(rr(-8.6, 8.6), rr(0.4, 6), s * 50.8).vel(0, rr(0.2, 1), -s * rr(0.5, 2.5)); q.delay = rnd() * 0.3; q.life = rr(0.6, 1.2); q.size(rr(0.15, 0.4)); q.emit(); }
        break;
      }
      case 'turbo': sl.def(SL.dome).at(x, y, z).size(0.5, 2.4).col(A, 0.9, B, 0.9).emit(); sh.def(SH.flash).at(x, y, z).face().size(1.5, 3.2).col(A, 1, B, 1); sh.life = 0.3; sh.add = 0.7; sh.emit(); this.sparks(x, y, z, 0, 0.4, 0, 26, 9, A, B, 0.06); break;
      case 'hook': case 'magnet': sh.def(SH.impact).at(X, Y, Z).face().size(0.8, 2.3).col([1.2, 1.1, 1], 1, A, 1); sh.delay = 0.08; sh.life = 0.25; sh.add = 0.3; sh.emit(); break;
    }
  }
  private endItem(c: CarFx, i: number) { if (c.item === 'hook' || c.item === 'magnet') for (let k = 0; k < BEAM; k++) this.st.hide(i * BEAM + k); c.item = ''; }
  // The part that lasts: beams to the ball, field rings, turbo rings.
  private itemFrame(c: CarFx, i: number, dt: number, n: number) {
    const b = this.ballLast, W = this.W, r = this.beam, sh = this.sh; c.left -= dt;
    const beam = c.item === 'hook' || c.item === 'magnet', dx = b.x - c.p.x, dy = b.y - c.p.y - 0.3, dz = b.z - c.p.z, D = Math.hypot(dx, dy, dz) || 1;
    if (c.left <= 0 || (c.item === 'hook' && D < 1.95) || (beam && !this.ballOn)) { this.endItem(c, i); return; }
    if (beam) {
      const mag = c.item === 'magnet', lines = mag ? 3 : 1, m = BEAM / lines, px = -dz / D, pz = dx / D, a = Math.min(1, (ITEMS[c.item as ItemId].time - c.left) * 8);
      this.on(c, 0.55, 0, 0.3, W);
      for (let l = 0; l < lines; l++) {
        r.end(); r.x = W.x; r.y = W.y; r.z = W.z; r.dx = r.dy = r.dz = 0; r.along = 0; r.w0 = r.width = mag ? 0.11 : 0.13; r.style = mag ? RB.soft : RB.holo; r.alpha = mag ? 0.85 : 1; r.add = mag ? 0.6 : 0.25; r.col(mag ? (l === 1 ? [0.75, 0.75, 0.9] : l ? [0.05, 0.25, 1.3] : [1.4, 0.05, 0.12]) : [1.2, 0.55, 0.05]);
        const bow = mag ? (l - 1) * Math.min(1.5, D * 0.22) : 0;
        for (let k = 1; k <= m; k++) { const f = (k / m) * a, s = Math.sin((k / m) * Math.PI), w = mag ? Math.sin(f * 9 - this.time * 16 + l * 2) * 0.12 * s : 0; this.st.hold(i * BEAM + l * m + k - 1, r, W.x + (b.x - W.x) * f + px * (bow * s + w), W.y + (b.y - W.y) * f + (mag ? s * 0.35 : -s * 0.12) + w, W.z + (b.z - W.z) * f + pz * (bow * s + w)); }
      }
      c.itemAcc += dt * (mag ? 7 : 5);
      if (c.itemAcc > 1) { c.itemAcc -= 1; const R = this.ballR; sh.def(SH.thin).at(b.x, b.y, b.z).norm(dx / D, dy / D, dz / D).size(R * (mag ? 1.9 : 1.1), R * (mag ? 1 : 1.8)).col(mag ? (c.turn++ & 1 ? [0.05, 0.25, 1.3] : [1.4, 0.05, 0.12]) : [1.2, 0.55, 0.05]); sh.life = 0.32; sh.param = 2.4; sh.emit(); }
    } else if (c.item === 'turbo') {
      const sp = c.v.length(); c.itemAcc += Math.max(sp, 4) * dt * 0.42;
      while (c.itemAcc > 1) { c.itemAcc -= 1; this.on(c, -0.55, 0, 0.12, W); sh.def(SH.thin).at(W.x, W.y, W.z).norm(c.back.x, c.back.y, c.back.z).size(0.35, 1.15).col(c.turn++ & 1 ? TURBO_A : TURBO_B, 1); sh.life = 0.4; sh.param = 2.2; sh.emit(); }
      if (n && rnd() < dt * 40 * this.k) { const q = this.q.def(); q.sprite = SP.bolt; q.mode = 3; q.add = 0.4; q.col(TURBO_A, 1.1); this.on(c, rr(-0.6, 0.6), rr(-0.5, 0.5), rr(0, 0.45), W); q.at(W.x, W.y, W.z).vel(c.v.x * 0.9, c.v.y * 0.9, c.v.z * 0.9); q.life = rr(0.12, 0.25); q.size(rr(0.1, 0.18)); q.emit(); }
    }
  }
  private beam = new Ribbon();

  private demo(x: number, y: number, z: number, victim: number, by: CarFx) {
    const v = this.ix(victim), q = this.q, sh = this.sh, sd = this.sd, team = v ? TEAM_RGB[v.team] : TEAM_RGB[0], vx = by.v.x * 0.35, vz = by.v.z * 0.35;
    y = Math.max(y, 0.35);
    sh.def(SH.flash).at(x, y, z).face().size(3, 6.5).col([1.9, 1.3, 0.6], 1, SPARK2, 1); sh.life = 0.28; sh.add = 0.85; sh.seed = rnd(); sh.emit();
    sh.def(SH.impact).at(x, y, z).face().size(1.2, 4.4).col([1.8, 1.6, 1.2], 1, SPARK2, 1.1); sh.life = 0.24; sh.add = 0.4; sh.seed = rnd(); sh.emit();
    sh.def(SH.shock).at(x, Math.max(0.05, y - 0.3), z).size(0.6, 7).col(SPARK, 0.9, SPARK2, 1); sh.life = 0.6; sh.param = 0.8; sh.seed = rnd(); sh.emit();
    if (y < 1.5) { sh.def(SH.scorch).at(x, 0.035, z).size(1.4, 2.4).col([0, 0, 0], 1, SPARK2, 1); sh.life = 5; sh.seed = rnd(); sh.emit(); }
    q.def(); q.drag = 2.6; q.grav = 1.4; q.out = 0.25; q.grow = 2.4;
    for (let i = this.cnt(26); i--;) { const hot = i % 2 === 0; q.sprite = i % 4 < 2 ? SP.puff : SP.puff2; q.at(x, y, z).burst(2, hot ? 7 : 9, true); q.vx += vx; q.vz += vz; q.add = hot ? 0.3 : 0; q.alpha = hot ? 0.95 : 0.75; q.life = hot ? rr(0.35, 0.6) : rr(0.8, 1.5); q.delay = hot ? 0 : 0.05; q.size(0.3, hot ? 1 : rr(0.9, 1.5)); if (hot) q.col([2, 1.1, 0.25], 1, SPARK2, 0.9); else q.col([0.3, 0.27, 0.28], 1, [0.08, 0.08, 0.1], 1); q.spin = rr(-1, 1); q.emit(); }
    this.sparks(x, y, z, 0, 0.6, 0, 46, 15, SPARK, SPARK2, 0.07);
    for (let i = this.cnt(15) + 6; i--;) {
      const kind = i < 4 ? SD.wheel : i % 3 === 0 ? SD.block : SD.plate; sd.def(kind); const a = rnd() * TAU, s = rr(3, 9);
      sd.at(x, y + 0.1, z).vel(Math.cos(a) * s + vx, rr(4, 10.5), Math.sin(a) * s + vz); sd.grav = 13; sd.bounce = kind === SD.wheel ? 0.62 : 0.42; sd.spin = 12; sd.life = rr(1.5, 2.4);
      if (kind === SD.wheel) { sd.size(0.155).col([0.05, 0.05, 0.06]); } else { const b = rr(0.11, 0.24); sd.size(b, b * rr(0.7, 1), b * rr(0.7, 1.2)).col(i % 4 === 1 ? [0.55, 0.57, 0.62] : team, 0.85); sd.glow = 0.8; } sd.emit();
    }
    for (let i = this.cnt(7); i--;) { const a = rnd() * TAU, s = rr(5, 10), r = this.scratch, X = Math.cos(a) * s + vx, Y = rr(5, 10), Z = Math.sin(a) * s + vz; r.end(); r.style = RB.flame; r.width = 0.13; r.life = 0.4; r.alpha = 0.95; r.add = 0.35; r.col([1.6, 0.6, 0.08]); r.fromZero = true; for (let j = 0; j <= 10; j++) { const t = j * 0.07, h = y + Y * t - 6.5 * t * t; if (h < 0.05) break; this.rb.to(r, x + X * t, h, z + Z * t, this.time + t); } }
  }
  private scratch = new Ribbon();

  goal(explosion: string, team: Team, x: number, y: number, z: number) { this.stage.k = this.k * (access.calm ? 0.45 : 1); explode(this.stage, explosion, team, -x * S, z * S, -y * S); }

  /** Winners' celebration: a long fall of confetti in front of the camera, with two bursts from the sides. */
  confetti(team: Team) {
    const q = this.gq.def(), l = this.look, len = Math.hypot(l.x, l.z) || 1, fx = l.x / len, fz = l.z / len, cx = this.cam.x + fx * 9, cz = this.cam.z + fz * 9, team1 = TEAM_RGB[team], hot = TEAM_HOT[team];
    q.mode = 1; q.grow = 1; q.out = 0.9;
    for (let i = this.cnt(900); i--;) {
      const f = rr(-7, 15), s = rr(-15, 15); q.sprite = i % 11 === 0 ? SP.star : SP.card; q.at(cx + fx * f - fz * s, this.cam.y + rr(5, 9), cz + fz * f + fx * s).vel(rr(-0.6, 0.6), -rr(1.7, 3.2), rr(-0.6, 0.6)); q.turb = rr(0.3, 1.1); q.drag = 0; q.grav = 0;
      q.life = rr(3.6, 5.5); q.delay = rnd() * 5; q.spin = rr(3, 9); q.size(rr(0.07, 0.14)); const c = i % 5 === 0 ? WHITE : i % 5 === 1 ? pick(PARTY) : i & 1 ? team1 : hot; q.col(c, c === WHITE ? 0.9 : 1); q.emit();
    }
    for (const s of [-1, 1]) for (let i = this.cnt(110); i--;) {
      const v = rr(8, 17); q.sprite = SP.card; q.at(cx - fz * s * 9, Math.max(0.5, this.cam.y - 2.5), cz + fx * s * 9).vel((fz * s * 0.55 + rr(-0.2, 0.2)) * v, v * rr(0.7, 1), (-fx * s * 0.55 + rr(-0.2, 0.2)) * v); q.drag = 1.3; q.grav = -5; q.turb = 0.5; q.life = rr(2, 3.4); q.delay = (i % 3) * 0.9 + rnd() * 0.1; q.spin = 9; q.size(rr(0.07, 0.14)); q.col(i & 1 ? team1 : pick(PARTY)); q.emit();
    }
  }
}
