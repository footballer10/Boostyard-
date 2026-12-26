// Where extras go on each body, in game units: up and forward are measured from the middle of the car, as in the baked meshes.
export interface Fit {
  top: [up: number, forward: number, size: number];                                         // foot of a roof topper
  plate: [up: number, forward: number, width: number, height: number, lean: number];        // middle of the rear plate; lean in radians
  tail: [forward: number, up: number]; nose: [forward: number, up: number]; half: number;  // edges where a decal turns from the top to the back or front, and half the width of the car
  belt: number;                                                                             // height of the belt line for decals that run round the car
  side: [forward: number, up: number, radius: number]; lid: [forward: number, radius: number];   // race number on the doors and on top
}
export const FITS: Record<string, Fit> = {
  kicker: { top: [46, -6, 1], plate: [18, -57.5, 29, 11, 0], tail: [-54, 27], nose: [74, 18], half: 41, belt: 13, side: [6, 11, 11.5], lid: [-24, 11] },
  brawler: { top: [47.6, 1, 1], plate: [17.5, -58.5, 40, 14, 0], tail: [-57, 29], nose: [74, 26], half: 41, belt: 15, side: [8, 15, 11], lid: [0, 9.5] },
  dunebug: { top: [50.4, -1, 0.95], plate: [22, -53, 32, 11.5, 0], tail: [-50, 22], nose: [74, 6], half: 40, belt: 5, side: [4, 2, 8.5], lid: [42, 8] },
  talon: { top: [38.8, -4, 1], plate: [28, -55, 32, 11.5, 0.12], tail: [-55, 25], nose: [74, 3], half: 39, belt: 9, side: [13, 9, 8.5], lid: [44, 8] },
  comet: { top: [30.5, -3, 1], plate: [-4.4, -63, 30, 10.5, 0], tail: [-58, 21], nose: [74, 20], half: 30, belt: 12, side: [6, 12, 7.6], lid: [50, 10] },
  bulwark: { top: [53, 4, 1.05], plate: [13.5, -61.5, 38, 13.5, 0], tail: [-56, 49], nose: [74, 24], half: 43, belt: 15, side: [6, 9, 9.5], lid: [-24, 15] },
  lumen: { top: [46.6, -8, 1], plate: [27, -56, 32, 11.5, 0.2], tail: [-56, 22], nose: [74, 14], half: 38, belt: 12, side: [8, 12, 10], lid: [58, 10] },
  nimbus: { top: [50.6, 13, 1.05], plate: [9, -56, 34, 12, 0], tail: [-54, 44], nose: [70, 12], half: 40, belt: 14, side: [0, 0, 0], lid: [-30, 14] },
};
export const fitOf = (id: string): Fit => FITS[id] ?? FITS.kicker;
