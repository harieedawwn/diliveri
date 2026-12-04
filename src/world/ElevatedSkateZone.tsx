import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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

function normalizeForMerge(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  g.deleteAttribute('uv');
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
  const y00 = axis === 'x' ? startY : startY;
  const y10 = axis === 'x' ? endY : startY;
  const y01 = axis === 'x' ? startY : endY;
  const y11 = axis === 'x' ? endY : endY;

  const topVerts: Array<[number, number, number]> = [
    [minX, y00, minZ], // 0
    [maxX, y10, minZ], // 1
    [maxX, y11, maxZ], // 2
    [minX, y01, maxZ], // 3
  ];
  const botVerts: Array<[number, number, number]> = [
    [minX, y00 - thickness, minZ], // 4
    [maxX, y10 - thickness, minZ], // 5
    [maxX, y11 - thickness, maxZ], // 6
    [minX, y01 - thickness, maxZ], // 7
  ];
  const v = [...topVerts, ...botVerts];

  const quads: Array<[number, number, number, number]> = [
    [0, 3, 2, 1], // top
    [4, 5, 6, 7], // bottom
    [0, 1, 5, 4], // north
    [2, 3, 7, 6], // south
    [3, 0, 4, 7], // west
    [1, 2, 6, 5], // east
  ];

  const positions: number[] = [];
  for (const [a, b, c, d] of quads) {
    positions.push(...v[a], ...v[b], ...v[c], ...v[a], ...v[c], ...v[d]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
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
  const rInner = radius;
  const rOuter = radius + thickness;

  const pushQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
  ) => {
    positions.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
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

    // Subtle quarter-pipe curve: inner riding wall leans slightly outward at top for banked look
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
      pushQuad(iBot0, iTop0, iTop1, iBot1); // inner face
      pushQuad(oBot1, oTop1, oTop0, oBot0); // outer face
      pushQuad(iTop0, oTop0, oTop1, iTop1); // top cap
    } else {
      pushQuad(iBot1, iTop1, iTop0, iBot0);
      pushQuad(oBot0, oTop0, oTop1, oBot1);
      pushQuad(iTop1, oTop1, oTop0, iTop0);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Stylized elevated rooftop, overpass, grind-rail, curved skate-wall, and tall wind-tower zone.
 * Aggressively merges static meshes by material so the entire elevated district costs only ~8 draw calls!
 */
export function ElevatedSkateZone({ visible }: { visible: boolean }) {
  const merged = useMemo(() => {
    const concreteParts: THREE.BufferGeometry[] = [];
    const towerBodyParts: THREE.BufferGeometry[] = [];
    const trimCoralParts: THREE.BufferGeometry[] = [];
    const trimTealParts: THREE.BufferGeometry[] = [];
    const railMetalParts: THREE.BufferGeometry[] = [];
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
    ) => {
      const b = normalizeForMerge(new RoundedBoxGeometry(w, h, d, 2, Math.min(bevel, Math.min(w, h, d) * 0.35)));
      b.translate(x, y, z);
      target.push(b);
    };

    // 1. Rooftop & Overpass Decks + architectural structural towers / viaduct piers underneath
    for (const d of SKATE_DECKS) {
      const w = d.maxX - d.minX;
      const depth = d.maxZ - d.minZ;
      const cx = (d.minX + d.maxX) * 0.5;
      const cz = (d.minZ + d.maxZ) * 0.5;

      // Top concrete skate deck slab
      addBox(concreteParts, cx, d.topY - 0.42, cz, w, 0.84, depth, 0.16);

      // Decorative terracotta/teal fascia trim along the deck lip
      const trimTarget = d.trimColor === '#5c8486' || d.trimColor === '#8d9b8f' ? trimTealParts : trimCoralParts;
      addBox(trimTarget, cx, d.topY - 0.92, d.minZ + 0.25, w - 0.4, 0.32, 0.45, 0.06);
      addBox(trimTarget, cx, d.topY - 0.92, d.maxZ - 0.25, w - 0.4, 0.32, 0.45, 0.06);
      addBox(trimTarget, d.minX + 0.25, d.topY - 0.92, cz, 0.45, 0.32, depth - 0.4, 0.06);
      addBox(trimTarget, d.maxX - 0.25, d.topY - 0.92, cz, 0.45, 0.32, depth - 0.4, 0.06);

      // Supporting structure underneath (overpass piers vs full high-rise building masses)
      const colH = d.topY - 0.84 - d.baseY;
      const colY = d.baseY + colH * 0.5;
      if (d.id === 'overpass_deck' || d.id === 'central_skybridge_deck') {
        const pierCount = 3;
        for (let p = 0; p < pierCount; p++) {
          const px = d.minX + 6 + ((w - 12) * p) / (pierCount - 1);
          addBox(towerBodyParts, px, colY, cz - depth * 0.26, 2.6, colH, 2.4, 0.22);
          addBox(towerBodyParts, px, colY, cz + depth * 0.26, 2.6, colH, 2.4, 0.22);
        }
      } else {
        // Stylized warm-ivory apartment / tower mass rising from the city below
        addBox(towerBodyParts, cx, colY, cz, w - 1.6, colH, depth - 1.6, 0.42);
      }

      // Subtle warm terracotta speed-flow center guide strip on long skating decks (0 extra draw calls)
      if (d.id === 'overpass_deck' || d.id === 'central_skybridge_deck') {
        addBox(trimCoralParts, cx, d.topY + 0.012, cz, w - 6, 0.024, 0.36, 0.01);
      }
    }

    // 2. Launch & Slope-Aligned Landing Ramps + subtle warm glowing leading edges
    for (const r of SKATE_RAMPS) {
      const geo = normalizeForMerge(
        buildRampGeometry(r.minX, r.maxX, r.minZ, r.maxZ, r.axis, r.startY, r.endY, 0.72),
      );
      concreteParts.push(geo);

      // Subtle glowing guide strip along the higher lip of each launch ramp so jumps read instantly!
      const highIsStart = r.startY > r.endY;
      if (r.axis === 'z') {
        const lipZ = highIsStart ? r.minZ + 0.35 : r.maxZ - 0.35;
        const lipY = Math.max(r.startY, r.endY) + 0.025;
        addBox(glowAccentParts, (r.minX + r.maxX) * 0.5, lipY, lipZ, r.maxX - r.minX - 0.8, 0.05, 0.35, 0.02);
      } else {
        const lipX = highIsStart ? r.minX + 0.35 : r.maxX - 0.35;
        const lipY = Math.max(r.startY, r.endY) + 0.025;
        addBox(glowAccentParts, lipX, lipY, (r.minZ + r.maxZ) * 0.5, 0.35, 0.05, r.maxZ - r.minZ - 0.8, 0.02);
      }

      // Support pillar under tall ramp lip
      const lipMaxY = Math.max(r.startY, r.endY);
      if (lipMaxY > 4.5) {
        const px = r.axis === 'x' ? (highIsStart ? r.minX + 1.4 : r.maxX - 1.4) : (r.minX + r.maxX) * 0.5;
        const pz = r.axis === 'z' ? (highIsStart ? r.minZ + 1.4 : r.maxZ - 1.4) : (r.minZ + r.maxZ) * 0.5;
        const h = lipMaxY - 0.8;
        if (h > 1.2) {
          addBox(towerBodyParts, px, h * 0.5 - 0.5, pz, 2.2, h, 2.2, 0.2);
        }
      }
    }

    // 3. Grind Rails (sleek tubular golden-slate steel rails + support stanchions)
    const pt = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, length: 1 };
    for (const rail of SKATE_RAILS) {
      const samples = rail.archY > 0.01 ? 14 : 6;
      const curvePts: THREE.Vector3[] = [];
      for (let i = 0; i <= samples; i++) {
        evaluateRailPoint(rail, i / samples, pt);
        curvePts.push(new THREE.Vector3(pt.x, pt.y, pt.z));
      }
      const curve = new THREE.CatmullRomCurve3(curvePts);
      const tube = normalizeForMerge(new THREE.TubeGeometry(curve, samples * 2, 0.095, 7, false));
      railMetalParts.push(tube);

      // Subtle warm highlight strip along top of rail for clear visual readability
      const glowPts = curvePts.map((p) => new THREE.Vector3(p.x, p.y + 0.09, p.z));
      const glowCurve = new THREE.CatmullRomCurve3(glowPts);
      glowAccentParts.push(normalizeForMerge(new THREE.TubeGeometry(glowCurve, samples * 2, 0.028, 5, false)));

      // Vertical stanchion posts at ends and midpoint
      for (const frac of [0.04, 0.5, 0.96]) {
        evaluateRailPoint(rail, frac, pt);
        const postH = 0.95;
        const post = normalizeForMerge(new THREE.CylinderGeometry(0.06, 0.08, postH, 6));
        post.translate(pt.x, pt.y - postH * 0.5, pt.z);
        railMetalParts.push(post);
      }
    }

    // 4. Sweeping Curved Skate Walls (smooth banked concrete + coral stripe running along the wall face!)
    for (const w of CURVED_SKATE_WALLS) {
      concreteParts.push(
        normalizeForMerge(
          buildCurvedWallGeometry(w.cx, w.cz, w.radius, w.startAngle, w.endAngle, w.baseY, w.height, 0.72, 18),
        ),
      );
      // Warm coral guide stripe along mid-height of the riding face so wall-ride lines pop cleanly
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
        ),
      );
    }

    // 5. Landmark Structures on Rooftops (Kiosk, Glass Greenhouse, Tall Wind Tower Mast & Vanes)
    // Overpass Kiosk (Trạm gác cầu vượt Bắc)
    addBox(towerBodyParts, 111.75, OVERPASS_Y + 1.5, -70.0, 4.4, 3.0, 3.4, 0.16);
    addBox(trimCoralParts, 111.75, OVERPASS_Y + 3.15, -70.0, 5.1, 0.36, 4.1, 0.1);
    addBox(glowAccentParts, 111.75, OVERPASS_Y + 1.8, -68.25, 2.2, 0.95, 0.12, 0.04);

    // Rooftop Greenhouse (Vườn kính sân thượng)
    addBox(towerBodyParts, 160.25, EAST_ROOF_Y + 0.55, -102.25, 7.2, 1.1, 8.2, 0.12);
    addBox(glassParts, 160.25, EAST_ROOF_Y + 2.45, -102.25, 6.8, 2.8, 7.8, 0.18);
    addBox(trimTealParts, 160.25, EAST_ROOF_Y + 3.95, -102.25, 7.1, 0.28, 8.1, 0.08);

    // Tall Wind Tower Landmark (Trạm gió đỉnh tháp) — iconic beacon visible from the entire city!
    addBox(towerBodyParts, 38.0, WIND_TOWER_Y + 2.1, -104.0, 4.8, 4.2, 4.8, 0.22);
    addBox(trimCoralParts, 38.0, WIND_TOWER_Y + 4.35, -104.0, 5.4, 0.42, 5.4, 0.12);
    const mast = normalizeForMerge(new THREE.CylinderGeometry(0.28, 0.48, 12.5, 10));
    mast.translate(38.0, WIND_TOWER_Y + 10.4, -104.0);
    railMetalParts.push(mast);
    // Stylized wind-station cross rings & glowing beacon orb at mast tip
    const ring1 = normalizeForMerge(new THREE.TorusGeometry(2.1, 0.14, 8, 20));
    ring1.rotateX(Math.PI * 0.5);
    ring1.translate(38.0, WIND_TOWER_Y + 13.6, -104.0);
    trimCoralParts.push(ring1);
    const beacon = normalizeForMerge(new THREE.SphereGeometry(0.62, 12, 10));
    beacon.translate(38.0, WIND_TOWER_Y + 16.9, -104.0);
    glowAccentParts.push(beacon);

    return {
      concrete: mergeList(concreteParts),
      towerBody: mergeList(towerBodyParts),
      trimCoral: mergeList(trimCoralParts),
      trimTeal: mergeList(trimTealParts),
      railMetal: mergeList(railMetalParts),
      glowAccent: mergeList(glowAccentParts),
      glass: mergeList(glassParts),
    };
  }, []);

  useEffect(() => {
    return () => {
      merged.concrete.dispose();
      merged.towerBody.dispose();
      merged.trimCoral.dispose();
      merged.trimTeal.dispose();
      merged.railMetal.dispose();
      merged.glowAccent.dispose();
      merged.glass.dispose();
    };
  }, [merged]);

  return (
    <group name="ElevatedSkateZone" visible={visible}>
      <mesh geometry={merged.concrete} castShadow receiveShadow>
        <meshStandardMaterial color="#d2c3ae" roughness={0.86} metalness={0.02} />
      </mesh>
      <mesh geometry={merged.towerBody} castShadow receiveShadow>
        <meshStandardMaterial color="#efe5d5" roughness={0.84} metalness={0.02} />
      </mesh>
      <mesh geometry={merged.trimCoral} castShadow receiveShadow>
        <meshStandardMaterial color="#cf694b" roughness={0.72} metalness={0.04} />
      </mesh>
      <mesh geometry={merged.trimTeal} castShadow receiveShadow>
        <meshStandardMaterial color="#628688" roughness={0.74} metalness={0.04} />
      </mesh>
      <mesh geometry={merged.railMetal} castShadow receiveShadow>
        <meshStandardMaterial color="#585b63" roughness={0.38} metalness={0.55} />
      </mesh>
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
          roughness={0.22}
          metalness={0.08}
          transparent
          opacity={0.72}
        />
      </mesh>
    </group>
  );
}
