import type { MatchRequest, PlayerSlot } from '../../game/api';
import type { Team } from '../../game/types';
import { getTwist, TWISTS } from '../../career/twists';
import { btn, stepper, toggle } from '../controls';
import { h, put } from '../dom';
import { icon } from '../icons';
import type { Lobby, LobbyService, LobbySettings, LobbyState } from '../lobby-api';
import { profile } from '../profile';
import type { Screen, ScreenFactory, UI } from '../ui';
import { ARENAS, botSlot, CAST, levelName, MODES, shuffled } from './common';
import { myLevel } from './quick';

const mod = Object.values(import.meta.glob('../../net/lobby.ts'))[0] as (() => Promise<{ lobbyService: LobbyService }>) | undefined;
export const canPlayOnline = () => !!mod || !!testService;
let testService: LobbyService | null = null; export const useTestLobby = (s: LobbyService) => { testService = s; };
const service = async () => testService || (await mod!()).lobbyService;
const PHRASES = ['Hello!', 'Ready?', 'One more?', 'Good game!', 'Switch teams?', 'Back in a minute', 'Nice shot!', 'Thanks!'];
let lobby: Lobby | null = null;
const me = () => ({ name: profile.name, look: profile.look, title: profile.titleName });
export function lobbyRequest(s: LobbyState): MatchRequest {
  const q = s.settings, tw = getTwist(q.twist), slots: PlayerSlot[] = [], cast = shuffled(CAST), lv = q.botLevel || myLevel(); let id = 0;
  for (const t of [0, 1] as Team[]) { const l = s.players.filter((p) => p.team === t).slice(0, q.size); for (let i = 0; i < q.size; i++) { const p = l[i]; if (p) slots.push({ info: { id: id++, team: t, name: p.name, look: p.look, bot: false, me: p.me, title: p.title }, remote: p.id }); else if (q.fill) slots.push(botSlot(id++, t, cast[id], lv)); } }
  return { arena: q.arena === 'any' ? ARENAS[Math.floor(Math.random() * 5)].id : q.arena, mode: q.mode, minutes: tw?.minutes || q.minutes, goalLimit: tw?.goalLimit, rules: tw?.rules, startScore: tw?.startScore, slots, kind: 'online', title: tw?.name, music: true };
}
const cleanCode = (t: string) => (t.match(/join=([a-z0-9-]+)/i)?.[1] || t).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
const copy = async (ui: UI, text: string, what: string) => { try { await navigator.clipboard.writeText(text); ui.toast(`${what} copied`, { kind: 'good', sub: 'Send it to your friends.' }); } catch { void ui.dialog({ title: what, text, buttons: [{ id: 'ok', label: 'Close' }] }); } };

