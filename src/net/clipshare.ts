import type { Clip } from '../game/recorder';
import { BALL_N, CAR_N } from '../game/snapshot';
// Packs a replay clip small enough for a link: 30 pictures a second, whole numbers, only the changes, then compressed.
const LEAD = 1 + BALL_N;
function scales(size: number, cars: number): Float32Array {
  const s = new Float32Array(size).fill(1), pose = (o: number) => { for (let i = 0; i < 3; i++) s[o + i] = 4; for (let i = 3; i < 7; i++) s[o + i] = 16000; for (let i = 7; i < 10; i++) s[o + i] = 2; };
  s[0] = 60; pose(1);
  for (let c = 0; c < cars; c++) { const o = LEAD + c * CAR_N; pose(o); s[o + 10] = 20; s[o + 11] = 5000; for (let i = 12; i < 16; i++) s[o + i] = 50; for (let i = 17; i < 20; i++) s[o + i] = 500; s[o + 20] = 100; }
  for (let i = LEAD + cars * CAR_N; i < size; i++) s[i] = 20;
  return s;
}
const pipe = async (a: Uint8Array, t: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([a as BlobPart]).stream().pipeThrough(t as ReadableWritablePair)).arrayBuffer());
export async function packClip(c: Clip): Promise<Uint8Array> {
  const n = Math.floor((c.data.length / c.size + 1) / 2), S = scales(c.size, c.cars.length), q = new Int16Array(n * c.size);
  for (let k = 0; k < c.size; k++) { let last = 0; for (let f = 0; f < n; f++) { const v = Math.max(-32768, Math.min(32767, Math.round((c.data[f * 2 * c.size + k] - (k === 0 ? c.data[0] : 0)) * S[k]))); q[k * n + f] = v - last; last = v; } }
  const head = new TextEncoder().encode(JSON.stringify({ v: 1, name: c.name.slice(0, 40), when: c.when, arena: c.arena, mode: c.mode, cars: c.cars.map((x) => ({ ...x, me: false })), pads: c.pads, size: c.size, start: c.start, ballRadius: c.ballRadius, n, events: c.events }));
  const raw = new Uint8Array(4 + head.length + q.byteLength); new DataView(raw.buffer).setUint32(0, head.length, true); raw.set(head, 4); raw.set(new Uint8Array(q.buffer), 4 + head.length);
  const z = await pipe(raw, new CompressionStream('deflate')), out = new Uint8Array(3 + z.length); out.set([66, 89, 67]); out.set(z, 3); return out;
}
export async function unpackClip(a: Uint8Array): Promise<Clip> {
  if (a[0] !== 66 || a[1] !== 89 || a[2] !== 67) throw new Error('not a clip');
  const raw = await pipe(a.slice(3), new DecompressionStream('deflate')), L = new DataView(raw.buffer).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + L))), q = new Int16Array(raw.slice(4 + L).buffer), { n, size } = h;
  if (!(n > 1 && n < 3000) || size !== LEAD + h.cars.length * CAR_N + h.pads || h.cars.length > 6 || q.length !== n * size) throw new Error('damaged clip');
  const S = scales(size, h.cars.length), data = new Float32Array((n * 2 - 1) * size);
  for (let k = 0; k < size; k++) { let v = 0, before = 0; for (let f = 0; f < n; f++) { v = ((v + q[k * n + f]) << 16) >> 16; const x = v / S[k]; data[f * 2 * size + k] = x; if (f > 0) data[(f * 2 - 1) * size + k] = Math.abs(x - before) > 200 ? x : (x + before) / 2; before = x; } }
  return { v: 1, name: String(h.name).slice(0, 40), when: Number(h.when) || Date.now(), arena: h.arena, mode: h.mode, cars: h.cars.map((c: Clip['cars'][number], i: number) => ({ ...c, id: Number(c.id) || i, name: String(c.name).slice(0, 24), me: false })), pads: h.pads, size, start: h.start, ballRadius: h.ballRadius, data, events: Array.isArray(h.events) ? h.events : [] };
}
export async function shareClip(c: Clip, key = 'clip'): Promise<string> {
  const r = await fetch('api/clip', { method: 'POST', body: (await packClip(c)) as BodyInit, signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error('share');
  return `${location.origin}${location.pathname}?${key}=${((await r.json()) as { id: string }).id}`;
}
export async function loadShared(id: string): Promise<Clip> { const r = await fetch(`api/clip?id=${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error('gone'); return unpackClip(new Uint8Array(await r.arrayBuffer())); }
