import type * as THREE from 'three';

export interface RigBones {
  root?: THREE.Bone;
  hips?: THREE.Bone;
  spine?: THREE.Bone;
  chest?: THREE.Bone;
  neck?: THREE.Bone;
  head?: THREE.Bone;
  shoulder_L?: THREE.Bone;
  upper_arm_L?: THREE.Bone;
  forearm_L?: THREE.Bone;
  hand_L?: THREE.Bone;
  shoulder_R?: THREE.Bone;
  upper_arm_R?: THREE.Bone;
  forearm_R?: THREE.Bone;
  hand_R?: THREE.Bone;
  thigh_L?: THREE.Bone;
  shin_L?: THREE.Bone;
  foot_L?: THREE.Bone;
  toe_L?: THREE.Bone;
  thigh_R?: THREE.Bone;
  shin_R?: THREE.Bone;
  foot_R?: THREE.Bone;
  toe_R?: THREE.Bone;
  pack?: THREE.Bone;
  wing_L?: THREE.Bone;
  wing_R?: THREE.Bone;
  scarf_01?: THREE.Bone;
  scarf_02?: THREE.Bone;
  scarf_03?: THREE.Bone;
  scarf_04?: THREE.Bone;
  scarf_05?: THREE.Bone;
}

/** Bone names exported by tools/blender (dots become underscores in three.js). */
export const BONE_NAMES: ReadonlyArray<keyof RigBones> = [
  'root', 'hips', 'spine', 'chest', 'neck', 'head',
  'shoulder_L', 'upper_arm_L', 'forearm_L', 'hand_L',
  'shoulder_R', 'upper_arm_R', 'forearm_R', 'hand_R',
  'thigh_L', 'shin_L', 'foot_L', 'toe_L',
  'thigh_R', 'shin_R', 'foot_R', 'toe_R',
  'pack', 'wing_L', 'wing_R',
  'scarf_01', 'scarf_02', 'scarf_03', 'scarf_04', 'scarf_05',
];

export function collectRigBones(root: THREE.Object3D): RigBones {
  const byName = new Map<string, THREE.Bone>();
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      byName.set(obj.name, obj as THREE.Bone);
    }
  });
  const out: RigBones = {};
  for (const name of BONE_NAMES) {
    const b = byName.get(name);
    if (b) out[name] = b;
  }
  return out;
}
