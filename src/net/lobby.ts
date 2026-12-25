import type { MatchRequest, PlayerSlot } from '../game/api';
import type { ArenaId, CarLook, ModeId, Team } from '../game/types';
import type { BotProfile } from '../bots/types';
import { NetPlay } from './play';
import type { Wire } from './play';
import type { Conn, DualTransport } from './transport/transport-dual';

// A group of friends behind a short code. One player hosts; the others connect straight to the host, or through a relay.
export interface Member { id: string; name: string; look: CarLook; title?: string; team: Team; ready: boolean; online: boolean; host: boolean; ping: number; via: '' | 'direct' | 'relay' }
export interface LobbySettings { arena: ArenaId | 'any'; mode: ModeId; size: 1 | 2 | 3; minutes: number; botLevel: number; fillBots: boolean }
export interface ChatLine { from: string; team: Team; text: string; system?: boolean }
export interface Me { name: string; look: CarLook; title?: string }
type Msg = { k: string; [x: string]: any };
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', ARENAS: ArenaId[] = ['sunset', 'neon', 'snow', 'canyon', 'orbital', 'reef', 'garden', 'volcano'];
export const makeCode = () => Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
const pid = () => { try { let p = sessionStorage.getItem('boostyard.pid'); if (!p) sessionStorage.setItem('boostyard.pid', (p = Math.random().toString(36).slice(2, 12))); return p; } catch { return Math.random().toString(36).slice(2, 12); } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const text = (s: unknown, n: number) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').slice(0, n);

export class Lobby {
  code = ''; id = pid(); isHost = false; members: Member[] = []; settings: LobbySettings = { arena: 'any', mode: 'soccar', size: 2, minutes: 5, botLevel: 5, fillBots: true }; chat: ChatLine[] = [];
  state: 'connecting' | 'lobby' | 'match' | 'reconnecting' | 'closed' = 'connecting';
  onChange: (() => void) | null = null; onChat: ((l: ChatLine) => void) | null = null; onStart: ((r: MatchRequest, net: NetPlay) => void) | null = null; onClosed: ((why: string) => void) | null = null;
  botFor: ((level: number, team: Team, n: number) => PlayerSlot) | null = null;     // the menus supply bot names and looks
  onSeat: ((slot: number, name: string) => void) | null = null;      // a player took over a bot's car
  onEnded: (() => void) | null = null;      // the host stopped the match before full time
  running = false;                          // a match is being played, with or without me
  net: NetPlay | null = null; private t!: DualTransport; private conns = new Map<string, Conn>(); private up: Conn | null = null; private req: MatchRequest | null = null; private slotOf: Record<string, number> = {}; private timer = 0; private lost = new Map<string, number>(); private recovering = false;
  private constructor(private meInfo: Me) {}

  static async create(me: Me, settings?: Partial<LobbySettings>): Promise<Lobby> {
    const l = new Lobby(me); await l.open(); Object.assign(l.settings, settings);
    for (let i = 0; ; i++) { l.code = makeCode(); try { await l.t.claim('room:' + l.code); break; } catch (e) { if (i > 4) throw e; } }
    l.becomeHost(); l.members = [l.member(l.id, me, 0, true)]; l.state = 'lobby'; l.changed(); return l;
  }
  static async join(code: string, me: Me): Promise<Lobby> {
    const l = new Lobby(me); l.code = cleanCode(code); if (l.code.length !== 4) throw new Error('A code has 4 letters or numbers.');
    await l.open();
    try { await l.dial(10000); } catch (e) { l.t.close(); throw new Error((e as { type?: string }).type === 'peer-unavailable' ? 'No game found with that code. Check it with your friend.' : 'Found no way to connect. Check your internet and try again.'); }
    await new Promise<void>((ok, no) => { const t = setTimeout(() => no(new Error('The other side did not answer. Try again.')), 8000), old = l.onChange; l.onChange = () => { old?.(); if (l.state !== 'connecting') { clearTimeout(t); l.onChange = null; ok(); } }; l.onClosed = (w) => { clearTimeout(t); no(new Error(w)); }; });
    l.onClosed = null; return l;
  }
  private async open() { addEventListener('pagehide', this.bye); /* before the transport's own listener, so the goodbye still gets out */ /* ?net=local joins tabs of one browser without internet, for testing */ this.t = new URLSearchParams(location.search).get('net') === 'local' ? new (await import('./transport/transport-local')).LocalTransport() : new (await import('./transport/transport-dual')).DualTransport(); try { await Promise.race([this.t.open(), sleep(14000).then(() => { throw new Error('timeout'); })]); } catch { this.t.close(); removeEventListener('pagehide', this.bye); throw new Error('Can\'t reach the online service right now. Everything else still works.'); } this.timer = setInterval(() => this.watch(), 1000) as unknown as number; }
  private leaving = false; private saidBye = false;
  private bye = () => { this.leaving = true; if (this.isHost) { this.t.onconnection = null; this.all({ k: 'bye' }); } else this.up?.send({ k: 'leave' }); };
  private member(id: string, m: Me, team: Team, host = false): Member { return { id, name: text(m.name, 16) || 'Player', look: m.look, title: m.title && text(m.title, 30), team, ready: host, online: true, host, ping: 0, via: '' }; }
  private becomeHost() { this.isHost = true; this.t.onconnection = (c) => this.accept(c); }
  private changed() { this.onChange?.(); if (this.isHost) this.all({ k: 'lobby', members: this.members, settings: this.settings, state: this.state === 'match' ? 'match' : 'lobby' }); }
  private all(m: Msg, not?: string) { for (const [id, c] of this.conns) if (id !== not) c.send(m); }
  get me() { return this.members.find((m) => m.id === this.id); }
  get link() { return `${location.origin}${location.pathname}?join=${this.code}`; }

  // host side
  private accept(c: Conn) {
    let id = ''; c.onmessage = (m: Msg) => {
      if (m.k === 'hello') {
        id = text(m.id, 20); const old = this.members.find((q) => q.id === id);
        if (!old && this.members.length >= 6) { c.send({ k: 'no', why: 'That game is full.' }); setTimeout(() => c.close(), 300); return; }
        const prev = this.conns.get(id); this.conns.set(id, c); if (prev && prev !== c) { prev.onclose = null; prev.close(); }
        this.lost.delete(id); const n = [0, 0]; for (const q of this.members) n[q.team]++;
        if (old) { old.online = true; old.via = c.via === 'relay' ? 'relay' : 'direct'; } else { const q = this.member(id, m.me, n[0] <= n[1] ? 0 : 1); q.via = c.via === 'relay' ? 'relay' : 'direct'; this.members.push(q); this.say(`${q.name} joined`); }
        if (m.playing) this.seat(id, c, true);     // back after a lost connection. New players ask for a place themselves, once their screen is ready.
        this.changed(); return;
      }
      if (!id || this.conns.get(id) !== c) return; const q = this.members.find((x) => x.id === id); if (!q) return;
      if (m.k === 'team' && this.state === 'lobby') { q.team = m.team ? 1 : 0; this.changed(); } else if (m.k === 'ready') { q.ready = !!m.on; this.changed(); } else if (m.k === 'me') { q.look = m.me.look; q.name = text(m.me.name, 16) || q.name; this.changed(); }
      else if (m.k === 'away') { const g = this.net?.guests.get(id); if (g) { g.wire = null; this.net!.setBot(g.slot, true); this.say(`${q.name} left the match, a bot takes over`); } }
      else if (m.k === 'back') { if (this.state === 'match') this.seat(id, c, false); }
      else if (m.k === 'chat') this.line({ from: q.name, team: q.team, text: text(m.text, 120) }, true); else if (m.k === 'leave') this.drop(id, true); else { this.net?.fromGuest(id, m as never); if (m.k === 'pg') q.ping = m.t; }
    };
    c.onraw = (b) => { if (id) this.net?.rawFromGuest(id, b); }; c.onclose = () => { if (id && this.conns.get(id) === c) this.drop(id, false); };
  }
  // Puts a player into the running match: their old place, or one a bot has.
  private seat(id: string, c: Conn, playing: boolean) {
    if (this.state !== 'match' || !this.net || !this.req) return;
    let slot = this.slotOf[id]; if (slot === undefined) slot = this.req.slots.findIndex((s, i) => s.info.bot && !Object.values(this.slotOf).includes(i));
    if (slot >= 0) { this.slotOf[id] = slot; const q = this.members.find((x) => x.id === id)!; Object.assign(this.req.slots[slot].info, { name: q.name, look: q.look, bot: false }); this.net.addGuest(id, slot, this.wire(c)); if (!playing) c.send({ k: 'start', req: this.req, slot, late: true }); this.onSeat?.(slot, q.name); this.all({ k: 'seat', slot, name: q.name }, id); }
  }
  private wire(c: Conn): Wire { return { relay: c.via === 'relay', send: (o) => c.send(o), raw: (b) => c.sendRaw(b.buffer as ArrayBuffer) }; }
  private drop(id: string, left: boolean) {
    if (this.leaving) return;
    this.conns.get(id)?.close(); this.conns.delete(id); const q = this.members.find((m) => m.id === id); if (!q) return;
    const g = this.net?.guests.get(id); if (g) { g.wire = null; this.net!.setBot(g.slot, true); }
    q.online = false; this.lost.set(id, performance.now()); this.say(left ? `${q.name} left` : `${q.name} lost connection${this.net ? ', a bot takes over' : ''}`);
    if (left || this.state !== 'match') this.members = this.members.filter((m) => m !== q); this.changed();
  }
  private say(t: string) { this.line({ from: '', team: 0, text: t, system: true }, true); }
  private line(l: ChatLine, send: boolean) { this.chat.push(l); if (this.chat.length > 60) this.chat.shift(); this.onChat?.(l); if (send) this.all({ k: 'chat', l }); }

  // guest side
  private async dial(timeout: number) {
    const c = await this.t.connect('room:' + this.code, timeout); this.up?.close(); this.up = c;
    c.onmessage = (m: Msg) => this.fromHost(m); c.onraw = (b) => this.net?.rawFromHost(b); c.onclose = () => { if (this.up === c) void this.recover(); };
    c.send({ k: 'hello', id: this.id, me: this.meInfo, playing: !!this.net }); if (this.net) this.net.hostWire = this.wire(c);
    if (c.via === 'relay') void this.upgrade(c);
  }
  // Start on the relay if that answers first, then move to a direct link as soon as one works.
  private async upgrade(old: Conn) {
    await sleep(1500); if (this.up !== old || this.state === 'closed') return;
    try { const c = await this.t.connectDirect('room:' + this.code, 20000); if (this.up !== old) { c.close(); return; } old.onclose = null; this.up = c; c.onmessage = old.onmessage; c.onraw = old.onraw; c.onclose = () => { if (this.up === c) void this.recover(); }; c.send({ k: 'hello', id: this.id, me: this.meInfo, playing: !!this.net }); if (this.net) this.net.hostWire = this.wire(c); setTimeout(() => old.close(), 1500); } catch { /* the relay keeps working */ }
  }
  private fromHost(m: Msg) {
    if (m.k === 'lobby') { this.members = m.members; this.settings = m.settings; this.running = m.state === 'match'; if (this.state !== 'match') this.state = 'lobby'; else if (!this.running && this.net && this.net.silentFor > 4000) this.onEnded?.(); this.onChange?.(); }
    else if (m.k === 'seat') { if (this.state === 'match') this.onSeat?.(m.slot, text(m.name, 16)); }
    else if (m.k === 'end') { this.running = false; if (this.state === 'match') this.onEnded?.(); }
    else if (m.k === 'chat') this.line(m.l, false); else if (m.k === 'no') this.end(m.why); else if (m.k === 'bye') { this.saidBye = true; void this.recover(); }
    else if (m.k === 'start') { const r = m.req as MatchRequest; r.slots.forEach((s, i) => (s.info.me = i === m.slot)); this.req = r; this.net = new NetPlay(false, m.slot, r.slots.map((s) => s.info)); this.net.hostWire = this.wire(this.up!); this.state = 'match'; this.running = true; this.onStart?.(r, this.net); this.onChange?.(); }
    else this.net?.fromHost(m as never);
  }
  private watch() {
    if (!this.isHost && this.net && this.state === 'match' && this.net.silentFor > 5000) void this.recover();
    if (this.isHost) { for (const [id, at] of this.lost) if (performance.now() - at > 120000) { this.lost.delete(id); this.members = this.members.filter((m) => m.id !== id || m.online); this.changed(); } }
  }
  // The host is gone. The next player in the list takes over the code and the match; everyone else connects to them.
  private async recover() {
    if (this.recovering || this.isHost || this.state === 'closed') return; this.recovering = true; this.leaving = false; const was = this.state; this.state = 'reconnecting'; this.onChange?.();
    const dead = this.up; this.up = null; if (dead) { dead.onclose = null; dead.close(); }
    const oldHost = this.members.find((m) => m.host), heirs = this.members.filter((m) => !m.host) /* same order for everyone, online or not */, rank = Math.max(0, heirs.findIndex((m) => m.id === this.id));
    try {
      await sleep(500);
      // a short hiccup: the same host may still be there
      for (let i = 0; i < (this.saidBye ? 0 : 2) + rank * 3; i++) { try { await this.dial(3500); this.state = was; this.recovering = false; this.onChange?.(); return; } catch { await sleep(400); } }
      for (let i = 0; i < 12; i++) {
        try { await this.t.claim('room:' + this.code); break; } catch (e) { try { await this.dial(3000); this.state = was; this.recovering = false; this.onChange?.(); return; } catch { if (i === 11) throw e; await sleep(1500); } }
      }
      this.becomeHost(); this.members = this.members.filter((m) => m !== oldHost); for (const m of this.members) { m.host = m.id === this.id; m.online = m.host; if (m.host) m.ready = true; }
      if (this.net && this.req) {
        const slots = this.req.slots; this.slotOf = {}; this.members.forEach((m) => { const i = slots.findIndex((s) => s.remote === m.id); if (i >= 0) this.slotOf[m.id] = i; });
        this.onPromote?.(this.net); slots.forEach((s, i) => { if (!s.info.bot && s.remote !== this.id) this.net!.setBot(i, true); });
      }
      this.state = was; this.say(`${this.me?.name} is hosting now`); this.changed();
    } catch { this.end('The connection was lost.'); }
    this.recovering = false; this.saidBye = false;
  }
  onPromote: ((n: NetPlay) => void) | null = null;
  private end(why: string) { if (this.state === 'closed') return; this.state = 'closed'; this.shut(); this.onClosed?.(why); this.onChange?.(); }
  private shut() { clearInterval(this.timer); removeEventListener('pagehide', this.bye); if (this.net) this.net.closed = true; setTimeout(() => this.t.close(), 200); }

  // what the menus call
  setTeam(t: Team) { const m = this.me; if (!m) return; if (this.isHost) { m.team = t; this.changed(); } else this.up?.send({ k: 'team', team: t }); }
  setReady(on: boolean) { if (this.isHost) return; this.up?.send({ k: 'ready', on }); }
  setMe(me: Me) { this.meInfo = me; const m = this.me; if (this.isHost && m) { m.look = me.look; m.name = me.name; this.changed(); } else this.up?.send({ k: 'me', me }); }
  setSettings(s: Partial<LobbySettings>) { if (!this.isHost) return; Object.assign(this.settings, s); this.changed(); }
  sendChat(t: string) { t = text(t, 120).trim(); if (!t) return; if (this.isHost) this.line({ from: this.me!.name, team: this.me!.team, text: t }, true); else this.up?.send({ k: 'chat', text: t }); }
  kick(id: string) { if (!this.isHost || id === this.id) return; this.conns.get(id)?.send({ k: 'no', why: 'The host removed you from the game.' }); this.drop(id, true); }
  get canStart() { const n = [0, 0]; for (const m of this.members) n[m.team]++; return this.isHost && this.state === 'lobby' && Math.max(...n) <= 3 && (this.settings.fillBots || (n[0] > 0 && n[1] > 0)); }
  start() {
    if (!this.canStart) return; const s = this.settings, slots: PlayerSlot[] = [], n = [0, 0];
    for (const m of this.members) { n[m.team]++; slots.push({ info: { id: slots.length, team: m.team, name: m.name, look: m.look, title: m.title, bot: false, me: false }, remote: m.id, profile: { level: s.botLevel, style: 'balanced' } as BotProfile }); }
    const size = Math.max(s.size, n[0], n[1]);
    if (s.fillBots) for (const t of [0, 1] as Team[]) while (n[t] < size) { const b = this.botFor?.(s.botLevel, t, n[t]) ?? { info: { id: 0, team: t, name: 'Bot ' + (n[t] + 1), look: this.meInfo.look, bot: true, me: false }, profile: { level: s.botLevel, style: 'balanced' } as BotProfile }; b.info.id = slots.length; b.info.bot = true; b.info.me = false; b.info.team = t; slots.push(b); n[t]++; }
    this.slotOf = {}; slots.forEach((q, i) => { if (q.remote) this.slotOf[q.remote] = i; });
    const req: MatchRequest = { kind: 'online', arena: s.arena === 'any' ? ARENAS[Math.floor(Math.random() * ARENAS.length)] : s.arena, mode: s.mode, minutes: s.minutes, slots };
    this.net = new NetPlay(true, this.slotOf[this.id], slots.map((q) => q.info)); for (const [id, c] of this.conns) { const i = this.slotOf[id]; if (i === undefined) continue; this.net.addGuest(id, i, this.wire(c)); c.send({ k: 'start', req, slot: i }); }
    const mine = structuredClone(req); mine.slots.forEach((q, i) => (q.info.me = i === this.slotOf[this.id])); this.req = req; this.state = 'match'; this.running = true; this.changed(); this.onStart?.(mine, this.net);
  }
  // Call when the results screen closes. Everyone goes back to the lobby together.
  backToLobby(early = false) {
    if (early && this.state === 'match') { if (this.isHost) this.all({ k: 'end' }); else if (this.running) this.up?.send({ k: 'away' }); }
    if (this.isHost) this.running = false; this.net = null; this.req = null; this.state = 'lobby'; for (const m of this.members) m.ready = m.host; if (this.isHost) { this.members = this.members.filter((m) => m.online); } this.changed(); }
  // Back into a match that is still being played.
  rejoin() { if (this.running && this.state === 'lobby') this.up?.send({ k: 'back' }); }
  leave() { this.bye(); this.state = 'closed'; if (this.isHost) this.t.release('room:' + this.code); this.shut(); }
}
