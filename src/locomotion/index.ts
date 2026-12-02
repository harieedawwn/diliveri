import type { LocomotionId } from '../game/types';
import { createBikeLocomotion } from './bike';
import { BioFlightLocomotion } from './flight';
import { FootLocomotion } from './foot';
import { createGravBootsLocomotion } from './gravboots';
import { createMechLocomotion } from './mech';
import { createMotoLocomotion } from './moto';
import type { LocomotionMode } from './types';
import { createVanLocomotion } from './van';

const footMode = new FootLocomotion();
const bikeMode = createBikeLocomotion();
const motoMode = createMotoLocomotion();
const vanMode = createVanLocomotion();
const gravBootsMode = createGravBootsLocomotion();
const mechMode = createMechLocomotion();
const bioFlightMode = new BioFlightLocomotion();

export const LOCOMOTION_REGISTRY: Partial<Record<LocomotionId, LocomotionMode>> = {
  tier_0_foot: footMode,
  tier_1_bike: bikeMode,
  tier_2_moto: motoMode,
  tier_3_van: vanMode,
  tier_4_gravboots: gravBootsMode,
  tier_5_mech: mechMode,
  tier_6_bio: bioFlightMode,
};

export function getLocomotionMode(id: LocomotionId): LocomotionMode {
  return LOCOMOTION_REGISTRY[id] ?? footMode;
}
