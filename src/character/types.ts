import type * as THREE from 'three';

export interface CharacterMotionSnapshot {
  x: number;
  y: number;
  z: number;
  groundY?: number;
  yaw: number;
  speed: number;
  vy: number;
  grounded: boolean;
  running: boolean;
  turningRate: number;
  /** Feet-first slide on the ground: plays the `slide` clip, holding its middle frames while true. */
  sliding?: boolean;
  justJumped: boolean;
  justLanded: boolean;
  landImpactSpeed: number;
  stopSettle: number;
  /** Signed forward acceleration (m/s^2) for subtle lean into accel/decel */
  forwardAccel?: number;
  /** Optional world XZ waypoint for soft head look-at */
  lookTargetX?: number;
  lookTargetZ?: number;
  cargoShake: number; // 0..1 parcel jitter amplitude
  cargoTiltZ: number; // radians lateral parcel tilt
  cargoLiftY: number; // meters buoyant upward parcel tug
  cargoTiltBias: number; // -1..1 carrier lean bias from off-center float/shift
  // Flight visuals (tier_6_bio)
  isFlying: boolean;
  wingDeploy: number; // 0..~1.12 spring-driven scarf-to-wings unfurl
  diveBlend: number; // 0..1 wing tuck for high-speed dive
  flapPulse: number; // 0..1 wing flap downstroke
  flareBlend: number; // 0..1 landing flare pose
  flightPitch: number; // rad body pitch in flight
  flightRoll: number; // rad banking roll in flight
  scarfEnergy: number; // 0..1 wing/scarf glow energy
  // Vehicle riding pose (tier_1_bike & tier_2_moto)
  vehicleMode: 'none' | 'bike' | 'moto';
  mountBlend: number; // 0 (standing/walking) .. 1 (seated on vehicle)
  pedalPhase: number; // rad: bicycle crank phase for pedalling legs
  steerAngle: number; // rad: handlebar steering push/pull
  vehicleLean: number; // rad: banking lean with bike/moto
  vehiclePitch: number; // rad: slope/bump pitch with bike/moto
  // Gravboots skating pose (tier_4_gravboots)
  gravActive?: boolean;
  gravHoverY?: number; // meters soft air-cushion hover height
  gravMomentum?: number; // 0..1 skating speed build
  gravCarveAngle?: number; // rad banking lean in turns / wall-rides
  gravSlopePitch?: number; // rad terrain ramp alignment pitch
  gravStridePhase?: number; // rad alternating ice-skater stride phase
  gravStrideSide?: -1 | 1; // which leg pushed last
  gravKickPulse?: number; // 0..1 sharp stride kick burst
  gravBraking?: boolean; // holding Shift hockey-stop brake
  gravOnRail?: boolean; // grinding along a sky rail
  gravWallRideSide?: -1 | 0 | 1; // wall-riding left/right curved wall
  // Heavy mech exo-frame & heat-jet wings (tier_5_mech)
  mechActive?: boolean;
  mechHeat?: number; // 0..1 thruster core heat
  mechOverheated?: boolean;
  mechBurstActive?: boolean;
  mechBurstPulse?: number;
  mechThrustLevel?: number;
  mechWingSpread?: number;
  mechTurnLag?: number;
}

/**
 * Abstraction over the player character visual rig.
 * A GLB rigged model can later replace CourierRig by swapping one factory import.
 */
export interface CharacterRig {
  readonly group: THREE.Group;
  update(dt: number, motion: CharacterMotionSnapshot): void;
  setHasParcel(hasParcel: boolean): void;
  setParcelCount(count: number): void;
  setGender(gender: CourierGender): void;
  /** One-shot clips (art kit v2): toss/stumble layer over the run, fall holds its last frame, stand ends it. */
  playClip?(name: OneShotClip): void;
  /** Menu scenes (P22): full-body loop that replaces the run state machine; null hands control back. */
  setMenuClip?(name: MenuClip | null, fade?: number): void;
  /** Menu scenes: `eyes_happy` morph target (0..1), eased over 0.25 s. */
  setHappyEyes?(w: number): void;
  /** Menu scenes: material brightness (1 = normal), for the courier standing back in the picker. */
  setDim?(k: number): void;
  getScarfAnchor(outPos: THREE.Vector3, outBackDir: THREE.Vector3): void;
  getMechNozzles?(
    outLeft: THREE.Vector3,
    outRight: THREE.Vector3,
    outBackDir: THREE.Vector3,
  ): void;
  dispose(): void;
}

// Shared small types (copied from the legacy game types).
export type CourierGender = 'female' | 'male';
/** Full-body loops used only by the 3D menu scenes. */
export type MenuClip = 'walk_phone' | 'pose_evan' | 'pose_navy' | 'walk' | 'idle';
export type OneShotClip = 'toss' | 'stumble' | 'fall' | 'cheer' | 'stand';
export type VehicleKind = 'bike' | 'moto' | 'van';
export type RoadsideIncidentType = 'creature_stall' | 'pressure_pull' | 'float_rollback';
