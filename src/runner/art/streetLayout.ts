// Pure placement rules for the street kit (docs/spec/art-kit.md §3–§4). No three.js: returns module names and
// transforms; kitPieces.ts turns them into meshes. Frontage frame: x = distance from the road axis (building line
// at 7), z = metres along the street from the junction box edge. Modules face +Z, so facing the road = rot -PI/2.
import { GRID } from '../config/tuning';
import { mulberry32 } from '../core/hash';
import type { Placed } from './kit';

const L = GRID.segmentLength;
const X0 = GRID.streetWidth / 2; // building line
const FACE = -Math.PI / 2; // front (+Z) toward the road (-X)
const SLOT = 5, CORNER_END = 7.5;
export const SLOTS = (L - 2 * CORNER_END) / SLOT; // 12 full slots between the two corner blocks
export const FRONTAGE_VARIANTS = 12;
export const ROAD_VARIANTS = 4;
const SHOPS = ['SHP_A', 'SHP_B', 'SHP_C', 'SHP_D', 'SHP_E', 'SHP_F'];
const HALVES = ['SHP_HALF_A', 'SHP_HALF_B'];

export function frontageLayout(variant: number): Placed[] {
  const rng = mulberry32(variant * 7919 + 13);
  const out: Placed[] = [];
  const pick = <T,>(a: readonly T[]): T => a[Math.floor(rng() * a.length)];
  let alley = false, last = '';
  for (let k = 0; k < SLOTS; k++) {
    const u = CORNER_END + k * SLOT, zc = u + SLOT / 2, r = rng();
    if (r < 0.1 && !alley && k > 0 && k < SLOTS - 1) { // alley mouth + half shophouse
      alley = true;
      out.push({ name: 'ALLEY_GAP', x: X0, z: u + 1.25, rot: FACE }, { name: pick(HALVES), x: X0, z: u + 3.75, rot: FACE });
      continue;
    }
    if (r < 0.28) { // two narrow fillers
      out.push({ name: 'SHP_HALF_A', x: X0, z: u + 1.25, rot: FACE }, { name: 'SHP_HALF_B', x: X0, z: u + 3.75, rot: FACE });
      continue;
    }
    let name = pick(SHOPS);
    if (name === last) name = SHOPS[(SHOPS.indexOf(name) + 1) % SHOPS.length];
    last = name;
    out.push({ name, x: X0, z: zc, rot: FACE });
    const a = rng();
    if (a < 0.3) out.push({ name: 'AWNING_SIDE', x: X0, y: 3.1, z: zc, rot: FACE });
  }
  // utility poles / lamps every 25 m (one kind per side)
  const lit = variant % 2 === 0, busy: number[] = [];
  for (let u = 12.5; u < L - 5; u += 25) {
    busy.push(u);
    out.push(lit ? { name: 'POLE_WIRES', x: 6.4, z: u, rot: Math.PI } : { name: 'LAMP', x: 6.5, z: u, rot: FACE });
    if (lit && u + 25 < L) out.push({ name: 'WIRE_SPAN', x: 6.4, y: 7.85, z: u + 12.5, rot: Math.PI });
  }
  // sidewalk dressing on free spots, never within 3.5 m of a pole
  const spots = [17.5, 22.5, 27.5, 32.5, 42.5, 47.5, 52.5, 57.5].filter((u) => busy.every((b) => Math.abs(u - b) > 3.5));
  const kinds: [string, number, number][] = [['TREE_PLANTER', 5.9, 2], ['SCOOTERS_PARKED', 6.1, 2], ['STALL_SIDE', 5.9, 1], ['PLANTS_POTS', 6.65, 2]];
  for (const [name, x, max] of kinds) {
    for (let n = 0; n < max && spots.length; n++) {
      if (rng() < 0.5) continue;
      const [u] = spots.splice(Math.floor(rng() * spots.length), 1);
      out.push({ name, x, z: u, rot: FACE });
    }
  }
  return out;
}

/** The road (5 × ROAD_15) plus, on one variant in four, lantern strings across the street (market stretch). */
export function roadLayout(variant: number): Placed[] {
  const out: Placed[] = [];
  for (let k = 0; k < L / 15; k++) out.push({ name: 'ROAD_15', x: 0, z: 7.5 + 15 * k });
  if (variant % ROAD_VARIANTS === 0) for (const z of [22, 37.5, 53]) out.push({ name: 'LANTERN_STRING', x: 0, y: 5.6, z });
  return out;
}

/** Junction box with four corner blocks (each wraps its corner with two frontages). */
export function junctionLayout(): Placed[] {
  const out: Placed[] = [{ name: 'JUNCTION_X', x: 0, z: 0 }];
  for (let q = 0; q < 4; q++) {
    const phi = (q * Math.PI) / 2, c = Math.cos(phi), s = Math.sin(phi);
    // quadrant (+,+): faces -X and -Z; the block's near corner sits at (7, 7)
    out.push({ name: 'SHP_CORNER', x: 7 * c + 10.5 * s, z: -7 * s + 10.5 * c, rot: -Math.PI / 2 + phi });
  }
  return out;
}

/** Closed junction side / T wall: front faces the junction (-Z), body extends +Z. */
export const closedLayout = (): Placed[] => [{ name: 'WALL_CLOSED', x: 0, z: 0, rot: Math.PI }];
/** Cul-de-sac end: front (barrier + sign) faces the courier (-Z) at z = 0. */
export const deadEndLayout = (): Placed[] => [{ name: 'CULDESAC_END', x: 0, z: 0.63, rot: Math.PI }];
