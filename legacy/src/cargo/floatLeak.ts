import { TUNING } from '../config/tuning';
import { VI } from '../content/vi';
import type { CargoTag } from './types';

/**
 * float_leak (Rò lực nổi):
 * Kiện hàng tự kéo bổng lên cao: giảm độ bám đường, nâng nhân vật bay cao hơn khi nhảy,
 * và nếu xếp lệch hẳn một bên (trái hoặc phải) trong khoang 2x2 sẽ kéo nghiêng hướng đi.
 * Mang Dây níu nặng (anchor_strap) sẽ ghìm hoàn toàn hiệu ứng này.
 */
export const floatLeakTag: CargoTag = {
  id: 'float_leak',
  label: VI.cargoTags.float_leak.label,
  note: VI.cargoTags.float_leak.note,

  onUpdate({ dt, speed, yaw, grounded, justJumped, parcel, grid, out }) {
    parcel.tugPhase += dt * 3.1;

    // Anchor strap completely suppresses upward float lift and traction loss
    if (grid.hasAnchorStrap) {
      out.boxLiftY = Math.max(out.boxLiftY, 0.015 * Math.abs(Math.sin(parcel.tugPhase)));
      return;
    }

    // Buoyant upward pull lowers effective gravity & boosts jump hang-time
    out.gravityScale = Math.max(0.38, out.gravityScale - TUNING.floatLeakLift);
    out.forceY += 2.6;
    out.gripMultiplier = Math.min(out.gripMultiplier, TUNING.floatLeakGripMult);

    // Visibly tugs the parcel upward on the courier's back
    out.boxLiftY = Math.max(out.boxLiftY, 0.075 + Math.sin(parcel.tugPhase) * 0.028);
    out.scarfInstability = Math.max(out.scarfInstability, grounded ? 0.22 : 0.65);

    if (justJumped) {
      // Extra buoyant pop on takeoff
      out.forceY += 22.0;
      out.soundEvent = out.soundEvent ?? 'cargo_tug';
    }

    // Slippery footing warning when sprinting/turning or floating aloft
    if ((!grounded || speed > TUNING.walkSpeed * 0.95) && parcel.warningCooldown <= 0) {
      out.warningText = out.warningText ?? VI.warnings.gripLoss;
      out.soundEvent = out.soundEvent ?? 'cargo_tug';
      parcel.warningCooldown = 3.2;
    }

    // Placement interaction: asymmetric float_leak tilts the carrier toward the lighter side
    if (grid.floatTiltSide !== 0) {
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);
      const tiltForce = grid.floatTiltSide * TUNING.floatLeakTiltForce;
      out.forceX += rightX * tiltForce;
      out.forceZ += rightZ * tiltForce;
      out.tiltBias += grid.floatTiltSide * 0.42;
      out.boxTiltZ += grid.floatTiltSide * 0.22;
      out.controlNoiseX += grid.floatTiltSide * 0.16;
    }
  },
};
