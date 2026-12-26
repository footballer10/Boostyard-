// Levels, coins, items, titles and the shop.
import type { CarLook } from '../game/types';
import { plateChars, plateRude, raceNumber } from '../content/cosmetics';
import { allItems, defaultLook, EXTRAS, getItem, itemId, itemsFrom, KINDS, LEVEL_CAP, PRICES, unlockOf, wears } from './catalog';
import { DIVISIONS } from './divisions';
import { ATTRS, growMate, shiftMood } from './mates';
import { hash, rng } from './rng';
import type { Answer } from './mates';
import type { Item, ItemKind, News, Rarity, Save } from './types';

export const xpToNext = (level: number) => (level >= LEVEL_CAP ? 0 : 300 + 11 * level);
export function levelInfo(xp: number): { level: number; into: number; need: number; frac: number } {
  let l = 1, x = Math.max(0, xp);
  while (l < LEVEL_CAP && x >= xpToNext(l)) x -= xpToNext(l++);
  const need = xpToNext(l); return { level: l, into: Math.floor(x), need, frac: need ? x / need : 1 };
}
export const LEVEL_TITLES: [number, string][] = [[5, 'Learner Driver'], [10, 'Bumper Buddy'], [15, 'Pad Collector'], [20, 'Weekend Racer'], [25, 'Corner Cutter'], [30, 'Wall Walker'], [35, 'Kickoff King'], [40, 'Boost Baron'], [45, 'Airborne'], [50, 'Half Way Hero'], [60, 'Garage Legend'], [70, 'Crowd Favourite'], [80, 'Unstoppable-ish'], [90, 'Nearly There'], [100, 'Boostyard Immortal']];
export const levelCoins = (l: number) => 30 + 3 * l + (l % 10 === 0 ? 200 : 0);
export interface LevelReward { level: number; coins: number; items: Item[]; title?: string; reached: boolean }
export const levelReward = (level: number, reached = false): LevelReward => ({ level, coins: levelCoins(level), items: itemsFrom((u) => u.by === 'level' && u.level === level), title: LEVEL_TITLES.find((t) => t[0] === level)?.[1], reached });
export const levelTrack = (s: Save): LevelReward[] => { const l = levelInfo(s.xp).level; return Array.from({ length: LEVEL_CAP - 1 }, (_, i) => levelReward(i + 2, i + 2 <= l)); };

export const owns = (s: Save, key: string) => unlockOf(key).by === 'free' || s.owned.includes(key);
export const newsItem = (it: Item, why: string): News => ({ kind: 'unlock', title: it.name, text: why, item: it, good: true });
export function giveItem(s: Save, it: Item | undefined, why: string, news: News[]): boolean {
  if (!it || owns(s, it.key)) return false;
  s.owned.push(it.key); news.push(newsItem(it, why)); return true;
}
export function giveTitle(s: Save, t: string, news: News[]) { if (!s.titles.includes(t)) { s.titles.push(t); news.push({ kind: 'title', title: `New title: ${t}`, text: 'Wear it under your name.', good: true }); } }
export function giveCoins(s: Save, n: number) { const v = Math.round(n); s.coins = Math.max(0, s.coins + v); if (v > 0) s.coinsEarned += v; return v; }
export function giveXp(s: Save, n: number, news: News[]) {
  const a = levelInfo(s.xp).level; s.xp += Math.round(Math.max(0, n)); const b = levelInfo(s.xp).level;
  for (let l = a + 1; l <= b; l++) {
    const r = levelReward(l); giveCoins(s, r.coins); news.push({ kind: 'level', title: `Level ${l}`, text: `${r.coins} coins`, good: true });
    for (const it of r.items) giveItem(s, it, `Reached level ${l}`, news);
    if (r.title) giveTitle(s, r.title, news);
  }
}
// A present: something not owned yet from the shop's list, close to the wanted rarity. Coins if there is nothing left.
export function giveDrop(s: Save, rarity: Rarity, seed: string | number, why: string, news: News[]) {
  const l = itemsFrom((u) => u.by === 'shop').filter((i) => !owns(s, i.key)), same = l.filter((i) => i.rarity === rarity), pool = same.length ? same : l.filter((i) => PRICES[i.rarity] <= PRICES[rarity]);
  if (pool.length) giveItem(s, rng('drop', s.seed, seed).pick(pool), why, news); else { const c = Math.round(PRICES[rarity] / 3); giveCoins(s, c); news.push({ kind: 'coins', title: `${c} coins`, text: why, good: true }); }
}
// ---- garage ----
export interface GarageItem { item: Item; owned: boolean; equipped: boolean; how: string }
export function howToGet(key: string): string {
  const u = unlockOf(key);
  return u.by === 'free' ? 'Yours from the start' : u.by === 'level' ? `Reach level ${u.level}` : u.by === 'boss' ? `Beat the boss of the ${DIVISIONS[u.division].name}` : u.by === 'medal' ? `Win a gold medal in the ${DIVISIONS[u.division].name}` : u.by === 'cup' ? 'Win a special cup' : u.by === 'prestige' ? `Win the championship on encore ${u.n}` : 'In the shop, or as a match present';
}
export const garage = (s: Save, kind: ItemKind): GarageItem[] => allItems().filter((i) => i.kind === kind).map((item) => ({ item, owned: owns(s, item.key), equipped: wears(s.look, kind) === item.id, how: howToGet(item.key) }));
export function equip(s: Save, kind: ItemKind, id: string): boolean { if (!itemId(kind, id) || !owns(s, `${kind}:${id}`)) return false; s.look = { ...s.look, [kind]: id }; return true; }
export function setTitle(s: Save, t: string): boolean { if (t && !s.titles.includes(t)) return false; s.title = t; return true; }
export const fixLook = (s: Save, l: Partial<CarLook> | undefined): CarLook => { const d = defaultLook(); for (const k of KINDS) { const id = l?.[k]; if (typeof id === 'string' && itemId(k, id) && owns(s, `${k}:${id}`)) d[k] = id; } const t = plateChars(l?.plateText); d.plateText = plateRude(t) ? '' : t; d.number = raceNumber(l?.number); return d; };
// Decals, plates and toppers arrived later: whoever already passed the level or beat the boss gets them now.
export function catchUp(s: Save) {
  const l = levelInfo(s.xp).level, h = (Array.isArray(s.career.history) ? s.career.history : []) as { division?: number; medal?: string }[], won = (d: number, gold: boolean) => h.some((x) => x?.division === d && (!gold || x.medal === 'gold'));
  for (const i of allItems()) { const u = unlockOf(i.key); if (EXTRAS.includes(i.kind) && !owns(s, i.key) && ((u.by === 'level' && u.level <= l) || (u.by === 'boss' && won(u.division, false)) || (u.by === 'medal' && won(u.division, true)))) s.owned.push(i.key); }
}

