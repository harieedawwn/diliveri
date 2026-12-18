// Per-run world memory (spec v4 "U-turn keeps the world"): obstacle rows, pickups and coins of every street the courier
// touched, kept in ONE direction-agnostic record per edge (canonical = travel direction +1). A Seg holds copies in its own
// travel frame (z from its entry, lane 0 = left of travel); `save` copies state back (same indices), `derive` mirrors it
// for the other direction. Pure, no allocation outside segment changes.
import { GRID, ORDERS } from '../config/tuning';
import { dropLaneOf, dropZ } from '../core/spawner';
import { isPassable } from '../core/obstacles';
import type { Lane } from '../core/turns';
import type { Seg, SimCoin, SimPickup, SimRow } from './segment';

const L = GRID.segmentLength;
export interface Rec { rows: SimRow[]; pickups: SimPickup[]; coins: SimCoin[] }
type Arrays = Pick<Seg, 'rows' | 'pickups' | 'coins'>;

const mirrorRow = (r: SimRow): SimRow => ({ z: L - r.z - r.len, kind: r.kind, lanes: r.lanes.map((l) => (2 - l) as Lane).sort(), len: r.len, moving: r.moving });
const mirrorPick = (p: SimPickup): SimPickup => ({ z: L - p.z, lane: (2 - p.lane) as Lane, kind: p.kind, taken: p.taken });
const mirrorCoin = (c: SimCoin): SimCoin => ({ z: L - c.z, lane: 2 - c.lane, taken: c.taken });
const mirror = (a: Arrays | Rec): Arrays => ({ rows: a.rows.map(mirrorRow), pickups: a.pickups.map(mirrorPick), coins: a.coins.map(mirrorCoin) });
const copyRows = (a: SimRow[]) => a.map((r) => ({ ...r, lanes: [...r.lanes] as Lane[] }));

export class SegStore {
  private map = new Map<string, Rec>();
  clear(): void { this.map.clear(); }
  has(key: string): boolean { return this.map.has(key); }
  get size(): number { return this.map.size; }

  /** Remember a freshly spawned segment (arrays in its travel frame). */
  put(key: string, dir: 1 | -1, a: Arrays): void {
    const c = dir === 1 ? { rows: copyRows(a.rows), pickups: a.pickups.map((p) => ({ ...p })), coins: a.coins.map((c) => ({ ...c })) } : mirror(a);
    this.map.set(key, c);
  }
  /** Arrays for entering the street in direction `dir`: restored state, same objects only if the direction matches. */
  derive(key: string, dir: 1 | -1): Arrays | null {
    const c = this.map.get(key);
    if (!c) return null;
    return dir === 1 ? { rows: copyRows(c.rows), pickups: c.pickups.map((p) => ({ ...p })), coins: c.coins.map((x) => ({ ...x })) } : mirror(c);
  }
  /** Copy a Seg's mutable state (taken, shield-cleared lanes, moving z) back to its record. Indices are kept by `derive`. */
  save(seg: Seg): void {
    const c = this.map.get(seg.key);
    if (!c || seg.rows.length !== c.rows.length || seg.pickups.length !== c.pickups.length || seg.coins.length !== c.coins.length) return;
    const back = seg.dir === 1 ? seg : mirror(seg);
    for (let k = 0; k < c.rows.length; k++) c.rows[k] = back.rows[k];
    for (let k = 0; k < c.pickups.length; k++) c.pickups[k] = back.pickups[k];
    for (let k = 0; k < c.coins.length; k++) c.coins[k] = back.coins[k];
  }
}

/** U-turn / re-entry: no rows before `startZ` and no moving motos (spec v4). Rows are emptied, not removed, so indices stay aligned. */
export function clearForReentry(seg: Seg, startZ: number): void {
  for (const r of seg.rows) if (r.moving || r.z < startZ) { r.lanes = []; r.moving = false; }
}

/** A street met from the other end: its old start zone is now the turn window, so rows there are emptied (spec v2 §3: the window is clear). */
export function clearTurnWindow(seg: Seg, zMax: number): void {
  for (const r of seg.rows) if (r.z + r.len > zMax) { r.lanes = []; r.moving = false; }
}

/** The last row before the junction must leave the route lane passable (spec §8); a street met from the other end gets that guarantee by emptying it. */
export function clearRouteLane(seg: Seg, lane: Lane | null): void {
  if (lane === null || seg.deadEnd) return;
  for (;;) { // empty blockers from the end until the last live row leaves the lane passable (a row before it may block too)
    let last: SimRow | null = null;
    for (const r of seg.rows) if (r.lanes.length && (!last || r.z > last.z)) last = r;
    if (!last || isPassable(last, lane)) return;
    last.lanes = [];
  }
}

/** The new order's drop zone: the drop lane is kept clear within the drop radius (spec §7), also in streets that were spawned before the order existed. */
export function clearDropZone(seg: Seg, drop: { dropS: number; side: 'L' | 'R' } | null): void {
  if (!drop) return;
  const z = dropZ(drop.dropS, seg.dir), lane = dropLaneOf(drop.side, seg.dir), R = ORDERS.dropClearRadius;
  for (const r of seg.rows) if (r.z < z + R && r.z + r.len > z - R && r.lanes.includes(lane)) r.lanes = [];
}
