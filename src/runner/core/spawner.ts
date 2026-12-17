// Obstacle and pickup spawner for one segment (spec §8, §9, §11). Pure, seeded.
// z = metres from the segment entry in the travel direction; the commit line is at z = segmentLength.
import { GRID, OBSTACLE, ORDERS, PICKUPS, SPAWN, SPEED } from '../config/tuning';
import { Edge } from './grid';
import { hash32, mulberry32 } from './hash';
import { Lane } from './turns';

export type ObstacleKind = 'manhole' | 'barrier' | 'awning' | 'wires' | 'cart' | 'truck' | 'moto';
export type HitClass = 'low' | 'overhead' | 'full';
export type PickupKind = 'shield' | 'flash' | 'slowmo';
/** Registry: kind -> hitbox class and length along travel. */
export const OBSTACLES: Record<ObstacleKind, { cls: HitClass; len: number }> = {
  manhole: { cls: 'low', len: 1.5 }, barrier: { cls: 'low', len: 1 },
  awning: { cls: 'overhead', len: 1.5 }, wires: { cls: 'overhead', len: 0.5 },
  cart: { cls: 'full', len: 1.5 }, truck: { cls: 'full', len: OBSTACLE.truckLength },
  moto: { cls: 'full', len: 1.5 },
};
export interface Row { z: number; kind: ObstacleKind; lanes: Lane[]; len: number; moving?: boolean }
export interface PickupSlot { z: number; lane: Lane; kind: PickupKind }
export interface SpawnParams {
  seed: number; edge: Edge; direction: 1 | -1; visitCount: number; speed: number;
  routeLane: Lane | null; // lane that must stay passable on the last row (null = no junction ahead)
  orderIndex: number; // difficulty tier (0 = first order)
  dropS?: number; // drop distance from the edge's first node, when this edge holds the order
  dropLane?: Lane; // lane of the drop zone (side lane next to the door); undefined = clear every lane
  startZ?: number; // no rows before this (run start, continue, U-turn respawn)
  deadEnd?: boolean; // cul-de-sac: wall at L - 8, rows stop before it
  activePickups?: readonly PickupKind[];
}
export interface SpawnResult { rows: Row[]; pickups: PickupSlot[] }

const LANES: Lane[] = [0, 1, 2];
/** A lane is passable in a row if free, or the blocker is low (jump) or overhead (slide). */
export const isPassable = (r: Row, lane: Lane): boolean => !r.lanes.includes(lane) || OBSTACLES[r.kind].cls !== 'full';
export const passableLanes = (r: Row): Lane[] => LANES.filter((l) => isPassable(r, l));
export const rowGap = (speed: number): number => Math.max(SPAWN.minGapMeters, SPAWN.minGapSeconds * speed);
/** Consecutive rows are linked if some passable lane pair is within the lane changes available in the gap. */
export function reachable(prev: Row, next: Row, speed: number): boolean {
  const changes = Math.floor((next.z - (prev.z + prev.len)) / speed / SPAWN.laneChangeSeconds);
  return passableLanes(prev).some((p) => passableLanes(next).some((q) => Math.abs(p - q) <= changes));
}
/** Drop lane in travel terms: door on the left of travel = lane 0, right = lane 2. `side` is relative to the edge's first->second. */
export const dropLaneOf = (side: 'L' | 'R', direction: 1 | -1): Lane => ((side === 'L' ? 1 : -1) * direction > 0 ? 0 : 2);
export const dropZ = (dropS: number, direction: 1 | -1): number => (direction > 0 ? dropS : GRID.segmentLength - dropS);

const BASE_KINDS: ObstacleKind[] = ['manhole', 'barrier', 'awning', 'wires', 'cart', 'truck'];
const pickN = <T>(rng: () => number, a: readonly T[]): T => a[Math.floor(rng() * a.length)];

