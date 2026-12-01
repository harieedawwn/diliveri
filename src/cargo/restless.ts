import { TUNING } from '../config/tuning';
import { VI } from '../content/vi';
import type { CargoTag } from './types';

/**
 * restless (Hay quậy):
 * Mức kích động tăng dần theo thời gian, khi va đập, và tăng rất nhanh nếu xếp sát kiện Tỏa nhiệt.
 * Khi kích động >= 0.42: phát tiếng cào, rung thùng, chớp khăn và bật nút "Vỗ thùng" hoặc "Xả áp".
 * Nếu phớt lờ tới 1.0: nó húc ngang người giao hàng / làm khựng đà và gây hư hại nhẹ.
 */
export const restlessTag: CargoTag = {
  id: 'restless',
  label: VI.cargoTags.restless.label,
  note: VI.cargoTags.restless.note,

  onUpdate({ dt, yaw, parcel, grid, out }) {
    if (parcel.calmTimer > 0) {
      parcel.calmTimer = Math.max(0, parcel.calmTimer - dt);
      parcel.agitation = Math.max(0, parcel.agitation - dt * 0.45);
      return;
    }

    // Heating from adjacent temp_spike wakes restless much faster unless shielded by heat_sink
    const isHeated = grid.heatedSlots[parcel.slotIndex];
    const rateMult = isHeated ? TUNING.restlessHeatMult : 1.0;
    parcel.agitation = Math.min(1, parcel.agitation + TUNING.restlessBaseRate * rateMult * dt);

    if (parcel.agitation >= 0.36) {
      const level = (parcel.agitation - 0.36) / 0.64;
      out.boxShake = Math.max(out.boxShake, 0.35 + level * 0.65);
      out.scarfInstability = Math.max(out.scarfInstability, 0.45 + level * 0.55);
      out.maxInstability = Math.max(out.maxInstability, parcel.agitation);
      out.needsHandle = true;
      out.handleAction = parcel.handleAction;

      if (parcel.scratchCooldown <= 0) {
        out.soundEvent = out.soundEvent ?? 'cargo_scratch';
        parcel.scratchCooldown = Math.max(0.85, 2.2 - level * 1.2);
      }
      if (parcel.agitation >= 0.55 && parcel.warningCooldown <= 0) {
        out.warningText = out.warningText ?? VI.warnings.cargoShaking;
        parcel.warningCooldown = 2.8;
      }
    }

    // Ignored until boiling point -> violent shove sideways & momentum stall
    if (parcel.agitation >= 0.995) {
      const sideSign = Math.sin(parcel.tugPhase * 7.3 + parcel.slotIndex) >= 0 ? 1 : -1;
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);
      out.impulseVx += rightX * sideSign * TUNING.restlessShoveSpeed;
      out.impulseVz += rightZ * sideSign * TUNING.restlessShoveSpeed;
      out.controlNoiseX += sideSign * 0.65;
      out.integrityLoss += 9;
      out.cameraTrauma = Math.max(out.cameraTrauma, 0.45);
      out.scarfInstability = 1.0;
      out.soundEvent = 'bump';
      out.warningText = VI.warnings.cargoShaking;
      // Drop partially so player has a brief window to calm it before the next kick
      parcel.agitation = 0.52;
      parcel.warningCooldown = 2.0;
    }
  },

  onImpact({ baseDamage, parcel }) {
    // Bumps startle restless cargo even if impact was mild
    if (baseDamage > 0) {
      parcel.agitation = Math.min(1, parcel.agitation + 0.24);
    }
    return baseDamage;
  },

  onHandle({ parcel, grid, out }) {
    if (parcel.agitation < 0.15 && parcel.calmTimer <= 0) return false;
    parcel.agitation = 0;
    // Calming spray keeps restless parcels quiet for ~10s; manual pat/vent grants 3.5s breather
    parcel.calmTimer = grid.hasCalmingSpray ? TUNING.calmingSpraySec : 3.5;
    out.soundEvent = parcel.handleAction === 'vent' ? 'cargo_vent' : 'cargo_pat';
    out.cameraTrauma = Math.max(out.cameraTrauma, 0.08);
    return true;
  },
};
