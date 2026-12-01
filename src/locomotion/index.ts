import type { LocomotionId } from '../game/types';
import { BioFlightLocomotion } from './flight';
import { FootLocomotion } from './foot';
import type { LocomotionMode } from './types';

const footMode = new FootLocomotion();
const bioFlightMode = new BioFlightLocomotion();

export const LOCOMOTION_REGISTRY: Partial<Record<LocomotionId, LocomotionMode>> = {
  tier_0_foot: footMode,
  tier_6_bio: bioFlightMode,
};

export function getLocomotionMode(id: LocomotionId): LocomotionMode {
  return LOCOMOTION_REGISTRY[id] ?? footMode;
}
