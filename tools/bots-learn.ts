// Data for the learned judgement of touches (src/bots/after.ts): plays one-against-one matches and writes down every touch and who scored next.
//   npx tsx tools/bots-learn.ts OUT.bin FIRSTSEED MATCHES     (tools/bots-learn.py turns it into src/bots/afternet.ts)
// Used so far: 840 matches of touches, then 840 matches with PLANS=1 for src/bots/plannet.ts. The more matches, the better the judgement.
import { writeFileSync } from 'node:fs';
import { playMatch } from './bots-match';
import { Judge } from '../src/bots/value';
import { INPUTS, PLANS, TEAM, TPLANS, X, fillBody, look, lookTeam } from '../src/bots/after';
import { T } from '../src/bots/tune';
if (process.env.TUNE) Object.assign(T, JSON.parse(process.env.TUNE));
const [out, from, count] = process.argv.slice(2), rows: number[][] = [], TAU = 6;
// TEAMS=1: 2v2 and 3v3 instead, touches in OUT.bin (one more column: the nearest opponent's boost, only to measure what knowing it would bring) and plans in OUT.bin.plans, for teamnet.ts and teamplan.ts (540 matches so far;
// knowing the opponent's boost brought nothing). 3v3 needs TUNE='{"teamBig":1}'.
if (process.env.TEAMS) { teams(); process.exit(0); }
const PLANS_TOO = !!process.env.PLANS;            // PLANS=1: write down planned touches instead, with some variety in the choices
for (let s = Number(from), e = s + Number(count); s < e; s++) {
  let open: { tick: number; team: number; x: number[] }[] = []; const due: { tick: number; car: number }[] = []; let end = 0, n = 0; const seen: (Float32Array | null)[] = [null, null]; const J = new Judge();
  const lv = (k: number) => [8, 9, 10, 9, 10, 9.5][(s * 7 + k * (1 + (s % 5))) % 6];
  playMatch([[{ level: lv(0), style: 'balanced' }], [{ level: lv(1), style: 'balanced' }]], { minutes: 4, seed: s + 100000, watch: (w, bots, ev) => {
    end = w.tick;
    for (const v of ev) {
      if (v.type === 'touch') { if (!due.some((d) => d.car === v.car)) due.push({ tick: w.tick + 5, car: v.car }); }
      else if (v.type === 'goal') { for (const o of open) rows.push([...o.x, (o.team === v.team ? 1 : -1) * Math.exp(-(w.tick - o.tick) / 120 / TAU), s]); open = []; due.length = 0; }
    }
    if (PLANS_TOO) {
      if (!w.ballGone) for (let i = 0; i < 2; i++) {
        const b = bots[i], S = b.shot; b.judge.watch = true; b.judge.explore = [0.5, 0.25, 0][(s + i) % 3];
        if (b.hasShot && S.seen && S.seen !== seen[i]) { seen[i] = S.seen; if ((n++ * 7 + s) % 4 === 0) open.push({ tick: w.tick, team: w.cars[i].team, x: [...S.seen.subarray(0, PLANS)] }); }
      }
      return;
    }
    while (due.length && due[0].tick <= w.tick) {
      const d = due.shift()!; if (w.ballGone) continue;
      const c = w.cars[d.car], q = w.cars[1 - d.car], b = w.ball; if (c.demoed || q.demoed) continue;
      J.setup(w, c.team); J.nf = J.nm = 0; J.add(J.foes, J.nf++, q.px, q.py, q.pz, q.vx, q.vy); J.me.x = c.px; J.me.y = c.py; J.me.vx = c.vx; J.me.vy = c.vy; J.aimErr = 0.01;
      const r = J.rate(b.px, b.py, b.pz, b.vx, b.vy, b.vz); fillBody(J.body, c); fillBody(J.foe, q);
      look(J.f, b.px, b.py, b.pz, b.vx, b.vy, b.vz, J.body, c.boost, J.foe, r, J.on, J.pGoal, J.pOwn);
      open.push({ tick: w.tick, team: c.team, x: [...X.subarray(0, INPUTS)] });
    }
  } });
  for (const o of open) if (end - o.tick > 1800) rows.push([...o.x, 0, s]);
}
save(out, rows);
function save(name: string, rows: number[][]) { const wide = rows[0].length, f = new Float32Array(rows.length * wide); rows.forEach((r, i) => f.set(r, i * wide)); writeFileSync(name, Buffer.from(f.buffer)); console.log(name, rows.length); }
function teams() {
  const plans: number[][] = [];
  for (let s = Number(from), e = s + Number(count); s < e; s++) {
    let open: { tick: number; team: number; x: number[]; to: number[][] }[] = []; const due: { tick: number; car: number }[] = [], J = new Judge(), seen: (Float32Array | null)[] = []; let end = 0, n = 0;
    const size = s % 2 ? 3 : 2, lv = (k: number) => [8, 9, 10, 9, 10, 9.5][(s * 7 + k * (1 + (s % 5))) % 6], weak = s % 4 > 1;           // in half of the matches every team has one weaker ball chaser, like a person might be
    const side = (t: number) => Array.from({ length: size }, (_, i) => weak && i === 0 ? { level: 3 + ((s >> 2) % 5), style: 'chaser' as const } : { level: lv(t + i * 2), style: 'balanced' as const });
    playMatch([side(0), side(1)], { minutes: 4, seed: s + 200000, watch: (w, bots, ev) => {
      end = w.tick;
      for (const v of ev) {
        if (v.type === 'touch') { if (!due.some((d) => d.car === v.car)) due.push({ tick: w.tick + 5, car: v.car }); }
        else if (v.type === 'goal') { for (const o of open) o.to.push([...o.x, (o.team === v.team ? 1 : -1) * Math.exp(-(w.tick - o.tick) / 120 / TAU), s]); open = []; due.length = 0; }
      }
      if (!w.ballGone) for (let i = 0; i < bots.length; i++) {
        const b = bots[i], S = b.shot; b.judge.watch = true; b.judge.explore = [0.5, 0.25, 0][(s + i) % 3];
        if (b.hasShot && S.seen && S.seen !== seen[i] && b.judge.team) { seen[i] = S.seen; if ((n++ * 7 + s) % 3 === 0) open.push({ tick: w.tick, team: w.cars[i].team, x: [...S.seen.subarray(0, TPLANS)], to: plans }); }
      }
      while (due.length && due[0].tick <= w.tick) {
        const d = due.shift()!; if (w.ballGone) continue;
        const c = w.cars[d.car], b = w.ball; if (c.demoed) continue;
        J.setup(w, c.team); J.nf = J.nm = 0; J.me.x = c.px; J.me.y = c.py; J.me.vx = c.vx; J.me.vy = c.vy; J.aimErr = 0.01;
        for (const q of w.cars) if (q !== c && !q.demoed) { if (q.team === c.team) { fillBody(J.M[J.nm], q); J.add(J.mates, J.nm++, q.px, q.py, q.pz, q.vx, q.vy); } else { fillBody(J.F[J.nf], q); J.add(J.foes, J.nf++, q.px, q.py, q.pz, q.vx, q.vy); } }
        if (!J.nf) continue;
        const r = J.rate(b.px, b.py, b.pz, b.vx, b.vy, b.vz); fillBody(J.body, c);
        lookTeam(J.f, b.px, b.py, b.pz, b.vx, b.vy, b.vz, J.body, c.boost, J.F, J.nf, J.M, J.nm, r, J.on, J.pGoal, J.pOwn);
        open.push({ tick: w.tick, team: c.team, x: [...X.subarray(0, TEAM), J.F[0].boost / 50], to: rows });
      }
    } });
    for (const o of open) if (end - o.tick > 1800) o.to.push([...o.x, 0, s]);
  }
  save(out, rows); save(out + '.plans', plans);
}
