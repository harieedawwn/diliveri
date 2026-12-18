import * as THREE from 'three';
import { safeCrossFade } from '../runner/anim/safeCrossFade';
import { pickTier, Tier, tierTimeScale } from '../runner/anim/locomotion';
import { ANIM } from '../runner/config/tuning';
import { dampScalar } from '../runner/core/math';
import {
  computeEffectiveStride,
  computeGaitCycleRate,
  computeGaitWeights,
  type GaitWeights,
} from './gaitMath';
import { CLIPS_META, type CourierClipName } from './models';
import type { CharacterMotionSnapshot, MenuClip } from './types';

export { computeEffectiveStride, computeGaitCycleRate, computeGaitWeights, type GaitWeights };

const UPPER_CARRY_BONES = new Set([
  'shoulder_L', 'upper_arm_L', 'forearm_L', 'hand_L',
  'shoulder_R', 'upper_arm_R', 'forearm_R', 'hand_R',
]);

const UPPER_BODY_BONES = new Set([...UPPER_CARRY_BONES, 'spine', 'chest', 'neck', 'head']);

function upperClip(name: string, source: THREE.AnimationClip, bones: Set<string>): THREE.AnimationClip {
  const tracks = source.tracks.filter((track) => bones.has(track.name.split('.')[0]));
  return new THREE.AnimationClip(name, source.duration, tracks);
}

type State = 'idle' | 'loco' | 'jump' | 'air' | 'slide' | 'slideOut' | 'fall' | 'cheer' | 'menu';
/** Upper-body one-shots layered over the run (legs keep running). */
export type OverlayClip = 'toss' | 'stumble';

/**
 * Runner courier animation (P16, spec v2 Animation). One base action at a time; every change goes through
 * safeCrossFade (0.08–0.15 s). Locomotion = jog/run tier with a stride-synced time scale; the tier switch keeps
 * the gait phase. Mixer delta is clamped. Lean and squash are post-mixer (boneOverrides), never additive clips.
 *
 * Stutter found in P16 (fixed here and in RunSim): justJumped was cleared at the start of RunSim.step, so the
 * jump clip never started (run snapped into air by weight damping); slide in/out swapped weights at rate 18 with a
 * reset each frame-edge (visible pop, ~4x the gait's normal joint acceleration); and all weights were renormalised
 * every frame while the run clip's time was overwritten from a separate phase, so any weight swing jerked the legs.
 */
