// Boost trails and goal explosions the player can own. Pure data; the drawing lives in src/render/fx.
export interface FxItem { id: string; name: string; rarity: 'common' | 'rare' | 'epic' | 'legendary'; blurb?: string }

export const TRAILS: FxItem[] = [
  { id: 'classic', name: 'Afterburner', rarity: 'common', blurb: 'Clean rocket flame in your team colour.' },
  { id: 'comet', name: 'Comet', rarity: 'common', blurb: 'An icy tail with drifting frost.' },
  { id: 'snow', name: 'Flurry', rarity: 'common', blurb: 'Leaves a little winter behind.' },
  { id: 'bubbles', name: 'Bubble Bath', rarity: 'common', blurb: 'Squeaky clean speed.' },
  { id: 'petals', name: 'Blossom', rarity: 'rare', blurb: 'Pink petals tumbling in your wake.' },
  { id: 'pixels', name: 'Pixel Burner', rarity: 'rare', blurb: 'Flame from an older, blockier time.' },
  { id: 'hearts', name: 'Heartthrob', rarity: 'rare', blurb: 'Spread the love at full throttle.' },
  { id: 'confetti', name: 'Party Popper', rarity: 'rare', blurb: 'Every boost is a celebration.' },
  { id: 'halo', name: 'Smoke Rings', rarity: 'rare', blurb: 'Perfect rings, one after another.' },
  { id: 'notes', name: 'Turned Up', rarity: 'rare', blurb: 'Boost with a beat.' },
  { id: 'ink', name: 'Ink Jet', rarity: 'epic', blurb: 'Thick, glossy, and hard to wash off.' },
  { id: 'plasma', name: 'Plasma', rarity: 'epic', blurb: 'Violet heat with a white-hot heart.' },
  { id: 'toxic', name: 'Toxic Spill', rarity: 'epic', blurb: 'Glowing goo. Do not touch.' },
  { id: 'hologram', name: 'Hologram', rarity: 'epic', blurb: 'This way to the goal.' },
  { id: 'stardust', name: 'Stardust', rarity: 'epic', blurb: 'A handful of night sky.' },
  { id: 'ribbon', name: 'Spectrum', rarity: 'epic', blurb: 'Every colour at once.' },
  { id: 'lava', name: 'Molten', rarity: 'legendary', blurb: 'Drips fire wherever you go.' },
  { id: 'lightning', name: 'Live Wire', rarity: 'legendary', blurb: 'Raw current snapping behind you.' },
  { id: 'spirit', name: 'Spirit Wisps', rarity: 'legendary', blurb: 'Something is following you.' },
  { id: 'jackpot', name: 'Jackpot', rarity: 'legendary', blurb: 'Money to burn.' },
];

export const EXPLOSIONS: FxItem[] = [
  { id: 'classic', name: 'Shockwave', rarity: 'common', blurb: 'One big, clean boom in team colours.' },
  { id: 'confetti', name: 'Confetti Cannons', rarity: 'common', blurb: 'Four cannons, zero restraint.' },
  { id: 'bubbles', name: 'Bubble Pop', rarity: 'rare', blurb: 'They rise. They wobble. They pop.' },
  { id: 'paint', name: 'Paint Bomb', rarity: 'rare', blurb: 'The groundskeeper hates this one.' },
  { id: 'fireworks', name: 'Grand Finale', rarity: 'rare', blurb: 'A full fireworks show from the goal mouth.' },
  { id: 'crystal', name: 'Crystal Burst', rarity: 'epic', blurb: 'Giant crystals grow, hold, and shatter.' },
  { id: 'neon', name: 'Grid Pulse', rarity: 'epic', blurb: 'The pitch turns into a dance floor.' },
  { id: 'sakura', name: 'Sakura', rarity: 'epic', blurb: 'One enormous flower, then a storm of petals.' },
  { id: 'tornado', name: 'Twister', rarity: 'epic', blurb: 'Goal scored. Roof gone.' },
  { id: 'disco', name: 'Disco Inferno', rarity: 'epic', blurb: 'The mirror ball drops in to celebrate.' },
  { id: 'lightning', name: 'Thunderstruck', rarity: 'epic', blurb: 'The storm takes aim at the goal.' },
  { id: 'lava', name: 'Eruption', rarity: 'legendary', blurb: 'The ground opens and lets it all out.' },
  { id: 'meteor', name: 'Meteor Strike', rarity: 'legendary', blurb: 'Incoming.' },
  { id: 'phoenix', name: 'Phoenix', rarity: 'legendary', blurb: 'It rises from the net on wings of fire.' },
  { id: 'blackhole', name: 'Event Horizon', rarity: 'legendary', blurb: 'Everything goes in. Then everything comes out.' },
];
