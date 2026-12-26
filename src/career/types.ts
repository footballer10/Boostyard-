// Every shape used by the career. The save is plain JSON: no classes, no functions, no dates.
import type { Style, Weakness } from '../bots/types';
import type { ArenaId, CarLook, ModeId } from '../game/types';
import type { Rules } from '../sim/world';
import type { RankedState } from './ranked';
import type { SceneFacts } from './scenes';

export type { Style, Weakness };
export type Size = 1 | 2 | 3;
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export type ItemKind = 'body' | 'paint' | 'accent' | 'wheels' | 'trail' | 'explosion' | 'decal' | 'plate' | 'topper';
export interface Item { blurb?: string; kind: ItemKind; id: string; key: string; name: string; rarity: Rarity }   // key = `${kind}:${id}`, the form stored in save.owned

// Same fields as the bots' own profile, plus who it is and what it looks like. level is 1..10 and may be a fraction.
export interface BotDriver { id: string; name: string; level: number; style: Style; weakness: Weakness; look: CarLook; lookWords: string; captain?: boolean }

export type Metric = 'goals' | 'assists' | 'saves' | 'epicSaves' | 'shots' | 'touches' | 'passes' | 'clears' | 'steals' | 'demos' | 'demoed' | 'bumps' | 'aerialGoals' | 'aerialTouches'
  | 'longGoals' | 'wallGoals' | 'bankGoals' | 'flipGoals' | 'doubleTaps' | 'ownGoals' | 'boostUsed' | 'bigPads' | 'smallPads' | 'padsStolen' | 'distance' | 'supersonicTime' | 'airTime'
  | 'wallTime' | 'ceilingTime' | 'slideTime' | 'ballTime' | 'flips' | 'kickoffWins' | 'flipResets' | 'score';
// Adding-up numbers for one car in one match. Units: seconds, metres, boost points (100 = a full tank).
// ballTime: seconds as the last car to touch the ball. kickoffWins: first touches after kickoff. outcome.ts fills all this in from the match.
export type PlayerMatchStats = Record<Metric, number> & {
  topBallSpeed: number;    // hardest hit, km/h
  fastestGoal: number;     // fastest goal scored, km/h (0 = none)
  topCarSpeed: number;     // km/h
  mvp: boolean;            // best score on the pitch
};
export interface GoalRecord {
  t: number;               // match clock seconds played when it went in (0 = kickoff). Overtime keeps counting up.
  us: boolean;             // counts for the player's team
  by: 'me' | 'mate' | 'opp';
  assistMe?: boolean;      // the player set it up
  aerial?: boolean; long?: boolean; own?: boolean;
  speed?: number;          // km/h
}
export interface MatchResult {
  us: number; them: number;          // final score, including any starting score
  points?: boolean;                  // demolition and king: us and them only say who won, there are no goals
  overtime: boolean;
  seconds: number;                   // match clock seconds played
  forfeit?: boolean;                 // the player left: counts as a loss
  me: PlayerMatchStats;
  mates: PlayerMatchStats[];         // same order as setup.teammates
  opponents: PlayerMatchStats[];     // same order as setup.opponents
  goals: GoalRecord[];               // in order
  possession: number;                // 0..1, share of touches time for the player's team
}

export interface Twist {
  id: string; name: string; text: string;
  rules?: Partial<Rules>; minutes?: number;
  startScore?: [number, number];     // [us, them]
  teammatesMissing?: number;
  goalLimit?: number;                // first team to this many goals wins at once
  ease: number;                      // how many bot levels the opponents drop to make up for it (negative = they rise)
  coins: number;                     // coin multiplier for playing with it
  minSize?: Size;
}

