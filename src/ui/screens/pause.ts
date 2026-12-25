import type { MatchRequest } from '../../game/api';
import { btn } from '../controls';
import { h } from '../dom';
import { drawKeyboard } from '../keyboard';
import { padHelp } from '../padhelp';
import { pad } from '../../input/pad';
import { legend } from './title';
import type { Screen, ScreenFactory } from '../ui';

export const pause: ScreenFactory = (ui, r: MatchRequest | null): Screen => {
  const g = ui.game, resume = () => { ui.closePause(); g.pause(false); }, kind = r?.kind || 'quick', online = kind === 'online', practice = ['free', 'drill', 'tutorial', 'watch'].includes(kind);
  const quit = async () => {
    const text = kind === 'career' || kind === 'cup' || kind === 'endless' || kind === 'daily' || kind === 'ranked' ? 'Leaving now counts as a loss.' : online ? (ui.game as unknown as { session?: { net?: { host: boolean } | null } | null }).session?.net?.host ? 'Another player takes over as host and the match goes on without you.' : 'A bot takes your place. You can join again from the lobby.' : 'This match will not be finished.';
    if (practice || (await ui.confirm('Leave the match?', text, 'Leave', true))) { ui.closePause(); g.leave(); }
  };
  const again = async () => { if (practice || (await ui.confirm('Start again?', 'The score goes back to the start.', 'Start again'))) { ui.closePause(); g.pause(false); g.restart(); } };
  const kb = drawKeyboard(); kb.bind(g.settings.input.keys);
  const el = h('div.page.pz', null, h('header.top', null, h('div', null, h('span.kick', null, r?.title || (online ? 'The match goes on while this menu is open' : 'Match stopped')), h('h1', null, 'Paused'))),
    h('div.main', null, h('div.btns.col', { 'data-group': '' }, btn('Carry on', resume, { kind: 'primary', icon: 'play', first: true }), !online && ['quick', 'free', 'drill', 'tutorial', 'watch'].includes(kind) && btn('Start again', () => void again(), { icon: 'refresh' }), !online && btn('Photo mode', () => ui.go('photo'), { icon: 'camera' }), btn('Settings', () => ui.go('settings'), { icon: 'gear' }), btn(practice ? 'Finish and leave' : 'Leave the match', () => void quit(), { icon: 'door', kind: 'danger' })),
      h('div.pz-k', null, pad.active ? [h('h3.h3', null, 'Your gamepad'), padHelp()] : [h('h3.h3', null, 'Your keys'), kb.el, legend()])), ui.foot(undefined, 'Carry on'));
  return { el, scrim: 'full', music: undefined, onBack: () => { resume(); return true; }, onKey: (e) => { if (e.code !== 'Escape' && g.settings.input.keys.pause.includes(e.code)) { resume(); return true; } } };
};
