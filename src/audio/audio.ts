import { HORNS } from '../content/chatter';
import type { ArenaId, CarInfo, Frame, Team } from '../game/types';
import type { SimEvent } from '../sim/world';
import { BANK, type Sound, type SoundId } from './bank';
import { MusicPlayer, type TrackId } from './music';
import { PlaceSound } from './places';
import { synth } from './synth';

export interface Volumes { master: number; effects: number; engine: number; crowd: number; music: number; ui: number } // 0..1
export interface Listener { x: number; y: number; z: number; rx: number; ry: number; rz: number }
interface Clip { buf: AudioBuffer; at: number; g: number; loop?: number } // at = where the sound really starts (decoders may add silence)
interface Shot { gain?: number; rate?: number; pan?: number; delay?: number; bus?: Bus; keep?: boolean }
type Bus = 'effects' | 'engine' | 'crowd' | 'ui';
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const vary = (a: number) => 1 + (Math.random() * 2 - 1) * a;
const base = () => { try { return import.meta.env.BASE_URL || '/'; } catch { return '/'; } };

// A looping sound that only exists while it can be heard. Set it every frame; it starts and stops itself.
class Voice {
  private src: AudioBufferSourceNode | null = null; private out: GainNode | null = null; private lp: BiquadFilterNode | null = null; private pan: StereoPannerNode | null = null;
  private g = 0; private r = 1; private c = 0; private p = 0; private quiet = 0;
  constructor(private a: GameAudio, private id: SoundId, private bus: Bus, private filtered = false, private placed = false) {}
  get on() { return !!this.src; }
  set(gain: number, rate: number, dt: number, cut = 20000, pan = 0, tc = 0.03) {
    const ctx = this.a.ctx!, now = ctx.currentTime;
    if (gain < 0.003) { gain = 0; if (!this.src) return; this.quiet += dt; if (this.quiet > 0.4) { this.stop(); return; } } else this.quiet = 0;
    if (!this.src) { if (!this.start(rate, cut, pan)) return; }
    if (Math.abs(gain - this.g) > 0.004 * (1 + this.g) || (gain === 0 && this.g !== 0)) { this.out!.gain.setTargetAtTime(gain, now, tc); this.g = gain; }
    if (Math.abs(rate - this.r) > 0.0015) { this.src!.playbackRate.setTargetAtTime(rate, now, 0.025); this.r = rate; }
    if (this.lp && Math.abs(cut - this.c) > this.c * 0.02) { this.lp.frequency.setTargetAtTime(cut, now, 0.04); this.c = cut; }
    if (this.pan && Math.abs(pan - this.p) > 0.01) { this.pan.pan.setTargetAtTime(pan, now, 0.04); this.p = pan; }
  }
  private start(rate: number, cut: number, pan: number): boolean {
    const c = this.a.clips.get(this.id), ctx = this.a.ctx!; if (!c) return false;
    const s = (this.src = ctx.createBufferSource()); s.buffer = c.buf; s.loop = true;
    const len = c.buf.duration, L = c.loop && c.loop < len ? c.loop : len, from = c.loop && c.loop < len ? Math.min(0.06, (len - L) / 2) : 0;
    s.loopStart = from; s.loopEnd = from + L; s.playbackRate.value = this.r = rate;
    let n: AudioNode = s;
    if (this.filtered) { this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 0.5; this.lp.frequency.value = this.c = cut; n = n.connect(this.lp); }
    this.out = ctx.createGain(); this.out.gain.value = 0; this.g = 0; n = n.connect(this.out);
    if (this.placed && ctx.createStereoPanner) { this.pan = ctx.createStereoPanner(); this.pan.pan.value = this.p = pan; n = n.connect(this.pan); }
    n.connect(this.a.bus[this.bus]!); s.start(0, from + Math.random() * L * 0.98); return true;
  }
  stop(fade = 0) {
    const s = this.src, nodes = [this.src, this.lp, this.out, this.pan]; if (!s) return;
    const off = () => { for (const n of nodes) n?.disconnect(); };
    try { if (fade) { const g = this.out!.gain, t = this.a.ctx!.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(0, t, fade / 5); s.onended = off; s.stop(t + fade); } else { s.stop(); off(); } } catch { off(); }
    this.src = this.out = this.lp = this.pan = null; this.g = 0; this.quiet = 0;
  }
}

