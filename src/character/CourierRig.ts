import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TUNING } from '../config/tuning';
import { dampScalar } from '../game/rules';
import type { CourierGender } from '../game/types';
import {
  buildBraidedBunParts,
  buildCurvedHairLockGeo,
  buildGlideWingGeo,
  buildMagneticPackParts,
  buildOrganicScarfCowlGeo,
  buildSculptedBootParts,
  buildSculptedCoatGeo,
  buildSculptedHandGeo,
  buildSculptedHeadGeo,
  buildSkinnedLegGeo,
  buildSkinnedSleeveGeo,
  buildVisorCapParts,
} from './geometry';
import {
  createFemaleCoatTextures,
  createGlideWingTextures,
  createHeadTextures,
  createLegTextures,
  createMaleCoatTextures,
  createParcelPackTextures,
  createSleeveTextures,
  type TextureBundle,
} from './textures';
import { MechExoFrame } from './MechExoFrame';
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
  grad.addColorStop(0, 'rgba(32, 24, 20, 0.52)');
  grad.addColorStop(0.55, 'rgba(32, 24, 20, 0.2)');
  grad.addColorStop(1, 'rgba(32, 24, 20, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface GenderVisuals {
  hairGroup: THREE.Group;
  coatMesh: THREE.Mesh;
  leftSleeve: THREE.SkinnedMesh;
  rightSleeve: THREE.SkinnedMesh;
  leftLeg: THREE.SkinnedMesh;
  rightLeg: THREE.SkinnedMesh;
  extras: THREE.Object3D[];
  leftBun?: THREE.Group;
  rightBun?: THREE.Group;
}

/**
 * Studio-crafted 3D CourierRig faithful 1:1 to both official Diliveri 3D Model Sheets:
 * - Female (Nữ): Minimalist ivory 6-panel visor cap, swept white bangs & twin braided buns
 *   with coral ribbons, smooth dark face + contoured white lower mask + glowing golden eyes,
 *   flared sage-teal & ivory tunic coat, slim leather belt & crossbody satchel, smooth SkinnedMesh
 *   bell sleeves & shin-wrapped trousers, sculpted Grav-Ready boots, ivory Magnetic Parcel Pack,
 *   pleated coral starlight cowl & unfolding feathered Glide Wings.
 * - Male (Nam): Minimalist ivory 6-panel visor cap, windswept tapered white hair & layered nape,
 *   same expressive dark face + seamless contoured white mask + golden eyes, warm ivory parka
 *   with dusty-terracotta yoke & glowing golden diamond chest emblem, wide terracotta cuffs,
 *   relaxed cropped charcoal trousers exposing slim ankles, Grav-Ready boots, ivory Magnetic
 *   Parcel Pack, pleated coral starlight cowl & unfolding feathered Glide Wings.
 */
export class CourierRig implements CharacterRig {
  readonly group = new THREE.Group();

  // Articulated skeleton hierarchy (Bones power seamless SkinnedMesh arms & legs!)
  private bodyRoot = new THREE.Group();
  private pelvisPivot = new THREE.Group();
  private chestPivot = new THREE.Group();
  private headPivot = new THREE.Group();

  private leftShoulderBone = new THREE.Bone();
  private leftElbowBone = new THREE.Bone();
  private rightShoulderBone = new THREE.Bone();
  private rightElbowBone = new THREE.Bone();

  private leftHipBone = new THREE.Bone();
  private leftKneeBone = new THREE.Bone();
  private leftAnklePivot = new THREE.Group();

  private rightHipBone = new THREE.Bone();
  private rightKneeBone = new THREE.Bone();
  private rightAnklePivot = new THREE.Group();

  private satchelPivot = new THREE.Group();
  private backpackPivot = new THREE.Group();
  private parcelGroup = new THREE.Group();
  private parcelStackBoxes: THREE.Object3D[] = [];
  private leftWingPivot = new THREE.Group();
  private rightWingPivot = new THREE.Group();
  private glideWingMat!: THREE.MeshStandardMaterial;
  private scarfAnchorNode = new THREE.Object3D();
  private contactShadow: THREE.Mesh;
  private mechExo!: MechExoFrame;

