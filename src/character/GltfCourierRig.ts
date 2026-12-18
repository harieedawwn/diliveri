import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { CourierGender } from './types';
import { ANIM } from '../runner/config/tuning';
import { CourierAnimController } from './animController';
import { collectRigBones, CourierBoneOverrides, type RigBones } from './boneOverrides';
import {
  buildMechAdapters,
  createCarriedParcels,
  createContactShadow,
  createGravBootGlows,
  type ResourceTracker,
} from './courierAttachments';
import { MechExoFrame } from './MechExoFrame';
import { MenuLook } from './menuLook';
import type { CharacterMotionSnapshot, CharacterRig, MenuClip, OneShotClip } from './types';

const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _worldPos = new THREE.Vector3();
const _worldQuat = new THREE.Quaternion();

/**
 * Production GLB-backed CharacterRig:
 * - Single cloned GLB courier scene + AnimationMixer + foot-locked speed blend
 * - ScarfRibbon anchor mounted on the GLB `neck` bone
 * - Separate `Wings` mesh toggled & unfolded during glide (zero eye bloom enforced)
 * - Carried parcel props, grav-boot glow rings & MechExoFrame adapters
 * - Full GPU resource disposal on outfit/gender swap
 */
export class GltfCourierRig implements CharacterRig {
  readonly group = new THREE.Group();
  private readonly bodyRoot = new THREE.Group();
  private readonly modelScene: THREE.Object3D;
  private readonly bones: RigBones;
  private readonly anim: CourierAnimController;
  private readonly overrides: CourierBoneOverrides;

  private readonly contactShadow: THREE.Mesh;
  private readonly scarfAnchorNode = new THREE.Object3D();
  private readonly frontParcelGroup: THREE.Group;
  private readonly packParcelGroup: THREE.Group;
  private readonly packParcelBoxes: THREE.Object3D[];
  private readonly leftBootGlow: THREE.Group;
  private readonly rightBootGlow: THREE.Group;
  private readonly bootGlowMat: THREE.MeshStandardMaterial;
  private readonly bootHaloMat: THREE.MeshBasicMaterial;
  private readonly mechExo: MechExoFrame;
  private readonly menuLook: MenuLook;

