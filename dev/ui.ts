// Test page for the menus and the match display, with a stand-in game: a simple 3D pitch and made-up data.
// ?at=quick opens a screen, ?hud=play|intro|goal|replay|count|drill|over|low|ot shows a frozen match moment, ?fresh=1 forgets the profile, ?old=1 skips the first-run steps.
import * as THREE from 'three';
import type { GameApi, HudState, MatchOutcome, MatchRequest } from '../src/game/api';
import { newStats } from '../src/game/match';
import type { Goal } from '../src/game/match';
import { loadSettings, saveSettings } from '../src/game/settings';
import type { Clip } from '../src/game/recorder';

const q = new URLSearchParams(location.search);
if (q.has('fresh')) localStorage.clear();
if (q.has('old')) localStorage.setItem('boostyard.ui', JSON.stringify({ ...JSON.parse(localStorage.getItem('boostyard.ui') || '{}'), onboarded: true }));
const { UI } = await import('../src/ui/ui');
const cv = document.getElementById('c') as HTMLCanvasElement, R = new THREE.WebGLRenderer({ canvas: cv, antialias: true }), S = new THREE.Scene(), C = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
S.background = new THREE.Color('#e8875a'); S.fog = new THREE.Fog('#e8875a', 80, 260); S.add(new THREE.HemisphereLight('#ffe9d0', '#28406a', 2.2)); const sun = new THREE.DirectionalLight('#fff', 2.4); sun.position.set(30, 50, 10); S.add(sun);
for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(82, 10.24), new THREE.MeshStandardMaterial({ color: i % 2 ? '#2f9a58' : '#38ab64' })); m.rotation.x = -Math.PI / 2; m.position.z = -46 + i * 10.24; S.add(m); }
const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: string, o = 1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: c, transparent: o < 1, opacity: o })); m.position.set(x, y, z); S.add(m); return m; };
box(41, 10, 0, 0.4, 20, 102, '#bfe0ff', 0.25); box(-41, 10, 0, 0.4, 20, 102, '#bfe0ff', 0.25); box(0, 3.2, -52, 18, 6.4, 3, '#2a8cff'); box(0, 3.2, 52, 18, 6.4, 3, '#ff7a1a'); for (let i = 0; i < 40; i++) box(-150 + i * 7.6, 12 + ((i * 37) % 23), -130, 7, 40 + ((i * 53) % 40), 8, i % 2 ? '#5c2352' : '#7d3060');
const ball = new THREE.Mesh(new THREE.SphereGeometry(0.93, 24, 16), new THREE.MeshStandardMaterial({ color: '#fff' })); S.add(ball);
const cars = [0, 1, 2, 3].map((i) => box(0, 0.5, 0, 1.2, 0.8, 2.2, i < 2 ? '#2a8cff' : '#ff7a1a'));
let mode: 'fly' | 'match' = 'fly', hudOn: ((t: number) => void) | null = null;
const frame = (ms: number) => {
  requestAnimationFrame(frame); const t = ms / 1000; if (cv.width !== innerWidth || cv.height !== innerHeight) { R.setSize(innerWidth, innerHeight, false); C.aspect = innerWidth / innerHeight; C.updateProjectionMatrix(); }
  const m = mode === 'match' ? 3 : t; ball.position.set(Math.sin(m * 0.7) * 14, 2 + Math.abs(Math.sin(m * 1.9)) * 6, Math.cos(m * 0.5) * 24 - 6); cars.forEach((c, i) => { c.position.set(Math.sin(m * 0.6 + i * 1.7) * 18, 0.5, Math.cos(m * 0.5 + i * 2) * 22); c.rotation.y = m * 0.6 + i; });
  if (mode === 'match') { cars[0].position.set(0, 0.5, 26); cars[0].rotation.y = 0.2; C.position.set(0, 3, 32); C.lookAt(3, 3, 0); } else { C.position.set(Math.cos(t * 0.06) * 27, 11, Math.sin(t * 0.06) * 38); C.lookAt(0, 1, 0); }
  hudOn?.(t); R.render(S, C);
};
requestAnimationFrame(frame);

