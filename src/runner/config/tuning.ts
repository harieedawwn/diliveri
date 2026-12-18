// Every number from docs/spec/runner.md. Section numbers refer to the spec. Starting values, tunable.

/** §3 Controls */
export const INPUT = {
  swipeMinPx: 30, // min travel for a swipe
  doubleTapMs: 250, // max gap between the two taps of a U-turn
  doubleTapDriftPx: 24, // max finger drift per tap
} as const;

/** §4 City grid */
export const GRID = {
  segmentLength: 75, // L, metres between junction squares
  streetWidth: 14, // W, 3 lanes x 3 m + 2 x 2.5 m sidewalks
  pitch: 89, // P = L + W, node spacing
  laneWidth: 3, // lane centre spacing
  avenueEvery: 3, // rows/columns with index % 4 == 0 are avenues
  baseOpenP: 0.5, // chance a non-avenue edge is open
  sealRun: 4, // nodes in a row that share one seal roll
  sealP: 0.6, // chance a node closes its side streets on one axis (long junction-free streets)
  culDeSacP: 0.1, // chance an eligible edge becomes a cul-de-sac
  culDeSacWallFromEnd: 8, // wall sits this far before the closed end
} as const;

/** §5 Turns */
export const TURN = {
  commitBeforeCenter: 7, // commit line distance before node centre
  arcSeconds: 0.34, // v2 §3: quarter-circle arc time at base speed (shorter at speed); lanes stay free during it
  arcRadius: 4.5, // m, arc radius of the middle lane; edge lanes are concentric (±laneWidth), so the lane is kept
  arcMinSeconds: 0.2, // floor of the arc time at top speed
  bodyLead: 0.35, // courier yaw leads the path by this share of the arc
  lateGraceSeconds: 0.15, // v4: a swipe still counts this long after the commit line (the commit is deferred by it)
  preArmMeters: 60, // v2 §3: pre-arm reach before the commit line (edge lane, swipe toward the exit)
} as const;

/** §6 Route guidance */
export const ROUTE = {
  boxMargin: 4, // BFS box = player/dest nodes extended by this many nodes
} as const;

/** Drop zone look (spec v5): flush ground decal + a short veil; guidance comes from the turn card and minimap. */
export const DROP = {
  lift: 0.04, // m above the road surface
  offset: 3, // polygon offset factor/units (depth bias) against z-fighting
  fadeNear: 35, fadeFar: 150, // m: fully visible inside fadeNear, gone beyond fadeFar (own distance fade: additive + fog would add fog colour)
  decalAlpha: 0.34, veilAlpha: 0.26, veilHeight: 1.8,
  glowSize: 2.6, glowAlpha: 0.22,
} as const;

/** §7 Orders and money */
export const ORDERS = {
  standard: { minBlocks: 3, maxBlocks: 4, base: 100, tip: 80, tipDrain: 3 }, // Standard ticket
  hard: { minBlocks: 5, maxBlocks: 7, base: 180, tip: 150, tipDrain: 3 }, // Hard ticket
  chainBlocksBonus: 1, // Hard distance +1 per chained order
  maxBlocks: 8, // distance cap
  dropMinS: 25, // drop point range along the segment, metres
  dropMaxS: 55,
  dropClearRadius: 15, // no obstacle in the drop lane within this of the zone centre
  dropZoneLength: 10, // glowing drop zone along travel (m), in the side lane next to the door
  hotDrainMult: 2, // Đồ nóng drains tip twice as fast
  intactBonus: 40, // no side-graze (Fragile)
  chainMultipliers: [1, 1.25, 1.5, 2] as readonly number[], // x1.0 .. x2.0 cap
  hardTraitFromOrder: 3, // Hard tickets carry a trait from the 3rd order of a chain
} as const;

/** §8 Obstacles and player body */
export const PLAYER = {
  standHeight: 1.7, // m
  slideHeight: 0.8, // m
  slideSeconds: 0.65,
  jumpApex: 1.6, // m
  jumpAirSeconds: 0.7, // at base speed
  halfWidth: 0.35, // m, collision half width
  halfDepth: 0.5, // m, collision half depth along travel
} as const;

export const OBSTACLE = {
  halfWidth: 1.3, // m, half width of one lane slot
  lowTop: { manhole: 0.3, barrier: 1.0 } as Record<string, number>, // low kinds: lethal if feet below this
  overheadBottom: 1.1, // overhead kinds: lethal if head above this
  truckLength: 5.7, // m (kit OBS_TRUCK is 5.66 m)
  motoSpeed: 6, // m/s toward the player
  motoClear: 25, // no other row within this of a moto
} as const;

