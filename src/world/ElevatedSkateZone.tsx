import { useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyVerticalGradient } from './geometryHelpers';
import { createWorldMaterials } from './materials';
import {
  CURVED_SKATE_WALLS,
  EAST_ROOF_Y,
  OVERPASS_Y,
  SKATE_DECKS,
  SKATE_RAMPS,
  SKATE_RAILS,
  WIND_TOWER_Y,
  evaluateRailPoint,
} from './skateZoneData';

const _dummy = new THREE.Object3D();

function normalizeForMerge(
  raw: THREE.BufferGeometry,
  withColor = true,
  bottomHex = '#d5c7ba',
  topHex = '#ffffff',
  power = 0.85,
): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const count = g.getAttribute('position').count;
  if (!g.getAttribute('uv')) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (withColor) {
    if (!g.getAttribute('color')) {
      applyVerticalGradient(g, bottomHex, topHex, power);
    }
  } else if (g.getAttribute('color')) {
    g.deleteAttribute('color');
  }
  return g;
}

function mergeList(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  if (!merged) throw new Error('Failed to merge ElevatedSkateZone geometry');
  return merged;
}

function buildRampGeometry(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  axis: 'x' | 'z',
  startY: number,
  endY: number,
  thickness = 0.72,
): THREE.BufferGeometry {
  const y00 = startY;
  const y10 = axis === 'x' ? endY : startY;
  const y01 = axis === 'x' ? startY : endY;
  const y11 = endY;

  const topVerts: Array<[number, number, number]> = [
    [minX, y00, minZ],
    [maxX, y10, minZ],
    [maxX, y11, maxZ],
    [minX, y01, maxZ],
  ];
  const botVerts: Array<[number, number, number]> = [
    [minX, y00 - thickness, minZ],
    [maxX, y10 - thickness, minZ],
    [maxX, y11 - thickness, maxZ],
    [minX, y01 - thickness, maxZ],
  ];
  const v = [...topVerts, ...botVerts];

  const quads: Array<[number, number, number, number]> = [
    [0, 3, 2, 1],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
    [1, 2, 6, 5],
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  for (const [a, b, c, d] of quads) {
    const tri = [v[a], v[b], v[c], v[a], v[c], v[d]];
    for (const p of tri) {
      positions.push(p[0], p[1], p[2]);
      uvs.push(p[0] * 0.12, p[2] * 0.12);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return applyVerticalGradient(geo, '#bdb09f', '#ffffff', 0.8);
}

function buildCurvedWallGeometry(
  cx: number,
  cz: number,
  radius: number,
  startAngle: number,
  endAngle: number,
  baseY: number,
  height: number,
  thickness = 0.65,
  segs = 18,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const rInner = radius;
  const rOuter = radius + thickness;

  const pushQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    u0: number,
    u1: number,
  ) => {
    positions.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
    uvs.push(u0, 0, u0, 1, u1, 1, u0, 0, u1, 1, u1, 0);
  };

  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const a0 = startAngle + (endAngle - startAngle) * t0;
    const a1 = startAngle + (endAngle - startAngle) * t1;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);

    const bankTop = 0.55;
    const iBot0: [number, number, number] = [cx + c0 * rInner, baseY, cz + s0 * rInner];
    const iBot1: [number, number, number] = [cx + c1 * rInner, baseY, cz + s1 * rInner];
    const iTop0: [number, number, number] = [cx + c0 * (rInner + bankTop), baseY + height, cz + s0 * (rInner + bankTop)];
    const iTop1: [number, number, number] = [cx + c1 * (rInner + bankTop), baseY + height, cz + s1 * (rInner + bankTop)];

    const oBot0: [number, number, number] = [cx + c0 * rOuter, baseY, cz + s0 * rOuter];
    const oBot1: [number, number, number] = [cx + c1 * rOuter, baseY, cz + s1 * rOuter];
    const oTop0: [number, number, number] = [cx + c0 * (rOuter + bankTop), baseY + height, cz + s0 * (rOuter + bankTop)];
    const oTop1: [number, number, number] = [cx + c1 * (rOuter + bankTop), baseY + height, cz + s1 * (rOuter + bankTop)];

    const u0 = t0 * 3.0;
    const u1 = t1 * 3.0;
    const flip = endAngle < startAngle;
    if (flip) {
      pushQuad(iBot0, iTop0, iTop1, iBot1, u0, u1);
      pushQuad(oBot1, oTop1, oTop0, oBot0, u1, u0);
      pushQuad(iTop0, oTop0, oTop1, iTop1, u0, u1);
    } else {
      pushQuad(iBot1, iTop1, iTop0, iBot0, u1, u0);
      pushQuad(oBot0, oTop0, oTop1, oBot1, u0, u1);
      pushQuad(iTop1, oTop1, oTop0, iTop0, u1, u0);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return applyVerticalGradient(geo, '#bfb2a2', '#ffffff', 0.82);
}

interface TowerWindowSpot {
  x: number;
  y: number;
  z: number;
  rotY: number;
  w: number;
  h: number;
}

/**
 * Stylized elevated rooftop, overpass, grind-rail, curved skate-wall, and tall wind-tower zone.
 * Keeps all walkable decks, launch ramps, rails & curved skate walls 100% collision-faithful
 * while upgrading supporting towers with sunlit windows, architectural floor ledges, textured
 * concrete, pitched glass conservatory, lower skyline roofs & rooftop greenery (~10 draw calls).
 */
export function ElevatedSkateZone({ visible }: { visible: boolean }) {
  const { gl } = useThree();
  const materials = useMemo(
    () => createWorldMaterials(gl.capabilities.getMaxAnisotropy()),
    [gl],
  );

  const windowInstRef = useRef<THREE.InstancedMesh>(null);
  const windowPlaneGeo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);

  const { merged, towerWindows } = useMemo(() => {
    const concreteParts: THREE.BufferGeometry[] = [];
    const towerBodyParts: THREE.BufferGeometry[] = [];
    const trimCoralParts: THREE.BufferGeometry[] = [];
    const trimTealParts: THREE.BufferGeometry[] = [];
    const railMetalParts: THREE.BufferGeometry[] = [];
    const glowAccentParts: THREE.BufferGeometry[] = [];
    const glassParts: THREE.BufferGeometry[] = [];
    const foliageParts: THREE.BufferGeometry[] = [];
    const windows: TowerWindowSpot[] = [];

    const addBox = (
      target: THREE.BufferGeometry[],
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      bevel = 0.14,
      withColor = true,
      bottomHex = '#cbc0b2',
      topHex = '#ffffff',
    ) => {
      const b = normalizeForMerge(
        new RoundedBoxGeometry(w, h, d, 1, Math.min(bevel, Math.min(w, h, d) * 0.35)),
        withColor,
        bottomHex,
        topHex,
      );
      b.translate(x, y, z);
      target.push(b);
    };

    const addShrub = (x: number, y: number, z: number, r = 0.72) => {
      const g = normalizeForMerge(new THREE.DodecahedronGeometry(r, 1), true, '#6f8d5a', '#a8bf7b', 0.75);
      g.scale(1.05, 0.85, 1.05);
      g.translate(x, y, z);
      foliageParts.push(g);
    };

    // 1. Rooftop & Overpass Decks + richly windowed supporting high-rise towers / flared viaduct piers
    for (const d of SKATE_DECKS) {
      const w = d.maxX - d.minX;
      const depth = d.maxZ - d.minZ;
      const cx = (d.minX + d.maxX) * 0.5;
      const cz = (d.minZ + d.maxZ) * 0.5;

      // Textured concrete skate deck slab
      addBox(concreteParts, cx, d.topY - 0.42, cz, w, 0.84, depth, 0.16, true, '#b9ac9b', '#efe6d8');

      // Decorative terracotta/teal fascia trim along the deck lip
      const trimTarget =
        d.trimColor === '#5c8486' || d.trimColor === '#8d9b8f' ? trimTealParts : trimCoralParts;
      addBox(trimTarget, cx, d.topY - 0.92, d.minZ + 0.25, w - 0.4, 0.34, 0.48, 0.06, false);
      addBox(trimTarget, cx, d.topY - 0.92, d.maxZ - 0.25, w - 0.4, 0.34, 0.48, 0.06, false);
      addBox(trimTarget, d.minX + 0.25, d.topY - 0.92, cz, 0.48, 0.34, depth - 0.4, 0.06, false);
      addBox(trimTarget, d.maxX - 0.25, d.topY - 0.92, cz, 0.48, 0.34, depth - 0.4, 0.06, false);

      // Supporting architecture extending cleanly down to -4.8 so nothing floats above WorldBackdrop
      const groundedBaseY = -4.8;
      const colH = d.topY - 0.84 - groundedBaseY;
      const colY = groundedBaseY + colH * 0.5;

      if (d.id === 'overpass_deck' || d.id === 'central_skybridge_deck') {
        const pierCount = 3;
        for (let p = 0; p < pierCount; p++) {
          const px = d.minX + 6 + ((w - 12) * p) / (pierCount - 1);
          // Twin chamfered viaduct piers + flared pier capitals + structural crossbeam
          addBox(concreteParts, px, colY, cz - depth * 0.27, 2.5, colH, 2.4, 0.22, true, '#a69a8c', '#dfd4c6');
          addBox(concreteParts, px, colY, cz + depth * 0.27, 2.5, colH, 2.4, 0.22, true, '#a69a8c', '#dfd4c6');
          addBox(concreteParts, px, d.topY - 1.55, cz, 3.2, 1.2, depth * 0.72, 0.16, true, '#aca092', '#e4d8ca');
          addBox(trimTealParts, px, d.topY - 2.35, cz - depth * 0.27, 2.8, 0.32, 2.7, 0.06, false);
          addBox(trimTealParts, px, d.topY - 2.35, cz + depth * 0.27, 2.8, 0.32, 2.7, 0.06, false);
        }
        // Subtle warm terracotta speed-flow center guide strip on long skating decks
        addBox(trimCoralParts, cx, d.topY + 0.012, cz, w - 6, 0.024, 0.36, 0.01, false);
      } else {
        const bw = w - 1.6;
        const bd = depth - 1.6;
        // Plastered warm-ivory high-rise apartment/studio tower mass
        addBox(towerBodyParts, cx, colY, cz, bw, colH, bd, 0.38, true, '#cfc2b2', '#f7efe2');

        // Rhythmic floor-band architectural ledges + sunlit afternoon window grid on all 4 facades
        const floorStep = 3.5;
        const firstFloorY = 1.6;
        const topWindowLimit = d.topY - 2.2;
        for (let fy = firstFloorY; fy <= topWindowLimit; fy += floorStep) {
          // Subtle projecting floor cornice ledge
          addBox(concreteParts, cx, fy - 1.1, cz, bw + 0.45, 0.26, bd + 0.45, 0.06, true, '#b9ad9e', '#e5dacb');

          // South (+Z) and North (-Z) windows
          const colsX = Math.max(2, Math.min(6, Math.floor((bw - 3.5) / 3.8)));
          const spanX = bw - 4.2;
          for (let c = 0; c < colsX; c++) {
            const wx = cx - spanX * 0.5 + (colsX === 1 ? 0 : (c / (colsX - 1)) * spanX);
            windows.push({ x: wx, y: fy, z: cz + bd * 0.5 + 0.06, rotY: 0, w: 1.55, h: 1.7 });
            windows.push({ x: wx, y: fy, z: cz - bd * 0.5 - 0.06, rotY: Math.PI, w: 1.55, h: 1.7 });
          }

          // East (+X) and West (-X) windows
          const colsZ = Math.max(2, Math.min(5, Math.floor((bd - 3.5) / 3.8)));
          const spanZ = bd - 4.2;
          for (let c = 0; c < colsZ; c++) {
            const wz = cz - spanZ * 0.5 + (colsZ === 1 ? 0 : (c / (colsZ - 1)) * spanZ);
            windows.push({ x: cx + bw * 0.5 + 0.06, y: fy, z: wz, rotY: Math.PI * 0.5, w: 1.55, h: 1.7 });
            windows.push({ x: cx - bw * 0.5 - 0.06, y: fy, z: wz, rotY: -Math.PI * 0.5, w: 1.55, h: 1.7 });
          }
        }
      }
    }

    // Subtle lower city-skyline backdrop roofs nestled well beneath the elevated bridges (y <= 5.5m)
    const lowerRoofs: Array<[number, number, number, number, number]> = [
      [104, -84, 14, 7.6, 12],
      [82, -83, 12, 6.8, 10],
      [62, -92, 13, 8.2, 11],
      [118, -81, 12, 7.2, 10],
      [148, -68, 11, 6.5, 11],
    ];
    for (const [rx, rz, rw, rh, rd] of lowerRoofs) {
      const base = -4.8;
      const totalH = rh - base;
      addBox(towerBodyParts, rx, base + totalH * 0.5, rz, rw, totalH, rd, 0.28, true, '#c5b7a7', '#eee3d3');
      addBox(trimCoralParts, rx, rh + 0.22, rz, rw + 0.5, 0.44, rd + 0.5, 0.08, false);
    }

    // 2. Launch & Slope-Aligned Landing Ramps + glowing lip guides
    for (const r of SKATE_RAMPS) {
      concreteParts.push(
        buildRampGeometry(r.minX, r.maxX, r.minZ, r.maxZ, r.axis, r.startY, r.endY, 0.72),
      );

      const highIsStart = r.startY > r.endY;
      if (r.axis === 'z') {
        const lipZ = highIsStart ? r.minZ + 0.35 : r.maxZ - 0.35;
        const lipY = Math.max(r.startY, r.endY) + 0.025;
        addBox(glowAccentParts, (r.minX + r.maxX) * 0.5, lipY, lipZ, r.maxX - r.minX - 0.8, 0.05, 0.35, 0.02, false);
      } else {
        const lipX = highIsStart ? r.minX + 0.35 : r.maxX - 0.35;
        const lipY = Math.max(r.startY, r.endY) + 0.025;
        addBox(glowAccentParts, lipX, lipY, (r.minZ + r.maxZ) * 0.5, 0.35, 0.05, r.maxZ - r.minZ - 0.8, 0.02, false);
      }

      const lipMaxY = Math.max(r.startY, r.endY);
      if (lipMaxY > 4.5) {
        const px = r.axis === 'x' ? (highIsStart ? r.minX + 1.4 : r.maxX - 1.4) : (r.minX + r.maxX) * 0.5;
        const pz = r.axis === 'z' ? (highIsStart ? r.minZ + 1.4 : r.maxZ - 1.4) : (r.minZ + r.maxZ) * 0.5;
        const h = lipMaxY - -4.5;
        if (h > 1.2) {
          addBox(concreteParts, px, -4.5 + h * 0.5, pz, 2.2, h, 2.2, 0.2, true, '#a69a8c', '#dfd4c6');
        }
      }
    }

    // 3. Grind Rails (sleek tubular steel rails + glowing highlight strip + stanchions)
    const pt = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, length: 1 };
    for (const rail of SKATE_RAILS) {
      const samples = rail.archY > 0.01 ? 14 : 6;
      const curvePts: THREE.Vector3[] = [];
      for (let i = 0; i <= samples; i++) {
        evaluateRailPoint(rail, i / samples, pt);
        curvePts.push(new THREE.Vector3(pt.x, pt.y, pt.z));
      }
      const curve = new THREE.CatmullRomCurve3(curvePts);
      railMetalParts.push(normalizeForMerge(new THREE.TubeGeometry(curve, samples * 2, 0.095, 7, false), false));

      const glowPts = curvePts.map((p) => new THREE.Vector3(p.x, p.y + 0.09, p.z));
      const glowCurve = new THREE.CatmullRomCurve3(glowPts);
      glowAccentParts.push(normalizeForMerge(new THREE.TubeGeometry(glowCurve, samples * 2, 0.028, 5, false), false));

      for (const frac of [0.04, 0.5, 0.96]) {
        evaluateRailPoint(rail, frac, pt);
        const postH = 0.95;
        const post = normalizeForMerge(new THREE.CylinderGeometry(0.06, 0.08, postH, 6), false);
        post.translate(pt.x, pt.y - postH * 0.5, pt.z);
        railMetalParts.push(post);
      }
    }

    // 4. Sweeping Curved Skate Walls (textured concrete + coral speed stripe)
    for (const w of CURVED_SKATE_WALLS) {
      concreteParts.push(
        buildCurvedWallGeometry(w.cx, w.cz, w.radius, w.startAngle, w.endAngle, w.baseY, w.height, 0.72, 18),
      );
      trimCoralParts.push(
        normalizeForMerge(
          buildCurvedWallGeometry(
            w.cx,
            w.cz,
            w.radius - 0.03,
            w.startAngle,
            w.endAngle,
            w.baseY + w.height * 0.48,
            0.34,
            0.14,
            18,
          ),
          false,
        ),
      );
    }

    // 5. Upgraded Rooftop Landmarks (all strictly within existing ELEVATED_SOLID_COLLIDERS footprints!)
    // 5a. Overpass Kiosk (Trạm gác cầu vượt Bắc: x=109.5..114.0, z=-71.8..-68.2)
    addBox(concreteParts, 111.75, OVERPASS_Y + 0.22, -70.0, 4.5, 0.44, 3.5, 0.08, true, '#a69a8c', '#d8cdc0');
    addBox(towerBodyParts, 111.75, OVERPASS_Y + 1.55, -70.0, 4.3, 2.8, 3.3, 0.16, true, '#d8cbba', '#f9f2e6');
    addBox(trimCoralParts, 111.75, OVERPASS_Y + 3.12, -70.0, 5.15, 0.36, 4.15, 0.1, false);
    // Kiosk service awning & warm lit window + rooftop AC vent
    addBox(trimTealParts, 111.75, OVERPASS_Y + 2.55, -68.12, 3.2, 0.16, 0.85, 0.04, false);
    addBox(glowAccentParts, 111.75, OVERPASS_Y + 1.75, -68.3, 2.3, 1.0, 0.12, 0.04, false);
    addBox(concreteParts, 110.6, OVERPASS_Y + 3.55, -70.4, 1.1, 0.55, 0.85, 0.06, true, '#c5bbb0', '#ece5da');

    // 5b. Rooftop Greenhouse (Vườn kính sân thượng: x=156.5..164.0, z=-106.5..-98.0)
    const gx = 160.25;
    const gz = -102.25;
    addBox(towerBodyParts, gx, EAST_ROOF_Y + 0.55, gz, 7.2, 1.1, 8.2, 0.12, true, '#cfc2b2', '#f4eadc');
    // Translucent glass conservatory walls & pitched glass roof prism
    addBox(glassParts, gx, EAST_ROOF_Y + 2.35, gz, 6.7, 2.5, 7.7, 0.12, false);
    const roofPrism = normalizeForMerge(new THREE.ConeGeometry(5.1, 1.9, 4), false);
    roofPrism.rotateY(Math.PI * 0.25);
    roofPrism.scale(0.95, 1.0, 1.08);
    roofPrism.translate(gx, EAST_ROOF_Y + 4.5, gz);
    glassParts.push(roofPrism);
    // Crisp teal conservatory steel corner mullions, mid-bar & roof ridge frame
    for (const mx of [-3.38, 0, 3.38]) {
      for (const mz of [-3.88, 3.88]) {
        addBox(trimTealParts, gx + mx, EAST_ROOF_Y + 2.35, gz + mz, 0.16, 2.65, 0.16, 0.03, false);
      }
    }
    addBox(trimTealParts, gx, EAST_ROOF_Y + 3.62, gz, 7.1, 0.24, 8.1, 0.06, false);
    addBox(trimTealParts, gx, EAST_ROOF_Y + 5.45, gz, 0.24, 0.24, 2.2, 0.04, false);
    // Lush potted greenery & glowing conservatory lamp visible inside the glass!
    addShrub(gx - 1.5, EAST_ROOF_Y + 1.65, gz - 1.6, 1.05);
    addShrub(gx + 1.4, EAST_ROOF_Y + 1.85, gz + 1.4, 1.15);
    addShrub(gx - 1.2, EAST_ROOF_Y + 1.55, gz + 1.9, 0.88);
    addShrub(gx + 1.5, EAST_ROOF_Y + 1.55, gz - 1.7, 0.92);
    addBox(glowAccentParts, gx, EAST_ROOF_Y + 2.95, gz, 0.55, 0.55, 0.55, 0.18, false);
    // Decorative terracotta planter flanking the greenhouse south-east corner (outside riding line)
    addBox(trimCoralParts, 163.5, EAST_ROOF_Y + 0.42, -96.6, 1.1, 0.84, 1.1, 0.08, false);
    addShrub(163.5, EAST_ROOF_Y + 1.25, -96.6, 0.72);

    // 5c. Tall Wind Tower Landmark (Trạm gió đỉnh tháp: x=35.5..40.5, z=-106.5..-101.5)
    addBox(concreteParts, 38.0, WIND_TOWER_Y + 0.25, -104.0, 5.1, 0.5, 5.1, 0.08, true, '#a69a8c', '#d8cdc0');
    addBox(towerBodyParts, 38.0, WIND_TOWER_Y + 2.25, -104.0, 4.7, 4.1, 4.7, 0.2, true, '#d8cbba', '#f9f2e6');
    addBox(trimCoralParts, 38.0, WIND_TOWER_Y + 4.45, -104.0, 5.45, 0.42, 5.45, 0.12, false);
    // Warm sunlit tower control windows
    windows.push({ x: 40.39, y: WIND_TOWER_Y + 2.4, z: -104.0, rotY: Math.PI * 0.5, w: 2.1, h: 1.3 });
    windows.push({ x: 38.0, y: WIND_TOWER_Y + 2.4, z: -101.61, rotY: 0, w: 2.1, h: 1.3 });

    const mast = normalizeForMerge(new THREE.CylinderGeometry(0.24, 0.48, 13.0, 10), false);
    mast.translate(38.0, WIND_TOWER_Y + 10.8, -104.0);
    railMetalParts.push(mast);
    // Diagonal steel guy struts bracing the wind mast to the control roof
    const strutCoords: Array<[number, number]> = [
      [-1.7, -1.7],
      [1.7, -1.7],
      [-1.7, 1.7],
      [1.7, 1.7],
    ];
    for (const [sx, sz] of strutCoords) {
      const curve = new THREE.LineCurve3(
        new THREE.Vector3(38.0 + sx, WIND_TOWER_Y + 4.5, -104.0 + sz),
        new THREE.Vector3(38.0, WIND_TOWER_Y + 9.2, -104.0),
      );
      railMetalParts.push(normalizeForMerge(new THREE.TubeGeometry(curve, 3, 0.075, 5, false), false));
    }
    // Dual wind-station sensor rings & glowing sunset beacon orb at mast tip
    const ring1 = normalizeForMerge(new THREE.TorusGeometry(2.25, 0.14, 8, 22), false);
    ring1.rotateX(Math.PI * 0.5);
    ring1.translate(38.0, WIND_TOWER_Y + 13.6, -104.0);
    trimCoralParts.push(ring1);
    const ring2 = normalizeForMerge(new THREE.TorusGeometry(1.45, 0.1, 8, 18), false);
    ring2.rotateX(Math.PI * 0.5);
    ring2.translate(38.0, WIND_TOWER_Y + 15.3, -104.0);
    trimTealParts.push(ring2);
    const beacon = normalizeForMerge(new THREE.SphereGeometry(0.65, 12, 10), false);
    beacon.translate(38.0, WIND_TOWER_Y + 17.5, -104.0);
    glowAccentParts.push(beacon);

    return {
      merged: {
        concrete: mergeList(concreteParts),
        towerBody: mergeList(towerBodyParts),
        trimCoral: mergeList(trimCoralParts),
        trimTeal: mergeList(trimTealParts),
        railMetal: mergeList(railMetalParts),
        glowAccent: mergeList(glowAccentParts),
        glass: mergeList(glassParts),
        foliage: mergeList(foliageParts),
      },
      towerWindows: windows,
    };
  }, []);

  useEffect(() => {
    if (!windowInstRef.current) return;
    towerWindows.forEach((w, i) => {
      _dummy.position.set(w.x, w.y, w.z);
      _dummy.rotation.set(0, w.rotY, 0);
      _dummy.scale.set(w.w, w.h, 1);
      _dummy.updateMatrix();
      windowInstRef.current!.setMatrixAt(i, _dummy.matrix);
    });
    windowInstRef.current.instanceMatrix.needsUpdate = true;
    windowInstRef.current.computeBoundingSphere();
  }, [towerWindows]);

  useEffect(() => {
    return () => {
      materials.dispose();
      windowPlaneGeo.dispose();
      Object.values(merged).forEach((g) => g.dispose());
    };
  }, [materials, windowPlaneGeo, merged]);

  return (
    <group name="ElevatedSkateZone" visible={visible}>
      <mesh geometry={merged.concrete} material={materials.concrete} castShadow receiveShadow />
      <mesh geometry={merged.towerBody} material={materials.buildingWall} castShadow receiveShadow />
      <mesh geometry={merged.trimCoral} castShadow receiveShadow>
        <meshStandardMaterial color="#cf694b" roughness={0.72} metalness={0.04} />
      </mesh>
      <mesh geometry={merged.trimTeal} castShadow receiveShadow>
        <meshStandardMaterial color="#5e8486" roughness={0.74} metalness={0.04} />
      </mesh>
      <mesh geometry={merged.railMetal} castShadow receiveShadow>
        <meshStandardMaterial color="#545861" roughness={0.38} metalness={0.55} />
      </mesh>
      <mesh geometry={merged.foliage} material={materials.foliage} castShadow receiveShadow />
      <mesh geometry={merged.glowAccent}>
        <meshStandardMaterial
          color="#fff0c8"
          emissive="#ffbb66"
          emissiveIntensity={1.25}
          roughness={0.3}
        />
      </mesh>
      <mesh geometry={merged.glass}>
        <meshStandardMaterial
          color="#cfe2e8"
          roughness={0.18}
          metalness={0.1}
          transparent
          opacity={0.62}
        />
      </mesh>

      {/* Sunlit high-rise tower & control cabin windows (1 instanced draw call) */}
      {towerWindows.length > 0 && (
        <instancedMesh
          ref={windowInstRef}
          args={[windowPlaneGeo, materials.windowGlass, towerWindows.length]}
        />
      )}
    </group>
  );
}
