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
  boostCost: 0.0,
};
