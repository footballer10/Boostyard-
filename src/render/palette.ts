// The two picture settings that reach into every corner of the drawing code: "Easier team colours" (deep blue against yellow
// instead of blue against orange) and "Softer flashes". Whoever draws something reads the values at the moment it is built.
import type { RGB } from './fx/core';
export let BLUE = '#1f86ff', ORANGE = '#ff6a10';                          // goals, lines, lamps, crowd
export const TEAM_COLORS: [string, string] = ['#0a78ff', '#f84200'];      // paint
export const TEAM_GLOWS: [string, string] = ['#2f9bff', '#ff7a1c'];       // lamps on the cars and the shine on the ball
export const TEAM_RGB: RGB[] = [[0.015, 0.16, 1.05], [1.05, 0.2, 0.01]];  // effects
export const TEAM_HOT: RGB[] = [[0.08, 0.5, 1.45], [1.5, 0.6, 0.07]];
export const SCREEN: [string, string][] = [['#0b3fc0', '#2a9bff'], ['#c23600', '#ff8a1e']];   // the big stadium screens
export const access = { easy: false, calm: false };
export function setTeamColours(easy: boolean): boolean {
  if (easy === access.easy) return false; access.easy = easy;
  BLUE = easy ? '#1257ff' : '#1f86ff'; ORANGE = easy ? '#ffc400' : '#ff6a10'; TEAM_COLORS[0] = easy ? '#0038d8' : '#0a78ff'; TEAM_COLORS[1] = easy ? '#ffb600' : '#f84200';
  TEAM_GLOWS[0] = easy ? '#2f7bff' : '#2f9bff'; TEAM_GLOWS[1] = easy ? '#ffd42e' : '#ff7a1c';
  TEAM_RGB[0] = easy ? [0.01, 0.08, 1.05] : [0.015, 0.16, 1.05]; TEAM_RGB[1] = easy ? [1.05, 0.62, 0.01] : [1.05, 0.2, 0.01]; TEAM_HOT[0] = easy ? [0.06, 0.32, 1.45] : [0.08, 0.5, 1.45]; TEAM_HOT[1] = easy ? [1.5, 1.08, 0.1] : [1.5, 0.6, 0.07];
  SCREEN[0] = easy ? ['#06269a', '#1f66ff'] : ['#0b3fc0', '#2a9bff']; SCREEN[1] = easy ? ['#a86a00', '#eaa800'] : ['#c23600', '#ff8a1e']; return true;
}
