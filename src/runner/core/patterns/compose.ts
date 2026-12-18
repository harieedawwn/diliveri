// Segment composer (spec v2 §8 + v5): breather -> 1-3 set pieces/patterns -> breather -> turn window. Pure, seeded.
// Themes pick the patterns (set pieces boosted on their theme); rules.ts vets every placement.
import { ORDERS } from '../../config/tuning';
import { OBSTACLES, reachable, Row, rowGap } from '../obstacles';
import { Pattern, PATTERNS } from './patterns';
import { MOTO_CLEAR, Theme, THEME_BOOST, violations } from './rules';

export interface ComposeParams {
  speed: number; orderIndex: number;
  theme: Theme;
  start: number; // first metre rows may start at
  zMax: number; // rows end before this (turn window / dead-end wall)
  dropZ: number | null; dropLane: number | undefined; // drop zone: no row in the drop lane within +-dropClearRadius
}

/** Smallest edge-to-edge gap between rows inside a pattern. */
export const innerGap = (p: Pattern): number => {
  let g = Infinity;
  for (let k = 1; k < p.rows.length; k++) g = Math.min(g, p.rows[k][0] - (p.rows[k - 1][0] + OBSTACLES[p.rows[k - 1][1]].len));
  return g;
};
const toRows = (p: Pattern, at: number): Row[] =>
  p.rows.map(([dz, kind, lanes]) => ({ z: at + dz, kind, lanes: [...lanes], len: OBSTACLES[kind].len, moving: kind === 'moto' || undefined }));

/** Is the pattern usable on this theme at this speed and order (theme, rules, spacing, reachability)? */
export function eligible(p: Pattern, speed: number, orderIndex: number, theme: Theme = 'plain'): boolean {
  if (speed < p.speed[0] || speed > p.speed[1]) return false;
  if (p.themes && !p.themes.includes(theme)) return false;
  if (innerGap(p) < rowGap(speed, orderIndex) - 1e-9) return false;
  const rows = toRows(p, 0);
  if (violations(rows, theme, orderIndex).length) return false;
  return rows.every((r, k) => k === 0 || reachable(rows[k - 1], r, speed));
}
const maxTag = (orderIndex: number): number => Math.min(5, orderIndex + 2);

function pick(rng: () => number, list: Pattern[], theme: Theme): Pattern {
  const w = (p: Pattern): number => (p.themes?.includes(theme) || p.boost?.includes(theme) ? THEME_BOOST : 1);
  let r = rng() * list.reduce((s, p) => s + w(p), 0);
  for (const p of list) { r -= w(p); if (r < 0) return p; }
  return list[list.length - 1];
}

export function composeRows(p: ComposeParams, rng: () => number): Row[] {
  const rows: Row[] = [];
  const hi = maxTag(p.orderIndex), lo = Math.max(1, hi - 2);
  const usable = PATTERNS.filter((x) => eligible(x, p.speed, p.orderIndex, p.theme));
  const breathers = usable.filter((x) => x.breather);
  // set pieces are context, not difficulty: they ignore the lower tag bound (a lone parked truck still fits a hard order)
  const body = usable.filter((x) => !x.breather && x.tag <= hi && (x.tag >= lo || !!x.themes));
  const gap = rowGap(p.speed, p.orderIndex);
  let cursor = p.start;

  /** Does the pattern fit at `at`: inside the segment, clear of the drop lane, reachable, and every rule holds with the rows so far? */
  const fits = (pat: Pattern, at: number): boolean => {
    const added = toRows(pat, at), last = rows[rows.length - 1];
    if (at + pat.len > p.zMax + 1e-9 || added.some((r) => r.z + r.len > p.zMax + 1e-9)) return false;
    if (p.dropZ !== null) {
      const R = ORDERS.dropClearRadius;
      if (added.some((r) => r.z < p.dropZ! + R && r.z + r.len > p.dropZ! - R && (p.dropLane === undefined || r.lanes.includes(p.dropLane as 0)))) return false;
    }
    if (last && added.length && !reachable(last, added[0], p.speed)) return false;
    return !violations([...rows, ...added], p.theme, p.orderIndex).length;
  };

  /** Try to place `pat` at or after the cursor (sliding forward to satisfy the rules); true when placed. */
  const place = (pat: Pattern): boolean => {
    const last = rows[rows.length - 1];
    let at = cursor;
    if (pat.rows.length && last) at = Math.max(at, last.z + last.len + (pat.moto || last.kind === 'moto' ? MOTO_CLEAR : gap) - pat.rows[0][0]);
    for (; at + pat.len <= p.zMax + 1e-9; at += 0.5) {
      if (!fits(pat, at)) continue;
      rows.push(...toRows(pat, at));
      cursor = at + pat.len;
      return true;
    }
    return false;
  };

  const rest = (): void => { const b = pick(rng, breathers, p.theme); if (b.rows.length) place(b); }; // an empty breather is just room: it costs no metres
  if (breathers.length) rest();
  const count = 1 + Math.floor(rng() * 3);
  for (let n = 0; n < count; n++) {
    for (let tries = 0; tries < 8 && body.length; tries++) if (place(pick(rng, body, p.theme))) break;
  }
  if (breathers.length && rows.length) for (let tries = 0; tries < 3; tries++) { const b = pick(rng, breathers, p.theme); if (!b.rows.length || place(b)) break; }
  return rows;
}
