import type { CargoEffectFrame } from '../cargo/types';
import type { LocomotionId, PlayerInputFrame } from '../game/types';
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
}

export interface LocomotionUpdateContext {
  cameraYaw: number;
  state: LocomotionState;
  cargoEffect?: Readonly<CargoEffectFrame>;
}

export interface LocomotionMode {
  readonly id: LocomotionId;
  readonly tuningKeys: ReadonlyArray<keyof TuningConfig>;
  getCameraProfile(): CameraProfile;
  enter(state: LocomotionState): void;
  exit(state: LocomotionState): void;
  update(dt: number, input: PlayerInputFrame, ctx: LocomotionUpdateContext): void;
}
