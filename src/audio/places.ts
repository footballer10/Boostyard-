import type { ArenaId } from '../game/types';
import { synth } from './synth';

// What each arena sounds like: a quiet bed of its own (public/audio/amb, loaded only when that arena is played),
// how big and how muffled the crowd is, how much the building echoes, and the beat the crowd keeps when it chants.
interface Place { bed: number; crowd: number; cut: number; echo: number; time: number; damp: number; chant: number; gap: number; beat: number[]; drum: 'drum' | 'clap' | 'tin' }
export const PLACES: Record<ArenaId, Place> = {
  sunset: { bed: 0.15, crowd: 1, cut: 20000, echo: 0.14, time: 0.17, damp: 3200, chant: 1, gap: 28, beat: [0, 0.5, 1, 1.25, 1.5], drum: 'drum' },
  neon: { bed: 0.22, crowd: 1.1, cut: 20000, echo: 0.26, time: 0.13, damp: 4200, chant: 1.07, gap: 22, beat: [0, 0.25, 0.75, 1, 1.25, 1.75], drum: 'drum' },
  snow: { bed: 0.22, crowd: 0.78, cut: 7000, echo: 0.2, time: 0.31, damp: 2200, chant: 0.95, gap: 34, beat: [0, 0.6, 1.2, 1.4, 1.6], drum: 'tin' },
  canyon: { bed: 0.2, crowd: 0.86, cut: 14000, echo: 0.3, time: 0.37, damp: 2600, chant: 0.97, gap: 30, beat: [0, 0.4, 0.8, 1.6, 2], drum: 'clap' },
  orbital: { bed: 0.14, crowd: 0.9, cut: 9000, echo: 0.24, time: 0.09, damp: 5200, chant: 1.03, gap: 32, beat: [0, 0.5, 1, 1.5], drum: 'tin' },
  reef: { bed: 0.16, crowd: 0.92, cut: 3400, echo: 0.32, time: 0.21, damp: 1500, chant: 0.9, gap: 32, beat: [0, 0.7, 1.4, 1.75], drum: 'drum' },
  garden: { bed: 0.2, crowd: 0.74, cut: 16000, echo: 0.08, time: 0.25, damp: 2800, chant: 1.04, gap: 36, beat: [0, 0.35, 0.7, 1.4], drum: 'clap' },
  volcano: { bed: 0.1, crowd: 1.15, cut: 12000, echo: 0.3, time: 0.27, damp: 1900, chant: 0.92, gap: 20, beat: [0, 0.3, 0.9, 1.2, 1.8, 2.1], drum: 'drum' },
};
const DRUMS = { drum: [0.5, 150, 62, 0.13, 1, 0.35, 0.03, 900], clap: [0.22, 0, 0, 0, 0, 1, 0.035, 2600], tin: [0.4, 640, 610, 0.09, 0.7, 0.5, 0.05, 4200] };
const LOOP = 14.5;

export class PlaceSound {
  readonly input: GainNode;
  private lp: BiquadFilterNode; private send: GainNode; private a: DelayNode; private b: DelayNode; private damp: BiquadFilterNode; private bed: GainNode;
  private src: AudioBufferSourceNode[] = []; private bufs = new Map<ArenaId, AudioBuffer>(); private drums = new Map<string, AudioBuffer>(); private id: ArenaId | null = null; private on = false;
  // The crowd goes through input -> softening -> out, plus two crossed echoes that stand in for the building.
  constructor(private c: AudioContext, out: AudioNode, private base: string) {
    const g = (v: number) => { const x = c.createGain(); x.gain.value = v; return x; }, pan = (v: number) => { const x = c.createGain(); if (!c.createStereoPanner) return x; const p = c.createStereoPanner(); p.pan.value = v; return p; };
    this.input = g(1); this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 0.4; this.lp.frequency.value = 20000; this.input.connect(this.lp).connect(out);
    this.send = g(0); this.a = c.createDelay(1); this.b = c.createDelay(1); this.damp = c.createBiquadFilter(); this.damp.type = 'lowpass'; const fa = g(0.5), fb = g(0.5);
    this.lp.connect(this.send).connect(this.damp).connect(this.a); this.a.connect(fa).connect(this.b); this.b.connect(fb).connect(this.damp); this.a.connect(pan(-0.7)).connect(out); this.b.connect(pan(0.7)).connect(out);
    this.bed = g(0); this.bed.connect(out);
  }
  get place() { return PLACES[this.id ?? 'sunset']; }
  start(id: ArenaId) {
    if (this.id !== id || !this.on) this.stop(0.05); this.id = id; this.on = true; const p = this.place, t = this.c.currentTime;
    this.input.gain.setTargetAtTime(p.crowd, t, 0.05); this.lp.frequency.setTargetAtTime(p.cut, t, 0.05); this.send.gain.setTargetAtTime(p.echo, t, 0.05); this.damp.frequency.value = p.damp; this.a.delayTime.value = p.time; this.b.delayTime.value = p.time * 1.31;
    void this.load(id).then((b) => { if (b && this.on && this.id === id && !this.src.length) this.play(b, p.bed); });
  }
  private async load(id: ArenaId): Promise<AudioBuffer | null> {
    const have = this.bufs.get(id); if (have) return have;
    try { const r = await fetch(`${this.base}audio/amb/${id}.mp3`); if (!r.ok || /html/.test(r.headers.get('content-type') || '')) return null; const d = await r.arrayBuffer(); const b = await new Promise<AudioBuffer | null>((ok) => { this.c.decodeAudioData(d, ok, () => ok(null))?.catch?.(() => ok(null)); }); if (b) { this.bufs.clear(); this.bufs.set(id, b); } return b; } catch { return null; }
  }
  // The same recording twice, half a loop apart, left and right: wide, and it never sounds like a loop.
  private play(b: AudioBuffer, level: number) {
    const c = this.c, L = Math.min(LOOP, b.duration), from = Math.max(0, Math.min(0.06, (b.duration - L) / 2)), at = Math.random() * L;
    for (const k of [0, 1]) { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = from; s.loopEnd = from + L; if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = k ? 0.75 : -0.75; s.connect(p).connect(this.bed); s.onended = () => { s.disconnect(); p.disconnect(); }; } else { s.connect(this.bed); s.onended = () => s.disconnect(); } s.start(0, from + ((at + (k * L) / 2) % L)); this.src.push(s); }
    const g = this.bed.gain, t = c.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(0, t); g.linearRampToValueAtTime(level, t + 1.5);
  }
  // Hands and drums under a chant, twice through the arena's own rhythm.
  rhythm(rate: number) {
    const c = this.c, p = this.place; let b = this.drums.get(p.drum); if (!b) { b = synth(c, { g: 1, f: DRUMS[p.drum] }); this.drums.set(p.drum, b); }
    const bar = Math.ceil(p.beat[p.beat.length - 1] + 0.5); for (let r = 0; r < 2; r++) for (const [i, x] of p.beat.entries()) { const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = 0.96 + Math.random() * 0.08; g.gain.value = i ? 0.10 : 0.14; s.connect(g).connect(this.input); s.onended = () => { s.disconnect(); g.disconnect(); }; s.start(c.currentTime + 0.15 + (x + r * bar) / rate); }
  }
  stop(fade = 0.5) { this.on = false; const t = this.c.currentTime, g = this.bed.gain; g.cancelScheduledValues(t); g.setTargetAtTime(0, t, fade / 5); for (const s of this.src) try { s.stop(t + fade); } catch { /* already over */ } this.src = []; }
}
