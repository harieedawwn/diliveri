import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { useGameStore } from '../game/store';
import { applyVerticalGradient, createSoftRadialTexture } from './geometryHelpers';
import { createWorldMaterials } from './materials';
import {
  BUILDINGS,
  DEPOT_POINT,
  LANDMARK_TOWER,
  PERIMETER_WALLS,
  POWER_POLES,
  ROAD_RECTS,
  STREET_LAMPS,
  TREES,
  WIRE_PAIRS,
} from './neighbourhoodData';

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

// Handcrafted potted plant spots along storefronts, alley entrances, and plazas
const PLANTERS: Array<{ x: number; z: number; flowerColor: string }> = [
  { x: -11.5, z: 3.1, flowerColor: '#e67d62' },
  { x: -11.5, z: 8.9, flowerColor: '#f2b866' },
  { x: 11.7, z: -8.6, flowerColor: '#e87a5e' },
  { x: 11.7, z: -16.2, flowerColor: '#f4c57a' },
  { x: -6.4, z: -8.6, flowerColor: '#e4856e' },
  { x: 6.8, z: 8.2, flowerColor: '#f2be6b' },
  { x: -13.6, z: -31.8, flowerColor: '#d9697b' },
  { x: -7.5, z: -31.8, flowerColor: '#d9697b' },
  { x: -25.8, z: 23.6, flowerColor: '#e67d62' },
  { x: -25.8, z: 31.4, flowerColor: '#f3be68' },
  { x: 31.3, z: 7.8, flowerColor: '#e5865a' },
  { x: 31.3, z: 15.2, flowerColor: '#f0bc69' },
  { x: 8.2, z: 32.0, flowerColor: '#df7862' },
  { x: 14.8, z: 32.0, flowerColor: '#f2c170' },
  { x: 30.2, z: -25.0, flowerColor: '#e38063' },
  { x: 30.2, z: -32.0, flowerColor: '#f0b866' },
];

// Alley & courtyard string-lantern spans (pair of 3D endpoints)
const LANTERN_SPANS: Array<[[number, number, number], [number, number, number]]> = [
  [[-11.8, 3.6, 8.8], [-6.6, 4.4, 15.2]],
  [[-14.2, 4.4, -12.5], [-20.4, 4.4, -12.5]],
  [[-14.2, 4.4, -26.5], [-20.4, 4.4, -26.5]],
  [[14.8, 4.3, 12.0], [22.0, 4.3, 11.5]],
  [[14.8, 4.3, 27.5], [22.0, 4.3, 27.5]],
  [[-25.1, 3.8, 24.5], [-29.0, 4.4, 21.8]],
];

const BOLLARDS: Array<[number, number]> = [
  [-6.2, -6.2], [-6.2, -7.8], [-7.8, -6.2],
  [6.2, -6.2], [6.2, -7.8], [7.8, -6.2],
  [-6.2, 6.2], [-7.8, 6.2],
  [6.2, 6.2], [6.2, 7.8], [7.8, 6.2],
];

const BENCHES: Array<{ x: number; z: number; rotY: number }> = [
  { x: -9.8, z: 12.2, rotY: Math.PI },
  { x: 9.2, z: -7.0, rotY: 0 },
  { x: -23.0, z: 6.8, rotY: Math.PI },
  { x: 18.5, z: -33.2, rotY: 0 },
  { x: -16.5, z: 32.8, rotY: Math.PI },
];

interface AoPadSpec {
  x: number;
  y: number;
  z: number;
  sx: number;
  sz: number;
}

/**
 * Rich, stylized 120x120m Vietnamese late-afternoon neighbourhood.
 * Consistent soft high-roughness PBR materials, baked vertical vertex-color gradients,
 * rounded bevels on architecture & props, instanced ground contact AO pads, and
 * distant horizon town silhouettes fading seamlessly into the afternoon fog.
 */