export const SPAWN = {
  minGapSeconds: 0.7, // reaction time between rows at current speed (v2 §8)
  minGapSecondsLate: 0.55, // ... from the 4th order
  lateGapFromIndex: 3, // order index (0-based) where minGapSecondsLate starts
  minGapMeters: 8,
  turnWindowMin: 18, // v2 §3: obstacle-free metres before the commit line = max(this, speed x turnWindowSeconds)
  turnWindowSeconds: 1.1,
  emptyAfterTurn: 15, // empty metres after entering a segment
  emptyBeforeCommit: 10, // legacy minimum, superseded by the turn window (still read by the e2e bot)
  laneChangeSeconds: 0.3, // one lane change per this
  uTurnRespawnAhead: 20, // after a U-turn respawn rows from this far ahead
  firstSecondsClear: 2.0, // run start: no obstacles
} as const;

/** §8 Collision */
export const COLLISION = {
  hitWidthScale: 0.8, // v2 §8: courier collider is 80 % of its width ...
  hitShiftBack: 0.3, // ... and sits this much further back (m)
  lowTrim: 0.1, // low obstacles are 10 cm shorter for collision
  overheadExtra: 0.1, // overhead clearance +10 cm
  grazeTipLoss: 15, // tip lost on a side graze
  fragileGrazeTipLoss: 40, // Dễ vỡ: tip lost on a side graze
  grazeCrashWindow: 1.5, // second graze within this = crash (s)
} as const;

/** §9 Speed and difficulty */
export const SPEED = {
  start: 12, // m/s at run start
  fromOrder2: 14, // m/s from the second order
  cap: 20, // m/s
  rampSeconds: 180, // time to reach the cap
  culDeSacPOrder3: 0.2, // cul-de-sac chance from order 3 (not wired into the grid yet)
  twoLaneFromOrder: 2, // 2-lane rows near junctions from this order index +1
  motoFromOrder: 2, // moto from the 2nd order
  comboFromOrder: 3, // jump/slide combos near commit lines from the 3rd order
} as const;

/** §10 U-turn */
export const UTURN = {
  maxCharges: 2,
  startCharges: 2,
  junctionsPerCharge: 2, // +1 charge per this many junctions passed
  speedPenalty: 0.2, // -20 % speed
  penaltySeconds: 1.5,
  invulnSeconds: 0.6,
  cameraSwingSeconds: 0.35,
  cooldownSeconds: 1.2, // v4: hidden cooldown after any U-turn or turn; one double-tap during it is buffered
} as const;

/** §11 Pickups */
export const PICKUPS = {
  perSegment: 0.5, // about one pickup per 2 segments
  shield: { seconds: [15, 20, 25, 30] as readonly number[], invulnSeconds: 1.0 }, // by upgrade tier 0..3
  flash: { seconds: [4, 5, 6, 7] as readonly number[], speedMult: 1.6, graceSeconds: 1.0 },
  slowmo: { seconds: [5, 6.5, 8, 10] as readonly number[] }, // v5: pauses the tip drain only
  upgradePrices: [250, 600, 1200] as readonly number[], // tiers 1..3
} as const;

/** §13 Shop */

/** §14 Save */
export const SAVE = { key: 'diliveri.runner.v1', version: 3 } as const;

/** §15 Tech budgets */
export const BUDGET = { maxDrawCalls: 120, maxTriangles: 200_000, dprCap: 1.75 } as const;

/** P07 game feel (greybox). Not in the spec; tuned by hand. */
export const FEEL = {
  laneLerpSeconds: 0.12, // lateral move between lanes
  fastFallSpeed: 22, // m/s downward when swiping down in the air
  grazeCooldown: 0.35, // s: one graze event is not counted twice
  pivotSeconds: 0.35, // U-turn body pivot
} as const;

export const CAMERA = {
  // v3 close chase cam (spec "v3 changes"), framed against docs/ref/ui/hud.jpg at 390x844 / 360x800.
  // Hard limits: height <= 3.5 m, back (+ kick pull-back) <= 6 m. Measured at 390x844 (vFov 72): courier middle 67 %
  // of screen height, 20 % tall (1/5), ground 90 m ahead at 41 % from top, edge lane courier on screen (follow 0.7).
  // The spec start (2.6 / 4.2 / 8 / 1.3) gave a 26 %-tall courier and the road end at 48 %: too big and too flat.
  fov: 64, // deg, vertical floor; the live value is max(this, derived from hFov), capped at fovMax (see CameraRig)
  hFov: 42, // deg, MINIMUM horizontal fov in portrait
  fovMin: 64, // deg, clamp of the derived vertical fov
  fovMax: 72, // deg, vertical cap (base + kicks)
  back: 5.0, // m behind the courier
  height: 3.3, // m above ground (no bounce on jumps)
  lookAhead: 7, // m in front, at lookHeight
  lookHeight: 0.6,
  kickPullback: 0.1, // m of extra back distance per degree of FOV kick that the fovMax cap cuts off
  slideDip: 0.35, // m, small damped camera dip while sliding
  dipLambda: 8,
  lateralFollow: 0.7, // share of the courier's lane offset the camera follows
  lateralLambda: 7, // damping of that follow
  yawOmega: 15, // rad/s, critically damped yaw spring (~0.3 s to settle a 90° turn)
  rollPerYawRate: 0.03, // rad of roll per rad/s of camera yaw rate (into the turn)
  rollMax: 0.07, // rad (~4°)
  fovSpeedKick: 4, // deg added from base speed to the speed cap
  fovFlashKick: 5, // deg added while Flash is active
  fovLambda: 4,
  shakeAmp: 0.18, // m, graze shake
  shakeSeconds: 0.25,
  fogNear: 30, // camera sits ~6 m from the courier
  fogFar: 80, // v4 streaming: just inside the pool edge (the nearest piece that can enter the pool is ~85 m from the camera)
  far: 240, // the drop beacon is visible through the fog from two blocks away
} as const;