  private femaleVisuals!: GenderVisuals;
  private maleVisuals!: GenderVisuals;
  private currentGender: CourierGender = 'female';

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];

  // Smooth procedural animation state
  private gaitPhase = 0;
  private idleTime = 0;
  private leftBootGlow = new THREE.Group();
  private rightBootGlow = new THREE.Group();
  private bootGlowMat!: THREE.MeshStandardMaterial;
  private bootHaloMat!: THREE.MeshBasicMaterial;
  private gravBlend = 0;
  private gravBrakeBlend = 0;
  private gravRailBlend = 0;
  private moveBlend = 0;
  private runBlend = 0;
  private airBlend = 0;
  private flightBlend = 0;
  private wingLagPitch = 0;
  private wingLagRoll = 0;
  private squashY = 1;
  private squashVel = 0;
  private leanRoll = 0;
  private leanPitch = 0;
  private headLookYaw = 0;
  private backpackBob = 0;
  private backpackVel = 0;
  private satchelSwing = 0;
  private satchelVel = 0;
  private bunBounce = 0;
  private bunVel = 0;

  constructor(initialGender: CourierGender = 'female') {
    this.group.name = 'CourierRig';
    this.currentGender = initialGender;

    // --- Track procedural PBR texture bundles ---
    const headTex = this.trackBundle(createHeadTextures());
    const fCoatTex = this.trackBundle(createFemaleCoatTextures());
    const mCoatTex = this.trackBundle(createMaleCoatTextures());
    const fSleeveTex = this.trackBundle(createSleeveTextures('female'));
    const mSleeveTex = this.trackBundle(createSleeveTextures('male'));
    const fLegTex = this.trackBundle(createLegTextures('female'));
    const mLegTex = this.trackBundle(createLegTextures('male'));
    const packTex = this.trackBundle(createParcelPackTextures());
    const wingTex = this.trackBundle(createGlideWingTextures());

    // --- Stylized soft matte vinyl/clay PBR materials (consistent surface response) ---
    const matHead = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: headTex.albedo,
        bumpMap: headTex.bump,
        bumpScale: 0.008,
        roughness: 0.68,
        metalness: 0.02,
      }),
    );
    const matEye = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffd98a',
        emissive: '#ff9e32',
        emissiveIntensity: 1.55,
        roughness: 0.16,
      }),
    );
    const matDarkSkin = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#33323a', roughness: 0.72, metalness: 0.02 }),
    );
    const matHair = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#f2ede4', roughness: 0.75, metalness: 0.01 }),
    );
    const matCap = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#efe7d9', roughness: 0.7, metalness: 0.02 }),
    );
    const matCoral = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#e16a4e',
        emissive: '#ff9658',
        emissiveIntensity: 0.14,
        roughness: 0.66,
        metalness: 0.02,
      }),
    );
    const matRibbon = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#dd6c52', roughness: 0.65, metalness: 0.02 }),
    );
    const matStarGold = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fff5cc',
        emissive: '#ffc464',
        emissiveIntensity: 1.9,
        roughness: 0.2,
      }),
    );
    const matGlove = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#3e3d44', roughness: 0.68, metalness: 0.04 }),
    );
    const matBootUpper = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#78685f', roughness: 0.62, metalness: 0.06 }),
    );
    const matBootSole = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#e8dbc2', roughness: 0.56, metalness: 0.05 }),
    );
    const matLeather = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#7b5f4a', roughness: 0.66, metalness: 0.06 }),
    );
    const matSatchel = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#a89079', roughness: 0.7, metalness: 0.04 }),
    );
    const matSatchelFlap = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#c4af97', roughness: 0.68, metalness: 0.04 }),
    );
    const matBeigeStrap = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#c9b8a1', roughness: 0.74, metalness: 0.03 }),
    );
    const matSteel = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#b4b1ac', roughness: 0.34, metalness: 0.58 }),
    );
    const matPackShell = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: packTex.albedo,
        bumpMap: packTex.bump,
        bumpScale: 0.008,
        roughness: 0.62,
        metalness: 0.04,
      }),
    );
    const matParcel = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#d7a674', roughness: 0.78, metalness: 0.02 }),
    );
    const matTape = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#f3ece0', roughness: 0.72, metalness: 0.01 }),
    );

    const matFemaleCoat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: fCoatTex.albedo,
        bumpMap: fCoatTex.bump,
        bumpScale: 0.012,
        roughness: 0.76,
        metalness: 0.02,
      }),
    );
    const matMaleCoat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: mCoatTex.albedo,
        bumpMap: mCoatTex.bump,
        bumpScale: 0.011,
        emissive: '#ffd278',
        emissiveMap: mCoatTex.emissive,
        emissiveIntensity: 1.9,
        roughness: 0.75,
        metalness: 0.02,
      }),
    );
    const matFemaleSleeve = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: fSleeveTex.albedo,
        bumpMap: fSleeveTex.bump,
        bumpScale: 0.009,
        roughness: 0.75,
        metalness: 0.02,
      }),
    );
    const matMaleSleeve = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: mSleeveTex.albedo,
        bumpMap: mSleeveTex.bump,
        bumpScale: 0.009,
        roughness: 0.75,
        metalness: 0.02,
      }),
    );
    const matFemaleLeg = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: fLegTex.albedo,
        bumpMap: fLegTex.bump,
        bumpScale: 0.014,
        roughness: 0.8,
        metalness: 0.02,
      }),
    );
    const matMaleLeg = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: mLegTex.albedo,
        bumpMap: mLegTex.bump,
        bumpScale: 0.01,
        roughness: 0.8,
        metalness: 0.02,
      }),
    );
    const matGlideWing = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: wingTex.albedo,
        emissive: '#ffb862',
        emissiveMap: wingTex.emissive,
        emissiveIntensity: 1.22,
        transparent: true,
        alphaTest: 0.22,
        roughness: 0.44,
        metalness: 0.02,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    this.glideWingMat = matGlideWing;

    // --- Soft grounded contact shadow directly under boots ---
    const shadowTex = makeContactShadowTexture();
    this.textures.push(shadowTex);
    const shadowGeo = this.trackGeo(new THREE.CircleGeometry(0.56, 24));
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.82,
      }),
    );
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.position.y = 0.016;
    this.group.add(this.contactShadow);

    this.group.add(this.bodyRoot);

    // =========================================================================
    // SKELETON ROOT HIERARCHY (exact proportions matching both 3D Model Sheets)
    // Ground is y = 0; boot soles touch y = 0 cleanly!
    // =========================================================================
    this.pelvisPivot.position.set(0, 0.755, 0);
    this.bodyRoot.add(this.pelvisPivot);

    this.chestPivot.position.set(0, 0.13, 0);
    this.pelvisPivot.add(this.chestPivot);

    this.headPivot.position.set(0, 0.425, 0.008);
    this.chestPivot.add(this.headPivot);

    // Arm Bones (2-bone SkinnedMesh per arm for seamless elbow bend!)
    this.leftShoulderBone.position.set(-0.228, 0.315, 0);
    this.leftElbowBone.position.set(0, -0.22, 0);
    this.leftShoulderBone.add(this.leftElbowBone);
    this.chestPivot.add(this.leftShoulderBone);

    this.rightShoulderBone.position.set(0.228, 0.315, 0);
    this.rightElbowBone.position.set(0, -0.22, 0);
    this.rightShoulderBone.add(this.rightElbowBone);
    this.chestPivot.add(this.rightShoulderBone);

    const leftArmSkel = new THREE.Skeleton([this.leftShoulderBone, this.leftElbowBone]);
    const rightArmSkel = new THREE.Skeleton([this.rightShoulderBone, this.rightElbowBone]);

    // Leg Bones (2-bone SkinnedMesh per leg for seamless knee bend!)
    this.leftHipBone.position.set(-0.118, 0, 0);
    this.leftKneeBone.position.set(0, -0.34, 0);
    this.leftHipBone.add(this.leftKneeBone);
    this.pelvisPivot.add(this.leftHipBone);

    this.rightHipBone.position.set(0.118, 0, 0);
    this.rightKneeBone.position.set(0, -0.34, 0);
    this.rightHipBone.add(this.rightKneeBone);
    this.pelvisPivot.add(this.rightHipBone);

    const leftLegSkel = new THREE.Skeleton([this.leftHipBone, this.leftKneeBone]);
    const rightLegSkel = new THREE.Skeleton([this.rightHipBone, this.rightKneeBone]);

    // Ankle pivots attached directly to knee bones -> Grav-Ready Boots stay locked to legs!
    this.leftAnklePivot.position.set(0, -0.298, 0);
    this.leftKneeBone.add(this.leftAnklePivot);

    this.rightAnklePivot.position.set(0, -0.298, 0);
    this.rightKneeBone.add(this.rightAnklePivot);

    // =========================================================================
    // SHARED SCULPTED HEAD CORE + GLOWING EYES + MINIMALIST 6-PANEL VISOR CAP
    // =========================================================================
    const headGeo = this.trackGeo(buildSculptedHeadGeo());
    const headMesh = this.makeMesh(headGeo, matHead);
    this.headPivot.add(headMesh);

    // Smooth matte neck connecting head into scarf cowl
    const neckGeo = this.trackGeo(new THREE.CylinderGeometry(0.068, 0.08, 0.12, 16));
    const neckMesh = this.makeMesh(neckGeo, matDarkSkin);
    neckMesh.position.set(0, 0.018, 0);
    this.headPivot.add(neckMesh);

    // Two expressive glowing amber-gold oval eyes (flush & unobstructed on dark upper face!)
    const eyeGeo = this.trackGeo(new THREE.SphereGeometry(0.025, 16, 12));
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, matEye);
      eye.position.set(side * 0.064, 0.246, 0.178);
      eye.rotation.y = side * 0.28;
      eye.rotation.z = side * 0.05;
      eye.scale.set(0.82, 1.08, 0.36);
      this.headPivot.add(eye);
    }

    // Minimalist Ivory 6-Panel Visor Cap hugging the brow cleanly (shared across BOTH 3D Model Sheets!)
    const capParts = buildVisorCapParts();
    const capGroup = new THREE.Group();
    capGroup.position.set(0, 0.278, -0.006);
    capGroup.rotation.x = -0.07;
    capGroup.add(
      this.makeMesh(this.trackGeo(capParts.crown), matCap),
      this.makeMesh(this.trackGeo(capParts.brim), matCap),
      this.makeMesh(this.trackGeo(capParts.button), matCap),
    );
    this.bakeStaticGroup(capGroup);
    this.headPivot.add(capGroup);

    // =========================================================================
    // SHARED SCULPTED GLOVED HANDS & GRAV-READY BOOTS
    // =========================================================================
    const attachHand = (elbowBone: THREE.Bone, side: -1 | 1) => {
      const handGroup = new THREE.Group();
      handGroup.position.set(0, -0.205, 0.008);
      const { palm, thumb } = buildSculptedHandGeo(side);
      handGroup.add(
        this.makeMesh(this.trackGeo(palm), matGlove),
        this.makeMesh(this.trackGeo(thumb), matGlove),
      );
      this.bakeStaticGroup(handGroup);
      elbowBone.add(handGroup);
    };
    attachHand(this.leftElbowBone, -1);
    attachHand(this.rightElbowBone, 1);

    const bootParts = buildSculptedBootParts();
    this.trackGeo(bootParts.upper);
    this.trackGeo(bootParts.sole);

    // Warm sunset-gold soft glow rings + air-cushion halo under each boot sole (tier_4_gravboots)
    this.bootGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffd070',
        emissive: '#ff962e',
        emissiveIntensity: 1.85,
        roughness: 0.3,
        metalness: 0.05,
        transparent: true,
        opacity: 0.96,
      }),
    );
    this.bootHaloMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#ffb44a',
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    const glowRingGeo = this.trackGeo(new THREE.TorusGeometry(0.135, 0.02, 10, 22));
    glowRingGeo.rotateX(Math.PI / 2);
    const glowHaloGeo = this.trackGeo(new THREE.CircleGeometry(0.155, 18));
    glowHaloGeo.rotateX(-Math.PI / 2);

    const attachBoot = (anklePivot: THREE.Group, glowGroup: THREE.Group) => {
      const bootGroup = new THREE.Group();
      bootGroup.add(
        this.makeMesh(bootParts.upper, matBootUpper),
        this.makeMesh(bootParts.sole, matBootSole),
      );
      const ringMesh = new THREE.Mesh(glowRingGeo, this.bootGlowMat);
      ringMesh.position.set(0, -0.132, 0.032);
      const haloMesh = new THREE.Mesh(glowHaloGeo, this.bootHaloMat);
      haloMesh.position.set(0, -0.138, 0.032);
      glowGroup.add(ringMesh, haloMesh);
      glowGroup.visible = false;
      bootGroup.add(glowGroup);
      anklePivot.add(bootGroup);
    };
    attachBoot(this.leftAnklePivot, this.leftBootGlow);
    attachBoot(this.rightAnklePivot, this.rightBootGlow);

    // =========================================================================
    // SHARED ORGANIC PLEATED CORAL SCARF COWL + GLOWING STARS + GLIDE WINGS
    // =========================================================================
    const cowlGeo = this.trackGeo(buildOrganicScarfCowlGeo());
    const cowlMesh = this.makeMesh(cowlGeo, matCoral);
    cowlMesh.position.set(0, 0.408, 0.006);
    this.chestPivot.add(cowlMesh);

    // Subtle glowing gold starlight diamonds inlaid along the diagonal front scarf fold (exact match to both sheets!)
    const starGeo = this.trackGeo(new THREE.OctahedronGeometry(0.014, 0));
    const cowlStarGroup = new THREE.Group();
    const starOffsets: Array<[number, number, number, number]> = [
      [-0.125, 0.422, 0.186, 0.85],
      [-0.05, 0.394, 0.23, 1.15],
      [0.032, 0.378, 0.235, 1.05],
      [0.112, 0.398, 0.202, 0.85],
    ];
    for (const [sx, sy, sz, sc] of starOffsets) {
      const star = new THREE.Mesh(starGeo, matStarGold);
      star.position.set(sx, sy, sz);
      star.scale.set(0.75 * sc, 1.25 * sc, 0.55 * sc);
      cowlStarGroup.add(star);
    }
    this.bakeStaticGroup(cowlStarGroup);
    this.chestPivot.add(cowlStarGroup);

    // Scarf ribbon anchor behind right collar edge, clear of backpack shell & wings
    this.scarfAnchorNode.position.set(-0.125, 0.405, -0.215);
    this.chestPivot.add(this.scarfAnchorNode);

    // Unfolding Starlight Glide Wings emerging smoothly from shoulder cowl (z = -0.135)
    const leftWingGeo = this.trackGeo(buildGlideWingGeo(-1));
    const rightWingGeo = this.trackGeo(buildGlideWingGeo(1));
    const leftWingMesh = new THREE.Mesh(leftWingGeo, matGlideWing);
    const rightWingMesh = new THREE.Mesh(rightWingGeo, matGlideWing);
    leftWingMesh.frustumCulled = false;
    rightWingMesh.frustumCulled = false;

    this.leftWingPivot.position.set(-0.085, 0.365, -0.135);
    this.rightWingPivot.position.set(0.085, 0.365, -0.135);
    this.leftWingPivot.add(leftWingMesh);
    this.rightWingPivot.add(rightWingMesh);
    this.leftWingPivot.visible = false;
    this.rightWingPivot.visible = false;
    this.chestPivot.add(this.leftWingPivot, this.rightWingPivot);

    // =========================================================================
    // SHARED IVORY MAGNETIC PARCEL PACK (identical on BOTH Back Views!) + PARCEL
    // =========================================================================
    this.backpackPivot.position.set(0, 0.145, -0.195);
    this.chestPivot.add(this.backpackPivot);

    const packParts = buildMagneticPackParts();
    const packGroup = new THREE.Group();
    const packShell = this.makeMesh(this.trackGeo(packParts.shell), matPackShell);
    packShell.position.set(0, 0, -0.055);
    packGroup.add(packShell);

    const strapGeo = this.trackGeo(packParts.straps);
    for (const sx of [-0.092, 0.092]) {
      const s = this.makeMesh(strapGeo, matBeigeStrap);
      s.position.set(sx, 0, -0.055);
      packGroup.add(s);
    }
    const packClasp = this.makeMesh(this.trackGeo(packParts.clasp), matSteel);
    packClasp.position.set(0, 0.03, -0.148);
    packGroup.add(packClasp);

    // Top shoulder pack harness loops wrapping over back shoulders
    const backLoopGeo = this.trackGeo(new RoundedBoxGeometry(0.044, 0.24, 0.032, 2, 0.008));
    for (const sx of [-0.105, 0.105]) {
      const loop = this.makeMesh(backLoopGeo, matBeigeStrap);
      loop.position.set(sx, 0.16, 0.03);
      loop.rotation.x = 0.42;
      packGroup.add(loop);
    }
    this.bakeStaticGroup(packGroup);
    this.backpackPivot.add(packGroup);

    // Active carried cardboard parcel stack snapped magnetically onto the back of the Magnetic Parcel Pack (1–4 parcels)
    const parcelBoxGeo = this.trackGeo(new RoundedBoxGeometry(0.3, 0.2, 0.21, 2, 0.018));
    const baseBox = this.makeMesh(parcelBoxGeo, matParcel);
    this.parcelGroup.add(baseBox);

    const tapeGeo = this.trackGeo(new RoundedBoxGeometry(0.31, 0.02, 0.062, 1, 0.005));
    const tape = new THREE.Mesh(tapeGeo, matTape);
    tape.position.set(0, 0.098, 0);
    this.parcelGroup.add(tape);

    const tagGeo = this.trackGeo(new RoundedBoxGeometry(0.095, 0.064, 0.012, 1, 0.004));
    const tag = new THREE.Mesh(tagGeo, matCoral);
    tag.position.set(0.055, 0.01, -0.108);
    this.parcelGroup.add(tag);

    // Extra stacked boxes toggled visible cleanly for 2..4 multi-order runs (zero mount/unmount)
    const midBoxGeo = this.trackGeo(new RoundedBoxGeometry(0.24, 0.155, 0.18, 2, 0.016));
    const midBox = this.makeMesh(midBoxGeo, matParcel);
    midBox.position.set(0.014, 0.168, -0.008);
    midBox.rotation.y = 0.09;
    midBox.visible = false;
    this.parcelGroup.add(midBox);

    const topBoxGeo = this.trackGeo(new RoundedBoxGeometry(0.19, 0.13, 0.155, 2, 0.014));
    const topBox = this.makeMesh(topBoxGeo, matSatchelFlap);
    topBox.position.set(-0.018, 0.3, -0.014);
    topBox.rotation.y = -0.13;
    topBox.visible = false;
    this.parcelGroup.add(topBox);

    this.parcelStackBoxes = [baseBox, midBox, topBox];

    // Mounted neatly on the outer rear face of the ivory pack (clear of coral scarf cowl, hair buns & cap)
    this.parcelGroup.position.set(0, 0.02, -0.215);
    this.parcelGroup.visible = false;
    this.backpackPivot.add(this.parcelGroup);

    // =========================================================================
    // BUILD FEMALE (NỮ) VARIANT — Faithful 1:1 to Female 3D Model Sheet (Image 2)
    // =========================================================================
    this.group.updateMatrixWorld(true);

    const fHairGroup = this.buildFemaleHair(matHair, matRibbon);
    this.headPivot.add(fHairGroup.group);

    const fCoatGeo = this.trackGeo(buildSculptedCoatGeo('female'));
    const fCoatMesh = this.makeMesh(fCoatGeo, matFemaleCoat);
    this.chestPivot.add(fCoatMesh);

    // Seamless SkinnedMesh Sleeves (zero elbow gap!)
    const fLeftSleeve = this.makeSkinnedLimb(
      buildSkinnedSleeveGeo('female', 0, 1),
      matFemaleSleeve,
      leftArmSkel,
      this.leftShoulderBone.position,
      this.chestPivot,
    );
    const fRightSleeve = this.makeSkinnedLimb(
      buildSkinnedSleeveGeo('female', 0, 1),
      matFemaleSleeve,
      rightArmSkel,
      this.rightShoulderBone.position,
      this.chestPivot,
    );

    // Seamless SkinnedMesh Trouser Legs with sculpted shin-wrap shading!
    const fLeftLeg = this.makeSkinnedLimb(
      buildSkinnedLegGeo('female', 0, 1),
      matFemaleLeg,
      leftLegSkel,
      this.leftHipBone.position,
      this.pelvisPivot,
    );
    const fRightLeg = this.makeSkinnedLimb(
      buildSkinnedLegGeo('female', 0, 1),
      matFemaleLeg,
      rightLegSkel,
      this.rightHipBone.position,
      this.pelvisPivot,
    );

    // Female signature Crossbody Messenger Satchel + flush curved strap (Image 2!)
    const fStrapGroup = this.buildFemaleSatchelStrap(matLeather, matSteel);
    this.chestPivot.add(fStrapGroup);

    this.satchelPivot.position.set(-0.262, -0.04, 0.03);
    this.pelvisPivot.add(this.satchelPivot);
    const satchelBodyGroup = this.buildFemaleSatchelBag(matSatchel, matSatchelFlap, matSteel);
    this.satchelPivot.add(satchelBodyGroup);

    this.femaleVisuals = {
      hairGroup: fHairGroup.group,
      coatMesh: fCoatMesh,
      leftSleeve: fLeftSleeve,
      rightSleeve: fRightSleeve,
      leftLeg: fLeftLeg,
      rightLeg: fRightLeg,
      extras: [fStrapGroup, this.satchelPivot],
      leftBun: fHairGroup.leftBun,
      rightBun: fHairGroup.rightBun,
    };

    // =========================================================================
    // BUILD MALE (NAM) VARIANT — Faithful 1:1 to Male 3D Model Sheet (Image 4)
    // =========================================================================
    const mHairGroup = this.buildMaleHair(matHair);
    this.headPivot.add(mHairGroup);

    const mCoatGeo = this.trackGeo(buildSculptedCoatGeo('male'));
    const mCoatMesh = this.makeMesh(mCoatGeo, matMaleCoat);
    this.chestPivot.add(mCoatMesh);

    const mLeftSleeve = this.makeSkinnedLimb(
      buildSkinnedSleeveGeo('male', 0, 1),
      matMaleSleeve,
      leftArmSkel,
      this.leftShoulderBone.position,
      this.chestPivot,
    );
    const mRightSleeve = this.makeSkinnedLimb(
      buildSkinnedSleeveGeo('male', 0, 1),
      matMaleSleeve,
      rightArmSkel,
      this.rightShoulderBone.position,
      this.chestPivot,
    );

    const mLeftLeg = this.makeSkinnedLimb(
      buildSkinnedLegGeo('male', 0, 1),
      matMaleLeg,
      leftLegSkel,
      this.leftHipBone.position,
      this.pelvisPivot,
    );
    const mRightLeg = this.makeSkinnedLimb(
      buildSkinnedLegGeo('male', 0, 1),
      matMaleLeg,
      rightLegSkel,
      this.rightHipBone.position,
      this.pelvisPivot,
    );

    this.maleVisuals = {
      hairGroup: mHairGroup,
      coatMesh: mCoatMesh,
      leftSleeve: mLeftSleeve,
      rightSleeve: mRightSleeve,
      leftLeg: mLeftLeg,
      rightLeg: mRightLeg,
      extras: [],
    };

    this.mechExo = new MechExoFrame({
      chestPivot: this.chestPivot,
      pelvisPivot: this.pelvisPivot,
      leftShoulderBone: this.leftShoulderBone,
      leftElbowBone: this.leftElbowBone,
      rightShoulderBone: this.rightShoulderBone,
      rightElbowBone: this.rightElbowBone,
      leftHipBone: this.leftHipBone,
      leftKneeBone: this.leftKneeBone,
      leftAnklePivot: this.leftAnklePivot,
      rightHipBone: this.rightHipBone,
      rightKneeBone: this.rightKneeBone,
      rightAnklePivot: this.rightAnklePivot,
    });

    this.applyGenderVisibility();
  }

  private buildFemaleHair(
    matHair: THREE.Material,
    matRibbon: THREE.Material,
  ): { group: THREE.Group; leftBun: THREE.Group; rightBun: THREE.Group } {
    const group = new THREE.Group();

    // Smooth white back-hair cap hugging the back of the skull (leaving dark front face clean!)
    const backShellGeo = this.trackGeo(
      new THREE.SphereGeometry(0.203, 24, 18, Math.PI * 0.94, Math.PI * 1.12, Math.PI * 0.14, Math.PI * 0.68),
    );
    const backShell = this.makeMesh(backShellGeo, matHair);
    backShell.position.set(0, 0.22, -0.008);
    group.add(backShell);

    // Swept sculpted organic side cheek locks curving gracefully along temples & jawline (Image 2!)
    const sideLockGeo = this.trackGeo(buildCurvedHairLockGeo(0.22, 0.062, 0.04, 0.038, 0.0));
    for (const side of [-1, 1]) {
      const lock = this.makeMesh(sideLockGeo, matHair);
      lock.position.set(side * 0.168, 0.302, 0.088);
      lock.rotation.set(0.08, side * 0.36, -side * 0.12);
      group.add(lock);
    }

    // Crisp, sleek swept forehead bangs parted gracefully above brow (100% clear of eyes!)
    const bangLeftGeo = this.trackGeo(buildCurvedHairLockGeo(0.095, 0.072, 0.032, 0.022, -0.034));
    const bangLeft = this.makeMesh(bangLeftGeo, matHair);
    bangLeft.position.set(-0.072, 0.322, 0.166);
    bangLeft.rotation.set(-0.16, -0.34, -0.44);
    group.add(bangLeft);

    const bangRightGeo = this.trackGeo(buildCurvedHairLockGeo(0.092, 0.072, 0.032, 0.022, 0.034));
    const bangRight = this.makeMesh(bangRightGeo, matHair);
    bangRight.position.set(0.072, 0.322, 0.166);
    bangRight.rotation.set(-0.16, 0.34, 0.44);
    group.add(bangRight);

    const bangCenterGeo = this.trackGeo(buildCurvedHairLockGeo(0.062, 0.056, 0.028, 0.016, 0.022));
    const bangCenter = this.makeMesh(bangCenterGeo, matHair);
    bangCenter.position.set(0.01, 0.326, 0.18);
    bangCenter.rotation.set(-0.18, 0.08, 0.24);
    group.add(bangCenter);

    // Bake static head hair into 1 clean mesh before attaching animated twin braided buns
    this.bakeStaticGroup(group);

    // Twin sculpted twisted braided white buns with neat coral ribbon bows!
    const bunParts = buildBraidedBunParts();
    this.trackGeo(bunParts.hairBun);
    this.trackGeo(bunParts.ribbonBow);
    const bunCoreGeo = this.trackGeo(new THREE.SphereGeometry(0.056, 14, 12));
    const bowLoopGeo = this.trackGeo(new THREE.SphereGeometry(0.022, 10, 8));
    const bowTailGeo = this.trackGeo(buildCurvedHairLockGeo(0.075, 0.026, 0.014, 0.015, 0));

    const makeBun = (side: -1 | 1) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.205, 0.228, -0.058);

      const core = this.makeMesh(bunCoreGeo, matHair);
      core.position.set(side * 0.042, -0.005, -0.012);
      pivot.add(core);

      const braid = this.makeMesh(bunParts.hairBun, matHair);
      braid.position.set(side * 0.048, -0.005, -0.012);
      braid.scale.set(0.92, 0.96, 0.96);
      pivot.add(braid);

      const band = this.makeMesh(bunParts.ribbonBow, matRibbon);
      band.position.set(side * 0.004, 0, -0.004);
      pivot.add(band);

      // Cute coral twin ribbon loops & trailing tails sitting neatly atop/behind each bun (Image 2 Back View!)
      for (const s of [-1, 1]) {
        const loop = this.makeMesh(bowLoopGeo, matRibbon);
        loop.position.set(side * 0.006, 0.052, -0.022 + s * 0.024);
        loop.scale.set(0.75, 0.65, 1.35);
        loop.rotation.x = s * 0.35;
        pivot.add(loop);

        const tail = this.makeMesh(bowTailGeo, matRibbon);
        tail.position.set(side * 0.005, 0.036, -0.024 + s * 0.016);
        tail.rotation.set(-0.28, 0, side * 0.22 + s * 0.14);
        pivot.add(tail);
      }

      this.bakeStaticGroup(pivot);
      group.add(pivot);
      return pivot;
    };

    const leftBun = makeBun(-1);
    const rightBun = makeBun(1);

    return { group, leftBun, rightBun };
  }

  private buildMaleHair(matHair: THREE.Material): THREE.Group {
    const group = new THREE.Group();

    // Smooth white back-hair shell tucked neatly beneath the ivory visor cap
    const backShellGeo = this.trackGeo(
      new THREE.SphereGeometry(0.203, 24, 18, Math.PI * 0.94, Math.PI * 1.12, Math.PI * 0.16, Math.PI * 0.6),
    );
    const backShell = this.makeMesh(backShellGeo, matHair);
    backShell.position.set(0, 0.222, -0.008);
    group.add(backShell);

    // Sculpted windswept tapered bangs peeking cleanly from under visor brim (Image 4 Front View!)
    const bangSpecs: Array<[number, number, number, number, number, number, number, number, number]> = [
      // [x, y, z, rx, ry, rz, len, width, curveSide]
      [-0.142, 0.306, 0.126, 0.08, -0.56, -0.26, 0.145, 0.054, -0.018],
      [-0.075, 0.322, 0.166, -0.12, -0.3, -0.36, 0.1, 0.056, -0.025],
      [-0.005, 0.326, 0.182, -0.16, 0.04, 0.24, 0.086, 0.058, 0.026],
      [0.068, 0.322, 0.168, -0.12, 0.32, 0.42, 0.102, 0.056, 0.028],
      [0.142, 0.306, 0.126, 0.08, 0.56, 0.26, 0.145, 0.054, 0.018],
      // Swept temple sideburn locks framing the outer edge of the white mask
      [-0.174, 0.278, 0.054, 0.12, -0.92, -0.14, 0.165, 0.052, 0],
      [0.174, 0.278, 0.054, 0.12, 0.92, 0.14, 0.165, 0.052, 0],
    ];
    for (const [x, y, z, rx, ry, rz, len, wid, cSide] of bangSpecs) {
      const geo = this.trackGeo(buildCurvedHairLockGeo(len, wid, 0.032, 0.024, cSide));
      const lock = this.makeMesh(geo, matHair);
      lock.position.set(x, y, z);
      lock.rotation.set(rx, ry, rz);
      group.add(lock);
    }

    // Layered tapered nape hair locks peeking cleanly below back of cap (exact match to Image 4 Back View!)
    const napeSpecs: Array<[number, number, number, number, number]> = [
      [-0.125, 0.24, -0.155, 0.18, -0.24],
      [-0.065, 0.232, -0.182, 0.24, -0.12],
      [0.0, 0.228, -0.19, 0.26, 0.0],
      [0.065, 0.232, -0.182, 0.24, 0.12],
      [0.125, 0.24, -0.155, 0.18, 0.24],
    ];
    for (const [x, y, z, rx, rz] of napeSpecs) {
      const geo = this.trackGeo(buildCurvedHairLockGeo(0.14, 0.066, 0.038, -0.025, 0));
      const tuft = this.makeMesh(geo, matHair);
      tuft.position.set(x, y, z);
      tuft.rotation.set(rx, Math.PI, rz);
      group.add(tuft);
    }

    this.bakeStaticGroup(group);
    return group;
  }

  private buildFemaleSatchelStrap(
    matLeather: THREE.Material,
    matSteel: THREE.Material,
  ): THREE.Group {
    const strapGroup = new THREE.Group();
    // Flush body-hugging crossbody leather strap curving cleanly across Female coat (no floating gaps!)
    const pts = [
      new THREE.Vector3(0.155, 0.355, 0.115),
      new THREE.Vector3(0.065, 0.225, 0.186),
      new THREE.Vector3(-0.065, 0.095, 0.184),
      new THREE.Vector3(-0.185, -0.025, 0.128),
      new THREE.Vector3(-0.245, -0.11, 0.03),
      new THREE.Vector3(-0.19, -0.01, -0.135),
      new THREE.Vector3(-0.04, 0.145, -0.185),
      new THREE.Vector3(0.12, 0.31, -0.135),
      new THREE.Vector3(0.155, 0.355, -0.04),
    ];
    const curve = new THREE.CatmullRomCurve3(pts, true);
    const tubeGeo = this.trackGeo(new THREE.TubeGeometry(curve, 36, 0.018, 6, true));
    // Flatten slightly along normals visually by subtle scaling for crisp flat strap profile
    const strapMesh = this.makeMesh(tubeGeo, matLeather);
    strapGroup.add(strapMesh);

    const buckleGeo = this.trackGeo(new RoundedBoxGeometry(0.046, 0.054, 0.022, 2, 0.006));
    const buckle = this.makeMesh(buckleGeo, matSteel);
    buckle.position.set(0.072, 0.238, 0.194);
    buckle.rotation.set(-0.08, 0.28, -0.62);
    strapGroup.add(buckle);

    return strapGroup;
  }

  private buildFemaleSatchelBag(
    matBody: THREE.Material,
    matFlap: THREE.Material,
    matSteel: THREE.Material,
  ): THREE.Group {
    const bag = new THREE.Group();
    const bodyGeo = this.trackGeo(new RoundedBoxGeometry(0.1, 0.195, 0.205, 4, 0.026));
    const body = this.makeMesh(bodyGeo, matBody);
    body.position.set(-0.015, -0.105, 0);
    body.rotation.z = -0.14;
    bag.add(body);

    const flapGeo = this.trackGeo(new RoundedBoxGeometry(0.112, 0.105, 0.214, 4, 0.024));
    const flap = this.makeMesh(flapGeo, matFlap);
    flap.position.set(-0.024, -0.06, 0);
    flap.rotation.z = -0.14;
    bag.add(flap);

    const claspGeo = this.trackGeo(new RoundedBoxGeometry(0.024, 0.044, 0.034, 2, 0.005));
    const clasp = this.makeMesh(claspGeo, matSteel);
    clasp.position.set(-0.078, -0.11, 0);
    clasp.rotation.z = -0.14;
    bag.add(clasp);

    return bag;
  }

  private makeSkinnedLimb(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    skeleton: THREE.Skeleton,
    restPos: THREE.Vector3,
    parent: THREE.Object3D,
  ): THREE.SkinnedMesh {
    this.trackGeo(geo);
    const mesh = new THREE.SkinnedMesh(geo, mat);
    mesh.position.copy(restPos);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    parent.add(mesh);
    mesh.updateMatrixWorld(true);
    mesh.bind(skeleton);
    return mesh;
  }

  private bakeStaticGroup(group: THREE.Group): void {
    const byMat = new Map<THREE.Material, THREE.Mesh[]>();
    for (const child of group.children) {
      if (child instanceof THREE.Mesh && !Array.isArray(child.material)) {
        const list = byMat.get(child.material) ?? [];
        list.push(child);
        byMat.set(child.material, list);
      }
    }

    for (const [mat, meshes] of byMat.entries()) {
      if (meshes.length <= 1) continue;
      const parts: THREE.BufferGeometry[] = [];
      for (const m of meshes) {
        m.updateMatrix();
        const cloned = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        cloned.applyMatrix4(m.matrix);
        for (const key of Object.keys(cloned.attributes)) {
          if (key !== 'position' && key !== 'normal') {
            cloned.deleteAttribute(key);
          }
        }
        if (!cloned.getAttribute('normal')) {
          cloned.computeVertexNormals();
        }
        parts.push(cloned);
        group.remove(m);
      }
      const merged = mergeGeometries(parts, false);
      for (const p of parts) p.dispose();
      if (merged) {
        this.trackGeo(merged);
        group.add(this.makeMesh(merged, mat));
      }
    }
  }

  private toggleVisualSet(v: GenderVisuals, visible: boolean): void {
    v.hairGroup.visible = visible;
    v.coatMesh.visible = visible;
    v.leftSleeve.visible = visible;
    v.rightSleeve.visible = visible;
    v.leftLeg.visible = visible;
    v.rightLeg.visible = visible;
    for (const ex of v.extras) ex.visible = visible;
  }

  private applyGenderVisibility(): void {
    const isFemale = this.currentGender === 'female';
    this.toggleVisualSet(this.femaleVisuals, isFemale);
    this.toggleVisualSet(this.maleVisuals, !isFemale);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private trackBundle(bundle: TextureBundle): TextureBundle {
    this.textures.push(bundle.albedo);
    if (bundle.bump) this.textures.push(bundle.bump);
    if (bundle.emissive) this.textures.push(bundle.emissive);
    return bundle;
  }

  private makeMesh(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  setGender(gender: CourierGender): void {
    if (this.currentGender === gender) return;
    this.currentGender = gender;
    this.applyGenderVisibility();
  }

  setHasParcel(hasParcel: boolean): void {
    this.parcelGroup.visible = hasParcel;
  }

  setParcelCount(count: number): void {
    this.parcelGroup.visible = count > 0;
    if (this.parcelStackBoxes.length >= 3) {
      this.parcelStackBoxes[0].visible = count >= 1;
      this.parcelStackBoxes[1].visible = count >= 2;
      this.parcelStackBoxes[2].visible = count >= 3;
    }
  }

  getScarfAnchor(outPos: THREE.Vector3, outBackDir: THREE.Vector3): void {
    this.scarfAnchorNode.getWorldPosition(_worldPos);
    outPos.copy(_worldPos);
    this.chestPivot.getWorldQuaternion(_worldQuat);
    // Natural rear-right shoulder drape clear of the white parcel pack
    outBackDir.set(-0.28, -0.16, -0.946).applyQuaternion(_worldQuat).normalize();
  }

  getMechNozzles(
    outLeft: THREE.Vector3,
    outRight: THREE.Vector3,
    outBackDir: THREE.Vector3,
  ): void {
    this.mechExo.getNozzleWorldPositions(outLeft, outRight, outBackDir);
  }

  update(dt: number, motion: CharacterMotionSnapshot): void {
    this.idleTime += dt;

    this.group.position.set(motion.x, motion.y, motion.z);
    _quat.setFromAxisAngle(_up, motion.yaw);
    this.group.quaternion.copy(_quat);

    // Smooth animation state crossfading (~0.18s)
    const speedNorm = Math.min(1, motion.speed / Math.max(0.1, TUNING.walkSpeed));
    const runNorm = Math.max(
      0,
      Math.min(
        1,
        (motion.speed - TUNING.walkSpeed * 0.85) /
          Math.max(0.1, TUNING.runSpeed - TUNING.walkSpeed * 0.85),
      ),
    );

    this.moveBlend = dampScalar(this.moveBlend, speedNorm, 11, dt);
    this.runBlend = dampScalar(this.runBlend, motion.running ? runNorm : 0, 10, dt);
    this.airBlend = dampScalar(this.airBlend, motion.grounded ? 0 : 1, 13, dt);
    this.flightBlend = dampScalar(this.flightBlend, motion.isFlying ? 1 : 0, 10, dt);
    this.gravBlend = dampScalar(this.gravBlend, motion.gravActive ? 1 : 0, 10.5, dt);
    this.gravBrakeBlend = dampScalar(
      this.gravBrakeBlend,
      motion.gravActive && motion.gravBraking ? 1 : 0,
      12,
      dt,
    );
    this.gravRailBlend = dampScalar(
      this.gravRailBlend,
      motion.gravActive && motion.gravOnRail ? 1 : 0,
      14,
      dt,
    );

    const gravMom = motion.gravMomentum ?? 0;
    const gravKick = motion.gravKickPulse ?? 0;
    const gravCarve = motion.gravCarveAngle ?? 0;
    const gravSlope = motion.gravSlopePitch ?? 0;
    const gravPhase = motion.gravStridePhase ?? 0;
    const gravSide = motion.gravStrideSide ?? 1;
    const gravWall = motion.gravWallRideSide ?? 0;
    const gBlend = this.gravBlend * (1 - Math.max(0, Math.min(1, motion.mountBlend))) * (1 - this.flightBlend);

    // 2nd-order damped spring jump stretch & landing squash + smooth hover air-cushion lift
    if (motion.justJumped) {
      this.squashY = 1.13;
      this.squashVel = 0.85;
    } else if (motion.justLanded) {
      const impact = Math.min(1, motion.landImpactSpeed / 8.5);
      this.squashY = 1 - 0.16 * impact;
      this.squashVel = -1.65 * impact;
    }
    const sqAcc = (1 - this.squashY) * 185 - this.squashVel * 17.5;
    this.squashVel += sqAcc * dt;
    this.squashY = THREE.MathUtils.clamp(this.squashY + this.squashVel * dt, 0.78, 1.22);
    const invXZ = 1 / Math.sqrt(Math.max(0.7, this.squashY));
    this.bodyRoot.scale.set(invXZ, this.squashY, invXZ);
    this.bodyRoot.position.y = (motion.gravHoverY ?? 0) * gBlend;

    // Boot glow rings under both soles (soft golden rings pulse with momentum, kicks & rail grind)
    const showBootGlow = this.gravBlend > 0.025 && motion.mountBlend < 0.4;
    this.leftBootGlow.visible = showBootGlow;
    this.rightBootGlow.visible = showBootGlow;
    if (showBootGlow) {
      const ringPulse = 0.92 + gravMom * 0.24 + gravKick * 0.22 + Math.sin(this.idleTime * 9.5) * 0.04;
      const ringScale = this.gravBlend * ringPulse;
      this.leftBootGlow.scale.set(ringScale, ringScale, ringScale);
      this.rightBootGlow.scale.set(ringScale, ringScale, ringScale);
      this.bootGlowMat.emissiveIntensity =
        1.1 + gravMom * 1.15 + gravKick * 0.85 + this.gravBrakeBlend * 0.7 + this.gravRailBlend * 0.9;
      this.bootHaloMat.opacity =
        (0.22 + gravMom * 0.26 + gravKick * 0.16 + this.gravRailBlend * 0.2) * this.gravBlend;
    }

    // Full-body flight pitch, two-wheeler banking lean, OR gravboots skater carving & slope pitch
    const rideBlend = Math.max(0, Math.min(1, motion.mountBlend));
    const isMoto = motion.vehicleMode === 'moto';
    const glideBodyPitch =
      (0.58 + motion.diveBlend * 0.62 - motion.flareBlend * 0.42 - motion.flightPitch * 0.48) *
      this.flightBlend;
    const glideBodyRoll = motion.flightRoll * this.flightBlend;
    const rideBodyPitch = -motion.vehiclePitch * rideBlend;
    const rideBodyRoll = motion.vehicleLean * rideBlend;
    const gravBodyPitch = THREE.MathUtils.clamp(-gravSlope * 0.75, -0.34, 0.34) * gBlend;
    const gravBodyRoll =
      THREE.MathUtils.clamp(gravCarve + gravWall * 0.42, -0.68, 0.68) * gBlend;
    this.bodyRoot.rotation.x = dampScalar(
      this.bodyRoot.rotation.x,
      glideBodyPitch * (1 - rideBlend) + rideBodyPitch + gravBodyPitch,
      12,
      dt,
    );
    this.bodyRoot.rotation.z = dampScalar(
      this.bodyRoot.rotation.z,
      glideBodyRoll * (1 - rideBlend) + rideBodyRoll + gravBodyRoll,
      12,
      dt,
    );

    // Distance-locked gait cycle (zero foot sliding) with smooth idle-stance settle on stop
    if (motion.grounded && motion.speed > 0.15 && rideBlend < 0.5 && gBlend < 0.65) {
      const strideFreq = 2.6 + this.runBlend * 0.8;
      this.gaitPhase += motion.speed * strideFreq * dt;
    } else if (motion.grounded && rideBlend < 0.5 && gBlend < 0.65) {
      const nearestRest = Math.round(this.gaitPhase / Math.PI) * Math.PI;
      this.gaitPhase = dampScalar(this.gaitPhase, nearestRest, 8.5, dt);
    }

    const s = Math.sin(this.gaitPhase);
    const c = Math.cos(this.gaitPhase);
    const breath = Math.sin(this.idleTime * 2.1);
    const idleShift = Math.sin(this.idleTime * 1.05);
    const gSin = Math.sin(gravPhase);
    const gCos = Math.cos(gravPhase);
    const gravGlideFactor = Math.min(1, gravMom * 1.45);

    // --- Pelvis vertical bounce, lateral weight shift, skater low crouch & saddle seating ---
    const strideBounce =
      (Math.abs(c) - 0.5) * (0.052 + this.runBlend * 0.044) * this.moveBlend * (1 - this.airBlend);
    const idleBob = breath * 0.008 * (1 - this.moveBlend);
    const flightFloat = Math.sin(this.idleTime * 2.8) * 0.024 * this.flightBlend;
    const footPelvisY = 0.755 + strideBounce + idleBob + flightFloat;
    const gravCrouchDrop =
      0.065 + gravMom * 0.068 + this.gravBrakeBlend * 0.055 + gravKick * 0.028 - this.gravRailBlend * 0.02;
    const gravPelvisY = 0.755 - gravCrouchDrop + Math.abs(gSin) * 0.018 * gravGlideFactor;
    const groundedPelvisY = footPelvisY * (1 - gBlend) + gravPelvisY * gBlend;
    const mountHopArc = Math.sin(rideBlend * Math.PI) * 0.24;
    const ridePelvisY = (isMoto ? 0.87 : 0.96) + mountHopArc;
    const ridePelvisZ = isMoto ? -0.10 : -0.22;

    this.pelvisPivot.position.y = groundedPelvisY * (1 - rideBlend) + ridePelvisY * rideBlend;
    this.pelvisPivot.position.z = ridePelvisZ * rideBlend - 0.03 * gBlend;
    this.pelvisPivot.position.x =
      ((s * 0.016 * this.moveBlend + idleShift * 0.007 * (1 - this.moveBlend)) * (1 - gBlend) +
        gSin * 0.042 * gravGlideFactor * gBlend) *
      (1 - this.flightBlend) *
      (1 - rideBlend);
    const gravPelvisYaw =
      (-gSin * 0.16 * gravGlideFactor +
        this.gravBrakeBlend * 0.58 * gravSide +
        this.gravRailBlend * 0.34) *
      gBlend;
    this.pelvisPivot.rotation.y =
      -s * (0.11 + this.runBlend * 0.08) * this.moveBlend * (1 - this.flightBlend) * (1 - rideBlend) * (1 - gBlend) +
      gravPelvisYaw;
    this.pelvisPivot.rotation.z =
      (-s * 0.04 * this.moveBlend + idleShift * 0.014 * (1 - this.moveBlend)) *
        (1 - this.flightBlend) *
        (1 - rideBlend) *
        (1 - gBlend) +
      (-gSin * 0.07 * gravGlideFactor) * gBlend;

    // --- Seamless SkinnedMesh Legs: Gait / Flight / Gravboots Skater Stride / Bike / Moto ---
    const hipAmp = (0.46 + this.runBlend * 0.42) * this.moveBlend;
    const idleLeftHipX = -0.05 * (1 - this.moveBlend);
    const idleRightHipX = 0.06 * (1 - this.moveBlend);
    const gLeftHipX = s * hipAmp + idleLeftHipX;
    const gRightHipX = -s * hipAmp + idleRightHipX;

    const flyLeftHipX = 0.16 + motion.diveBlend * 0.12 - motion.flareBlend * 0.55;
    const flyRightHipX = 0.34 + motion.diveBlend * 0.08 - motion.flareBlend * 0.42;
    const airLeftHipX = -0.62 * (1 - this.flightBlend) + flyLeftHipX * this.flightBlend;
    const airRightHipX = 0.24 * (1 - this.flightBlend) + flyRightHipX * this.flightBlend;

    // Ice-skater crouch: alternating sweeping push-off stride, hockey-stop side edge, or rail inline stance
    const pushLeft = Math.max(0, gSin) * (0.55 * gravGlideFactor + gravKick * 0.45);
    const pushRight = Math.max(0, -gSin) * (0.55 * gravGlideFactor + gravKick * 0.45);
    const skateBaseHip = -0.34 - gravMom * 0.14 - this.gravBrakeBlend * 0.22;
    const skateLeftHipX =
      (skateBaseHip + pushLeft * 0.72 - pushRight * 0.12) * (1 - this.gravRailBlend) +
      -0.46 * this.gravRailBlend;
    const skateRightHipX =
      (skateBaseHip + pushRight * 0.72 - pushLeft * 0.12) * (1 - this.gravRailBlend) +
      -0.22 * this.gravRailBlend;
    const skateLeftHipZ =
      (-0.14 - pushLeft * 0.32 - this.gravBrakeBlend * 0.12) * (1 - this.gravRailBlend) -
      0.08 * this.gravRailBlend;
    const skateRightHipZ =
      (0.14 + pushRight * 0.32 + this.gravBrakeBlend * 0.12) * (1 - this.gravRailBlend) +
      0.08 * this.gravRailBlend;

    const footLeftHipX = gLeftHipX * (1 - this.airBlend) + airLeftHipX * this.airBlend;
    const footRightHipX = gRightHipX * (1 - this.airBlend) + airRightHipX * this.airBlend;
    const baseLeftHipX = footLeftHipX * (1 - gBlend) + skateLeftHipX * gBlend;
    const baseRightHipX = footRightHipX * (1 - gBlend) + skateRightHipX * gBlend;

    // Bicycle crank pedalling vs Motorbike seated footpegs
    const pSinL = Math.sin(motion.pedalPhase);
    const pCosL = Math.cos(motion.pedalPhase);
    const pSinR = -pSinL;
    const pCosR = -pCosL;
    const bikeLeftHipX = -0.58 - pCosL * 0.34;
    const bikeRightHipX = -0.58 - pCosR * 0.34;
    const bikeLeftKneeX = 0.86 + Math.max(-0.2, pCosL) * 0.52 + pSinL * 0.16;
    const bikeRightKneeX = 0.86 + Math.max(-0.2, pCosR) * 0.52 + pSinR * 0.16;

    const rideLeftHipX = isMoto ? -0.78 : bikeLeftHipX;
    const rideRightHipX = isMoto ? -0.78 : bikeRightHipX;
    const rideLeftKneeX = isMoto ? 1.16 : bikeLeftKneeX;
    const rideRightKneeX = isMoto ? 1.16 : bikeRightKneeX;
    const rideHipSpread = isMoto ? 0.20 : 0.12;

    this.leftHipBone.rotation.x = baseLeftHipX * (1 - rideBlend) + rideLeftHipX * rideBlend;
    this.rightHipBone.rotation.x = baseRightHipX * (1 - rideBlend) + rideRightHipX * rideBlend;
    this.leftHipBone.rotation.z =
      skateLeftHipZ * gBlend * (1 - rideBlend) - rideHipSpread * rideBlend;
    this.rightHipBone.rotation.z =
      skateRightHipZ * gBlend * (1 - rideBlend) + rideHipSpread * rideBlend;

    const gLeftKneeX =
      Math.max(0, -Math.cos(this.gaitPhase + 0.35)) * (0.68 + this.runBlend * 0.5) * this.moveBlend +
      0.06 * (1 - this.moveBlend);
    const gRightKneeX =
      Math.max(0, Math.cos(this.gaitPhase + 0.35)) * (0.68 + this.runBlend * 0.5) * this.moveBlend +
      0.04 * (1 - this.moveBlend);

    const flyLeftKnee = 0.38 * (1 - motion.diveBlend * 0.6) + motion.flareBlend * 0.35;
    const flyRightKnee = 0.22 * (1 - motion.diveBlend * 0.5) + motion.flareBlend * 0.25;
    const airLeftKnee = 0.98 * (1 - this.flightBlend) + flyLeftKnee * this.flightBlend;
    const airRightKnee = 0.42 * (1 - this.flightBlend) + flyRightKnee * this.flightBlend;

    const skateKneeBase = 0.58 + gravMom * 0.22 + this.gravBrakeBlend * 0.34;
    const skateLeftKneeX =
      Math.max(0.16, skateKneeBase - pushLeft * 0.42) * (1 - this.gravRailBlend) +
      0.66 * this.gravRailBlend;
    const skateRightKneeX =
      Math.max(0.16, skateKneeBase - pushRight * 0.42) * (1 - this.gravRailBlend) +
      0.46 * this.gravRailBlend;

    const footLeftKneeX = gLeftKneeX * (1 - this.airBlend) + airLeftKnee * this.airBlend;
    const footRightKneeX = gRightKneeX * (1 - this.airBlend) + airRightKnee * this.airBlend;
    const baseLeftKneeX = footLeftKneeX * (1 - gBlend) + skateLeftKneeX * gBlend;
    const baseRightKneeX = footRightKneeX * (1 - gBlend) + skateRightKneeX * gBlend;
    this.leftKneeBone.rotation.x = baseLeftKneeX * (1 - rideBlend) + rideLeftKneeX * rideBlend;
    this.rightKneeBone.rotation.x = baseRightKneeX * (1 - rideBlend) + rideRightKneeX * rideBlend;

    const gLeftAnkle = Math.sin(this.gaitPhase - 0.6) * 0.22 * this.moveBlend;
    const gRightAnkle = -Math.sin(this.gaitPhase - 0.6) * 0.22 * this.moveBlend;
    const airAnkle = 0.44 + this.flightBlend * 0.16;
    const footLeftAnkle = gLeftAnkle * (1 - this.airBlend) + airAnkle * this.airBlend;
    const footRightAnkle = gRightAnkle * (1 - this.airBlend) + airAnkle * this.airBlend;
    const skateAnkle = -0.18 - gravMom * 0.08;
    const baseLeftAnkle = footLeftAnkle * (1 - gBlend) + skateAnkle * gBlend;
    const baseRightAnkle = footRightAnkle * (1 - gBlend) + skateAnkle * gBlend;
    this.leftAnklePivot.rotation.x = baseLeftAnkle * (1 - rideBlend) - 0.22 * rideBlend;
    this.rightAnklePivot.rotation.x = baseRightAnkle * (1 - rideBlend) - 0.22 * rideBlend;

    // --- Upper Chest: Counter-twist, Low Skater Tuck, Forward Lean, Banking & Cargo Tilt ---
    const targetRoll =
      THREE.MathUtils.clamp(
        -motion.turningRate * TUNING.leanFactor * this.moveBlend - motion.cargoTiltBias * 0.14,
        -0.3,
        0.3,
      ) *
        (1 - this.flightBlend) *
        (1 - rideBlend) *
        (1 - gBlend) +
      THREE.MathUtils.clamp(gravCarve * 0.45 - gSin * 0.08 * gravGlideFactor, -0.34, 0.34) * gBlend +
      motion.vehicleLean * 0.22 * rideBlend;
    const footTargetPitch =
      ((0.065 + this.runBlend * 0.15) * this.moveBlend + motion.stopSettle * 0.11 + this.airBlend * 0.22) *
      (1 - this.flightBlend);
    const skateTargetPitch =
      0.24 + gravMom * 0.24 - this.gravBrakeBlend * 0.28 + gravKick * 0.08;
    const rideTargetPitch = (isMoto ? 0.20 : 0.34) + Math.min(0.12, motion.speed * 0.006);
    const nonRidePitch = footTargetPitch * (1 - gBlend) + skateTargetPitch * gBlend;
    const targetPitch = nonRidePitch * (1 - rideBlend) + rideTargetPitch * rideBlend;

    this.leanRoll = dampScalar(this.leanRoll, targetRoll, 10, dt);
    this.leanPitch = dampScalar(this.leanPitch, targetPitch, 10, dt);

    this.chestPivot.rotation.z = this.leanRoll;
    this.chestPivot.rotation.x = this.leanPitch + breath * 0.016 * (1 - this.moveBlend) * (1 - rideBlend);
    this.chestPivot.rotation.y =
      s * (0.15 + this.runBlend * 0.1) * this.moveBlend * (1 - this.flightBlend) * (1 - rideBlend) * (1 - gBlend) +
      (gSin * 0.22 * gravGlideFactor - this.gravBrakeBlend * 0.42 * gravSide - this.gravRailBlend * 0.24) * gBlend +
      motion.steerAngle * 0.18 * rideBlend;

    // --- Seamless SkinnedMesh Arms: Walk/Flight / Skater Balancing / Handlebars ---
    const armAmp = (0.44 + this.runBlend * 0.46) * this.moveBlend;
    const gLeftShX = -s * armAmp;
    const gRightShX = s * armAmp;
    const flyArmX = 0.35 + motion.diveBlend * 0.55 - motion.flareBlend * 0.4;
    const flyArmZ = 0.92 * (1 - motion.diveBlend * 0.72);

    const footLeftShX =
      gLeftShX * (1 - this.airBlend) +
      (0.2 * (1 - this.flightBlend) + flyArmX * this.flightBlend) * this.airBlend;
    const footRightShX =
      gRightShX * (1 - this.airBlend) +
      (0.2 * (1 - this.flightBlend) + flyArmX * this.flightBlend) * this.airBlend;

    // Skater arms: low trailing sweep at speed, counter-swinging on stride kicks, wide balance on rails & braking
    const skateLeftShX =
      (0.28 + gravMom * 0.28 - gSin * 0.45 * gravGlideFactor) * (1 - this.gravBrakeBlend) -
      0.32 * this.gravBrakeBlend;
    const skateRightShX =
      (0.28 + gravMom * 0.28 + gSin * 0.45 * gravGlideFactor) * (1 - this.gravBrakeBlend) -
      0.32 * this.gravBrakeBlend;
    const skateArmAbduct =
      0.46 + gravMom * 0.24 + this.gravBrakeBlend * 0.48 + this.gravRailBlend * 0.62 + Math.abs(gCos) * 0.1 * gravGlideFactor;

    const baseLeftShX = footLeftShX * (1 - gBlend) + skateLeftShX * gBlend;
    const baseRightShX = footRightShX * (1 - gBlend) + skateRightShX * gBlend;

    // Push/pull slightly with steerAngle so hands visibly track the turning handlebars
    const barShX = isMoto ? -1.04 : -1.16;
    const rideLeftShX = barShX + motion.steerAngle * 0.26;
    const rideRightShX = barShX - motion.steerAngle * 0.26;

    this.leftShoulderBone.rotation.x = baseLeftShX * (1 - rideBlend) + rideLeftShX * rideBlend;
    this.rightShoulderBone.rotation.x = baseRightShX * (1 - rideBlend) + rideRightShX * rideBlend;

    const airArmAbduct = 0.88 * (1 - this.flightBlend) + flyArmZ * this.flightBlend;
    const footLeftShZ =
      (-0.26 - breath * 0.022 * (1 - this.moveBlend)) * (1 - this.airBlend) - airArmAbduct * this.airBlend;
    const footRightShZ =
      (0.26 + breath * 0.022 * (1 - this.moveBlend)) * (1 - this.airBlend) + airArmAbduct * this.airBlend;
    const baseLeftShZ = footLeftShZ * (1 - gBlend) - skateArmAbduct * gBlend;
    const baseRightShZ = footRightShZ * (1 - gBlend) + skateArmAbduct * gBlend;
    const rideArmSpread = isMoto ? 0.28 : 0.22;
    this.leftShoulderBone.rotation.z = baseLeftShZ * (1 - rideBlend) - rideArmSpread * rideBlend;
    this.rightShoulderBone.rotation.z = baseRightShZ * (1 - rideBlend) + rideArmSpread * rideBlend;

    const gLeftElbowX =
      -(0.2 + 0.32 * this.moveBlend + 0.44 * this.runBlend + Math.max(0, s) * 0.26 * this.moveBlend);
    const gRightElbowX =
      -(0.2 + 0.32 * this.moveBlend + 0.44 * this.runBlend + Math.max(0, -s) * 0.26 * this.moveBlend);
    const footLeftElbow = gLeftElbowX * (1 - this.airBlend) - 0.14 * this.airBlend;
    const footRightElbow = gRightElbowX * (1 - this.airBlend) - 0.14 * this.airBlend;
    const skateElbow = -0.34 - gravMom * 0.16 + this.gravRailBlend * 0.18;
    const baseLeftElbow = footLeftElbow * (1 - gBlend) + skateElbow * gBlend;
    const baseRightElbow = footRightElbow * (1 - gBlend) + skateElbow * gBlend;
    const rideElbow = isMoto ? -0.34 : -0.26;
    this.leftElbowBone.rotation.x = baseLeftElbow * (1 - rideBlend) + rideElbow * rideBlend;
    this.rightElbowBone.rotation.x = baseRightElbow * (1 - rideBlend) + rideElbow * rideBlend;

    // --- Head: Looks ahead along road, skate line, or flight path! ---
    const idleGlance =
      Math.sin(this.idleTime * 0.65) * 0.09 * (1 - this.moveBlend) * (1 - this.flightBlend) * (1 - rideBlend) * (1 - gBlend);
    const targetHeadYaw =
      THREE.MathUtils.clamp(motion.turningRate * 0.16 + motion.steerAngle * 0.25 * rideBlend, -0.38, 0.38) +
      idleGlance;
    this.headLookYaw = dampScalar(this.headLookYaw, targetHeadYaw, 8.5, dt);
    this.headPivot.rotation.y = this.headLookYaw;
    const flightHeadLift = -glideBodyPitch * 0.72;
    this.headPivot.rotation.x =
      (-this.leanPitch * 0.65 + breath * 0.016) * (1 - this.flightBlend) + flightHeadLift;
    this.headPivot.rotation.z =
      Math.sin(this.idleTime * 0.55) * 0.03 * (1 - this.moveBlend) * (1 - this.flightBlend) * (1 - rideBlend) * (1 - gBlend);

    // --- Jointed Mech Exo-Frame & Mechanical Heat-Jet Wings (tier_5_mech) ---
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

    // --- Smooth Interruptible Scarf-to-Wings Transformation (only for tier_6_bio flight!) ---
    // Never sprout wings during ordinary foot/bike/gravboots jumps; bio-wings belong to the final tier.
    const effectiveWingDeploy = mechEquipped
      ? 0
      : motion.wingDeploy > 0.001
        ? motion.wingDeploy
        : motion.isFlying
          ? 1.0
          : 0;

    const showWings = !mechEquipped && effectiveWingDeploy > 0.015;
    this.leftWingPivot.visible = showWings;
    this.rightWingPivot.visible = showWings;

    if (showWings) {
      // Secondary feather trail lag reacts smoothly to speed, turns, and flaps
      const targetWingLagPitch = THREE.MathUtils.clamp(-motion.vy * 0.026, -0.26, 0.28);
      const targetWingLagRoll = THREE.MathUtils.clamp(-motion.flightRoll * 0.28, -0.24, 0.24);
      this.wingLagPitch = dampScalar(this.wingLagPitch, targetWingLagPitch, 7.2, dt);
      this.wingLagRoll = dampScalar(this.wingLagRoll, targetWingLagRoll, 7.2, dt);

      // Smooth non-linear unfurl scale with crisp spring overshoot along wingspan!
      const deployClamped = Math.max(0.01, effectiveWingDeploy);
      const spanScale = deployClamped * (1.72 - motion.diveBlend * 0.62);
      const chordScale = Math.min(1.5, 0.46 + deployClamped * 1.02) * (1 - motion.diveBlend * 0.3);

      // Gentle air-current breathing + deep expressive downstroke on wing flap
      const glideFlutter =
        Math.sin(this.idleTime * (5.2 + motion.speed * 0.25)) * (0.065 + motion.diveBlend * 0.02);
      const flapSweep = Math.sin(motion.flapPulse * Math.PI) * 0.62;
      const diveSweepBack = motion.diveBlend * 1.08;
      const foldSweepBack = Math.max(0, 1 - deployClamped) * 1.15;

      this.leftWingPivot.scale.set(spanScale, chordScale, 1);
      this.rightWingPivot.scale.set(spanScale, chordScale, 1);

      // Left wing sweeps back (+Y rotation) when folding/diving, lifts cleanly in glide dihedral
      this.leftWingPivot.rotation.set(
        0.12 + this.wingLagPitch - motion.diveBlend * 0.2,
        0.14 + foldSweepBack + diveSweepBack + glideFlutter * 0.45 - flapSweep * 0.38,
        -0.16 + glideFlutter + flapSweep + this.wingLagRoll,
      );
      // Right wing mirrors cleanly (-Y rotation sweeps back)
      this.rightWingPivot.rotation.set(
        0.12 + this.wingLagPitch - motion.diveBlend * 0.2,
        -(0.14 + foldSweepBack + diveSweepBack + glideFlutter * 0.45 - flapSweep * 0.38),
        0.16 - glideFlutter - flapSweep + this.wingLagRoll,
      );

      // Diegetic energy glow: luminous sunset gold when scarfEnergy is full, softly dimmer when drained
      const energyGlow = 0.35 + 1.15 * Math.max(0, Math.min(1, motion.scarfEnergy));
      const flapFlash = motion.flapPulse * 0.45;
      this.glideWingMat.emissiveIntensity = energyGlow + flapFlash;
    }

    // --- Secondary Spring Physics: Magnetic Pack, Crossbody Satchel & Female Twin Buns ---
    const targetPackBob =
      -strideBounce * 0.85 + (motion.grounded ? 0 : Math.min(0.055, -motion.vy * 0.008));
    const packAcc = (targetPackBob - this.backpackBob) * 125 - this.backpackVel * 13;
    this.backpackVel += packAcc * dt;
    this.backpackBob += this.backpackVel * dt;
    this.backpackPivot.position.y = 0.145 + THREE.MathUtils.clamp(this.backpackBob, -0.045, 0.055);
    this.backpackPivot.rotation.x = -this.backpackVel * 0.15;

    // Live diegetic parcel physical reaction: shake, lateral tilt, and buoyant upward tug
    if (this.parcelGroup.visible) {
      const shake = motion.cargoShake;
      const shakeX = shake > 0.01 ? Math.sin(this.idleTime * 46) * 0.028 * shake : 0;
      const shakeY = shake > 0.01 ? Math.cos(this.idleTime * 58) * 0.018 * shake : 0;
      const shakeRot = shake > 0.01 ? Math.sin(this.idleTime * 39) * 0.12 * shake : 0;
      this.parcelGroup.position.set(shakeX, 0.275 + motion.cargoLiftY + shakeY, -0.055);
      this.parcelGroup.rotation.set(
        shake * 0.08 * Math.cos(this.idleTime * 34),
        0,
        THREE.MathUtils.clamp(motion.cargoTiltZ + shakeRot, -0.35, 0.35),
      );
    }

    if (this.currentGender === 'female') {
      const targetSatchel =
        s * (0.14 + this.runBlend * 0.12) * this.moveBlend * (1 - this.flightBlend) +
        this.airBlend * 0.26;
      const satchelAcc = (targetSatchel - this.satchelSwing) * 85 - this.satchelVel * 9;
      this.satchelVel += satchelAcc * dt;
      this.satchelSwing += this.satchelVel * dt;
      this.satchelPivot.rotation.x = THREE.MathUtils.clamp(this.satchelSwing, -0.38, 0.42);
      this.satchelPivot.rotation.z = -Math.abs(this.satchelSwing) * 0.22;

      if (this.femaleVisuals.leftBun && this.femaleVisuals.rightBun) {
        const targetBun =
          -strideBounce * 2.2 +
          (motion.grounded ? 0 : THREE.MathUtils.clamp(-motion.vy * 0.03, -0.18, 0.18));
        const bunAcc = (targetBun - this.bunBounce) * 140 - this.bunVel * 11;
        this.bunVel += bunAcc * dt;
        this.bunBounce += this.bunVel * dt;
        const clampedBun = THREE.MathUtils.clamp(this.bunBounce, -0.22, 0.22);
        this.femaleVisuals.leftBun.rotation.z = clampedBun;
        this.femaleVisuals.rightBun.rotation.z = -clampedBun;
      }
    }

    // Grounded contact shadow always hugs the surface beneath the courier and fades smoothly with height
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
    this.mechExo.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
  }
}