// Engine character per car body: pitch, brightness, how much electric whine, how loud the exhaust is.
const BODIES: Record<string, [number, number, number, number]> = {
  kicker: [1.06, 1.05, 0.5, 1], brawler: [0.84, 0.9, 0.25, 1.1], dunebug: [0.97, 1.25, 0.2, 1.05], talon: [1.14, 1.15, 0.8, 0.95], comet: [0.92, 1.1, 0.3, 1.05], bulwark: [0.8, 0.8, 0.4, 1.1], lumen: [1.1, 0.75, 1.7, 0.6], nimbus: [0.88, 0.85, 1.5, 0.75],
};
function character(body: string): [number, number, number, number] {
  if (BODIES[body]) return BODIES[body]; let h = 7; for (let i = 0; i < body.length; i++) h = (h * 31 + body.charCodeAt(i)) >>> 0;
  return [0.86 + (h % 29) / 100, 0.85 + ((h >> 5) % 35) / 100, 0.2 + ((h >> 10) % 80) / 100, 1];
}
// How each boost trail bends the rocket sound: [pitch, brightness, throb a second, throb depth]. Small steps, so it is always clearly a boost.
const TONES: Record<string, [number, number, number, number]> = {
  comet: [1.08, 1.35, 0, 0], snow: [1.12, 0.75, 0, 0], bubbles: [1.16, 0.6, 9, 0.35], petals: [1.05, 0.7, 2.5, 0.15], pixels: [0.94, 1.5, 14, 0.5], hearts: [1.04, 0.85, 2.2, 0.3], confetti: [1.14, 1.3, 7, 0.25], halo: [0.88, 0.65, 5, 0.4], notes: [1.1, 1.05, 4, 0.4], ink: [0.84, 0.55, 3, 0.2],
  plasma: [1.18, 1.5, 11, 0.2], toxic: [0.86, 0.8, 6, 0.35], hologram: [1.2, 1.2, 8, 0.3], stardust: [1.15, 1.4, 3, 0.15], ribbon: [1.08, 1.15, 1.5, 0.2], lava: [0.8, 0.7, 4, 0.2], lightning: [1.02, 1.7, 13, 0.45], spirit: [0.9, 0.6, 1.2, 0.35], jackpot: [1.06, 1.5, 10, 0.3],
};
const PLAIN: [number, number, number, number] = [1, 1, 0, 0];
const GEARS = [0, 480, 980, 1500, 2400];
class CarSound {
  rpm = 0; load = 0; speed = 0; gear = 0; shift = 0; boosting = false; boostFor = 0; sonic = false; slide = 0; near = 0; vol = 0; pan = 0; dop = 1; kind = character(''); tone = PLAIN;
  // Works out engine revs from speed: rises through each gear, drops at the change. Free revs in the air.
  step(speed: number, ground: boolean, boosting: boolean, dt: number) {
    const acc = dt > 0 ? (speed - this.speed) / dt : 0; this.speed = speed;
    let g = this.gear; if (speed > GEARS[g + 1] && g < 3) g++; else if (g > 0 && speed < GEARS[g] - 90) g--;
    if (g !== this.gear) { if (g > this.gear) this.shift = 0.13; this.gear = g; } this.shift = Math.max(0, this.shift - dt);
    const f = clamp((speed - GEARS[g]) / (GEARS[g + 1] - GEARS[g])), lo = g ? 0.36 + g * 0.06 : 0.06; let want = lo + (0.74 + g * 0.08 - lo) * f;
    if (!ground) want = Math.max(want * 0.85, boosting ? 0.95 : 0.4);
    this.rpm += (want - this.rpm) * Math.min(1, dt * (want > this.rpm ? 14 : 9));
    const l = boosting ? 1 : clamp(0.3 + acc / 1500, 0.05, 0.9); this.load += (l - this.load) * Math.min(1, dt * 8);
  }
}

const OVERLAY: Record<string, SoundId> = { confetti: 'ex_pop', bubbles: 'ex_pop', paint: 'ex_pop', sakura: 'ex_pop', fireworks: 'ex_fireworks', crystal: 'ex_glass', neon: 'ex_zap', disco: 'ex_zap', lightning: 'ex_zap', lava: 'ex_fire', meteor: 'ex_fire', phoenix: 'ex_fire', tornado: 'ex_wind', blackhole: 'ex_wind' };
const UI_GAIN: Record<string, number> = { move: 0.3, select: 0.45, back: 0.4, error: 0.45, buy: 0.55, unlock: 0.65, levelup: 0.7, medal: 0.6, chat: 0.35 };

