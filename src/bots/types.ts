// What the rest of the game needs to know about bots.
export type Style = 'balanced' | 'chaser' | 'keeper' | 'demo' | 'aerial' | 'dribbler' | 'passer' | 'thief';
export type Weakness =
  | 'slowTurnaround'        // needs a long time to get back after an attack
  | 'overcommits'           // goes for balls it can't win
  | 'boostHungry'           // leaves its post for big boost pads
  | 'weakAerial'            // high balls are safe against it
  | 'nearPostGap'           // stands too far to the far side of its goal
  | 'panicsUnderPressure'   // rushed touches when someone is close
  | 'jumpsEarly'            // leaves the ground too soon, so low balls slip under it
  | 'weakLeft'              // shoots badly when the ball is on its left
  | 'sleepyKickoff';        // slow off the line at kickoff
export const WEAKNESSES: Weakness[] = ['slowTurnaround', 'overcommits', 'boostHungry', 'weakAerial', 'nearPostGap', 'panicsUnderPressure', 'jumpsEarly', 'weakLeft', 'sleepyKickoff'];
export const STYLES: Style[] = ['balanced', 'chaser', 'keeper', 'demo', 'aerial', 'dribbler', 'passer', 'thief'];

export interface BotProfile {
  level: number;            // 1..10, fractions allowed
  style: Style;
  weakness?: Weakness;
  aggression?: number;      // 0 careful, 0.5 normal, 1 all in
  seed?: number;
}
// Quick command from the human teammate.
export type Call = 'mine' | 'yours' | 'pass' | 'defend' | 'boost' | null;

export const LEVEL_NAMES: string[] = ['Learner', 'Rookie', 'Regular', 'Club', 'Skilled', 'Expert', 'Elite', 'Master', 'Champion', 'Legend'];
export const STYLE_NAMES: Record<Style, string> = {
  balanced: 'All-rounder', chaser: 'Ball chaser', keeper: 'Goalkeeper', demo: 'Demolisher', aerial: 'Aerial specialist', dribbler: 'Dribbler', passer: 'Passer', thief: 'Boost thief',
};
export const WEAKNESS_TIPS: Record<Weakness, string> = {
  slowTurnaround: 'Slow to turn back. Hit it past them and go.', overcommits: 'Dives in on everything. Wait, then go around.',
  boostHungry: 'Leaves the goal for big boost pads. Shoot when they go.', weakAerial: 'Struggles in the air. Send it high.',
  nearPostGap: 'Leaves the near post open.', panicsUnderPressure: 'Rushes when you get close. Press them.',
  jumpsEarly: 'Jumps too soon. Keep the ball low.', weakLeft: 'Shoots badly from their left side. Push them there.',
  sleepyKickoff: 'Slow at kickoff. Go fast and take it.',
};
