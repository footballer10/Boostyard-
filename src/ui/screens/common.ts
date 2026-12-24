import { RIVALS } from '../../bots/rivals';
import type { PlayerSlot } from '../../game/api';
import type { ArenaId, CarLook, ModeId, Team } from '../../game/types';
import { MODES as GAME_MODES } from '../../game/modes';
import { LEVEL_NAMES, STYLE_NAMES } from '../../bots/types';
import type { BotProfile, Style } from '../../bots/types';
import { lookFor } from '../../career/catalog';
import { h } from '../dom';
import { svg } from '../icons';
import { profile } from '../profile';

export const ARENAS: { id: ArenaId; name: string; blurb: string }[] = [
  { id: 'sunset', name: 'Sunset City', blurb: 'Warm light, long shadows, a skyline full of windows.' },
  { id: 'neon', name: 'Neon Night', blurb: 'Rain-dark streets and signs that never switch off.' },
  { id: 'snow', name: 'Snowy Mountain', blurb: 'Cold air above the clouds.' },
  { id: 'canyon', name: 'Desert Canyon', blurb: 'Red rock walls and a hard blue sky.' },
  { id: 'orbital', name: 'Orbital Station', blurb: 'A pitch in space, with a planet for a backdrop.' },
];
export const arenaName = (id: string) => ARENAS.find((a) => a.id === id)?.name || id;
const MODE_ICONS: Record<ModeId, string> = { soccar: 'ball', hoops: 'target', puck: 'wheel', power: 'bolt' };
export const MODES = (Object.keys(GAME_MODES) as ModeId[]).map((id) => ({ id, icon: MODE_ICONS[id], ...GAME_MODES[id] }));
const win = (x: number, y: number, w: number, hh: number, c: string) => { let s = ''; for (let i = 0; i < w; i++) for (let j = 0; j < hh; j++) if ((i * 7 + j * 5 + x) % 3) s += `<path fill="${c}" d="M${x + 3 + i * 5} ${y + 4 + j * 7}h2.500v3.500h-2.500z"/>`; return s; };
const pitch = (a: string, b: string, l: string) => `<path fill="${a}" d="M0 78h160v22H0z"/><path fill="${b}" d="M20 78h20l-10 22H0zM60 78h20v22H52zM100 78h20l22 22h-28z"/><path stroke="${l}" stroke-width="1.2" fill="none" d="M0 78h160M80 78v22M62 100c0-9 8-14 18-14s18 5 18 14"/>`;
// Little posters, one per arena, drawn by hand so menus work before any 3D is loaded.
const POSTER: Record<ArenaId, string> = {
  sunset: `<path fill="#ff8a4c" d="M0 0h160v100H0z"/><path fill="#ffb25e" d="M0 34h160v66H0z"/><path fill="#ffd383" d="M0 56h160v44H0z"/><circle cx="112" cy="58" r="21" fill="#fff0c2"/><path fill="#a63f63" d="M0 78V52h12V40h14v18h9V30h12v-6h4v6h6v28h10V46h15v18h11V50h9v14h22V38h13v20h9V48h14v30z"/><path fill="#5c2352" d="M0 78V63h20v-9h12v12h18V58h16v11h30v-7h14v7h20v-9h12v6h18v12z"/>${win(33, 34, 3, 3, '#ffd383')}${pitch('#2f8f5b', '#38a368', '#fff')}`,
  neon: `<path fill="#120b3a" d="M0 0h160v100H0z"/><path fill="#1d1260" d="M0 44h160v56H0z"/><path fill="#0a0626" d="M4 78V26h22v52zM34 78V12h20v66zM66 78V36h26v42zM100 78V18h18v60zM126 78V32h28v46z"/><path stroke="#ff3fa4" stroke-width="2.2" fill="none" d="M34 78V12h20v66M126 78V32h28v46"/><path stroke="#2ce6ff" stroke-width="2.2" fill="none" d="M4 78V26h22v52M100 78V18h18v60"/><path stroke="#ffd12b" stroke-width="2.2" fill="none" d="M66 78V36h26v42"/><path fill="#ff3fa4" d="M39 22h10v4H39zM39 30h10v4H39z"/><path fill="#2ce6ff" d="M104 26h10v14h-10z"/><path fill="#ffd12b" d="m79 42 7 10H72z"/>${pitch('#16224f', '#1c2b66', '#2ce6ff')}`,
  snow: `<path fill="#7cc4f2" d="M0 0h160v100H0z"/><path fill="#a9dcfa" d="M0 40h160v60H0z"/><path fill="#5b82b8" d="m0 78 34-52 24 34 28-46 38 54 14-18 22 28z"/><path fill="#fff" d="m34 26 13 18-8-2-5 6-5-7-7 3zM86 14l17 24-9-3-7 8-7-9-9 5zM138 50l9 11-6-1-3 4-4-5z"/><path fill="#e9f5ff" d="M0 78c20-9 40-9 60-3s60 4 100-5v8z"/><path fill="#26537a" d="m12 78 6-16 6 16zM140 76l6-17 6 17zM128 78l5-13 5 13z"/><g fill="#fff"><circle cx="20" cy="16" r="1.6"/><circle cx="56" cy="24" r="1.2"/><circle cx="116" cy="20" r="1.6"/><circle cx="146" cy="34" r="1.2"/><circle cx="66" cy="8" r="1.2"/></g>${pitch('#d6ebf9', '#c3dff3', '#2a6fae')}`,
  canyon: `<path fill="#3fb4d8" d="M0 0h160v100H0z"/><path fill="#8ed6de" d="M0 38h160v62H0z"/><circle cx="34" cy="20" r="8" fill="#fff6d6"/><path fill="#e08a4e" d="M44 78V44h8v-6h30v7h8v33z"/><path fill="#c9643a" d="M44 54h46v5H44zM44 66h46v5H44z"/><path fill="#b44a2e" d="M0 78V24h20v6h10v14h8v34zM160 78V18h-26v8h-12v18h-8v34z"/><path fill="#8c3324" d="M0 38h30v5H0zM0 56h38v6H0zM160 34h-38v5h38zM160 54h-46v6h46z"/>${pitch('#d99a52', '#e3a862', '#fff')}`,
  orbital: `<path fill="#070a24" d="M0 0h160v100H0z"/><circle cx="116" cy="54" r="40" fill="#2a6fd6"/><path fill="#58c6a8" d="M92 30c10-6 22-4 24 3s-10 8-9 15-14 8-21 4c1-9 1-16 6-22zM130 54c9-3 18 1 21 7-3 9-9 16-16 20-7-6-13-24-5-27z"/><path fill="#070a24" opacity=".35" d="M116 14a40 40 0 0 0 0 80 52 52 0 0 1 0-80z"/><path stroke="#b9c8ff" stroke-width="2.5" fill="none" d="M6 50h50M31 22v56"/><path fill="#ffd12b" d="M6 40h16v20H6zM40 40h16v20H40z"/><path fill="#e8edff" d="M24 40h14v20H24z"/><g fill="#fff"><circle cx="14" cy="12" r="1"/><circle cx="52" cy="10" r="1.4"/><circle cx="74" cy="26" r="1"/><circle cx="66" cy="62" r="1.2"/><circle cx="150" cy="10" r="1.2"/></g>${pitch('#2b2f66', '#343a7a', '#8ea6ff')}`,
};
export const poster = (id: ArenaId, cls = '') => { const s = svg('0 0 160 100', POSTER[id] || POSTER.sunset, `poster ${cls}`); s.setAttribute('preserveAspectRatio', 'xMidYMax slice'); return s; };

