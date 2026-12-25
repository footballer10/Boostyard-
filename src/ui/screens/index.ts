import type { ScreenFactory } from '../ui';
import { career } from './career';
import { friends } from './friends';
import { garage } from './garage';
import { home } from './home';
import { ranked, rankup } from './ranked';
import { keycheck } from './keycheck';
import { awards, challengesScreen, cups, endless, shop } from './modes';
import { pause } from './pause';
import { quick } from './quick';
import { replays, viewer } from './replays';
import { results } from './results';
import { settings } from './settings';
import { shot } from './shot';
import { title, welcome } from './title';
import { drilldone, training } from './training';
// The main menu only shows entries that exist here.
export const SCREENS: Record<string, ScreenFactory> = { title, welcome, home, quick, pause, results, settings, keycheck, training, drilldone, garage, replays, viewer, friends, career, cups, endless, challenges: challengesScreen, shop, awards, shot };
Object.assign(SCREENS, { ranked, rankup });
