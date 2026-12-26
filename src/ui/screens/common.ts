import { RIVALS } from '../../bots/rivals';
import type { PlayerSlot } from '../../game/api';
import type { ArenaId, CarLook, ModeId, Team } from '../../game/types';
import { MODES as GAME_MODES } from '../../game/modes';
import { LEVEL_NAMES, STYLE_NAMES } from '../../bots/types';
import type { BotProfile, Style } from '../../bots/types';
import { lookFor } from '../../career/catalog';
import { signature } from '../../content/chatter';
import { h } from '../dom';
import { svg } from '../icons';
import { profile } from '../profile';

export const ARENAS: { id: ArenaId; name: string; blurb: string }[] = [
  { id: 'sunset', name: 'Sunset City', blurb: 'Warm light, long shadows, a skyline full of windows.' },
  { id: 'neon', name: 'Neon Night', blurb: 'Rain-dark streets and signs that never switch off.' },
  { id: 'snow', name: 'Snowy Mountain', blurb: 'Cold air above the clouds.' },
  { id: 'canyon', name: 'Desert Canyon', blurb: 'Red rock walls and a hard blue sky.' },
  { id: 'orbital', name: 'Orbital Station', blurb: 'A pitch in space, with a planet for a backdrop.' },
  { id: 'reef', name: 'Coral Reef', blurb: 'A glass bowl on the sea bed, with whales for neighbours.' },
  { id: 'garden', name: 'Floating Gardens', blurb: 'Blossom, waterfalls and a very long way down.' },
  { id: 'volcano', name: 'Volcano Crater', blurb: 'Rivers of lava on every side. The pitch stays cool.' },
];
export const arenaName = (id: string) => ARENAS.find((a) => a.id === id)?.name || id;
const MODE_ICONS: Record<ModeId, string> = { soccar: 'ball', hoops: 'target', puck: 'wheel', power: 'bolt', derby: 'burst', king: 'crown', homing: 'loop' };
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
  reef: `<path fill="#0b6f92" d="M0 0h160v100H0z"/><path fill="#15a0b4" d="M0 0h160v26C130 34 104 20 78 28S26 34 0 24z"/><path fill="#7cf0e4" opacity=".35" d="M48 0h16L38 78H12zM92 0h12l-4 78H78zM128 0h18l10 78h-24z"/><path fill="#1c4664" d="M30 30c14-12 42-12 58 0 6 4 12 4 18-2-1 6-2 9-5 11 4 1 6 4 7 8-8-1-14-3-19-3-16 10-46 8-59-6z"/><path fill="#cfe9ee" d="M33 38c12 9 34 12 50 6-14 12-40 8-50-6z"/><circle cx="42" cy="34" r="1.5" fill="#fff"/><path stroke="#ff5f7e" stroke-width="4" stroke-linecap="round" fill="none" d="M20 80V58m0 10-8-8m8 2 8-10m-8-2v-8"/><path fill="#ff9a4c" d="M118 80a17 17 0 0 1 34 0z"/><path stroke="#c85a24" stroke-width="1.5" fill="none" d="M135 80V63m-7 17-4-14m18 14 5-14"/><path fill="#b04ae0" d="M46 80V64h6v16zM54 80V56h6v24zM62 80V68h5v12z"/><g fill="#ffd23c"><path d="m112 48 9-4 4 4-4 4zM126 56l9-4 4 4-4 4zM108 60l9-4 4 4-4 4z"/></g><g fill="none" stroke="#d8fff8" stroke-width="1"><circle cx="96" cy="16" r="2.4"/><circle cx="101" cy="9" r="1.6"/><circle cx="14" cy="36" r="2"/></g>${pitch('#c9a869', '#d8ba7c', '#fff')}`,
  garden: `<path fill="#8fcaf4" d="M0 0h160v100H0z"/><path fill="#ffdcc8" d="M0 44h160v56H0z"/><circle cx="34" cy="38" r="11" fill="#fff6d8"/><path fill="#fff" d="M0 72c12-10 26-8 34-2 10-9 28-8 38 0 12-10 30-8 40 0 14-9 34-8 48 0v10H0z"/><path fill="#8a7684" d="M52 44h48l-10 14-12 12-8-10z"/><path fill="#8cc85c" d="M50 45c6-6 42-6 52 0z"/><path fill="#d8f4ff" d="M82 45h6v32h-6z"/><path stroke="#6a4238" stroke-width="2.5" d="M66 44V30"/><g fill="#ff8fb4"><circle cx="60" cy="28" r="8"/><circle cx="71" cy="26" r="9"/><circle cx="66" cy="19" r="8"/></g><path fill="#8a7684" d="M118 28h30l-8 10-8 9-6-8z"/><path fill="#8cc85c" d="M116 29c5-5 28-5 34 0z"/><path fill="#c04a3c" d="M127 18h12v8h-12z"/><path fill="#2f6f80" d="M122 19c5-1 9-4 11-8 2 4 6 7 11 8z"/><path fill="#c04a3c" d="M8 78V56H3v-4h28v4h-5v22h-4V56H12v22z"/><g fill="#ff8fb4"><circle cx="146" cy="70" r="10"/><circle cx="156" cy="62" r="9"/><path d="m44 12 4-2 1 4zM104 14l4 1-3 3zM20 20l4-1-1 4zM112 58l4-2 1 4z"/></g>${pitch('#5aa84c', '#6cbc58', '#fff')}`,
  volcano: `<path fill="#2a0d2c" d="M0 0h160v100H0z"/><path fill="#7a1c34" d="M0 34h160v66H0z"/><path fill="#e8502a" d="M0 56h160v44H0z"/><path fill="#4a2038" d="M70 20C58 14 60 2 74 0h34c10 4 6 12-4 12 6 6-4 12-14 10z"/><path fill="#241722" d="m22 78 40-54h32l44 54z"/><path fill="#ffc23c" d="M62 24h32l-5 4H68z"/><path fill="#ff6a24" d="M70 26h7l-2 14 5 10-6 12 3 16H64l4-18-5-10 7-10zM84 26h6l2 12 8 12 2 14 9 14H96l-4-16-7-12z"/><path fill="#ffd23c" d="M72 28h3l-1 14 4 8-6 12 1 16h-4l2-17-3-10 5-9z"/><path fill="#140d18" d="M0 78V40l8-8 6 14 8-6 4 38zM160 78V34l-10-6-5 16-9-5-6 39z"/><g fill="#ffb23c"><circle cx="54" cy="14" r="1.6"/><circle cx="102" cy="20" r="1.4"/><circle cx="116" cy="40" r="1.6"/><circle cx="38" cy="30" r="1.3"/><circle cx="124" cy="14" r="1.2"/></g>${pitch('#3a4252', '#4a5366', '#fff')}`,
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
  return { info: { id, team, name: c.name, look: teamLook(r ? signature({ ...lookFor(c.name, level > 6 ? 1 : 0), body: r.look.body }, c.name) : lookFor(c.name, level > 6 ? 1 : 0)), bot: true, me: false, title: STYLE_NAMES[p.style] }, profile: p, voice: !!r, taunts: r ? r.taunts : { greeting: [c.hi] } };
}
const teamLook = (l: CarLook): CarLook => ({ ...l, paint: 'team' });
export const mySlot = (id: number, team: Team): PlayerSlot => ({ info: { id, team, name: profile.name, look: profile.look, bot: false, me: true, title: profile.titleName } });
export const shuffled = <T>(a: readonly T[]): T[] => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
export const swatch = (c: string) => h('span.sw', { style: { background: c } });
