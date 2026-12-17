import * as THREE from 'three';
import { TUNING } from '../runner/config/charTuning';
import { dampScalar } from '../runner/core/math';
import {
  computeEffectiveStride,
  computeGaitCycleRate,
  computeGaitWeights,
  type GaitWeights,
} from './gaitMath';
import { CLIPS_META, type CourierClipName } from './models';
import type { CharacterMotionSnapshot } from './types';

export { computeEffectiveStride, computeGaitCycleRate, computeGaitWeights, type GaitWeights };

const UPPER_CARRY_BONES = new Set([
  'shoulder_L',
  'upper_arm_L',
  'forearm_L',
  'hand_L',
  'shoulder_R',
  'upper_arm_R',
  'forearm_R',
  'hand_R',
]);

function buildCarryArmsClip(source: THREE.AnimationClip): THREE.AnimationClip {
  const tracks = source.tracks.filter((track) => {
    const nodeName = track.name.split('.')[0];
    return UPPER_CARRY_BONES.has(nodeName);
  });
  return new THREE.AnimationClip('carry_arms', source.duration, tracks);
}

/**
 * Speed-driven AnimationMixer state machine for the GLB courier:
 * - Phase-locked 1D blend: idle -> walk -> jog -> run (+ turn_lean on left turns)
 * - playbackRate derived from groundSpeed / clipStride so feet never slide
 * - Jump start -> air -> land transitions
 * - Upper-body carry overlay when holding parcels
 * - Glide pose during tier_6_bio flight
 */
export class CourierAnimController {
  readonly mixer: THREE.AnimationMixer;
  private readonly root: THREE.Object3D;
  private readonly actions = new Map<string, THREE.AnimationAction>();

  private gaitPhase = 0;
  private wIdle = 1;
  private wWalk = 0;
  private wJog = 0;
  private wRun = 0;
  private wTurnLean = 0;
  private wJumpStart = 0;
  private wAir = 0;
  private wLand = 0;
  private wGlide = 0;
  private wCarry = 0;
  private wSlide = 0;
  private wasSliding = false;

  private jumpStartTimer = 0;
  private landTimer = 0;
  private landStrength = 0;
  private hasParcel = false;

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.root = root;
    this.mixer = new THREE.AnimationMixer(root);

    const byName = new Map<string, THREE.AnimationClip>();
    for (const clip of clips) {
      byName.set(clip.name, clip);
    }

    const setupLoop = (name: CourierClipName, zeroTimeScale = false) => {
      const clip = byName.get(name);
      if (!clip) return;
      const act = this.mixer.clipAction(clip);
      act.setLoop(THREE.LoopRepeat, Infinity);
      act.enabled = true;
      act.setEffectiveWeight(name === 'idle' ? 1 : 0);
      act.timeScale = zeroTimeScale ? 0 : 1;
      act.play();
      this.actions.set(name, act);
    };

    const setupOnce = (name: CourierClipName) => {
      const clip = byName.get(name);
      if (!clip) return;
      const act = this.mixer.clipAction(clip);
      act.setLoop(THREE.LoopOnce, 1);
      act.clampWhenFinished = true;
      act.enabled = true;
      act.setEffectiveWeight(0);
      act.play();
      this.actions.set(name, act);
    };

    setupLoop('idle', false);
    setupLoop('walk', true);
    setupLoop('jog', true);
    setupLoop('run', true);
    setupLoop('turn_lean', true);
    setupLoop('air', false);
    setupLoop('glide', false);
    setupOnce('jump_start');
    setupOnce('land');
    setupOnce('slide');

