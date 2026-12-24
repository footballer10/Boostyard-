import type { Kid } from '../dom';
import type { UI } from '../ui';
// What the main menu says about the player's progress. Filled in from the career.
export function homeInfo(_ui: UI): { career: string; challenges: number | null; garage: number | null; shop: string | null; cards(ui: UI): Kid[] } {
  return { career: 'Climb from a rooftop league to the world championship.', challenges: null, garage: null, shop: null, cards: () => [] };
}
