import { TUNING } from '../config/tuning';
import { VI } from '../content/vi';
import type { CargoTag } from './types';

/**
 * weight_shift (Lệch tâm):
 * Một khối nặng giấu bên trong tự trượt về phía ngoài khi nhân vật vào cua hoặc đổi hướng.
 * Kéo người giao hàng lệch ngang, làm nghiêng thùng sau và kêu "bịch" khi trượt mạnh sang mép.
 */
export const weightShiftTag: CargoTag = {
  id: 'weight_shift',
  label: VI.cargoTags.weight_shift.label,
  note: VI.cargoTags.weight_shift.note,

  onUpdate({ dt, speed, yaw, turningRate, parcel, out }) {
    // Centrifugal target pushes hidden mass toward the outside of the turn;
    // when walking straight at speed, a subtle slow drift keeps the load feeling alive.
    const speedFactor = Math.min(1, speed / Math.max(0.5, TUNING.walkSpeed));
    const turnPush = -turningRate * 0.55 * speedFactor;
    const subtleCreep =
      speedFactor > 0.25 && Math.abs(turningRate) < 0.2
        ? Math.sin(parcel.tugPhase * 1.15) * 0.22
        : 0;
    parcel.tugPhase += dt * (1.2 + speedFactor * 1.4);

    const targetOffset = Math.max(-1, Math.min(1, turnPush + subtleCreep));
    const prevOffset = parcel.shiftOffset;

    // Spring-like internal slide with noticeable lag so turns swing outward
    const slideAccel =
      (targetOffset - parcel.shiftOffset) * (TUNING.weightShiftSlideRate * 3.4) -
      parcel.shiftVel * 3.8;
    parcel.shiftVel += slideAccel * dt;
    parcel.shiftOffset += parcel.shiftVel * dt;

    // Wall stop inside the box: slamming the hidden mass against either side gives a thud
    if (parcel.shiftOffset > 1) {
      parcel.shiftOffset = 1;
      if (parcel.shiftVel > 1.35 && parcel.warningCooldown <= 0) {
        out.soundEvent = out.soundEvent ?? 'cargo_thud';
        out.cameraTrauma = Math.max(out.cameraTrauma, 0.14);
        out.scarfInstability = Math.max(out.scarfInstability, 0.45);
        parcel.warningCooldown = 1.6;
      }
      parcel.shiftVel *= -0.25;
    } else if (parcel.shiftOffset < -1) {
      parcel.shiftOffset = -1;
      if (parcel.shiftVel < -1.35 && parcel.warningCooldown <= 0) {
        out.soundEvent = out.soundEvent ?? 'cargo_thud';
        out.cameraTrauma = Math.max(out.cameraTrauma, 0.14);
        out.scarfInstability = Math.max(out.scarfInstability, 0.45);
        parcel.warningCooldown = 1.6;
      }
      parcel.shiftVel *= -0.25;
    }

    // Apply lateral pull perpendicular to character facing (right vector = (cos(yaw), -sin(yaw)))
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const pullMag = parcel.shiftOffset * TUNING.weightShiftForce * (0.45 + 0.55 * speedFactor);
    out.forceX += rightX * pullMag;
    out.forceZ += rightZ * pullMag;

    // Control drift proportional to off-center slide
    out.controlNoiseX += parcel.shiftOffset * 0.24 * speedFactor;
    out.boxTiltZ += parcel.shiftOffset * 0.26;
    out.tiltBias += parcel.shiftOffset * 0.35;

    const absShift = Math.abs(parcel.shiftOffset);
    if (absShift > 0.62) {
      out.scarfInstability = Math.max(out.scarfInstability, (absShift - 0.5) * 0.9);
      out.maxInstability = Math.max(out.maxInstability, absShift * 0.75);
      if (Math.abs(prevOffset) <= 0.62 && parcel.warningCooldown <= 0) {
        out.soundEvent = out.soundEvent ?? 'cargo_thud';
        parcel.warningCooldown = 1.4;
      }
    }
  },
};
