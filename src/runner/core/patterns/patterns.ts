// Hand-authored obstacle patterns (spec v2 §8). Data only. dz = metres from the pattern start to the row's near edge.
// Lanes: 0 left, 1 middle, 2 right. Kinds: manhole/barrier = jump, awning/gate = slide, cart/truck/moto = swerve.
// Speed range = run speeds (m/s) the authored gaps are good for; the validator test checks gap >= speed x 0.55 s
// (x 0.7 s for tags 1-3), the lane-change limit and max 2 blocked lanes per row.
import type { ObstacleKind } from '../obstacles';
import type { Lane } from '../turns';

export type PatternRow = readonly [dz: number, kind: ObstacleKind, lanes: readonly Lane[]];
export interface Pattern {
  id: string;
  tag: 1 | 2 | 3 | 4 | 5; // difficulty
  len: number; // m the pattern occupies (15-40; breathers may be shorter)
  speed: readonly [min: number, max: number];
  rows: readonly PatternRow[];
  breather?: boolean;
  moto?: boolean; // alone in its pattern; the composer keeps 25 m clear around it
}

export const PATTERNS: readonly Pattern[] = [
  // Breathers: empty or one easy obstacle
  { id: 'rest-empty', tag: 1, len: 16, speed: [12, 20], breather: true, rows: [] },
  { id: 'rest-manhole', tag: 1, len: 18, speed: [12, 20], breather: true, rows: [[8, 'manhole', [0]]] },
  { id: 'rest-barrier', tag: 1, len: 18, speed: [12, 20], breather: true, rows: [[8, 'barrier', [2]]] },
  { id: 'rest-awning', tag: 1, len: 18, speed: [12, 20], breather: true, rows: [[8, 'awning', [1]]] },
  // Tag 1: one obstacle
  { id: 'lone-barrier', tag: 1, len: 20, speed: [12, 20], rows: [[6, 'barrier', [1]]] },
  { id: 'lone-awning', tag: 1, len: 20, speed: [12, 20], rows: [[6, 'awning', [0]]] },
  { id: 'lone-cart', tag: 1, len: 20, speed: [12, 20], rows: [[6, 'cart', [0]]] },
  { id: 'lone-gate', tag: 1, len: 20, speed: [12, 20], rows: [[6, 'gate', [1]]] },
  { id: 'lone-truck', tag: 1, len: 22, speed: [12, 20], rows: [[6, 'truck', [2]]] },
  // Tag 2: two single-lane rows
  { id: 'barrier-zig', tag: 2, len: 30, speed: [12, 20], rows: [[4, 'barrier', [0]], [19, 'barrier', [2]]] },
  { id: 'cart-pair', tag: 2, len: 30, speed: [12, 20], rows: [[4, 'cart', [1]], [20, 'cart', [0]]] },
  { id: 'manhole-line', tag: 2, len: 32, speed: [12, 17], rows: [[4, 'manhole', [1]], [18, 'manhole', [1]]] },
  { id: 'gate-hop', tag: 2, len: 32, speed: [12, 20], rows: [[4, 'gate', [1]], [20, 'cart', [1]]] },
  { id: 'awning-weave', tag: 2, len: 30, speed: [12, 20], rows: [[4, 'awning', [0]], [20, 'cart', [2]]] },
  // Tag 3: 2-lane walls with one gap, motos, wide gates
  { id: 'wall-gap-right', tag: 3, len: 22, speed: [12, 20], rows: [[5, 'cart', [0, 1]]] },
  { id: 'wall-gap-mid', tag: 3, len: 22, speed: [12, 20], rows: [[5, 'cart', [0, 2]]] },
  { id: 'truck-wall', tag: 3, len: 24, speed: [12, 20], rows: [[5, 'truck', [1, 2]]] },
  { id: 'moto-lane', tag: 3, len: 4, speed: [12, 20], moto: true, rows: [[1, 'moto', [1]]] },
  { id: 'moto-side', tag: 3, len: 4, speed: [12, 20], moto: true, rows: [[1, 'moto', [2]]] },
  { id: 'gate-pair', tag: 3, len: 34, speed: [12, 20], rows: [[5, 'gate', [0, 1]], [20, 'gate', [1, 2]]] },
  { id: 'weave-long', tag: 3, len: 40, speed: [12, 20], rows: [[3, 'cart', [0, 1]], [19.5, 'cart', [1, 2]], [36, 'cart', [0, 1]]] },
  { id: 'truck-slalom', tag: 3, len: 38, speed: [12, 17], rows: [[4, 'truck', [0]], [22, 'truck', [2]]] },
  // Tag 4: jump-slide combos and tighter weaves
  { id: 'jump-slide', tag: 4, len: 28, speed: [12, 17], rows: [[4, 'barrier', [1]], [18, 'awning', [1]]] },
  { id: 'slide-jump', tag: 4, len: 28, speed: [12, 17], rows: [[4, 'gate', [0, 1]], [17, 'barrier', [1]]] },
  { id: 'jump-wall', tag: 4, len: 30, speed: [12, 20], rows: [[5, 'barrier', [0, 1]], [19, 'manhole', [1, 2]]] },
  { id: 'gate-then-wall', tag: 4, len: 30, speed: [12, 17], rows: [[4, 'gate', [0, 1]], [17, 'cart', [1, 2]]] },
  { id: 'cart-zig', tag: 4, len: 30, speed: [12, 17], rows: [[3, 'cart', [0]], [14, 'cart', [1]], [25, 'cart', [2]]] },
  { id: 'jump-jump-slide', tag: 4, len: 32, speed: [12, 15], rows: [[4, 'barrier', [1]], [16, 'barrier', [1]], [28, 'gate', [1]]] },
  { id: 'truck-pair', tag: 4, len: 34, speed: [12, 17], rows: [[4, 'truck', [0, 1]], [22, 'truck', [1, 2]]] },
  { id: 'slide-jump-slide', tag: 4, len: 32, speed: [14, 17], rows: [[3, 'gate', [1]], [14, 'barrier', [1]], [25, 'awning', [1]]] },
  // Tag 5: gauntlets
  { id: 'gauntlet', tag: 5, len: 40, speed: [14, 17], rows: [[3, 'barrier', [0, 1]], [15, 'gate', [1, 2]], [27, 'cart', [0, 1]], [38, 'manhole', [1]]] },
  { id: 'weave-fast', tag: 5, len: 30, speed: [14, 15], rows: [[3, 'cart', [0, 1]], [14, 'cart', [1, 2]], [25, 'cart', [0, 1]]] },
  { id: 'jump-slide-swerve', tag: 5, len: 36, speed: [14, 17], rows: [[3, 'manhole', [1, 2]], [14, 'awning', [0, 1]], [25, 'cart', [1, 2]]] },
];