function makeRow(rng: () => number, z: number, p: SpawnParams, prev: Row | undefined): Row {
  const tier = p.orderIndex;
  const kinds = tier + 1 >= SPEED.motoFromOrder ? [...BASE_KINDS, 'moto' as const] : BASE_KINDS;
  let kind = pickN(rng, kinds);
  if (tier + 1 >= SPEED.comboFromOrder && z >= 45 && prev && rng() < 0.6) { // jump/slide combo near the commit line
    const want = OBSTACLES[prev.kind].cls === 'low' ? ['awning', 'wires'] : ['manhole', 'barrier'];
    if (OBSTACLES[prev.kind].cls !== 'full') kind = pickN(rng, want) as ObstacleKind;
  }
  const two = tier + 1 >= SPEED.twoLaneFromOrder && z >= 40 && OBSTACLES[kind].cls !== 'full' && rng() < 0.4;
  const first = pickN(rng, LANES);
  const lanes: Lane[] = [first];
  if (two) lanes.push(pickN(rng, LANES.filter((l) => l !== first)));
  return { z, kind, lanes: lanes.sort() as Lane[], len: OBSTACLES[kind].len, moving: kind === 'moto' || undefined };
}

export function spawnSegment(p: SpawnParams): SpawnResult {
  const rng = mulberry32(hash32(p.seed, 5, p.edge.i, p.edge.j, p.edge.v, p.direction, p.visitCount));
  const zMax = GRID.segmentLength - SPAWN.emptyBeforeCommit - (p.deadEnd ? GRID.culDeSacWallFromEnd : 0);
  const dz = p.dropS === undefined ? null : dropZ(p.dropS, p.direction);
  const gap = rowGap(p.speed);
  const rows: Row[] = [];
  let cursor = Math.max(SPAWN.emptyAfterTurn, p.startZ ?? 0);
  let first = true;
  const R = ORDERS.dropClearRadius;
  for (let guard = 0; guard < 60; guard++) {
    let z = cursor + rng() * (first ? 10 : 8);
    const prev = rows[rows.length - 1];
    const row = makeRow(rng, z, p, prev);
    if (row.kind === 'moto' && prev) z = row.z = Math.max(z, prev.z + prev.len + OBSTACLE.motoClear);
    if (row.z + row.len > zMax) { if (row.kind === 'moto' || row.z > zMax) break; cursor += 3; continue; }
    if (dz !== null && row.z < dz + R && row.z + row.len > dz - R && (p.dropLane === undefined || row.lanes.includes(p.dropLane))) { cursor = Math.max(cursor, dz + R + 0.01); continue; }
    if (prev && !reachable(prev, row, p.speed)) { cursor += 4; continue; }
    rows.push(row);
    first = false;
    cursor = row.z + row.len + gap;
    if (row.kind === 'moto') cursor = Math.max(cursor, row.z + row.len + OBSTACLE.motoClear); // edge to edge, both sides
  }
  fixRouteLane(rows, p, rng, dz);
  if (dz !== null && p.dropLane !== undefined) fixDropLane(rows, p, dz, rng);
  return { rows, pickups: placePickups(rng, rows, p, zMax, dz) };
}

/** The last row must keep the route lane passable: move a blocker off it, else drop the row. */
function fixRouteLane(rows: Row[], p: SpawnParams, rng: () => number, dz: number | null): void {
  if (p.routeLane === null || p.deadEnd) return;
  for (let last = rows[rows.length - 1]; last && !isPassable(last, p.routeLane); last = rows[rows.length - 1]) {
    const prev = rows[rows.length - 2];
    const inZone = dz !== null && last.z < dz + ORDERS.dropClearRadius && last.z + last.len > dz - ORDERS.dropClearRadius;
    const options = LANES.filter((l) => l !== p.routeLane && !(inZone && l === p.dropLane));
    const lane = pickN(rng, options);
    const moved: Row = { ...last, lanes: [lane] };
    if (last.lanes.length === 1 && (!prev || reachable(prev, moved, p.speed))) rows[rows.length - 1] = moved;
    else rows.pop();
  }
}

/** The last row before the drop zone must leave the drop lane passable: move its blocker, else drop the row. */
function fixDropLane(rows: Row[], p: SpawnParams, dz: number, rng: () => number): void {
  const idx = rows.reduce((b, r, k) => (r.z + r.len <= dz - ORDERS.dropClearRadius ? k : b), -1);
  if (idx < 0 || isPassable(rows[idx], p.dropLane!)) return;
  const prev = rows[idx - 1], next = rows[idx + 1];
  const moved: Row = { ...rows[idx], lanes: [pickN(rng, LANES.filter((l) => l !== p.dropLane))] };
  if (rows[idx].lanes.length === 1 && (!prev || reachable(prev, moved, p.speed)) && (!next || reachable(moved, next, p.speed))) rows[idx] = moved;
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
