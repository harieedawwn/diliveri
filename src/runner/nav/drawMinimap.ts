// Minimap painter (spec v2 §6): heading-up 2D canvas. Called from a throttled loop, reads plain numbers, no React.
import { GRID } from '../config/tuning';
import { MINIMAP } from '../config/navTuning';
import { edgeState, Node, step } from '../core/grid';

const P = GRID.pitch;
const FWD_EDGES = ['E', 'S'] as const;
const xs: number[] = []; // cul-de-sac end points, reused every frame
const COL = { bg: '#1d3a66', street: '#6a89b8', casing: '#0b1830', route: '#ffc21a', cul: '#e8452c', flag: '#e8452c', me: '#fff6e0' }; // P18 navy map (hud.jpg)

export interface MapView {
  seed: number; x: number; z: number; yaw: number; speed: number; big: boolean;
  dest: Node; route: readonly Node[];
}
export const ahead = (v: Pick<MapView, 'big' | 'speed'>): number =>
  P * (v.big ? MINIMAP.bigAheadBlocks : MINIMAP.smallAheadBlocks * (1 + MINIMAP.speedZoomOut * Math.min(1, v.speed / MINIMAP.speedRef)));

/** Draw into a square canvas of `size` CSS px (the context is already scaled by the pixel ratio). */
export function drawMinimap(g: CanvasRenderingContext2D, size: number, v: MapView): void {
  const sn = Math.sin(v.yaw), cs = Math.cos(v.yaw);
  const cy = size * MINIMAP.courierY, scale = cy / ahead(v);
  const k = v.big ? 1.4 : 1;
  // world offset -> screen (heading up): forward = (sin, cos) in (x, z), right = (-cos, sin)
  const sx = (wx: number, wz: number) => size / 2 + ((wz - v.z) * sn - (wx - v.x) * cs) * scale;
  const sy = (wx: number, wz: number) => cy - ((wx - v.x) * sn + (wz - v.z) * cs) * scale;
  g.clearRect(0, 0, size, size);
  g.fillStyle = COL.bg; g.fillRect(0, 0, size, size);
  g.lineCap = 'round'; g.lineJoin = 'round';

  // streets
  const reach = (size - cy > cy ? size - cy : cy) / scale + P; // metres to the farthest corner, generous
  const i0 = Math.floor((v.x - reach) / P), i1 = Math.ceil((v.x + reach) / P);
  const j0 = Math.floor((v.z - reach) / P), j1 = Math.ceil((v.z + reach) / P);
  g.strokeStyle = COL.street; g.lineWidth = MINIMAP.streetPx * k;
  g.beginPath();
  xs.length = 0;
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const n: Node = { i, j };
    for (const h of FWD_EDGES) {
      const m = step(n, h), st = edgeState(v.seed, n, m);
      if (st.kind === 'closed') continue;
      const ax = i * P, az = j * P, bx = m.i * P, bz = m.j * P;
      if (st.kind === 'open') { g.moveTo(sx(ax, az), sy(ax, az)); g.lineTo(sx(bx, bz), sy(bx, bz)); continue; }
      // cul-de-sac: runs from the open end to 72 % and ends in an X
      const fromA = st.openFrom.i === i && st.openFrom.j === j, t = 0.72;
      const ox = fromA ? ax : bx, oz = fromA ? az : bz, ex = ox + ((fromA ? bx : ax) - ox) * t, ez = oz + ((fromA ? bz : az) - oz) * t;
      g.moveTo(sx(ox, oz), sy(ox, oz)); g.lineTo(sx(ex, ez), sy(ex, ez)); xs.push(sx(ex, ez), sy(ex, ez));
    }
  }
  g.stroke();
  g.strokeStyle = COL.cul; g.lineWidth = 2 * k;
  const r = 3.5 * k;
  g.beginPath();
  for (let q = 0; q < xs.length; q += 2) { g.moveTo(xs[q] - r, xs[q + 1] - r); g.lineTo(xs[q] + r, xs[q + 1] + r); g.moveTo(xs[q] + r, xs[q + 1] - r); g.lineTo(xs[q] - r, xs[q + 1] + r); }
  g.stroke();

  // route: courier -> junction ahead -> onwards, dark casing under a bright line
  if (v.route.length) {
    const path = () => { g.beginPath(); g.moveTo(size / 2, cy); for (const n of v.route) g.lineTo(sx(n.i * P, n.j * P), sy(n.i * P, n.j * P)); };
    g.strokeStyle = COL.casing; g.lineWidth = MINIMAP.casingPx * k; path(); g.stroke();
    g.strokeStyle = COL.route; g.lineWidth = MINIMAP.routePx * k; path(); g.stroke();
  }

  // destination flag: on the map, or pinned to the rim in its direction
  let fx = sx(v.dest.i * P, v.dest.j * P), fy = sy(v.dest.i * P, v.dest.j * P);
  const pad = 9 * k, dx = fx - size / 2, dy = fy - cy;
  if (fx < pad || fx > size - pad || fy < pad || fy > size - pad) {
    const s = Math.min(dx ? (dx > 0 ? size - pad - size / 2 : pad - size / 2) / dx : Infinity, dy ? (dy > 0 ? size - pad - cy : pad - cy) / dy : Infinity);
    fx = size / 2 + dx * s; fy = cy + dy * s;
  }
  g.strokeStyle = COL.casing; g.lineWidth = 2 * k; g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx, fy - 11 * k); g.stroke();
  g.fillStyle = COL.flag; g.beginPath(); g.moveTo(fx, fy - 11 * k); g.lineTo(fx + 8 * k, fy - 8 * k); g.lineTo(fx, fy - 5 * k); g.closePath(); g.fill();

  // courier arrow (always pointing up)
  const a = 7 * k;
  g.fillStyle = COL.me; g.strokeStyle = COL.bg; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(size / 2, cy - a * 1.3); g.lineTo(size / 2 + a, cy + a); g.lineTo(size / 2, cy + a * 0.45); g.lineTo(size / 2 - a, cy + a); g.closePath(); g.fill(); g.stroke();
}
