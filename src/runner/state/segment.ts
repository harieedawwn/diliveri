// Segment bookkeeping for the run simulation: which street the courier is on, its obstacle rows and the
// route guide for the junction ahead. Allocates only when a segment is entered (not per frame).
import { GRID } from '../config/tuning';
import { back, Edge, edgeEnds, edgeKey, edgeOf, edgeState, exits, Heading, HEADINGS, left, Node, right, sameNode, step } from '../core/grid';
import { bestExit, bestExitToEdge, distanceBlocks, distanceToEdgeBlocks, Move } from '../core/router';
import { dropLaneOf, ObstacleKind, PickupKind, spawnSegment, turnWindow } from '../core/spawner';
import { ExitSet, Lane, laneForMove, resolveAtCommit, Side } from '../core/turns';
import { clearDropZone, clearForReentry, clearRouteLane, clearTurnWindow, SegStore } from './segStore';

export const P = GRID.pitch;
export const HALF_W = GRID.streetWidth / 2;
/** Unit vectors in world XZ (x right/east, z south) per heading. */
export const FWD: Record<Heading, { x: number; z: number }> = { N: { x: 0, z: -1 }, E: { x: 1, z: 0 }, S: { x: 0, z: 1 }, W: { x: -1, z: 0 } };
export const RIGHT: Record<Heading, { x: number; z: number }> = { N: FWD.E, E: FWD.S, S: FWD.W, W: FWD.N };
export const headingYaw = (h: Heading): number => Math.atan2(FWD[h].x, FWD[h].z);

export interface SimRow { z: number; kind: ObstacleKind; lanes: Lane[]; len: number; moving: boolean }
export interface SimPickup { z: number; lane: Lane; kind: PickupKind; taken: boolean }
export interface SimCoin { z: number; lane: number; taken: boolean }
export interface Guide { move: Move | null; lane: Lane | null; plain: boolean }
export interface Seg {
  from: Node; heading: Heading; far: Node; edge: Edge; key: string; dir: 1 | -1;
  rows: SimRow[]; pickups: SimPickup[]; coins: SimCoin[]; deadEnd: boolean; guide: Guide; blocks: number;
  /** Streets leading out of `far`, spawned in advance (spec v4 streaming); the committed `next` is one of them. */
  exits: Seg[];
  /** Streets leading out of `from` on the other side (what a U-turn would meet), spawned in advance too. */
  behind: Seg[];
}

const toExitSet = (e: ExitSet): ExitSet => ({ left: e.left, straight: e.straight, right: e.right });

/** Route guide at `node`. With an order edge the target is the street itself (a turn onto it at its end node). */
export function guideAt(seed: number, node: Node, heading: Heading, dest: Node, edge: Edge | null = null): Guide {
  const ex = toExitSet(exits(seed, node, heading));
  const plain = ex.straight && !ex.left && !ex.right;
  const best = edge ? bestExitToEdge(seed, node, heading, edge) : bestExit(seed, node, heading, dest);
  if (!best) return { move: null, lane: null, plain };
  return { move: best.move, lane: laneForMove(ex, best.move), plain };
}

