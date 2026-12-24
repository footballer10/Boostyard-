import { h } from '../dom';
import type { Kid } from '../dom';
import { icon } from '../icons';
import { loadQuick, quickRequest, quickText } from './quick';
import { DRILLS, medalCount } from './training';
import type { UI } from '../ui';
// What the main menu says about the player's progress. Filled in from the career.
export function homeInfo(_ui: UI): { career: string; challenges: number | null; garage: number | null; shop: string | null; cards(ui: UI): Kid[] } {
  return { career: 'Climb from a rooftop league to the world championship.', challenges: null, garage: null, shop: null, cards: (ui) => [
    h('button.nextc', { 'data-k': 'c-quick', onclick: () => void ui.playThen(quickRequest(loadQuick())) }, h('small', null, 'Straight in'), h('b', null, 'Play your last set-up'), h('span.ln', null, icon('play'), quickText())),
    ui.has('training') && h('button.nextc', { 'data-k': 'c-train', onclick: () => ui.go('training', { tab: 'drills' }) }, h('small', null, 'Training'), h('b', null, `${medalCount()} of ${DRILLS.length} drill medals`), h('span.bar', null, h('i', { style: { transform: `scaleX(${medalCount() / Math.max(1, DRILLS.length)})` } }))),
  ] };
}
