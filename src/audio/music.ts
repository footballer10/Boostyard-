// Streams music from public/audio/music. Each mood has a short playlist; songs blend into each other and remember their place.
export type TrackId = 'menu' | 'garage' | 'career' | 'match' | 'replay' | 'victory';
const LISTS: Record<TrackId, { files: string[]; level: number; resume: boolean }> = {
  menu: { files: ['menu1', 'menu2'], level: 1.05, resume: true }, garage: { files: ['garage'], level: 1, resume: true }, career: { files: ['career'], level: 1, resume: true },
  match: { files: ['match1', 'match2', 'match3'], level: 0.85, resume: true }, replay: { files: ['replay'], level: 1.05, resume: false }, victory: { files: ['victory'], level: 1.1, resume: false },
};
interface Deck { el: HTMLAudioElement; src: AudioNode; gain: GainNode; file: string; track: TrackId; dying: boolean }
export class MusicPlayer {
  private decks: Deck[] = []; private ducker: GainNode; private place = new Map<TrackId, { i: number; t: number }>(); private track: TrackId | null = null; private held = false; private fails = 0;
  constructor(private ctx: AudioContext, out: AudioNode, private base: string) { this.ducker = ctx.createGain(); this.ducker.connect(out); }
  play(track: TrackId | null, fade = 1) {
    if (track === this.track) return; this.track = track; this.fails = 0; for (const d of this.decks) this.end(d, fade); if (!track) return;
    const L = LISTS[track], p = this.place.get(track) || { i: L.resume ? Math.floor(Math.random() * L.files.length) : 0, t: 0 }; this.open(track, p.i, L.resume ? p.t : 0, fade);
  }
  private open(track: TrackId, i: number, at: number, fade: number) {
    const L = LISTS[track]; i %= L.files.length; const file = L.files[i], el = new Audio(); el.preload = 'auto'; el.src = `${this.base}audio/music/${file}.mp3`;
    const gain = this.ctx.createGain(), src = this.ctx.createMediaElementSource(el), d: Deck = { el, src, gain, file, track, dying: false }; src.connect(gain).connect(this.ducker); gain.gain.value = 0; this.decks.push(d); this.place.set(track, { i, t: 0 });
    const next = () => { if (d.dying || this.track !== track) return; this.end(d, 2); this.open(track, i + 1, 0, 1.2); };
    el.addEventListener('playing', () => { this.fails = 0; if (!d.dying) gain.gain.setTargetAtTime(L.level, this.ctx.currentTime, Math.max(0.02, fade / 4)); }, { once: true });
    el.addEventListener('timeupdate', () => { if (!d.dying) { const p = this.place.get(track); if (p) p.t = el.currentTime; if (el.duration > 20 && el.currentTime > el.duration - 2.2) next(); } });
    el.addEventListener('ended', next); el.addEventListener('error', () => { this.drop(d); if (!d.dying && this.track === track && ++this.fails < L.files.length) this.open(track, i + 1, 0, fade); });
    if (at > 1) el.currentTime = at; if (!this.held) el.play().catch(() => {});
  }
  private end(d: Deck, fade: number) { if (d.dying) return; d.dying = true; const t = this.ctx.currentTime; d.gain.gain.cancelScheduledValues(t); d.gain.gain.setTargetAtTime(0, t, Math.max(0.02, fade / 4)); setTimeout(() => this.drop(d), fade * 1000 + 250); }
  private drop(d: Deck) { const i = this.decks.indexOf(d); if (i < 0) return; this.decks.splice(i, 1); d.el.pause(); d.src.disconnect(); d.gain.disconnect(); d.el.removeAttribute('src'); }
  hold(on: boolean) { if (on === this.held && !on) { for (const d of this.decks) if (d.el.paused && !d.dying) d.el.play().catch(() => {}); return; } this.held = on; for (const d of this.decks) if (on) d.el.pause(); else d.el.play().catch(() => {}); }
  duck(amount: number, seconds: number) { const g = this.ducker.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(1 - amount, t, 0.03); g.setTargetAtTime(1, t + seconds, 0.35); }
}
