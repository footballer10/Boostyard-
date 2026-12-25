import type { SimEvent, World } from '../sim/world';
import { blend, capture, snapSize } from './snapshot';
import type { CarInfo, Frame, ArenaId } from './types';
// Records a match at 60 pictures a second for goal replays, the replay viewer and saved highlights.
export const REC_HZ = 60;
export interface RecEvent { t: number; e: SimEvent }
export interface Clip { v: 1; name: string; when: number; arena: ArenaId; mode: string; cars: CarInfo[]; pads: number; size: number; data: Float32Array; events: RecEvent[]; start: number; ballRadius: number }
const CHUNK = REC_HZ * 10;
export class Recorder {
  private chunks: Float32Array[] = [];
  count = 0; events: RecEvent[] = [];
  private size: number;
  constructor(private cars: number, private pads: number, private maxSeconds = 1500) { this.size = snapSize(cars, pads); }
  add(w: World, t: number) {
    if (this.count >= this.maxSeconds * REC_HZ) return;
    const c = Math.floor(this.count / CHUNK), k = this.count % CHUNK;
    if (!this.chunks[c]) this.chunks[c] = new Float32Array(CHUNK * this.size);
    capture(w, t, this.chunks[c], k * this.size); this.count++;
  }
  clear() { this.count = 0; this.events = []; }
  event(e: SimEvent) { this.events.push({ t: this.count / REC_HZ, e }); }
  get length() { return this.count / REC_HZ; }
  // Picture at a time in seconds since the recording began.
  at(sec: number, out: Frame): Frame {
    const f = Math.max(0, Math.min(this.count - 1.001, sec * REC_HZ)), i = Math.floor(f), j = Math.min(this.count - 1, i + 1);
    const A = this.chunks[Math.floor(i / CHUNK)], B = this.chunks[Math.floor(j / CHUNK)];
    blend(A, B, f - i, out, (i % CHUNK) * this.size, (j % CHUNK) * this.size);
    out.t = sec; return out;
  }
  clip(from: number, to: number, meta: { name: string; arena: ArenaId; mode: string; cars: CarInfo[]; ballRadius: number }): Clip {
    const a = Math.max(0, Math.floor(from * REC_HZ)), b = Math.min(this.count, Math.ceil(to * REC_HZ)), data = new Float32Array((b - a) * this.size);
    for (let i = a; i < b; i++) { const k = (i % CHUNK) * this.size; data.set(this.chunks[Math.floor(i / CHUNK)].subarray(k, k + this.size), (i - a) * this.size); }
    return { v: 1, ...meta, when: Date.now(), pads: this.pads, size: this.size, data, start: a / REC_HZ, events: this.events.filter((e) => e.t >= from && e.t <= to).map((e) => ({ t: e.t - a / REC_HZ, e: e.e })) };
  }
  static from(c: Clip): Recorder {
    const r = new Recorder(c.cars.length, c.pads); r.count = c.data.length / c.size; r.events = c.events;
    for (let i = 0; i * CHUNK < r.count; i++) { const q = new Float32Array(CHUNK * c.size); q.set(c.data.subarray(i * CHUNK * c.size, (i + 1) * CHUNK * c.size)); r.chunks.push(q); }
    return r;
  }
}
