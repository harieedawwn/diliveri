// Order creation (spec §7). Pure and deterministic.
import { ORDERS } from '../config/tuning';
import { OrderKind, Trait } from './economy';
import { Edge, edgeEnds, Heading, HEADINGS, Node, nodeKey, routable, step, edgeBetween } from './grid';
import { hash32, mulberry32 } from './hash';
import { bfsDistances } from './router';

export interface Order {
  id: number; kind: OrderKind; trait: Trait;
  edge: Edge; dropS: number; side: 'L' | 'R'; // dropS measured from the edge's first node; side relative to first->second
  blocks: number; base: number; tipMax: number;
}
export interface OrderParams { seed: number; from: Node; kind: OrderKind; orderIndex: number; chain: number; nonce: number }

/** Spawner difficulty tier: Hard tickets start at the order-2 difficulty. */
export const difficultyTier = (kind: OrderKind, orderIndex: number): number => Math.max(orderIndex, kind === 'hard' ? 1 : 0);

/** Allowed BFS distance range; Hard grows +1 per chained order, capped. */
export function blockRange(kind: OrderKind, chain: number): [number, number] {
  const c = ORDERS[kind];
  if (kind === 'standard') return [c.minBlocks, c.maxBlocks];
  const extra = chain * ORDERS.chainBlocksBonus;
  return [Math.min(c.minBlocks + extra, ORDERS.maxBlocks), Math.min(c.maxBlocks + extra, ORDERS.maxBlocks)];
}

export function createOrder(p: OrderParams): Order | null {
  const [lo, hi] = blockRange(p.kind, p.chain);
  const rng = mulberry32(hash32(p.seed, 77, p.from.i, p.from.j, p.nonce, p.orderIndex, p.kind === 'hard' ? 1 : 0));
  const box = { i0: p.from.i - hi - 1, i1: p.from.i + hi + 1, j0: p.from.j - hi - 1, j1: p.from.j + hi + 1 };
  const dist = bfsDistances(p.seed, [p.from], box, hi);
  const cands: Array<{ e: Edge; blocks: number }> = [];
  const seen = new Set<string>();
  for (const key of [...dist.keys()].sort()) {
    const [i, j] = key.split(',').map(Number);
    for (const h of HEADINGS) {
      const n: Node = { i, j };
      if (!routable(p.seed, n, h)) continue;
      const m = step(n, h);
      const e = edgeBetween(n, m)!;
      const k = `${e.i},${e.j},${e.v}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const blocks = Math.min(dist.get(nodeKey(n)) ?? Infinity, dist.get(nodeKey(m)) ?? Infinity) + 1;
      if (blocks >= lo && blocks <= hi) cands.push({ e, blocks });
    }
  }
  if (!cands.length) return null;
  const pick = cands[Math.floor(rng() * cands.length)];
  const dropS = Math.round(ORDERS.dropMinS + rng() * (ORDERS.dropMaxS - ORDERS.dropMinS));
  const side: 'L' | 'R' = rng() < 0.5 ? 'L' : 'R';
  const traitRoll = rng();
  const trait: Trait = p.kind === 'hard' && p.orderIndex + 1 >= ORDERS.hardTraitFromOrder ? (traitRoll < 0.5 ? 'hot' : 'fragile') : 'standard';
  return {
    id: hash32(p.seed, p.nonce, p.orderIndex, p.from.i, p.from.j), kind: p.kind, trait,
    edge: pick.e, dropS, side, blocks: pick.blocks, base: ORDERS[p.kind].base, tipMax: ORDERS[p.kind].tip,
  };
}

/** The two tickets on the main screen: Standard (near) and Hard (longer). */
export function createTickets(seed: number, from: Node, nonce: number, orderIndex = 0, chain = 0): { standard: Order | null; hard: Order | null } {
  return {
    standard: createOrder({ seed, from, kind: 'standard', orderIndex, chain, nonce }),
    hard: createOrder({ seed, from, kind: 'hard', orderIndex, chain, nonce }),
  };
}
export const orderEnds = (o: Order): [Node, Node] => edgeEnds(o.edge);
export type { Heading };
