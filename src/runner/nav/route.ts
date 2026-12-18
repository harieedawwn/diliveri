// Turn-by-turn guidance for the HUD turn card and the minimap route line (spec v2 §6). Pure: no React, no three.
import { NAV } from '../config/navTuning';
import { back, Edge, Heading, left, Node, right, step } from '../core/grid';
import { bestExit, bestExitToEdge, Move } from '../core/router';

export type NavAction = 'left' | 'right' | 'straight' | 'uturn';
export interface NavInput { seed: number; far: Node; heading: Heading; deadEnd: boolean; dest: Node; edge: Edge | null }
export interface NavPlan { action: NavAction; chained: NavAction | null; nodes: Node[] }

const toAction = (m: Move | null): NavAction => (m === null || m === 'straight' ? 'straight' : m === 'back' ? 'uturn' : m);
const headingAfter = (h: Heading, a: NavAction): Heading => (a === 'left' ? left(h) : a === 'right' ? right(h) : a === 'uturn' ? back(h) : h);
const bestMove = (i: NavInput, node: Node, h: Heading): Move | null => (i.edge ? bestExitToEdge(i.seed, node, h, i.edge) : bestExit(i.seed, node, h, i.dest))?.move ?? null;

/** What the courier should do at the junction ahead, what comes after it, and the route as a node list (starting at `far`). */
export function planRoute(i: NavInput): NavPlan {
  const nodes: Node[] = [i.far];
  if (i.deadEnd) return { action: 'uturn', chained: null, nodes };
  let node = i.far, h = i.heading, action: NavAction = 'straight', chained: NavAction | null = null;
  for (let k = 0; k < NAV.routeNodes; k++) {
    const m = bestMove(i, node, h);
    if (m === null) break; // at the destination
    const a = toAction(m);
    if (k === 0) action = a; else if (k === 1) chained = a;
    h = headingAfter(h, a); node = step(node, h); nodes.push(node);
  }
  return { action, chained: action !== 'straight' && chained && chained !== 'straight' ? chained : null, nodes };
}

/** Metres to the junction, rounded UP to NAV.distStepM so the card changes at most every 10 m. */
export const roundedMeters = (m: number): number => Math.max(0, Math.ceil(Math.max(0, m) / NAV.distStepM) * NAV.distStepM);