export class CourierAnimController {
  readonly mixer: THREE.AnimationMixer;
  private readonly root: THREE.Object3D;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private state: State = 'idle';
  private cur: THREE.AnimationAction | null = null;
  private tier: Tier = 'run';
  private stateT = 0;
  private wCarry = 0;
  private hasParcel = false;
  private overlay: THREE.AnimationAction | null = null;
  private overlayT = 0;

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.root = root;
    this.mixer = new THREE.AnimationMixer(root);
    const byName = new Map<string, THREE.AnimationClip>();
    for (const clip of clips) byName.set(clip.name, clip);
    const add = (name: CourierClipName, once: boolean) => {
      const clip = byName.get(name);
      if (!clip) return;
      const act = this.mixer.clipAction(clip);
      act.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
      act.clampWhenFinished = once;
      act.enabled = true;
      act.setEffectiveWeight(0);
      this.actions.set(name, act);
    };
    for (const n of ['idle', 'jog', 'run', 'air', 'walk', 'walk_phone', 'pose_evan', 'pose_navy'] as const) add(n, false);
    for (const n of ['jump_start', 'land', 'slide'] as const) add(n, true);
    for (const n of ['fall', 'cheer'] as const) add(n, true);
    const carrySrc = byName.get('carry_idle');
    if (carrySrc) {
      const act = this.mixer.clipAction(upperClip('carry_arms', carrySrc, UPPER_CARRY_BONES));
      act.setLoop(THREE.LoopRepeat, Infinity);
      act.enabled = true;
      act.setEffectiveWeight(0);
      act.play();
      this.actions.set('carry_arms', act);
    }
    for (const n of ['toss', 'stumble'] as const) {
      const src = byName.get(n);
      if (!src) continue;
      const act = this.mixer.clipAction(upperClip(`${n}_upper`, src, UPPER_BODY_BONES));
      act.setLoop(THREE.LoopOnce, 1);
      act.clampWhenFinished = true;
      act.enabled = true;
      act.setEffectiveWeight(0);
      this.actions.set(n, act);
    }
    const idle = this.actions.get('idle');
    if (idle) { idle.setEffectiveWeight(1); idle.play(); this.cur = idle; }
  }

  setHasParcel(hasParcel: boolean): void {
    this.hasParcel = hasParcel;
  }

  /** Delivery toss / side graze: upper body only, weight envelope in update(). */
  playOverlay(name: OverlayClip): void {
    const act = this.actions.get(name);
    if (!act || this.state === 'fall') return;
    if (this.overlay && this.overlay !== act) this.overlay.setEffectiveWeight(0);
    act.reset(); act.play();
    this.overlay = act; this.overlayT = 0;
  }

  /** Crash: full-body fall, last frame held until the run restarts. */
  playFall(): void {
    if (this.state === 'fall') return;
    this.dropOverlay();
    this.go('fall', 'fall', ANIM.fadeFast, { reset: true });
  }

  /** Delivery chain done (main screen): full-body cheer, then back to idle/run. */
  playCheer(): void {
    if (this.state === 'fall' || !this.actions.has('cheer')) return;
    this.go('cheer', 'cheer', ANIM.fadeSlow, { reset: true });
  }

  /** Menu scenes (P22): one full-body loop, no run state machine; null = back to idle/run. */
  playMenu(name: MenuClip | null, fade: number = ANIM.fadeSlow): void {
    if (name === null) { if (this.state === 'menu') this.go('idle', 'idle', fade); return; }
    this.dropOverlay();
    if (this.state === 'menu' && this.cur === this.actions.get(name)) return;
    this.go('menu', name, fade, { reset: name !== 'walk_phone' && name !== 'walk' });
  }

  /** Crash ended (continue or back to the main screen). */
  standUp(): void {
    if (this.state === 'fall') this.go('idle', 'idle', ANIM.fadeSlow);
  }

  private dropOverlay(): void {
    if (this.overlay) { this.overlay.setEffectiveWeight(0); this.overlay.stop(); this.overlay = null; }
  }

  private go(state: State, name: string, fade: number, o: { reset?: boolean; timeScale?: number; time?: number } = {}): void {
    const to = this.actions.get(name);
    this.state = state; this.stateT = 0;
    if (!to) return;
    safeCrossFade(this.cur, to, fade, o);
    this.cur = to;
  }

  /** Back to the jog/run loop, phase kept when coming from the other tier. */
  private toLoco(speed: number, fade: number): void {
    if (speed <= 0.5) { this.go('idle', 'idle', fade); return; }
    this.tier = pickTier(speed, this.tier);
    this.go('loco', this.tier, fade, { timeScale: tierTimeScale(speed, this.tier) });
  }

  update(dtIn: number, motion: CharacterMotionSnapshot): void {
    const dt = Math.min(dtIn, ANIM.maxDelta);
    const speed = motion.running ? motion.speed : 0;
    const sliding = Boolean(motion.sliding) && motion.grounded;
    this.stateT += dt;

    if (this.state === 'fall' || this.state === 'menu') {
      // fall: held on the last frame until standUp(); menu: driven by playMenu()
    } else if (motion.justJumped) {
      this.go('jump', 'jump_start', ANIM.fade, { reset: true, timeScale: ANIM.jumpStartScale });
    } else if (motion.justLanded && !sliding) {
      this.toLoco(speed, ANIM.fadeSlow);
    } else if (sliding && this.state !== 'slide') {
      this.go('slide', 'slide', ANIM.fadeFast, { reset: true });
    }

    switch (this.state) {
      case 'idle':
        if (speed > 0.5 && motion.grounded) this.toLoco(speed, ANIM.fadeSlow);
        break;
      case 'loco': {
        if (speed <= 0.5) { this.go('idle', 'idle', ANIM.fadeSlow); break; }
        if (!motion.grounded) { this.go('air', 'air', ANIM.fade); break; }
        const t = pickTier(speed, this.tier);
        if (t !== this.tier && this.cur) { // tier switch: keep the gait phase
          const phase = this.cur.time / this.cur.getClip().duration;
          this.tier = t;
          this.go('loco', t, ANIM.fade, { time: phase * CLIPS_META[t].duration, timeScale: tierTimeScale(speed, t) });
        } else this.cur?.setEffectiveTimeScale(tierTimeScale(speed, this.tier));
        break;
      }
      case 'jump':
        if (motion.grounded && this.stateT > 0.05) this.toLoco(speed, ANIM.fadeSlow);
        else if (this.stateT > CLIPS_META.jump_start.duration / ANIM.jumpStartScale * 0.8 || motion.vy < 0) this.go('air', 'air', ANIM.fade);
        break;
      case 'air':
        if (motion.grounded) this.toLoco(speed, ANIM.fadeSlow);
        break;
      case 'slide': {
        const act = this.cur;
        if (!act) break;
        const holdEnd = CLIPS_META.slide.hold_frames![1] / CLIPS_META.slide.fps;
        act.paused = sliding && act.time >= holdEnd; // hold the low pose while the slide lasts
        if (!sliding) { act.paused = false; this.state = 'slideOut'; this.stateT = 0; } // play the stand-up frames
        break;
      }
      case 'cheer':
        if (this.stateT >= CLIPS_META.cheer.duration - ANIM.fadeSlow) this.toLoco(speed, ANIM.fadeSlow);
        break;
      case 'slideOut':
        if (this.stateT >= 0.06 || !motion.grounded) this.toLoco(speed, ANIM.fadeSlow);
        break;
    }

    let k = 0; // overlay envelope 0..1: quick in, out over the last fadeSlow seconds
    if (this.overlay) {
      this.overlayT += dt;
      const d = this.overlay.getClip().duration;
      k = Math.min(1, this.overlayT / ANIM.fadeFast, Math.max(0, (d - this.overlayT) / ANIM.fadeSlow));
      if (this.overlayT >= d) { this.dropOverlay(); k = 0; } else this.overlay.setEffectiveWeight(k * ANIM.overlayWeight);
    }
    const wantCarry = this.hasParcel && motion.grounded && !sliding && this.state !== 'fall' && this.state !== 'menu';
    this.wCarry = dampScalar(this.wCarry, wantCarry ? 0.85 : 0, 10, dt);
    this.actions.get('carry_arms')?.setEffectiveWeight(this.wCarry * (1 - k));
    this.mixer.update(dt);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.actions.clear();
  }
}
