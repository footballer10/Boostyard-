import type { Match, MatchEvent } from '../game/match';
import { COUNTDOWN } from '../game/match';
import type { NetLink } from '../game/session';
import type { Frame } from '../game/types';
import type { Controls } from '../sim/car';
import { noControls } from '../sim/car';
import { DT } from '../sim/constants';
import { getControls, pack, peek, putControls, quantize, unpack } from './state';

// Online match. The host runs the real match. Everyone else runs the whole match too, slightly ahead of the host, so
// their own car answers at once; each host picture is loaded and the last few steps are replayed with their own keys.
export interface Wire { send(o: unknown): void; raw(b: Uint8Array): void; relay: boolean }
export interface Guest { slot: number; wire: Wire | null; inputs: Map<number, Controls>; last: number; ping: number; gone: number; skip: boolean }
const HISTORY = 240, LEAD = 4;
export class NetPlay implements NetLink {
  ping = 0; pings: number[] = []; closed = false; replaySkip = false; rate = 1; dirty = false; onCall: NetLink['onCall'] = null; onOver: (() => void) | null = null;
  guests = new Map<string, Guest>(); hostWire: Wire | null = null; tick = 0; corrections = { n: 0, sum: 0, max: 0 };
  private mine: Controls[] = []; private snap: ArrayBuffer | null = null; private margin = LEAD; private started = false; private queue: { e: MatchEvent[]; goal?: unknown; stats?: number[][] }[] = []; private off: number[][] = []; private lastSnap = 0; private botSlots: Set<number>; private idleT = 0;
  constructor(public host: boolean, public me: number, slots: { bot: boolean }[]) { this.botSlots = new Set(slots.map((s, i) => (s.bot ? i : -1)).filter((i) => i >= 0)); this.off = Array.from({ length: slots.length + 1 }, () => [0, 0, 0]); }
  owns(i: number) { return this.host && this.botSlots.has(i); }
  setBot(i: number, on: boolean) { if (on) this.botSlots.add(i); else this.botSlots.delete(i); }
  addGuest(id: string, slot: number, wire: Wire) { this.guests.set(id, { slot, wire, inputs: new Map(), last: 0, ping: 0, gone: 0, skip: false }); this.setBot(slot, false); }
  call(c: number) { const m = { k: 'call', car: this.me, c }; if (this.host) this.all(m); else this.hostWire?.send(m); }
  voteSkip() { if (this.host) this.replaySkip = [...this.guests.values()].every((g) => !g.wire || g.skip); else this.hostWire?.send({ k: 'skip' }); }
  private all(m: unknown, not?: string) { for (const [id, g] of this.guests) if (id !== not) g.wire?.send(m); }

  // messages
  fromGuest(id: string, m: { k: string; car: number; c: number; t: number }) {
    const g = this.guests.get(id); if (!g) return;
    if (m.k === 'call') { this.onCall?.(g.slot, m.c); this.all({ k: 'call', car: g.slot, c: m.c }, id); } else if (m.k === 'skip') g.skip = true; else if (m.k === 'pi') g.wire?.send({ k: 'po', t: m.t }); else if (m.k === 'pg') { g.ping = m.t; this.pings[g.slot] = m.t; }
  }
  rawFromGuest(id: string, a: ArrayBuffer) {
    const g = this.guests.get(id), D = new DataView(a); if (!g || D.getUint8(0) !== 1) return;
    const t = D.getUint32(1, true), n = D.getUint8(5);
    for (let i = 0; i < n && 12 + i * 6 <= a.byteLength; i++) { const k = t - i; if (k > this.tick - 2 && !g.inputs.has(k)) g.inputs.set(k, getControls(D, 6 + i * 6, noControls())); }
    if (t > g.last) g.last = t; if (g.inputs.size > 400) for (const k of g.inputs.keys()) if (k < this.tick) g.inputs.delete(k);
  }
  fromHost(m: { k: string; car: number; c: number; t: number; e: MatchEvent[]; goal?: unknown; stats?: number[][]; pings?: number[] }) {
    if (m.k === 'call') this.onCall?.(m.car, m.c); else if (m.k === 'ev') this.queue.push(m); else if (m.k === 'po') { this.ping = Math.round(performance.now() - m.t); this.hostWire?.send({ k: 'pg', t: this.ping }); } else if (m.k === 'pings') this.pings = m.pings || [];
  }
  rawFromHost(a: ArrayBuffer) { if (new DataView(a).getUint8(0) !== 2) return; const t = peek(a).tick; if (!this.snap || t >= peek(this.snap).tick || t < peek(this.snap).tick - 600) { this.snap = a; this.lastSnap = performance.now(); } }
  get hostPhase() { return this.snap ? peek(this.snap).phase : null; }
  get silentFor() { return this.lastSnap ? performance.now() - this.lastSnap : 0; }