export class GameAudio {
  ctx: AudioContext | null = null;
  clips = new Map<SoundId, Clip>();
  bus: Partial<Record<Bus, AudioNode>> = {};
  private gains: Partial<Record<Bus | 'master' | 'music' | 'world', GainNode>> = {};
  private slow: BiquadFilterNode | null = null;
  private bytes = new Map<SoundId, Promise<ArrayBuffer | null>>();
  private vol: Volumes = { master: 0.8, effects: 0.9, engine: 0.6, crowd: 0.7, music: 0.55, ui: 0.7 };
  private player: MusicPlayer | null = null; private wanted: TrackId | null = null;
  private live = 0; private dead = false; private paused = false; private inMatch = false; private hidden = false;
  private cars: CarInfo[] = []; private state: CarSound[] = []; private idx = new Map<number, number>();
  private me = -1; private pose: Listener = { x: 0, y: 0, z: 0, rx: 1, ry: 0, rz: 0 }; private frame: Frame | null = null;
  private v: Record<'low' | 'high' | 'whine' | 'boost' | 'wind' | 'skid' | 'scrape' | 'bed' | 'hot', Voice> | null = null;
  private where: PlaceSound | null = null; private arena: ArenaId = 'sunset';
  private far: { eng: Voice; boost: Voice; car: number }[] = []; private pick = 0;
  private hype = 0; private tension = 0; private surge = 0; private drift = 0; private clock = 0; private chantAt = 20; private cheerAt = 0; private scrapeLvl = 0; private skidLvl = 0; private windLvl = 0;
  private lastTouch = new Map<number, number>(); private lastBounce = 0; private lastHit = 0; private cut = 20000;

  constructor() {
    if (typeof window === 'undefined') return;
    try {
      const ok = document.createElement('audio').canPlayType('audio/mpeg');
      if (ok) for (const id of Object.keys(BANK) as SoundId[]) this.bytes.set(id, fetch(`${base()}audio/sfx/${id}.mp3`).then((r) => (r.ok && !/html/.test(r.headers.get('content-type') || '') ? r.arrayBuffer() : null)).catch(() => null));
      document.addEventListener('visibilitychange', () => { this.hidden = document.hidden; this.awake(); });
    } catch { /* sound is never essential */ }
  }

