import { shareClip } from '../../net/clipshare';
import type { Clip } from '../../game/recorder';
import { btn, empty } from '../controls';
import { h, mmss, put } from '../dom';
import { icon } from '../icons';
import { pad } from '../../input/pad';
import { onNudge } from '../nav';
import { clipSeconds, listClips, removeClip, renameClip, saveClip } from '../clips';
import type { Saved } from '../clips';
import type { Screen, ScreenFactory, UI } from '../ui';
import { arenaName, poster } from './common';

// What the replay viewer inside the game offers while watchClip runs.
export interface ViewerControl { t: number; playing: boolean; speed: number; camera: 'ball' | 'player' | 'free'; player: number; readonly length: number; readonly marks: { t: number; team: number }[]; onTick: ((t: number) => void) | null; seek(t: number): void; stop(): void }
export async function watch(ui: UI, c: Clip) {
  const p = ui.game.watchClip(c), v = (ui.game as unknown as { clipViewer: ViewerControl | null }).clipViewer; if (!v) { await p; ui.refresh(); return; }
  ui.watching = true; ui.go('viewer', { v, c }); try { await p; } catch (e) { console.error(e); ui.toast('This clip could not be played.', { kind: 'bad' }); } finally { ui.watching = false; if (ui.current === 'viewer') ui.back(); }
}
const when = (t: number) => { const d = Math.floor((Date.now() - t) / 864e5); return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }); };
export const replays: ScreenFactory = (ui, a?: { clips?: Clip[]; full?: Clip | null; from?: string }): Screen => {
  const body = h('div.rp'), last = [...(a?.clips || ui.game.highlights())], full = a?.full || ui.game.lastRecording(); if (full) last.push(full); const kept = new WeakSet<Clip>(); let live = true;
  const row = (c: Clip, saved: Saved | null) => {
    const w = h('button.rp-i', { 'data-k': saved ? `c${saved.id}` : `n${last.indexOf(c)}`, onclick: () => void watch(ui, c) }, poster(c.arena), h('span', null, h('b', null, c.name), h('small', null, `${arenaName(c.arena)}, ${mmss(clipSeconds(c))}${saved ? `, ${when(c.when)}` : ''}`)), icon('play'));
    const acts = saved ? [btn('Rename', async () => { const n = await ui.ask('Name this clip', '', c.name, 28); if (n) { await renameClip(saved, n); void draw(); } }, { icon: 'pencil' }), btn('Delete', async () => { if (await ui.confirm('Delete this clip?', c.name, 'Delete', true)) { await removeClip(saved.id); void draw(); } }, { icon: 'trash', kind: 'danger' })]
      : [kept.has(c) ? h('span.chip.good', null, icon('check'), 'Saved') : btn('Save', async () => { try { await saveClip(c); kept.add(c); ui.toast('Clip saved', { kind: 'good', sub: 'It stays in this browser.' }); void draw(); } catch { ui.toast('The browser has no room for this clip.', { kind: 'bad' }); } }, { icon: 'download' })];
    if (clipSeconds(c) <= 40) acts.unshift(btn('Copy link', async () => {
      ui.toast('Making a link...');
      try { const u = await shareClip(c); try { await navigator.clipboard.writeText(u); ui.toast('Link copied', { kind: 'good', sub: 'Anyone with it can watch this replay.' }); } catch { await ui.ask('Copy this link', 'Anyone with it can watch this replay.', u, 120); } } catch { ui.toast('Could not make a link right now.', { kind: 'bad' }); }
    }, { icon: 'link' }));
    onNudge(w, () => false); return h('div.rp-w', null, w, acts);
  };
  const draw = async () => {
    const l = await listClips(); if (!live) return;
    put(body, last.length > 0 && h('section', null, h('h3.h3', null, 'From your last match'), last.map((c) => row(c, null))), l.length > 0 && h('section', null, h('h3.h3', null, 'Saved'), l.map((c) => row(c, c))), !last.length && !l.length && empty('film', 'No clips yet', 'After a match, the best moments wait here for you to watch and save.', ui.has('quick') && btn('Play a quick match', () => ui.go('quick'), { icon: 'play', kind: 'primary', first: true }))); ui.keepFocus();
  };
  void draw(); return { el: ui.frame('Replays', h('div.scroll.rp-s', null, body), { badge: false }), leave: () => { live = false; } };
};
const PADS: Record<string, string> = { Space: 'A', C: 'X', P: 'Y', X: 'LB', V: 'RB', Esc: 'B' };
export const viewer: ScreenFactory = (ui, { v, c }: { v: ViewerControl; c: Clip }): Screen => {
  const fill = h('i'), time = h('b'), state = h('div.vw-s'), help = h('p.vw-h'), line = h('div.vw-t', null, fill, v.marks.map((m) => h(`span.t${m.team}`, { style: { left: `${(m.t / v.length) * 100}%` }, title: 'Goal' }, icon('ball')))), SP = [0.25, 0.5, 1, 2];
  const CAM = { player: 'Player', ball: 'Ball', free: 'Free' }, order = ['player', 'ball', 'free'] as const, it = (k: string, t: string, f: () => void) => h('button.hint', { tabIndex: -1, onclick: () => { f(); draw(); } }, h('kbd', { 'data-pad': PADS[k] }, k), t);
  const toggle = () => { if (!v.playing && v.t >= v.length - 0.05) v.seek(0); v.playing = !v.playing; }, cam = () => { v.camera = order[(order.indexOf(v.camera) + 1) % 3]; }, who = (d: number) => { v.player = (v.player + d + c.cars.length) % c.cars.length; v.camera = 'player'; }, speed = (d: number) => { v.speed = SP[Math.max(0, Math.min(3, SP.indexOf(v.speed) + d))] ?? 1; };
  let key = '', was = -1;
  const draw = () => { const k = `${v.playing}${v.speed}${v.camera}${v.player}`; if (k === key) return; key = k;
    put(state, it('Space', v.playing ? 'Pause' : 'Play', toggle), it('C', `Camera: ${CAM[v.camera]}`, cam), c.cars.length > 1 && it('V', c.cars[v.player]?.name || 'Next player', () => who(1)), it('X', `Speed: ${v.speed === 1 ? 'normal' : v.speed === 2 ? 'double' : v.speed === 0.5 ? 'half' : 'quarter'}`, () => { const n = SP.indexOf(v.speed); v.speed = SP[(n + 3) % 4]; }), it('P', 'Take a photo', () => ui.go('photo')), it('Esc', 'Close', () => v.stop()));
    help.textContent = v.camera === 'free' ? 'W A S D fly, Q and E go down and up, arrows look around. J and L jump back and forward.' : 'Arrows left and right (or J and L) jump two seconds back and forward.'; };
  const tick = () => { fill.style.transform = `scaleX(${v.t / v.length})`; const s = Math.floor(v.t); if (s !== was) { was = s; time.textContent = `${mmss(s)} / ${mmss(v.length)}`; } draw(); };
  pad.menuKeys = { 0: 'Space', 2: 'KeyC', 3: 'KeyP', 4: 'KeyX', 5: 'KeyV' }; v.onTick = tick; tick(); line.onpointerdown = (e) => { line.setPointerCapture(e.pointerId); const f = (m: PointerEvent) => { const r = line.getBoundingClientRect(); v.seek(Math.max(0, Math.min(1, (m.clientX - r.left) / r.width)) * v.length); }; f(e); line.onpointermove = f; }; line.onpointerup = () => { line.onpointermove = null; };
  return { el: h('div.vw', null, h('div.vw-n', null, h('b', null, 'REPLAY'), h('span', null, c.name)), h('div.vw-b', null, h('div.vw-l', null, line, time), state, help)), scrim: 'none', music: null, onBack: () => { v.stop(); return true; }, leave: () => { v.onTick = null; pad.menuKeys = null; }, onKey: (e) => {
    const free = v.camera === 'free'; if (e.code === 'Escape' || e.code === 'Backspace') return false;
    if (e.code === 'Space' || e.code === 'KeyK') { if (!e.repeat) toggle(); } else if (e.code === 'KeyJ' || (!free && e.code === 'ArrowLeft')) v.seek(v.t - 2); else if (e.code === 'KeyL' || (!free && e.code === 'ArrowRight')) v.seek(v.t + 2); else if (e.code === 'KeyP') { if (!e.repeat) ui.go('photo'); return true; } else if (e.code === 'KeyC') cam(); else if (e.code === 'KeyV') who(1); else if (e.code === 'KeyX') { const n = SP.indexOf(v.speed); v.speed = SP[(n + 3) % 4]; } else if (e.code === 'Comma') speed(-1); else if (e.code === 'Period') speed(1);
    draw(); tick(); return true;
  } };
};
