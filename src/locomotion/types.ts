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
}

export interface LocomotionUpdateContext {
  cameraYaw: number;
  state: LocomotionState;
}

export interface LocomotionMode {
  readonly id: LocomotionId;
  readonly tuningKeys: ReadonlyArray<keyof TuningConfig>;
  getCameraProfile(): CameraProfile;
  enter(state: LocomotionState): void;
  exit(state: LocomotionState): void;
  update(dt: number, input: PlayerInputFrame, ctx: LocomotionUpdateContext): void;
}
