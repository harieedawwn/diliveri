// City grid (spec §4). Pure function of (seed, i, j).
import { GRID } from '../config/tuning';
import { hash01 } from './hash';

export type Heading = 'N' | 'E' | 'S' | 'W';
export const HEADINGS: readonly Heading[] = ['N', 'E', 'S', 'W'];
export interface Node { i: number; j: number }
/** Canonical edge: from (i,j) to (i+1,j) when v=0, to (i,j+1) when v=1. */
export interface Edge { i: number; j: number; v: 0 | 1 }
export type EdgeState = { kind: 'closed' } | { kind: 'open' } | { kind: 'culDeSac'; openFrom: Node };

const VEC: Record<Heading, [number, number]> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
const idx = (h: Heading) => HEADINGS.indexOf(h);
export const left = (h: Heading): Heading => HEADINGS[(idx(h) + 3) % 4];
export const right = (h: Heading): Heading => HEADINGS[(idx(h) + 1) % 4];
export const back = (h: Heading): Heading => HEADINGS[(idx(h) + 2) % 4];
export const step = (n: Node, h: Heading): Node => ({ i: n.i + VEC[h][0], j: n.j + VEC[h][1] });
export const nodeKey = (n: Node): string => `${n.i},${n.j}`;
export const sameNode = (a: Node, b: Node): boolean => a.i === b.i && a.j === b.j;
export const headingBetween = (a: Node, b: Node): Heading | null =>
  HEADINGS.find((h) => { const s = step(a, h); return s.i === b.i && s.j === b.j; }) ?? null;
const mod = (x: number, m: number) => ((x % m) + m) % m;

export function edgeBetween(a: Node, b: Node): Edge | null {
  if (a.j === b.j && Math.abs(a.i - b.i) === 1) return { i: Math.min(a.i, b.i), j: a.j, v: 0 };
  if (a.i === b.i && Math.abs(a.j - b.j) === 1) return { i: a.i, j: Math.min(a.j, b.j), v: 1 };
  return null;
}
export const edgeOf = (n: Node, h: Heading): Edge => edgeBetween(n, step(n, h))!;
export const edgeEnds = (e: Edge): [Node, Node] => [{ i: e.i, j: e.j }, e.v === 0 ? { i: e.i + 1, j: e.j } : { i: e.i, j: e.j + 1 }];
export const edgeKey = (e: Edge): string => `${e.i},${e.j},${e.v}`;
export const isAvenue = (e: Edge): boolean => (e.v === 0 ? mod(e.j, GRID.avenueEvery) === 0 : mod(e.i, GRID.avenueEvery) === 0);

/** A node's side streets on one axis open or close together, so streets run on without a junction (spec v2 §4). */
const sealed = (seed: number, n: Node, axis: 0 | 1): boolean =>
  hash01(seed, 6 + axis, axis === 1 ? n.i : Math.floor(n.i / GRID.sealRun), axis === 1 ? Math.floor(n.j / GRID.sealRun) : n.j) < GRID.sealP;
/** Edge closed because an end node has sealed the axis this edge lies on. */
const sealedEdge = (seed: number, e: Edge): boolean => edgeEnds(e).some((n) => sealed(seed, n, e.v === 1 ? 1 : 0));
/** Through edge of a sealed node: kept open, so the street really runs on. */
const throughEdge = (seed: number, e: Edge): boolean => edgeEnds(e).some((n) => sealed(seed, n, e.v === 1 ? 0 : 1) && !sealed(seed, n, e.v));
const baseOpen = (seed: number, e: Edge): boolean =>
  isAvenue(e) || throughEdge(seed, e) || (hash01(seed, 1, e.i, e.j, e.v) < GRID.baseOpenP && !sealedEdge(seed, e));
const baseCount = (seed: number, n: Node): number => HEADINGS.filter((h) => baseOpen(seed, edgeOf(n, h))).length;

