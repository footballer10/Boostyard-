// Everything a car can wear. Pure data: ids are saved in player profiles, so never rename one.
import type { CarLook } from '../game/types';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export interface Item { id: string; name: string; rarity: Rarity; blurb?: string }
export type Finish = 'gloss' | 'metallic' | 'pearl' | 'matte' | 'chrome' | 'neon' | 'candy';
export type Pattern = 'none' | 'stripes' | 'split' | 'bolt' | 'camo' | 'checker' | 'flames' | 'hex' | 'burst' | 'fade';
// color 'team' = the team colour. second = pattern colour, or the colour a pearl paint turns to at an angle.
export type Paint = Item & { color: string; finish: Finish; second?: string; pattern?: Pattern };

export const BODIES: Item[] = [
  { id: 'kicker', name: 'Kicker', rarity: 'common', blurb: 'A stubby hot hatch that thinks it is a race car. It might be right.' },
  { id: 'brawler', name: 'Brawler', rarity: 'common', blurb: 'Muscle pickup with a big engine and bigger arches.' },
  { id: 'dunebug', name: 'Dunebug', rarity: 'rare', blurb: 'Bare tubes, loud engine, no doors. Built for sand, happy on grass.' },
  { id: 'talon', name: 'Talon', rarity: 'rare', blurb: 'A knife-edged wedge with a wing you could land a drone on.' },
  { id: 'comet', name: 'Comet 62', rarity: 'rare', blurb: 'Retro racer with a tail fin, a nose intake and a lot of old trophies.' },
  { id: 'bulwark', name: 'Bulwark', rarity: 'epic', blurb: 'Armoured van. It does not go around defenders.' },
  { id: 'lumen', name: 'Lumen', rarity: 'epic', blurb: 'Silent electric concept, all glass bubble and light bars.' },
  { id: 'nimbus', name: 'Nimbus', rarity: 'legendary', blurb: 'Hauler from a century that has not happened yet. The wheels look optional.' },
];

export const PAINTS: Paint[] = [
  { id: 'team', name: 'Team Colours', rarity: 'common', color: 'team', finish: 'gloss' },
  { id: 'cloud', name: 'Cloud White', rarity: 'common', color: '#eef2f6', finish: 'gloss' },
  { id: 'ink', name: 'Ink Black', rarity: 'common', color: '#101216', finish: 'gloss' },
  { id: 'cherry', name: 'Cherry', rarity: 'common', color: '#c8102a', finish: 'gloss' },
  { id: 'lime', name: 'Lime Soda', rarity: 'common', color: '#7ed321', finish: 'gloss' },
  { id: 'sunny', name: 'Sunny Side', rarity: 'common', color: '#ffc400', finish: 'gloss' },
  { id: 'bubblegum', name: 'Bubblegum', rarity: 'common', color: '#ff5fa8', finish: 'gloss' },
  { id: 'slate', name: 'Slate', rarity: 'common', color: '#5c6672', finish: 'matte' },
  { id: 'teamstripe', name: 'Club Stripes', rarity: 'common', color: 'team', finish: 'gloss', second: '#f4f7fa', pattern: 'stripes' },
  { id: 'gunmetal', name: 'Gunmetal', rarity: 'rare', color: '#3b424d', finish: 'metallic' },
  { id: 'silver', name: 'Quicksilver', rarity: 'rare', color: '#b9c2cc', finish: 'metallic' },
  { id: 'emerald', name: 'Emerald Flake', rarity: 'rare', color: '#00834f', finish: 'metallic' },
  { id: 'grape', name: 'Grape Crush', rarity: 'rare', color: '#5b1fb0', finish: 'candy' },
  { id: 'toffee', name: 'Toffee Apple', rarity: 'rare', color: '#a30d16', finish: 'candy' },
  { id: 'racer', name: 'Sunday Racer', rarity: 'rare', color: '#0e5a38', finish: 'gloss', second: '#f3ead2', pattern: 'stripes' },
  { id: 'twotone', name: 'Diner Two-Tone', rarity: 'rare', color: '#5fc9c4', finish: 'gloss', second: '#f7f3e8', pattern: 'split' },
  { id: 'dunecamo', name: 'Dune Camo', rarity: 'rare', color: '#c9a56a', finish: 'matte', second: '#7a5a34', pattern: 'camo' },
  { id: 'checkmate', name: 'Checkmate', rarity: 'rare', color: '#f2f4f6', finish: 'gloss', second: '#14161a', pattern: 'checker' },
  { id: 'opal', name: 'Opal', rarity: 'epic', color: '#e9e6f5', finish: 'pearl', second: '#7fd8ff' },
  { id: 'beetle', name: 'Beetle Wing', rarity: 'epic', color: '#0a5c4a', finish: 'pearl', second: '#b01fd0' },
  { id: 'ember', name: 'Ember Shift', rarity: 'epic', color: '#b3122e', finish: 'pearl', second: '#ffb300' },
  { id: 'thunder', name: 'Thunderbolt', rarity: 'epic', color: '#20242c', finish: 'metallic', second: '#ffd21f', pattern: 'bolt' },
  { id: 'hotlick', name: 'Hot Lick', rarity: 'epic', color: '#0d0e11', finish: 'gloss', second: '#ff5a00', pattern: 'flames' },
  { id: 'hive', name: 'Hive', rarity: 'epic', color: '#ffb400', finish: 'gloss', second: '#1a1510', pattern: 'hex' },
  { id: 'nightcamo', name: 'Night Shift', rarity: 'epic', color: '#262c3a', finish: 'matte', second: '#0f131b', pattern: 'camo' },
  { id: 'dawn', name: 'Dawn Fade', rarity: 'epic', color: '#ff4f7a', finish: 'candy', second: '#ffb03a', pattern: 'fade' },
  { id: 'chrome', name: 'Mirror', rarity: 'legendary', color: '#dfe6ee', finish: 'chrome' },
  { id: 'gold', name: 'Champion Gold', rarity: 'legendary', color: '#e8a923', finish: 'chrome' },
  { id: 'volt', name: 'Live Wire', rarity: 'legendary', color: '#10141c', finish: 'neon', second: '#29ffd0', pattern: 'hex' },
  { id: 'nova', name: 'Nova Burst', rarity: 'legendary', color: '#2b0f5e', finish: 'pearl', second: '#ff4fd8', pattern: 'burst' },
];

