import { ACTIONS, ACTION_NAMES, BAD_KEYS, keyName, LAYOUTS } from '../../input/keys';
import type { Action } from '../../input/keys';
import { CAMERA_LIMITS, defaultCamera } from '../../render/camera';
import type { CameraSettings } from '../../render/camera';
import { defaultSettings } from '../../game/settings';
import { btn, slider, stepper, tabs, toggle } from '../controls';
import { h, put, safeStore } from '../dom';
import { icon, svg } from '../icons';
import { drawKeyboard } from '../keyboard';
import { onNudge } from '../nav';
import { profile } from '../profile';
import type { Screen, ScreenFactory } from '../ui';
import { setDifficulty } from '../../career/index';
import { LEVEL_TEXT, levelName } from './common';
import { padHelp } from '../padhelp';
import { legend } from './title';

const PARTS: [string, Action[]][] = [['Driving', ['throttle', 'reverse', 'left', 'right', 'jump', 'boost', 'slide']], ['In the air', ['rollLeft', 'rollRight']], ['Camera', ['ballCam', 'lookBack']], ['Quick calls', ['call1', 'call2', 'call3', 'call4']], ['Other', ['item', 'scores', 'reset', 'pause']]];
const pct = (v: number) => `${Math.round(v * 100)}%`;
export const settings: ScreenFactory = (ui, arg?: { tab?: string }): Screen => {
  const s = ui.game.settings, body = h('div.st'), apply = () => { ui.game.applySettings(); ui.applyLook(); };
  let listening: ((e: KeyboardEvent) => void) | null = null;
  const T = tabs([{ id: 'keys', name: 'Keys', icon: 'keyboard' }, { id: 'camera', name: 'Camera', icon: 'camera' }, { id: 'picture', name: 'Picture', icon: 'screen' }, { id: 'sound', name: 'Sound', icon: 'sound' }, { id: 'match', name: 'Match screen', icon: 'info' }, { id: 'data', name: 'Your data', icon: 'download' }], arg?.tab || 'keys', (id) => { draw(id); });

  // Waits for one key press and checks it before saving.
  const rebind = (a: Action, slot: number) => {
    const el = h('div.rb', null, h('kbd', null, '?'), h('p', null, 'Press the new key now.'), h('p.note', null, 'Esc cancels. Delete clears it.'));
    void ui.dialog({ title: ACTION_NAMES[a], body: el, buttons: [], cancel: false, onOpen: (_, close) => {
      listening = (e) => {
        e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; const c = e.code, k = s.input.keys, l = [...k[a]];
        const done = () => { removeEventListener('keydown', listening!, true); listening = null; close('ok'); };
        if (c === 'Escape' && a !== 'pause') { ui.sound('back'); return done(); }
        if (c === 'Backspace' || c === 'Delete') { if (l.length > 1 && slot < l.length) l.splice(slot, 1); else if (slot >= l.length) { /* nothing there */ } else { ui.sound('error'); put(el, h('kbd', null, '?'), h('p', null, 'This needs at least one key.'), h('p.note', null, 'Press a new key, or Esc to cancel.')); return; } k[a] = l; apply(); done(); draw('keys', `[data-k="${a}${slot}"]`); return; }
        if (BAD_KEYS.has(c)) { ui.sound('error'); put(el, h('kbd', null, keyName(c)), h('p', null, `${keyName(c)} is not a safe key.`), h('p.note', null, c.startsWith('Shift') ? 'Tapping or holding Shift opens a Windows pop-up in the middle of a match. Press another key.' : 'The computer or browser uses it for its own shortcuts. Press another key.')); return; }
        const other = ACTIONS.find((x) => k[x].includes(c) && x !== a);
        if (other) {
          const only = !k[a][slot] && k[other].length === 1;      // nothing to give back, so the other action would lose its last key
          done(); void ui.dialog({ title: `${keyName(c)} is already used`, text: only ? `It is the only key for "${ACTION_NAMES[other]}". Pick another key.` : `It does "${ACTION_NAMES[other]}". You can swap the two, or pick another key.`, buttons: [...(only ? [] : [{ id: 'swap', label: 'Swap them', kind: 'primary' as const }]), { id: 'pick', label: 'Pick another key' }, { id: 'no', label: 'Cancel' }] }).then((r) => {
            if (r === 'pick') return rebind(a, slot); if (r !== 'swap') return;
            const old = k[a][slot]; k[other] = k[other].flatMap((x) => (x === c ? (old && !k[other].includes(old) ? [old] : []) : [x])); if (!k[other].length && old) k[other] = [old]; l[Math.min(slot, l.length)] = c; k[a] = [...new Set(l)];
            for (const x of ACTIONS) if (!k[x].length) ui.toast(`"${ACTION_NAMES[x]}" has no key now.`, { kind: 'bad' }); apply(); draw('keys', `[data-k="${a}${slot}"]`);
          }); return;
        }
        l[Math.min(slot, l.length)] = c; k[a] = [...new Set(l)]; apply(); ui.sound('select'); done(); draw('keys', `[data-k="${a}${slot}"]`);
      };
      setTimeout(() => listening && addEventListener('keydown', listening, true));
    } });
  };
  const keyBtn = (a: Action, i: number) => { const c = s.input.keys[a][i], b = h('button.kb', { 'data-k': `${a}${i}`, class: c ? '' : 'none', onclick: () => rebind(a, i), 'data-help': i ? 'A second key for the same thing.' : 'Press Enter, then the new key.' }, c ? keyName(c) : 'Add'); onNudge(b, () => false); return b; };

  const draw = (id: string, at?: string) => {
    if (id === 'keys') {
      const kb = drawKeyboard(); kb.bind(s.input.keys); const same = (l: 'wasd' | 'arrows') => JSON.stringify(LAYOUTS[l].keys) === JSON.stringify(s.input.keys), now = same('wasd') ? 'wasd' : same('arrows') ? 'arrows' : 'own';
      put(body, h('div.st-l.scroll', { 'data-group': '' },
        stepper('Layout', [{ v: 'wasd', t: 'WASD' }, { v: 'arrows', t: 'Arrow keys' }, ...(now === 'own' ? [{ v: 'own', t: 'Your own' }] : [])], now, (v) => { if (v !== 'own') { s.input.keys = structuredClone(LAYOUTS[v as 'wasd'].keys); apply(); draw('keys', '.row'); } }, 'WASD drives with the left hand. Arrow keys drive with the right hand.'),
        PARTS.map(([n, l]) => h('section', null, h('h3.h3', null, n), l.map((a) => h('div.kr', null, h('span', null, ACTION_NAMES[a]), keyBtn(a, 0), keyBtn(a, 1)))))),
        h('div.st-r.scroll', null, kb.el, legend(), h('div.btns', null, btn('Keyboard check', () => ui.go('keycheck'), { icon: 'keyboard', sub: 'Find keys your laptop misses' })),
          h('section', { 'data-group': '' }, h('h3.h3', null, 'Feel and helpers'),
            slider('Soft steering', 0, 1, 0.05, s.input.smooth, (v) => { s.input.smooth = v; apply(); }, (v) => (v === 0 ? 'Off' : pct(v)), 'A key is on or off. This eases the wheels in, so a tap turns a little and a hold turns fully.'),
            slider('Soft air control', 0, 1, 0.05, s.input.airSmooth, (v) => { s.input.airSmooth = v; apply(); }, (v) => (v === 0 ? 'Off' : pct(v)), 'The same easing while the car is in the air.'),
            toggle('Help me land', s.input.landingAssist, (v) => { s.input.landingAssist = v; apply(); }, 'Turns the car onto its wheels before it lands, unless you are steering.'),
            toggle('Help me fly', s.input.aerialAssist, (v) => { s.input.aerialAssist = v; apply(); }, 'Points the nose towards the ball when you boost in the air. Best for beginners.')),
          h('section', { 'data-group': '' }, h('h3.h3', null, 'Gamepad, if you have one'), slider('Stick dead zone', 0.05, 0.4, 0.01, s.input.deadZone, (v) => { s.input.deadZone = v; apply(); }, pct, 'How far the stick has to move before it counts. Raise it if the car drifts to one side on its own.'), padHelp())));
    } else if (id === 'camera') {
      const pic = h('div.cm-p'), why = h('p'), c = s.camera; const look = () => put(pic, camPic(c));
      const L = CAMERA_LIMITS; type N = Exclude<keyof CameraSettings, 'ballCam'>;
      const sl = (k: N, label: string, step: number, fmt: (v: number) => string, text: string) => { const e = slider(label, L[k][0], L[k][1], step, c[k], (v) => { c[k] = v; apply(); look(); }, fmt); e.addEventListener('focus', () => { why.textContent = text; }); return e; };
      put(body, h('div.st-l.scroll', { 'data-group': '' },
        sl('distance', 'Distance', 10, (v) => `${(v / 100).toFixed(1)} m`, 'How far the camera sits behind the car. Further back shows more of the pitch, closer feels faster.'),
        sl('height', 'Height', 5, (v) => `${(v / 100).toFixed(2)} m`, 'How high the camera sits. Higher makes it easier to judge where the ball will land.'),
        sl('angle', 'Tilt', 1, (v) => `${v}°`, 'Tips the view up or down. Below zero looks down at the car.'),
        sl('fov', 'Width of view', 1, (v) => `${v}°`, 'How wide the picture is. Wide shows more at the sides and feels faster. Things look further away.'),
        sl('stiffness', 'Tightness', 0.05, pct, 'How closely the camera keeps up when you speed up. Low falls back a little and feels loose. High stays locked behind the car.'),
        sl('swivel', 'Turning speed', 0.05, pct, 'How quickly the camera swings round behind the car after a turn, when ball camera is off.'),
        sl('shake', 'Shake', 0.05, (v) => (v === 0 ? 'Off' : pct(v)), 'How much hits and explosions shake the picture. Turn it off if it makes you feel unwell.'),
        toggle('Start with ball camera', c.ballCam, (v) => { c.ballCam = v; apply(); }, `The camera looks at the ball. ${keyName(s.input.keys.ballCam[0])} switches it during a match.`),
        h('div.btns', null, btn('Back to normal', () => { Object.assign(c, defaultCamera()); apply(); draw('camera'); }, { icon: 'refresh' }))), h('div.st-r', null, h('div.slab.cm', null, pic, why)));
      look();
    } else if (id === 'picture') {
      put(body, h('div.st-l.scroll', { 'data-group': '' },
        stepper('Picture quality', [{ v: 'auto', t: 'Automatic', note: 'Starts high and turns details down if your laptop struggles. Best for almost everyone.' }, { v: 'low', t: 'Low', note: 'For older laptops. Simple light and few effects.' }, { v: 'medium', t: 'Medium', note: 'Good looks with less heat and fan noise.' }, { v: 'high', t: 'High', note: 'Reflections, glow and full effects.' }, { v: 'ultra', t: 'Ultra', note: 'Everything on. For strong computers.' }], s.graphics.quality, (v) => { s.graphics.quality = v as typeof s.graphics.quality; apply(); }),
        stepper('Frames per second', [{ v: 0, t: 'As many as possible' }, { v: 60, t: 'Up to 60' }, { v: 120, t: 'Up to 120' }], s.graphics.maxFps, (v) => { s.graphics.maxFps = v as 0; apply(); }, 'Frames are the pictures drawn each second. 60 keeps a laptop cooler. It never changes how cars drive.'),
        toggle('Show frames per second', s.graphics.showFps, (v) => { s.graphics.showFps = v; apply(); }, 'A small number in the bottom left corner.'),
        toggle('Easier team colours', s.graphics.colorblind, (v) => { s.graphics.colorblind = v; apply(); }, 'Deep blue against yellow for cars, goals, name tags, boost and explosions. Easier to tell apart if you are colour blind.'),
        toggle('Softer flashes', s.graphics.reduceFlashes, (v) => { s.graphics.reduceFlashes = v; apply(); }, 'Much weaker flashes in goals and wrecks, and less camera shake.')));
    } else if (id === 'sound') {
      const v = s.volume, sl = (k: keyof typeof v, t: string, x: string) => slider(t, 0, 1, 0.05, v[k], (n) => { v[k] = n; apply(); ui.sound('move'); }, (n) => (n === 0 ? 'Off' : pct(n)), x);
      put(body, h('div.st-l.scroll', { 'data-group': '' }, sl('master', 'Everything', 'All sounds together.'), sl('effects', 'Hits and effects', 'Ball hits, boost, explosions.'), sl('engine', 'Engines', 'Your engine and the others.'), sl('crowd', 'Crowd', 'Cheers, gasps and chants.'), sl('music', 'Music', 'Menus, replays and kickoffs.'), sl('ui', 'Menu sounds', 'Clicks and ticks like the one you just heard.')));
    } else if (id === 'match') {
      const u = s.hud; put(body, h('div.st-l.scroll', { 'data-group': '' }, stepper('Bot strength', [{ v: 0, t: 'Follow my skill', note: 'Wins make opponents stronger, losses make them kinder. Used in the career, in cups and when a match says "Match my skill".' }, ...Array.from({ length: 10 }, (_, k) => ({ v: k + 1, t: `Always ${k + 1}  ${levelName(k + 1)}`, note: LEVEL_TEXT[k] }))], profile.save.fixedLevel, (v) => { setDifficulty(profile.save, v); profile.commit(); }), slider('Size of the numbers', 0.8, 1.3, 0.05, u.scale, (v) => { u.scale = v; apply(); }, pct, 'Makes the scoreboard, boost gauge and messages bigger or smaller.'),
        toggle('Names above cars', u.names, (v) => { u.names = v; apply(); }, 'Team mates also show how much boost they have.'), toggle('Arrow to the ball', u.ballArrow, (v) => { u.ballArrow = v; apply(); }, 'Points to the ball when you cannot see it.'),
        toggle('Tips', u.hints, (v) => { u.hints = v; apply(); }, 'Short tips during matches.'), toggle('Goal replays', u.replays, (v) => { u.replays = v; apply(); }, 'Shows each goal again. Hold jump to skip one.'), toggle('Rival chatter', u.chatter, (v) => { u.chatter = v; apply(); }, 'Rivals and captains say short lines during matches.')));
    } else {
      put(body, h('div.st-l.scroll', { 'data-group': '' }, h('p.note', null, 'Your progress is kept in this browser only. Clearing the browser\'s data deletes it, so save a copy now and then.'),
        h('div.btns.col', null, btn('Change your name', async () => { const n = await ui.ask('Your name', 'Shown on the scoreboard.', profile.name); if (n) { profile.name = n; ui.toast(`Hello, ${n}`, { kind: 'good' }); ui.refresh(); } }, { icon: 'pencil', sub: profile.name }), btn('Save a copy to a file', exportAll, { icon: 'download' }), btn('Load a copy from a file', () => void importAll(), { icon: 'upload' }), btn('Put all settings back to normal', async () => { if (await ui.confirm('Reset settings?', 'Keys, camera, picture and sound go back to how they were at first. Your career is safe.', 'Reset')) { Object.assign(s, defaultSettings()); apply(); ui.refresh(); } }, { icon: 'refresh' }),
          btn('Delete all progress', async () => { if ((await ui.confirm('Delete everything?', 'Your career, coins, cars and records will be gone for good.', 'Delete', true)) && (await ui.confirm('Are you sure?', 'This cannot be undone.', 'Yes, delete it all', true))) { profile.wipe(); location.reload(); } }, { icon: 'trash', kind: 'danger' }))));
    }
    if (at) ui.keepFocus(at);
  };
  const exportAll = () => {
    profile.flush(); const all: Record<string, string> = {}; for (const k of ['boostyard.save', 'boostyard.ui', 'boostyard.settings']) { const v = safeStore(k); if (v) all[k] = v; }
    const a = h<HTMLAnchorElement>('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ boostyard: 1, all })], { type: 'application/json' })), download: `boostyard-${profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); ui.toast('Copy saved to your downloads', { kind: 'good' });
  };
  const importAll = async () => {
    const f = h<HTMLInputElement>('input', { type: 'file', accept: '.json,application/json' });
    f.onchange = async () => {
      try { const d = JSON.parse(await f.files![0].text()); if (d.boostyard !== 1 || typeof d.all !== 'object' || !d.all) throw 0; if (!(await ui.confirm('Load this copy?', 'It replaces the progress in this browser.', 'Load it'))) return; profile.freeze(); for (const [k, v] of Object.entries(d.all)) if (/^boostyard\.(save|ui|settings)$/.test(k) && typeof v === 'string') { JSON.parse(v); safeStore(k, v); } location.reload(); }
      catch { ui.toast('That file is not a Boostyard copy.', { kind: 'bad' }); }
    }; f.click();
  };
  draw(T.id);
  return { el: ui.frame('Settings', body, { tabs: T, badge: false }), tabs: T, scrim: 'full', leave: () => { if (listening) removeEventListener('keydown', listening, true); } };
};
// A side view that moves with the sliders.
function camPic(c: CameraSettings) {
  const g = 150, cx = 300, d = c.distance * 0.52, hh = c.height * 0.52, x = cx - d, y = g - 14 - hh, t = Math.atan2(hh - 26, d + 330) + (-c.angle * Math.PI) / 180, half = ((c.fov / 2) * Math.PI) / 180 * 0.52, R = 560, p = (a: number) => `${x + Math.cos(a) * R} ${y + Math.sin(a) * R}`;
  return svg('0 0 640 200', `<path d="M0 ${g}h640v50H0z" fill="var(--ink-6)"/><path d="M${x} ${y}L${p(t - half)}L${p(t + half)}z" fill="var(--sun)" opacity=".16"/><path d="M${x} ${y}L${p(t - half)}M${x} ${y}L${p(t + half)}" stroke="var(--sun)" stroke-width="2"/>
    <path d="M${x} ${g + 16}H${cx}M${x} ${g + 10}v12M${cx} ${g + 10}v12" stroke="var(--mist)" stroke-width="2" fill="none"/><path d="M${x - 18} ${y}V${g}M${x - 24} ${y}h12" stroke="var(--mist)" stroke-width="2"/>
    <g transform="translate(${cx} ${g})"><path fill="var(--blue)" d="M-34-9h10l10-13h22l14 11 14 3v8h-70z"/><circle cx="-19" cy="-7" r="8" fill="var(--ink-9)"/><circle cx="21" cy="-7" r="8" fill="var(--ink-9)"/><circle cx="-19" cy="-7" r="3.500" fill="var(--chalk)"/><circle cx="21" cy="-7" r="3.500" fill="var(--chalk)"/></g>
    <circle cx="560" cy="${g - 24}" r="24" fill="var(--chalk)"/><g transform="translate(${x} ${y}) rotate(${(t * 180) / Math.PI})"><path fill="var(--chalk)" d="M-26-10h22v20h-22zM-4-4 8-10v20L-4 4z"/></g>`, 'cm-s');
}