const log: string[] = []; (window as unknown as { log: string[] }).log = log;
let end: ((o: MatchOutcome) => void) | null = null, req: MatchRequest | null = null;
const outcome = (r: MatchRequest, finished = true): MatchOutcome => {
  const stats = r.slots.map((_, i) => ({ ...newStats(), goals: [2, 0, 1, 1, 0, 0][i] || 0, assists: [0, 2, 1, 0, 0, 0][i] || 0, saves: [1, 3, 0, 2, 1, 0][i] || 0, shots: [5, 1, 3, 4, 2, 1][i] || 0, demos: i % 2, score: [520, 410, 330, 280, 120, 60][i] || 0 }));
  const goals: Goal[] = [{ team: 0, scorer: 0, assist: 1, own: false, time: 48, speed: 2510, overtime: false, tags: ['aerial'], recTime: 10 }, { team: 1, scorer: r.slots.length - 1, assist: -1, own: false, time: 131, speed: 1800, overtime: false, tags: [], recTime: 60 }, { team: 0, scorer: 0, assist: -1, own: false, time: 262, speed: 3110, overtime: false, tags: ['long'], recTime: 120 }];
  const me = r.slots.find((s) => s.info.me); return { finished, score: [2, 1], winner: 0, myTeam: me?.info.team ?? 0, overtime: false, goals, slots: r.slots, stats, seconds: 300, mvp: 0, worstDeficit: 1, objectives: (r.objectives || []).map((o, i) => ({ id: o.id, done: i !== 1 })), drill: r.kind === 'drill' ? { medal: 2, score: 740, best: true } : undefined };
};
const state = (r: MatchRequest): HudState => { const me = r.slots.findIndex((s) => s.info.me); return {
  phase: 'play', score: [2, 1], clock: '3:42', overtime: false, lastTen: false, timed: true, boost: 64, boosting: false, unlimited: false, speed: 1450, supersonic: false, canFlip: true, inAir: false, ballCam: true, me,
  cars: r.slots.map((s, i) => ({ name: s.info.name, team: s.info.team, boost: 20 + i * 22, demoed: false, me: s.info.me, bot: s.info.bot, respawn: 0, sx: [0.5, 0.3, 0.62, 0.78, 0.45, 0.2][i], sy: [0.7, 0.45, 0.42, 0.47, 0.4, 0.5][i], onScreen: true, dist: 1200 + i * 900 })),
  ball: { sx: 0.62, sy: 0.45, onScreen: true, angle: 1.9, dist: 4200, height: 300 }, fps: 60, ping: r.kind === 'online' ? 34 : 0, showScores: false, skipHold: 0, objectives: (r.objectives || []).map((o, i) => ({ text: o.text, done: i === 0, failed: false, progress: ['', '1/3', ''][i] || '' })), hint: '', stats: r.slots.map((_, i) => ({ ...newStats(), score: 520 - i * 70, goals: i % 2, saves: i, shots: 3 })) } as HudState; };
