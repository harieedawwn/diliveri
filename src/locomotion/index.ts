import type { LocomotionId } from '../game/types';
import { FootLocomotion } from './foot';
import type { LocomotionMode } from './types';

const footMode = new FootLocomotion();

export const LOCOMOTION_REGISTRY: Partial<Record<LocomotionId, LocomotionMode>> = {
  tier_0_foot: footMode,
};

export function getLocomotionMode(id: LocomotionId): LocomotionMode {
  return LOCOMOTION_REGISTRY[id] ?? footMode;
}
