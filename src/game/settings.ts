import { defaultCamera } from '../render/camera';
import type { CameraSettings } from '../render/camera';
import { defaultInput } from '../input/keys';
import type { InputSettings } from '../input/keys';
import type { Quality } from './types';
export interface Settings {
  v: 1; input: InputSettings; camera: CameraSettings;
  graphics: { quality: Quality | 'auto'; maxFps: 0 | 60 | 120; showFps: boolean; colorblind: boolean; reduceFlashes: boolean };
  volume: { master: number; effects: number; engine: number; crowd: number; music: number; ui: number };
  hud: { scale: number; names: boolean; ballArrow: boolean; hints: boolean; replays: boolean; chatter: boolean };
}
export const defaultSettings = (): Settings => ({
  v: 1, input: defaultInput(), camera: defaultCamera(),
  graphics: { quality: 'auto', maxFps: 60, showFps: false, colorblind: false, reduceFlashes: false },
  volume: { master: 0.8, effects: 0.9, engine: 0.6, crowd: 0.7, music: 0.5, ui: 0.7 },
  hud: { scale: 1, names: true, ballArrow: true, hints: true, replays: true, chatter: true },
});
const KEY = 'boostyard.settings';
function merge<T>(base: T, got: unknown): T {
  if (typeof base !== 'object' || base === null || Array.isArray(base)) return typeof got === typeof base && (!Array.isArray(base) || Array.isArray(got)) ? (got as T) : base;
  const o = { ...base } as Record<string, unknown>;
  if (got && typeof got === 'object') for (const k of Object.keys(o)) if (k in got) o[k] = merge(o[k], (got as Record<string, unknown>)[k]);
  if (got && typeof (o as { quality?: unknown }).quality === 'string') o.quality = (got as { quality: unknown }).quality ?? o.quality;
  return o as T;
}
export function loadSettings(): Settings { try { return merge(defaultSettings(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { return defaultSettings(); } }
export function saveSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window */ } }
