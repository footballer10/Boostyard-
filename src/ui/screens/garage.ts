import { howToGet, itemsOf, order, orderPrice, KIND_NAMES, KINDS, wears, RARITY_NAMES, setTitle } from '../../career/index';
import type { Item, ItemKind } from '../../career/index';
import { ACCENTS, BODIES, DECALS, PAINTS, plateChars, plateRude, plateWords, PLATES, raceNumber, TOPPERS, WHEELS_LIST } from '../../content/cosmetics';
import { EXPLOSIONS, TRAILS } from '../../content/fxlist';
import type { Team } from '../../game/types';
import { tabs } from '../controls';
import { h, put } from '../dom';
import type { Turntable } from '../garage3d';
import { icon } from '../icons';
import { profile } from '../profile';
import type { Screen, ScreenFactory } from '../ui';

const ICONS: Record<ItemKind, string> = { body: 'car', paint: 'paint', accent: 'pencil', wheels: 'wheel', trail: 'trail', explosion: 'burst', decal: 'decal', plate: 'plate', topper: 'topper' };
const BLURB = new Map<string, string>(); for (const [k, l] of [['body', BODIES], ['paint', PAINTS], ['accent', ACCENTS], ['wheels', WHEELS_LIST], ['trail', TRAILS], ['explosion', EXPLOSIONS], ['decal', DECALS], ['plate', PLATES], ['topper', TOPPERS]] as const) for (const i of l) if (i.blurb) BLURB.set(`${k}:${i.id}`, i.blurb);
const color = (it: Item): [string, string] | null => { if (it.kind === 'accent') { const c = ACCENTS.find((a) => a.id === it.id)?.color; return c ? [c, c] : null; } if (it.kind !== 'paint') return null; const p = PAINTS.find((x) => x.id === it.id); if (!p) return null; const c = p.color === 'team' ? 'var(--blue)' : p.color; return [c, p.second || c]; };
export const garage: ScreenFactory = (ui, a?: { tab?: ItemKind }): Screen => {
  const cv = h<HTMLCanvasElement>('canvas.gr-c'), list = h('div.gr-l.scroll', { 'data-group': '' }), info = h('div.gr-i'); let table: Turntable | null = null, dead = false, seen: Item | null = null, kind: ItemKind | 'title' = a?.tab || 'body', team: Team = profile.ui.side;
  const T = tabs([...KINDS.map((k) => ({ id: k as string, name: KIND_NAMES[k], icon: ICONS[k] })), { id: 'title', name: 'Title', icon: 'crown' }], kind, (id) => { kind = id as ItemKind; draw(); ui.keepFocus('.gr-l [data-first]'); });
  const showing = () => (kind === 'wheels' || kind === 'trail' || kind === 'explosion' || kind === 'plate' || kind === 'topper' ? kind : 'car');
  const look = (it: Item | null) => table?.set(it ? { ...profile.look, [it.kind]: it.id } : { ...profile.look }, team, showing());
  const view = (it: Item) => {
    seen = it; look(it); const own = profile.owns(it.key), on = wears(profile.look, it.kind) === it.id, text = BLURB.get(it.key);
    put(info, h('span.rar', { 'data-r': it.rarity }, RARITY_NAMES[it.rarity]), h('h2', null, it.name), text && h('p', null, text), h('p.gr-s', null, on ? [icon('check'), 'On your car now'] : own ? [h('kbd', null, 'Enter'), 'Put it on'] : [icon('lock'), howToGet(it.key)]), !own && orderPrice(it.key) > 0 && h('p.gr-s', null, h('kbd', null, 'Enter'), `Order it now for ${orderPrice(it.key).toLocaleString('en')} coins`), own && writes(it) && h('p.gr-s', null, h('kbd', null, 'R'), it.kind === 'plate' ? `Change the letters: ${plateWords(profile.look.plateText)}` : `Change the number: ${raceNumber(profile.look.number)}`), it.kind === 'decal' && it.id !== 'none' && h('p.note', null, 'Decals use your trim colour.'));
  };
  // Letters on the plate and the number in the roundel are the player's own.
  const writes = (it: Item) => (it.kind === 'plate' && it.id !== 'none') || (it.kind === 'decal' && it.id === 'number');
  const write = async (it: Item) => {
    if (it.kind === 'plate') {
      const t = await ui.ask('Your plate', 'Up to 6 letters or numbers.', plateChars(profile.look.plateText), 6); if (t === null) return; const a = plateChars(t);
      if (!a || plateRude(a)) { ui.toast(a ? 'Please pick something friendlier' : 'Use letters or numbers', { kind: 'bad' }); return; } profile.look = { ...profile.look, plateText: a };
    } else {
      const t = await ui.ask('Your race number', 'Any number from 0 to 99.', String(raceNumber(profile.look.number)), 2); if (t === null) return; if (!/^\d{1,2}$/.test(t)) { ui.toast('Use a number from 0 to 99', { kind: 'bad' }); return; } profile.look = { ...profile.look, number: Number(t) };
    }
    ui.sound('unlock'); draw(); ui.keepFocus(`[data-k="${it.key}"]`); view(it);
  };
  const use = async (it: Item) => {
    if (!profile.owns(it.key) && orderPrice(it.key)) {
      const p = orderPrice(it.key), have = profile.save.coins; if (have < p) { ui.toast(`${it.name} costs ${p.toLocaleString('en')} coins to order`, { kind: 'bad', icon: 'lock', sub: `You have ${have.toLocaleString('en')}. It is cheaper on days when the shop has it.` }); return; }
      if (!(await ui.confirm(`Order ${it.name}?`, `${p.toLocaleString('en')} coins. You have ${have.toLocaleString('en')}. It is cheaper on days when the shop has it.`, 'Order'))) return;
      const r = order(profile.save, it.key); if (!r.ok) { ui.toast(r.text, { kind: 'bad' }); return; } profile.commit(); ui.sound('buy'); ui.toast(r.text, { kind: 'good', icon: 'check' }); draw(); ui.keepFocus(`[data-k="${it.key}"]`); view(it); return;
    }
    if (!profile.owns(it.key)) { ui.toast(`${it.name} is locked`, { kind: 'bad', icon: 'lock', sub: howToGet(it.key) }); return; }
    if (wears(profile.look, it.kind) !== it.id) { profile.look = { ...profile.look, [it.kind]: it.id, ...(it.kind === 'plate' && !profile.look.plateText && !plateRude(profile.name) ? { plateText: plateChars(profile.name) } : {}) }; ui.sound('unlock'); } else if (writes(it)) { void write(it); return; } draw(); ui.keepFocus(`[data-k="${it.key}"]`); view(it);
  };
  const titles = () => {
    seen = null; look(null); const cur = profile.save.title;
    put(info, h('h2', null, cur || 'Rookie driver'), h('p', null, 'Titles show under your name. Win them in the career, in cups and by going up levels.'));
    put(list, ['', ...profile.save.titles].map((t) => h('button.it', { 'data-k': `t:${t}`, 'data-first': t === cur, 'data-home': t === cur, 'aria-pressed': String(t === cur), onclick: () => { setTitle(profile.save, t); profile.commit(); titles(); ui.keepFocus('.gr-l [data-first]'); } }, h('i.rb-r'), h('b', null, t || 'Rookie driver'), t === cur ? icon('check') : null)));
  };
  const draw = () => {
    if (kind === 'title') { titles(); return; }
    const l = [...itemsOf(kind)].sort((x, y) => Number(y.id === 'none') - Number(x.id === 'none') || Number(profile.owns(y.key)) - Number(profile.owns(x.key)));
    put(list, l.map((it) => { const on = wears(profile.look, it.kind) === it.id, own = profile.owns(it.key), c = color(it); return h('button.it', { 'data-k': it.key, 'data-r': it.rarity, 'data-first': on, 'data-home': on, 'aria-pressed': String(on), class: own ? '' : 'lock', onclick: () => use(it), onfocus: () => view(it), 'data-sound': own ? undefined : 'error' }, h('i.rb-r'), c && h('span.sw2', { style: { background: c[0] === c[1] ? c[0] : `linear-gradient(120deg, ${c[0]} 55%, ${c[1]} 55%)` } }), h('b', null, it.name), !own ? icon('lock') : on ? icon('check') : null); })); list.scrollTop = 0;
  };
  const flip = () => { team = team ? 0 : 1; profile.ui.side = team; profile.commit(); look(seen); };
  draw();
  const el = ui.frame('Garage', h('div.gr', null, list, info), { tabs: T, cls: 'garage', hints: h('button.hint', { tabIndex: -1, onclick: flip }, h('kbd', null, 'T'), 'Other team colour') }); el.prepend(cv);
  void import('../garage3d').then(({ Turntable }) => { if (dead) return; try { table = new Turntable(cv, { ...profile.look }, team); look(seen); } catch (e) { console.error(e); } });
  cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); let x = e.clientX; cv.onpointermove = (m) => { table?.turn((m.clientX - x) * 0.01); x = m.clientX; }; }; cv.onpointerup = () => { cv.onpointermove = null; };
  return { el, tabs: T, arena: false, scrim: 'solid', music: 'garage', leave: () => { dead = true; table?.dispose(); table = null; }, onKey: (e) => { if (e.code === 'KeyT') { flip(); return true; } if (e.code === 'KeyR' && seen && writes(seen) && profile.owns(seen.key)) { void write(seen); return true; } } };
};
