import type { GameAudio } from '../audio/audio';
import { buildScene, factsFor, markScene } from '../career/index';
import { ScenePlayer } from '../game/scene';
import type { SceneLine } from '../game/scene';
import type { View } from '../render/view';
import './css/scene.css';
import { h, put } from './dom';
import { profile } from './profile';
import type { UI } from './ui';

// Shows a career scene: black bars, a title while it loads, and the box with who is speaking. Any key or click ends it.
export async function playScene(ui: UI, id: string, replay = false): Promise<void> {
  const s = profile.save, seen = s.career.scenes.find((x) => x.id === id), facts = replay ? seen?.f || factsFor(s, id) : markScene(s, id); if (!replay) { profile.commit(); profile.flush(); }
  const def = buildScene(id, facts, { name: profile.name, look: profile.look }), g = ui.game as unknown as { view: View; audio: GameAudio };
  const box = h('div.sc-box', { 'aria-live': 'polite' }), card = h('div.sc-card', null, h('small', null, def.kicker), h('h1', null, def.title)), el = h('div.sc', null, h('i.sc-bar'), h('i.sc-bar.b'), box, h('div.sc-skip', null, h('kbd', null, 'Any key'), 'Skip'), h('div.sc-cur', null, card));
  const p = new ScenePlayer(def), born = performance.now(); let ready = false, type = 0;
  const line = (l: SceneLine | null) => {
    clearInterval(type); if (!l) { box.classList.remove('on'); return; }
    const words = l.text.split(' ').map((w) => h('span', null, `${w} `)); box.classList.toggle('solo', !l.face); put(box, l.face ? h('div.sc-f', { class: `t${l.team}` }, h('img', { src: l.face, alt: '' })) : null, h('div.sc-t', null, h('div.sc-n', null, h('b', null, l.who), l.sub && l.sub !== l.who && h('small', null, l.sub)), h('p', null, words)));
    box.classList.remove('on'); void box.offsetWidth; box.classList.add('on'); let i = 0; type = window.setInterval(() => { for (let k = 0; k < 1 && i < words.length; k++) words[i++].classList.add('in'); if (i >= words.length) clearInterval(type); }, Math.min(65, ((l.secs - 1.5) * 1000) / words.length));
  };
  const skip = (e: Event) => { if (e instanceof KeyboardEvent) { if (e.metaKey || e.ctrlKey || e.altKey) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; } if (performance.now() - born < 350) return; if (!ready) el.classList.add('bye'); p.skip(); };
  addEventListener('keydown', skip, true); el.addEventListener('pointerdown', skip);
  try { await ui.cinema(el, () => p.run(g.view, g.audio, { ready: () => { ready = true; setTimeout(() => el.classList.add('go'), Math.max(0, 900 - (performance.now() - born))); }, line, end: () => { el.classList.remove('go'); el.classList.add('bye'); } })); }
  catch (e) { console.error(e); } finally { clearInterval(type); removeEventListener('keydown', skip, true); }
}
