import type { CarStats } from './match';
import type { ModeId, Team } from './types';
// The coach on the results screen: one thing that went well and one or two things to work on, picked from the numbers of
// the match. Pure: same match and memory in, same words out.
export interface CoachInput {
  me: number; stats: CarStats[]; teams: Team[]; score: [number, number]; seconds: number; mode: ModeId; mvp: boolean;
  medals: Record<string, number>;       // best medal per drill, 0..3
  lessons: string[];                    // finished tutorials
  recent: string[][];                   // tips given after the last matches, newest first
}
export interface CoachTip { id: string; text: string; kind: 'drill' | 'tutorial'; target: string }
export interface CoachReport { praise: string; tips: CoachTip[] }

type Target = ['drill' | 'tutorial', string];
interface Rule { id: string; soccar?: boolean; weight(c: Facts): number; text(c: Facts): string; go: Target[] }   // weight 0 = does not apply, about 1 = clearly the problem
interface Facts { s: CarStats; min: number; mates: number; matesAvg: number; rivalsAvg: number; mine: number; theirs: number; speed: number; empty: number; air: number }
const D = (id: string): Target => ['drill', id], T = (id: string): Target => ['tutorial', id];
const secs = (n: number) => `${Math.round(n)} seconds`, times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const over = (v: number, from: number, full: number) => (v <= from ? 0 : Math.min(1.5, 0.35 + (0.65 * (v - from)) / (full - from)));

const RULES: Rule[] = [
  { id: 'boost', weight: (c) => over(c.empty, 0.22, 0.45), text: (c) => `Your tank was empty for ${secs(c.s.zeroBoostTime)}. Drive over the small pads on your way back, and save some for the shot.`, go: [T('driving'), D('slalom'), D('speedway')] },
  { id: 'touches', weight: (c) => (c.s.touches < 2 && c.min >= 1.5 ? 1.1 : c.matesAvg + c.rivalsAvg > 0 ? over(1 - c.s.touches / Math.max(1, Math.max(c.matesAvg, c.rivalsAvg)), 0.45, 0.8) : 0), text: (c) => `${c.s.touches ? `You touched the ball ${times(c.s.touches)}` : 'You never got to the ball'}. Aim for where it is going, not where it is now.`, go: [D('rolling-away'), D('incoming'), D('crossing')] },
  { id: 'saves', soccar: true, weight: (c) => (c.theirs >= 3 && c.s.saves === 0 ? Math.min(1.2, 0.45 + (c.theirs - c.mine > 0 ? 0.25 : 0) + (c.theirs - 3) * 0.12) : 0), text: (c) => `They scored ${c.theirs} and you made no saves. When they attack, get back to your goal first and turn to face the ball.`, go: [T('saving'), D('easy-saves'), D('low-shots'), D('post-saves')] },
  { id: 'finishing', soccar: true, weight: (c) => (c.s.shots >= 3 && c.s.goals === 0 ? Math.min(1.2, 0.6 + (c.s.shots - 3) * 0.12) : 0), text: (c) => `${c.s.shots} shots and no goal. You get the chances, so now pick a side of the goal before you hit it.`, go: [D('angles'), D('corners'), D('one-touch')] },
  { id: 'noshots', soccar: true, weight: (c) => (c.s.shots === 0 && c.s.goals === 0 && c.min >= 1.5 ? 0.6 + (c.mine < c.theirs ? 0.15 : 0) : 0), text: () => 'You had no shots on goal. Get behind the ball so the goal is in front of you, then drive through it.', go: [D('tap-in'), D('penalty'), D('power')] },
  { id: 'air', weight: (c) => (c.s.aerialTouches <= 1 ? over(c.air, 0.2, 0.4) : 0), text: (c) => `You spent ${secs(c.s.airTime)} in the air for ${c.s.aerialTouches ? 'one touch' : 'no touches'} up there. Stay on your wheels unless you are sure you can reach it.`, go: [T('aerial'), D('hop'), D('first-aerial')] },
  { id: 'roof', weight: (c) => over(c.s.roofTime / c.min, 2.2, 6), text: (c) => `You lay on your roof for ${secs(c.s.roofTime)}. Roll in the air so all four wheels land together.`, go: [T('airroll'), D('air-rings')] },
  { id: 'crowd', soccar: true, weight: (c) => (c.mates ? over(c.s.crowdTime / (c.min * 60), 0.2, 0.42) : 0), text: (c) => `You and a team mate chased the same ball for ${secs(c.s.crowdTime)}. When they go, hang back and wait for the pass.`, go: [D('centre'), D('backwards'), D('crossing')] },
  { id: 'wrecked', weight: (c) => over(c.s.demoed, 2, 5), text: (c) => `You were wrecked ${times(c.s.demoed)}. Keep moving, and jump when someone lines you up.`, go: [T('jumping'), D('slalom')] },
  { id: 'owngoal', soccar: true, weight: (c) => (c.s.ownGoals ? 0.7 + 0.2 * (c.s.ownGoals - 1) : 0), text: () => 'One went into your own goal. Near home, hit the ball towards the side walls, never across the middle.', go: [D('clears'), D('own-wall')] },
  { id: 'slow', weight: (c) => over(1100 - c.speed, 0, 450), text: () => 'You drove slower than you could. Keep the throttle down, and flip forward when the tank is empty.', go: [T('jumping'), D('speedway'), D('handbrake')] },
  // always true for somebody, used when nothing went wrong
  { id: 'slide', weight: (c) => (c.s.slideTime / c.min < 0.6 ? 0.2 : 0), text: () => 'You hardly used the powerslide. It turns the car round in half the space.', go: [T('powerslide'), D('handbrake'), D('turnaround')] },
  { id: 'fly', weight: (c) => (c.s.aerialTouches === 0 ? 0.18 : 0), text: () => 'You kept it on the ground today. A few touches in the air would surprise them.', go: [T('aerial'), D('first-aerial'), D('fast-aerial')] },
  { id: 'power', soccar: true, weight: () => 0.12, text: () => 'Next step: hit it harder. Flip into the ball just before you touch it.', go: [D('power'), D('long-range')] },
  { id: 'dribble', soccar: true, weight: () => 0.11, text: () => 'Next step: try keeping the ball close instead of always hitting it away.', go: [T('dribble'), D('pickup'), D('dribble-score')] },
  { id: 'wavedash', weight: () => 0.1, text: () => 'Next step: learn the wavedash. It gives you speed without using any boost.', go: [T('wavedash'), D('speedway')] },
];

