// Obstacle registry and row rules (spec §8 + v2 §8). Pure; spawner and the pattern composer share it.
import { OBSTACLE, SPAWN } from '../config/tuning';
import type { Lane } from './turns';

export type ObstacleKind = 'manhole' | 'barrier' | 'awning' | 'gate' | 'cart' | 'truck' | 'moto';
export type HitClass = 'low' | 'overhead' | 'full';
/** Registry: kind -> hitbox class and length along travel. `gate` = height-limit gate of a construction diversion. */
export const OBSTACLES: Record<ObstacleKind, { cls: HitClass; len: number }> = {
  manhole: { cls: 'low', len: 1.5 }, barrier: { cls: 'low', len: 1 },
  awning: { cls: 'overhead', len: 1.5 }, gate: { cls: 'overhead', len: 1 },
  cart: { cls: 'full', len: 1.5 }, truck: { cls: 'full', len: OBSTACLE.truckLength },
  moto: { cls: 'full', len: 1.5 },
};
export interface Row { z: number; kind: ObstacleKind; lanes: Lane[]; len: number; moving?: boolean }

const LANES: Lane[] = [0, 1, 2];
/** A lane is passable in a row if free, or the blocker is low (jump) or overhead (slide). */
export const isPassable = (r: Row, lane: Lane): boolean => !r.lanes.includes(lane) || OBSTACLES[r.kind].cls !== 'full';
export const passableLanes = (r: Row): Lane[] => LANES.filter((l) => isPassable(r, l));
/** Reaction-time gap between rows: speed x 0.7 s, speed x 0.55 s from the 4th order (v2 §8). */
export const rowGap = (speed: number, orderIndex = 0): number =>
  Math.max(SPAWN.minGapMeters, speed * (orderIndex >= SPAWN.lateGapFromIndex ? SPAWN.minGapSecondsLate : SPAWN.minGapSeconds));
/** Lane changes that fit in `gap` metres at `speed`. */
export const laneChanges = (gap: number, speed: number): number => Math.floor(gap / speed / SPAWN.laneChangeSeconds + 1e-9);
/** Consecutive rows are linked if some passable lane pair is within the lane changes available in the gap. */
export function reachable(prev: Row, next: Row, speed: number): boolean {
  const changes = laneChanges(next.z - (prev.z + prev.len), speed);
  return passableLanes(prev).some((p) => passableLanes(next).some((q) => Math.abs(p - q) <= changes));
}