/** P16 animation feel (spec v2 Animation). Fades in seconds. */
export const ANIM = {
  maxDelta: 0.1, // mixer delta clamp
  fadeFast: 0.08, // into jump / slide
  fade: 0.12, // air, tier switch
  fadeSlow: 0.15, // landing / slide exit back to the run
  worldPerCharSpeed: 1.633, // world m/s per character m/s: SPEED.start / run.speed_mps (clips.json v2), so 12 m/s plays the run clip at 1x
  jogBelow: 6.25, // character m/s (midway jog 5.15 / run 7.35): below this the jog clip, above the run clip (hysteresis below)
  tierHysteresis: 0.25,
  maxTimeScale: 1.8, // never over-scale a clip past this; switch tier or accept slide
  jumpStartScale: 1.2, // jump_start played faster (the air time is short)
  laneLean: 0.35, // lane-change lean as turning-rate equivalent per m/s of lateral speed (fed to the post-mixer lean)
  overlayWeight: 6, // toss / stumble upper-body weight vs the base run (1): ~86 % of the arms and spine at the peak
} as const;

/** P09 delivery loop and UI timing (not in the spec; tuned by hand). */
export const FLOW = {
  deliveredStampSeconds: 1.3, // "Đã giao" stamp, run continues underneath
  tossSeconds: 0.5, // parcel toss pose length
  pickupZRadius: 1.4, // m along the street: touch window of a pickup
  pickupLatRadius: 1.6, // m across: touch window of a pickup
  flashLaneLookAhead: 40, // flash starts steering to the route lane this far before the junction
  hudEverySeconds: 0.2, // React HUD refresh
  nextOrderTries: 6, // nonces tried when a chained order cannot be placed
} as const;

/** P13 look pass: colours as hex, bend/fog numbers for the shared shader patch (art/shaders/lookPatch.ts). */
export const LOOK = {
  bend: 0.00055, // view-space drop: y -= bend * z^2 (about 4.5 m at 90 m)
  fogColor: 0xf0c7a0, // sky horizon peach; fog colour == dome horizon
  fogHeight: 14, // m: above this height fog is thinned by fogHeightFade
  fogHeightFade: 0.55,
  markMaxY: 0.1, // m: only ground-level paint is softened (not walls, awnings, obstacles)
  markLumLo: 0.55, // luminance where near-white paint starts to count
  markLumHi: 0.8,
  markWear: 0.92, // how far it is pushed toward worn warm grey
  rimColor: 0xff9a4d, // sunset rim
  rimPower: 3,
  rimStrength: 0.22,
  skyTop: 0xa9c8e0, // pale blue
  skyHorizon: 0xf0c7a0,
  skyRadius: 120,
  hemiSky: 0xfff0dc,
  hemiGround: 0x7d7068,
  hemiIntensity: 1.9,
  sunColor: 0xffdcb4,
  sunIntensity: 1.9,
  sunPos: [-28, 22, 16] as readonly [number, number, number],
  exposure: 1.05,
  glowMax: 64, // glow cards in the single InstancedMesh
} as const;

/** P14 tip coins (`xu tip`, spec v2 §8). */
export const COINS = {
  value: 1, // cash per coin
  spacing: 3.5, // m between coins along a line
  hitMargin: 1.2, // m: never closer than this (along z) to an obstacle in its lane
  magnet: 1.0, // m: lateral pull radius
  radiusZ: 1.2, // m along the street: touch window
  maxLive: 96, // instances in WorldView's coin mesh
  drawAhead: 85, // m: coins further than this ahead are not drawn
  drawBehind: 8,
  spin: 3, // rad/s
} as const;

/** P20 world streaming (spec v4): pieces entering the pool inside the fog fade in over this long. */
export const STREAM = { fadeSeconds: 0.35 } as const;
