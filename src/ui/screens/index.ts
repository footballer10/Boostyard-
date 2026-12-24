import type { ScreenFactory } from '../ui';
import { career } from './career';
import { canPlayOnline, friends } from './friends';
import { garage } from './garage';
import { home } from './home';
import { keycheck } from './keycheck';
import { awards, challengesScreen, cups, endless, shop } from './modes';
import { pause } from './pause';
import { quick } from './quick';
import { replays, viewer } from './replays';
import { results } from './results';
import { settings } from './settings';
import { title, welcome } from './title';
import { drilldone, training } from './training';
// The main menu only shows entries that exist here.
export const SCREENS: Record<string, ScreenFactory> = { title, welcome, home, quick, pause, results, settings, keycheck, training, drilldone, garage, replays, viewer, friends, career, cups, endless, challenges: challengesScreen, shop, awards };
export const ready = (name: string) => name in SCREENS && (name !== 'friends' || canPlayOnline());
