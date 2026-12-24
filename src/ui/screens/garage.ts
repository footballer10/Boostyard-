import { itemsOf, KIND_NAMES, KINDS, PRICES, RARITY_NAMES, unlockOf } from '../../career/catalog';
import type { Item, ItemKind } from '../../career/types';
import { DIVISIONS } from '../../career/divisions';
import { ACCENTS, BODIES, PAINTS, WHEELS_LIST } from '../../content/cosmetics';
import { EXPLOSIONS, TRAILS } from '../../content/fxlist';
import type { Team } from '../../game/types';
import { tabs } from '../controls';
import { h, put } from '../dom';
import type { Turntable } from '../garage3d';
import { icon } from '../icons';
import { profile } from '../profile';
import type { Screen, ScreenFactory } from '../ui';

const ICONS: Record<ItemKind, string> = { body: 'car', paint: 'paint', accent: 'pencil', wheels: 'wheel', trail: 'trail', explosion: 'burst' };
const BLURB = new Map<string, string>(); for (const [k, l] of [['body', BODIES], ['paint', PAINTS], ['accent', ACCENTS], ['wheels', WHEELS_LIST], ['trail', TRAILS], ['explosion', EXPLOSIONS]] as const) for (const i of l) if (i.blurb) BLURB.set(`${k}:${i.id}`, i.blurb);
const color = (it: Item): [string, string] | null => { if (it.kind === 'accent') { const c = ACCENTS.find((a) => a.id === it.id)?.color; return c ? [c, c] : null; } if (it.kind !== 'paint') return null; const p = PAINTS.find((x) => x.id === it.id); if (!p) return null; const c = p.color === 'team' ? 'var(--blue)' : p.color; return [c, p.second || c]; };
export function howTo(key: string, item: Item): string {
  const u = unlockOf(key);
  switch (u.by) {
    case 'free': return 'Yours from the start.'; case 'level': return `Reach level ${u.level}. You are level ${profile.level().level}.`; case 'shop': return `Sold in the shop for ${PRICES[item.rarity].toLocaleString('en-GB')} coins.`;
    case 'boss': return `Beat the boss team of division ${u.division + 1}, ${DIVISIONS[u.division]?.name || 'the career'}.`; case 'medal': return `Finish division ${u.division + 1}, ${DIVISIONS[u.division]?.name || 'the career'}, with a gold medal.`; case 'cup': return 'Win it in a cup.'; case 'prestige': return 'Win the world championship and start the career again.';
  }
}
export const garage: ScreenFactory = (ui, a?: { tab?: ItemKind }): Screen => {
  const cv = h<HTMLCanvasElement>('canvas.gr-c'), list = h('div.gr-l.scroll', { 'data-group': '' }), info = h('div.gr-i'); let table: Turntable | null = null, dead = false, seen: Item | null = null, kind: ItemKind = a?.tab || 'body', team: Team = profile.ui.side;
  const T = tabs(KINDS.map((k) => ({ id: k, name: KIND_NAMES[k], icon: ICONS[k] })), kind, (id) => { kind = id as ItemKind; draw(); ui.keepFocus('.gr-l [data-first]'); });
  const showing = () => (kind === 'wheels' || kind === 'trail' || kind === 'explosion' ? kind : 'car');
  const look = (it: Item | null) => table?.set(it ? { ...profile.look, [it.kind]: it.id } : { ...profile.look }, team, showing());
  const view = (it: Item) => {
    seen = it; look(it); const own = profile.owns(it.key), on = profile.look[it.kind] === it.id, text = BLURB.get(it.key);
    put(info, h('span.rar', { 'data-r': it.rarity }, RARITY_NAMES[it.rarity]), h('h2', null, it.name), text && h('p', null, text), h('p.gr-s', null, on ? [icon('check'), 'On your car now'] : own ? [h('kbd', null, 'Enter'), 'Put it on'] : [icon('lock'), howTo(it.key, it)]));
  };
  const use = (it: Item) => {
    if (!profile.owns(it.key)) { ui.toast(`${it.name} is locked`, { kind: 'bad', icon: 'lock', sub: howTo(it.key, it) }); return; }
    if (profile.look[it.kind] !== it.id) { profile.look = { ...profile.look, [it.kind]: it.id }; ui.sound('unlock'); } for (const b of list.querySelectorAll<HTMLElement>('.it')) { const on = b.dataset.k === it.key; b.setAttribute('aria-pressed', String(on)); } view(it);
  };
  const draw = () => {
    const l = [...itemsOf(kind)].sort((x, y) => Number(profile.owns(y.key)) - Number(profile.owns(x.key)));
    put(list, l.map((it) => { const on = profile.look[it.kind] === it.id, own = profile.owns(it.key), c = color(it); return h('button.it', { 'data-k': it.key, 'data-r': it.rarity, 'data-first': on, 'data-home': on, 'aria-pressed': String(on), class: own ? '' : 'lock', onclick: () => use(it), onfocus: () => view(it), 'data-sound': own ? undefined : 'error' }, h('i.rb-r'), c && h('span.sw2', { style: { background: c[0] === c[1] ? c[0] : `linear-gradient(120deg, ${c[0]} 55%, ${c[1]} 55%)` } }), h('b', null, it.name), !own ? icon('lock') : on ? icon('check') : null); })); list.scrollTop = 0;
  };
  const flip = () => { team = team ? 0 : 1; profile.ui.side = team; profile.commit(); look(seen); };
  draw();
  const el = ui.frame('Garage', h('div.gr', null, list, info), { tabs: T, cls: 'garage', hints: h('button.hint', { tabIndex: -1, onclick: flip }, h('kbd', null, 'T'), 'Other team colour') }); el.prepend(cv);
  void import('../garage3d').then(({ Turntable }) => { if (dead) return; try { table = new Turntable(cv, { ...profile.look }, team); look(seen); } catch (e) { console.error(e); } });
  cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); let x = e.clientX; cv.onpointermove = (m) => { table?.turn((m.clientX - x) * 0.01); x = m.clientX; }; }; cv.onpointerup = () => { cv.onpointermove = null; };
  return { el, tabs: T, arena: false, scrim: 'solid', music: 'garage', leave: () => { dead = true; table?.dispose(); table = null; }, onKey: (e) => { if (e.code === 'KeyT') { flip(); return true; } } };
};
