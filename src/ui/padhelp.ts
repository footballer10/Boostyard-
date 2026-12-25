import { h } from './dom';
// What each button of a gamepad does, for the pause menu and the settings.
const L: [string, string][] = [['RT', 'Drive'], ['LT', 'Brake, reverse'], ['Left stick', 'Steer, tilt in the air'], ['A', 'Jump, flip'], ['B', 'Boost'], ['X', 'Powerslide, air roll'], ['LB', 'Roll left'], ['RB', 'Roll right'], ['Y', 'Ball camera'], ['R3', 'Look behind'], ['L3', 'Use power-up'], ['▲ ▶ ◀ ▼', 'Quick calls'], ['View', 'Scores, reset ball'], ['Menu', 'Pause']];
export const padHelp = () => h('div.padh', null, L.map(([k, t]) => h('div', null, h('kbd', null, k), h('span', null, t))));
