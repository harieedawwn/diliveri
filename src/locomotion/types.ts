import type { CargoEffectFrame } from '../cargo/types';
import type { LocomotionId, PlayerInputFrame, ZoneId } from '../game/types';
import type { TuningConfig } from '../config/tuning';

export interface CameraProfile {
  distance: number;
  height: number;
  baseFov: number;
  runFovBoost: number;
  lookAhead: number;
}

export interface LocomotionState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  speed: number;
  grounded: boolean;
  running: boolean;
  turningRate: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  justJumped: boolean;
  justLanded: boolean;
  landImpactSpeed: number;
  wallSlamImpactSpeed: number;
  stepDistanceAccum: number;
  steppedThisFrame: boolean;
  stopSettle: number; // 0..1 small forward settle when stopping

  // Flight state (tier_6_bio; defaults safely to neutral for grounded modes)
  isFlying: boolean;
  wingDeploy: number; // 0 (folded into scarf) .. ~1.12 (spring overshoot) -> 1 (spread)
  wingDeployVel: number; // second-order spring velocity for smooth interruptible unfold/fold
  diveBlend: number; // 0 (spread glide) .. 1 (wings tucked diving fast)
  flapPulse: number; // 0..1 decaying feather downstroke pulse
  flareBlend: number; // 0..1 landing flare pitch-up near ground/pad
  flightPitch: number; // rad: positive nose up, negative diving down
  flightRoll: number; // rad: banking angle into turns
  scarfEnergy: number; // 0..1 diegetic scarf length & glow (used for flaps, refilled in thermals/glide)
  inThermal: boolean;
  thermalStrength: number; // 0..1.2 live updraft intensity
  skimFactor: number; // 0..1 proximity bonus skimming terrain or cutting clouds
  airHoldTimer: number; // tracks jump+hold in air to trigger smooth wing unfurl
  flapCooldown: number;
  ringCooldown: number;
  justUnfoldedWings: boolean;
  justFlapped: boolean;
  justFoldedWings: boolean;
  justPassedRing: boolean;

  // Two-wheeler vehicle state (tier_1_bike & tier_2_moto)
  vehicleLean: number; // rad: body & bike lean angle into turns
  vehiclePitch: number; // rad: terrain slope & bump hop pitch
  steerAngle: number; // rad: handlebar visual steering angle
  wheelSpin: number; // rad: cumulative rolling wheel angle
  pedalPhase: number; // rad: bicycle crank phase (speeds up uphill!)
  pedalCadence: number; // rad/s: live pedalling speed
  engineRpm: number; // 0..1 normalized motorbike RPM
  engineGear: number; // 1..4 motorbike gear
  boxSway: number; // rad: delivery box / rack lateral swing on hard corners
  braking: boolean;
  justShiftedGear: boolean;
  justCrashed: boolean;
  pedalTicked: boolean;
  freewheelTicked: boolean;

  // Enclosed van state (tier_3_van; optional so legacy grounded/flight test fixtures stay concise)
  vanSuspY?: number; // m: sprung chassis vertical bounce offset
  vanBodyRoll?: number; // rad: cornering body roll
  vanBodyPitch?: number; // rad: terrain + throttle squat / brake dive pitch
  vanFlipRoll?: number; // rad: external roll/flip angle (auto-rights after 3 s upside down)
  vanUpsideDownTimer?: number; // s: time spent rolled past 77 deg
  vanAutoRighting?: boolean; // true during smooth self-righting recovery
  vanWheelCompressFL?: number; // m: front-left wheel suspension compression
  vanWheelCompressFR?: number; // m: front-right wheel suspension compression
  vanWheelCompressRL?: number; // m: rear-left wheel suspension compression
  vanWheelCompressRR?: number; // m: rear-right wheel suspension compression
  vanRearLift?: number; // m: rear lift caused by float_rollback incident
  vanStalled?: boolean; // true when creature_stall incident kills the engine

  // Gravboots skating state (tier_4_gravboots)
  gravActive?: boolean; // true when wearing active gravboots
  gravHoverY?: number; // m: hover gap above ground surface
  gravMomentum?: number; // 0..1 normalized skating speed/flow (drives scarf length & glow)
  gravCarveAngle?: number; // rad: body banking roll during carving, braking, or wall-riding
  gravSlopePitch?: number; // rad: alignment pitch with ramps & slopes
  gravStridePhase?: number; // rad: cumulative skating push stride phase
  gravStrideSide?: number; // -1 | 1 alternating push-off foot
  gravKickPulse?: number; // 0..1 decaying kick push animation/glow pulse
  gravBraking?: boolean; // true while holding momentum button for hockey-stop brake
  gravOnRail?: boolean; // true while locked cleanly on a grind rail
  gravWallRideSide?: number; // -1 (left wall), 0 (none), 1 (right wall)
  gravJustKicked?: boolean; // one-shot trigger for skating stride push sound/sparks
  gravJustRailLocked?: boolean; // one-shot trigger when snapping onto a rail
  gravJustWallLocked?: boolean; // one-shot trigger when engaging a curved wall
  gravSlopeLanded?: boolean; // true when landing aligned cleanly with a downward slope

  // Heavy mech flight state (tier_5_mech)
  mechActive?: boolean; // true when wearing the jointed mechanical exo-frame
  mechHeat?: number; // 0..1 thruster core heat (drives scarf heat creep & jet glow)
  mechOverheated?: boolean; // true when overheated ("Quá nhiệt bộ đẩy") — locked into cool-down glide
  mechBurstActive?: boolean; // true while main heat-jet thrusters are firing
  mechBurstPulse?: number; // 0..1 decaying ignition surge visual pulse
  mechThrustLevel?: number; // 0..1 smoothed thruster output for plumes & turbine audio
  mechWingSpread?: number; // 0 (folded on back) .. 1 (mechanical wings deployed in flight)
  mechTurnLag?: number; // rad: signed angular lag between desired heading and heavy chassis heading
  mechWindX?: number; // m/s: live crosswind X affecting the mech & scarf
  mechWindZ?: number; // m/s: live crosswind Z affecting the mech & scarf
  mechWindStrength?: number; // 0..1 normalized crosswind intensity ("Gió ngang mạnh")
  mechJustBurst?: boolean; // one-shot trigger when firing a thrust burst
  mechJustOverheated?: boolean; // one-shot trigger when crossing overheat threshold
  mechJustCooled?: boolean; // one-shot trigger when recovering from overheat
  mechHeavyStep?: boolean; // one-shot trigger for heavy metallic ground stomp
  mechHeavyLand?: boolean; // one-shot trigger for heavy hydraulic touchdown
}

