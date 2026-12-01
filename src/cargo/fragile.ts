import { TUNING } from '../config/tuning';
import { VI } from '../content/vi';
import type { CargoTag } from './types';

/**
 * fragile (Dễ vỡ):
 * Va chạm mạnh (tiếp đất gấp hoặc đâm tường) trừ độ nguyên vẹn nặng hơn nhiều;
 * tiếp đất nhẹ dưới ngưỡng không mất một điểm nào.
 */
export const fragileTag: CargoTag = {
  id: 'fragile',
  label: VI.cargoTags.fragile.label,
  note: VI.cargoTags.fragile.note,

  onImpact({ baseDamage }) {
    if (baseDamage <= 0) return 0;
    return Math.min(48, Math.round(baseDamage * TUNING.fragileDamageMult));
  },
};
