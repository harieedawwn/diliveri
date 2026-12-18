// Segment composer (spec v2 §8): breather -> 1-3 patterns -> breather -> turn window. Pure, seeded.
import { ORDERS, SPEED } from '../../config/tuning';
import { OBSTACLES, reachable, Row, rowGap } from '../obstacles';
import { Pattern, PATTERNS } from './patterns';

export interface ComposeParams {
  speed: number; orderIndex: number;
  start: number; // first metre rows may start at
  zMax: number; // rows end before this (turn window / dead-end wall)
  dropZ: number | null; dropLane: number | undefined; // drop zone: no row in the drop lane within +-dropClearRadius
}
const MOTO_CLEAR = 25;

/** Smallest edge-to-edge gap between rows inside a pattern. */
export const innerGap = (p: Pattern): number => {
  let g = Infinity;
  for (let k = 1; k < p.rows.length; k++) g = Math.min(g, p.rows[k][0] - (p.rows[k - 1][0] + OBSTACLES[p.rows[k - 1][1]].len));
  return g;
};
const toRows = (p: Pattern, at: number): Row[] =>
  p.rows.map(([dz, kind, lanes]) => ({ z: at + dz, kind, lanes: [...lanes], len: OBSTACLES[kind].len, moving: kind === 'moto' || undefined }));

/** Is the pattern usable at this speed and order (range, difficulty, spacing, reachability)? */
export function eligible(p: Pattern, speed: number, orderIndex: number): boolean {
  if (speed < p.speed[0] || speed > p.speed[1]) return false;
  if (p.moto && orderIndex + 1 < SPEED.motoFromOrder) return false;
  if (innerGap(p) < rowGap(speed, orderIndex) - 1e-9) return false;
  const rows = toRows(p, 0);
  return rows.every((r, k) => k === 0 || reachable(rows[k - 1], r, speed));
}
const maxTag = (orderIndex: number): number => Math.min(5, orderIndex + 2);

function pick(rng: () => number, list: Pattern[]): Pattern { return list[Math.floor(rng() * list.length)]; }

export function composeRows(p: ComposeParams, rng: () => number): Row[] {
  const rows: Row[] = [];
  const hi = maxTag(p.orderIndex), lo = Math.max(1, hi - 2);
  const usable = PATTERNS.filter((x) => eligible(x, p.speed, p.orderIndex));
  const breathers = usable.filter((x) => x.breather);
  const body = usable.filter((x) => !x.breather && x.tag >= lo && x.tag <= hi);
  const gap = rowGap(p.speed, p.orderIndex);
  let cursor = p.start;

  /** Try to place `pat` at or after the cursor; true when placed. */
  const place = (pat: Pattern): boolean => {
    let at = cursor;
    const last = rows[rows.length - 1];
    if (pat.rows.length) {
      const first = pat.rows[0];
      if (last) at = Math.max(at, last.z + last.len + (pat.moto || last.kind === 'moto' ? MOTO_CLEAR : gap) - first[0]);
      if (p.dropZ !== null) { // keep the drop lane clear around the zone: shift the pattern past it
        const R = ORDERS.dropClearRadius;
        const hits = (a: number) => toRows(pat, a).some((r) => r.z < p.dropZ! + R && r.z + r.len > p.dropZ! - R && (p.dropLane === undefined || r.lanes.includes(p.dropLane as 0)));
        if (hits(at)) at = Math.max(at, p.dropZ + R + 0.01 - first[0]);
      }
    }
    const added = toRows(pat, at);
    if (at + pat.len > p.zMax + 1e-9 || added.some((r) => r.z + r.len > p.zMax + 1e-9)) return false;
    if (last && added.length && !reachable(last, added[0], p.speed)) return false;
    rows.push(...added);
    cursor = at + pat.len;
    return true;
  };

  if (breathers.length) place(pick(rng, breathers));
  const count = 1 + Math.floor(rng() * 3);
  for (let n = 0; n < count; n++) {
    for (let tries = 0; tries < 8 && body.length; tries++) if (place(pick(rng, body))) break;
  }
  if (breathers.length && rows.length) for (let tries = 0; tries < 3; tries++) if (place(pick(rng, breathers))) break;
  return rows;
}
