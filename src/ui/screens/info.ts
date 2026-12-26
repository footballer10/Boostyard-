import { bestSize, careerView, challenges, nearGoals, rankState, rankStep, careerFixture, matchSetup } from '../../career/index';
import { crest } from '../controls';
import { h } from '../dom';
import type { Kid } from '../dom';
import { icon } from '../icons';
import { profile } from '../profile';
import { rankBadge, rankTitle } from '../rankbadge';
import type { UI } from '../ui';
import { checkRanked } from './ranked';
import { loadQuick, quickInfo, quickRequest, quickText } from './quick';
// What the main menu says about the player's progress.
export function homeInfo(ui: UI): { career: string; ranked: string; challenges: number | null; cards: Kid[] } {
  checkRanked(); const size = bestSize(profile.save), rank = rankStep(rankState(profile.save, size));
  const s = profile.save, v = careerView(s), opp = v.phase === 'done' ? v.boss.team : matchSetup(s, careerFixture(s)).team;      // also right in the playoffs and friendly cups
  const fresh = s.stats.career.matches < 3;      // a new player sees the two things that matter first
  return {
    career: `${v.division.name}. ${v.phaseText}.`, ranked: rank < 0 ? 'Climb the ladder alone against bots. Eight ranks, new season every month.' : `${rankTitle(rank)} in ${size} against ${size}. The bots get better as you climb.`, challenges: challenges(s).daily.filter((c) => !c.done).length || null, cards: [
      h('button.nextc', { 'data-k': 'c-career', onclick: () => ui.go('career') }, h('small', null, v.phase === 'done' ? 'Career' : `Career: ${v.phaseText.toLowerCase()}`), h('div.nx-o', null, v.phase !== 'done' && crest(opp.short, opp.colors), h('b', null, v.phase === 'done' ? 'World champions' : opp.name))),
      !fresh && h('button.nextc.rkc', { 'data-k': 'c-ranked', onclick: () => ui.go('ranked', { size }) }, h('small', null, `Ranked, ${size} against ${size}`), h('b', null, rank < 0 ? 'Get your first rank' : rankTitle(rank)), rankBadge(rank)),
      h('button.nextc', { 'data-k': 'c-quick', onclick: () => { const q = loadQuick(); void ui.playThen(quickRequest(q), { info: quickInfo(q) }); } }, h('small', null, 'Straight into a quick match'), h('span.ln', null, icon('play'), quickText())),
      !fresh && nearGoals(s, new Date(), 1).map((g) => h('button.nextc', { 'data-k': 'c-near', onclick: () => ui.go(g.screen) }, h('small', null, `Nearly there: ${g.title}`), h('span.ln', null, g.text), h('span.bar', null, h('i', { style: { transform: `scaleX(${Math.min(1, g.frac)})` } })))),
    ],
  };
}
