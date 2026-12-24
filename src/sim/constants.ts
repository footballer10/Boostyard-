// Physics numbers. Reference: RocketSim by ZealanL (MIT licence, see CREDITS.md), in the same units:
// 1 unit is about 1 cm, z is up, blue attacks +y. Angles are radians.
export const TICK_RATE = 120;
export const DT = 1 / TICK_RATE;

export const GRAVITY = 650;
export const CAR_MASS = 180;
export const BALL_MASS = 30;
export const CAR_MAX_SPEED = 2300;
export const CAR_MAX_ANG = 5.5;
export const BALL_MAX_SPEED = 6000;
export const BALL_MAX_ANG = 6;
export const BALL_RADIUS = 91.25;
export const SUPERSONIC_START = 2200;
export const SUPERSONIC_KEEP = 2100;

export const BOOST_USE = 100 / 3;
export const BOOST_ACCEL_GROUND = 2975 / 3;
export const BOOST_ACCEL_AIR = 3175 / 3;
export const BOOST_START = 100 / 3;
export const BOOST_MIN_TIME = 0.1;

export const JUMP_ACCEL = 4375 / 3;
export const JUMP_IMPULSE = 875 / 3;
export const JUMP_MIN_TIME = 0.025;
export const JUMP_MAX_TIME = 0.2;
export const DOUBLE_JUMP_WINDOW = 1.25;

export const FLIP_TORQUE_TIME = 0.65;
export const FLIP_PITCHLOCK_EXTRA = 0.3;

// One shared hit box for every car, so the choice of car is only about looks.
export const HITBOX = { lx: 120.507, ly: 86.6994, lz: 38.6591, ox: 13.8757, oy: 0, oz: 20.755 };
export const WHEELS = [
  { x: 51.25, y: 25.9, z: 20.755, radius: 12.5, rest: 38.755 - 12, force: 36 - 1 / 4, front: true },
  { x: 51.25, y: -25.9, z: 20.755, radius: 12.5, rest: 38.755 - 12, force: 36 - 1 / 4, front: true },
  { x: -33.75, y: 29.5, z: 20.755, radius: 15, rest: 37.055 - 12, force: 54 + 1 / 4 + 1.5 / 100, front: false },
  { x: -33.75, y: -29.5, z: 20.755, radius: 15, rest: 37.055 - 12, force: 54 + 1 / 4 + 1.5 / 100, front: false },
] as const;
export const SUSPENSION_TRAVEL = 12;
export const CAR_REST_Z = 17;

export type Curve = readonly (readonly [number, number])[];
export function curve(c: Curve, x: number): number {
  if (x <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) {
    if (x < c[i][0]) {
      const a = c[i - 1], b = c[i];
      return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
    }
  }
  return c[c.length - 1][1];
}
export const STEER_CURVE: Curve = [[0, 0.53356], [500, 0.3193], [1000, 0.18203], [1500, 0.1057], [1750, 0.08507], [3000, 0.03454]];
export const SLIDE_STEER_CURVE: Curve = [[0, 0.39235], [2500, 0.1261]];
export const DRIVE_CURVE: Curve = [[0, 1], [1400, 0.1], [1410, 0]];
export const NONSTICKY_CURVE: Curve = [[0, 0.1], [0.7075, 0.5], [1, 1]];
export const LAT_FRICTION_CURVE: Curve = [[0, 1], [1, 0.2]];
export const SLIDE_LONG_CURVE: Curve = [[0, 0.5], [1, 0.9]];
export const HIT_CURVE: Curve = [[0, 0.65], [500, 0.65], [2300, 0.55], [4600, 0.3]];
export const BUMP_GROUND: Curve = [[0, 5 / 6], [1400, 1100], [2200, 1530]];
export const BUMP_AIR: Curve = [[0, 5 / 6], [1400, 1390], [2200, 1945]];
export const BUMP_UP: Curve = [[0, 2 / 6], [1400, 278], [2200, 417]];

export const SPAWNS = [
  { x: -2048, y: -2560, yaw: Math.PI / 4 },
  { x: 2048, y: -2560, yaw: (3 * Math.PI) / 4 },
  { x: -256, y: -3840, yaw: Math.PI / 2 },
  { x: 256, y: -3840, yaw: Math.PI / 2 },
  { x: 0, y: -4608, yaw: Math.PI / 2 },
];
export const RESPAWNS = [
  { x: -2304, y: -4608 }, { x: -2688, y: -4608 }, { x: 2304, y: -4608 }, { x: 2688, y: -4608 },
];

export const SMALL_PADS: readonly (readonly [number, number])[] = [
  [0, -4240], [-1792, -4184], [1792, -4184], [-940, -3308], [940, -3308], [0, -2816], [-3584, -2484], [3584, -2484],
  [-1788, -2300], [1788, -2300], [-2048, -1036], [0, -1024], [2048, -1036], [-1024, 0], [1024, 0], [-2048, 1036],
  [0, 1024], [2048, 1036], [-1788, 2300], [1788, 2300], [-3584, 2484], [3584, 2484], [0, 2816], [-940, 3308],
  [940, 3308], [-1792, 4184], [1792, 4184], [0, 4240],
];
export const BIG_PADS: readonly (readonly [number, number])[] = [
  [-3584, 0], [3584, 0], [-3072, 4096], [3072, 4096], [-3072, -4096], [3072, -4096],
];
export const PAD = { bigR: 208, smallR: 144, height: 95, bigCd: 10, smallCd: 4, bigAmt: 100, smallAmt: 12 };
