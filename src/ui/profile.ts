// The local profile: wraps the career save, plus a few menu memories. Works without storage too (private windows).
import { levelInfo, loadSave, newSave, owns, setCatalog } from '../career/index';
import type { Experience, Save } from '../career/index';
import { ACCENTS, BODIES, DECALS, PAINTS, PLATES, TOPPERS, WHEELS_LIST } from '../content/cosmetics';
import { EXPLOSIONS, TRAILS } from '../content/fxlist';
import type { CarLook } from '../game/types';
import { safeStore } from './dom';

setCatalog({ bodies: BODIES, paints: PAINTS, accents: ACCENTS, wheels: WHEELS_LIST, trails: TRAILS, explosions: EXPLOSIONS, decals: DECALS, plates: PLATES, toppers: TOPPERS });
const KEY = 'boostyard.save', UI_KEY = 'boostyard.ui';
export interface UiMemory { onboarded: boolean; quick: Record<string, unknown>; seen: string[]; tab: Record<string, string>; medals: Record<string, { medal: number; best: number }>; lessons: string[]; side: 0 | 1; lobby?: object; coach?: string[][]; trials?: Record<string, { best: number; splits: number[] }>; shot?: { key: string; best: number; tries: number } }
const parse = <T>(s: string | null): T | null => { try { return s ? (JSON.parse(s) as T) : null; } catch { return null; } };

class Profile {
  save: Save; ui: UiMemory; private timer = 0; private frozen = false; private subs = new Set<() => void>();
  constructor() {
    const raw = parse<Partial<Save>>(safeStore(KEY)); this.save = raw?.version ? loadSave(raw) : newSave(raw?.name || 'Rookie');
    // a damaged memory never stops the menus: anything of the wrong kind goes back to its starting value
    const blank: UiMemory = { onboarded: false, quick: {}, seen: [], tab: {}, medals: {}, lessons: [], side: 0 }, got = parse<Record<string, unknown>>(safeStore(UI_KEY)), kind = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'list' : typeof v);
    this.ui = { ...blank, ...(kind(got) === 'object' ? got : {}) }; for (const [k, v] of Object.entries(blank)) if (kind(this.ui[k as keyof UiMemory]) !== kind(v)) (this.ui as unknown as Record<string, unknown>)[k] = v; if (this.ui.coach && !(Array.isArray(this.ui.coach) && this.ui.coach.every(Array.isArray))) delete this.ui.coach;
  }
  // First run: a fresh career that starts at the right strength.
  begin(experience: Experience) { if (this.save.stats.all.matches === 0) { this.save = newSave(this.save.name, experience); this.commit(); } }
  get name() { return this.save.name; } set name(n: string) { this.save.name = n.trim().slice(0, 16) || 'Rookie'; this.commit(); }
  get look() { return this.save.look; } set look(l: CarLook) { this.save.look = l; this.commit(); }
  get titleName() { return this.save.title || 'Rookie driver'; }
  get coins() { return this.save.coins; }
  level() { const l = levelInfo(this.save.xp); return { level: l.level, k: l.frac, into: l.into, need: l.need }; }
  owns(key: string) { return owns(this.save, key); }
  // Keeps the best medal and score of a drill. Returns true for a new best medal.
  medal(id: string, medal: number, score: number): boolean { const m = this.ui.medals[id], up = medal > (m?.medal || 0); this.ui.medals[id] = { medal: Math.max(medal, m?.medal || 0), best: Math.max(score, m?.best || 0) }; this.commit(); return up; }
  commit() { clearTimeout(this.timer); this.timer = window.setTimeout(() => this.flush(), 400); for (const f of this.subs) f(); }
  // Stop writing, for example just before a reload with an imported save.
  freeze() { clearTimeout(this.timer); this.frozen = true; }
  wipe() { this.freeze(); safeStore(KEY, null); safeStore(UI_KEY, null); }
  flush() { clearTimeout(this.timer); if (this.frozen) return; safeStore(KEY, JSON.stringify(this.save)); safeStore(UI_KEY, JSON.stringify(this.ui)); }
  onChange(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
}
export const profile = new Profile();
