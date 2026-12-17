// Run speed curve (spec §9): start speed, per-order bump, ramp to the cap.
import { SPEED } from '../config/tuning';
/** Run speed (m/s): 12 at start, 14 from order 2, linear ramp toward the 20 cap over ~3 min of run time. */
export function speedAt(runSeconds: number, orderIndex: number): number {
  const base = orderIndex >= 1 ? SPEED.fromOrder2 : SPEED.start;
  return base + (SPEED.cap - base) * Math.min(1, Math.max(0, runSeconds) / SPEED.rampSeconds);
}
