// Tip coins (`xu tip`, spec v2 §8): a line along the safe path through the rows, ending in the route lane. Pure.
import { COINS, GRID } from '../config/tuning';
import { laneChanges, Row } from './obstacles';
import type { Lane } from './turns';

export interface CoinSlot { z: number; lane: Lane }
export interface LiveCoin { z: number; lane: number; taken: boolean }
export interface CoinParams { speed: number; routeLane: Lane | null; start: number; end: number }
const LANES: Lane[] = [0, 1, 2];

/** Lane per row of the cheapest feasible path over lanes that are free in each row; null if none. */
function safePath(rows: readonly Row[], p: CoinParams, target: Lane | null): Lane[] | null {
  const n = rows.length;
  const cost: number[][] = [], from: number[][] = [];
  for (let k = 0; k < n; k++) {
    cost.push([Infinity, Infinity, Infinity]); from.push([-1, -1, -1]);
    for (const l of LANES) {
      if (rows[k].lanes.includes(l)) continue;
      if (k === 0) { cost[k][l] = Math.abs(l - 1); continue; }
      const changes = laneChanges(rows[k].z - (rows[k - 1].z + rows[k - 1].len), p.speed);
      for (const q of LANES) {
        const c = cost[k - 1][q] + Math.abs(l - q);
        if (Math.abs(l - q) <= changes && c < cost[k][l]) { cost[k][l] = c; from[k][l] = q; }
      }
    }
  }
  const endChanges = laneChanges(p.end - (rows[n - 1].z + rows[n - 1].len), p.speed);
  let best: Lane | null = null, bestCost = Infinity;
  for (const l of LANES) {
    const c = cost[n - 1][l] + (target === null ? 0 : Math.abs(l - target));
    if (cost[n - 1][l] < Infinity && (target === null || Math.abs(l - target) <= endChanges) && c < bestCost) { best = l; bestCost = c; }
  }
  if (best === null) return null;
  const path: Lane[] = new Array(n);
  for (let k = n - 1, l: number = best; k >= 0; l = from[k][l], k--) path[k] = l as Lane;
  return path;
}

/** Is a coin at (z, lane) inside an obstacle's hitbox (plus margin)? Motos sweep their whole lane toward the courier. */
const blocked = (rows: readonly Row[], z: number, lane: number): boolean =>
  rows.some((r) => r.lanes.includes(lane as Lane) && z <= r.z + r.len + COINS.hitMargin && (r.moving || z >= r.z - COINS.hitMargin));

export function placeCoins(rows: readonly Row[], p: CoinParams): CoinSlot[] {
  const target = p.routeLane;
  const path = rows.length ? (safePath(rows, p, target) ?? safePath(rows, p, null)) : [];
  if (!path) return [];
  // waypoints: (z where the lane is held until, lane held, z where the next change must be done)
  const wp: { z0: number; z1: number; lane: number }[] = [];
  if (rows.length) {
    wp.push({ z0: p.start, z1: rows[0].z - COINS.hitMargin, lane: path[0] });
    rows.forEach((r, k) => wp.push({ z0: r.z - COINS.hitMargin, z1: r.z + r.len + COINS.hitMargin, lane: path[k] }));
  } else wp.push({ z0: p.start, z1: p.start + 8, lane: 1 });
  wp.push({ z0: p.end - 4, z1: p.end, lane: target ?? wp[wp.length - 1].lane });
  const out: CoinSlot[] = [];
  for (let z = p.start + 2; z <= p.end; z += COINS.spacing) {
    let k = 0;
    while (k + 1 < wp.length && z >= wp[k + 1].z0) k++;
    const a = wp[k], b = wp[Math.min(k + 1, wp.length - 1)];
    let lane = a.lane;
    if (b !== a && z > a.z1) { // between held spans: step one lane at a time across the open stretch
      const steps = Math.abs(b.lane - a.lane), t = (z - a.z1) / Math.max(1e-6, b.z0 - a.z1);
      lane = a.lane + Math.sign(b.lane - a.lane) * Math.min(steps, Math.floor(t * (steps + 1)));
    }
    if (!blocked(rows, z, lane)) out.push({ z, lane: lane as Lane });
  }
  return out;
}

/** Take every coin within reach of the courier (z along the street, lat across, metres). Returns how many. */
export function collectCoins(coins: LiveCoin[], z: number, lat: number): number {
  let n = 0;
  for (let k = 0; k < coins.length; k++) {
    const c = coins[k];
    if (c.taken || Math.abs(c.z - z) > COINS.radiusZ || Math.abs((c.lane - 1) * GRID.laneWidth - lat) > COINS.magnet) continue;
    c.taken = true; n++;
  }
  return n;
}
