import type { Kit } from '../kit.ts';
import kicker from './kicker.ts';
export const DESIGNS: Record<string, () => Kit> = { kicker };
