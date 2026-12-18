// Authored set pieces with context (spec v5): each belongs to the street themes it makes sense on. Data only; rules.ts validates.
// Same row format as patterns.ts (dz = metres from the piece start to the row's near edge; lanes 0 left, 1 middle, 2 right).
import type { Pattern } from './patterns';

export const SET_PIECES: readonly Pattern[] = [
  // Construction: barrier + gate + manhole clusters, one open lane that shifts
  { id: 'works-sign', tag: 1, len: 20, speed: [12, 20], themes: ['construction'], rows: [[6, 'gate', [2]]] },
  { id: 'works-shift', tag: 3, len: 36, speed: [12, 17], themes: ['construction'], rows: [[3, 'manhole', [2]], [17, 'barrier', [1, 2]], [31, 'gate', [0]]] },
  { id: 'works-gate', tag: 3, len: 38, speed: [12, 20], themes: ['construction'], rows: [[4, 'barrier', [0, 1]], [20, 'gate', [1, 2]], [35, 'manhole', [0]]] },
  { id: 'works-closure', tag: 4, len: 40, speed: [12, 17], themes: ['construction'], rows: [[3, 'barrier', [0, 1]], [17, 'manhole', [1, 2]], [31, 'gate', [0, 1]]] },
  // Market stretch: carts on the outer lanes next to the sidewalk, awnings, "market jam" with the middle lane open
  { id: 'market-stall-r', tag: 1, len: 20, speed: [12, 20], themes: ['market'], rows: [[6, 'cart', [2]]] },
  { id: 'market-stall-l', tag: 1, len: 20, speed: [12, 20], themes: ['market'], rows: [[6, 'cart', [0]]] },
  { id: 'market-weave', tag: 2, len: 28, speed: [12, 17], themes: ['market'], rows: [[4, 'cart', [0]], [18, 'cart', [2]]] },
  { id: 'market-awning', tag: 2, len: 30, speed: [12, 19], themes: ['market'], rows: [[4, 'awning', [1]], [19, 'cart', [0]]] },
  { id: 'market-awnings', tag: 3, len: 28, speed: [12, 19], themes: ['market'], rows: [[5, 'awning', [0, 1]], [20, 'awning', [1, 2]]] },
  { id: 'market-jam', tag: 3, len: 22, speed: [12, 20], themes: ['market'], rows: [[5, 'cart', [0, 2]]] },
  { id: 'market-jam-awning', tag: 4, len: 32, speed: [12, 17], themes: ['market'], rows: [[4, 'cart', [0, 2]], [18, 'awning', [1]]] },
  // Parked: a truck in an edge lane, never two overlapping in z
  { id: 'parked-l', tag: 1, len: 22, speed: [12, 20], themes: ['parked'], rows: [[6, 'truck', [0]]] },
  { id: 'parked-r', tag: 1, len: 22, speed: [12, 20], themes: ['parked'], rows: [[6, 'truck', [2]]] },
  { id: 'parked-barrier', tag: 2, len: 32, speed: [12, 17], themes: ['parked'], rows: [[4, 'truck', [2]], [24, 'barrier', [0]]] },
  { id: 'parked-manholes', tag: 3, len: 34, speed: [12, 20], themes: ['parked'], rows: [[3, 'truck', [0]], [26, 'manhole', [1, 2]]] },
];
