import type * as THREE from 'three';
import type { CourierGender } from '../game/types';

export interface CharacterMotionSnapshot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  vy: number;
  grounded: boolean;
  running: boolean;
  turningRate: number;
  justJumped: boolean;
  justLanded: boolean;
  landImpactSpeed: number;
  stopSettle: number;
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
  getScarfAnchor(outPos: THREE.Vector3, outBackDir: THREE.Vector3): void;
  dispose(): void;
}
