import type * as THREE from 'three';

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
}

/**
 * Abstraction over the player character visual rig.
 * A GLB rigged model can later replace CourierRig by swapping one factory import.
 */
export interface CharacterRig {
  readonly group: THREE.Group;
  update(dt: number, motion: CharacterMotionSnapshot): void;
  setHasParcel(hasParcel: boolean): void;
  getScarfAnchor(outPos: THREE.Vector3, outBackDir: THREE.Vector3): void;
  dispose(): void;
}
