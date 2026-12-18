// Obstacle and pickup spawner for one segment (spec §8, §9, §11). Pure, seeded.
// z = metres from the segment entry in the travel direction; the commit line is at z = segmentLength.
import { GRID, ORDERS, PICKUPS, SPAWN } from '../config/tuning';
import { CoinSlot, placeCoins } from './coins';
import { isPassable, reachable, Row } from './obstacles';
export * from './obstacles';
import { composeRows } from './patterns/compose';
import { laneAllowed, Theme, themeOf } from './patterns/rules';
import { Edge } from './grid';
import { hash32, mulberry32 } from './hash';
import { Lane } from './turns';

export type PickupKind = 'shield' | 'flash' | 'slowmo';
export interface PickupSlot { z: number; lane: Lane; kind: PickupKind }
export interface SpawnParams {
  seed: number; edge: Edge; direction: 1 | -1; visitCount: number; speed: number;
  routeLane: Lane | null; // lane that must stay passable on the last row (null = no junction ahead)
  orderIndex: number; // difficulty tier (0 = first order)
  dropS?: number; // drop distance from the edge's first node, when this edge holds the order
  dropLane?: Lane; // lane of the drop zone (side lane next to the door); undefined = clear every lane
  startZ?: number; // no rows before this (run start, U-turn respawn)
  deadEnd?: boolean; // cul-de-sac: wall at L - 8, rows stop before it
  activePickups?: readonly PickupKind[];
}
export interface SpawnResult { rows: Row[]; pickups: PickupSlot[]; coins: CoinSlot[]; theme: Theme }

const LANES: Lane[] = [0, 1, 2];
/** Drop lane in travel terms: door on the left of travel = lane 0, right = lane 2. `side` is relative to the edge's first->second. */
export const dropLaneOf = (side: 'L' | 'R', direction: 1 | -1): Lane => ((side === 'L' ? 1 : -1) * direction > 0 ? 0 : 2);
export const dropZ = (dropS: number, direction: 1 | -1): number => (direction > 0 ? dropS : GRID.segmentLength - dropS);

const pickN = <T>(rng: () => number, a: readonly T[]): T => a[Math.floor(rng() * a.length)];
/** Obstacle-free metres before the commit line: the turn window (v2 §3). */
export const turnWindow = (speed: number): number => Math.max(SPAWN.turnWindowMin, speed * SPAWN.turnWindowSeconds);

export function spawnSegment(p: SpawnParams): SpawnResult {
  const rng = mulberry32(hash32(p.seed, 5, p.edge.i, p.edge.j, p.edge.v, p.direction, p.visitCount));
  const zMax = GRID.segmentLength - turnWindow(p.speed) - (p.deadEnd ? GRID.culDeSacWallFromEnd : 0);
  const dz = p.dropS === undefined ? null : dropZ(p.dropS, p.direction);
  const start = Math.max(SPAWN.emptyAfterTurn, p.startZ ?? 0);
  const theme = themeOf(p.seed, p.edge);
  const rows = composeRows({ theme, speed: p.speed, orderIndex: p.orderIndex, start, zMax, dropZ: dz, dropLane: p.dropLane }, rng);
  fixRouteLane(rows, p, rng, dz, theme);
  if (dz !== null && p.dropLane !== undefined) fixDropLane(rows, p, dz, rng, theme);
  const pickups = placePickups(rng, rows, p, zMax, dz);
  const coins = placeCoins(rows, { speed: p.speed, routeLane: p.deadEnd ? null : p.routeLane, start, end: GRID.segmentLength - 6 });
  return { rows, pickups, coins, theme };
}

/** The last row must keep the route lane passable: move a blocker off it, else drop the row. */
function fixRouteLane(rows: Row[], p: SpawnParams, rng: () => number, dz: number | null, theme: Theme): void {
  if (p.routeLane === null || p.deadEnd) return;
  for (let last = rows[rows.length - 1]; last && !isPassable(last, p.routeLane); last = rows[rows.length - 1]) {
    const prev = rows[rows.length - 2];
    const inZone = dz !== null && last.z < dz + ORDERS.dropClearRadius && last.z + last.len > dz - ORDERS.dropClearRadius;
    const options = LANES.filter((l) => l !== p.routeLane && !(inZone && l === p.dropLane) && laneAllowed(last.kind, l, theme));
    if (!options.length) { rows.pop(); continue; }
    const lane = pickN(rng, options);
    const moved: Row = { ...last, lanes: [lane] };
    if (last.lanes.length === 1 && (!prev || reachable(prev, moved, p.speed))) rows[rows.length - 1] = moved;
    else rows.pop();
  }
}

/** The last row before the drop zone must leave the drop lane passable: move its blocker, else drop the row. */
function fixDropLane(rows: Row[], p: SpawnParams, dz: number, rng: () => number, theme: Theme): void {
  const idx = rows.reduce((b, r, k) => (r.z + r.len <= dz - ORDERS.dropClearRadius ? k : b), -1);
  if (idx < 0 || isPassable(rows[idx], p.dropLane!)) return;
  const prev = rows[idx - 1], next = rows[idx + 1];
  const options = LANES.filter((l) => l !== p.dropLane && !(idx === rows.length - 1 && !p.deadEnd && l === p.routeLane) && laneAllowed(rows[idx].kind, l, theme));
  const moved: Row = { ...rows[idx], lanes: options.length ? [pickN(rng, options)] : [] };
  if (options.length && rows[idx].lanes.length === 1 && (!prev || reachable(prev, moved, p.speed)) && (!next || reachable(moved, next, p.speed))) rows[idx] = moved;
  else rows.splice(idx, 1);
}

function placePickups(rng: () => number, rows: Row[], p: SpawnParams, zMax: number, dz: number | null): PickupSlot[] {
  if (rng() >= PICKUPS.perSegment) return [];
  const free = (['shield', 'flash', 'slowmo'] as PickupKind[]).filter((k) => !p.activePickups?.includes(k));
  if (!free.length) return [];
  const lo = Math.max(18, p.startZ ?? 0);
  const marks = [lo, ...rows.flatMap((r) => [r.z, r.z + r.len]), zMax].sort((a, b) => a - b);
  let best: { z: number; span: number; lanes: Lane[] } | null = null;
  for (let k = 0; k + 1 < marks.length; k += 2) { // gaps between consecutive rows
    const a = marks[k], b = marks[k + 1], z = (a + b) / 2;
    if (b - a < 6 || z < lo || z > zMax || (dz !== null && Math.abs(z - dz) < 3)) continue;
    const near = rows.filter((r) => Math.abs(r.z - z) < 20);
    const lanes = LANES.filter((l) => near.every((r) => !r.lanes.includes(l)));
    if (lanes.length && (!best || b - a > best.span)) best = { z, span: b - a, lanes };
  }
  return best ? [{ z: best.z, lane: pickN(rng, best.lanes), kind: pickN(rng, free) }] : [];
}
