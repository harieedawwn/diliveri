// Route guidance: BFS over routable edges in a bounded box (spec §6).
import { ROUTE } from '../config/tuning';
import { Edge, edgeEnds, Heading, HEADINGS, headingBetween, left, back, right, Node, nodeKey, routable, step, sameNode } from './grid';

export type Move = 'straight' | 'left' | 'right' | 'back';
const ORDER: Move[] = ['straight', 'left', 'right', 'back']; // tie-break: straight > left > right
const toHeading = (h: Heading, m: Move): Heading => (m === 'straight' ? h : m === 'left' ? left(h) : m === 'right' ? right(h) : back(h));
export const relativeMove = (heading: Heading, target: Heading): Move => ORDER.find((m) => toHeading(heading, m) === target)!;

interface Box { i0: number; i1: number; j0: number; j1: number }
function boxOf(nodes: readonly Node[]): Box {
  const m = ROUTE.boxMargin;
  return {
    i0: Math.min(...nodes.map((n) => n.i)) - m, i1: Math.max(...nodes.map((n) => n.i)) + m,
    j0: Math.min(...nodes.map((n) => n.j)) - m, j1: Math.max(...nodes.map((n) => n.j)) + m,
  };
}
const inBox = (b: Box, n: Node) => n.i >= b.i0 && n.i <= b.i1 && n.j >= b.j0 && n.j <= b.j1;

/** Distances (in blocks) from the sources over routable edges inside the box. */
export function bfsDistances(seed: number, sources: readonly Node[], box: Box, maxDepth = Infinity): Map<string, number> {
  const dist = new Map<string, number>();
  let frontier: Node[] = [];
  for (const s of sources) { dist.set(nodeKey(s), 0); frontier.push(s); }
  for (let d = 0; frontier.length && d < maxDepth; d++) {
    const next: Node[] = [];
    for (const n of frontier) {
      for (const h of HEADINGS) {
        if (!routable(seed, n, h)) continue;
        const m = step(n, h);
        if (!inBox(box, m) || dist.has(nodeKey(m))) continue;
        dist.set(nodeKey(m), d + 1);
        next.push(m);
      }
    }
    frontier = next;
  }
  return dist;
}

/** BFS path length in blocks between two nodes; Infinity if unreachable in the box. */
export function distanceBlocks(seed: number, from: Node, dest: Node): number {
  if (sameNode(from, dest)) return 0;
  return bfsDistances(seed, [dest], boxOf([from, dest])).get(nodeKey(from)) ?? Infinity;
}

/** Best first move from `node` (arrived with `heading`) toward a destination node. Null at the destination. */
export function bestExit(seed: number, node: Node, heading: Heading, dest: Node): { move: Move; dist: number } | null {
  if (sameNode(node, dest)) return null;
  const dist = bfsDistances(seed, [dest], boxOf([node, dest]));
  let best: { move: Move; dist: number } | null = null;
  for (const m of ORDER) {
    const h = toHeading(heading, m);
    if (!routable(seed, node, h)) continue;
    const d = dist.get(nodeKey(step(node, h)));
    if (d !== undefined && (!best || d + 1 < best.dist)) best = { move: m, dist: d + 1 };
  }
  return best;
}

/** Same, toward a destination segment: at an end node of the edge the move is along it. */
export function bestExitToEdge(seed: number, node: Node, heading: Heading, edge: Edge): { move: Move; dist: number } | null {
  const [a, b] = edgeEnds(edge);
  for (const [n, o] of [[a, b], [b, a]] as const) {
    if (sameNode(node, n)) { const h = headingBetween(n, o)!; return routable(seed, n, h) ? { move: relativeMove(heading, h), dist: 1 } : null; }
  }
  const dist = bfsDistances(seed, [a, b], boxOf([node, a, b]));
  let best: { move: Move; dist: number } | null = null;
  for (const m of ORDER) {
    const h = toHeading(heading, m);
    if (!routable(seed, node, h)) continue;
    const d = dist.get(nodeKey(step(node, h)));
    if (d !== undefined && (!best || d + 2 < best.dist)) best = { move: m, dist: d + 2 };
  }
  return best;
}

/** HUD distance in blocks to a destination segment (min endpoint distance + 1). */
export function distanceToEdgeBlocks(seed: number, from: Node, edge: Edge): number {
  const [a, b] = edgeEnds(edge);
  if (sameNode(from, a) || sameNode(from, b)) return 1;
  return (bfsDistances(seed, [a, b], boxOf([from, a, b])).get(nodeKey(from)) ?? Infinity) + 1;
}
