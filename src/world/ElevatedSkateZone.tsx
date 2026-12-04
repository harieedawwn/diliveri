import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createConcretePanelTexture,
  createHighriseFacadeTexture,
  createWoodPlankTexture,
} from './materials';
import {
  CURVED_SKATE_WALLS,
  EAST_ROOF_Y,
  OVERPASS_Y,
  SKATE_DECKS,
  SKATE_RAMPS,
  SKATE_RAILS,
  SKYBRIDGE_Y,
  WIND_TOWER_Y,
  evaluateRailPoint,
} from './skateZoneData';

function normalizeForMerge(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (!g.getAttribute('uv')) {
    const count = g.getAttribute('position').count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (g.getAttribute('color')) g.deleteAttribute('color');
  raw.dispose();
  return g;
}

function mergeList(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (list.length === 0) return new THREE.BoxGeometry(0.05, 0.05, 0.05);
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
    positions.push(...v[a], ...v[b], ...v[c], ...v[a], ...v[c], ...v[d]);
    uvs.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a grounded masonry embankment wedge beneath a sloped launch ramp extending cleanly down
 * to baseY so the ramp looks architecturally anchored into the hillside instead of floating.
 */
function buildRampAbutmentGeometry(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  startY: number,
  endY: number,
  baseY: number,
): THREE.BufferGeometry {
  const inset = 0.22;
  const x0 = minX + inset;
  const x1 = maxX - inset;
  const z0 = minZ + 0.12;
  const z1 = maxZ - 0.12;
  const topN = startY - 0.66;
  const topS = endY - 0.66;

  const v: Array<[number, number, number]> = [
    [x0, topN, z0],
    [x1, topN, z0],
    [x1, topS, z1],
    [x0, topS, z1],
    [x0, baseY, z0],
    [x1, baseY, z0],
    [x1, baseY, z1],
    [x0, baseY, z1],
  ];
  const quads: Array<[number, number, number, number]> = [
    [0, 1, 5, 4], // North face
    [2, 3, 7, 6], // South face
    [3, 0, 4, 7], // West face
    [1, 2, 6, 5], // East face
  ];
  const positions: number[] = [];
  const uvs: number[] = [];
  for (const [a, b, c, d] of quads) {
    positions.push(...v[a], ...v[b], ...v[c], ...v[a], ...v[c], ...v[d]);
    uvs.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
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

    const flip = endAngle < startAngle;
    if (flip) {
      pushQuad(iBot0, iTop0, iTop1, iBot1, t0 * 4, t1 * 4);
      pushQuad(oBot1, oTop1, oTop0, oBot0, t1 * 4, t0 * 4);
      pushQuad(iTop0, oTop0, oTop1, iTop1, t0 * 4, t1 * 4);
    } else {
      pushQuad(iBot1, iTop1, iTop0, iBot0, t1 * 4, t0 * 4);
      pushQuad(oBot0, oTop0, oTop1, oBot1, t0 * 4, t1 * 4);
      pushQuad(iTop1, oTop1, oTop0, iTop0, t1 * 4, t0 * 4);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Max-detail elevated rooftop, overpass, grind-rail, curved skate-wall, and tall wind-tower zone.
 * Aggressively merges static meshes by material (~13 draw calls total) while delivering sunlit
 * apartment highrise facades, framed botanical greenhouse, timber rooftop pergolas with festoon
 * lanterns, stainless Vietnamese water tanks, tilted solar arrays, flower planter beds, and a
 * live-spinning wind-tower anemometer.
 */
export function ElevatedSkateZone({ visible }: { visible: boolean }) {
  const { gl } = useThree();
  const anemometerRef = useRef<THREE.Group>(null);

  const textures = useMemo(() => {
    const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
    const concreteTex = createConcretePanelTexture(6, 4);
    const highriseTex = createHighriseFacadeTexture();
    const woodTex = createWoodPlankTexture(2, 2);
    for (const t of [concreteTex, highriseTex, woodTex]) {
      t.anisotropy = aniso;
    }
    return { concreteTex, highriseTex, woodTex };
  }, [gl]);

  const merged = useMemo(() => {
    const concreteParts: THREE.BufferGeometry[] = [];
    const highriseParts: THREE.BufferGeometry[] = [];
    const pierParts: THREE.BufferGeometry[] = [];
    const trimCoralParts: THREE.BufferGeometry[] = [];
    const trimTealParts: THREE.BufferGeometry[] = [];
    const railMetalParts: THREE.BufferGeometry[] = [];
    const inoxParts: THREE.BufferGeometry[] = [];
    const solarParts: THREE.BufferGeometry[] = [];
    const woodParts: THREE.BufferGeometry[] = [];
    const foliageParts: THREE.BufferGeometry[] = [];
    const blossomParts: THREE.BufferGeometry[] = [];
    const glowAccentParts: THREE.BufferGeometry[] = [];
    const glassParts: THREE.BufferGeometry[] = [];

    const addBox = (
      target: THREE.BufferGeometry[],
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      bevel = 0.14,
      rotX = 0,
      rotY = 0,
      rotZ = 0,
    ) => {
      const b = normalizeForMerge(
        new RoundedBoxGeometry(w, h, d, 1, Math.min(bevel, Math.min(w, h, d) * 0.32)),
      );
      if (rotX !== 0) b.rotateX(rotX);
      if (rotZ !== 0) b.rotateZ(rotZ);
      if (rotY !== 0) b.rotateY(rotY);
      b.translate(x, y, z);
      target.push(b);
    };

    const addCyl = (
      target: THREE.BufferGeometry[],
      x: number,
      y: number,
      z: number,
      rt: number,
      rb: number,
      h: number,
      segs = 10,
      rotX = 0,
      rotZ = 0,
    ) => {
      const c = normalizeForMerge(new THREE.CylinderGeometry(rt, rb, h, segs));
      if (rotX !== 0) c.rotateX(rotX);
      if (rotZ !== 0) c.rotateZ(rotZ);
      c.translate(x, y, z);
      target.push(c);
    };

    // 1. Rooftop & Overpass Decks + Sunlit Highrise Apartment Towers / Viaduct Piers underneath
    for (const d of SKATE_DECKS) {
      const w = d.maxX - d.minX;
      const depth = d.maxZ - d.minZ;
      const cx = (d.minX + d.maxX) * 0.5;
      const cz = (d.minZ + d.maxZ) * 0.5;

      addBox(concreteParts, cx, d.topY - 0.42, cz, w, 0.84, depth, 0.16);

      const trimTarget = d.trimColor === '#5c8486' || d.trimColor === '#8d9b8f' ? trimTealParts : trimCoralParts;
      addBox(trimTarget, cx, d.topY - 0.92, d.minZ + 0.25, w - 0.4, 0.34, 0.46, 0.06);
      addBox(trimTarget, cx, d.topY - 0.92, d.maxZ - 0.25, w - 0.4, 0.34, 0.46, 0.06);
      addBox(trimTarget, d.minX + 0.25, d.topY - 0.92, cz, 0.46, 0.34, depth - 0.4, 0.06);
      addBox(trimTarget, d.maxX - 0.25, d.topY - 0.92, cz, 0.46, 0.34, depth - 0.4, 0.06);

      const colH = d.topY - 0.84 - d.baseY;
      const colY = d.baseY + colH * 0.5;
      if (d.id === 'overpass_deck' || d.id === 'central_skybridge_deck') {
        const pierCount = 3;
        for (let p = 0; p < pierCount; p++) {
          const px = d.minX + 6 + ((w - 12) * p) / (pierCount - 1);
          addCyl(pierParts, px, colY, cz - depth * 0.28, 1.15, 1.4, colH, 8);
          addCyl(pierParts, px, colY, cz + depth * 0.28, 1.15, 1.4, colH, 8);
          addBox(pierParts, px, d.topY - 1.25, cz, 2.8, 0.85, depth * 0.72, 0.16);
        }
        // Speed-flow center guide strip + directional skate chevrons on long skating decks
        addBox(trimCoralParts, cx, d.topY + 0.012, cz, w - 6, 0.024, 0.34, 0.01);
        for (let chevX = d.minX + 10; chevX <= d.maxX - 10; chevX += 11) {
          addBox(trimCoralParts, chevX, d.topY + 0.016, cz - 0.55, 1.35, 0.022, 0.22, 0.01, 0, -0.58);
          addBox(trimCoralParts, chevX, d.topY + 0.016, cz + 0.55, 1.35, 0.022, 0.22, 0.01, 0, 0.58);
        }
      } else {
        // Textured sunlit apartment highrise mass + decorative roof parapet plinth
        addBox(highriseParts, cx, colY, cz, w - 1.6, colH, depth - 1.6, 0.28);
        addBox(pierParts, cx, d.baseY + 1.2, cz, w - 1.1, 2.4, depth - 1.1, 0.2);
      }
    }

    // 2. Launch & Slope-Aligned Landing Ramps + warm glowing leading edges & entry bollards
    for (const r of SKATE_RAMPS) {
      const geo = normalizeForMerge(
        buildRampGeometry(r.minX, r.maxX, r.minZ, r.maxZ, r.axis, r.startY, r.endY, 0.72),
      );
      concreteParts.push(geo);

      const highIsStart = r.startY > r.endY;
      const lipMaxY = Math.max(r.startY, r.endY);
      if (r.axis === 'z') {
        const lipZ = highIsStart ? r.minZ + 0.35 : r.maxZ - 0.35;
        addBox(glowAccentParts, (r.minX + r.maxX) * 0.5, lipMaxY + 0.028, lipZ, r.maxX - r.minX - 0.8, 0.05, 0.36, 0.02);
      } else {
        const lipX = highIsStart ? r.minX + 0.35 : r.maxX - 0.35;
        addBox(glowAccentParts, lipX, lipMaxY + 0.028, (r.minZ + r.maxZ) * 0.5, 0.36, 0.05, r.maxZ - r.minZ - 0.8, 0.02);
      }

      if (r.id === 'north_gate_launch_ramp') {
        // Grounded solid masonry abutment wedge anchoring the hillside ramp with zero floating lip
        pierParts.push(
          normalizeForMerge(
            buildRampAbutmentGeometry(r.minX, r.maxX, r.minZ, r.maxZ, r.startY, r.endY, -0.35),
          ),
        );
        // Side concrete curb trim rails framing the launch ramp cleanly
        for (const sideX of [r.minX + 0.16, r.maxX - 0.16]) {
          trimCoralParts.push(
            normalizeForMerge(
              buildRampGeometry(sideX - 0.12, sideX + 0.12, r.minZ + 0.2, r.maxZ - 0.2, 'z', r.startY + 0.12, r.endY + 0.12, 0.16),
            ),
          );
        }
      } else if (lipMaxY > 4.5) {
        const px = r.axis === 'x' ? (highIsStart ? r.minX + 1.4 : r.maxX - 1.4) : (r.minX + r.maxX) * 0.5;
        const pz = r.axis === 'z' ? (highIsStart ? r.minZ + 1.4 : r.maxZ - 1.4) : (r.minZ + r.maxZ) * 0.5;
        const h = lipMaxY - 0.8;
        if (h > 1.2) {
          addCyl(pierParts, px, h * 0.5 - 0.5, pz, 1.0, 1.22, h, 8);
        }
      }
    }

    // 3. Sleek Tubular Steel Grind Rails + warm top highlight strip + stanchions
    const pt = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, length: 1 };
    for (const rail of SKATE_RAILS) {
      const samples = rail.archY > 0.01 ? 14 : 6;
      const curvePts: THREE.Vector3[] = [];
      for (let i = 0; i <= samples; i++) {
        evaluateRailPoint(rail, i / samples, pt);
        curvePts.push(new THREE.Vector3(pt.x, pt.y, pt.z));
      }
      const curve = new THREE.CatmullRomCurve3(curvePts);
      railMetalParts.push(normalizeForMerge(new THREE.TubeGeometry(curve, samples * 2, 0.095, 7, false)));

      const glowPts = curvePts.map((p) => new THREE.Vector3(p.x, p.y + 0.09, p.z));
      const glowCurve = new THREE.CatmullRomCurve3(glowPts);
      glowAccentParts.push(normalizeForMerge(new THREE.TubeGeometry(glowCurve, samples * 2, 0.028, 5, false)));

      for (const frac of [0.04, 0.5, 0.96]) {
        evaluateRailPoint(rail, frac, pt);
        addCyl(railMetalParts, pt.x, pt.y - 0.48, pt.z, 0.06, 0.085, 0.96, 6);
      }
    }

    // 4. Sweeping Banked Curved Skate Walls + coral riding stripe + top coping rim
    for (const w of CURVED_SKATE_WALLS) {
      concreteParts.push(
        normalizeForMerge(
          buildCurvedWallGeometry(w.cx, w.cz, w.radius, w.startAngle, w.endAngle, w.baseY, w.height, 0.72, 18),
        ),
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
            0.36,
            0.14,
            18,
          ),
        ),
      );
      railMetalParts.push(
        normalizeForMerge(
          buildCurvedWallGeometry(
            w.cx,
            w.cz,
            w.radius + 0.5,
            w.startAngle,
            w.endAngle,
            w.baseY + w.height,
            0.16,
            0.78,
            18,
          ),
        ),
      );
    }

    // 5. Landmark Structures on Rooftops
    // 5a. Overpass Café Kiosk (Trạm gác cầu vượt Bắc) with coral trim, awning struts, espresso bar, menu board, stools & side window
    addBox(pierParts, 111.75, OVERPASS_Y + 1.5, -70.0, 4.4, 3.0, 3.4, 0.16);
    // Warm timber wainscoting skirt & coral corner pilasters so no wall is a blank cream box
    addBox(woodParts, 111.75, OVERPASS_Y + 0.52, -70.0, 4.52, 1.04, 3.52, 0.08);
    for (const kx of [109.56, 113.94]) {
      for (const kz of [-71.68, -68.32]) {
        addBox(trimCoralParts, kx, OVERPASS_Y + 1.52, kz, 0.24, 3.04, 0.24, 0.04);
      }
    }
    addBox(trimCoralParts, 111.75, OVERPASS_Y + 3.16, -70.0, 5.2, 0.36, 4.2, 0.1);
    addBox(trimCoralParts, 111.75, OVERPASS_Y + 2.58, -67.85, 3.8, 0.14, 1.15, 0.05, 0.26);
    // Diagonal steel awning support struts cleanly anchored from kiosk front wall to awning underside
    for (const ax of [110.2, 113.3]) {
      addCyl(railMetalParts, ax, OVERPASS_Y + 2.22, -68.0, 0.032, 0.032, 0.72, 6, Math.PI * 0.25);
    }
    // Timber serving counter, stainless espresso machine, ceramic cups & 3 bar stools
    addBox(woodParts, 111.75, OVERPASS_Y + 1.18, -68.05, 3.1, 0.14, 0.62, 0.04);
    addBox(inoxParts, 110.85, OVERPASS_Y + 1.46, -68.06, 0.54, 0.42, 0.38, 0.04);
    addCyl(trimCoralParts, 111.65, OVERPASS_Y + 1.34, -67.96, 0.08, 0.06, 0.16, 7);
    addCyl(trimCoralParts, 111.88, OVERPASS_Y + 1.34, -67.96, 0.08, 0.06, 0.16, 7);
    addBox(glowAccentParts, 111.55, OVERPASS_Y + 1.88, -68.24, 2.2, 1.0, 0.12, 0.04);
    // Hanging chalkboard menu sign beside serving window (cleanly spaced from right coral pilaster)
    addBox(woodParts, 113.26, OVERPASS_Y + 1.88, -68.22, 0.72, 1.04, 0.08, 0.02);
    addBox(solarParts, 113.26, OVERPASS_Y + 1.88, -68.17, 0.58, 0.88, 0.04, 0.01);
    for (const sx of [110.65, 111.75, 112.85]) {
      addCyl(railMetalParts, sx, OVERPASS_Y + 0.34, -67.32, 0.04, 0.06, 0.68, 6);
      addCyl(woodParts, sx, OVERPASS_Y + 0.7, -67.32, 0.24, 0.24, 0.08, 10);
    }
    // Open 4-bar framed side café windows (zero coplanar Z-fighting!) + terracotta flower boxes on West & East walls
    for (const [sideX, sign] of [
      [109.54, -1],
      [113.96, 1],
    ] as const) {
      const frameX = sideX + sign * 0.04;
      const winY = OVERPASS_Y + 1.9;
      // 4 perimeter teal frame rails + center mullion
      addBox(trimTealParts, frameX, winY + 0.54, -70.0, 0.11, 0.12, 1.66, 0.02);
      addBox(trimTealParts, frameX, winY - 0.54, -70.0, 0.11, 0.12, 1.66, 0.02);
      addBox(trimTealParts, frameX, winY, -70.77, 0.11, 1.08, 0.12, 0.02);
      addBox(trimTealParts, frameX, winY, -69.23, 0.11, 1.08, 0.12, 0.02);
      addBox(trimTealParts, frameX + sign * 0.02, winY, -70.0, 0.07, 0.96, 0.06, 0.01);
      // Recessed dark-interior backing + cleanly separated outer glass pane
      addBox(solarParts, sideX + sign * 0.01, winY, -70.0, 0.03, 0.96, 1.42, 0.01);
      addBox(glassParts, sideX + sign * 0.065, winY, -70.0, 0.025, 0.94, 1.4, 0.01);
      // Terracotta flower box beneath window
      addBox(trimCoralParts, sideX + sign * 0.24, OVERPASS_Y + 1.16, -70.0, 0.36, 0.3, 1.56, 0.04);
      const fb = normalizeForMerge(new THREE.DodecahedronGeometry(0.32, 1));
      fb.scale(0.8, 0.65, 2.0);
      fb.translate(sideX + sign * 0.24, OVERPASS_Y + 1.42, -70.0);
      foliageParts.push(fb);
      const fl = normalizeForMerge(new THREE.DodecahedronGeometry(0.14, 0));
      fl.translate(sideX + sign * 0.28, OVERPASS_Y + 1.56, -69.7);
      blossomParts.push(fl);
    }

    // 5b. Framed Botanical Rooftop Greenhouse (Vườn kính sân thượng) with pitched glass roof & lush indoor plants
    const ghX = 160.25;
    const ghZ = -102.25;
    addBox(pierParts, ghX, EAST_ROOF_Y + 0.55, ghZ, 7.2, 1.1, 8.2, 0.12);
    addBox(glassParts, ghX, EAST_ROOF_Y + 2.45, ghZ, 6.8, 2.75, 7.8, 0.12);
    // Pitched greenhouse glass roof gable + teal framing mullions
    addBox(glassParts, ghX - 1.65, EAST_ROOF_Y + 4.35, ghZ, 3.7, 0.16, 7.9, 0.05, 0, 0, 0.36);
    addBox(glassParts, ghX + 1.65, EAST_ROOF_Y + 4.35, ghZ, 3.7, 0.16, 7.9, 0.05, 0, 0, -0.36);
    addBox(trimTealParts, ghX, EAST_ROOF_Y + 5.02, ghZ, 0.24, 0.24, 8.1, 0.05);
    addBox(trimTealParts, ghX, EAST_ROOF_Y + 3.86, ghZ - 3.95, 7.1, 0.18, 0.2, 0.04);
    addBox(trimTealParts, ghX, EAST_ROOF_Y + 3.86, ghZ + 3.95, 7.1, 0.18, 0.2, 0.04);
    for (const mx of [ghX - 3.45, ghX, ghX + 3.45]) {
      for (const mz of [ghZ - 3.9, ghZ - 1.3, ghZ + 1.3, ghZ + 3.9]) {
        if (mx === ghX && Math.abs(mz - ghZ) < 3.5) continue;
        addBox(trimTealParts, mx, EAST_ROOF_Y + 2.45, mz, 0.16, 2.85, 0.16, 0.03);
      }
    }
    // Lush botanical foliage & coral blossoms visible inside the sunlit glass greenhouse!
    for (const [bx, bz, s] of [
      [ghX - 1.6, ghZ - 2.0, 0.95],
      [ghX + 1.5, ghZ - 1.6, 1.05],
      [ghX - 1.4, ghZ + 1.8, 1.0],
      [ghX + 1.6, ghZ + 2.1, 0.9],
      [ghX, ghZ, 1.25],
    ]) {
      addCyl(trimCoralParts, bx, EAST_ROOF_Y + 1.15, bz, 0.58 * s, 0.44 * s, 0.65, 8);
      const bush = normalizeForMerge(new THREE.DodecahedronGeometry(0.95 * s, 1));
      bush.translate(bx, EAST_ROOF_Y + 1.95 * s, bz);
      foliageParts.push(bush);
      const bloom = normalizeForMerge(new THREE.DodecahedronGeometry(0.36 * s, 0));
      bloom.translate(bx + 0.35 * s, EAST_ROOF_Y + 2.45 * s, bz - 0.2 * s);
      blossomParts.push(bloom);
    }

    // 5c. Tall Wind Tower Landmark (Tháp gió tầng cao) with guy struts, glowing cabin & observation rings
    addBox(pierParts, 38.0, WIND_TOWER_Y + 2.1, -104.0, 4.8, 4.2, 4.8, 0.2);
    addBox(trimCoralParts, 38.0, WIND_TOWER_Y + 4.35, -104.0, 5.4, 0.42, 5.4, 0.12);
    addBox(glowAccentParts, 40.42, WIND_TOWER_Y + 2.35, -104.0, 0.14, 1.2, 2.6, 0.04);
    addCyl(railMetalParts, 38.0, WIND_TOWER_Y + 10.4, -104.0, 0.26, 0.46, 12.6, 10);
    // 4 Diagonal steel guy struts anchoring the wind mast cleanly to the tower cabin corners
    for (const [sx, sz, rx, rz] of [
      [-1.3, 0, 0, -0.32],
      [1.3, 0, 0, 0.32],
      [0, -1.3, 0.32, 0],
      [0, 1.3, -0.32, 0],
    ]) {
      addCyl(railMetalParts, 38.0 + sx, WIND_TOWER_Y + 6.4, -104.0 + sz, 0.07, 0.08, 4.8, 6, rx, rz);
    }
    const ring1 = normalizeForMerge(new THREE.TorusGeometry(2.15, 0.14, 8, 20));
    ring1.rotateX(Math.PI * 0.5);
    ring1.translate(38.0, WIND_TOWER_Y + 13.6, -104.0);
    trimCoralParts.push(ring1);
    const ring2 = normalizeForMerge(new THREE.TorusGeometry(1.35, 0.1, 8, 16));
    ring2.rotateX(Math.PI * 0.5);
    ring2.translate(38.0, WIND_TOWER_Y + 11.2, -104.0);
    trimTealParts.push(ring2);
    const beacon = normalizeForMerge(new THREE.SphereGeometry(0.62, 12, 10));
    beacon.translate(38.0, WIND_TOWER_Y + 16.9, -104.0);
    glowAccentParts.push(beacon);

    // 6. MAX-DETAIL ROOFTOP LIVING PROPS (strictly in safe corners, zero interference with skate lines!)
    // 6a. Timber Pergolas draped with warm festoon terrace lanterns
    const addPergola = (px: number, py: number, pz: number, w: number, d: number, withLounge: boolean) => {
      const h = 3.1;
      for (const sx of [-w * 0.46, w * 0.46]) {
        for (const sz of [-d * 0.46, d * 0.46]) {
          addBox(woodParts, px + sx, py + h * 0.5, pz + sz, 0.22, h, 0.22, 0.04);
        }
      }
      addBox(woodParts, px, py + h, pz - d * 0.46, w, 0.22, 0.22, 0.04);
      addBox(woodParts, px, py + h, pz + d * 0.46, w, 0.22, 0.22, 0.04);
      for (let slat = -2; slat <= 2; slat++) {
        addBox(woodParts, px + slat * (w * 0.18), py + h + 0.14, pz, 0.14, 0.14, d + 0.4, 0.03);
      }
      // Hanging warm festoon lantern orbs beneath pergola
      for (const lx of [-w * 0.26, 0, w * 0.26]) {
        const orb = normalizeForMerge(new THREE.SphereGeometry(0.16, 8, 8));
        orb.translate(px + lx, py + h - 0.34, pz);
        glowAccentParts.push(orb);
      }
      if (withLounge) {
        addBox(woodParts, px, py + 0.72, pz, 1.5, 0.12, 1.0, 0.04);
        addBox(railMetalParts, px, py + 0.36, pz, 0.18, 0.72, 0.18, 0.03);
        addBox(woodParts, px - 1.2, py + 0.44, pz, 0.56, 0.1, 0.56, 0.03);
        addBox(woodParts, px + 1.2, py + 0.44, pz, 0.56, 0.1, 0.56, 0.03);
      }
    };
    addPergola(160.2, EAST_ROOF_Y, -86.2, 5.8, 4.6, true);
    addPergola(65.0, 11.4, -74.4, 5.4, 4.2, false);

    // 6b. Iconic Vietnamese Stainless-Steel Rooftop Water Tanks (bồn nước inox) on tripod steel cradles
    const addWaterTank = (tx: number, ty: number, tz: number, rotZ = Math.PI * 0.5) => {
      // Steel cradle frame
      addBox(railMetalParts, tx - 0.65, ty + 0.52, tz, 0.14, 1.04, 1.15, 0.02);
      addBox(railMetalParts, tx + 0.65, ty + 0.52, tz, 0.14, 1.04, 1.15, 0.02);
      addBox(railMetalParts, tx, ty + 0.75, tz, 1.5, 0.12, 0.9, 0.02);
      // Shiny cylindrical inox tank barrel
      addCyl(inoxParts, tx, ty + 1.48, tz, 0.74, 0.74, 2.15, 14, 0, rotZ);
      const cap1 = normalizeForMerge(new THREE.SphereGeometry(0.74, 12, 8));
      cap1.scale(0.45, 1, 1);
      cap1.translate(tx - 1.06, ty + 1.48, tz);
      inoxParts.push(cap1);
      const cap2 = normalizeForMerge(new THREE.SphereGeometry(0.74, 12, 8));
      cap2.scale(0.45, 1, 1);
      cap2.translate(tx + 1.06, ty + 1.48, tz);
      inoxParts.push(cap2);
    };
    addWaterTank(93.8, OVERPASS_Y, -70.6);
    addWaterTank(138.4, EAST_ROOF_Y, -106.4);
    addWaterTank(63.8, 11.4, -64.8);

    // 6c. Framed Photovoltaic Solar Panel Arrays with A-frame struts, silver grid dividers & inverter boxes
    const addSolarPair = (sx: number, sy: number, sz: number) => {
      for (const dx of [-1.45, 1.45]) {
        // Twin steel A-frame support legs + rear brace
        addCyl(railMetalParts, sx + dx - 0.72, sy + 0.42, sz - 0.32, 0.055, 0.065, 0.88, 6, 0.22);
        addCyl(railMetalParts, sx + dx + 0.72, sy + 0.42, sz - 0.32, 0.055, 0.065, 0.88, 6, 0.22);
        addCyl(railMetalParts, sx + dx - 0.72, sy + 0.32, sz + 0.34, 0.05, 0.06, 0.64, 6, -0.18);
        addCyl(railMetalParts, sx + dx + 0.72, sy + 0.32, sz + 0.34, 0.05, 0.06, 0.64, 6, -0.18);
        // Silver aluminum perimeter frame + tilted dark-blue photovoltaic cell surface
        addBox(inoxParts, sx + dx, sy + 1.04, sz, 2.42, 0.12, 1.58, 0.03, 0.36);
        addBox(solarParts, sx + dx, sy + 1.09, sz + 0.02, 2.24, 0.06, 1.4, 0.02, 0.36);
        // Silver cell-grid dividers across the solar face
        addBox(inoxParts, sx + dx, sy + 1.12, sz + 0.02, 0.04, 0.03, 1.38, 0.01, 0.36);
        addBox(inoxParts, sx + dx - 0.74, sy + 1.12, sz + 0.02, 0.03, 0.03, 1.38, 0.01, 0.36);
        addBox(inoxParts, sx + dx + 0.74, sy + 1.12, sz + 0.02, 0.03, 0.03, 1.38, 0.01, 0.36);
        addBox(inoxParts, sx + dx, sy + 1.12, sz + 0.02, 2.22, 0.03, 0.04, 0.01, 0.36);
      }
      // Side inverter junction box & steel conduit post
      addCyl(railMetalParts, sx + 2.95, sy + 0.5, sz, 0.04, 0.04, 1.0, 6);
      addBox(inoxParts, sx + 2.95, sy + 0.78, sz + 0.08, 0.42, 0.52, 0.28, 0.04);
      addBox(trimCoralParts, sx + 2.95, sy + 0.88, sz + 0.23, 0.14, 0.12, 0.04, 0.01);
    };
    addSolarPair(101.0, OVERPASS_Y, -71.2);
    addSolarPair(118.0, SKYBRIDGE_Y, -103.0);
    addSolarPair(51.5, WIND_TOWER_Y, -106.4);

    // 6e. Rooftop Mechanical HVAC Blower Units, Stairwell Penthouse & Café Umbrella Terrace (off skate lanes!)
    const addHvacUnit = (hx: number, hy: number, hz: number) => {
      addBox(inoxParts, hx, hy + 0.56, hz, 1.65, 1.12, 1.25, 0.06);
      addBox(railMetalParts, hx, hy + 0.58, hz + 0.63, 1.18, 0.76, 0.06, 0.02);
      addCyl(railMetalParts, hx - 0.34, hy + 1.18, hz, 0.34, 0.36, 0.16, 10);
      addCyl(railMetalParts, hx + 0.34, hy + 1.18, hz, 0.34, 0.36, 0.16, 10);
      addBox(inoxParts, hx + 1.08, hy + 0.42, hz, 0.58, 0.42, 0.44, 0.04);
    };
    addHvacUnit(96.8, OVERPASS_Y, -71.2);
    addHvacUnit(143.6, EAST_ROOF_Y, -106.4);
    addHvacUnit(92.0, SKYBRIDGE_Y, -103.2);

    // Rooftop Stairwell Access Penthouse on East Roof NW edge (x=148.2, z=-105.6)
    addBox(pierParts, 148.2, EAST_ROOF_Y + 1.45, -105.6, 3.2, 2.9, 2.8, 0.14);
    addBox(trimTealParts, 148.2, EAST_ROOF_Y + 2.98, -105.6, 3.55, 0.24, 3.15, 0.08);
    addBox(trimCoralParts, 148.2, EAST_ROOF_Y + 1.15, -104.16, 1.15, 2.25, 0.12, 0.03);
    addBox(inoxParts, 148.62, EAST_ROOF_Y + 1.12, -104.08, 0.12, 0.28, 0.08, 0.02);

    // Bistro Café Table & Coral Sun Umbrella beside Overpass Kiosk (x=117.4, z=-69.5, clear of north grind rail)
    addCyl(railMetalParts, 117.4, OVERPASS_Y + 1.38, -69.5, 0.045, 0.06, 2.75, 8);
    addCyl(woodParts, 117.4, OVERPASS_Y + 0.74, -69.5, 0.68, 0.68, 0.08, 12);
    addCyl(woodParts, 116.5, OVERPASS_Y + 0.42, -69.2, 0.24, 0.24, 0.08, 8);
    addCyl(railMetalParts, 116.5, OVERPASS_Y + 0.21, -69.2, 0.04, 0.05, 0.42, 6);
    addCyl(woodParts, 118.3, OVERPASS_Y + 0.42, -69.8, 0.24, 0.24, 0.08, 8);
    addCyl(railMetalParts, 118.3, OVERPASS_Y + 0.21, -69.8, 0.04, 0.05, 0.42, 6);
    const bistroUmbrella = normalizeForMerge(new THREE.ConeGeometry(1.55, 0.58, 8));
    bistroUmbrella.translate(117.4, OVERPASS_Y + 2.78, -69.5);
    trimCoralParts.push(bistroUmbrella);

    // 6d. Terracotta Planter Beds with Lush Foliage & Bougainvillea + Corner Bollard Lights
    const planterSpots: Array<[number, number, number]> = [
      [92.0, OVERPASS_Y, -60.2],
      [106.8, OVERPASS_Y, -70.8],
      [126.0, OVERPASS_Y, -71.2],
      [152.5, EAST_ROOF_Y, -106.4],
      [154.0, EAST_ROOF_Y, -83.2],
      [163.5, EAST_ROOF_Y, -93.0],
      [81.0, SKYBRIDGE_Y, -103.2],
      [103.0, SKYBRIDGE_Y, -103.2],
      [103.0, SKYBRIDGE_Y, -89.0],
      [44.5, WIND_TOWER_Y, -106.4],
      [56.2, WIND_TOWER_Y, -85.2],
      [74.0, 11.4, -75.8],
    ];
    planterSpots.forEach(([px, py, pz], i) => {
      addBox(trimCoralParts, px, py + 0.34, pz, 2.1, 0.68, 0.95, 0.08);
      const bush1 = normalizeForMerge(new THREE.DodecahedronGeometry(0.62, 1));
      bush1.scale(1.25, 0.82, 0.95);
      bush1.translate(px - 0.38, py + 0.88, pz);
      foliageParts.push(bush1);
      const bush2 = normalizeForMerge(new THREE.DodecahedronGeometry(0.56, 1));
      bush2.scale(1.15, 0.85, 0.9);
      bush2.translate(px + 0.42, py + 0.84, pz);
      foliageParts.push(bush2);
      if (i % 2 === 0) {
        const bl = normalizeForMerge(new THREE.DodecahedronGeometry(0.28, 0));
        bl.translate(px + 0.15, py + 1.24, pz - 0.12);
        blossomParts.push(bl);
      }
      // Subtle warm bollard lantern beside every other planter
      if (i % 2 === 1) {
        addCyl(railMetalParts, px + 1.35, py + 0.55, pz, 0.08, 0.1, 1.1, 8);
        const bulb = normalizeForMerge(new THREE.SphereGeometry(0.14, 8, 8));
        bulb.translate(px + 1.35, py + 1.15, pz);
        glowAccentParts.push(bulb);
      }
    });

    return {
      concrete: mergeList(concreteParts),
      highrise: mergeList(highriseParts),
      pier: mergeList(pierParts),
      trimCoral: mergeList(trimCoralParts),
      trimTeal: mergeList(trimTealParts),
      railMetal: mergeList(railMetalParts),
      inox: mergeList(inoxParts),
      solar: mergeList(solarParts),
      wood: mergeList(woodParts),
      foliage: mergeList(foliageParts),
      blossom: mergeList(blossomParts),
      glowAccent: mergeList(glowAccentParts),
      glass: mergeList(glassParts),
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(merged).forEach((g) => g.dispose());
      Object.values(textures).forEach((t) => t.dispose());
    };
  }, [merged, textures]);

  // Smooth zero-alloc rotation for the Wind Tower's 3-arm cup anemometer rotor
  useFrame((_, delta) => {
    if (!visible || !anemometerRef.current) return;
    const dt = Math.min(delta, 0.05);
    anemometerRef.current.rotation.y += dt * 2.4;
  });

  return (
    <group name="ElevatedSkateZone" visible={visible}>
      <mesh geometry={merged.concrete} castShadow receiveShadow>
        <meshStandardMaterial
          color="#e5d7c3"
          map={textures.concreteTex}
          roughness={0.86}
          metalness={0.02}
        />
      </mesh>
      <mesh geometry={merged.highrise} castShadow receiveShadow>
        <meshStandardMaterial
          color="#ffffff"
          map={textures.highriseTex}
          roughness={0.82}
          metalness={0.04}
        />
      </mesh>
      <mesh geometry={merged.pier} castShadow receiveShadow>
        <meshStandardMaterial color="#ece2d2" roughness={0.86} metalness={0.02} />
      </mesh>
      <mesh geometry={merged.trimCoral} castShadow receiveShadow>
        <meshStandardMaterial color="#cf694b" roughness={0.72} metalness={0.04} />
      </mesh>
      <mesh geometry={merged.trimTeal} castShadow receiveShadow>
        <meshStandardMaterial color="#587f82" roughness={0.72} metalness={0.08} />
      </mesh>
      <mesh geometry={merged.railMetal} castShadow receiveShadow>
        <meshStandardMaterial color="#555962" roughness={0.38} metalness={0.55} />
      </mesh>
      <mesh geometry={merged.inox} castShadow receiveShadow>
        <meshStandardMaterial color="#d9dfe4" roughness={0.28} metalness={0.68} />
      </mesh>
      <mesh geometry={merged.solar} castShadow>
        <meshStandardMaterial color="#2b4257" roughness={0.24} metalness={0.42} />
      </mesh>
      <mesh geometry={merged.wood} castShadow receiveShadow>
        <meshStandardMaterial
          color="#ffffff"
          map={textures.woodTex}
          roughness={0.8}
          metalness={0.02}
        />
      </mesh>
      <mesh geometry={merged.foliage} castShadow receiveShadow>
        <meshStandardMaterial color="#789660" roughness={0.86} metalness={0.0} />
      </mesh>
      <mesh geometry={merged.blossom}>
        <meshStandardMaterial color="#e67367" roughness={0.72} metalness={0.0} />
      </mesh>
      <mesh geometry={merged.glowAccent}>
        <meshStandardMaterial
          color="#fff0c8"
          emissive="#ffbb66"
          emissiveIntensity={1.35}
          roughness={0.3}
        />
      </mesh>
      <mesh geometry={merged.glass}>
        <meshStandardMaterial
          color="#cfe2e8"
          roughness={0.2}
          metalness={0.1}
          transparent
          opacity={0.66}
          depthWrite={false}
        />
      </mesh>

      {/* Live-spinning 3-arm anemometer rotor atop the Wind Tower mast */}
      <group ref={anemometerRef} position={[38.0, WIND_TOWER_Y + 15.2, -104.0]}>
        {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((ang, idx) => (
          <group key={idx} rotation={[0, ang, 0]}>
            <mesh position={[1.15, 0, 0]} rotation={[0, 0, Math.PI * 0.5]}>
              <cylinderGeometry args={[0.045, 0.045, 2.3, 6]} />
              <meshStandardMaterial color="#585d66" roughness={0.4} metalness={0.5} />
            </mesh>
            <mesh position={[2.3, 0, 0]}>
              <sphereGeometry args={[0.26, 8, 8]} />
              <meshStandardMaterial color="#cf694b" roughness={0.6} metalness={0.1} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}
