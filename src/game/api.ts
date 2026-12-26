// The line between the menus (src/ui) and the running game (src/game). Menus only use what is here.
import type { BotProfile } from '../bots/types';
import type { Rules } from '../sim/world';
import type { CarStats, Goal } from './match';
import type { Clip } from './recorder';
import type { NetLink } from './session';
import type { Settings } from './settings';
import type { ArenaId, CarInfo, CarLook, ModeId, Team } from './types';

export interface PlayerSlot { info: CarInfo; profile?: BotProfile; taunts?: Partial<Record<'onGoal' | 'onSave' | 'onLoss' | 'greeting', string[]>>; remote?: string /* player id online */; voice?: boolean /* a captain, rival or boss who talks during the match */ }
export interface MatchRequest {
  arena: ArenaId; mode: ModeId; minutes: number; slots: PlayerSlot[];       // exactly one slot has info.me (or none = watch bots play)
  rules?: Partial<Rules>; startScore?: [number, number]; goalLimit?: number; noOvertime?: boolean;
  teamNames?: [string, string]; teamColors?: [string, string]; title?: string;   // shown on the scoreboard and intro
  objectives?: { id: string; text: string; check?: (o: LiveStats) => { done: boolean; failed?: boolean; progress?: string } }[];
  kind: 'quick' | 'career' | 'cup' | 'daily' | 'endless' | 'ranked' | 'online' | 'free' | 'drill' | 'tutorial' | 'watch';
  drill?: string; tutorial?: string; music?: boolean; trial?: TrialRun;
}
// A time trial: the ghost to race, and what to do with every finished run.
export interface TrialRun { best: number; ghost?: Clip; ghostSplits?: number[]; tint?: [number, number, number]; keep?: boolean /* always race this ghost, also after a faster run */; onFinish(ms: number, splits: number[], clip: Clip): void }
export interface LiveStats { me: CarStats; mine: number; theirs: number; clock: number; overtime: boolean; all: CarStats[]; time: number }
export interface MatchOutcome {
  finished: boolean;                        // false when the player left early
  score: [number, number]; winner: Team | -1; myTeam: Team; overtime: boolean; goals: Goal[];
  slots: PlayerSlot[]; stats: CarStats[]; seconds: number; mvp: number;     // index into slots
  worstDeficit: number;                     // biggest number of goals my side was behind
  objectives: { id: string; done: boolean }[];
  drill?: { medal: 0 | 1 | 2 | 3; score: number; best: boolean };
  points?: boolean;                         // the score counts points, not goals (demolition and king)
}

// What the HUD needs, refreshed every drawn frame. The object is reused: read it, don't keep it.
export interface HudState {
  phase: 'intro' | 'countdown' | 'play' | 'goal' | 'replay' | 'over' | 'free' | 'drill';
  score: [number, number]; clock: string; overtime: boolean; lastTen: boolean; timed: boolean;
  boost: number; boosting: boolean; unlimited: boolean; speed: number; supersonic: boolean; canFlip: boolean; inAir: boolean; ballCam: boolean;
  me: number;                               // index of my car, -1 when watching
  cars: { name: string; team: Team; boost: number; demoed: boolean; me: boolean; bot: boolean; respawn: number; ping?: number; sx: number; sy: number; onScreen: boolean; dist: number }[]; // sx, sy = name tag position 0..1
  ball: { sx: number; sy: number; onScreen: boolean; angle: number; dist: number; height: number };   // angle for the off-screen arrow, radians clockwise from up
  fps: number; ping: number; showScores: boolean; skipHold: number /* 0..1 while holding to skip a replay */;
  objectives: { text: string; done: boolean; failed: boolean; progress: string }[];
  item?: { id: string; name: string; ready: boolean; wait: number; active: number };   // power-up mode: held item, seconds until the next one, seconds left of a running one
  mode?: { id: 'derby' | 'king' | 'homing'; car: number /* index of the wanted car, or the one with the ball, -1 = nobody */; roof: boolean; target: number; rally: number; team: Team | -1 };
  stats?: CarStats[];                       // same order as cars
  hint: string;                             // short tutorial or tip line, '' for none
  trial?: { name: string; ms: number; ring: number; rings: number; delta: string; ahead: boolean; best: number; medal: number; state: 'ready' | 'go' | 'end'; targets: number[] };      // time trials; times in milliseconds
  drill?: { name: string; time: number; attempt: number; attempts: number; score: number; targets: string };
}
export type HudEvent =
  | { type: 'intro'; request: MatchRequest } | { type: 'count'; n: number } | { type: 'goal'; goal: Goal; scorer: string; assist: string; mine: boolean }
  | { type: 'award'; text: string; points: number } | { type: 'feed'; text: string; team: Team | -1 } | { type: 'call'; from: string; team: Team; text: string }
  | { type: 'banner'; text: string; sub?: string; tone: 'info' | 'good' | 'bad' | 'epic' } | { type: 'replay'; on: boolean; goal?: Goal; scorer?: string }
  | { type: 'final' } | { type: 'overtime' } | { type: 'over'; outcome: MatchOutcome } | { type: 'flipReady' };
export interface HudApi { show(on: boolean): void; update(s: HudState): void; event(e: HudEvent): void; resize?(): void }

export interface GameApi {
  settings: Settings; applySettings(): void;                                  // call after changing settings: saves and applies at once
  play(r: MatchRequest, net?: NetLink | null): Promise<MatchOutcome>;                              // hides menus, resolves after the final whistle celebration or when the player leaves
  pause(on: boolean): void; restart(): void; leave(): void;                  // used by the pause menu
  onPause: (() => void) | null;                                              // game asks the UI to open the pause menu
  watchClip(c: Clip): Promise<void>;                                         // replay viewer with its own controls
  lastRecording(): Clip | null;                                              // whole last match, for the viewer
  highlights(): Clip[];                                                      // best moments of the last match, ready to save
  audio: { ui(kind: string): void; music(track: string | null): void };
  keyboard: { onAny: ((code: string, down: boolean) => void) | null; enabled: boolean };
  backdrop(on: boolean, look?: CarLook): void;                               // live arena camera flight behind the main menu
}