/** Signed offset to the nearest multiple of avenueEvery. */
function toAvenue(x: number): number {
  const r = mod(x, GRID.avenueEvery);
  return r <= GRID.avenueEvery / 2 ? -r : GRID.avenueEvery - r;
}
/** Edges force-opened at a node that has fewer than 2 base-open edges, nearest avenue first. */
function forcedDirs(seed: number, n: Node): Set<Heading> {
  const out = new Set<Heading>();
  let count = baseCount(seed, n);
  if (count >= 2) return out;
  const di = toAvenue(n.i), dj = toAvenue(n.j);
  const horiz = (s: number): Heading => (s > 0 ? 'E' : 'W');
  const vert = (s: number): Heading => (s > 0 ? 'S' : 'N');
  const toward: Heading[] = Math.abs(dj) <= Math.abs(di)
    ? [vert(dj || 1), horiz(di || 1), back(vert(dj || 1)), back(horiz(di || 1))]
    : [horiz(di || 1), vert(dj || 1), back(horiz(di || 1)), back(vert(dj || 1))];
  for (const h of toward) {
    if (count >= 2) break;
    if (!baseOpen(seed, edgeOf(n, h))) { out.add(h); count++; }
  }
  return out;
}
const openAt = (seed: number, n: Node, h: Heading): boolean =>
  baseOpen(seed, edgeOf(n, h)) || forcedDirs(seed, n).has(h) || forcedDirs(seed, step(n, h)).has(back(h));
const openCount = (seed: number, n: Node): number => HEADINGS.filter((h) => openAt(seed, n, h)).length;

// An eligible edge: non-avenue, base-open (so never force-opened), culDeSac roll succeeds.
const culRoll = (seed: number, e: Edge) => hash01(seed, 2, e.i, e.j, e.v);
const culEligible = (seed: number, e: Edge): boolean =>
  !isAvenue(e) && baseOpen(seed, e) && culRoll(seed, e) < GRID.culDeSacP;
/** A node has at most one cul-de-sac: its lowest-roll eligible edge. */
function culWinnerAt(seed: number, n: Node): string | null {
  let best: Edge | null = null;
  for (const h of HEADINGS) {
    const e = edgeOf(n, h);
    if (culEligible(seed, e) && (!best || culRoll(seed, e) < culRoll(seed, best))) best = e;
  }
  return best ? edgeKey(best) : null;
}

const cache = new Map<string, EdgeState>();
/** State of the edge between two neighbouring nodes. */
export function edgeState(seed: number, a: Node, b: Node): EdgeState {
  const e = edgeBetween(a, b);
  if (!e) return { kind: 'closed' };
  const ck = `${seed}:${edgeKey(e)}`;
  const hit = cache.get(ck);
  if (hit) return hit;
  const [p, q] = edgeEnds(e);
  const h = headingBetween(p, q)!;
  let st: EdgeState;
  if (!openAt(seed, p, h)) st = { kind: 'closed' };
  else if (culEligible(seed, e) && culWinnerAt(seed, p) === edgeKey(e) && culWinnerAt(seed, q) === edgeKey(e)
    && openCount(seed, p) >= 3 && openCount(seed, q) >= 3) {
    st = { kind: 'culDeSac', openFrom: hash01(seed, 3, e.i, e.j, e.v) < 0.5 ? p : q };
  } else st = { kind: 'open' };
  if (cache.size > 200_000) cache.clear();
  cache.set(ck, st);
  return st;
}

/** Can the courier leave `n` toward `h`? Cul-de-sacs only from their open end. */
export function canEnter(seed: number, n: Node, h: Heading): boolean {
  const s = edgeState(seed, n, step(n, h));
  return s.kind === 'open' || (s.kind === 'culDeSac' && sameNode(s.openFrom, n));
}
/** Routable = plain open edge (cul-de-sacs excluded). */
export function routable(seed: number, n: Node, h: Heading): boolean {
  return edgeState(seed, n, step(n, h)).kind === 'open';
}
export interface Exits { left: boolean; straight: boolean; right: boolean; cul: { left: boolean; straight: boolean; right: boolean } }
/** Exits at a node for a courier arriving with `heading` (back is excluded). */
export function exits(seed: number, node: Node, heading: Heading): Exits {
  const f = (h: Heading) => canEnter(seed, node, h);
  const c = (h: Heading) => { const s = edgeState(seed, node, step(node, h)); return s.kind === 'culDeSac' && sameNode(s.openFrom, node); };
  const l = left(heading), r = right(heading);
  return { left: f(l), straight: f(heading), right: f(r), cul: { left: c(l), straight: c(heading), right: c(r) } };
}