export type Source = 'league' | 'playin' | 'semi' | 'lucky' | 'final' | 'boss' | 'showdown' | 'friendly' | 'cup' | 'endless' | 'daily';
export interface Fixture {
  id: string; source: Source; opp: string;   // team id, see getTeam
  label: string;                              // "Round 3 of 7", "Semi-final"
  size: Size; arena: ArenaId; minutes: number;
  twist?: string; mode?: ModeId;              // mode left out = normal car soccer
  round: number;
}
export interface TeamPlayer { name: string; role: string }
export interface TeamInfo {
  id: string; name: string; short: string; motto: string; style: Style; weakness: Weakness;
  strength: number;                  // -1 (weakest in the division) .. 1 (strongest), bosses 1.2 or more
  colors: [string, string];          // main, trim
  players: string[];                 // captain first
  division: number;                  // home division, -1 for made-up teams
  boss?: boolean;
}
export interface GoalOffer { id: string; text: string; tier: 1 | 2 | 3; coins: number; xp: number }
export interface Briefing {
  title: string; kicker: string;     // kicker: small line above the title
  intro: string;                     // what is at stake
  opponent: { name: string; motto: string; style: Style; styleText: string; strengthText: string; stars: number; record: string };
  tip: string;                       // how to beat them (clearer after scouting)
  quote?: { who: string; text: string };
  twistText?: string; contractText?: string; sponsorText?: string;
}
export interface MatchSetup {
  id: string;                        // hand it back to applyResult unchanged
  fixture: Fixture;
  arena: ArenaId; mode: ModeId; size: Size; minutes: number;
  rules: Partial<Rules>;
  twist: Twist | null;
  goals: GoalOffer[];
  team: TeamInfo;
  opponents: BotDriver[]; teammates: BotDriver[];
  startScore: [number, number]; goalLimit: number;   // goalLimit 0 = none
  colors: { us: [string, string]; them: [string, string] };
  briefing: Briefing;
  level: number;                     // average opponent level, for the skill rating
  mateEdge: number;                  // how much the teammates help or hurt, in levels per car
  seed: number;                      // for kickoffs and bots
}

export type AttrId = 'pace' | 'shooting' | 'defence' | 'aerial' | 'teamwork';
export type Attrs = Record<AttrId, number>;
export interface Mate {
  id: string; name: string; bio: string; personality: string; style: Style;
  attrs: Attrs; potential: number;   // attributes 1..99, potential = the highest overall they can reach
  mood: number; chemistry: number;   // 0..100
  fee: number; matches: number; goals: number; joined: number;   // joined: division index
}

export type Buff = 'sharp' | 'scouted' | 'doubleGoals' | 'fired-up';
export type Effect =
  | { k: 'coins' | 'xp' | 'fans' | 'mood' | 'chem'; n: number }
  | { k: 'mateMood' | 'mateAttr'; n: number; attr?: AttrId }          // the teammate the event is about
  | { k: 'buff'; buff: Buff } | { k: 'twist'; twist: string } | { k: 'item'; rarity: Rarity } | { k: 'join'; mate: string }
  | { k: 'chance'; p: number; win: Effect[]; lose: Effect[]; winText: string; loseText: string };
export interface EventOption { id: string; label: string; hint: string; text: string; effects: Effect[]; cost?: number }
export interface StoryEvent { id: string; title: string; text: string; options: EventOption[]; mate?: string }

export type ActivityKind = 'train' | 'drill' | 'sponsor' | 'friendly' | 'contract' | 'scout' | 'rest' | 'fans' | 'skip';
export interface Activity {
  id: string; kind: ActivityKind; title: string; text: string; reward: string;
  cost: number; affordable: boolean;
  needsMate?: boolean; attr?: AttrId;      // training: pass { mate } to chooseActivity
}
export type DrillSkill = 'shooting' | 'saving' | 'aerials' | 'dribbling' | 'driving';

export type NewsKind = 'story' | 'coins' | 'xp' | 'level' | 'unlock' | 'title' | 'achievement' | 'challenge' | 'mate' | 'rival' | 'table' | 'goal' | 'sponsor' | 'contract' | 'cup' | 'record' | 'info' | 'bad';
export interface News { kind: NewsKind; title: string; text: string; item?: Item; good: boolean }

export type Phase = 'season' | 'playin' | 'semi' | 'lucky' | 'final' | 'boss' | 'done';
export type Medal = 'none' | 'bronze' | 'silver' | 'gold';
export interface TableResult { r: number; a: string; b: string; ga: number; gb: number; ot: boolean }
export interface TableRow { pos: number; id: string; name: string; short: string; colors: [string, string]; me: boolean; p: number; w: number; otw: number; otl: number; l: number; gf: number; ga: number; gd: number; pts: number; form: string }
export interface StoryCard { id: string; kind: 'division' | 'boss' | 'chapter' | 'medal' | 'ending'; title: string; text: string; who: string; arena?: ArenaId }

