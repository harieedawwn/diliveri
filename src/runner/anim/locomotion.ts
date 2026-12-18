// Run playback from speed (spec v2 Animation): world speed -> character speed -> clip time scale from the clip's own
// stride speed, jog/run tiers with hysteresis instead of over-scaling one clip. Pure.
import { CLIPS_META } from '../../character/models';
import { ANIM } from '../config/tuning';

export type Tier = 'jog' | 'run';
export const charSpeed = (worldSpeed: number): number => Math.max(0, worldSpeed) / ANIM.worldPerCharSpeed;

export function pickTier(worldSpeed: number, current: Tier): Tier {
  const v = charSpeed(worldSpeed);
  if (current === 'jog') return v > ANIM.jogBelow + ANIM.tierHysteresis ? 'run' : 'jog';
  return v < ANIM.jogBelow - ANIM.tierHysteresis ? 'jog' : 'run';
}

/** Clip time scale that keeps the feet planted (character scale), capped. */
export function tierTimeScale(worldSpeed: number, tier: Tier): number {
  const ts = charSpeed(worldSpeed) / CLIPS_META[tier].speed_mps!;
  return Math.min(ANIM.maxTimeScale, Math.max(0.5, ts));
}

/** Foot slide share at this speed: 0 = feet planted. */
export function footSlide(worldSpeed: number, tier: Tier): number {
  const want = charSpeed(worldSpeed) / CLIPS_META[tier].speed_mps!;
  return want <= 0 ? 0 : Math.abs(want - tierTimeScale(worldSpeed, tier)) / want;
}