const fakeClip = (name: string): Clip => ({ v: 1, name, when: Date.now(), arena: 'sunset', mode: 'soccar', cars: [], pads: 0, size: 10, data: new Float32Array(10 * 60 * 9), events: [{ t: 6, e: { type: 'goal', team: 0 } as never }], start: 0, ballRadius: 91 });
let played = false;
const viewer = { t: 0, playing: true, speed: 1, camera: 'player', player: 0, length: 9, marks: [{ t: 6, team: 0 }], onTick: null as null | ((t: number) => void), seek(t: number) { this.t = t; }, stop() { stopClip?.(); } }; let stopClip: (() => void) | null = null;
const game = {
  settings: loadSettings(), applySettings() { saveSettings(this.settings); log.push('settings'); }, onPause: null, clipViewer: null as unknown,
  play(r: MatchRequest) {
    req = r; played = true; mode = 'match'; const s = state(r); ui.hud.show(true); ui.hud.event({ type: 'intro', request: r }); s.phase = 'intro'; let t0 = performance.now(), n = 4; paused = false; const quick = q.get('hud') === null;
    hudOn = () => { if (paused) return; const t = (performance.now() - t0) / 1000; if (quick) { s.phase = t < 2.5 ? 'intro' : t < 5.5 ? 'countdown' : 'play'; const k = t < 2.5 ? 4 : Math.max(0, Math.ceil(5.5 - t)); if (k < n) { n = k; ui.hud.event({ type: 'count', n: k }); } s.boost = 50 + 50 * Math.sin(t); s.speed = 1200 + 1100 * Math.sin(t * 0.7); s.clock = `4:${String(59 - (Math.floor(t) % 60)).padStart(2, '0')}`; } ui.hud.update(s); };
    cur = s; return new Promise<MatchOutcome>((ok) => { end = (o) => { hudOn = null; end = null; mode = 'fly'; ui.hud.show(false); ok(o); }; });
  },
  pause(on: boolean) { paused = on; log.push(`pause ${on}`); }, restart() { log.push('restart'); }, leave() { end?.(outcome(req!, req!.kind === 'drill')); },
  watchClip() { this.clipViewer = viewer; viewer.t = 0; const iv = setInterval(() => { if (viewer.playing) viewer.t = Math.min(9, viewer.t + 0.05 * viewer.speed); viewer.onTick?.(viewer.t); }, 50); return new Promise<void>((r) => { stopClip = () => { clearInterval(iv); this.clipViewer = null; r(); }; }); },
  lastRecording: () => (played ? fakeClip('Last match') : null), highlights: () => (played ? [fakeClip('Aerial goal'), fakeClip('Epic save')] : []),
  audio: { ui(k: string) { log.push(`ui ${k}`); }, music(t: string | null) { log.push(`music ${t}`); } }, keyboard: { onAny: null, enabled: false }, backdrop(on: boolean) { if (on) mode = 'fly'; },
} satisfies GameApi & Record<string, unknown>;
let paused = false, cur: HudState | null = null;
const ui = new UI(document.getElementById('app')!, game as unknown as GameApi);
addEventListener('keydown', (e) => { if (end && !paused && e.code === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); (game.onPause as unknown as (() => void) | null)?.(); } if (end && !paused && e.code === 'KeyO') end(outcome(req!)); }, true);
Object.assign(window, { ui, game, finish: () => end?.(outcome(req!)) });
{ // a pretend lobby with two friends
  const { useTestLobby } = await import('../src/ui/screens/friends'); type L = import('../src/ui/lobby-api').Lobby; type M = import('../src/ui/lobby-api').LobbyMe; type S = import('../src/ui/lobby-api').LobbySettings;
  const mk = (me: M, s: S, code: string, host: boolean): L => { const l = { onChange: null, onStart: null, onClosed: null, state: { code, link: `https://boostyard.example/#join=${code}`, settings: s, phase: 'waiting', route: 'direct', notice: '', canStart: true, chat: [{ from: 'Ada', team: 0, text: 'Hello!' }, { from: 'Milo', team: 1, text: 'You are going down' }], players: [{ ...me, id: 'a', team: 0, ready: false, host, me: true, ping: 0, here: true }, { ...me, name: 'Ada', id: 'b', team: 0, ready: true, host: !host, me: false, ping: 24, here: true }, { ...me, name: 'Milo', id: 'c', team: 1, ready: false, host: false, me: false, ping: 61, here: true }] },
    onPromote: null, onEnded: null, onSeat: null, rejoin() {}, setTeam(t) { l.state.players[0].team = t; l.onChange?.(); }, setReady(o) { l.state.players[0].ready = o; l.onChange?.(); }, say(t) { l.state.chat.push({ from: me.name, team: l.state.players[0].team, text: t }); l.onChange?.(); }, change(x) { Object.assign(l.state.settings, x); l.onChange?.(); }, kick(id) { l.state.players = l.state.players.filter((p) => p.id !== id); l.onChange?.(); }, start() { l.onStart?.({ arena: 'neon', mode: 'soccar', minutes: 5, kind: 'online', slots: l.state.players.map((p, i) => ({ info: { id: i, team: p.team, name: p.name, look: p.look, bot: false, me: p.me }, remote: p.id })) }, null); }, finished() {}, leave() {} } as L; return l; };
  const nap = () => new Promise((r) => setTimeout(r, 300)); if (q.get('lobby') !== 'off') useTestLobby({ async create(me, s) { await nap(); return mk(me, s, 'K7QX', true); }, async join(c, me) { await nap(); if (c === 'NOPE') throw new Error('No lobby has that code. Check it with your friend.'); return mk(me, { mode: 'soccar', size: 2, arena: 'any', minutes: 5, botLevel: 4, fill: true }, c, false); } });
}
ui.start();
const at = q.get('at'); if (at) { ui.home(); ui.go(at, q.get('arg') ? JSON.parse(q.get('arg')!) : undefined); }
const hud = q.get('hud');
if (hud) {
  const { quickRequest } = await import('../src/ui/screens/quick'); const seat = (cast: number, style: 'keeper') => ({ cast, style, level: 0 });
  const r = quickRequest({ mode: 'soccar', size: 3, team: 0, arena: 'sunset', minutes: 5, twist: '', level: 6, watch: false, seats: [[null, seat(7, 'keeper'), seat(19, 'keeper')], [seat(10, 'keeper'), seat(13, 'keeper'), seat(22, 'keeper')]] } as never);
  r.title = 'Round 3 of 7'; r.teamNames = ['Rooftop Rovers', 'Gutter Kings']; r.objectives = [{ id: 'a', text: 'Win the match' }, { id: 'b', text: 'Make 3 saves' }, { id: 'c', text: 'Score from the air' }]; if (hud === 'drill') r.kind = 'drill'; if (hud === 'online') r.kind = 'online';
  void ui.play(r).then((o) => ui.go('results', { request: r, outcome: o })); const s = cur!, ev = ui.hud.event.bind(ui.hud), goal: Goal = { team: 0, scorer: 0, assist: 1, own: false, time: 48, speed: 3010, overtime: false, tags: ['aerial', 'long'], recTime: 10 };
  setTimeout(() => {
    s.phase = 'play';
    if (hud === 'intro') s.phase = 'intro'; if (hud === 'count') { s.phase = 'countdown'; s.boost = 33; ev({ type: 'count', n: 3 }); }
    if (hud === 'play') { ev({ type: 'award', text: 'Epic save', points: 75 }); ev({ type: 'award', text: 'Clear', points: 20 }); ev({ type: 'feed', text: 'Wreckless demolished Gate', team: 1 }); ev({ type: 'call', from: 'Postie', team: 0, text: 'Take it!' }); s.inAir = true; }
    if (hud === 'goal') { s.phase = 'goal'; ev({ type: 'goal', goal, scorer: 'Rookie', assist: 'Postie', mine: true }); }
    if (hud === 'replay') { s.phase = 'replay'; s.skipHold = 0.4; ev({ type: 'replay', on: true, goal, scorer: 'Rookie' }); }
    if (hud === 'low') { s.boost = 12; s.supersonic = true; s.speed = 2290; s.boosting = true; s.lastTen = true; s.clock = '0:07'; s.ball.onScreen = false; s.showScores = true; }
    if (hud === 'ot') { s.overtime = true; s.clock = '+0:21'; s.unlimited = true; ev({ type: 'overtime' }); s.ball.onScreen = false; s.ball.angle = -1.2; }
    if (hud === 'drill') { s.phase = 'drill'; s.timed = false; s.objectives = []; s.hint = 'Press {jump}, let go, then hold {throttle} and press {jump} again to flip forwards.'; s.drill = { name: 'Near post finish', time: 23.4, attempt: 3, attempts: 10, score: 420, targets: 'Bronze 300, silver 600, gold 900' }; }
    if (hud === 'over') { ev({ type: 'over', outcome: outcome(r) }); }
  }, 60);
}
document.documentElement.dataset.ready = '1';
