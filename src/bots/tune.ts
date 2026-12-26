// Judgement numbers shared by all bots, in one place so matches between bots can test better ones (tools/league.ts).
export const T = {
  thrLow: -0.12, thrHigh: -0.42,      // how poor a chance is still taken: careful and aggressive players
  loseLast: 0.5, loseSafe: 0.22,      // cost of being beaten to the ball, as last man and with cover
  time: 0.075,                        // cost of every second of waiting
  jump: 0.02,                         // cost of leaving the ground for a hit
  firstWidth: 0.11, firstEdge: 0.04,  // how sure it must be of getting there first, seconds
  padShadow: 0.18, padFree: 0.5,      // interest in boost while defending under pressure, and when there is time
  gap: 1100, gapCare: 900,            // shadow distance to the ball
  foeBoost: 30,
  goal: 1.6, field: 0.38, next: 0.1,  // what a chance, territory and the next touch are worth
  wrong: 1, deepWrong: 0,             // extra cost of losing the ball while on the wrong side of it
  spare: 0.9,                         // seconds in hand over the opponents at which boost is saved
  padSmall: 0.5, padLow: 0.5,         // small pads while shadowing; extra interest when nearly empty
  across: 1, match: 1, threat: 1, padTurn: 0.5, saveAt: 1,
  backPost: 1,
  padAway: 1.2,                       // big pads while the ball is in the other half and nobody is on it, seconds
  wrongSide: 0.6,                     // patience when caught on the wrong side near the own goal
  airLove: 0.6, airTop: 0.4,           // liking for the air: aerial specialists, and the very best
  passLove: 1.5, unselfish: 0.55, passMore: 0.8, layOff: 0.8,        // passers
  lift: 2,                          // dribblers: worth of a ball popped up to carry
  keepLove: 0.15, catchLove: 1.1, softGoal: 0.15,
  scoop: 0.5, scoopRoom: 0.4, scoopFast: 450, scoopAcross: 330,         // lifting a rolling ball onto the roof: worth, and seconds needed before an opponent arrives
  owns: 0.5,
  viaPad: 0, viaMin: 0.8,             // pads on the way to a shot
  kv: 700, ka: 0.1, kf: 0.14, kaim: 70, kaim9: 82,    // kickoff of the very best: speed at the fast flip, its angle, seconds left at the last flip; how far off centre (dead centre flies straight in)
  catchTop: 0,                        // the very best like carrying the ball too
  deepPlan: 1, deepTune: 2.5, deepBias: 0,
  deep: 1, deepFrom: 6.5, deepOver: 0.8,  // weight of the learned judgement of what a touch leads to (after.ts), from which skill, and how gradually
  team: 1, teamBig: 0, teamFrom: 6.5, teamOver: 0.8, teamPlan: 1, teamTune: 2.5,   // the same with teammates, in 2v2; teamBig: share of it in 3v3 (off: 54% against its old self in 200 matches is not a clear gain)
  // with a person in the team: head start for the person who goes for the ball, seconds; extra cost of being beaten as last man; how often it may still forget its role;
  // passing to the person, and how much of its own shot that is worth; seconds ahead at which it steers clear of the person; leaving it to the person fades out from 1000 to humDeep units inside the own half
  humGo: 0.6, humLose: 0.3, humLazy: 0.3, humPass: 0.5, humUnselfish: 0.2, humClear: 0.45, humDeep: 3000, humHome: 0,
  saveHigh: [[2.1, 0], [2.96, 0.35], [3.02, 0.65], [4.7, 0.9], [5.5, 1]] as [number, number][], saveAir: [[4.7, 0], [5.5, 0.32], [6.3, 0.9], [7.3, 1]] as [number, number][],
  duel: 0.12,                         // an opponent this many seconds behind (or ahead) at the ball counts as a 50/50 (only where deep is on), 0 = off
  huntRest: 60, huntT: 3,             // demolishers: ticks between hunts, seconds to the prey
};