export const friends: ScreenFactory = (ui, a?: { code?: string }): Screen => {
  if (lobby) return room(ui, lobby);
  const code = h<HTMLInputElement>('input.field.code', { placeholder: 'Code', maxlength: 60, value: a?.code || '', spellcheck: 'false', autocomplete: 'off', autocapitalize: 'characters' }), state = h('p.fr-w'); let busy = false, live = true;
  const go = async (f: (s: LobbyService) => Promise<Lobby>, text: string) => {
    if (busy) return; busy = true; state.className = 'fr-w'; state.textContent = text;
    try { const l = await f(await service()); if (!live) { l.leave(); return; } lobby = l; hook(ui, l); ui.sound('unlock'); ui.go('friends', undefined, { replace: true }); } catch (e) { busy = false; ui.sound('error'); state.className = 'fr-w bad'; state.textContent = e instanceof Error && e.message ? e.message : 'That did not work. Check the internet connection and try again.'; }
  };
  const last = profile.ui.lobby as Partial<LobbySettings> | undefined;
  const make = () => go((s) => s.create(me(), { mode: 'soccar', size: 2, arena: 'any', minutes: 5, twist: '', botLevel: 0, fill: true, ...last }), 'Opening your lobby...'), join = () => { const c = cleanCode(code.value); if (c.length < 4) { state.className = 'fr-w bad'; state.textContent = 'Type the code your friend sent you.'; code.focus(); return; } void go((s) => s.join(c, me()), 'Joining...'); };
  code.oninput = () => { if (!/join=/i.test(code.value)) code.value = cleanCode(code.value); }; code.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); join(); } };
  const el = ui.frame('Play with friends', h('div.fo', null, h('div.fo-c', null, h('h2', null, 'Start a lobby'), h('p', null, 'You get a short code and a link. Up to six players, and bots can fill the empty places.'), btn('Create a lobby', () => void make(), { kind: 'primary', icon: 'people', first: !a?.code })), h('div.fo-c', null, h('h2', null, 'Join a friend'), h('p', null, 'Type the code, or paste the link.'), code, btn('Join', join, { icon: 'right', first: !!a?.code })), state));
  if (a?.code) queueMicrotask(join);
  return { el, leave: () => { live = false; } };
};
function hook(ui: UI, l: Lobby) {
  l.onClosed = (why) => { if (lobby !== l) return; lobby = null; ui.toast('The lobby has closed', { kind: 'bad', sub: why }); if (!ui.inMatch && ui.current === 'friends') ui.refresh(); };
  l.onStart = (r) => { void ui.play(r).then((o) => { l.finished(o); ui.home(); ui.go('friends'); if (o.finished) ui.go('results', { request: r, outcome: o, next: () => ui.back(), again: null, nextLabel: 'Back to the lobby' }); }).catch((e) => { console.error(e); ui.toast('The match could not start.', { kind: 'bad' }); ui.home(); }); };
}
function room(ui: UI, l: Lobby): Screen {
  const teams = h('div.fo-t'), opts = h('div.qk-o.fo-o', { 'data-group': '' }), chat = h('div.fo-m'), foot = h('div.btns', { 'data-group': '' }), note = h('p.fr-w'), said = h('div.fo-p', { 'data-group': '' }); let was = '', live = true;
  const field = h<HTMLInputElement>('input.field.say', { placeholder: 'Say something', maxlength: 80, autocomplete: 'off' }); field.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (field.value.trim()) l.say(field.value.trim()); field.value = ''; } };
  const mine = () => l.state.players.find((p) => p.me), host = () => !!mine()?.host, set = (s: Partial<LobbySettings>) => { l.change(s); profile.ui.lobby = { ...l.state.settings, ...s }; profile.commit(); };
  const leave = async () => { if (await ui.confirm('Leave the lobby?', host() ? 'Someone else becomes the host.' : 'You can join again with the same code.', 'Leave', true)) { const x = lobby; lobby = null; x?.leave(); ui.back(); } };
  const begin = () => { const s = l.state, r = lobbyRequest(s); if (![0, 1].every((t) => r.slots.some((x) => x.info.team === t))) { ui.toast('Each side needs at least one car.', { kind: 'bad', sub: 'Move someone over, or let bots fill the empty places.' }); return; } l.start(r); };
  const drawOpts = () => {
    const q = l.state.settings, on = host();
    if (!on) { put(opts, ([['Game', MODES.find((m) => m.id === q.mode)?.name], ['Cars on each side', `${q.size} against ${q.size}`], ['Arena', q.arena === 'any' ? 'Surprise' : ARENAS.find((x) => x.id === q.arena)?.name], ['Length', `${q.minutes} minutes`], ['Twist', getTwist(q.twist)?.name || 'None'], ['Empty places', q.fill ? q.botLevel ? `Bots, level ${q.botLevel}` : 'Bots to match the host' : 'Stay empty']] as [string, string | undefined][]).map(([k, v]) => h('div.row.plain', null, h('span.row-l', null, k), h('b', null, v)))); return; }
    put(opts, stepper('Game', MODES.map((m) => ({ v: m.id, t: m.name, note: m.blurb })), q.mode, (v) => set({ mode: v })), stepper('Cars on each side', ([1, 2, 3] as const).map((n) => ({ v: n, t: `${n} against ${n}` })), q.size, (v) => set({ size: v })), stepper('Arena', [{ v: 'any' as LobbySettings['arena'], t: 'Surprise' }, ...ARENAS.map((x) => ({ v: x.id as LobbySettings['arena'], t: x.name }))], q.arena, (v) => set({ arena: v })), stepper('Length', [2, 3, 5, 7, 10].map((n) => ({ v: n, t: `${n} minutes` })), q.minutes, (v) => set({ minutes: v })), stepper('Twist', [{ v: '', t: 'None', note: 'Normal rules.' }, ...TWISTS.filter((t) => t.id !== 'mandown').map((t) => ({ v: t.id, t: t.name, note: t.text }))], q.twist, (v) => set({ twist: v })), stepper('Bot level', [{ v: 0, t: 'Match the host' }, ...Array.from({ length: 10 }, (_, k) => ({ v: k + 1, t: `${k + 1}  ${levelName(k + 1)}` }))], q.botLevel, (v) => set({ botLevel: v })), toggle('Bots fill empty places', q.fill, (v) => set({ fill: v })));
  };
  const draw = () => {
    if (!live) return; const s = l.state, m = mine(), others = s.players.filter((p) => !p.host), all = others.every((p) => p.ready);
    put(teams, ([0, 1] as Team[]).map((t) => { const ps = s.players.filter((p) => p.team === t); return h(`div.qk-s.t${t}`, null, h('h3', null, t ? 'Orange' : 'Blue', h('small', null, `${ps.length} of ${s.settings.size}`)), h('div.seats', null, Array.from({ length: Math.max(s.settings.size, ps.length) }, (_, i) => { const p = ps[i];
      return p ? h(host() && !p.me ? 'button.seat' : 'div.seat', { class: p.me ? 'mine' : '', 'data-k': `p${p.id}`, onclick: host() && !p.me ? async () => { if (await ui.confirm(`Remove ${p.name}?`, 'They can join again with the code.', 'Remove', true)) l.kick(p.id); } : undefined }, h('b', null, p.name, p.host && h('span.mvp', null, icon('crown'), 'Host')), h('span', null, !p.here ? 'Connection lost, waiting...' : p.me ? 'You' : p.ping ? `${Math.round(p.ping)} ms delay` : 'Connected'), h('em', null, p.host ? '' : p.ready ? h('span.good', null, 'Ready') : 'Not ready')) : h('div.seat.free', null, h('b', null, s.settings.fill ? 'A bot plays here' : 'Empty place'), h('span', null, 'Free for a friend')); }))); }));
    put(chat, s.chat.slice(-7).map((c) => h('p', null, h(`b.t${c.team}`, null, c.from), c.text))); chat.scrollTop = 1e6;
    note.textContent = s.notice || (s.phase === 'playing' ? 'A match is running. You join the next one.' : !host() ? (m?.ready ? 'Waiting for the host to start.' : 'Press Ready when you are set.') : others.length && !all ? 'Not everyone is ready yet. You can start anyway.' : others.length ? 'Everyone is ready.' : 'Send the code to your friends, or start with bots.');
    const key = `${host()}${m?.ready}${JSON.stringify(s.settings)}`; if (key !== was) {
      const first = !was; if (first || was.startsWith('true') !== host() || !host()) drawOpts(); was = key;
      const at = (document.activeElement as HTMLElement | null)?.dataset.k; put(foot, host() ? btn('Start the match', begin, { kind: 'primary', icon: 'play', first: true }) : btn(m?.ready ? 'Not ready' : 'Ready', () => l.setReady(!mine()?.ready), { kind: m?.ready ? 'plain' : 'primary', icon: m?.ready ? 'cross' : 'check', first: true }), btn('Switch team', () => l.setTeam((1 - (mine()?.team || 0)) as Team), { icon: 'refresh' }), btn('Leave', () => void leave(), { icon: 'door', kind: 'danger' }));
      [...foot.children].forEach((b, i) => ((b as HTMLElement).dataset.k = `f${i}`)); if (at?.startsWith('f')) ui.keepFocus(`[data-k="${at}"]`);
    }
  };
  put(said, PHRASES.map((p) => h('button.say-b', { onclick: () => l.say(p) }, p)));
  const s = l.state, el = ui.frame('Lobby', h('div.fo-r', null, h('div.fo-a', null, h('div.fo-code', { 'data-group': '' }, h('div', null, h('small', null, 'Code'), h('b', null, s.code)), btn('Copy code', () => void copy(ui, l.state.code, 'Code'), { icon: 'copy' }), btn('Copy link', () => void copy(ui, l.state.link, 'Link'), { icon: 'link' })), teams, note, foot), h('div.fo-b', null, opts, h('div.slab.fo-ch', null, chat, said, field))), { badge: false, right: s.route === 'relay' ? h('span.chip', null, icon('wifi'), 'Connected the long way round') : null });
  l.onChange = draw; draw();
  return { el, leave: () => { live = false; if (l.onChange === draw) l.onChange = null; }, onBack: () => { void leave(); return true; } };
}
