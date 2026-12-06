import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { RigBones } from './rigBones';

export interface ResourceTracker {
  geo: <T extends THREE.BufferGeometry>(g: T) => T;
  mat: <T extends THREE.Material>(m: T) => T;
  tex: <T extends THREE.Texture>(t: T) => T;
}

export function createContactShadow(track: ResourceTracker): THREE.Mesh {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(32, 24, 20, 0.52)');
  grad.addColorStop(0.55, 'rgba(32, 24, 20, 0.2)');
  grad.addColorStop(1, 'rgba(32, 24, 20, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const shadowTex = track.tex(new THREE.CanvasTexture(canvas));
  shadowTex.colorSpace = THREE.SRGBColorSpace;

  const shadowGeo = track.geo(new THREE.CircleGeometry(0.54, 24));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = track.mat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.82,
    }),
  );
  const mesh = new THREE.Mesh(shadowGeo, shadowMat);
  mesh.position.y = 0.016;
  return mesh;
}

/**
 * Bridges GLB humanoid bones (+Y along bone) onto MechExoFrame's expected pivot orientation
 * so tier_5_mech armor plates & heat-jet nozzles attach cleanly to the GLB courier.
 */
export function buildMechAdapters(bones: RigBones) {
  const chestPivot = new THREE.Group();
  chestPivot.position.set(0, -0.08, 0.02);
  (bones.chest ?? bones.hips)?.add(chestPivot);

  const pelvisPivot = new THREE.Group();
  pelvisPivot.position.set(0, 0.02, 0);
  bones.hips?.add(pelvisPivot);

  const makeLimbBone = (parent: THREE.Object3D | undefined, offsetY = 0) => {
    const b = new THREE.Bone();
    b.rotation.z = Math.PI;
    b.position.set(0, offsetY, 0);
    parent?.add(b);
    return b;
  };

  const leftAnklePivot = new THREE.Group();
  leftAnklePivot.position.set(0, 0.02, -0.03);
  leftAnklePivot.rotation.x = -0.75;
  bones.foot_L?.add(leftAnklePivot);

  const rightAnklePivot = new THREE.Group();
  rightAnklePivot.position.set(0, 0.02, -0.03);
  rightAnklePivot.rotation.x = -0.75;
  bones.foot_R?.add(rightAnklePivot);

  return {
    chestPivot,
    pelvisPivot,
    leftShoulderBone: makeLimbBone(bones.upper_arm_L),
    leftElbowBone: makeLimbBone(bones.forearm_L),
    rightShoulderBone: makeLimbBone(bones.upper_arm_R),
    rightElbowBone: makeLimbBone(bones.forearm_R),
    leftHipBone: makeLimbBone(bones.thigh_L),
    leftKneeBone: makeLimbBone(bones.shin_L),
    leftAnklePivot,
    rightHipBone: makeLimbBone(bones.thigh_R),
    rightKneeBone: makeLimbBone(bones.shin_R),
    rightAnklePivot,
  };
}

export function createCarriedParcels(
  bones: RigBones,
  fallbackParent: THREE.Object3D,
  track: ResourceTracker,
) {
  const matParcel = track.mat(
    new THREE.MeshStandardMaterial({ color: '#d7a674', roughness: 0.78, metalness: 0.02 }),
  );
  const matTape = track.mat(
    new THREE.MeshStandardMaterial({ color: '#f3ece0', roughness: 0.72, metalness: 0.01 }),
  );
  const matTag = track.mat(
    new THREE.MeshStandardMaterial({ color: '#df6b4e', roughness: 0.66, metalness: 0.02 }),
  );

  const frontGroup = new THREE.Group();
  const frontBox = new THREE.Mesh(
    track.geo(new RoundedBoxGeometry(0.27, 0.19, 0.21, 2, 0.018)),
    matParcel,
  );
  frontBox.castShadow = true;
  frontBox.receiveShadow = true;
  const tape = new THREE.Mesh(
    track.geo(new RoundedBoxGeometry(0.28, 0.018, 0.055, 1, 0.005)),
    matTape,
  );
  tape.position.y = 0.092;
  const tag = new THREE.Mesh(
    track.geo(new RoundedBoxGeometry(0.08, 0.052, 0.012, 1, 0.004)),
    matTag,
  );
  tag.position.set(0.05, 0.01, 0.106);
  frontGroup.add(frontBox, tape, tag);
  frontGroup.position.set(0, -0.02, 0.28);
  frontGroup.visible = false;
  (bones.chest ?? fallbackParent).add(frontGroup);

  const packGroup = new THREE.Group();
  const midBox = new THREE.Mesh(
    track.geo(new RoundedBoxGeometry(0.24, 0.16, 0.17, 2, 0.016)),
    matParcel,
  );
  midBox.castShadow = true;
  midBox.position.set(0, 0.1, -0.15);
  midBox.rotation.y = 0.08;
  const topBox = new THREE.Mesh(
    track.geo(new RoundedBoxGeometry(0.19, 0.13, 0.15, 2, 0.014)),
    matParcel,
  );
  topBox.castShadow = true;
  topBox.position.set(-0.01, 0.23, -0.15);
  topBox.rotation.y = -0.12;
  packGroup.add(midBox, topBox);
  packGroup.visible = false;
  (bones.pack ?? bones.chest ?? fallbackParent).add(packGroup);

  return { frontGroup, packGroup, packBoxes: [midBox, topBox] };
}

export function createGravBootGlows(
  bones: RigBones,
  fallbackParent: THREE.Object3D,
  track: ResourceTracker,
) {
  const glowMat = track.mat(
    new THREE.MeshStandardMaterial({
      color: '#ffd070',
      emissive: '#ff962e',
      emissiveIntensity: 1.8,
      roughness: 0.3,
      metalness: 0.05,
      transparent: true,
      opacity: 0.94,
    }),
  );
  const haloMat = track.mat(
    new THREE.MeshBasicMaterial({
      color: '#ffb44a',
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const ringGeo = track.geo(new THREE.TorusGeometry(0.125, 0.018, 10, 20));
  ringGeo.rotateX(Math.PI / 2);
  const haloGeo = track.geo(new THREE.CircleGeometry(0.145, 16));
  haloGeo.rotateX(-Math.PI / 2);

  const buildOne = (foot: THREE.Bone | undefined) => {
    const holder = new THREE.Group();
    const r = new THREE.Mesh(ringGeo, glowMat);
    const h = new THREE.Mesh(haloGeo, haloMat);
    h.position.y = -0.008;
    holder.add(r, h);
    holder.position.set(0, 0.06, -0.065);
    holder.rotation.x = -0.78;
    holder.visible = false;
    (foot ?? fallbackParent).add(holder);
    return holder;
  };

  return {
    left: buildOne(bones.foot_L),
    right: buildOne(bones.foot_R),
    glowMat,
    haloMat,
  };
}
