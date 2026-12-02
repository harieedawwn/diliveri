import { TUNING } from '../config/tuning';
import { ArcadeTwoWheelerLocomotion } from './twoWheeler';

/**
 * tier_2_moto — Xe máy giao hàng:
 * "Máy nổ giòn, bốc nhanh. Vào cua gắt rất dễ văng thùng."
 * Punchy throttle, 4-speed engine pitch & gear shifts, strong rear cargo box sway in tight corners.
 */
export function createMotoLocomotion(): ArcadeTwoWheelerLocomotion {
  return new ArcadeTwoWheelerLocomotion({
    id: 'tier_2_moto',
    isMotorized: true,
    colliderRadius: 0.56,
    tuningKeys: [
      'motoMaxSpeed',
      'motoDownhillMaxSpeed',
      'motoAccel',
      'motoBrakeDecel',
      'motoCoastDrag',
      'motoSteerLow',
      'motoSteerHigh',
      'motoLeanMax',
      'motoUphillDrag',
      'motoDownhillBoost',
      'motoBumpHopScale',
      'motoCrashRebound',
      'motoWeightShiftMult',
      'motoCameraDistance',
      'motoCameraHeight',
      'motoCameraLookAhead',
      'motoCameraFovBoost',
    ],
    getSpecs: () => ({
      maxSpeed: TUNING.motoMaxSpeed,
      downhillMaxSpeed: TUNING.motoDownhillMaxSpeed,
      accel: TUNING.motoAccel,
      brakeDecel: TUNING.motoBrakeDecel,
      coastDrag: TUNING.motoCoastDrag,
      steerLow: TUNING.motoSteerLow,
      steerHigh: TUNING.motoSteerHigh,
      leanMax: TUNING.motoLeanMax,
      uphillDrag: TUNING.motoUphillDrag,
      downhillBoost: TUNING.motoDownhillBoost,
      bumpHopScale: TUNING.motoBumpHopScale,
      crashRebound: TUNING.motoCrashRebound,
      weightShiftMult: TUNING.motoWeightShiftMult,
      cameraDistance: TUNING.motoCameraDistance,
      cameraHeight: TUNING.motoCameraHeight,
      cameraLookAhead: TUNING.motoCameraLookAhead,
      cameraFovBoost: TUNING.motoCameraFovBoost,
    }),
  });
}
