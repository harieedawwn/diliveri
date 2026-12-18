// The distance label under the turn-card icon: `…` when the next action is farther than 150 m (spec v5).
import { VI } from '../../content/vi';

export const FAR_M = 150;
export const distLabel = (m: number): string => (m > FAR_M ? VI.runner.nav.far : VI.runner.nav.meters(m));