    const carrySrc = byName.get('carry_idle');
    if (carrySrc) {
      const carryArmsClip = buildCarryArmsClip(carrySrc);
      const act = this.mixer.clipAction(carryArmsClip);
      act.setLoop(THREE.LoopRepeat, Infinity);
      act.enabled = true;
      act.setEffectiveWeight(0);
      act.play();
      this.actions.set('carry_arms', act);
    }
  }

  setHasParcel(hasParcel: boolean): void {
    this.hasParcel = hasParcel;
  }

  update(dt: number, motion: CharacterMotionSnapshot): void {
    const rideBlend = Math.max(0, Math.min(1, motion.mountBlend));
    const isRiding = rideBlend > 0.45;
    const isGrav = Boolean(motion.gravActive) && !isRiding;
    const isGliding =
      !motion.mechActive && (motion.isFlying || motion.wingDeploy > 0.12) && !isRiding;

    if (motion.justJumped && !isRiding && !isGliding) {
      const act = this.actions.get('jump_start');
      if (act) {
        act.reset();
        act.play();
      }
      this.jumpStartTimer = CLIPS_META.jump_start.duration;
      this.landTimer = 0;
    }

    if (motion.justLanded && !isRiding) {
      const act = this.actions.get('land');
      if (act) {
        act.reset();
        act.play();
      }
      this.landStrength = THREE.MathUtils.clamp(motion.landImpactSpeed / 6.5, 0.3, 1.0);
      this.landTimer = CLIPS_META.land.duration * (0.55 + 0.45 * this.landStrength);
      this.jumpStartTimer = 0;
    }

    if (this.jumpStartTimer > 0) {
      this.jumpStartTimer = Math.max(0, this.jumpStartTimer - dt);
      if (motion.grounded || motion.vy < -1.2) {
        this.jumpStartTimer = Math.min(this.jumpStartTimer, 0.08);
      }
    }
    if (this.landTimer > 0) {
      this.landTimer = Math.max(0, this.landTimer - dt);
    }

    const sliding = Boolean(motion.sliding) && motion.grounded && !isRiding && !isGliding && !isGrav;
    const slideAct = this.actions.get('slide');
    if (slideAct) {
      if (sliding && !this.wasSliding) { slideAct.reset(); slideAct.paused = false; slideAct.play(); }
      // hold the middle frames while the slide lasts; release plays the stand-up frames
      slideAct.paused = sliding && slideAct.time >= CLIPS_META.slide.hold_frames[1] / CLIPS_META.slide.fps;
    }
    this.wasSliding = sliding;

    const rawGait =
      isRiding || isGrav
        ? { idle: 1, walk: 0, jog: 0, run: 0 }
        : computeGaitWeights(motion.speed);

    const airborne = !motion.grounded && !isRiding && !isGliding && !isGrav;
    const targetGlide = isGliding ? 1 : 0;
    const targetJumpStart = airborne && this.jumpStartTimer > 0.04 ? 1 : 0;
    const targetAir = airborne && targetJumpStart < 0.5 ? 1 : 0;
    const targetLand =
      motion.grounded && !isRiding && !isGliding && !isGrav && this.landTimer > 0
        ? this.landStrength * Math.min(1, this.landTimer / 0.14) * (motion.speed > 2.2 ? 0.5 : 0.9)
        : 0;

    const targetSlide = sliding ? 1 : 0;
    const groundMask = Math.max(0, 1 - Math.max(targetGlide, targetJumpStart, targetAir, targetSlide));
    const leftTurnAmt =
      motion.grounded && !isRiding && !isGrav && motion.speed > TUNING.walkSpeed * 0.9
        ? THREE.MathUtils.clamp((motion.turningRate - 0.35) / 2.2, 0, 0.65)
        : 0;

    const targetIdle = rawGait.idle * groundMask;
    const targetWalk = rawGait.walk * groundMask;
    const targetJog = rawGait.jog * groundMask;
    const targetRun = rawGait.run * groundMask * (1 - leftTurnAmt);
    const targetTurnLean = rawGait.run * groundMask * leftTurnAmt;

    const rate = 12;
    this.wIdle = dampScalar(this.wIdle, targetIdle, rate, dt);
    this.wWalk = dampScalar(this.wWalk, targetWalk, rate, dt);
    this.wJog = dampScalar(this.wJog, targetJog, rate, dt);
    this.wRun = dampScalar(this.wRun, targetRun, rate, dt);
    this.wTurnLean = dampScalar(this.wTurnLean, targetTurnLean, 10, dt);
    this.wJumpStart = dampScalar(this.wJumpStart, targetJumpStart, 18, dt);
    this.wAir = dampScalar(this.wAir, targetAir, 11, dt);
    this.wLand = dampScalar(this.wLand, targetLand, 16, dt);
    this.wGlide = dampScalar(this.wGlide, targetGlide, 10, dt);
    this.wSlide = dampScalar(this.wSlide, targetSlide, 18, dt);

    const wantCarry =
      this.hasParcel &&
      !isRiding &&
      !isGliding &&
      !motion.mechActive &&
      !isGrav &&
      !sliding &&
      motion.grounded;
    const targetCarry = wantCarry ? (motion.speed > 0.4 ? 0.85 : 1.0) : 0;
    this.wCarry = dampScalar(this.wCarry, targetCarry, 10, dt);

    const liveGait: GaitWeights = {
      idle: this.wIdle,
      walk: this.wWalk,
      jog: this.wJog,
      run: this.wRun + this.wTurnLean,
    };
    const cycleRate = computeGaitCycleRate(motion.speed, liveGait);
    if (motion.grounded && !isRiding && !isGrav && cycleRate > 0) {
      this.gaitPhase = (this.gaitPhase + cycleRate * dt) % 1;
    } else if (this.wIdle > 0.85) {
      this.gaitPhase = dampScalar(this.gaitPhase, 0, 6, dt);
    }

    const fullSum =
      this.wIdle +
      this.wWalk +
      this.wJog +
      this.wRun +
      this.wTurnLean +
      this.wJumpStart +
      this.wAir +
      this.wLand +
      this.wGlide +
      this.wSlide;
    const invSum = fullSum > 1e-4 ? 1 / fullSum : 1;

    this.setWeight('idle', this.wIdle * invSum);
    this.setPhaseAction('walk', this.wWalk * invSum);
    this.setPhaseAction('jog', this.wJog * invSum);
    this.setPhaseAction('run', this.wRun * invSum);
    this.setPhaseAction('turn_lean', this.wTurnLean * invSum);
    this.setWeight('jump_start', this.wJumpStart * invSum);
    this.setWeight('air', this.wAir * invSum);
    this.setWeight('land', this.wLand * invSum);
    this.setWeight('slide', this.wSlide * invSum);

    const glideAct = this.actions.get('glide');
    if (glideAct) {
      glideAct.setEffectiveWeight(this.wGlide * invSum);
      glideAct.timeScale = 0.85 + Math.min(0.65, motion.speed * 0.025);
    }

    this.setWeight('carry_arms', this.wCarry);
    this.mixer.update(dt);
  }

  private setWeight(name: string, weight: number): void {
    const act = this.actions.get(name);
    if (act) act.setEffectiveWeight(weight);
  }

  private setPhaseAction(name: string, weight: number): void {
    const act = this.actions.get(name);
    if (!act) return;
    act.setEffectiveWeight(weight);
    act.time = this.gaitPhase * act.getClip().duration;
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.actions.clear();
  }
}
