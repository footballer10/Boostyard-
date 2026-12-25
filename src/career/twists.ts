// Match twists. Everything here is only rules, minutes and starting score, so the match code needs no special cases.
import type { Size, Twist } from './types';
import { rng } from './rng';
export const TWISTS: Twist[] = [
  { id: 'lowgrav', name: 'Low Gravity', text: 'Everything floats. Jump early and be patient.', rules: { gravity: 340 }, ease: 0, coins: 1.2 },
  { id: 'heavygrav', name: 'Heavy Day', text: 'Gravity is up by half. Keep it on the ground.', rules: { gravity: 975 }, ease: 0, coins: 1.2 },
  { id: 'fastball', name: 'Fast Ball', text: 'The ball flies off your bumper. So does everything else.', rules: { hitPower: 1.35, ballMaxSpeed: 7500, ballDrag: 0.01 }, ease: 0, coins: 1.2 },
  { id: 'doubleboost', name: 'Double Boost', text: 'Boost lasts twice as long for everyone.', rules: { boostUse: 50 / 3, startBoost: 66 }, ease: 0, coins: 1.1 },
  { id: 'endlessboost', name: 'Bottomless Tank', text: 'Nobody ever runs out of boost. Nobody.', rules: { unlimitedBoost: true, startBoost: 100 }, ease: 0, coins: 1.15 },
  { id: 'nopads', name: 'No Boost Pads', text: 'You start each kickoff with a full tank. That is all you get.', rules: { pads: false, startBoost: 100 }, ease: 0, coins: 1.25 },
  { id: 'short', name: 'Short Match', text: 'Two minutes. No time to warm up.', minutes: 2, ease: 0, coins: 0.9 },
  { id: 'bigball', name: 'Bigger Ball', text: 'Someone over-inflated it. The goal has not grown to match.', rules: { ballRadius: 140, ballMass: 40 }, ease: 0, coins: 1.15 },
  { id: 'smallball', name: 'Smaller Ball', text: 'The good ball is at the cleaner\'s. Aim carefully.', rules: { ballRadius: 68, ballMass: 24 }, ease: 0, coins: 1.2 },
  { id: 'bouncy', name: 'Bouncy Ball', text: 'It bounces like it has somewhere to be.', rules: { ballBounce: 0.85 }, ease: 0, coins: 1.15 },
  { id: 'heavyball', name: 'Cannonball', text: 'The ball is twice as heavy. Hit it properly or not at all.', rules: { ballMass: 60 }, ease: 0, coins: 1.2 },
  { id: 'mandown', name: 'Team Mate Missing', text: 'One of yours overslept. You are a car short.', teammatesMissing: 1, ease: 1.2, coins: 1.5, minSize: 2 },
  { id: 'behind', name: 'A Goal Behind', text: 'A paperwork problem means you start 0-1 down.', startScore: [0, 1], ease: 0.6, coins: 1.35 },
  { id: 'target', name: 'Target On Your Back', text: 'You start 1-0 up, and they are furious about it.', startScore: [1, 0], ease: -0.6, coins: 1.2 },
  { id: 'dodgems', name: 'Dodgems', text: 'Any solid hit wrecks a car, and wrecks come back quickly.', rules: { demos: 'contact', respawn: 1.5 }, ease: 0, coins: 1.2 },
  { id: 'bumpers', name: 'Rubber Bumpers', text: 'Nobody can be wrecked, but bumps send cars flying.', rules: { demos: 'off', bumpPower: 2.2 }, ease: 0, coins: 1.15 },
  { id: 'springs', name: 'Spring Shoes', text: 'Jumps are half as strong again.', rules: { jumpPower: 1.5 }, ease: 0, coins: 1.1 },
  { id: 'rockets', name: 'Rocket Fuel', text: 'Boost pushes much harder and burns faster.', rules: { boostPower: 1.5, boostUse: 45 }, ease: 0, coins: 1.15 },
  { id: 'firstto3', name: 'First to Three', text: 'Three goals wins it at once. Otherwise the clock decides.', goalLimit: 3, minutes: 5, ease: 0, coins: 1.1 },
  { id: 'golden', name: 'Golden Goal', text: 'The next goal wins. Yes, the very next one.', goalLimit: 1, minutes: 5, ease: 0, coins: 0.8 },
  { id: 'moonball', name: 'Moonball', text: 'Low gravity and a big soft ball. Dreamy, until it lands on you.', rules: { gravity: 400, ballRadius: 125, ballBounce: 0.75 }, ease: 0, coins: 1.25 },
];
// Only for the rival showdown, never handed out at random.
export const SHOWDOWN: Twist = { id: 'showdown', name: 'The Last Page', text: 'One against one, first to five, ten minutes at most. Full tanks at every kickoff, and the ball comes off the bumper harder.', rules: { startBoost: 100, hitPower: 1.2 }, goalLimit: 5, minutes: 10, ease: 0.2, coins: 1.5 };
const map = new Map([...TWISTS, SHOWDOWN].map((t) => [t.id, t]));
export const getTwist = (id?: string | null): Twist | null => (id && map.get(id)) || null;
// Twists handed out at random in the league. Golden goal is kept for cups, daily matches and endless mode.
export function randomTwist(size: Size, ...seed: (string | number)[]): string {
  return rng('twist', ...seed).pick(TWISTS.filter((t) => (t.minSize || 1) <= size && t.id !== 'golden')).id;
}
