// Obstacle placement rules (spec v5 "intelligent placement"). DATA first: composer and property tests both read these tables.
// Rows are sorted by z. Gaps are edge to edge along travel (next.z - (prev.z + prev.len)).
import { OBSTACLE, SPEED } from '../../config/tuning';
import type { Edge } from '../grid';
import { hash32 } from '../hash';
import type { ObstacleKind, Row } from '../obstacles';
import type { Lane } from '../turns';

/** Segment theme: what the street is dressed as; gates which kinds and set pieces may appear. */
export type Theme = 'plain' | 'construction' | 'market' | 'parked' | 'traffic';
export const THEMES: readonly Theme[] = ['plain', 'construction', 'market', 'parked', 'traffic'];

export interface KindRule {
  minGap: number; // m between two rows of this kind
  gapIn?: Partial<Record<Theme, number>>; // theme overrides of minGap
  lanes: number; // max lanes of one row
  lanesIn?: Partial<Record<Theme, number>>; // theme overrides (2-lane variants: barrier/gate in construction, cart "market jam", awning in market)
  fromOrder: number; // first order index (0-based) the kind may appear
  edgeIn: readonly Theme[]; // themes where the kind stays in the edge lanes 0/2 (a 2-lane row is then [0, 2], the middle open)
}
const ALL = THEMES, NONE: readonly Theme[] = [];
export const KIND_RULES: Record<ObstacleKind, KindRule> = {
  manhole: { minGap: 10, lanes: 2, fromOrder: 0, edgeIn: NONE },
  barrier: { minGap: 18, lanes: 1, lanesIn: { construction: 2 }, fromOrder: 0, edgeIn: NONE },
  gate: { minGap: 18, lanes: 1, lanesIn: { construction: 2 }, fromOrder: 1, edgeIn: NONE },
  awning: { minGap: 10, lanes: 1, lanesIn: { market: 2 }, fromOrder: 0, edgeIn: NONE },
  cart: { minGap: 12, gapIn: { market: 0 }, lanes: 1, lanesIn: { market: 2 }, fromOrder: 0, edgeIn: ['market'] },
  truck: { minGap: 30, lanes: 1, fromOrder: 1, edgeIn: ALL },
  moto: { minGap: 0, lanes: 1, fromOrder: SPEED.motoFromOrder - 1, edgeIn: NONE },
};
/** Kinds each theme may use (set pieces add context on top; "plain" streets take anything single-lane). */
export const THEME_KINDS: Record<Theme, readonly ObstacleKind[]> = {
  plain: ['manhole', 'barrier', 'gate', 'awning', 'cart', 'truck', 'moto'],
  construction: ['manhole', 'barrier', 'gate'],
  market: ['manhole', 'awning', 'cart'],
  parked: ['manhole', 'barrier', 'truck'],
  traffic: ['manhole', 'barrier', 'awning', 'moto'],
};
/** [a, b]: b may not be the next row after a. */
export const FORBID_NEXT: ReadonlyArray<readonly [ObstacleKind, ObstacleKind]> = [['gate', 'gate']];
/** [a, b, metres]: no a-row and b-row closer than this in z (in either order), e.g. a truck beside a cart. */
export const FORBID_NEAR: ReadonlyArray<readonly [ObstacleKind, ObstacleKind, number]> = [['truck', 'cart', 14]];
/** Rows in a moto's neighbourhood: nothing within this of it (alone in its lane). */
export const MOTO_CLEAR = OBSTACLE.motoClear;
/** Weighted pick: a set piece boosted for the segment's theme is this many times likelier than a generic pattern. */
export const THEME_BOOST = 3;

/** Theme of a street. Market = the dressing the art shows (lantern strings on one road variant in four, see art/streetLayout roadLayout);
 *  the rest are seeded by the street itself. */
const THEME_ODDS: ReadonlyArray<readonly [Theme, number]> = [['construction', 0.2], ['parked', 0.2], ['traffic', 0.15]]; // remainder = plain
export function themeOf(seed: number, edge: Edge): Theme {
  if (hash32(seed, 12, edge.i, edge.j, edge.v) % 4 === 0) return 'market'; // same hash as scene/layout's road variant
  let r = (hash32(seed, 17, edge.i, edge.j, edge.v) % 10000) / 10000;
  for (const [t, p] of THEME_ODDS) { if (r < p) return t; r -= p; }
  return 'plain';
}

export const maxLanes = (kind: ObstacleKind, theme: Theme): number => KIND_RULES[kind].lanesIn?.[theme] ?? KIND_RULES[kind].lanes;
export const minGapOf = (kind: ObstacleKind, theme: Theme): number => KIND_RULES[kind].gapIn?.[theme] ?? KIND_RULES[kind].minGap;
export const edgeOnly = (kind: ObstacleKind, theme: Theme): boolean => KIND_RULES[kind].edgeIn.includes(theme);
/** May a row of `kind` sit in `lane` (lane-only part of the rules; used when the spawner moves a blocker)? */
export const laneAllowed = (kind: ObstacleKind, lane: Lane, theme: Theme): boolean => !(edgeOnly(kind, theme) && lane === 1);
export const kindAllowed = (kind: ObstacleKind, theme: Theme, orderIndex: number): boolean =>
  THEME_KINDS[theme].includes(kind) && orderIndex >= KIND_RULES[kind].fromOrder;

/** Every rule the rows break (empty = clean). Rows sorted by z. */
export function violations(rows: readonly Row[], theme: Theme, orderIndex: number): string[] {
  const out: string[] = [];
  const lastOf = new Map<ObstacleKind, Row>();
  rows.forEach((r, k) => {
    const id = `${r.kind}@${r.z.toFixed(1)}`;
    if (!kindAllowed(r.kind, theme, orderIndex)) out.push(`${id}: kind not allowed in ${theme} at order ${orderIndex}`);
    if (r.lanes.length > maxLanes(r.kind, theme)) out.push(`${id}: ${r.lanes.length} lanes > ${maxLanes(r.kind, theme)}`);
    if (r.lanes.some((l) => !laneAllowed(r.kind, l, theme))) out.push(`${id}: must stay in an edge lane`);
    const prevSame = lastOf.get(r.kind);
    if (prevSame && r.kind !== 'moto' && r.z - (prevSame.z + prevSame.len) < minGapOf(r.kind, theme) - 1e-9) out.push(`${id}: same-kind gap ${(r.z - prevSame.z - prevSame.len).toFixed(1)} < ${minGapOf(r.kind, theme)}`);
    lastOf.set(r.kind, r);
    const prev = rows[k - 1];
    if (prev && FORBID_NEXT.some(([a, b]) => a === prev.kind && b === r.kind)) out.push(`${id}: ${r.kind} directly after ${prev.kind}`);
    for (let j = 0; j < k; j++) {
      const q = rows[j], gap = r.z - (q.z + q.len);
      if (FORBID_NEAR.some(([a, b, d]) => ((a === q.kind && b === r.kind) || (b === q.kind && a === r.kind)) && gap < d)) out.push(`${id}: too close to ${q.kind}@${q.z.toFixed(1)}`);
      if ((q.kind === 'moto' || r.kind === 'moto') && gap < MOTO_CLEAR - 1e-9) out.push(`${id}: moto needs ${MOTO_CLEAR} m clear of ${q.kind}@${q.z.toFixed(1)}`);
    }
  });
  return out;
}
