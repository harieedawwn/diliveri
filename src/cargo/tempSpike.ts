import { TUNING } from '../config/tuning';
import { VI } from '../content/vi';
import type { CargoTag } from './types';

/**
 * temp_spike (Tỏa nhiệt):
 * Phát nhiệt sang các kiện xếp sát cạnh trong lưới khoang 2x2.
 * Nếu xếp sát kiện Hay quậy (restless), nó đánh thức kiện đó nhanh gấp nhiều lần;
 * xếp sát hàng thường/Dễ vỡ không có Tấm tản nhiệt (heat_sink) sẽ gây nóng ẩm và mất độ nguyên vẹn dần.
 */
export const tempSpikeTag: CargoTag = {
  id: 'temp_spike',
  label: VI.cargoTags.temp_spike.label,
  note: VI.cargoTags.temp_spike.note,

  onUpdate({ dt, parcel, grid, out }) {
    parcel.tugPhase += dt * 2.2;
    const pulse = 0.5 + 0.5 * Math.sin(parcel.tugPhase);

    // Subtle warm shimmer on the scarf even when packed safely
    out.scarfInstability = Math.max(out.scarfInstability, 0.2 + pulse * 0.14);

    // If this heat source is actively roasting an unshielded neighbour in the grid
    if (grid.hasHeatConflict) {
      out.scarfInstability = Math.max(out.scarfInstability, 0.55 + pulse * 0.25);
      out.boxShake = Math.max(out.boxShake, 0.18 + pulse * 0.15);
      out.integrityLoss += TUNING.tempSpikeDamagePerSec * dt;
      out.maxInstability = Math.max(out.maxInstability, 0.65);

      if (parcel.warningCooldown <= 0) {
        out.soundEvent = out.soundEvent ?? 'cargo_heat';
        out.warningText = out.warningText ?? VI.warnings.cargoShaking;
        parcel.warningCooldown = 3.5;
      }
    }
  },
};
