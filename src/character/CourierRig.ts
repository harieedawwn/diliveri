import * as THREE from 'three';
import { TUNING } from '../config/tuning';
import { dampScalar } from '../game/rules';
import type { CharacterMotionSnapshot, CharacterRig } from './types';

// Reusable scratch objects (zero allocation inside update)
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _worldPos = new THREE.Vector3();
const _worldQuat = new THREE.Quaternion();

function makeContactShadowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(35, 28, 25, 0.55)');
  grad.addColorStop(0.55, 'rgba(35, 28, 25, 0.22)');
  grad.addColorStop(1, 'rgba(35, 28, 25, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Stylized Diliveri courier assembled from soft rounded primitives behind CharacterRig:
 * ivory jacket with coral trim & front pockets, flat ivory cap over short white hair,
 * smooth white face mask with two softly glowing eyes, charcoal trousers, grey boots,
 * and a boxy parcel backpack that visibly mounts the active parcel.
 */
export class CourierRig implements CharacterRig {
  readonly group = new THREE.Group();

  private bodyRoot = new THREE.Group();
  private torsoPivot = new THREE.Group();
  private headPivot = new THREE.Group();
  private leftArmPivot = new THREE.Group();
  private rightArmPivot = new THREE.Group();
  private leftLegPivot = new THREE.Group();
  private rightLegPivot = new THREE.Group();
  private backpackPivot = new THREE.Group();
  private parcelGroup = new THREE.Group();
  private scarfAnchorNode = new THREE.Object3D();
  private contactShadow: THREE.Mesh;

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private shadowTex: THREE.CanvasTexture;

  // Procedural animation state
  private gaitPhase = 0;
  private idleTime = 0;
  private moveBlend = 0; // 0 = idle, 1 = moving
  private runBlend = 0; // 0 = walk, 1 = run
  private airBlend = 0; // 0 = grounded, 1 = air
  private squashY = 1;
  private leanRoll = 0;
  private leanPitch = 0;
  private headLookYaw = 0;
  private backpackBob = 0;
  private backpackVel = 0;

  constructor() {
    this.group.name = 'CourierRig';

    const matIvory = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#f4ede0', roughness: 0.78, metalness: 0.02 }),
    );
    const matCoral = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#df6b4e', roughness: 0.72, metalness: 0.03 }),
    );
    const matHair = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#faf6ee', roughness: 0.85, metalness: 0.0 }),
    );
    const matMask = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#fdfbf7', roughness: 0.32, metalness: 0.05 }),
    );
    const matEye = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fff4d6',
        emissive: '#ffcf86',
        emissiveIntensity: 1.35,
        roughness: 0.2,
      }),
    );
    const matTrousers = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#3b3e46', roughness: 0.84, metalness: 0.02 }),
    );
    const matBoots = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#6b6f75', roughness: 0.65, metalness: 0.08 }),
    );
    const matPack = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#ccb89c', roughness: 0.78, metalness: 0.04 }),
    );
    const matStrap = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#5b524b', roughness: 0.82, metalness: 0.05 }),
    );
    const matParcel = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#d7a978', roughness: 0.76, metalness: 0.02 }),
    );
    const matTape = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#ece3d0', roughness: 0.55, metalness: 0.02 }),
    );

    // Contact shadow disc grounded directly under feet
    this.shadowTex = makeContactShadowTexture();
    const shadowGeo = this.trackGeo(new THREE.CircleGeometry(0.56, 20));
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.78,
      }),
    );
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.position.y = 0.02;
    this.group.add(this.contactShadow);

    this.group.add(this.bodyRoot);

    // --- Legs & Boots (hip height ~0.62) ---
    const legGeo = this.trackGeo(new THREE.CapsuleGeometry(0.095, 0.34, 6, 12));
    const bootGeo = this.trackGeo(new THREE.CapsuleGeometry(0.105, 0.11, 6, 12));
    const soleGeo = this.trackGeo(new THREE.CylinderGeometry(0.115, 0.125, 0.06, 12));

    const buildLeg = (pivot: THREE.Group, side: number) => {
      pivot.position.set(side * 0.145, 0.64, 0);
      const legMesh = this.makeShadowMesh(legGeo, matTrousers);
      legMesh.position.set(0, -0.24, 0);
      pivot.add(legMesh);

      const bootMesh = this.makeShadowMesh(bootGeo, matBoots);
      bootMesh.rotation.x = Math.PI * 0.45;
      bootMesh.position.set(0, -0.52, 0.045);
      pivot.add(bootMesh);

      const soleMesh = this.makeShadowMesh(soleGeo, matTrousers);
      soleMesh.position.set(0, -0.58, 0.03);
      pivot.add(soleMesh);
      this.bodyRoot.add(pivot);
    };

    buildLeg(this.leftLegPivot, -1);
    buildLeg(this.rightLegPivot, 1);

    // --- Torso: Ivory jacket with coral trim & two front pockets ---
    this.torsoPivot.position.set(0, 0.66, 0);
    this.bodyRoot.add(this.torsoPivot);

    const jacketGeo = this.trackGeo(new THREE.CapsuleGeometry(0.24, 0.34, 8, 16));
    const jacketMesh = this.makeShadowMesh(jacketGeo, matIvory);
    jacketMesh.position.set(0, 0.31, 0);
    jacketMesh.scale.set(1.06, 1, 0.86);
    this.torsoPivot.add(jacketMesh);

    // Coral hem trim ring around lower jacket
    const trimGeo = this.trackGeo(new THREE.TorusGeometry(0.235, 0.032, 8, 20));
    trimGeo.rotateX(Math.PI / 2);
    const trimMesh = this.makeShadowMesh(trimGeo, matCoral);
    trimMesh.position.set(0, 0.1, 0);
    trimMesh.scale.set(1.04, 1, 0.86);
    this.torsoPivot.add(trimMesh);

    // Coral front placket / zipper stripe
    const placketGeo = this.trackGeo(new THREE.CapsuleGeometry(0.022, 0.34, 4, 8));
    const placket = this.makeShadowMesh(placketGeo, matCoral);
    placket.position.set(0, 0.3, 0.2);
    this.torsoPivot.add(placket);

    // Two front pockets with coral top lip
    const pocketGeo = this.trackGeo(new THREE.BoxGeometry(0.12, 0.11, 0.05));
    const pocketLipGeo = this.trackGeo(new THREE.BoxGeometry(0.125, 0.026, 0.058));
    for (const side of [-1, 1]) {
      const pocket = this.makeShadowMesh(pocketGeo, matIvory);
      pocket.position.set(side * 0.125, 0.21, 0.19);
      pocket.rotation.y = side * 0.22;
      this.torsoPivot.add(pocket);

      const lip = this.makeShadowMesh(pocketLipGeo, matCoral);
      lip.position.set(side * 0.125, 0.265, 0.193);
      lip.rotation.y = side * 0.22;
      this.torsoPivot.add(lip);
    }

    // Scarf collar wrap around neck
    const collarGeo = this.trackGeo(new THREE.TorusGeometry(0.165, 0.068, 10, 20));
    collarGeo.rotateX(Math.PI / 2);
    const collar = this.makeShadowMesh(collarGeo, matCoral);
    collar.position.set(0, 0.56, 0.01);
    this.torsoPivot.add(collar);

    // Scarf ribbon anchor draped cleanly over right shoulder past backpack so it stays visible
    this.scarfAnchorNode.position.set(0.14, 0.56, -0.25);
    this.torsoPivot.add(this.scarfAnchorNode);

    // --- Arms & Oversized Stylized Hands ---
    const armGeo = this.trackGeo(new THREE.CapsuleGeometry(0.072, 0.28, 6, 10));
    const cuffGeo = this.trackGeo(new THREE.TorusGeometry(0.073, 0.018, 6, 12));
    cuffGeo.rotateX(Math.PI / 2);
    const handGeo = this.trackGeo(new THREE.SphereGeometry(0.088, 12, 10));

    const buildArm = (pivot: THREE.Group, side: number) => {
      pivot.position.set(side * 0.3, 0.5, 0);
      const sleeve = this.makeShadowMesh(armGeo, matIvory);
      sleeve.position.set(0, -0.17, 0);
      pivot.add(sleeve);

      const cuff = this.makeShadowMesh(cuffGeo, matCoral);
      cuff.position.set(0, -0.31, 0);
      pivot.add(cuff);

      const hand = this.makeShadowMesh(handGeo, matMask);
      hand.position.set(0, -0.37, 0.015);
      hand.scale.set(0.95, 1.05, 0.85);
      pivot.add(hand);

      this.torsoPivot.add(pivot);
    };

    buildArm(this.leftArmPivot, -1);
    buildArm(this.rightArmPivot, 1);

    // --- Head: Slightly larger stylized proportions, white mask, glowing eyes, short white hair, flat ivory cap ---
    this.headPivot.position.set(0, 0.62, 0.01);
    this.torsoPivot.add(this.headPivot);

    const headGeo = this.trackGeo(new THREE.SphereGeometry(0.245, 18, 16));
    const headMesh = this.makeShadowMesh(headGeo, matMask);
    headMesh.position.set(0, 0.21, 0);
    headMesh.scale.set(0.96, 1.02, 0.94);
    this.headPivot.add(headMesh);

    // Short white hair volume at back & sides
    const hairBackGeo = this.trackGeo(new THREE.SphereGeometry(0.252, 16, 14));
    const hairBack = this.makeShadowMesh(hairBackGeo, matHair);
    hairBack.position.set(0, 0.23, -0.055);
    hairBack.scale.set(1.02, 0.96, 0.92);
    this.headPivot.add(hairBack);

    // Side hair tufts
    const tuftGeo = this.trackGeo(new THREE.CapsuleGeometry(0.055, 0.09, 5, 8));
    for (const side of [-1, 1]) {
      const tuft = this.makeShadowMesh(tuftGeo, matHair);
      tuft.position.set(side * 0.21, 0.2, 0.02);
      tuft.rotation.z = side * 0.25;
      this.headPivot.add(tuft);
    }

    // Two softly glowing eyes on the smooth white face mask
    const eyeGeo = this.trackGeo(new THREE.CapsuleGeometry(0.024, 0.028, 6, 10));
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, matEye);
      eye.position.set(side * 0.078, 0.21, 0.215);
      eye.rotation.z = Math.PI / 2;
      this.headPivot.add(eye);
    }

    // Flat ivory cap + brim
    const capCrownGeo = this.trackGeo(new THREE.CylinderGeometry(0.25, 0.265, 0.105, 18));
    const capCrown = this.makeShadowMesh(capCrownGeo, matIvory);
    capCrown.position.set(0, 0.4, -0.01);
    capCrown.rotation.x = -0.08;
    this.headPivot.add(capCrown);

    const capBandGeo = this.trackGeo(new THREE.CylinderGeometry(0.266, 0.268, 0.032, 18));
    const capBand = this.makeShadowMesh(capBandGeo, matCoral);
    capBand.position.set(0, 0.355, -0.005);
    capBand.rotation.x = -0.08;
    this.headPivot.add(capBand);

    const brimGeo = this.trackGeo(new THREE.CylinderGeometry(0.22, 0.23, 0.024, 16));
    const brim = this.makeShadowMesh(brimGeo, matIvory);
    brim.position.set(0, 0.345, 0.145);
    brim.scale.set(0.95, 1, 0.72);
    brim.rotation.x = 0.06;
    this.headPivot.add(brim);

    // --- Boxy Parcel Backpack & Mountable Active Parcel ---
    this.backpackPivot.position.set(0, 0.3, -0.24);
    this.torsoPivot.add(this.backpackPivot);

    // Backpack frame (rounded capsule-like box silhouette)
    const packBodyGeo = this.trackGeo(new THREE.BoxGeometry(0.4, 0.46, 0.24));
    const packBody = this.makeShadowMesh(packBodyGeo, matPack);
    packBody.position.set(0, 0.04, -0.08);
    this.backpackPivot.add(packBody);

    const packLidGeo = this.trackGeo(new THREE.BoxGeometry(0.42, 0.07, 0.26));
    const packLid = this.makeShadowMesh(packLidGeo, matCoral);
    packLid.position.set(0, 0.28, -0.08);
    this.backpackPivot.add(packLid);

    // Shoulder straps
    const strapGeo = this.trackGeo(new THREE.BoxGeometry(0.055, 0.44, 0.36));
    for (const side of [-1, 1]) {
      const strap = this.makeShadowMesh(strapGeo, matStrap);
      strap.position.set(side * 0.16, 0.05, 0.14);
      this.backpackPivot.add(strap);
    }

    // Active parcel mounted cleanly on top of backpack rack (toggled via visible, never unmounted)
    const parcelGeo = this.trackGeo(new THREE.BoxGeometry(0.38, 0.28, 0.3));
    const parcelBox = this.makeShadowMesh(parcelGeo, matParcel);
    this.parcelGroup.add(parcelBox);

    const tapeTopGeo = this.trackGeo(new THREE.BoxGeometry(0.39, 0.03, 0.08));
    const tapeTop = new THREE.Mesh(tapeTopGeo, matTape);
    tapeTop.position.set(0, 0.135, 0);
    this.parcelGroup.add(tapeTop);

    const labelGeo = this.trackGeo(new THREE.BoxGeometry(0.11, 0.08, 0.015));
    const label = new THREE.Mesh(labelGeo, matCoral);
    label.position.set(0.08, 0.03, -0.152);
    this.parcelGroup.add(label);

    this.parcelGroup.position.set(0, 0.46, -0.08);
    this.parcelGroup.visible = false;
    this.backpackPivot.add(this.parcelGroup);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private makeShadowMesh(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  setHasParcel(hasParcel: boolean): void {
    this.parcelGroup.visible = hasParcel;
  }

  getScarfAnchor(outPos: THREE.Vector3, outBackDir: THREE.Vector3): void {
    this.scarfAnchorNode.getWorldPosition(_worldPos);
    outPos.copy(_worldPos);
    this.torsoPivot.getWorldQuaternion(_worldQuat);
    outBackDir.set(0, 0, -1).applyQuaternion(_worldQuat).normalize();
  }

  update(dt: number, motion: CharacterMotionSnapshot): void {
    this.idleTime += dt;

    // Position & quaternion rotation of root group
    this.group.position.set(motion.x, motion.y, motion.z);
    _quat.setFromAxisAngle(_up, motion.yaw);
    this.group.quaternion.copy(_quat);

    // Crossfade animation state weights over ~0.18s (lambda ~ 10..12)
    const speedNorm = Math.min(1, motion.speed / Math.max(0.1, TUNING.walkSpeed));
    const runNorm = Math.max(
      0,
      Math.min(1, (motion.speed - TUNING.walkSpeed * 0.85) / Math.max(0.1, TUNING.runSpeed - TUNING.walkSpeed * 0.85)),
    );

    this.moveBlend = dampScalar(this.moveBlend, speedNorm, 11, dt);
    this.runBlend = dampScalar(this.runBlend, motion.running ? runNorm : 0, 10, dt);
    this.airBlend = dampScalar(this.airBlend, motion.grounded ? 0 : 1, 14, dt);

    // Jump stretch / landing squash
    if (motion.justJumped) {
      this.squashY = 1.18;
    } else if (motion.justLanded) {
      const impact = Math.min(1, motion.landImpactSpeed / 9);
      this.squashY = 1 - 0.18 * impact;
    }
    this.squashY = dampScalar(this.squashY, 1, 13, dt);
    const invXZ = 1 / Math.sqrt(Math.max(0.65, this.squashY));
    this.bodyRoot.scale.set(invXZ, this.squashY, invXZ);

    // Advance gait phase proportional to horizontal distance covered
    if (motion.grounded && motion.speed > 0.15) {
      const strideFreq = 2.6 + this.runBlend * 0.85;
      this.gaitPhase += motion.speed * strideFreq * dt;
    }

    const s = Math.sin(this.gaitPhase);
    const c = Math.cos(this.gaitPhase);
    const breath = Math.sin(this.idleTime * 2.3);

    // Legs swing
    const legAmp = (0.52 + this.runBlend * 0.34) * this.moveBlend * (1 - this.airBlend * 0.65);
    const airTuck = this.airBlend * 0.32;
    this.leftLegPivot.rotation.x = s * legAmp - airTuck;
    this.rightLegPivot.rotation.x = -s * legAmp + airTuck * 0.5;

    // Arms swing opposite to legs
    const armAmp = (0.44 + this.runBlend * 0.38) * this.moveBlend;
    this.leftArmPivot.rotation.x = -s * armAmp * (1 - this.airBlend * 0.5) - this.airBlend * 0.4;
    this.rightArmPivot.rotation.x = s * armAmp * (1 - this.airBlend * 0.5) - this.airBlend * 0.4;
    this.leftArmPivot.rotation.z = 0.08 + this.airBlend * 0.18;
    this.rightArmPivot.rotation.z = -0.08 - this.airBlend * 0.18;

    // Torso bob, breathing, forward lean & banking into turns
    const walkBob = Math.abs(c) * (0.045 + this.runBlend * 0.035) * this.moveBlend * (1 - this.airBlend);
    this.torsoPivot.position.y = 0.66 + walkBob + breath * 0.012 * (1 - this.moveBlend);

    const targetRoll = THREE.MathUtils.clamp(-motion.turningRate * TUNING.leanFactor * this.moveBlend, -0.26, 0.26);
    const targetPitch =
      (0.06 + this.runBlend * 0.14) * this.moveBlend + motion.stopSettle * 0.12 - this.airBlend * 0.08;
    this.leanRoll = dampScalar(this.leanRoll, targetRoll, 10, dt);
    this.leanPitch = dampScalar(this.leanPitch, targetPitch, 10, dt);

    this.torsoPivot.rotation.z = this.leanRoll;
    this.torsoPivot.rotation.x = this.leanPitch;
    this.torsoPivot.rotation.y = s * 0.07 * this.moveBlend;

    // Head looks softly into turn direction & stays steady
    const targetHeadYaw = THREE.MathUtils.clamp(motion.turningRate * 0.11, -0.35, 0.35);
    this.headLookYaw = dampScalar(this.headLookYaw, targetHeadYaw, 9, dt);
    this.headPivot.rotation.y = this.headLookYaw;
    this.headPivot.rotation.x = -this.leanPitch * 0.55 + breath * 0.015;

    // Lagged spring bob for backpack & mounted parcel
    const targetPackBob = -walkBob * 0.8 + (motion.grounded ? 0 : Math.min(0.07, -motion.vy * 0.01));
    const stiffness = 110;
    const damping = 12;
    const acc = (targetPackBob - this.backpackBob) * stiffness - this.backpackVel * damping;
    this.backpackVel += acc * dt;
    this.backpackBob += this.backpackVel * dt;
    this.backpackPivot.position.y = 0.3 + THREE.MathUtils.clamp(this.backpackBob, -0.06, 0.07);
    this.backpackPivot.rotation.x = -this.backpackVel * 0.18;

    // Contact shadow softens as player rises off ground
    const heightAboveGround = Math.max(0, motion.y - 0.16);
    const shadowScale = Math.max(0.55, 1 - heightAboveGround * 0.22);
    this.contactShadow.scale.set(shadowScale, 1, shadowScale);
    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.78 * shadowScale;
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.shadowTex.dispose();
  }
}
