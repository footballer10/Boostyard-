// The local profile: the career save plus a few menu memories. Works without storage too (private windows).
import { defaultLook } from '../career/catalog';
import type { CarLook } from '../game/types';
import { safeStore } from './dom';

const KEY = 'boostyard.save', UI_KEY = 'boostyard.ui';
export interface UiMemory { onboarded: boolean; quick: Record<string, unknown>; seen: string[]; tab: Record<string, string>; keyTest?: string[] }
const parse = <T>(s: string | null): T | null => { try { return s ? (JSON.parse(s) as T) : null; } catch { return null; } };
interface Basic { name: string; look: CarLook; title: string; xp: number; coins: number }

class Profile {
  save: Basic; ui: UiMemory; private timer = 0; private frozen = false; private subs = new Set<() => void>();
  constructor() {
    this.save = { name: 'Rookie', look: defaultLook(), title: '', xp: 0, coins: 0, ...parse<Partial<Basic>>(safeStore(KEY)) };
    this.ui = { onboarded: false, quick: {}, seen: [], tab: {}, ...parse<Partial<UiMemory>>(safeStore(UI_KEY)) };
  }
  get name() { return this.save.name; } set name(n: string) { this.save.name = n.trim().slice(0, 16) || 'Rookie'; this.commit(); }
  get look() { return this.save.look; } set look(l: CarLook) { this.save.look = l; this.commit(); }
  get titleName() { return this.save.title || 'Rookie driver'; }
  get coins() { return this.save.coins; }
  level() { const l = Math.floor(this.save.xp / 1000) + 1; return { level: l, k: (this.save.xp % 1000) / 1000, into: this.save.xp % 1000, need: 1000 }; }
  commit() { clearTimeout(this.timer); this.timer = window.setTimeout(() => this.flush(), 400); for (const f of this.subs) f(); }
  // Stop writing, for example just before a reload with an imported save.
  freeze() { clearTimeout(this.timer); this.frozen = true; }
  wipe() { this.freeze(); safeStore(KEY, null); safeStore(UI_KEY, null); }
  flush() { clearTimeout(this.timer); if (this.frozen) return; safeStore(KEY, JSON.stringify(this.save)); safeStore(UI_KEY, JSON.stringify(this.ui)); }
  onChange(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
}
export const profile = new Profile();
