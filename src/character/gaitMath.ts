import * as THREE from 'three';
import { TUNING } from '../runner/config/charTuning';
import { CLIPS_META } from './models';

export interface GaitWeights {
  idle: number;
  walk: number;
  jog: number;
  run: number;
}

/**
 * Pure 1D speed blend along [0 -> walkRef -> jogRef -> runRef].
 * Weights are non-negative and always sum to 1.
 */
export function computeGaitWeights(
  groundSpeed: number,
  walkRef = TUNING.walkSpeed,
  jogRef = TUNING.jogSpeed,
  runRef = TUNING.runSpeed,
): GaitWeights {
  const s = Math.max(0, groundSpeed);
  const idleCut = 0.08;
  if (s <= idleCut) {
    return { idle: 1, walk: 0, jog: 0, run: 0 };
  }
  if (s < walkRef) {
    const t = (s - idleCut) / Math.max(0.1, walkRef - idleCut);
    return { idle: 1 - t, walk: t, jog: 0, run: 0 };
  }
  if (s < jogRef) {
    const t = (s - walkRef) / Math.max(0.1, jogRef - walkRef);
    return { idle: 0, walk: 1 - t, jog: t, run: 0 };
  }
  if (s < runRef) {
    const t = (s - jogRef) / Math.max(0.1, runRef - jogRef);
    return { idle: 0, walk: 0, jog: 1 - t, run: t };
  }
  return { idle: 0, walk: 0, jog: 0, run: 1 };
}

/**
 * Effective metres travelled per full locomotion cycle (two steps) for the active blend.
 */
export function computeEffectiveStride(w: GaitWeights): number {
  const locoSum = w.walk + w.jog + w.run;
  if (locoSum <= 1e-4) return CLIPS_META.walk.stride_m;
  return (
    (w.walk * CLIPS_META.walk.stride_m +
      w.jog * CLIPS_META.jog.stride_m +
      w.run * CLIPS_META.run.stride_m) /
    locoSum
  );
}

/**
 * Foot-locked gait cycle frequency (cycles/sec) = groundSpeed / effectiveStride.
 * Guarantees clip playbackRate = (groundSpeed / stride) * clipDuration so feet never slide.
 */
export function computeGaitCycleRate(groundSpeed: number, w: GaitWeights): number {
  if (groundSpeed <= 0.05) return 0;
  const stride = computeEffectiveStride(w);
  return THREE.MathUtils.clamp(groundSpeed / Math.max(0.25, stride), 0.15, 4.2);
}