export function Neighbourhood() {
  const { gl } = useThree();
  const effectiveQuality = useGameStore((s) => s.effectiveQuality);
  const materials = useMemo(
    () => createWorldMaterials(gl.capabilities.getMaxAnisotropy()),
    [gl],
  );

  // Building instanced meshes
  const buildingPlinthRef = useRef<THREE.InstancedMesh>(null);
  const buildingBodyRef = useRef<THREE.InstancedMesh>(null);
  const buildingParapetRef = useRef<THREE.InstancedMesh>(null);
  const pitchedRoofRef = useRef<THREE.InstancedMesh>(null);
  const trimBandRef = useRef<THREE.InstancedMesh>(null);
  const doorFrameRef = useRef<THREE.InstancedMesh>(null);
  const doorRef = useRef<THREE.InstancedMesh>(null);
  const windowRef = useRef<THREE.InstancedMesh>(null);
  const shutterRef = useRef<THREE.InstancedMesh>(null);
  const balconySlabRef = useRef<THREE.InstancedMesh>(null);
  const balconyRailRef = useRef<THREE.InstancedMesh>(null);
  const awningRef = useRef<THREE.InstancedMesh>(null);
  const waterTankRef = useRef<THREE.InstancedMesh>(null);
  const acUnitRef = useRef<THREE.InstancedMesh>(null);

  // Ground contact AO pads (1 single draw call for all buildings, trees, planters, benches & poles)
  const groundAoRef = useRef<THREE.InstancedMesh>(null);

  // Foliage & street props instanced meshes
  const treeTrunkRef = useRef<THREE.InstancedMesh>(null);
  const treeCrownLowerRef = useRef<THREE.InstancedMesh>(null);
  const treeCrownUpperRef = useRef<THREE.InstancedMesh>(null);
  const treeCrownSideRef = useRef<THREE.InstancedMesh>(null);

  const planterPotRef = useRef<THREE.InstancedMesh>(null);
  const planterBushRef = useRef<THREE.InstancedMesh>(null);
  const planterFlowerRef = useRef<THREE.InstancedMesh>(null);
  const lanternOrbRef = useRef<THREE.InstancedMesh>(null);
  const bollardRef = useRef<THREE.InstancedMesh>(null);
  const benchSeatRef = useRef<THREE.InstancedMesh>(null);

  const lampPostRef = useRef<THREE.InstancedMesh>(null);
  const lampHeadRef = useRef<THREE.InstancedMesh>(null);
  const poleRef = useRef<THREE.InstancedMesh>(null);
  const poleCrossbarRef = useRef<THREE.InstancedMesh>(null);

  // Floating golden dust motes
  const dustPointsRef = useRef<THREE.Points>(null);

  const pitchedBuildings = useMemo(() => BUILDINGS.filter((b) => b.roofType === 'pitched'), []);
  const awningBuildings = useMemo(() => BUILDINGS.filter((b) => b.hasAwning), []);
  const tankBuildings = useMemo(() => BUILDINGS.filter((b) => b.hasWaterTank), []);
  const balconyBuildings = useMemo(
    () => BUILDINGS.filter((b) => b.h >= 6.4 && b.id !== 'depot_booth'),
    [],
  );

  // Shared rounded & vertex-gradient baked geometries (eliminates raw sharp boxes!)
  const sharedGeos = useMemo(() => {
    const roundedWall = applyVerticalGradient(
      new RoundedBoxGeometry(1, 1, 1, 1, 0.045),
      '#d9cbbe',
      '#ffffff',
      0.85,
    );
    const roundedPlinth = applyVerticalGradient(
      new RoundedBoxGeometry(1, 1, 1, 1, 0.06),
      '#cbb9a7',
      '#f7efe6',
      0.8,
    );
    const roundedParapet = applyVerticalGradient(
      new RoundedBoxGeometry(1, 1, 1, 1, 0.08),
      '#e2d2c3',
      '#ffffff',
      0.7,
    );
    const roundedTrim = applyVerticalGradient(
      new RoundedBoxGeometry(1, 1, 1, 1, 0.09),
      '#e5d9cc',
      '#ffffff',
      0.7,
    );
    const roundedProp = applyVerticalGradient(
      new RoundedBoxGeometry(1, 1, 1, 1, 0.09),
      '#dfd1c3',
      '#ffffff',
      0.8,
    );
    const roundedClean = new RoundedBoxGeometry(1, 1, 1, 1, 0.08);
    const pitchedRoof = applyVerticalGradient(
      new THREE.ConeGeometry(1, 1, 4),
      '#d8c3b2',
      '#ffffff',
      0.75,
    );
    const treeTrunk = applyVerticalGradient(
      new THREE.CylinderGeometry(0.45, 0.68, 1, 8),
      '#b8a290',
      '#f8eee4',
      0.75,
    );
    const treeFoliage = applyVerticalGradient(
      new THREE.DodecahedronGeometry(1, 1),
      '#c2b8a3',
      '#ffffff',
      0.75,
    );
    const planterPot = applyVerticalGradient(
      new THREE.CylinderGeometry(1, 0.72, 1, 10),
      '#c5a594',
      '#ffffff',
      0.8,
    );
    const waterTowerTank = applyVerticalGradient(
      new THREE.CylinderGeometry(2.35, 2.35, 3.8, 18),
      '#d5c7b8',
      '#ffffff',
      0.8,
    );
    const waterTowerBand = applyVerticalGradient(
      new THREE.CylinderGeometry(2.41, 2.41, 0.72, 18),
      '#d4b4a2',
      '#ffffff',
      0.8,
    );
    const waterTowerRoof = applyVerticalGradient(
      new THREE.ConeGeometry(2.55, 1.5, 18),
      '#d9c1ae',
      '#ffffff',
      0.7,
    );
    const cafeTableTop = applyVerticalGradient(
      new THREE.CylinderGeometry(0.42, 0.42, 0.06, 14),
      '#d8c8b9',
      '#ffffff',
      0.7,
    );
    const cafeStool = applyVerticalGradient(
      new THREE.CylinderGeometry(0.19, 0.16, 0.36, 10),
      '#c6a897',
      '#ffffff',
      0.75,
    );
    const groundAoPlane = new THREE.PlaneGeometry(1, 1);
    groundAoPlane.rotateX(-Math.PI / 2);

    const pollenSprite = createSoftRadialTexture(
      'rgba(255, 240, 198, 0.92)',
      'rgba(255, 224, 162, 0.35)',
      'rgba(255, 212, 145, 0.0)',
      32,
    );

    // Curved gooseneck streetlamp post (pedestal + pole + swan-neck arm + shade)
    const lampParts: THREE.BufferGeometry[] = [];
    const lBase = new THREE.CylinderGeometry(0.14, 0.2, 0.45, 8);
    lBase.translate(0, 0.225, 0);
    lampParts.push(lBase);
    const lPole = new THREE.CylinderGeometry(0.055, 0.085, 4.75, 8);
    lPole.translate(0, 2.75, 0);
    lampParts.push(lPole);
    const lArmCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 4.95, 0),
      new THREE.Vector3(0, 5.55, 0.34),
      new THREE.Vector3(0, 5.26, 0.72),
    );
    lampParts.push(new THREE.TubeGeometry(lArmCurve, 10, 0.036, 6, false));
    const lShade = new THREE.ConeGeometry(0.24, 0.16, 10);
    lShade.translate(0, 5.24, 0.72);
    lampParts.push(lShade);
    const lampNorm = lampParts.map((g) => (g.index ? g.toNonIndexed() : g));
    const gooseneckLamp = mergeGeometries(lampNorm, false)!;
    for (const g of lampParts) g.dispose();
    for (const g of lampNorm) if (!lampParts.includes(g)) g.dispose();

    // Grounded slatted park bench with cast-iron style side legs & armrests
    const benchParts: THREE.BufferGeometry[] = [];
    for (const sx of [-0.66, 0.66]) {
      const fLeg = new RoundedBoxGeometry(0.08, 0.46, 0.08, 1, 0.015);
      fLeg.translate(sx, 0.23, 0.18);
      benchParts.push(fLeg);
      const bLeg = new RoundedBoxGeometry(0.08, 0.86, 0.08, 1, 0.015);
      bLeg.translate(sx, 0.43, -0.2);
      benchParts.push(bLeg);
      const arm = new RoundedBoxGeometry(0.08, 0.06, 0.44, 1, 0.015);
      arm.translate(sx, 0.62, -0.02);
      benchParts.push(arm);
    }
    for (const sz of [-0.12, 0.04, 0.19]) {
      const slat = new RoundedBoxGeometry(1.68, 0.06, 0.12, 1, 0.015);
      slat.translate(0, 0.46, sz);
      benchParts.push(slat);
    }
    for (const sy of [0.68, 0.84]) {
      const bSlat = new RoundedBoxGeometry(1.68, 0.11, 0.055, 1, 0.015);
      bSlat.rotateX(-0.14);
      bSlat.translate(0, sy, -0.22);
      benchParts.push(bSlat);
    }
    const benchNorm = benchParts.map((g) => (g.index ? g.toNonIndexed() : g));
    const slattedBench = applyVerticalGradient(mergeGeometries(benchNorm, false)!, '#b5947a', '#ffffff', 0.8);
    for (const g of benchParts) g.dispose();
    for (const g of benchNorm) if (!benchParts.includes(g)) g.dispose();

    return {
      roundedWall,
      roundedPlinth,
      roundedParapet,
      roundedTrim,
      roundedProp,
      roundedClean,
      pitchedRoof,
      treeTrunk,
      treeFoliage,
      planterPot,
      waterTowerTank,
      waterTowerBand,
      waterTowerRoof,
      cafeTableTop,
      cafeStool,
      groundAoPlane,
      pollenSprite,
      gooseneckLamp,
      slattedBench,
    };
  }, []);

  // Precompute ground contact AO pad placements under all major buildings & street props
  const aoPads = useMemo<AoPadSpec[]>(() => {
    const pads: AoPadSpec[] = [];
    for (const b of BUILDINGS) {
      pads.push({ x: b.x, y: 0.172, z: b.z, sx: b.w * 1.24, sz: b.d * 1.24 });
    }
    for (const t of TREES) {
      const sc = t.scale ?? 1;
      pads.push({ x: t.x, y: 0.174, z: t.z, sx: 2.8 * sc, sz: 2.8 * sc });
    }
    for (const p of PLANTERS) {
      pads.push({ x: p.x, y: 0.175, z: p.z, sx: 1.05, sz: 1.05 });
    }
    for (const b of BENCHES) {
      pads.push({ x: b.x, y: 0.174, z: b.z, sx: 2.1, sz: 1.05 });
    }
    for (const [bx, bz] of BOLLARDS) {
      pads.push({ x: bx, y: 0.175, z: bz, sx: 0.62, sz: 0.62 });
    }
    for (const l of STREET_LAMPS) {
      pads.push({ x: l.x, y: 0.175, z: l.z, sx: 0.78, sz: 0.78 });
    }
    pads.push({ x: LANDMARK_TOWER.x, y: 0.03, z: LANDMARK_TOWER.z, sx: 5.2, sz: 5.2 });
    return pads;
  }, []);

  // Precompute window & shutter placements
  const windowPlacements = useMemo(() => {
    const list: Array<{
      x: number;
      y: number;
      z: number;
      rotY: number;
      nx: number;
      nz: number;
      tx: number;
      tz: number;
    }> = [];
    for (const b of BUILDINGS) {
      if (b.id === 'depot_booth') continue;
      const rotY =
        b.facing === 'N' ? Math.PI : b.facing === 'S' ? 0 : b.facing === 'E' ? Math.PI / 2 : -Math.PI / 2;
      const faceDist = b.facing === 'N' || b.facing === 'S' ? b.d * 0.5 + 0.04 : b.w * 0.5 + 0.04;
      const span = b.facing === 'N' || b.facing === 'S' ? b.w : b.d;
      const nx = b.facing === 'E' ? 1 : b.facing === 'W' ? -1 : 0;
      const nz = b.facing === 'S' ? 1 : b.facing === 'N' ? -1 : 0;
      const tx = -nz;
      const tz = nx;

      const floors = b.h >= 7.2 ? 2 : 1;
      for (let f = 0; f < floors; f++) {
        const y = 3.6 + f * 2.55;
        if (y + 0.85 > b.h) continue;
        const cols = span >= 11 ? 3 : 2;
        for (let c = 0; c < cols; c++) {
          const offset = ((c + 0.5) / cols - 0.5) * (span * 0.62);
          list.push({
            x: b.x + nx * faceDist + tx * offset,
            y,
            z: b.z + nz * faceDist + tz * offset,
            rotY,
            nx,
            nz,
            tx,
            tz,
          });
        }
        // Subtle side-wall windows on taller/wider corner buildings so side facades feel alive too
        const sideSpan = b.facing === 'N' || b.facing === 'S' ? b.d : b.w;
        if (sideSpan >= 7.0) {
          const sideDist = sideSpan * 0.5 + 0.04;
          for (const sideSign of [-1, 1]) {
            const snx = tx * sideSign;
            const snz = tz * sideSign;
            const sRotY = Math.atan2(snx, snz);
            list.push({
              x: b.x + snx * sideDist,
              y,
              z: b.z + snz * sideDist,
              rotY: sRotY,
              nx: snx,
              nz: snz,
              tx: -snz,
              tz: snx,
            });
          }
        }
      }
    }
    return list;
  }, []);

  // Precompute hanging warm string-lantern orb positions
  const lanternOrbs = useMemo(() => {
    const orbs: Array<[number, number, number]> = [];
    for (const [a, b] of LANTERN_SPANS) {
      const count = 5;
      for (let i = 1; i <= count; i++) {
        const t = i / (count + 1);
        const sag = Math.sin(t * Math.PI) * 0.48;
        orbs.push([
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t - sag,
          a[2] + (b[2] - a[2]) * t,
        ]);
      }
    }
    return orbs;
  }, []);

  // Merge all overhead power wires AND lantern strings into 1 single draw call
  const mergedWiresGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    for (const [ia, ib] of WIRE_PAIRS) {
      const a = POWER_POLES[ia];
      const b = POWER_POLES[ib];
      for (const lateral of [-0.42, 0.42]) {
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1;
        const px = (-dz / len) * lateral;
        const pz = (dx / len) * lateral;

        const p0 = new THREE.Vector3(a.x + px, 6.25, a.z + pz);
        const p2 = new THREE.Vector3(b.x + px, 6.25, b.z + pz);
        const mid = new THREE.Vector3((p0.x + p2.x) * 0.5, 5.42, (p0.z + p2.z) * 0.5);
        const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2);
        parts.push(new THREE.TubeGeometry(curve, 12, 0.022, 5, false));
      }
    }
    for (const [a, b] of LANTERN_SPANS) {
      const p0 = new THREE.Vector3(a[0], a[1], a[2]);
      const p2 = new THREE.Vector3(b[0], b[1], b[2]);
      const mid = new THREE.Vector3((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5 - 0.52, (a[2] + b[2]) * 0.5);
      const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2);
      parts.push(new THREE.TubeGeometry(curve, 10, 0.015, 4, false));
    }
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    return merged;
  }, []);

  // Merge road dashes & crosswalks into 1 draw call (disjoint height y = 0.045)
  const mergedRoadDashesGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    for (let z = -42; z <= 42; z += 5.5) {
      if (Math.abs(z) < 7) continue;
      const g = new THREE.PlaneGeometry(0.24, 2.6);
      g.rotateX(-Math.PI / 2);
      g.translate(0, 0.045, z);
      parts.push(g);
    }
    for (let x = -42; x <= 42; x += 5.5) {
      if (Math.abs(x) < 7) continue;
      const g = new THREE.PlaneGeometry(2.6, 0.24);
      g.rotateX(-Math.PI / 2);
      g.translate(x, 0.045, 0);
      parts.push(g);
    }
    for (let i = -3; i <= 3; i++) {
      const offset = i * 1.15;
      for (const side of [-6.8, 6.8]) {
        const g1 = new THREE.PlaneGeometry(0.55, 1.9);
        g1.rotateX(-Math.PI / 2);
        g1.translate(offset, 0.045, side);
        parts.push(g1);

        const g2 = new THREE.PlaneGeometry(1.9, 0.55);
        g2.rotateX(-Math.PI / 2);
        g2.translate(side, 0.045, offset);
        parts.push(g2);
      }
    }
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    return merged;
  }, []);

  // Merge all ROAD_RECTS by surface material (cuts ~26 draw calls down to 4!)
  const mergedRoadGeos = useMemo(() => {
    const buckets: Record<'road' | 'alley' | 'plaza' | 'sidewalk', THREE.BufferGeometry[]> = {
      road: [],
      alley: [],
      plaza: [],
      sidewalk: [],
    };
    for (const r of ROAD_RECTS) {
      const thickness = r.kind === 'road' ? 0.05 : r.y;
      // Offset East-West strips by 4mm above North-South strips so crossroads never Z-fight on 16-bit mobile depth buffers
      const overlapLift = (r.kind === 'road' || r.kind === 'alley') && r.w > r.d ? 0.004 : 0;
      const g = new THREE.BoxGeometry(r.w, thickness, r.d);
      g.translate(r.x, r.y + overlapLift - thickness * 0.5, r.z);
      buckets[r.kind].push(g);
    }
    const build = (list: THREE.BufferGeometry[]) => {
      if (list.length === 0) return null;
      const m = mergeGeometries(list, false);
      for (const p of list) p.dispose();
      return m;
    };
    return {
      road: build(buckets.road),
      alley: build(buckets.alley),
      plaza: build(buckets.plaza),
      sidewalk: build(buckets.sidewalk),
    };
  }, []);

  // Merge PERIMETER_WALLS by material (cuts ~16 draw calls down to 2!)
  const mergedPerimeterGeos = useMemo(() => {
    const wallParts: THREE.BufferGeometry[] = [];
    const gateParts: THREE.BufferGeometry[] = [];
    for (const w of PERIMETER_WALLS) {
      const src = w.kind === 'gate' ? sharedGeos.roundedClean : sharedGeos.roundedWall;
      const g = src.clone();
      g.scale(w.w, w.h, w.d);
      g.translate(w.x, w.h * 0.5, w.z);
      if (w.kind === 'gate') gateParts.push(g);
      else wallParts.push(g);
    }
    const build = (list: THREE.BufferGeometry[]) => {
      if (list.length === 0) return null;
      const m = mergeGeometries(list, false);
      for (const p of list) p.dispose();
      return m;
    };
    return {
      wall: build(wallParts),
      gate: build(gateParts),
    };
  }, [sharedGeos]);

  // Sculpted ceramic vase geometry for Tiệm gốm góc ngã tư vignette
  const ceramicVaseGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.14, 0.0),
      new THREE.Vector2(0.2, 0.18),
      new THREE.Vector2(0.18, 0.36),
      new THREE.Vector2(0.09, 0.48),
      new THREE.Vector2(0.12, 0.56),
      new THREE.Vector2(0.08, 0.56),
    ];
    return new THREE.LatheGeometry(pts, 14);
  }, []);

  // Distant mountain horizon is rendered seamlessly by SkyAndLights 3-layer panoramic backdrop.

  // Distant neighbourhood skyline silhouettes beyond West/North/South perimeter walls (East opens to Quận Ven Sông!)
  const distantTownGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    let seed = 7171;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const ringCount = 30;
    for (let i = 0; i < ringCount; i++) {
      const angle = (i / ringCount) * Math.PI * 2 + (rnd() - 0.5) * 0.08;
      const dist = 64 + rnd() * 24;
      const bx = Math.cos(angle) * dist;
      const bz = Math.sin(angle) * dist;
      // Leave the East corridor & Riverside District clear
      if (bx > 48 && Math.abs(bz) < 52) continue;
      const w = 6 + rnd() * 7;
      const d = 5 + rnd() * 6;
      const h = 7 + rnd() * 14;

      const block = new RoundedBoxGeometry(w, h, d, 1, 0.35);
      block.rotateY(angle + (rnd() - 0.5) * 0.4);
      block.translate(bx, h * 0.5 - 0.5, bz);
      parts.push(applyVerticalGradient(block, '#a99180', '#e8d7c5', 0.85));

      if (i % 3 === 0) {
        const rawCap = new THREE.ConeGeometry(Math.max(w, d) * 0.62, 3.2, 4);
        const cap = rawCap.toNonIndexed();
        rawCap.dispose();
        cap.rotateY(angle + Math.PI * 0.25);
        cap.translate(bx, h + 1.0, bz);
        parts.push(applyVerticalGradient(cap, '#c4a691', '#efe0cf', 0.8));
      }
    }
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    return merged;
  }, []);

  // Floating golden afternoon sunlit pollen motes (1 draw call!)
  const dustMotesGeo = useMemo(() => {
    const count = 90;
    const arr = new Float32Array(count * 3);
    let seed = 9001;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < count; i++) {
      arr[i * 3 + 0] = (rnd() - 0.5) * 84;
      arr[i * 3 + 1] = 0.8 + rnd() * 7.5;
      arr[i * 3 + 2] = (rnd() - 0.5) * 84;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return g;
  }, []);

  // Populate all static InstancedMeshes once
  useEffect(() => {
    // 0. Ground Contact AO pads
    if (groundAoRef.current) {
      aoPads.forEach((p, i) => {
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(p.sx, 1, p.sz);
        _dummy.updateMatrix();
        groundAoRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      groundAoRef.current.instanceMatrix.needsUpdate = true;
      groundAoRef.current.computeBoundingSphere();
    }

    // 1. Buildings: plinths, bodies, parapets, trims, door frames, doors
    if (
      buildingPlinthRef.current &&
      buildingBodyRef.current &&
      buildingParapetRef.current &&
      trimBandRef.current &&
      doorFrameRef.current &&
      doorRef.current
    ) {
      BUILDINGS.forEach((b, i) => {
        _dummy.position.set(b.x, 0.36, b.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(b.w + 0.14, 0.72, b.d + 0.14);
        _dummy.updateMatrix();
        buildingPlinthRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(b.x, b.h * 0.5, b.z);
        _dummy.scale.set(b.w, b.h, b.d);
        _dummy.updateMatrix();
        buildingBodyRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.wallColor);
        buildingBodyRef.current!.setColorAt(i, _color);

        _dummy.position.set(b.x, b.h + 0.18, b.z);
        _dummy.scale.set(b.w + 0.32, 0.38, b.d + 0.32);
        _dummy.updateMatrix();
        buildingParapetRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.roofColor);
        buildingParapetRef.current!.setColorAt(i, _color);

        _dummy.position.set(b.x, Math.min(2.75, b.h * 0.45), b.z);
        _dummy.scale.set(b.w + 0.16, 0.22, b.d + 0.16);
        _dummy.updateMatrix();
        trimBandRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.trimColor);
        trimBandRef.current!.setColorAt(i, _color);

        const rotY =
          b.facing === 'N' ? Math.PI : b.facing === 'S' ? 0 : b.facing === 'E' ? Math.PI / 2 : -Math.PI / 2;
        const nx = b.facing === 'E' ? 1 : b.facing === 'W' ? -1 : 0;
        const nz = b.facing === 'S' ? 1 : b.facing === 'N' ? -1 : 0;
        const faceDist = b.facing === 'N' || b.facing === 'S' ? b.d * 0.5 + 0.04 : b.w * 0.5 + 0.04;
        const doorW = b.isShop ? 2.45 : 1.55;
        const doorH = b.isShop ? 2.4 : 2.3;

        _dummy.position.set(b.x + nx * (faceDist - 0.01), 0.16 + doorH * 0.5 + 0.06, b.z + nz * (faceDist - 0.01));
        _dummy.rotation.set(0, rotY, 0);
        _dummy.scale.set(doorW + 0.26, doorH + 0.16, 0.18);
        _dummy.updateMatrix();
        doorFrameRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(b.x + nx * (faceDist + 0.04), 0.16 + doorH * 0.5, b.z + nz * (faceDist + 0.04));
        _dummy.scale.set(doorW, doorH, 0.12);
        _dummy.updateMatrix();
        doorRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.doorColor ?? '#5f4b3e');
        doorRef.current!.setColorAt(i, _color);
      });

      for (const m of [
        buildingPlinthRef.current,
        buildingBodyRef.current,
        buildingParapetRef.current,
        trimBandRef.current,
        doorFrameRef.current,
        doorRef.current,
      ]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
      }
    }

    // 2. Pitched tiled roofs
    if (pitchedRoofRef.current) {
      pitchedBuildings.forEach((b, i) => {
        _dummy.position.set(b.x, b.h + 1.1, b.z);
        _dummy.rotation.set(0, Math.PI * 0.25, 0);
        const radius = Math.max(b.w, b.d) * 0.76;
        _dummy.scale.set(radius, 1.9, radius);
        _dummy.updateMatrix();
        pitchedRoofRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.roofColor);
        pitchedRoofRef.current!.setColorAt(i, _color);
      });
      pitchedRoofRef.current.instanceMatrix.needsUpdate = true;
      if (pitchedRoofRef.current.instanceColor) pitchedRoofRef.current.instanceColor.needsUpdate = true;
      pitchedRoofRef.current.computeBoundingSphere();
    }

    // 3. Projecting 2nd-floor balconies with wrought-iron railings
    if (balconySlabRef.current && balconyRailRef.current && acUnitRef.current) {
      balconyBuildings.forEach((b, i) => {
        const rotY =
          b.facing === 'N' ? Math.PI : b.facing === 'S' ? 0 : b.facing === 'E' ? Math.PI / 2 : -Math.PI / 2;
        const nx = b.facing === 'E' ? 1 : b.facing === 'W' ? -1 : 0;
        const nz = b.facing === 'S' ? 1 : b.facing === 'N' ? -1 : 0;
        const tx = -nz;
        const tz = nx;
        const faceDist = (b.facing === 'N' || b.facing === 'S' ? b.d * 0.5 : b.w * 0.5) + 0.42;
        const span = Math.min(4.6, (b.facing === 'N' || b.facing === 'S' ? b.w : b.d) * 0.56);

        _dummy.position.set(b.x + nx * faceDist, 3.02, b.z + nz * faceDist);
        _dummy.rotation.set(0, rotY, 0);
        _dummy.scale.set(span, 0.16, 0.85);
        _dummy.updateMatrix();
        balconySlabRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(b.x + nx * (faceDist + 0.36), 3.48, b.z + nz * (faceDist + 0.36));
        _dummy.scale.set(span, 0.76, 0.08);
        _dummy.updateMatrix();
        balconyRailRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(
          b.x + nx * (faceDist - 0.16) + tx * (span * 0.5 + 0.55),
          3.45,
          b.z + nz * (faceDist - 0.16) + tz * (span * 0.5 + 0.55),
        );
        _dummy.scale.set(0.66, 0.48, 0.32);
        _dummy.updateMatrix();
        acUnitRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      for (const m of [balconySlabRef.current, balconyRailRef.current, acUnitRef.current]) {
        m.instanceMatrix.needsUpdate = true;
        m.computeBoundingSphere();
      }
    }

    // 4. Striped shop awnings
    if (awningRef.current) {
      awningBuildings.forEach((b, i) => {
        const rotY =
          b.facing === 'N' ? Math.PI : b.facing === 'S' ? 0 : b.facing === 'E' ? Math.PI / 2 : -Math.PI / 2;
        const nx = b.facing === 'E' ? 1 : b.facing === 'W' ? -1 : 0;
        const nz = b.facing === 'S' ? 1 : b.facing === 'N' ? -1 : 0;
        const faceDist = (b.facing === 'N' || b.facing === 'S' ? b.d * 0.5 : b.w * 0.5) + 0.82;
        const span = (b.facing === 'N' || b.facing === 'S' ? b.w : b.d) * 0.76;

        _dummy.position.set(b.x + nx * faceDist, 2.75, b.z + nz * faceDist);
        _dummy.rotation.set(0, rotY, 0);
        _dummy.rotateX(0.24);
        _dummy.scale.set(span, 0.12, 1.65);
        _dummy.updateMatrix();
        awningRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.awningColor ?? '#d96b4e');
        awningRef.current!.setColorAt(i, _color);
      });
      awningRef.current.instanceMatrix.needsUpdate = true;
      if (awningRef.current.instanceColor) awningRef.current.instanceColor.needsUpdate = true;
      awningRef.current.computeBoundingSphere();
    }

    // 5. Rooftop stainless water tanks
    if (waterTankRef.current) {
      tankBuildings.forEach((b, i) => {
        _dummy.position.set(b.x + b.w * 0.2, b.h + 1.15, b.z - b.d * 0.2);
        _dummy.rotation.set(0, 0, Math.PI * 0.5);
        _dummy.scale.set(0.68, 1.45, 0.68);
        _dummy.updateMatrix();
        waterTankRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      waterTankRef.current.instanceMatrix.needsUpdate = true;
      waterTankRef.current.computeBoundingSphere();
    }

    // 6. Windows + paired sage wooden shutters
    if (windowRef.current && shutterRef.current) {
      windowPlacements.forEach((w, i) => {
        _dummy.position.set(w.x, w.y, w.z);
        _dummy.rotation.set(0, w.rotY, 0);
        _dummy.scale.set(1.25, 1.28, 0.12);
        _dummy.updateMatrix();
        windowRef.current!.setMatrixAt(i, _dummy.matrix);

        for (let side = 0; side < 2; side++) {
          const dir = side === 0 ? -1 : 1;
          _dummy.position.set(
            w.x + w.tx * dir * 0.78 + w.nx * 0.05,
            w.y,
            w.z + w.tz * dir * 0.78 + w.nz * 0.05,
          );
          _dummy.rotation.set(0, w.rotY + dir * 0.18, 0);
          _dummy.scale.set(0.32, 1.24, 0.06);
          _dummy.updateMatrix();
          shutterRef.current!.setMatrixAt(i * 2 + side, _dummy.matrix);
        }
      });
      windowRef.current.instanceMatrix.needsUpdate = true;
      shutterRef.current.instanceMatrix.needsUpdate = true;
      windowRef.current.computeBoundingSphere();
      shutterRef.current.computeBoundingSphere();
    }

    // 7. 3-Lobe Fluffy Stylized Trees with sunlit afternoon warmth
    const foliagePalette = ['#7d9a66', '#8ea66a', '#6d8d61', '#a0ac6a', '#769363'];
    if (
      treeTrunkRef.current &&
      treeCrownLowerRef.current &&
      treeCrownUpperRef.current &&
      treeCrownSideRef.current
    ) {
      TREES.forEach((t, i) => {
        const sc = t.scale ?? 1;
        _dummy.position.set(t.x, 1.35 * sc, t.z);
        _dummy.rotation.set(0, i * 1.1, 0);
        _dummy.scale.set(0.28 * sc, 2.75 * sc, 0.28 * sc);
        _dummy.updateMatrix();
        treeTrunkRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(t.x, 3.15 * sc, t.z);
        _dummy.scale.set(1.6 * sc, 1.25 * sc, 1.6 * sc);
        _dummy.updateMatrix();
        treeCrownLowerRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(foliagePalette[i % foliagePalette.length]);
        treeCrownLowerRef.current!.setColorAt(i, _color);

        _dummy.position.set(t.x + 0.34 * sc, 4.18 * sc, t.z - 0.2 * sc);
        _dummy.scale.set(1.18 * sc, 0.96 * sc, 1.18 * sc);
        _dummy.updateMatrix();
        treeCrownUpperRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(foliagePalette[(i + 2) % foliagePalette.length]).offsetHSL(0.01, 0.04, 0.05);
        treeCrownUpperRef.current!.setColorAt(i, _color);

        _dummy.position.set(t.x - 0.65 * sc, 3.55 * sc, t.z + 0.45 * sc);
        _dummy.scale.set(0.95 * sc, 0.85 * sc, 0.95 * sc);
        _dummy.updateMatrix();
        treeCrownSideRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(foliagePalette[(i + 1) % foliagePalette.length]).offsetHSL(0, 0.02, 0.02);
        treeCrownSideRef.current!.setColorAt(i, _color);
      });
      for (const m of [
        treeTrunkRef.current,
        treeCrownLowerRef.current,
        treeCrownUpperRef.current,
        treeCrownSideRef.current,
      ]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
      }
    }

    // 8. Terracotta Planters with Foliage & Tiny Warm Blooms
    if (planterPotRef.current && planterBushRef.current && planterFlowerRef.current) {
      PLANTERS.forEach((p, i) => {
        _dummy.position.set(p.x, 0.36, p.z);
        _dummy.rotation.set(0, i * 0.9, 0);
        _dummy.scale.set(0.32, 0.42, 0.32);
        _dummy.updateMatrix();
        planterPotRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(p.x, 0.72, p.z);
        _dummy.scale.set(0.42, 0.36, 0.42);
        _dummy.updateMatrix();
        planterBushRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(i % 2 === 0 ? '#749460' : '#85a066');
        planterBushRef.current!.setColorAt(i, _color);

        _dummy.position.set(p.x + 0.14, 0.92, p.z - 0.1);
        _dummy.scale.set(0.16, 0.14, 0.16);
        _dummy.updateMatrix();
        planterFlowerRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(p.flowerColor);
        planterFlowerRef.current!.setColorAt(i, _color);
      });
      for (const m of [planterPotRef.current, planterBushRef.current, planterFlowerRef.current]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
      }
    }

    // 9. Warm Hanging String Lanterns
    if (lanternOrbRef.current) {
      lanternOrbs.forEach(([lx, ly, lz], i) => {
        _dummy.position.set(lx, ly - 0.12, lz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(0.14, 0.18, 0.14);
        _dummy.updateMatrix();
        lanternOrbRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      lanternOrbRef.current.instanceMatrix.needsUpdate = true;
      lanternOrbRef.current.computeBoundingSphere();
    }

    // 10. Roadside Bollards & Cozy Benches
    if (bollardRef.current) {
      BOLLARDS.forEach(([bx, bz], i) => {
        _dummy.position.set(bx, 0.48, bz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(0.12, 0.65, 0.12);
        _dummy.updateMatrix();
        bollardRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      bollardRef.current.instanceMatrix.needsUpdate = true;
      bollardRef.current.computeBoundingSphere();
    }

    if (benchSeatRef.current) {
      BENCHES.forEach((b, i) => {
        _dummy.position.set(b.x, 0.16, b.z);
        _dummy.rotation.set(0, b.rotY, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        benchSeatRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      benchSeatRef.current.instanceMatrix.needsUpdate = true;
      benchSeatRef.current.computeBoundingSphere();
    }

    // 11. Curved Gooseneck Street Lamps & Power Poles
    if (lampPostRef.current && lampHeadRef.current) {
      STREET_LAMPS.forEach((l, i) => {
        const rot = l.rotY ?? 0;
        _dummy.position.set(l.x, 0.16, l.z);
        _dummy.rotation.set(0, rot, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        lampPostRef.current!.setMatrixAt(i, _dummy.matrix);

        const armX = Math.sin(rot) * 0.72;
        const armZ = Math.cos(rot) * 0.72;
        _dummy.position.set(l.x + armX, 5.28, l.z + armZ);
        _dummy.rotation.set(0, rot, 0);
        _dummy.scale.set(0.22, 0.22, 0.22);
        _dummy.updateMatrix();
        lampHeadRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      lampPostRef.current.instanceMatrix.needsUpdate = true;
      lampHeadRef.current.instanceMatrix.needsUpdate = true;
      lampPostRef.current.computeBoundingSphere();
      lampHeadRef.current.computeBoundingSphere();
    }

    if (poleRef.current && poleCrossbarRef.current) {
      POWER_POLES.forEach((p, i) => {
        _dummy.position.set(p.x, 3.3, p.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(0.16, 6.6, 0.16);
        _dummy.updateMatrix();
        poleRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(p.x, 6.25, p.z);
        _dummy.rotation.set(0, Math.abs(p.x) > 10 ? Math.PI / 2 : 0, 0);
        _dummy.scale.set(1.15, 0.12, 0.14);
        _dummy.updateMatrix();
        poleCrossbarRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      poleRef.current.instanceMatrix.needsUpdate = true;
      poleCrossbarRef.current.instanceMatrix.needsUpdate = true;
      poleRef.current.computeBoundingSphere();
      poleCrossbarRef.current.computeBoundingSphere();
    }
  }, [aoPads, pitchedBuildings, awningBuildings, tankBuildings, balconyBuildings, windowPlacements, lanternOrbs]);

  // Dispose procedural materials & geometries on unmount
  useEffect(() => {
    return () => {
      materials.dispose();
      mergedWiresGeo?.dispose();
      mergedRoadDashesGeo?.dispose();
      mergedRoadGeos.road?.dispose();
      mergedRoadGeos.alley?.dispose();
      mergedRoadGeos.plaza?.dispose();
      mergedRoadGeos.sidewalk?.dispose();
      mergedPerimeterGeos.wall?.dispose();
      mergedPerimeterGeos.gate?.dispose();
      distantTownGeo?.dispose();
      ceramicVaseGeo.dispose();
      dustMotesGeo.dispose();
      sharedGeos.roundedWall.dispose();
      sharedGeos.roundedPlinth.dispose();
      sharedGeos.roundedParapet.dispose();
      sharedGeos.roundedTrim.dispose();
      sharedGeos.roundedProp.dispose();
      sharedGeos.roundedClean.dispose();
      sharedGeos.pitchedRoof.dispose();
      sharedGeos.treeTrunk.dispose();
      sharedGeos.treeFoliage.dispose();
      sharedGeos.planterPot.dispose();
      sharedGeos.waterTowerTank.dispose();
      sharedGeos.waterTowerBand.dispose();
      sharedGeos.waterTowerRoof.dispose();
      sharedGeos.cafeTableTop.dispose();
      sharedGeos.cafeStool.dispose();
      sharedGeos.groundAoPlane.dispose();
      sharedGeos.pollenSprite.dispose();
      sharedGeos.gooseneckLamp.dispose();
      sharedGeos.slattedBench.dispose();
    };
  }, [
    materials,
    mergedWiresGeo,
    mergedRoadDashesGeo,
    mergedRoadGeos,
    mergedPerimeterGeos,
    distantTownGeo,
    ceramicVaseGeo,
    dustMotesGeo,
    sharedGeos,
  ]);

  // Gentle animation for floating golden motes
  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);

    if (dustPointsRef.current) {
      dustPointsRef.current.rotation.y += dt * 0.012;
      dustPointsRef.current.position.y = Math.sin(state.clock.elapsedTime * 0.55) * 0.25;
    }
  });

  return (
    <group name="Neighbourhood">
      {/* Extended warm earth apron (ends cleanly at x = 48.4 at the West bank of the East Canal!) */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[-28, 0, 0]}
        material={materials.groundApron}
        receiveShadow
      >
        <planeGeometry args={[152.8, 260]} />
      </mesh>
      {distantTownGeo && <mesh geometry={distantTownGeo} material={materials.distantTown} />}

      {/* Merged roads, narrow alleys, sidewalks, and plazas at disjoint Y heights (4 draw calls) */}
      {mergedRoadGeos.road && <mesh geometry={mergedRoadGeos.road} material={materials.road} receiveShadow />}
      {mergedRoadGeos.alley && <mesh geometry={mergedRoadGeos.alley} material={materials.alley} receiveShadow />}
      {mergedRoadGeos.plaza && <mesh geometry={mergedRoadGeos.plaza} material={materials.plaza} receiveShadow />}
      {mergedRoadGeos.sidewalk && <mesh geometry={mergedRoadGeos.sidewalk} material={materials.sidewalk} receiveShadow />}

      {/* Merged road dashes & crosswalk markings (1 draw call) */}
      {mergedRoadDashesGeo && (
        <mesh geometry={mergedRoadDashesGeo} material={materials.roadMark} receiveShadow />
      )}

      {/* Grounded contact ambient occlusion pads under buildings, trees, planters & street props (1 draw call) */}
      <instancedMesh
        ref={groundAoRef}
        args={[sharedGeos.groundAoPlane, materials.groundAo, aoPads.length]}
      />

      {/* Instanced Rounded Townhouses with Vertex-Color Vertical Gradients */}
      <instancedMesh
        ref={buildingPlinthRef}
        args={[sharedGeos.roundedPlinth, materials.buildingPlinth, BUILDINGS.length]}
        receiveShadow
      />

      <instancedMesh
        ref={buildingBodyRef}
        args={[sharedGeos.roundedWall, materials.buildingWall, BUILDINGS.length]}
        castShadow
        receiveShadow
      />

      <instancedMesh
        ref={buildingParapetRef}
        args={[sharedGeos.roundedParapet, materials.buildingRoof, BUILDINGS.length]}
        castShadow
        receiveShadow
      />

      <instancedMesh
        ref={trimBandRef}
        args={[sharedGeos.roundedTrim, materials.buildingTrim, BUILDINGS.length]}
        receiveShadow
      />

      <instancedMesh
        ref={doorFrameRef}
        args={[sharedGeos.roundedProp, materials.gardenWall, BUILDINGS.length]}
        receiveShadow
      />

      <instancedMesh
        ref={doorRef}
        args={[sharedGeos.roundedClean, materials.doorWood, BUILDINGS.length]}
        receiveShadow
      />

      <instancedMesh
        ref={pitchedRoofRef}
        args={[sharedGeos.pitchedRoof, materials.buildingRoof, pitchedBuildings.length]}
        castShadow
        receiveShadow
      />

      <instancedMesh
        ref={balconySlabRef}
        args={[sharedGeos.roundedProp, materials.gardenWall, balconyBuildings.length]}
        castShadow
        receiveShadow
      />

      <instancedMesh
        ref={balconyRailRef}
        args={[sharedGeos.roundedClean, materials.metalDark, balconyBuildings.length]}
      />

      <instancedMesh
        ref={acUnitRef}
        args={[sharedGeos.roundedClean, materials.acUnit, balconyBuildings.length]}
        castShadow
      />

      <instancedMesh
        ref={awningRef}
        args={[sharedGeos.roundedProp, materials.shopAwning, awningBuildings.length]}
        castShadow
      />

      <instancedMesh
        ref={waterTankRef}
        args={[undefined, undefined, tankBuildings.length]}
        material={materials.waterTank}
        castShadow
      >
        <cylinderGeometry args={[0.5, 0.5, 1, 12]} />
      </instancedMesh>

      <instancedMesh
        ref={windowRef}
        args={[sharedGeos.roundedClean, materials.windowGlass, windowPlacements.length]}
      />

      <instancedMesh
        ref={shutterRef}
        args={[sharedGeos.roundedClean, materials.shutterWood, windowPlacements.length * 2]}
      />

      {/* Merged rounded perimeter garden walls & dead-end iron gates (2 draw calls) */}
      {mergedPerimeterGeos.wall && (
        <mesh geometry={mergedPerimeterGeos.wall} material={materials.gardenWall} castShadow receiveShadow />
      )}
      {mergedPerimeterGeos.gate && (
        <mesh geometry={mergedPerimeterGeos.gate} material={materials.metalDark} castShadow receiveShadow />
      )}

      {/* Handcrafted Vignette 1: Diliveri Depot Courtyard Parcel Rack */}
      <group position={[DEPOT_POINT.x - 1.1, 0.16, DEPOT_POINT.z - 0.4]}>
        <mesh
          position={[0, 0.25, 0]}
          scale={[0.64, 0.5, 0.54]}
          geometry={sharedGeos.roundedClean}
          material={materials.parcelCardboard}
          castShadow
          receiveShadow
        />
        <mesh
          position={[0.56, 0.19, 0.36]}
          rotation={[0, 0.3, 0]}
          scale={[0.48, 0.38, 0.44]}
          geometry={sharedGeos.roundedClean}
          material={materials.parcelCardboard}
          castShadow
          receiveShadow
        />
        <mesh
          position={[0.06, 0.68, -0.04]}
          rotation={[0, -0.18, 0]}
          scale={[0.42, 0.36, 0.38]}
          geometry={sharedGeos.roundedClean}
          material={materials.parcelCardboard}
          castShadow
          receiveShadow
        />
        <mesh
          position={[-0.2, 0.46, 1.45]}
          scale={[0.7, 0.92, 1.4]}
          geometry={sharedGeos.roundedProp}
          material={materials.cafeWood}
          castShadow
          receiveShadow
        />
        {/* Iconic coral Diliveri neighbourhood postbox beside depot counter */}
        <group position={[1.05, 0, 1.55]}>
          <mesh position={[0, 0.52, 0]} material={materials.metalDark} castShadow>
            <cylinderGeometry args={[0.07, 0.09, 1.04, 8]} />
          </mesh>
          <mesh position={[0, 1.08, 0]} scale={[0.42, 0.56, 0.34]} geometry={sharedGeos.roundedProp} material={materials.terracottaPot} castShadow />
          <mesh position={[0, 1.38, 0]} material={materials.terracottaPot} castShadow>
            <cylinderGeometry args={[0.22, 0.24, 0.14, 10]} />
          </mesh>
        </group>
      </group>

      {/* Handcrafted Vignette 2: Tiệm gốm góc ngã tư ceramic display vases + hanging shop signboard */}
      <group position={[11.6, 0.16, -10.5]}>
        <mesh
          position={[0, 0.28, 0]}
          scale={[0.7, 0.56, 1.8]}
          geometry={sharedGeos.roundedProp}
          material={materials.cafeWood}
          castShadow
          receiveShadow
        />
        <mesh position={[0.05, 0.56, -0.45]} geometry={ceramicVaseGeo} material={materials.ceramicVase} castShadow />
        <mesh position={[-0.08, 0.56, 0.15]} scale={0.78} geometry={ceramicVaseGeo} material={materials.ceramicVase} castShadow />
        <mesh position={[0.08, 0.56, 0.62]} scale={0.65} geometry={ceramicVaseGeo} material={materials.parcelCardboard} castShadow />
        {/* Projecting vertical shop signboard */}
        <mesh position={[-0.3, 3.6, 0.85]} material={materials.metalDark}>
          <boxGeometry args={[0.9, 0.06, 0.06]} />
        </mesh>
        <mesh position={[-0.62, 3.05, 0.85]} scale={[0.52, 1.05, 0.1]} geometry={sharedGeos.roundedProp} material={materials.terracottaPot} castShadow />
      </group>

      {/* Handcrafted Vignette 3: Quán cà phê sân gạch low courtyard tables, stools & warm sunshade umbrellas */}
      <group position={[-26.2, 0.16, 25.5]}>
        {[0, 2.6].map((dz, idx) => (
          <group key={`cafe_set_${idx}`} position={[0, 0, dz]}>
            <mesh position={[0, 0.46, 0]} geometry={sharedGeos.cafeTableTop} material={materials.cafeWood} castShadow />
            <mesh position={[0, 1.28, 0]} material={materials.metalDark}>
              <cylinderGeometry args={[0.045, 0.065, 2.56, 8]} />
            </mesh>
            <mesh position={[0, 2.55, 0]} material={idx === 0 ? materials.terracottaPot : materials.shutterWood} castShadow>
              <coneGeometry args={[1.28, 0.48, 8]} />
            </mesh>
            {[-0.62, 0.62].map((sx, sIdx) => (
              <mesh
                key={`stool_${sIdx}`}
                position={[sx, 0.18, 0.1]}
                geometry={sharedGeos.cafeStool}
                material={materials.terracottaPot}
                castShadow
              />
            ))}
          </group>
        ))}
      </group>

      {/* Handcrafted Vignette 4: Iconic Blue Iron Gate frame at Nhà cửa sắt xanh */}
      <group position={[-10.5, 0.16, -31.42]}>
        {[-0.95, -0.45, 0.0, 0.45, 0.95].map((bx, i) => (
          <mesh key={`bar_${i}`} position={[bx, 1.15, 0]} material={materials.blueIron} castShadow>
            <cylinderGeometry args={[0.035, 0.035, 2.3, 6]} />
          </mesh>
        ))}
        <mesh position={[0, 2.25, 0]} scale={[2.1, 0.12, 0.12]} geometry={sharedGeos.roundedClean} material={materials.blueIron} />
      </group>

      {/* Tall Neighbourhood Water Tower Landmark visible from spawn */}
      <group position={[LANDMARK_TOWER.x, 0, LANDMARK_TOWER.z]}>
        {[-1, 1].map((sx) =>
          [-1, 1].map((sz) => (
            <mesh
              key={`leg_${sx}_${sz}`}
              position={[sx * 1.1, 7.2, sz * 1.1]}
              rotation={[sz * -0.05, 0, sx * 0.05]}
              material={materials.metalDark}
              castShadow
            >
              <cylinderGeometry args={[0.16, 0.24, 14.4, 8]} />
            </mesh>
          )),
        )}
        <mesh position={[0, 15.6, 0]} geometry={sharedGeos.waterTowerTank} material={materials.gardenWall} castShadow receiveShadow />
        <mesh position={[0, 15.8, 0]} geometry={sharedGeos.waterTowerBand} material={materials.terracottaPot} />
        <mesh position={[0, 18.2, 0]} geometry={sharedGeos.waterTowerRoof} material={materials.buildingRoof} castShadow />
      </group>

      {/* Instanced 3-Lobe Stylized Trees with Vertical Shading */}
      <instancedMesh ref={treeTrunkRef} args={[sharedGeos.treeTrunk, materials.trunk, TREES.length]} castShadow />
      <instancedMesh
        ref={treeCrownLowerRef}
        args={[sharedGeos.treeFoliage, materials.foliage, TREES.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh ref={treeCrownUpperRef} args={[sharedGeos.treeFoliage, materials.foliage, TREES.length]} castShadow />
      <instancedMesh ref={treeCrownSideRef} args={[sharedGeos.treeFoliage, materials.foliage, TREES.length]} castShadow />

      {/* Instanced Planters, Flowers, Hanging Warm Lanterns, Bollards & Benches */}
      <instancedMesh ref={planterPotRef} args={[sharedGeos.planterPot, materials.terracottaPot, PLANTERS.length]} castShadow />
      <instancedMesh ref={planterBushRef} args={[sharedGeos.treeFoliage, materials.foliage, PLANTERS.length]} castShadow />
      <instancedMesh ref={planterFlowerRef} args={[undefined, undefined, PLANTERS.length]} material={materials.blossom}>
        <dodecahedronGeometry args={[1, 0]} />
      </instancedMesh>

      <instancedMesh ref={lanternOrbRef} args={[undefined, undefined, lanternOrbs.length]} material={materials.lanternGlow}>
        <sphereGeometry args={[1, 8, 8]} />
      </instancedMesh>

      <instancedMesh ref={bollardRef} args={[undefined, undefined, BOLLARDS.length]} material={materials.metalDark} castShadow>
        <cylinderGeometry args={[0.7, 0.85, 1, 8]} />
      </instancedMesh>

      <instancedMesh ref={benchSeatRef} args={[sharedGeos.slattedBench, materials.cafeWood, BENCHES.length]} castShadow receiveShadow />

      {/* Instanced Curved Gooseneck Street Lamps & Power Poles */}
      <instancedMesh ref={lampPostRef} args={[sharedGeos.gooseneckLamp, materials.metalDark, STREET_LAMPS.length]} castShadow />
      <instancedMesh ref={lampHeadRef} args={[undefined, undefined, STREET_LAMPS.length]} material={materials.lampGlow}>
        <sphereGeometry args={[0.5, 8, 8]} />
      </instancedMesh>

      <instancedMesh ref={poleRef} args={[sharedGeos.treeTrunk, materials.trunk, POWER_POLES.length]} castShadow />
      <instancedMesh ref={poleCrossbarRef} args={[sharedGeos.roundedClean, materials.metalDark, POWER_POLES.length]} />
      {mergedWiresGeo && <mesh geometry={mergedWiresGeo} material={materials.wire} />}

      {/* Warm Soft-Sprite Sunlit Dust/Pollen Motes */}
      {effectiveQuality !== 'low' && (
        <points ref={dustPointsRef} geometry={dustMotesGeo}>
          <pointsMaterial
            map={sharedGeos.pollenSprite}
            color="#fff0cc"
            size={0.28}
            transparent
            opacity={0.72}
            depthWrite={false}
            sizeAttenuation
          />
        </points>
      )}

    </group>
  );
}
