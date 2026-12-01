import { TUNING } from '../config/tuning';
import { VI } from '../content/vi';
import type { CargoTag } from './types';

/**
 * keep_moving (Cấm dừng):
 * Đứng yên lâu hơn 3 giây sẽ tích tụ bất ổn: thùng rung, khăn choàng chớp ấm,
 * hiện cảnh báo "Thùng sau đang rung" và giảm dần độ nguyên vẹn cho tới khi đi tiếp.
 */
export const keepMovingTag: CargoTag = {
  id: 'keep_moving',
  label: VI.cargoTags.keep_moving.label,
  note: VI.cargoTags.keep_moving.note,

  onUpdate({ dt, speed, parcel, out }) {
    const isStopped = speed < 0.45;
    if (isStopped) {
      parcel.stillTimer = Math.min(12, parcel.stillTimer + dt);
    } else {
      // Moving recovers stability briskly so players feel instant relief when walking again
      parcel.stillTimer = Math.max(0, parcel.stillTimer - dt * 2.4);
    }

    const grace = TUNING.keepMovingGraceSec;
    if (parcel.stillTimer <= grace * 0.65) return;

    // Early quiver warning between 2s and 3s
    if (parcel.stillTimer <= grace) {
      const ramp = (parcel.stillTimer - grace * 0.65) / (grace * 0.35);
      out.boxShake = Math.max(out.boxShake, ramp * 0.35);
      out.scarfInstability = Math.max(out.scarfInstability, ramp * 0.45);
      out.maxInstability = Math.max(out.maxInstability, ramp * 0.4);
      return;
    }

    // Past 3 seconds standing still: instability surges and integrity ticks down
    const overSec = parcel.stillTimer - grace;
    const severity = Math.min(1, 0.45 + overSec * 0.28);
    out.boxShake = Math.max(out.boxShake, severity);
    out.scarfInstability = Math.max(out.scarfInstability, Math.max(0.7, severity));
    out.maxInstability = Math.max(out.maxInstability, severity);
    out.integrityLoss += TUNING.keepMovingDamagePerSec * dt;

    if (parcel.warningCooldown <= 0) {
      out.warningText = out.warningText ?? VI.warnings.cargoShaking;
      out.soundEvent = out.soundEvent ?? 'cargo_thud';
      out.cameraTrauma = Math.max(out.cameraTrauma, 0.14);
      parcel.warningCooldown = 2.4;
    }
  },
};
