// Drop zone visuals (spec v5): a flush ground decal + a short veil that fades to zero. No beam, no beacon.
import * as THREE from 'three';
import { DROP, GRID, ORDERS } from '../config/tuning';
import { applyLook } from '../art/shaders/lookPatch';

const mat = (color: number, vertexColors = false): THREE.MeshBasicMaterial => {
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, vertexColors, fog: false,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -DROP.offset, polygonOffsetUnits: -DROP.offset });
  applyLook(m, false); // same world bend and fog as the street: the decal lies on the road at any distance
  return m;
};

/** Flat quad lifted a hair above the road (lift + polygon offset keep it stable from two blocks away). Soft edges via vertex colour. */
export function makeDropDecal(): THREE.Mesh {
  const w = GRID.laneWidth * 0.92 / 2, l = ORDERS.dropZoneLength / 2, e = 0.18; // e = soft rim share of the half size
  const pos: number[] = [], col: number[] = [];
  const quad = (x0: number, x1: number, z0: number, z1: number, c0: number, c1: number, c2: number, c3: number) => {
    pos.push(x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z0, x1, 0, z1, x0, 0, z1);
    for (const c of [c0, c1, c2, c0, c2, c3]) col.push(c, c * 0.82, c * 0.45);
  };
  const xi = w * (1 - e * 2), zi = l * (1 - e * 2);
  quad(-xi, xi, -zi, zi, 1, 1, 1, 1); // core
  // rim ring: fade 1 -> 0 outward
  quad(-w, -xi, -l, l, 0, 1, 1, 0); quad(xi, w, -l, l, 1, 0, 0, 1);
  quad(-xi, xi, -l, -zi, 0, 0, 1, 1); quad(-xi, xi, zi, l, 1, 1, 0, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, mat(0xffffff, true));
  m.renderOrder = 3; m.frustumCulled = false;
  return m;
}

/** Open-ended box around the zone: bright at the road, black (= nothing, additive) at DROP.veilHeight. */
export function makeDropVeil(): THREE.Mesh {
  const w = GRID.laneWidth * 0.46, l = ORDERS.dropZoneLength / 2, h = DROP.veilHeight;
  const corners: Array<[number, number]> = [[-w, -l], [w, -l], [w, l], [-w, l]];
  const pos: number[] = [], col: number[] = [];
  for (let k = 0; k < 4; k++) {
    const [ax, az] = corners[k], [bx, bz] = corners[(k + 1) % 4];
    pos.push(ax, 0, az, bx, 0, bz, bx, h, bz, ax, 0, az, bx, h, bz, ax, h, az);
    col.push(1, 0.85, 0.45, 1, 0.85, 0.45, 0, 0, 0, 1, 0.85, 0.45, 0, 0, 0, 0, 0, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, mat(0xffffff, true));
  m.renderOrder = 3; m.frustumCulled = false;
  return m;
}
