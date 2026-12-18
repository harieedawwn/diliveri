// Hand-authored generic obstacle patterns (spec v2 §8 + v5 rules in rules.ts). Data only; themed set pieces live in setPieces.ts. dz = metres from the pattern start to the row's near edge.
// Lanes: 0 left, 1 middle, 2 right. Kinds: manhole/barrier = jump, awning/gate = slide, cart/truck/moto = swerve.
// Speed range = run speeds (m/s) the authored gaps are good for; the validator test checks gap >= speed x 0.55 s
// (x 0.7 s for tags 1-3), the lane-change limit and max 2 blocked lanes per row.
import type { ObstacleKind } from '../obstacles';
import type { Lane } from '../turns';
import type { Theme } from './rules';
import { SET_PIECES } from './setPieces';

export type PatternRow = readonly [dz: number, kind: ObstacleKind, lanes: readonly Lane[]];
export interface Pattern {
  id: string;
  tag: 1 | 2 | 3 | 4 | 5; // difficulty
  len: number; // m the pattern occupies (15-40; breathers may be shorter)
  speed: readonly [min: number, max: number];
  rows: readonly PatternRow[];
  breather?: boolean;
  moto?: boolean; // alone in its pattern; the composer keeps 25 m clear around it
  themes?: readonly Theme[]; // set piece: only on streets of these themes (absent = generic, any theme whose kinds fit)
  boost?: readonly Theme[]; // generic pattern that is likelier on these themes
}

const GENERIC: readonly Pattern[] = [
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
  { id: 'barrier-zig', tag: 2, len: 30, speed: [12, 20], rows: [[4, 'barrier', [0]], [24, 'barrier', [2]]] },
  { id: 'cart-pair', tag: 2, len: 30, speed: [12, 20], rows: [[4, 'cart', [1]], [20, 'cart', [0]]] },
  { id: 'manhole-line', tag: 2, len: 32, speed: [12, 17], rows: [[4, 'manhole', [1]], [18, 'manhole', [1]]] },
  { id: 'gate-hop', tag: 2, len: 32, speed: [12, 20], rows: [[4, 'gate', [1]], [20, 'cart', [1]]] },
  { id: 'awning-weave', tag: 2, len: 30, speed: [12, 20], rows: [[4, 'awning', [0]], [20, 'cart', [2]]] },
  // Tag 3: wide manholes, mixed rows, motos (alone in their lane, 25 m clear)
  { id: 'manhole-wall', tag: 3, len: 22, speed: [12, 20], rows: [[5, 'manhole', [0, 1]]] },
  { id: 'mixed-line', tag: 3, len: 40, speed: [12, 20], rows: [[4, 'barrier', [2]], [20, 'cart', [0]], [36, 'manhole', [1, 2]]] },
  { id: 'moto-lane', tag: 3, len: 4, speed: [12, 20], moto: true, boost: ['traffic'], rows: [[1, 'moto', [1]]] },
  { id: 'moto-side', tag: 3, len: 4, speed: [12, 20], moto: true, boost: ['traffic'], rows: [[1, 'moto', [2]]] },
  { id: 'moto-left', tag: 3, len: 4, speed: [12, 20], moto: true, boost: ['traffic'], rows: [[1, 'moto', [0]]] },
  // Tag 4: jump-slide combos and tighter weaves
  { id: 'jump-slide', tag: 4, len: 28, speed: [12, 17], rows: [[4, 'barrier', [1]], [18, 'awning', [1]]] },
  { id: 'slide-jump', tag: 4, len: 28, speed: [12, 17], rows: [[4, 'gate', [1]], [17, 'barrier', [1]]] },
  { id: 'jump-wall', tag: 4, len: 30, speed: [12, 20], rows: [[5, 'barrier', [1]], [19, 'manhole', [1, 2]]] },
  { id: 'gate-then-wall', tag: 4, len: 30, speed: [12, 17], rows: [[4, 'gate', [1]], [17, 'manhole', [0, 1]]] },
  { id: 'cart-zig', tag: 4, len: 34, speed: [12, 17], rows: [[3, 'cart', [0]], [17, 'cart', [1]], [31, 'cart', [2]]] },
  { id: 'jump-jump-slide', tag: 4, len: 32, speed: [12, 15], rows: [[4, 'barrier', [1]], [16, 'manhole', [1]], [28, 'gate', [1]]] },
  { id: 'slide-jump-slide', tag: 4, len: 32, speed: [14, 17], rows: [[3, 'gate', [1]], [14, 'barrier', [1]], [25, 'awning', [1]]] },
  // Tag 5: gauntlets
  { id: 'gauntlet', tag: 5, len: 40, speed: [14, 17], rows: [[3, 'barrier', [1]], [15, 'awning', [0]], [27, 'cart', [2]], [38, 'manhole', [1]]] },
  { id: 'weave-fast', tag: 5, len: 34, speed: [14, 15], rows: [[3, 'cart', [0]], [17, 'cart', [2]], [31, 'cart', [0]]] },
  { id: 'jump-slide-swerve', tag: 5, len: 36, speed: [14, 17], rows: [[3, 'manhole', [1, 2]], [14, 'awning', [0]], [25, 'cart', [2]]] },
];

export const PATTERNS: readonly Pattern[] = [...GENERIC, ...SET_PIECES];
