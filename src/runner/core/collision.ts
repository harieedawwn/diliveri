// Player vs obstacle boxes (spec §8). Pure.
import { COLLISION, GRID, OBSTACLE, PLAYER } from '../config/tuning';
import { OBSTACLES, Row } from './obstacles';

export type CollisionResult = 'none' | 'graze' | 'crash';
export interface PlayerBody {
  z: number; // along the segment (same axis as Row.z)
  laneFrom: number; laneTo: number; t: number; // lateral move laneFrom -> laneTo, progress 0..1
  y: number; // feet height above ground (m)
  sliding: boolean;
}
const rank: Record<CollisionResult, number> = { none: 0, graze: 1, crash: 2 };

/** Lateral position in metres from the street axis. */
export const lateralX = (b: PlayerBody): number => ((b.laneFrom + (b.laneTo - b.laneFrom) * b.t) - 1) * GRID.laneWidth;

/** Is the obstacle lethal at the player's current height/pose? */
export function lethal(kind: Row['kind'], y: number, sliding: boolean): boolean {
  const cls = OBSTACLES[kind].cls;
  if (cls === 'full') return true;
  if (cls === 'low') return y < (OBSTACLE.lowTop[kind] ?? 1.0) - COLLISION.lowTrim;
  return y + (sliding ? PLAYER.slideHeight : PLAYER.standHeight) > OBSTACLE.overheadBottom + COLLISION.overheadExtra;
}

/**
 * Worst result against all rows. Overlap with the lane the player is leaving (or standing in) = head-on crash;
 * overlap only with the lane being entered mid-change = side-graze.
 */
export function checkCollision(b: PlayerBody, rows: readonly Row[]): CollisionResult {
  const x = lateralX(b);
  let worst: CollisionResult = 'none';
  for (const r of rows) {
    const zc = b.z - COLLISION.hitShiftBack; // collider sits back from the courier's nose
    if (zc + PLAYER.halfDepth < r.z || zc - PLAYER.halfDepth > r.z + r.len) continue;
    if (!lethal(r.kind, b.y, b.sliding)) continue;
    for (const lane of r.lanes) {
      if (Math.abs(x - (lane - 1) * GRID.laneWidth) >= OBSTACLE.halfWidth + PLAYER.halfWidth * COLLISION.hitWidthScale) continue;
      const moving = b.laneFrom !== b.laneTo && b.t > 0 && b.t < 1;
      const res: CollisionResult = moving && lane !== b.laneFrom ? 'graze' : 'crash';
      if (rank[res] > rank[worst]) worst = res;
    }
  }
  return worst;
}

/** Second graze within the window is a crash. */
export function resolveGraze(lastGrazeAt: number | null, now: number): CollisionResult {
  return lastGrazeAt !== null && now - lastGrazeAt <= COLLISION.grazeCrashWindow ? 'crash' : 'graze';
}
/** T-stem / cul-de-sac wall: crash once the player's z reaches the wall. */
export const hitsWall = (playerZ: number, wallZ: number): boolean => playerZ + PLAYER.halfDepth >= wallZ;
/** Cul-de-sac wall position along the segment from its open end. */
export const culDeSacWallZ = (): number => GRID.segmentLength - GRID.culDeSacWallFromEnd;