  // ---------- setup
  unlock(): void {
    if (this.dead) return;
    try { if (!this.ctx) this.build(); this.awake(); } catch { this.dead = true; this.ctx = null; }
  }
  private awake() {
    const c = this.ctx; if (!c) return;
    if (this.hidden) { c.suspend().catch(() => {}); this.player?.hold(true); }
    else { if (c.state !== 'running') c.resume().catch(() => {}); this.player?.hold(false); }
  }
  private build() {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!AC) { this.dead = true; return; }
    const c = (this.ctx = new AC({ latencyHint: 'interactive' })), G = this.gains, gain = () => c.createGain();
    // buses -> master -> gentle glue compressor -> fast limiter -> soft clip, so nothing can ever crackle
    const master = (G.master = gain()), glue = c.createDynamicsCompressor(), lim = c.createDynamicsCompressor(), trim = gain(), clip = c.createWaveShaper();
    glue.threshold.value = -16; glue.knee.value = 12; glue.ratio.value = 3; glue.attack.value = 0.006; glue.release.value = 0.2;
    lim.threshold.value = -4; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.09; trim.gain.value = 0.85;
    const curve = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.75 ? a : 0.75 + 0.2 * Math.tanh((a - 0.75) / 0.2)); } clip.curve = curve;
    master.connect(glue).connect(trim).connect(lim).connect(clip).connect(c.destination);
    const world = (G.world = gain()); this.slow = c.createBiquadFilter(); this.slow.type = 'lowpass'; this.slow.Q.value = 0.4; this.slow.frequency.value = 20000; world.connect(this.slow).connect(master);
    for (const b of ['effects', 'engine', 'crowd'] as const) { const g = (G[b] = gain()); g.connect(world); this.bus[b] = g; }
    this.where = new PlaceSound(c, G.crowd!, base()); this.bus.crowd = this.where.input; if (this.inMatch) this.where.start(this.arena);
    const ui = (G.ui = gain()); ui.connect(master); this.bus.ui = ui; const music = (G.music = gain()); music.connect(master);
    this.player = new MusicPlayer(c, music, base()); this.applyVolumes(0);
    for (const id of Object.keys(BANK) as SoundId[]) this.load(id);
    this.v = { low: new Voice(this, 'eng_low', 'engine', true), high: new Voice(this, 'eng_high', 'engine', true), whine: new Voice(this, 'eng_whine', 'engine'), boost: new Voice(this, 'boost_loop', 'effects', true), wind: new Voice(this, 'wind_loop', 'effects'), skid: new Voice(this, 'skid_loop', 'effects'), scrape: new Voice(this, 'scrape_loop', 'effects'), bed: new Voice(this, 'crowd_bed', 'crowd'), hot: new Voice(this, 'crowd_hot', 'crowd') };
    this.far = [0, 1, 2].map(() => ({ eng: new Voice(this, 'eng_high', 'engine', true, true), boost: new Voice(this, 'boost_loop', 'effects', false, true), car: -1 }));
    if (this.wanted) this.player.play(this.wanted, 1.2);
  }
  private async load(id: SoundId) {
    const c = this.ctx!, s: Sound = BANK[id]; let buf: AudioBuffer | null = null; const b = await this.bytes.get(id);
    if (b) buf = await new Promise<AudioBuffer | null>((ok) => { try { const p = c.decodeAudioData(b, (x) => ok(x), () => ok(null)); p?.catch?.(() => ok(null)); } catch { ok(null); } });
    this.bytes.delete(id); const real = !!buf;
    try { buf ||= synth(c, s); } catch { return; }
    let at = 0; if (!s.loop) { const d = buf.getChannelData(0), m = Math.min(d.length, buf.sampleRate * 0.08); while (at < m && Math.abs(d[at]) < 0.004) at++; at = at >= m ? 0 : Math.max(0, at - 24) / buf.sampleRate; }
    this.clips.set(id, { buf, at, g: s.g, loop: real ? s.loop : undefined });
  }
  setVolumes(v: Volumes): void { this.vol = { ...this.vol, ...v }; this.applyVolumes(0.05); }
  private applyVolumes(tc: number) {
    const c = this.ctx, G = this.gains; if (!c) return; const v = this.vol, sq = (x: number) => clamp(x) ** 1.6; // slider feels even to the ear
    const put = (g: GainNode | undefined, x: number) => { if (!g) return; if (tc) g.gain.setTargetAtTime(x, c.currentTime, tc); else g.gain.value = x; };
    put(G.master, sq(v.master)); put(G.effects, sq(v.effects)); put(G.engine, sq(v.engine)); put(G.crowd, sq(v.crowd)); put(G.ui, sq(v.ui)); put(G.music, sq(v.music) * (this.paused ? 0.6 : 1)); put(G.world, this.paused ? 0 : 1);
  }
  setPaused(p: boolean): void { if (p === this.paused) return; this.paused = p; this.applyVolumes(0.06); }

  // ---------- one-shot sounds
  private shot(id: SoundId, o: Shot = {}): void {
    const c = this.ctx, k = this.clips.get(id); if (!c || !k || c.state !== 'running') return;
    const gain = (o.gain ?? 1) * k.g; if (gain < 0.006 || (this.live > 22 && !o.keep)) return;
    try {
      const s = c.createBufferSource(), g = c.createGain(), t = c.currentTime + (o.delay || 0); s.buffer = k.buf; s.playbackRate.value = clamp((o.rate ?? 1) * (o.bus === 'ui' ? 1 : 0.72 + 0.28 * this.scale), 0.3, 3); g.gain.value = gain;
      const out = this.bus[o.bus || 'effects']!; let p: StereoPannerNode | null = null; s.connect(g);
      if (o.pan && Math.abs(o.pan) > 0.04 && c.createStereoPanner) { p = c.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); g.connect(p).connect(out); } else g.connect(out);
      this.live++; s.onended = () => { this.live--; s.disconnect(); g.disconnect(); p?.disconnect(); }; s.start(t, k.at);
    } catch { /* never let a sound stop the game */ }
  }
  private scale = 1;
  private spot = { g: 1, pan: 0 };
  private place(x: number, y: number, z: number, near = 900) {
    const L = this.pose, dx = x - L.x, dy = y - L.y, dz = z - L.z, d = Math.hypot(dx, dy, dz) || 1, q = this.spot;
    q.g = 1 / (1 + Math.max(0, d - near * 0.6) / (near * 1.5)) ** 1.25; q.pan = clamp(((dx * L.rx + dy * L.ry + dz * L.rz) / d) * Math.min(1, d / 500) * 0.8, -0.8, 0.8); return q;
  }
  private atCar(id: number, me: boolean) {
    const p = this.frame?.cars[this.idx.get(id) ?? -1]; if (me || !p) { this.spot.g = me ? 1 : 0.4; this.spot.pan = 0; return this.spot; } return this.place(p.x, p.y, p.z);
  }

  // A character's own horn: a short tune on two reedy tones, from where the car is.
  honk([pattern, tone]: [number, number], x: number, y: number, z: number): void {
    const c = this.ctx, out = this.bus.effects, tune = HORNS[pattern % HORNS.length]; if (!c || !out || c.state !== 'running' || this.paused) return;
    try {
      const q = this.place(x, y, z, 1600), g = c.createGain(), low = c.createBiquadFilter(), pan = c.createStereoPanner?.(), t = c.currentTime + 0.02, end = Math.max(...tune.map((n) => n[0] + n[1])) + 0.1;
      g.gain.value = 0.13 * Math.max(0.35, q.g); low.type = 'lowpass'; low.frequency.value = 2300; low.Q.value = 1.2; low.connect(g); if (pan) { pan.pan.value = q.pan; g.connect(pan).connect(out); } else g.connect(out);
      for (const [at, len, up] of tune) for (const [type, cents, k] of [['sawtooth', -5, 0.6], ['square', 6, 0.35]] as const) {
        const o = c.createOscillator(), e = c.createGain(); o.type = type; o.frequency.value = 330 * 2 ** ((tone + up) / 12); o.detune.value = cents;
        e.gain.setValueAtTime(0, t + at); e.gain.linearRampToValueAtTime(k, t + at + 0.012); e.gain.setValueAtTime(k, t + at + len - 0.02); e.gain.linearRampToValueAtTime(0, t + at + len + 0.03); o.connect(e).connect(low); o.start(t + at); o.stop(t + at + len + 0.05);
      }
      setTimeout(() => { g.disconnect(); pan?.disconnect(); }, end * 1000 + 400);
    } catch { /* never let a sound stop the game */ }
  }

  // ---------- match
  startMatch(cars: CarInfo[], arena: ArenaId): void {
    this.silence(0.05); this.arena = arena; this.where?.start(arena); this.cars = cars; this.state = cars.map((c) => { const s = new CarSound(); s.kind = character(c.look?.body || ''); s.tone = TONES[c.look?.trail || ''] || PLAIN; return s; });
    this.idx.clear(); cars.forEach((c, i) => this.idx.set(c.id, i)); this.inMatch = true; this.hype = this.tension = this.surge = 0; this.clock = 0; this.chantAt = 12 + Math.random() * 15; this.lastTouch.clear(); this.frame = null; this.paused = false; this.lastHit = this.lastBounce = this.cheerAt = -9; this.applyVolumes(0.05);
  }
  stopMatch(): void { this.inMatch = false; this.paused = false; this.scale = 1; this.frame = null; this.silence(0.5); this.where?.stop(0.6); this.slow?.frequency.setTargetAtTime(20000, this.ctx!.currentTime, 0.05); this.cut = 20000; this.applyVolumes(0.05); }
  private silence(fade: number) { if (this.v) for (const k in this.v) this.v[k as 'low'].stop(fade); for (const f of this.far) { f.eng.stop(fade); f.boost.stop(fade); f.car = -1; } this.scrapeLvl = this.skidLvl = this.windLvl = 0; }

  update(frame: Frame, dt: number, listener: Listener, meIndex: number, timeScale: number): void {
    this.frame = frame; const L = this.pose; L.x = listener.x; L.y = listener.y; L.z = listener.z; L.rx = listener.rx; L.ry = listener.ry; L.rz = listener.rz; this.me = meIndex;
    const c = this.ctx, v = this.v; if (!c || !v || !this.inMatch || c.state !== 'running') return; dt = Math.min(dt, 0.1); this.clock += dt;
    const ts = (this.scale = clamp(timeScale, 0.1, 1)), slowRate = 0.6 + 0.4 * ts, cut = ts > 0.95 ? 20000 : 1400 + 9000 * ts * ts;
    if (Math.abs(cut - this.cut) > this.cut * 0.03) { this.slow!.frequency.setTargetAtTime(cut, c.currentTime, 0.08); this.cut = cut; }
    const wob = 1 + 0.005 * Math.sin(this.clock * 3.1) + 0.004 * Math.sin(this.clock * 7.7);
    for (let i = 0; i < frame.cars.length && i < this.state.length; i++) {
      const p = frame.cars[i], s = this.state[i], sp = Math.hypot(p.vx, p.vy, p.vz), mine = i === meIndex; s.step(sp, p.ground, p.boosting, dt * Math.max(ts, 0.3));
      if (!mine) { const q = this.place(p.x, p.y, p.z, 700); s.vol = p.demoed ? 0 : q.g; s.pan = q.pan; const dx = p.x - L.x, dy = p.y - L.y, dz = p.z - L.z, d = Math.hypot(dx, dy, dz) || 1; s.dop = 1 - clamp((((p.vx * dx + p.vy * dy + p.vz * dz) / d) * 1.7) / 34300, -0.13, 0.13); } else { s.vol = p.demoed ? 0 : 1; s.pan = 0; s.dop = 1; }
      const b = p.boosting && !p.demoed;
      if (b !== s.boosting) { s.boosting = b; if (b) this.shot('boost_start', { gain: (mine ? 0.5 : 0.3) * s.vol, rate: s.tone[0] * vary(0.04), pan: s.pan }); else if (s.boostFor > 0.12) this.shot('boost_end', { gain: (mine ? 0.42 : 0.2) * s.vol, rate: vary(0.05), pan: s.pan }); s.boostFor = 0; } if (b) s.boostFor += dt;
      if (p.supersonic !== s.sonic) { s.sonic = p.supersonic; if (p.supersonic && !p.demoed) this.shot('sonic', { gain: (mine ? 0.5 : 0.3) * s.vol, rate: vary(0.05), pan: s.pan }); }
    }
    const m = frame.cars[meIndex], s = this.state[meIndex];
    if (m && s) {
      const [pitch, bright, whine, loud] = s.kind, on = m.demoed ? 0 : 1, F = (56 + 118 * s.rpm) * pitch * wob * slowRate, x = clamp((F - 72) / 62), dip = s.shift > 0 ? 0.45 : 1, lvl = (0.17 + 0.17 * s.load + 0.07 * s.rpm) * loud * dip * on * (m.boosting ? 0.8 : 1), open = (650 + 2100 * s.rpm + 3600 * s.load) * bright;
      v.low.set(lvl * Math.cos(x * 1.5708), F / 62, dt, open); v.high.set(lvl * 0.85 * Math.sin(x * 1.5708), F / 150, dt, open);
      v.whine.set(0.035 * whine * on * clamp(s.speed / 900) * (0.4 + 0.6 * s.load), (0.75 + (s.speed / 2300) * 1.35) * slowRate, dt);
      const [tp, tb, tf, td] = s.tone, throb = 1 - td * (0.5 + 0.5 * Math.sin(this.clock * tf * 6.283)) + td * 0.5;
      v.boost.set(m.boosting ? 0.36 * on * throb : 0, tp * (0.94 + 0.12 * (s.speed / 2300) + Math.min(0.05, s.boostFor * 0.05)) * slowRate, dt, (2600 + 3800 * clamp(s.speed / 2000)) * tb, 0, m.boosting ? 0.02 : 0.05);
      this.windLvl += (((m.supersonic ? 0.3 : 0.13 * clamp((s.speed - 900) / 1400) ** 2) * on) - this.windLvl) * Math.min(1, dt * 5); v.wind.set(this.windLvl, (0.75 + 0.35 * clamp(s.speed / 2300)) * slowRate, dt);
      const grip = m.ground && m.sliding ? clamp((s.speed - 250) / 900) : 0; this.skidLvl += (grip - this.skidLvl) * Math.min(1, dt * (grip > this.skidLvl ? 16 : 10)); v.skid.set(this.skidLvl * 0.2 * on, (0.86 + 0.2 * clamp(s.speed / 1800)) * slowRate, dt);
    } else { v.low.set(0, 1, dt); v.high.set(0, 1, dt); v.whine.set(0, 1, dt); v.boost.set(0, 1, dt); v.wind.set(0, 1, dt); v.skid.set(0, 1, dt); }
    this.scrapeLvl *= Math.exp(-dt / 0.07); v.scrape.set(this.scrapeLvl * 0.26, 0.85 + 0.3 * this.scrapeLvl, dt);
    this.others(dt, meIndex, slowRate); this.stands(frame, dt);
  }
  // Only the three closest other cars get an engine; the rest would not be heard anyway.
  private others(dt: number, me: number, slow: number) {
    this.pick -= dt;
    if (this.pick <= 0) {
      this.pick = 0.2;
      for (let i = 0; i < this.state.length; i++) { const s = this.state[i]; s.near = i === me ? 0 : s.vol * (s.boosting ? 1.3 : 1); for (const f of this.far) if (f.car === i) s.near *= 1.25; }
      for (const f of this.far) { // drop a car that is no longer among the three closest
        if (f.car < 0) continue; let better = 0; const mine = this.state[f.car]?.near ?? 0; for (const s of this.state) if (s.near > mine) better++; if (better >= 3 || !mine) { f.eng.stop(0.12); f.boost.stop(0.12); f.car = -1; }
      }
      for (const f of this.far) if (f.car < 0) { let best = 0.03, k = -1; for (let i = 0; i < this.state.length; i++) { if (this.state[i].near <= best) continue; let used = false; for (const g of this.far) if (g.car === i) used = true; if (!used) { best = this.state[i].near; k = i; } } f.car = k; }
    }
    for (const f of this.far) {
      const s = this.state[f.car]; if (!s || f.car === me) { f.eng.set(0, 1, dt); f.boost.set(0, 1, dt); continue; }
      const F = (56 + 118 * s.rpm) * s.kind[0] * slow * s.dop; f.eng.set((0.16 + 0.12 * s.load) * s.kind[3] * s.vol * (s.shift > 0 ? 0.5 : 1), F / 150, dt, (500 + 4200 * s.vol * (0.4 + 0.6 * s.load)) * s.kind[1], s.pan);
      f.boost.set(s.boosting ? 0.24 * s.vol : 0, s.tone[0] * slow * s.dop, dt, 20000, s.pan);
    }
  }
  private stands(f: Frame, dt: number) {
    const b = f.ball; let t = this.hype;
    if (b.visible) { const y = Math.abs(b.y), to = b.y * b.vy > 0 ? Math.abs(b.vy) : 0; t = Math.max(t, clamp((y - 2300) / 2900) * (0.35 + 0.65 * clamp(to / 2200)) * (1 - 0.5 * clamp((Math.abs(b.x) - 1200) / 2600))); }
    this.tension += (t - this.tension) * Math.min(1, dt * (t > this.tension ? 3.2 : 0.7)); this.surge *= Math.exp(-dt / 1.6);
    this.drift += dt; const swell = 0.5 + 0.28 * Math.sin(this.drift * 0.23) + 0.22 * Math.sin(this.drift * 0.61 + 1), e = clamp(this.tension + this.surge * 0.5);
    this.v!.bed.set(0.15 + 0.06 * swell + 0.1 * e, 1 + 0.02 * e, dt, 20000, 0, 0.15); this.v!.hot.set(0.4 * e ** 1.5 + 0.02 * swell, 0.97 + 0.07 * e, dt, 20000, 0, 0.12);
    this.chantAt -= dt; if (this.chantAt <= 0) { if (e < 0.35 && this.scale > 0.9) this.crowd('chant'); this.chantAt = (this.where?.place.gap ?? 28) * (1 + Math.random()); }
  }

  event(e: SimEvent, meId: number): void {
    if (!this.ctx || this.paused) return; const now = this.ctx.currentTime;
    switch (e.type) {
      case 'touch': {
        const me = e.car === meId, k = clamp(e.speed / 3200), last = this.lastTouch.get(e.car) ?? -9; if (e.speed < 60 || (now - last < 0.07 && e.speed < 900)) return; this.lastTouch.set(e.car, now);
        const q = this.place(e.x, e.y, e.z, 1500), g = Math.max(q.g, me ? 0.8 : 0), pan = me ? q.pan * 0.5 : q.pan, r = vary(0.045) * (1.06 - 0.12 * k);
        if (k < 0.13) this.shot('hit_soft', { gain: g * (0.14 + 2.4 * k), rate: r * 1.05, pan });
        else if (k < 0.36) this.shot(Math.random() < 0.5 ? 'hit_mid1' : 'hit_mid2', { gain: g * (0.3 + 1.0 * k), rate: r, pan });
        else if (k < 0.7) this.shot(Math.random() < 0.5 ? 'hit_hard1' : 'hit_hard2', { gain: g * (0.42 + 0.55 * k), rate: r, pan, keep: true });
        else { this.shot('hit_smash', { gain: g * (0.72 + 0.28 * k), rate: r, pan, keep: true }); this.duck(0.35, 0.35); this.surge = Math.max(this.surge, 0.7); }
        this.lastHit = now; return;
      }
      case 'bounce': {
        if (e.speed < 130 || now - this.lastBounce < 0.05) return; this.lastBounce = now; const q = this.place(e.x, e.y, e.z, 1400), k = clamp(e.speed / 2600), soft = now - this.lastHit < 0.06 ? 0.5 : 1;
        this.shot('bounce', { gain: q.g * soft * (0.1 + 0.75 * k), rate: vary(0.05) * (1.1 - 0.2 * k), pan: q.pan }); if (Math.abs(e.nz) < 0.6 && k > 0.12) this.shot('wall', { gain: q.g * soft * 0.5 * k, rate: vary(0.06), pan: q.pan }); return;
      }
      case 'land': { const me = e.car === meId, q = this.atCar(e.car, me), k = clamp(e.speed / 1300); if (k < 0.08) return; this.shot(k > 0.55 ? 'land_hard' : 'land', { gain: q.g * (me ? 0.5 : 0.3) * (0.25 + 0.75 * k), rate: vary(0.06), pan: q.pan }); return; }
      case 'jump': case 'doubleJump': case 'dodge': { const me = e.car === meId, q = this.atCar(e.car, me); this.shot(e.type === 'jump' ? 'jump' : e.type === 'dodge' ? 'dodge' : 'jump2', { gain: q.g * (me ? 0.42 : 0.2), rate: vary(0.04), pan: q.pan }); return; }
      case 'flipReset': { const me = e.car === meId, q = this.atCar(e.car, me); this.shot('flipreset', { gain: q.g * (me ? 0.5 : 0.15), pan: q.pan }); return; }
      case 'bump': { const me = e.car === meId || e.other === meId, q = this.place(e.x, e.y, e.z), k = clamp(e.speed / 1800); if (e.speed < 80) return; this.shot(Math.random() < 0.5 ? 'bump1' : 'bump2', { gain: Math.max(q.g, me ? 0.8 : 0) * (0.15 + 0.6 * k), rate: vary(0.07) * (1.08 - 0.15 * k), pan: q.pan }); return; }
      case 'demo': { const me = e.car === meId || e.other === meId, q = this.place(e.x, e.y, e.z, 1500); this.shot('demo', { gain: Math.max(q.g, me ? 0.9 : 0.2) * 0.85, rate: vary(0.05), pan: q.pan, keep: true }); if (me) this.duck(0.5, 0.6); this.surge = 1; if (this.clock > this.cheerAt) this.shot('crowd_roar2', { gain: 0.22, rate: vary(0.04), bus: 'crowd' }); this.cheerAt = this.clock + 3; return; }
      case 'scrape': { const me = e.car === meId, q = me ? 1 : this.place(e.x, e.y, e.z).g * 0.6; this.scrapeLvl = Math.max(this.scrapeLvl, clamp((e.speed - 60) / 1100) * q); return; }
      case 'pad': { const me = e.car === meId, q = this.atCar(e.car, me); if (!me && q.g < 0.25) return; this.shot(e.big ? 'pad_big' : 'pad_small', { gain: q.g * (me ? (e.big ? 0.5 : 0.3) : 0.12), rate: e.big ? 1 : vary(0.03), pan: q.pan }); return; }
      case 'respawn': { const me = e.car === meId, q = this.atCar(e.car, me); this.shot('respawn', { gain: q.g * (me ? 0.5 : 0.18), pan: q.pan }); return; }
      case 'item': { const me = e.car === meId, q = this.place(e.x, e.y, e.z, 1600), g = me ? Math.max(q.g, 0.85) : q.g; this.shot(`it_${e.item}` as SoundId, { gain: g * 0.6, rate: vary(0.02), pan: q.pan, keep: true }); return; }
      case 'goal': return; // played by goal()
    }
  }
  goal(team: Team, mine: boolean, explosion: string): void {
    if (!this.ctx) return; const x = OVERLAY[explosion], tone = team === 1 ? 1.122 : 1; this.tension = this.surge = 1; this.cheerAt = this.clock + 6; this.chantAt = 25;
    this.shot('goal_boom', { gain: 0.95, keep: true }); if (x) this.shot(x, { gain: 0.6, delay: x === 'ex_fireworks' ? 0.35 : 0.05, keep: true });
    this.shot('horn', { gain: mine ? 0.42 : 0.3, rate: tone, delay: 0.22, keep: true });
    this.shot('crowd_roar1', { gain: mine ? 0.95 : 0.55, delay: 0.12, bus: 'crowd', keep: true }); if (!mine) this.shot('crowd_groan', { gain: 0.5, delay: 0.2, bus: 'crowd', keep: true }); this.duck(0.7, 2.2);
  }
  excite(v: number): void { this.hype = clamp(v) || 0; }
  crowd(kind: 'gasp' | 'cheer' | 'groan' | 'chant'): void {
    if (kind === 'cheer') { this.surge = Math.max(this.surge, 0.8); this.shot('crowd_roar2', { gain: 0.5, rate: vary(0.03), bus: 'crowd' }); }
    else if (kind === 'chant') { const k = this.where?.place.chant ?? 1; this.shot('crowd_chant', { gain: 0.4, rate: k, bus: 'crowd' }); if (this.ctx?.state === 'running') this.where?.rhythm(k); }
    else { if (kind === 'gasp') this.surge = Math.max(this.surge, 0.5); this.shot(kind === 'gasp' ? 'crowd_gasp' : 'crowd_groan', { gain: 0.6, rate: vary(0.03), bus: 'crowd' }); }
  }
  countdown(n: number): void { if (n > 0) this.shot('count', { gain: 0.5, bus: 'ui', keep: true }); else { this.shot('go', { gain: 0.6, bus: 'ui', keep: true }); this.surge = 0.9; } }
  ring(k: number): void { this.shot('pad_small', { gain: 0.6, rate: 0.85 + 0.6 * clamp(k), keep: true }); }
  whistle(): void { this.shot('whistle', { gain: 0.35, keep: true }); }
  tenSeconds(): void { this.shot('tensec', { gain: 0.5, bus: 'ui', keep: true }); this.surge = Math.max(this.surge, 0.7); }
  matchEnd(won: boolean | null): void {
    this.shot('whistle_end', { gain: 0.35, delay: 0.5, keep: true }); this.shot('horn', { gain: 0.25, delay: 0.1, rate: 0.89, keep: true }); this.shot(won === false ? 'crowd_groan' : 'crowd_roar1', { gain: won ? 0.8 : 0.45, delay: 0.3, bus: 'crowd', keep: true });
    this.shot(won === false ? 'lose' : 'win', { gain: 0.6, delay: 1.1, bus: 'ui', keep: true }); this.surge = 1; this.duck(0.6, 3);
  }
  ui(kind: 'move' | 'select' | 'back' | 'error' | 'buy' | 'unlock' | 'levelup' | 'medal' | 'chat'): void { this.shot(`ui_${kind}` as SoundId, { gain: UI_GAIN[kind] ?? 0.4, bus: 'ui', rate: kind === 'move' ? vary(0.03) : 1 }); }
  music(track: TrackId | null, fade = 1): void { if (track === this.wanted) return; this.wanted = track; try { this.player?.play(track, fade); } catch { /* same */ } }
  duck(amount: number, seconds: number): void { this.player?.duck(clamp(amount), seconds); }
}