// ---- shop: six items and two services, new every day ----
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const weekKey = (d = new Date()) => dateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)));
export interface ShopEntry { id: string; name: string; text: string; price: number; fullPrice: number; item?: Item; sold: boolean; affordable: boolean }
const SERVICES = [
  { id: 'party', name: 'Pizza night', text: 'Every team mate cheers up a lot.', price: 250, run: (s: Save) => s.roster.forEach((m) => shiftMood(m, 20)) },
  { id: 'coach', name: 'Guest coach', text: 'Your two starters each improve their weakest skill by 3.', price: 700, run: (s: Save) => s.roster.filter((m) => s.lineup.includes(m.id)).forEach((m) => growMate(m, ATTRS.reduce((a, k) => (m.attrs[k] < m.attrs[a] ? k : a), ATTRS[0]), 3)) },
  { id: 'posters', name: 'Poster campaign', text: '150 new fans. More fans means more coins from every match.', price: 450, run: (s: Save) => { s.fans += 150; } },
  { id: 'scout', name: 'Hire a scout', text: 'A full report on your next opponent, and double pay for match goals.', price: 200, run: (s: Save) => { if (!s.buffs.includes('scouted')) s.buffs.push('scouted'); } },
];
export function shop(s: Save, now = new Date()): ShopEntry[] {
  const day = dateKey(now), done = (id: string) => s.shop.bought.includes(`${day}|${id}`), r = rng('shop', day);
  const items = itemsFrom((u) => u.by === 'shop').filter((i) => !owns(s, i.key) || done(i.key)).sort((a, b) => hash(day, a.key) - hash(day, b.key)).slice(0, 6);
  const e = items.map((item, i): ShopEntry => { const fullPrice = PRICES[item.rarity], price = i === 0 ? Math.round((fullPrice * 0.75) / 10) * 10 : fullPrice; return { id: item.key, name: item.name, text: i === 0 ? 'Deal of the day' : '', price, fullPrice, item, sold: done(item.key), affordable: s.coins >= price }; });
  return [...e, ...r.shuffle(SERVICES).slice(0, 2).map((x) => ({ id: x.id, name: x.name, text: x.text, price: x.price, fullPrice: x.price, sold: done(x.id), affordable: s.coins >= x.price }))];
}
// Special order from the garage: any shop item, any day, for half as much again as its shop price.
export const orderPrice = (key: string) => (unlockOf(key)?.by === 'shop' ? PRICES[getItem(key)!.rarity] * 1.5 : 0);
export function order(s: Save, key: string): Answer {
  const p = orderPrice(key), it = getItem(key); if (!p || !it || owns(s, key)) return { ok: false, text: 'That is not for sale.' };
  if (s.coins < p) return { ok: false, text: `You need ${p - s.coins} more coins.` };
  s.coins -= p; s.owned.push(key); return { ok: true, text: `${it.name} is yours!` };
}
export function buy(s: Save, id: string, now = new Date()): Answer & { item?: Item } {
  const e = shop(s, now).find((x) => x.id === id);
  if (!e || e.sold) return { ok: false, text: 'That is not for sale today.' };
  if (!e.affordable) return { ok: false, text: `You need ${e.price - s.coins} more coins.` };
  s.coins -= e.price; const day = dateKey(now); s.shop.bought = [...s.shop.bought.filter((b) => b.startsWith(day)), `${day}|${id}`];
  if (e.item) { s.owned.push(e.item.key); return { ok: true, text: `${e.name} is yours!`, item: getItem(e.item.key) }; }
  SERVICES.find((x) => x.id === id)?.run(s); return { ok: true, text: `${e.name}: done.` };
}