export const blocksTo = (seed: number, node: Node, dest: Node, edge: Edge | null): number => (edge ? distanceToEdgeBlocks(seed, node, edge) : distanceBlocks(seed, node, dest));
export interface SegOpts { seed: number; speed: number; dest: Node; edge?: Edge | null; visits: Map<string, number>; store?: SegStore; startZ?: number; noRows?: boolean; tier?: number; drop?: { key: string; dropS: number; side: 'L' | 'R' } | null; active?: readonly PickupKind[] }
export function makeSeg(from: Node, heading: Heading, o: SegOpts): Seg {
  const far = step(from, heading);
  const edge = edgeOf(from, heading);
  const key = edgeKey(edge);
  const dir: 1 | -1 = sameNode(edgeEnds(edge)[0], from) ? 1 : -1;
  const st = edgeState(o.seed, from, far);
  const deadEnd = st.kind === 'culDeSac' && sameNode(st.openFrom, from); // leaving a cul-de-sac (U-turn) is a normal street
  // Inside a cul-de-sac the only way on is back: the U-turn hint shows (spec §6).
  const guide: Guide = deadEnd ? { move: 'back', lane: null, plain: false } : guideAt(o.seed, far, heading, o.dest, o.edge ?? null);
  const vk = `${key}:${dir}`;
  const visitCount = o.visits.get(vk) ?? 0;
  o.visits.set(vk, visitCount + 1);
  const rows: SimRow[] = [];
  const pickups: SimPickup[] = [];
  const coins: SimCoin[] = [];
  const seg: Seg = { from, heading, far, edge, key, dir, rows, pickups, coins, deadEnd, guide, blocks: blocksTo(o.seed, far, o.dest, o.edge ?? null), exits: [], behind: [] };
  const known = !o.noRows && o.store?.derive(key, dir);
  if (known) { // a street already met in this run: restore its state, never respawn it
    seg.rows = known.rows; seg.pickups = known.pickups; seg.coins = known.coins;
    clearTurnWindow(seg, GRID.segmentLength - turnWindow(o.speed) - (deadEnd ? GRID.culDeSacWallFromEnd : 0));
    clearForReentry(seg, o.startZ ?? -1); // moving motos never survive a re-entry
    clearRouteLane(seg, guide.lane);
    clearDropZone(seg, o.drop && o.drop.key === key ? o.drop : null);
  } else if (!o.noRows) {
    const res = spawnSegment({
      seed: o.seed, edge, direction: dir, visitCount, speed: o.speed, routeLane: guide.lane,
      orderIndex: o.tier ?? 0, startZ: o.startZ, deadEnd,
      dropS: o.drop && o.drop.key === key ? o.drop.dropS : undefined,
      dropLane: o.drop && o.drop.key === key ? dropLaneOf(o.drop.side, dir) : undefined, activePickups: o.active,
    });
    for (const c of res.coins) coins.push({ z: c.z, lane: c.lane, taken: false });
    for (const p of res.pickups) pickups.push({ ...p, taken: false });
    for (const r of res.rows) rows.push({ z: r.z, kind: r.kind, lanes: r.lanes, len: r.len, moving: !!r.moving });
    o.store?.put(key, dir, seg);
  }
  return seg;
}

/** Exits at the junction ahead (none at a dead end: its wall comes first). */
export const segExits = (seed: number, seg: Seg): ExitSet => (seg.deadEnd ? { left: false, straight: false, right: false } : toExitSet(exits(seed, seg.far, seg.heading)));
/** Result at the commit line for the armed turn (spec v2 §3/§5). */
export function commitTurn(seed: number, seg: Seg, armed: Side | null): { result: ReturnType<typeof resolveAtCommit>; heading: Heading } {
  const result = resolveAtCommit(toExitSet(exits(seed, seg.far, seg.heading)), armed);
  const heading = result === 'left' ? left(seg.heading) : result === 'right' ? right(seg.heading) : seg.heading;
  return { result, heading };
}

/** Find a node near `around` whose exits (arriving with `heading`) match the pattern, for tests. */
export function findJunction(seed: number, around: Node, want: ExitSet): { node: Node; heading: Heading } | null {
  for (let r = 0; r < 12; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
    const node = { i: around.i + di, j: around.j + dj };
    for (const h of HEADINGS) {
      const prev = step(node, back(h));
      if (edgeState(seed, prev, node).kind !== 'open') continue;
      const e = exits(seed, node, h);
      if (e.left === want.left && e.straight === want.straight && e.right === want.right && !e.cul.left && !e.cul.straight && !e.cul.right) return { node, heading: h };
    }
  }
  return null;
}

/** Spawn every street leading out of the junction ahead (`exits`) and out of the junction behind (`behind`, what a U-turn meets),
 *  so nothing appears when the courier commits or turns back (spec v4 streaming). */
export function prespawn(s: Seg, seed: number, o: SegOpts): void {
  s.exits = []; s.behind = [];
  const out = (node: Node, heading: Heading, into: Seg[]): void => {
    const e = exits(seed, node, heading);
    for (const [open, h] of [[e.left, left(heading)], [e.straight, heading], [e.right, right(heading)]] as const) if (open) into.push(makeSeg(node, h, o));
  };
  if (!s.deadEnd) out(s.far, s.heading, s.exits);
  out(s.from, back(s.heading), s.behind);
}
