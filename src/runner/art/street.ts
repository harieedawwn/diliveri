// Cul-de-sac warning sign. Street pieces come from the kit (kitPieces.ts). v5: no road/turn markers (chevrons, arrows, gantry sign) any more.
import { GRID } from '../config/tuning';
import { box, cyl, type Part } from './geo';

const W = GRID.streetWidth;

export function deadEndSignParts(): Part[] {
  const x = W / 2 - 1.5;
  const p = [cyl(0.06, 0.06, 2.6, x, 0, 0, 0x555555, 6)];
  p.push(box(1.6, 1.0, 0.08, x, 2.4, -0.06, 0xf2f2f2), box(1.45, 0.85, 0.1, x, 2.47, -0.07, 0xc8342b));
  p.push(box(1.1, 0.22, 0.12, x, 2.78, -0.09, 0xf2f2f2));
  return p;
}
