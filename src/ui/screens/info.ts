import { careerView, challenges, nearGoals } from '../../career/index';
import { crest } from '../controls';
import { h } from '../dom';
import type { Kid } from '../dom';
import { icon } from '../icons';
import { profile } from '../profile';
import type { UI } from '../ui';
import { loadQuick, quickInfo, quickRequest, quickText } from './quick';
// What the main menu says about the player's progress.
export function homeInfo(ui: UI): { career: string; challenges: number | null; cards: Kid[] } {
  const s = profile.save, v = careerView(s), opp = v.fixtures.find((f) => f.next)?.team || v.boss.team;
  return {
    career: `${v.division.name}. ${v.phaseText}.`, challenges: challenges(s).daily.filter((c) => !c.done).length || null, cards: [
      h('button.nextc', { 'data-k': 'c-career', onclick: () => ui.go('career') }, h('small', null, `Career: ${v.phaseText.toLowerCase()}`), h('div.nx-o', null, v.phase !== 'done' && crest(opp.short, opp.colors), h('b', null, v.phase === 'done' ? 'World champions' : v.phase === 'season' || v.phase === 'boss' ? opp.name : v.phaseText))),
      h('button.nextc', { 'data-k': 'c-quick', onclick: () => { const q = loadQuick(); void ui.playThen(quickRequest(q), { info: quickInfo(q) }); } }, h('small', null, 'Straight into a quick match'), h('span.ln', null, icon('play'), quickText())),
      nearGoals(s, new Date(), 1).map((g) => h('button.nextc', { 'data-k': 'c-near', onclick: () => ui.go(g.screen) }, h('small', null, `Nearly there: ${g.title}`), h('span.ln', null, g.text), h('span.bar', null, h('i', { style: { transform: `scaleX(${Math.min(1, g.frac)})` } })))),
    ],
  };
}
