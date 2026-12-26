// Shared shapes between simulation, drawing, sound, menus, career and online play. Change with care.
export type Team = 0 | 1;                       // 0 = blue (defends -y), 1 = orange
export type ArenaId = 'sunset' | 'neon' | 'snow' | 'canyon' | 'orbital' | 'reef' | 'garden' | 'volcano';
export type ModeId = 'soccar' | 'hoops' | 'puck' | 'power' | 'derby' | 'king' | 'homing';
export type Quality = 'low' | 'medium' | 'high' | 'ultra';

// How a car looks. All ids come from src/content/cosmetics.ts and src/content/fxlist.ts. Looks never change physics.
export interface CarLook { body: string; paint: string; accent: string; wheels: string; trail: string; explosion: string;
  // Newer extras. Missing in old saves, old clips and from players on older versions: then the car simply has none.
  decal?: string; topper?: string; plate?: string; plateText?: string; number?: number }

export interface CarInfo { id: number; team: Team; name: string; look: CarLook; bot: boolean; me: boolean; title?: string; rank?: number /* solo rank step, for the intro card */ }

// One drawable moment. Positions in game units (see src/render/space.ts), already smoothed between physics steps.
export interface CarPose {
  x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number;
  vx: number; vy: number; vz: number;
  boost: number; steer: number;                 // steer = front wheel angle, radians, positive = right
  sus: [number, number, number, number];        // suspension length per wheel (front right, front left, back right, back left)
  touch: [boolean, boolean, boolean, boolean];  // wheel on a surface
  boosting: boolean; supersonic: boolean; sliding: boolean; ground: boolean; demoed: boolean;
}
export interface BallPose { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number; vx: number; vy: number; vz: number; visible: boolean; team?: number /* side that touched it last, -1 = nobody */ }
export interface Frame {
  t: number;                                    // match time in seconds, runs slower in slow motion
  ball: BallPose; cars: CarPose[];              // cars in the same order as the CarInfo list
  pads: number[];                               // seconds until each boost pad is back (0 = ready), order of World.pads
}