export const LEVEL_TEXT: string[] = ['Still finding the pedals.', 'Drives at the ball and hopes.', 'Hits the ball most of the time.', 'Knows where the goal is. Defends a bit.', 'Shoots with purpose and collects boost.', 'Jumps for high balls and turns quickly.', 'Rotates, passes and wins kickoffs.', 'Flies, dribbles and punishes mistakes.', 'Hits almost everything, from anywhere.', 'The best driver we know how to build.'];
export const levelName = (l: number) => LEVEL_NAMES[Math.max(0, Math.min(9, Math.round(l) - 1))];
export const STYLE_TEXT: Record<Style, string> = {
  balanced: 'Does a bit of everything.', chaser: 'Always after the ball, wherever it is.', keeper: 'Stays home and blocks shots.', demo: 'Would rather hit you than the ball.',
  aerial: 'Loves a high ball.', dribbler: 'Keeps the ball close, or on the roof.', passer: 'Looks for a team mate first.', thief: 'Takes your boost, then takes the ball.',
};
// Friendly faces for quick matches: always the same style for the same name.
type Face = { name: string; style: Style; hi: string; rival?: (typeof RIVALS)[number] };
export const CAST: Face[] = [
  { name: 'Dot', style: 'balanced', hi: 'Good luck. You go first.' }, { name: 'Marlow', style: 'balanced', hi: 'Clean game, please.' }, { name: 'Juno', style: 'balanced', hi: 'I did my homework.' }, { name: 'Tarmac Tim', style: 'balanced', hi: 'Ready when you are.' },
  { name: 'Scoot', style: 'chaser', hi: 'Ball! Ball! Ball!' }, { name: 'Biscuit', style: 'chaser', hi: 'I saw it first.' }, { name: 'Zip', style: 'chaser', hi: 'Try to keep up.' },
  { name: 'Gate', style: 'keeper', hi: 'Nothing gets past me.' }, { name: 'Bolt Doris', style: 'keeper', hi: 'I live in this goal.' }, { name: 'Padlock', style: 'keeper', hi: 'Closed.' },
  { name: 'Wreckless', style: 'demo', hi: 'Is your insurance up to date?' }, { name: 'Dent', style: 'demo', hi: 'Nice car. Shame.' }, { name: 'Mallet', style: 'demo', hi: 'Beep beep.' },
  { name: 'Kite', style: 'aerial', hi: 'See you up there.' }, { name: 'Loft', style: 'aerial', hi: 'The floor is boring.' }, { name: 'Swift', style: 'aerial', hi: 'Look up.' },
  { name: 'Velcro', style: 'dribbler', hi: 'You will not see much of the ball.' }, { name: 'Noodle', style: 'dribbler', hi: 'Watch the roof.' }, { name: 'Silk', style: 'dribbler', hi: 'Easy now.' },
  { name: 'Postie', style: 'passer', hi: 'Special delivery.' }, { name: 'Relay', style: 'passer', hi: 'I will find you.' }, { name: 'Hopper', style: 'passer', hi: 'Be in the middle.' },
  { name: 'Magpie', style: 'thief', hi: 'Were you using that boost?' }, { name: 'Siphon', style: 'thief', hi: 'Thirsty work.' }, { name: 'Pockets', style: 'thief', hi: 'Mine now.' },
  // the named rivals bring their own car, weakness and big mouth
  ...RIVALS.map((r) => ({ name: r.name, style: r.style, hi: r.taunts.greeting[0], rival: r })),
];
export function botSlot(id: number, team: Team, c: (typeof CAST)[number], level: number, style = c.style): PlayerSlot {
  const r = c.rival, p: BotProfile = { level: r ? Math.max(1, Math.min(10, level + r.offset)) : level, style, weakness: r?.weakness, aggression: r?.aggression, seed: Math.floor(Math.random() * 1e6) };
  return { info: { id, team, name: c.name, look: teamLook({ ...lookFor(c.name, level > 6 ? 1 : 0), ...(r && { body: r.look.body }) }), bot: true, me: false, title: STYLE_NAMES[p.style] }, profile: p, taunts: r ? r.taunts : { greeting: [c.hi] } };
}
const teamLook = (l: CarLook): CarLook => ({ ...l, paint: 'team' });
export const mySlot = (id: number, team: Team): PlayerSlot => ({ info: { id, team, name: profile.name, look: profile.look, bot: false, me: true, title: profile.titleName } });
export const shuffled = <T>(a: readonly T[]): T[] => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
export const swatch = (c: string) => h('span.sw', { style: { background: c } });