export const ACCENTS: (Item & { color: string })[] = [
  { id: 'white', name: 'White', rarity: 'common', color: '#f2f5f8' },
  { id: 'black', name: 'Black', rarity: 'common', color: '#15171b' },
  { id: 'red', name: 'Red', rarity: 'common', color: '#e0162b' },
  { id: 'yellow', name: 'Yellow', rarity: 'common', color: '#ffc814' },
  { id: 'green', name: 'Green', rarity: 'common', color: '#22b14c' },
  { id: 'sky', name: 'Sky', rarity: 'common', color: '#43b7ff' },
  { id: 'navy', name: 'Navy', rarity: 'common', color: '#14275c' },
  { id: 'pink', name: 'Hot Pink', rarity: 'rare', color: '#ff3d94' },
  { id: 'mint', name: 'Mint', rarity: 'rare', color: '#6ff2c0' },
  { id: 'violet', name: 'Violet', rarity: 'rare', color: '#8a3dff' },
  { id: 'copper', name: 'Copper', rarity: 'rare', color: '#c46a35' },
  { id: 'lava', name: 'Lava', rarity: 'epic', color: '#ff3b0a' },
  { id: 'acid', name: 'Acid', rarity: 'epic', color: '#c6ff1a' },
  { id: 'gold', name: 'Gold', rarity: 'legendary', color: '#f0b429' },
];

export const WHEELS_LIST: Item[] = [
  { id: 'fiver', name: 'Fiver', rarity: 'common', blurb: 'Five fat spokes.' },
  { id: 'dish', name: 'Deep Dish', rarity: 'common', blurb: 'All lip, plenty of bolts.' },
  { id: 'tri', name: 'Tripod', rarity: 'common', blurb: 'Three spokes, no apologies.' },
  { id: 'split', name: 'Splitter', rarity: 'rare', blurb: 'Six spokes that fork at the rim.' },
  { id: 'mesh', name: 'Crosshatch', rarity: 'rare', blurb: 'Old-school racing mesh.' },
  { id: 'star', name: 'Nova', rarity: 'rare', blurb: 'A sharp ten-pointed star.' },
  { id: 'turbine', name: 'Turbine', rarity: 'epic', blurb: 'Swept blades that seem to spin while parked.' },
  { id: 'aero', name: 'Aero Disc', rarity: 'epic', blurb: 'Flat cover with lit cooling slots.' },
  { id: 'hex', name: 'Hexcore', rarity: 'epic', blurb: 'Six-sided armour plate.' },
  { id: 'halo', name: 'Halo', rarity: 'legendary', blurb: 'A ring of light where the hub should be.' },
];

export const DEFAULT_LOOKS: { blue: CarLook; orange: CarLook } = {
  blue: { body: 'kicker', paint: 'team', accent: 'white', wheels: 'fiver', trail: 'classic', explosion: 'classic' },
  orange: { body: 'kicker', paint: 'team', accent: 'white', wheels: 'fiver', trail: 'classic', explosion: 'classic' },
};
