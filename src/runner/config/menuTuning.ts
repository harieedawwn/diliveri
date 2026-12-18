// 3D menu scenes (P22, spec v4 "Menu scenes"): street walk with camera cuts, character picker, run-start hand-off.
// Distances in metres, angles in degrees, times in seconds.

export const MENU_WALK = {
  speed: 0.763, // m/s = walk_phone speed_mps (clip plays at 1x)
  lane: 2 as const, // right lane
  turnChance: 0.45, // chance to turn at a corner when going straight is possible
  leashBlocks: 1, // further than this from home: always pick the exit that leads back
  armBefore: 0.4, // m before the commit line the turn is armed (keeps the road blinker almost unseen)
};

export const MENU_CAM = {
  courierHeight: 1.5, // m, courier height used for the 1/3-of-screen rule
  maxScreenShare: 0.3, // courier never taller than this share of the screen height (spec: 1/3)
  fovPortrait: 52, // vertical fov, aspect < 1
  fovLandscape: 38, // vertical fov, aspect >= 1
  cutMin: 6, cutMax: 9, // seconds between hard cuts
  fadeOut: 0.1, fadeIn: 0.15, // dip around a cut (0.25 s total)
  fadeColor: 0x1f1a14,
  yawOmega: 2.2, // spring on the followed travel direction (walking turns)
  posLambda: 5, // damping of tracking shots
  // (a) behind-medium: like gameplay but lower
  behind: { height: 1.55, lookAhead: 2.2, lookHeight: 1.0, side: -0.6 },
  // (b) front-medium: waits ahead, the courier walks in
  front: { lead: 7.5, side: -1.6, height: 1.35, lookHeight: 0.95 },
  // (c) side tracking medium, from the street side (left of the courier)
  side: { ahead: 0.9, height: 1.3, lookAhead: 0.15, lookHeight: 0.85 },
};

export const MENU_PICKER = {
  ease: 0.6, // camera ease into / out of the picker
  height: 1.2, // camera height
  screenShare: 0.44, // front courier height share of the screen (closer than the street, not an extreme close-up)
  lookHeight: 0.62, // look target height (below the chest keeps the courier in the upper half, above the panel)
  backStep: 1.4, // the other courier: this far behind the front one
  aside: 1.25, // ...and this far to the side (at most)
  asideOfHalfWidth: 0.6, // ...but within this share of the half screen width at its depth
  courierHeight: 1.5,
  dim: 0.55, // brightness of the courier standing back
  swap: 0.75, // swap walk (<= 0.8 s)
  happyEyes: 1, // Navy eyes_happy weight when in front
};

export const MENU_HANDOFF = {
  whip: 0.75, // menu framing -> gameplay chase cam (<= 0.8 s)
};
