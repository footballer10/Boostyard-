// What the "Play with friends" screen needs from the online code. src/net/lobby.ts exports `lobbyService: LobbyService`.
// The screen (and its main menu entry) appears by itself as soon as that file exists.
import type { MatchOutcome, MatchRequest } from '../game/api';
import type { ArenaId, CarLook, ModeId, Team } from '../game/types';

export interface LobbyMe { name: string; look: CarLook; title?: string }
export interface LobbyPlayer extends LobbyMe { id: string; team: Team; ready: boolean; host: boolean; me: boolean; ping: number; here: boolean /* false while the connection is lost and may come back */ }
export interface LobbySettings { mode: ModeId; size: 1 | 2 | 3; arena: ArenaId | 'any'; minutes: number; twist: string; botLevel: number; fill: boolean /* bots take empty places */ }
export interface LobbyState {
  code: string; link: string; players: LobbyPlayer[]; settings: LobbySettings; chat: { from: string; team: Team; text: string; at: number }[];
  phase: 'waiting' | 'playing'; route: '' | 'direct' | 'server' | 'relay';      // how this player is connected
  notice: string;                                                              // short plain line for trouble, '' for none
}
export interface Lobby {
  readonly state: LobbyState;                    // replaced or changed, then onChange is called
  onChange: (() => void) | null;
  onStart: ((r: MatchRequest) => void) | null;   // called for everyone; the request already has info.me and remote set for this player. The screen then calls game.play(r).
  onClosed: ((why: string) => void) | null;      // the lobby ended or this player was removed
  setTeam(t: Team): void; setReady(on: boolean): void; say(text: string): void;
  change(s: Partial<LobbySettings>): void;       // host only
  kick(id: string): void;                        // host only
  start(r: MatchRequest): void;                  // host only: sends the match to everyone
  finished(o: MatchOutcome): void;               // this player is back from the match
  leave(): void;
}
export interface LobbyService {
  create(me: LobbyMe, settings: LobbySettings): Promise<Lobby>;                // reject with an Error whose message can be shown to the player
  join(code: string, me: LobbyMe): Promise<Lobby>;
}
