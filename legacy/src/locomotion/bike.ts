import { TUNING } from '../config/tuning';
import { ArcadeTwoWheelerLocomotion } from './twoWheeler';

/**
 * tier_1_bike — Xe đạp khung thép:
 * "Sên hơi khô dầu. Đạp dốc mệt nhưng đổ dốc rất thoáng."
 * Light, nimble in narrow alleys, noticeable uphill effort, airy downhill freewheel.
 */
export function createBikeLocomotion(): ArcadeTwoWheelerLocomotion {
  return new ArcadeTwoWheelerLocomotion({
    id: 'tier_1_bike',
    isMotorized: false,
    colliderRadius: 0.46,
    tuningKeys: [
      'bikeMaxSpeed',
      'bikeDownhillMaxSpeed',
      'bikeAccel',
      'bikeBrakeDecel',
      'bikeCoastDrag',
      'bikeSteerLow',
      'bikeSteerHigh',
      'bikeLeanMax',
      'bikeUphillDrag',
      'bikeDownhillBoost',
      'bikeBumpHopScale',
      'bikeCrashRebound',
      'bikeWeightShiftMult',
      'bikeCameraDistance',
      'bikeCameraHeight',
      'bikeCameraLookAhead',
      'bikeCameraFovBoost',
    ],
    getSpecs: () => ({
      maxSpeed: TUNING.bikeMaxSpeed,
      downhillMaxSpeed: TUNING.bikeDownhillMaxSpeed,
      accel: TUNING.bikeAccel,
      brakeDecel: TUNING.bikeBrakeDecel,
      coastDrag: TUNING.bikeCoastDrag,
      steerLow: TUNING.bikeSteerLow,
      steerHigh: TUNING.bikeSteerHigh,
      leanMax: TUNING.bikeLeanMax,
      uphillDrag: TUNING.bikeUphillDrag,
      downhillBoost: TUNING.bikeDownhillBoost,
      bumpHopScale: TUNING.bikeBumpHopScale,
      crashRebound: TUNING.bikeCrashRebound,
      weightShiftMult: TUNING.bikeWeightShiftMult,
      cameraDistance: TUNING.bikeCameraDistance,
      cameraHeight: TUNING.bikeCameraHeight,
      cameraLookAhead: TUNING.bikeCameraLookAhead,
      cameraFovBoost: TUNING.bikeCameraFovBoost,
    }),
  });
}