export interface VanIncidentForceInput {
  stalled: boolean;
  lateralPull: number; // -1..1
  rollbackFactor: number; // 0..1
  shudder: number; // 0..1 rhythmic creature thump inside bay
}

export interface LocomotionUpdateContext {
  cameraYaw: number;
  state: LocomotionState;
  cargoEffect?: Readonly<CargoEffectFrame>;
  /** Multiplier >= 1 from purchased grip upgrades (default 1) */
  gripBonus?: number;
  /** Multiplier >= 1 from purchased scarf energy upgrades (default 1) */
  scarfEnergyBonus?: number;
  /** Active roadside incident physical disruption while driving tier_3_van */
  vanIncident?: Readonly<VanIncidentForceInput>;
  /** True when the van rear steel bolt latch is engaged (reduces cargo sway) */
  vanLatchLocked?: boolean;
  /** Active world zone so tier_6_bio can fly seamlessly in both the main city and Bãi thử bay */
  activeZone?: ZoneId;
  /** Dev Mode cheat: disables mech heat buildup and bio-flight scarf drain */
  infiniteEnergy?: boolean;
}

export interface LocomotionMode {
  readonly id: LocomotionId;
  readonly tuningKeys: ReadonlyArray<keyof TuningConfig>;
  getCameraProfile(): CameraProfile;
  enter(state: LocomotionState): void;
  exit(state: LocomotionState): void;
  update(dt: number, input: PlayerInputFrame, ctx: LocomotionUpdateContext): void;
}
