// The list of cosmetic items. The game hands over the real lists with setCatalog; until then a small stand-in is used so logic and tests work alone.
import type { CarLook } from '../game/types';
import { hash, rng } from './rng';
import type { Item, ItemKind, Rarity } from './types';

export interface CatalogEntry { id: string; name: string; rarity: Rarity; blurb?: string }
export interface CatalogInput { bodies: readonly CatalogEntry[]; paints: readonly CatalogEntry[]; accents: readonly CatalogEntry[]; wheels: readonly CatalogEntry[]; trails: readonly CatalogEntry[]; explosions: readonly CatalogEntry[] }
export const KINDS: ItemKind[] = ['body', 'paint', 'accent', 'wheels', 'trail', 'explosion'];
export const KIND_NAMES: Record<ItemKind, string> = { body: 'Car', paint: 'Paint', accent: 'Trim colour', wheels: 'Wheels', trail: 'Boost trail', explosion: 'Goal explosion' };
export const RARITIES: Rarity[] = ['common', 'rare', 'epic', 'legendary'];
export const RARITY_NAMES: Record<Rarity, string> = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' };
export const PRICES: Record<Rarity, number> = { common: 400, rare: 1000, epic: 2400, legendary: 5500 };

export type Unlock = { by: 'free' } | { by: 'level'; level: number } | { by: 'shop' } | { by: 'boss'; division: number } | { by: 'medal'; division: number } | { by: 'cup'; cup: number } | { by: 'prestige'; n: number };

let items: Item[] = [], byKey = new Map<string, Item>(), plan = new Map<string, Unlock>(), free: Record<ItemKind, string>;
export const LEVEL_CAP = 100;

export function setCatalog(c: CatalogInput) {
  const lists: Record<ItemKind, readonly CatalogEntry[]> = { body: c.bodies, paint: c.paints, accent: c.accents, wheels: c.wheels, trail: c.trails, explosion: c.explosions };
  items = []; byKey = new Map(); plan = new Map(); free = {} as Record<ItemKind, string>;
  for (const kind of KINDS) {
    const l = lists[kind], named = kind === 'paint' ? 'team' : kind === 'trail' || kind === 'explosion' ? 'classic' : '';
    free[kind] = (l.find((e) => e.id === named) || l[0] || { id: 'default' }).id;
    for (const e of l) {
      const it: Item = { kind, id: e.id, key: `${kind}:${e.id}`, name: e.name, blurb: e.blurb, rarity: RARITIES.includes(e.rarity) ? e.rarity : 'common' };
      if (byKey.has(it.key)) continue;
      items.push(it); byKey.set(it.key, it);
      if (e.id === free[kind] || e === l[0]) plan.set(it.key, { by: 'free' });
    }
  }
  planUnlocks();
}
// Decides where every item comes from. The order depends only on the ids, so adding an item later moves little.
function planUnlocks() {
  const left = items.filter((i) => !plan.has(i.key)).sort((a, b) => hash('unlock', a.key) - hash('unlock', b.key));
  const take = (rar: Rarity[], kinds?: ItemKind[]) => {
    for (const r of rar) { const i = left.findIndex((x) => x.rarity === r && (!kinds || kinds.includes(x.kind))); if (i >= 0) return left.splice(i, 1)[0]; }
    return null;
  };
  const showy: ItemKind[] = ['body', 'explosion', 'trail'];
  for (let d = 0; d < 8; d++) {                    // the prizes people work for: one per boss
    const it = take(d < 2 ? ['rare', 'epic'] : d < 5 ? ['epic', 'rare'] : ['legendary', 'epic'], showy);
    if (it) plan.set(it.key, { by: 'boss', division: d });
  }
  for (let d = 0; d < 8; d++) { const it = take(d < 4 ? ['rare', 'common'] : ['epic', 'rare']); if (it) plan.set(it.key, { by: 'medal', division: d }); }
  for (let c = 0; c < 10; c++) { const it = take(c < 5 ? ['rare'] : ['epic', 'rare']); if (it) plan.set(it.key, { by: 'cup', cup: c }); }
  for (let n = 1; n <= 3; n++) { const it = take(['legendary']); if (it) plan.set(it.key, { by: 'prestige', n }); }
  // About half of the rest come from levels, rarer ones later; the shop sells the other half.
  const forLevels = Math.min(60, Math.ceil(left.length / 2)), lvl: Item[] = [];
  const want: Record<Rarity, number> = { common: 0.5, rare: 0.5, epic: 0.45, legendary: 0.4 };
  for (const r of RARITIES) { const of = left.filter((x) => x.rarity === r); lvl.push(...of.slice(0, Math.round(of.length * want[r]))); }
  const chosen = lvl.slice(0, forLevels);
  chosen.forEach((it, i) => plan.set(it.key, { by: 'level', level: Math.min(LEVEL_CAP, 2 + Math.round((i / Math.max(1, chosen.length - 1)) ** 1.25 * 96)) }));
  for (const it of left) if (!plan.has(it.key)) plan.set(it.key, { by: 'shop' });
}
export const allItems = () => items;
export const itemsOf = (kind: ItemKind) => items.filter((i) => i.kind === kind);
export const getItem = (key: string) => byKey.get(key);
export const itemId = (kind: ItemKind, id: string) => byKey.get(`${kind}:${id}`);
export const unlockOf = (key: string): Unlock => plan.get(key) || { by: 'shop' };
export const itemsFrom = (f: (u: Unlock) => boolean) => items.filter((i) => f(unlockOf(i.key)));
export const defaultLook = (): CarLook => ({ body: free.body, paint: free.paint, accent: free.accent, wheels: free.wheels, trail: free.trail, explosion: free.explosion });
// A steady look for a named bot: always the same car for the same name. Team paint keeps sides readable.
export function lookFor(seed: string, fancy = 0): CarLook {
  const r = rng('look', seed), pickOf = (k: ItemKind) => { const l = itemsOf(k).filter((i) => RARITIES.indexOf(i.rarity) <= 1 + fancy * 2); return l.length ? r.pick(l).id : free[k]; };
  return { body: pickOf('body'), paint: free.paint, accent: pickOf('accent'), wheels: pickOf('wheels'), trail: pickOf('trail'), explosion: pickOf('explosion') };
}
const fake = (names: string): CatalogEntry[] => names.split(',').map((n, i) => ({ id: n.toLowerCase().replace(/ /g, '-'), name: n, rarity: RARITIES[i < 2 ? 0 : i % 7 === 6 ? 3 : i % 3 === 2 ? 2 : i % 2] }));
setCatalog({
  bodies: fake('Scrapper,Pebble,Bandit,Comet,Tugboat,Hornet,Phantom,Biscuit,Marlin,Anvil'), paints: fake('Team,Matte,Gloss,Pearl,Chrome,Candy,Galaxy,Rust,Camo,Carbon,Frost,Lava,Stripes,Splash'),
  accents: fake('White,Black,Gold,Mint,Coral,Sky,Lilac,Lime,Sand,Ruby'), wheels: fake('Stock,Spoke,Disc,Turbine,Cog,Star,Hex,Blade,Donut,Wire,Halo,Paddle'),
  trails: fake('Classic,Flame,Bubbles,Sparks,Ribbon,Pixels,Comet Tail,Petals,Snow,Neon,Smoke,Stars'), explosions: fake('Classic,Confetti,Shockwave,Fireworks,Splash,Vortex,Supernova,Popcorn,Lightning,Bloom,Balloons,Toast'),
});
