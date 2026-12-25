// Fits the online lobby (src/net/lobby.ts) to the "Play with friends" screen. Loaded only when that screen connects.
import { Lobby as NetLobby } from '../net/lobby';
import type { Lobby, LobbyService, LobbyState } from './lobby-api';
import { botSlot, CAST, shuffled } from './screens/common';

function wrap(n: NetLobby): Lobby {
  let cast = shuffled(CAST), k = 0; n.botFor = (level, team) => botSlot(0, team, cast[k++ % cast.length], level);
  const l: Lobby = {
    onChange: null, onStart: null, onClosed: null, onPromote: null, onEnded: null, onSeat: null,
    get state(): LobbyState {
      const s = n.settings;
      return { code: n.code, link: n.link, settings: { mode: s.mode, size: s.size, arena: s.arena, minutes: s.minutes, botLevel: s.botLevel, fill: s.fillBots }, players: n.members.map((m) => ({ id: m.id, name: m.name, look: m.look, title: m.title, team: m.team, ready: m.ready, host: m.host, me: m.id === n.id, ping: m.ping, here: m.online })),
        chat: n.chat.map((c) => ({ from: c.system ? '' : c.from, team: c.team, text: c.text })), phase: n.running ? 'playing' : 'waiting', route: n.me?.via || '', notice: n.state === 'reconnecting' ? 'Connection lost. Trying to get back in...' : '', canStart: n.canStart };
    },
    setTeam: (t) => n.setTeam(t), setReady: (on) => n.setReady(on), say: (t) => n.sendChat(t), kick: (id) => n.kick(id), leave: () => n.leave(), finished: (o) => {
      // a host who leaves mid-match hands it over, so the others can play on
      if (!o.finished && n.isHost && n.members.some((m) => m.online && m.id !== n.id)) { n.leave(); l.onClosed?.('Another player runs the match now. You can join again with the same code.'); return; }
      n.backToLobby(!o.finished);
    }, rejoin: () => n.rejoin(), start: () => { cast = shuffled(CAST); k = 0; n.start(); },
    change: (x) => { const { fill, ...rest } = x; n.setSettings({ ...rest, ...(fill === undefined ? {} : { fillBots: fill }) }); },
  };
  n.onChange = n.onChat = () => l.onChange?.(); n.onStart = (r, net) => l.onStart?.(r, net); n.onClosed = (why) => l.onClosed?.(why); n.onPromote = (p) => l.onPromote?.(p); n.onSeat = (i, name) => l.onSeat?.(i, name); n.onEnded = () => l.onEnded?.(); return l;
}
export const lobbyService: LobbyService = {
  create: async (me, s) => { const { fill, ...rest } = s; return wrap(await NetLobby.create(me, { ...rest, fillBots: fill })); }, join: async (code, me) => wrap(await NetLobby.join(code, me)),
};
