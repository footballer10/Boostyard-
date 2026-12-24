// The local profile: the career save plus a few menu memories. Works without storage too (private windows).
import { defaultLook, getItem, setCatalog, unlockOf } from '../career/catalog';
import { ACCENTS, BODIES, PAINTS, WHEELS_LIST } from '../content/cosmetics';
import { EXPLOSIONS, TRAILS } from '../content/fxlist';
import type { CarLook } from '../game/types';
import { safeStore } from './dom';

setCatalog({ bodies: BODIES, paints: PAINTS, accents: ACCENTS, wheels: WHEELS_LIST, trails: TRAILS, explosions: EXPLOSIONS });
const KEY = 'boostyard.save', UI_KEY = 'boostyard.ui';
export interface UiMemory { onboarded: boolean; quick: Record<string, unknown>; seen: string[]; tab: Record<string, string>; medals: Record<string, { medal: number; best: number }>; lessons: string[]; side: 0 | 1; lobby?: Record<string, unknown> | object }
const parse = <T>(s: string | null): T | null => { try { return s ? (JSON.parse(s) as T) : null; } catch { return null; } };
interface Basic { name: string; look: CarLook; title: string; xp: number; coins: number; owned: string[] }

class Profile {
  save: Basic; ui: UiMemory; private timer = 0; private frozen = false; private subs = new Set<() => void>();
  constructor() {
    this.save = { name: 'Rookie', look: defaultLook(), title: '', xp: 0, coins: 0, owned: [], ...parse<Partial<Basic>>(safeStore(KEY)) };
    this.ui = { onboarded: false, quick: {}, seen: [], tab: {}, medals: {}, lessons: [], side: 0, ...parse<Partial<UiMemory>>(safeStore(UI_KEY)) };
  }
  get name() { return this.save.name; } set name(n: string) { this.save.name = n.trim().slice(0, 16) || 'Rookie'; this.commit(); }
  get look() { return this.save.look; } set look(l: CarLook) { this.save.look = l; this.commit(); }
  get titleName() { return this.save.title || 'Rookie driver'; }
  get coins() { return this.save.coins; }
  level() { const l = Math.floor(this.save.xp / 1000) + 1; return { level: l, k: (this.save.xp % 1000) / 1000, into: this.save.xp % 1000, need: 1000 }; }
  owns(key: string) { return unlockOf(key).by === 'free' || this.save.owned.includes(key); }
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
// A look saved with an item that no longer exists falls back to the free one.
const base = defaultLook(), l = { ...base, ...profile.save.look }; for (const k of Object.keys(base) as (keyof CarLook)[]) if (!getItem(`${k}:${l[k]}`)) l[k] = base[k]; profile.save.look = l;