function praise(c: Facts, i: CoachInput): string {
  const s = c.s, all = i.stats, top = (k: 'touches' | 'saves' | 'distance' | 'smallPads') => all.length > 1 && all.every((o, n) => n === i.me || o[k] < s[k]);
  if (s.flipResets) return 'A flip reset in a real match. Most drivers never manage one.';
  if (s.goals >= 3) return `${s.goals} goals. They had no answer to you.`;
  if (s.aerialGoals) return 'You scored from the air. That takes real control.';
  if (s.epicSaves) return `${s.epicSaves === 1 ? 'One save' : `${s.epicSaves} saves`} right on the line. That kept your team in it.`;
  if (s.saves >= 2) return `${s.saves} saves. You were hard to beat.`;
  if (i.mvp && s.score > 0) return 'You were the best driver on the pitch.';
  if (s.goals === 2) return 'Two goals. You knew what to do in front of goal.';
  if (s.fastestGoal > 2600) return `Your goal went in at ${Math.round(s.fastestGoal * 0.036)} km/h. Nobody stops that.`;
  if (s.assists) return s.assists === 1 ? 'Your pass made a goal. Good eyes.' : `${s.assists} of your passes became goals.`;
  if (s.goals) return 'You got yourself a goal.';
  if (s.saves) return 'You made a save when it mattered.';
  if (s.demos >= 2) return `You wrecked ${s.demos} cars. They were looking over their shoulders.`;
  if (top('touches') && s.touches > 3) return `${s.touches} touches, more than anyone else. You were always in the game.`;
  if (s.steals >= 3) return `You took the ball off them ${times(s.steals)}.`;
  if (s.aerialTouches >= 2) return `${s.aerialTouches} touches in the air. That is getting good.`;
  if (c.empty < 0.08 && c.min > 1) return 'You looked after your boost. The tank was almost never empty.';
  if (s.clears) return 'You got the ball out of danger when it counted.';
  if (top('distance') || c.speed > 1350) return 'You never stopped moving. That wins matches in the end.';
  if (s.shots) return 'You found your way to a shot on goal.';
  return i.score[i.teams[i.me]] >= i.score[1 - i.teams[i.me]] ? 'You kept it tight and stayed in the game.' : 'You kept going to the end. The next one will feel easier.';
}

export function coach(i: CoachInput): CoachReport | null {
  const s = i.stats[i.me], team = i.teams[i.me]; if (!s || i.seconds < 45) return null;
  const avg = (f: (n: number) => boolean) => { const l = i.stats.filter((_, n) => n !== i.me && f(n)); return l.length ? l.reduce((a, o) => a + o.touches, 0) / l.length : 0; };
  const c: Facts = { s, min: i.seconds / 60, mates: i.teams.filter((t, n) => t === team && n !== i.me).length, matesAvg: avg((n) => i.teams[n] === team), rivalsAvg: avg((n) => i.teams[n] !== team), mine: i.score[team], theirs: i.score[1 - team], speed: s.distance / i.seconds, empty: s.zeroBoostTime / i.seconds, air: s.airTime / i.seconds };
  const last = i.recent[0] || [], before = i.recent[1] || [];
  const pick = RULES.filter((r) => (!r.soccar || i.mode === 'soccar' || i.mode === 'power') && !(last.includes(r.id) && before.includes(r.id)))   // never the same tip three times in a row
    .map((r, n) => ({ r, n, w: r.weight(c) * (last.includes(r.id) ? 0.75 : 1) })).filter((x) => x.w > 0).sort((a, b) => b.w - a.w || a.n - b.n);
  const tips = pick.slice(0, pick[1]?.w >= 0.35 ? 2 : 1).map(({ r }): CoachTip => {
    // the first exercise that is not mastered yet
    const g = r.go.find(([k, id]) => (k === 'drill' ? (i.medals[id] || 0) < 3 : !i.lessons.includes(id))) || r.go[r.go.length - 1]; return { id: r.id, text: r.text(c), kind: g[0], target: g[1] };
  });
  return { praise: praise(c, i), tips };
}
export const remember = (recent: string[][], r: CoachReport): string[][] => [r.tips.map((t) => t.id), ...recent].slice(0, 2);