export interface SponsorDeal { id: string; name: string; metric: Metric | 'wins'; target: number; progress: number; matchesLeft: number; coins: number }
export interface Contract { goal: string; text: string; stake: number; pays: number }   // goal: a match goal id
export interface CareerState {
  division: number; prestige: number; phase: Phase; round: number;
  teams: string[];                  // the seven league rivals, in the order the player meets them
  results: TableResult[];
  cards: StoryCard[];               // story cards waiting to be read
  event: string | null;            // story event waiting for a choice
  eventMate: string | null;
  activityDone: boolean; activitySeed: number;
  side: { opps: string[]; round: number; mode: ModeId } | null; sideDone: number;   // friendly cup in progress
  drill: DrillSkill | null;
  opp: string | null;               // playoff opponent
  slips: number;                    // playoff or boss losses this division
  bossLosses: number;
  steps: number;                    // counts every match and choice, seeds the next ones
  medals: Medal[];
  nemesis: string | null;
  rival: string | null;             // the one rival who follows you all the way (first climb only)
  duel: '' | 'ready' | 'won' | 'lost';   // the rival showdown before the final of division 7
  scenes: { id: string; f: SceneFacts }[]; sceneStep: number;   // scenes seen, with the facts of that moment; sceneStep: value of steps at the last one
  seenEvents: string[];
  wins: number; losses: number; startPos: number;   // this division; startPos: league finish, 0 before
  finished: boolean;                // world championship won at least once
  history: { division: number; prestige: number; medal: Medal; pos: number; w: number; l: number }[];
}
export interface RivalMemory { w: number; l: number; gf: number; ga: number; streak: number; last: string; lastDivision: number; grudge: number; adapted: boolean }
export interface SumStats extends Record<Metric, number> { matches: number; wins: number; losses: number; overtimeWins: number; seconds: number; mvps: number; goalsFor: number; goalsAgainst: number; hatTricks: number; cleanSheets: number; comebacks: number }
export interface Records { mostGoals: number; mostSaves: number; mostAssists: number; mostDemos: number; mostTouches: number; fastestGoal: number; topBallSpeed: number; topCarSpeed: number; biggestWin: number; quickestGoal: number; longestStreak: number; bestComeback: number; mostScore: number; mostSupersonic: number }
export type StatBucket = 'all' | 'career' | 'quick' | 'cup' | 'endless' | 'online' | 's1' | 's2' | 's3';
export interface EndlessRun { seed: number; stage: number; hearts: number; streak: number; coins: number; twist: string | null; choosing: boolean }
export interface CupRun { id: string; round: number; seed: number }
export interface ChallengeState { key: string; progress: number[]; claimed: boolean[] }

export interface Save {
  version: number; name: string; created: string; seed: number;
  xp: number; coins: number; fans: number;
  rating: number; ratingMatches: number; ratingPeak: number;
  fixedLevel: number;               // 0 = follow the player, 1..10 = always this level
  owned: string[]; titles: string[]; title: string; look: CarLook;
  roster: Mate[]; lineup: string[]; released: string[];
  career: CareerState;
  rivals: Record<string, RivalMemory>;
  buffs: Buff[]; nextTwist: string | null;
  sponsor: SponsorDeal | null; contract: Contract | null;
  stats: Record<StatBucket, SumStats>; records: Records; streak: number;
  feats: Record<string, number>;
  achievements: Record<string, number>;     // id -> highest tier reached (1..)
  goalsDone: Record<string, number>;        // match goal id -> times completed
  daily: ChallengeState; weekly: ChallengeState; dailyMatch: { key: string; best: number; done: boolean };
  days: { last: string; streak: number; best: number };
  shop: { bought: string[] };
  coinsEarned: number;
  drops: number;                    // matches since the last drop
  cup: CupRun | null; cupWins: Record<string, number>;
  endless: { run: EndlessRun | null; best: number; bestStreak: number; runs: number };
  ranked: RankedState;
  applied: string;                  // id of the last match counted, so a result is never counted twice
}

export interface CoinLine { label: string; coins: number }
export interface ResultReport {
  won: boolean; score: string; headline: string;
  xp: number; coins: number; coinLines: CoinLine[]; xpLines: { label: string; xp: number }[];
  levelBefore: number; levelAfter: number;
  goals: { offer: GoalOffer; done: boolean; value: number; target: number }[];
  unlocks: Item[]; titles: string[];
  news: News[];
  quote?: { who: string; text: string };
  duplicate?: boolean;              // this result was already counted; nothing changed
}
