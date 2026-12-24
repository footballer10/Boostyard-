import type { ScreenFactory } from '../ui';
import { h } from '../dom';
import { empty } from '../controls';
import { home } from './home';
import { keycheck } from './keycheck';
import { pause } from './pause';
import { quick } from './quick';
import { results } from './results';
import { settings } from './settings';
import { title, welcome } from './title';
const soon = (t: string): ScreenFactory => (ui) => ({ el: ui.frame(t, h('div', null, empty('clock', 'Opening soon', 'This part of the yard is still being built.'))) });
export const SCREENS: Record<string, ScreenFactory> = {
  title, welcome, home, quick, pause, results, settings, keycheck,
  career: soon('Career'), friends: soon('Play with friends'), training: soon('Training'), endless: soon('Endless'), cups: soon('Cups'), challenges: soon('Challenges'), garage: soon('Garage'), shop: soon('Shop'), awards: soon('Awards'), replays: soon('Replays'),
};
