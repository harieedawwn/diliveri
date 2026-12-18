// Which street pieces are visible around the courier (spec §15): the current street, the junction ahead,
// its exits, and the junction behind (for U-turns). Pure; runs only when the segment changes.
import { GRID } from '../config/tuning';
import { Edge, edgeEnds, edgeKey, edgeOf, edgeState, Heading, HEADINGS, headingBetween, Node, nodeKey, sameNode, step } from '../core/grid';
import { hash32 } from '../core/hash';
import type { ArtKind } from '../art/registry';
import { ART } from '../art/registry';
import { FWD, HALF_W, headingYaw, P, RIGHT, Seg } from '../state/segment';

export interface PieceSpec { id: string; kind: ArtKind; variant: number; x: number; z: number; yaw: number }

function edgePieces(seed: number, e: Edge, out: PieceSpec[]): void {
  const [a, b] = edgeEnds(e);
  const h = headingBetween(a, b)!;
  const f = FWD[h], k = edgeKey(e), yaw = headingYaw(h);
  const x0 = a.i * P + f.x * HALF_W, z0 = a.j * P + f.z * HALF_W;
  const x1 = x0 + f.x * GRID.segmentLength, z1 = z0 + f.z * GRID.segmentLength;
  const nv = ART.frontage.variants;
  out.push({ id: `road:${k}`, kind: 'road', variant: hash32(seed, 12, e.i, e.j, e.v) % ART.road.variants, x: x0, z: z0, yaw });
  out.push({ id: `frontL:${k}`, kind: 'frontage', variant: hash32(seed, 11, e.i, e.j, e.v, 0) % nv, x: x0, z: z0, yaw });
  out.push({ id: `frontR:${k}`, kind: 'frontage', variant: hash32(seed, 11, e.i, e.j, e.v, 1) % nv, x: x1, z: z1, yaw: yaw + Math.PI });
  const st = edgeState(seed, a, b);
  if (st.kind === 'culDeSac') {
    const from = st.openFrom, to = sameNode(from, a) ? b : a, d = headingBetween(from, to)!, fd = FWD[d];
    const wallD = HALF_W + GRID.segmentLength - GRID.culDeSacWallFromEnd;
    out.push({ id: `deSign:${k}`, kind: 'deadEndSign', variant: 0, x: from.i * P + fd.x * HALF_W, z: from.j * P + fd.z * HALF_W, yaw: headingYaw(d) });
    out.push({ id: `deWall:${k}`, kind: 'deadEndWall', variant: 0, x: from.i * P + fd.x * wallD, z: from.j * P + fd.z * wallD, yaw: headingYaw(d) });
  }
}

function nodePieces(seed: number, n: Node, out: PieceSpec[]): Heading[] {
  const open: Heading[] = [];
  out.push({ id: `junction:${nodeKey(n)}`, kind: 'junction', variant: 0, x: n.i * P, z: n.j * P, yaw: 0 });
  for (const h of HEADINGS) {
    const st = edgeState(seed, n, step(n, h));
    const closedHere = st.kind === 'closed' || (st.kind === 'culDeSac' && !sameNode(st.openFrom, n));
    if (!closedHere) { open.push(h); continue; }
    const f = FWD[h];
    out.push({ id: `closed:${nodeKey(n)}:${h}`, kind: 'closedEnd', variant: 0, x: n.i * P + f.x * HALF_W, z: n.j * P + f.z * HALF_W, yaw: headingYaw(h) });
  }
  return open;
}

/** Visible pieces for the courier on `seg` (plus the committed next street, if any). */
export function visiblePieces(seed: number, seg: Seg, next: Seg | null): PieceSpec[] {
  const out: PieceSpec[] = [];
  const edges = new Map<string, Edge>();
  const add = (e: Edge) => edges.set(edgeKey(e), e);
  add(seg.edge);
  for (const h of nodePieces(seed, seg.far, out)) { // the junction ahead, every street out of it and the junction at each of their ends
    add(edgeOf(seg.far, h));
    nodePieces(seed, step(seg.far, h), out);
  }
  for (const h of nodePieces(seed, seg.from, out)) add(edgeOf(seg.from, h)); // behind: a U-turn must not make anything appear
  if (next) add(next.edge);
  for (const e of edges.values()) edgePieces(seed, e, out);
  const seen = new Set<string>();
  return out.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
}

/** World transform of a point in a street's travel frame (z from the street entry, x = lateral). */
export function streetPoint(seg: Seg, z: number, x: number, out: { x: number; z: number; yaw: number }): void {
  const f = FWD[seg.heading], r = RIGHT[seg.heading], d = HALF_W + z;
  out.x = seg.from.i * P + f.x * d + r.x * x;
  out.z = seg.from.j * P + f.z * d + r.z * x;
  out.yaw = headingYaw(seg.heading);
}

/** Distance from (cx, cz) to the nearest part of a street piece (spec v4 probe: nothing may enter the pool inside the fog). */
export function pieceNearDistance(p: PieceSpec, cx: number, cz: number): number {
  const len = p.kind === 'road' || p.kind === 'frontage' ? GRID.segmentLength : 0;
  const half = p.kind === 'junction' ? HALF_W : 0;
  const sn = Math.sin(p.yaw), cs = Math.cos(p.yaw);
  let best = Infinity;
  for (let k = 0; k <= 4; k++) {
    const t = (len * k) / 4;
    const dx = Math.max(0, Math.abs(p.x + sn * t - cx) - half), dz = Math.max(0, Math.abs(p.z + cs * t - cz) - half);
    best = Math.min(best, Math.hypot(dx, dz));
  }
  return best;
}
