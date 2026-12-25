// Why goals are conceded in 1v1: the moment the beaten bot last got on the wrong side of the ball, and what it was doing.
//   npx tsx tools/bots-why.ts 9 6 [level of the other]
import { playMatch } from './bots-match';
import { sharedFor } from '../src/bots/shared';
const [lv = '9', n = '6', other] = process.argv.slice(2);
type Row = { st: string; wrong: boolean; my: number; foe: number; bo: number; d: number; by: number; t: number };
const count: Record<string, number> = {}, race: Record<string, number> = {}; let goals = 0, quick = 0, right = 0, wrongT = 0, all = 0; const back: number[] = [];
for (let s = 1; s <= Number(n); s++) {
  const log: [Row[], Row[]] = [[], []]; let gone = false;
  playMatch([[{ level: Number(lv), style: 'balanced' }], [{ level: Number(other ?? lv), style: 'balanced' }]], { minutes: 4, seed: s, watch: (w, bots) => {
    if (w.ballGone) {
      if (!gone) {
        gone = true; const lost = w.ball.py > 0 ? 1 : 0, L = log[lost]; goals++;
        if (L.length < 60) quick++;
        else {
          let i = L.length - 1; if (!L[Math.max(0, i - 15)].wrong) right++;
          else {
            i -= 15; while (i > 0 && L[i].wrong) i--;                 // when it went past the ball
            let k = i; while (k > 0 && /recover|jump|flip|line up/.test(L[k].st)) k--;          // the decision before that
            const q = L[k], name = q.st; count[name] = (count[name] ?? 0) + 1; back.push((L.length - i) / 10);
            const r = q.my < q.foe - 0.15 ? 'first' : q.my < q.foe + 0.15 ? 'even' : 'later'; race[r] = (race[r] ?? 0) + 1;
          }
        }
      }
      log[0].length = log[1].length = 0; return;
    }
    gone = false;
    if (w.tick % 12) return;
    const R = sharedFor(w).reach;
    bots.forEach((b, i) => { const c = w.cars[i], f = i ? -1 : 1, wrong = (c.py - w.ball.py) * f > 50; all++; if (wrong) wrongT++; log[i as 0 | 1].push({ st: b.debug.state, wrong, my: R[i]?.t ?? 9, foe: R[1 - i]?.t ?? 9, bo: c.boost, d: Math.hypot(c.px - w.ball.px, c.py - w.ball.py), by: w.ball.py * f, t: w.tick }); });
  } });
}
back.sort((a, b) => a - b);
console.log(`goals ${goals}: from kickoff ${quick}, goal side ${right}, wrong side ${back.length} (${Math.round((100 * back.length) / goals)}%), wrong side for ${back[back.length >> 1]} s (median) | time on the wrong side ${((100 * wrongT) / all).toFixed(0)}%`);
const show = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ');
console.log('decision that led there:', show(count)); console.log('race at that moment:', show(race));