  before(m: Match, me: number) {
    this.tick++; const w = m.world;
    if (me >= 0) quantize(w.cars[me].controls);
    if (this.host) {
      for (const g of this.guests.values()) {
        if (!g.wire) continue; const q = g.inputs.get(this.tick), c = w.cars[g.slot];
        if (q) { Object.assign(c.controls, q); g.inputs.delete(this.tick); } else if (this.tick - g.last > 60) Object.assign(c.controls, noControls());
      }
      return;
    }
    if (this.snap) this.reconcile(m, me);
    if (me < 0) return;
    const c = w.cars[me].controls; this.mine[this.tick % HISTORY] = { ...c };
    if (this.tick % 2 === 0 && this.hostWire) {
      const n = Math.min(14, this.tick), D = new DataView(new ArrayBuffer(6 + n * 6)); D.setUint8(0, 1); D.setUint32(1, this.tick, true); D.setUint8(5, n);
      for (let i = 0; i < n; i++) putControls(D, 6 + i * 6, this.mine[(this.tick - i) % HISTORY] || c); this.hostWire.raw(new Uint8Array(D.buffer));
    }
    if (this.tick % 120 === 0) this.hostWire?.send({ k: 'pi', t: performance.now() });
  }
  private reconcile(m: Match, me: number) {
    const a = this.snap!, p = peek(a); this.snap = null; const w = m.world, phase0 = m.phase;
    const keep = me >= 0 ? { ...w.cars[me].controls } : null, old = [w.ball, ...w.cars].map((b) => [b.px, b.py, b.pz]);
    this.margin += (p.margin - this.margin) * 0.15;
    let to = this.tick - 1;
    if (!this.started || to - p.tick > 110 || to < p.tick) { to = p.tick + LEAD + Math.round(Math.min(80, (this.ping / 1000) * 120)); this.tick = to + 1; this.margin = LEAD; this.started = true; }
    this.rate = 1 + Math.max(-0.05, Math.min(0.05, (LEAD + 1 - this.margin) * 0.006));
    unpack(a, m); const S = w.silent; w.silent = true;
    for (let t = p.tick + 1; t <= to; t++) {
      if (me >= 0) { const q = this.mine[t % HISTORY]; if (q) Object.assign(w.cars[me].controls, q); }
      if (m.phase === 'countdown') { m.phaseT += DT; if (m.phaseT >= COUNTDOWN) { m.phase = 'play'; m.phaseT = 0; } } else { w.step(); if (m.phase === 'play') m.time += DT; m.phaseT += DT; }
    }
    w.silent = S; if (keep) Object.assign(w.cars[me].controls, keep);
    [w.ball, ...w.cars].forEach((b, i) => {
      const f = this.off[i], dx = old[i][0] - b.px, dy = old[i][1] - b.py, dz = old[i][2] - b.pz, d = Math.hypot(dx, dy, dz);
      if (phase0 === 'play' && m.phase === 'play') { this.corrections.n++; this.corrections.sum += d; this.corrections.max = Math.max(this.corrections.max, d); }
      if (d > 700 || phase0 !== m.phase) f[0] = f[1] = f[2] = 0; else { f[0] += dx; f[1] += dy; f[2] += dz; }
    });
    this.dirty = true;
  }
  after(m: Match) {
    if (this.host) {
      if (m.out.length || m.world.events.some((e) => e.type === 'goal')) { const keep = m.out.filter((e) => e.type !== 'count' && e.type !== 'kickoff'); if (keep.length || m.world.events.length) this.all({ k: 'ev', e: keep, goal: m.world.events.find((e) => e.type === 'goal'), stats: this.stats(m) }); }
      for (const g of this.guests.values()) if (g.wire && this.tick % (g.wire.relay ? 8 : 4) === 0) g.wire.raw(pack(m, this.tick, g.last - this.tick));
      if (m.points && this.tick % 240 === 120) this.all({ k: 'ev', e: [], stats: this.stats(m) });      // points come in all the time, not only with goals
      if (this.tick % 240 === 0) { this.pings[this.me] = 0; this.all({ k: 'pings', pings: this.pings }); }
      return;
    }
    for (const q of this.queue.splice(0)) this.take(m, q);
  }
  private take(m: Match, q: { e: MatchEvent[]; goal?: unknown; stats?: number[][] }) {
    q.stats?.forEach((s, i) => { const t = m.stats[i]; if (t) [t.goals, t.assists, t.saves, t.shots, t.score, t.demos, t.touches, t.ownGoals, t.pts, t.hard, t.wanted, t.carry, t.steals, t.demoed] = s; });
    if (q.goal) m.world.events.push(q.goal as never);
    for (const e of q.e) { if (e.type === 'goalScored') { e.goal.recTime = m.recNow(); m.goals.push(e.goal); m.phase = 'goal'; } if (e.type === 'over') { m.winner = e.winner; m.phase = 'over'; } m.out.push(e); }
  }
  private stats(m: Match) { return m.stats.map((s) => [s.goals, s.assists, s.saves, s.shots, s.score, s.demos, s.touches, s.ownGoals, s.pts, s.hard, s.wanted, s.carry, s.steals, s.demoed]); }
  // While a replay is on screen nothing is simulated; keep guests informed that we are still here.
  idle(m: Match, dt: number) { if (!this.host) return; this.idleT += dt; if (this.idleT > 0.2) { this.idleT = 0; for (const g of this.guests.values()) g.wire?.raw(pack(m, this.tick, 0)); } }
  endReplay() { this.replaySkip = false; for (const g of this.guests.values()) g.skip = false; this.queue = this.queue.filter((q) => q.e.some((e) => e.type === 'over' || e.type === 'overtime')); }
  smooth(f: Frame, dt: number) {
    const k = Math.exp(-11 * dt); const add = (p: { x: number; y: number; z: number }, v: number[]) => { p.x += v[0]; p.y += v[1]; p.z += v[2]; v[0] *= k; v[1] *= k; v[2] *= k; };
    if (this.host) return; add(f.ball, this.off[0]); f.cars.forEach((c, i) => add(c, this.off[i + 1]));
  }
  // The old host is gone and this computer takes over from its own copy of the match.
  promote(m: Match) { this.host = true; this.hostWire = null; this.rate = 1; m.remote = false; m.world.goalsOn = true; this.snap = null; for (const f of this.off) f[0] = f[1] = f[2] = 0; }
}