  private wingsObj: THREE.Object3D | null = null;
  private wingMat: THREE.MeshStandardMaterial | null = null;

  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];
  private readonly ownedTexs: THREE.Texture[] = [];
  private readonly clonedGlbMats: THREE.Material[] = [];

  private parcelCount = 0;
  private clock = 0;

  constructor(sourceScene: THREE.Object3D, clips: THREE.AnimationClip[], gender: CourierGender) {
    this.group.name = `GltfCourierRig_${gender}`;
    this.group.add(this.bodyRoot);

    this.modelScene = cloneSkinned(sourceScene);
    this.modelScene.traverse((obj) => {
      if (obj.name === 'Wings') {
        this.wingsObj = obj;
        obj.visible = false;
      }
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const isWing = mesh.name === 'Wings' || mesh.parent?.name === 'Wings';
        mesh.castShadow = !isWing;
        mesh.receiveShadow = !isWing;
        mesh.frustumCulled = false;

        const tuneMat = (mat: THREE.Material) => {
          const c = mat.clone();
          this.clonedGlbMats.push(c);
          if (c instanceof THREE.MeshStandardMaterial) {
            if (c.name === 'EyeMat' || c.name === 'GlowEye') {
              c.emissive.setRGB(0, 0, 0);
              c.emissiveIntensity = 0;
            } else if (isWing) {
              this.wingMat = c;
              c.depthWrite = false;
              c.emissiveIntensity = 0.55;
            }
          }
          return c;
        };
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map(tuneMat);
        } else if (mesh.material) {
          mesh.material = tuneMat(mesh.material);
        }
      }
    });

    this.bodyRoot.add(this.modelScene);

    this.bones = collectRigBones(this.modelScene);
    this.overrides = new CourierBoneOverrides(this.bones);
    this.anim = new CourierAnimController(this.modelScene, clips);

    this.scarfAnchorNode.position.set(-0.115, 0.055, -0.155);
    (this.bones.neck ?? this.bones.chest ?? this.bodyRoot).add(this.scarfAnchorNode);

    const tracker: ResourceTracker = {
      geo: <T extends THREE.BufferGeometry>(g: T) => {
        this.ownedGeos.push(g);
        return g;
      },
      mat: <T extends THREE.Material>(m: T) => {
        this.ownedMats.push(m);
        return m;
      },
      tex: <T extends THREE.Texture>(t: T) => {
        this.ownedTexs.push(t);
        return t;
      },
    };

    this.contactShadow = createContactShadow(tracker);
    this.group.add(this.contactShadow);

    const parcels = createCarriedParcels(this.bones, this.bodyRoot, tracker);
    this.frontParcelGroup = parcels.frontGroup;
    this.packParcelGroup = parcels.packGroup;
    this.packParcelBoxes = parcels.packBoxes;

    const boots = createGravBootGlows(this.bones, this.bodyRoot, tracker);
    this.leftBootGlow = boots.left;
    this.rightBootGlow = boots.right;
    this.bootGlowMat = boots.glowMat;
    this.bootHaloMat = boots.haloMat;

    this.mechExo = new MechExoFrame(buildMechAdapters(this.bones));
    this.menuLook = new MenuLook(this.modelScene, this.clonedGlbMats);
  }

  setGender(_gender: CourierGender): void {
    // Swapping gender mounts a fresh GltfCourierRig for the selected GLB and disposes the old one.
  }

  setHasParcel(hasParcel: boolean): void {
    this.setParcelCount(hasParcel ? Math.max(1, this.parcelCount) : 0);
  }

  setParcelCount(count: number): void {
    this.parcelCount = count;
    this.anim.setHasParcel(count > 0);
  }

  getScarfAnchor(outPos: THREE.Vector3, outBackDir: THREE.Vector3): void {
    this.scarfAnchorNode.getWorldPosition(_worldPos);
    outPos.copy(_worldPos);
    (this.bones.neck ?? this.bones.chest ?? this.bodyRoot).getWorldQuaternion(_worldQuat);
    outBackDir.set(-0.24, -0.14, -0.96).applyQuaternion(_worldQuat).normalize();
  }

  getMechNozzles(
    outLeft: THREE.Vector3,
    outRight: THREE.Vector3,
    outBackDir: THREE.Vector3,
  ): void {
    this.mechExo.getNozzleWorldPositions(outLeft, outRight, outBackDir);
  }

  playClip(name: OneShotClip): void {
    if (name === 'toss' || name === 'stumble') this.anim.playOverlay(name);
    else if (name === 'fall') this.anim.playFall();
    else if (name === 'cheer') this.anim.playCheer();
    else this.anim.standUp();
  }

  setMenuClip(name: MenuClip | null, fade?: number): void {
    this.anim.playMenu(name, fade);
    this.menuLook.setPhone(name === 'walk_phone');
  }

  setHappyEyes(w: number): void { this.menuLook.setHappy(w); }

  setDim(k: number): void { this.menuLook.setDim(k); }

  update(dt: number, motion: CharacterMotionSnapshot): void {
    this.clock += dt;
    this.menuLook.update(dt);

    this.group.position.set(motion.x, motion.y, motion.z);
    _quat.setFromAxisAngle(_up, motion.yaw);
    this.group.quaternion.copy(_quat);

    this.anim.update(dt, motion);
    this.overrides.apply(dt, motion, this.bodyRoot, this.modelScene, this.wingsObj, this.wingMat);
    this.menuLook.fixArm(this.bones.upper_arm_L, this.bones.forearm_L, this.group);

    const rideBlend = Math.max(0, Math.min(1, motion.mountBlend));
    const holdInHands =
      this.parcelCount > 0 &&
      rideBlend < 0.35 &&
      !motion.isFlying &&
      !motion.mechActive &&
      !motion.gravActive;
    const showOnPack =
      this.parcelCount > 0 && rideBlend < 0.35 && (!holdInHands || this.parcelCount >= 2);

    this.frontParcelGroup.visible = holdInHands;
    this.packParcelGroup.visible = showOnPack;
    if (showOnPack) {
      const packCount = holdInHands ? this.parcelCount - 1 : this.parcelCount;
      this.packParcelBoxes[0].visible = packCount >= 1;
      this.packParcelBoxes[1].visible = packCount >= 2;
    }

    const shake = motion.cargoShake;
    const sx = shake > 0.01 ? Math.sin(this.clock * 46) * 0.022 * shake : 0;
    const sy = shake > 0.01 ? Math.cos(this.clock * 58) * 0.015 * shake : 0;
    const sRot = shake > 0.01 ? Math.sin(this.clock * 39) * 0.1 * shake : 0;
    if (holdInHands) {
      this.frontParcelGroup.position.set(sx, -0.02 + motion.cargoLiftY * 0.65 + sy, 0.28);
      this.frontParcelGroup.rotation.set(
        shake * 0.07 * Math.cos(this.clock * 34),
        0,
        THREE.MathUtils.clamp(motion.cargoTiltZ + sRot, -0.32, 0.32),
      );
    }
    if (showOnPack) {
      this.packParcelGroup.position.set(sx, motion.cargoLiftY * 0.75 + sy, 0);
      this.packParcelGroup.rotation.set(
        0,
        0,
        THREE.MathUtils.clamp(motion.cargoTiltZ + sRot, -0.3, 0.3),
      );
    }

    const showBootGlow = Boolean(motion.gravActive) && rideBlend < 0.4;
    this.leftBootGlow.visible = showBootGlow;
    this.rightBootGlow.visible = showBootGlow;
    if (showBootGlow) {
      const mom = motion.gravMomentum ?? 0;
      const kick = motion.gravKickPulse ?? 0;
      const pulse = 0.92 + mom * 0.22 + kick * 0.2 + Math.sin(this.clock * 9.5) * 0.04;
      this.leftBootGlow.scale.setScalar(pulse);
      this.rightBootGlow.scale.setScalar(pulse);
      this.bootGlowMat.emissiveIntensity =
        1.1 + mom * 1.1 + kick * 0.8 + (motion.gravBraking ? 0.65 : 0) + (motion.gravOnRail ? 0.85 : 0);
      this.bootHaloMat.opacity = 0.24 + mom * 0.26 + kick * 0.16;
    }

    const mechEquipped = Boolean(motion.mechActive) && rideBlend < 0.4;
    this.mechExo.update(
      dt,
      mechEquipped,
      motion.mechWingSpread ?? (motion.grounded ? 0.14 : 1.0),
      motion.mechThrustLevel ?? 0,
      motion.mechHeat ?? 0,
      Boolean(motion.mechOverheated),
      motion.mechTurnLag ?? 0,
      motion.mechBurstPulse ?? 0,
    );

    const groundY = motion.groundY ?? motion.y;
    const heightAbove = Math.max(0, motion.y - groundY);
    const hideShadow = heightAbove > 6.5 || (motion.isFlying && heightAbove > 4.5);
    this.contactShadow.visible = !hideShadow;
    if (this.contactShadow.visible) {
      const heightT = Math.min(1, heightAbove / 4.2);
      const shadowScale = 1.0 - heightT * 0.44;
      this.contactShadow.position.y = groundY - motion.y + 0.018;
      this.contactShadow.scale.set(shadowScale, 1, shadowScale);
      (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - heightT * 0.68);
    }
  }

  dispose(): void {
    this.anim.dispose();
    this.mechExo.dispose();
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    for (const t of this.ownedTexs) t.dispose();
    for (const m of this.clonedGlbMats) m.dispose();
  }
}
