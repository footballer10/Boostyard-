// What the "Play with friends" screen needs. lobby-bridge.ts provides it from src/net/lobby.ts; the test page has a pretend one.
import type { MatchOutcome, MatchRequest } from '../game/api';
import type { ArenaId, CarLook, ModeId, Team } from '../game/types';

export interface LobbyMe { name: string; look: CarLook; title?: string }
export interface LobbyPlayer extends LobbyMe { id: string; team: Team; ready: boolean; host: boolean; me: boolean; ping: number; here: boolean /* false while the connection is lost and may come back */ }
export interface LobbySettings { mode: ModeId; size: 1 | 2 | 3; arena: ArenaId | 'any'; minutes: number; botLevel: number; fill: boolean /* bots take empty places */ }
export interface LobbyState { code: string; link: string; players: LobbyPlayer[]; settings: LobbySettings; chat: { from: string; team: Team; text: string }[]; phase: 'waiting' | 'playing'; route: '' | 'direct' | 'relay'; notice: string; canStart: boolean }
export interface Lobby {
  readonly state: LobbyState; onChange: (() => void) | null; onClosed: ((why: string) => void) | null;
  onStart: ((r: MatchRequest, net: unknown) => void) | null;    // for everyone; info.me is already set for this player
  onPromote: ((net: unknown) => void) | null;                   // this player takes over as host in the middle of a match
  onSeat: ((slot: number, name: string) => void) | null;        // a player took over a bot's car
  onEnded: (() => void) | null;                                 // the host stopped the match before full time
  rejoin(): void;                                               // back into the match that is still being played
  setTeam(t: Team): void; setReady(on: boolean): void; say(text: string): void; finished(o: MatchOutcome): void; leave(): void;
  change(s: Partial<LobbySettings>): void; kick(id: string): void; start(): void;      // host only
}
export interface LobbyService { create(me: LobbyMe, settings: LobbySettings): Promise<Lobby>; join(code: string, me: LobbyMe): Promise<Lobby> }   // both reject with an Error whose message can be shown
