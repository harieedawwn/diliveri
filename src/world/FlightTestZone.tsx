import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VISUAL_PALETTE } from '../config/tuning';
import {
  CLOUD_SEA_Y,
  FLIGHT_ARCHES,
  FLIGHT_LANDING_PAD,
  FLIGHT_RINGS,
  FLIGHT_SPAWN,
  FLIGHT_THERMALS,
  FLOATING_ISLANDS,
  type FloatingIslandSpec,
} from './flightZoneData';
import { applyVerticalGradient } from './geometryHelpers';

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

interface ThermalParticle {
  thermalIdx: number;
  angle: number;
  radiusFrac: number;
  phase: number;
  speed: number;
  scale: number;
}

interface SeaCloudSpec {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rotY: number;
  drift: number;
}

function pseudoRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Builds sculpted tapered floating-rock geometry + softly bevelled meadow/stone cap for one island.
 */
function buildIslandGeometries(isl: FloatingIslandSpec, seedIdx: number): {
  rock: THREE.BufferGeometry;
  cap: THREE.BufferGeometry;
} {
  // 1. Sculpted organic tapered rock underside (16 radial segments x 7 vertical rings)
  const radSegs = 16;
  const heightSegs = 7;
  const rockGeo = new THREE.CylinderGeometry(1.0, 0.16, isl.depth, radSegs, heightSegs, false);
  const pos = rockGeo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i); // +depth/2 (top) .. -depth/2 (bottom)
    const vz = pos.getZ(i);
    const t = (vy + isl.depth * 0.5) / isl.depth; // 0 = tip, 1 = rim
    const ang = Math.atan2(vz, vx);

    // Subtle organic faceted strata ridges (soft stylized cliffs, never noisy)
    const ridge =
      1.0 +
      0.08 * Math.sin(ang * 3 + seedIdx * 1.7) * (1 - t * 0.55) +
      0.055 * Math.cos(ang * 5 - t * 4.2 + seedIdx) * (0.25 + 0.75 * (1 - t));
    // Slight inward belly curve near bottom spire
    const profile = t > 0.75 ? 1.0 : 0.25 + 0.75 * Math.pow(t / 0.75, 0.72);
    const rScale = t < 0.05 ? 0.18 : profile * ridge;

    pos.setXYZ(
      i,
      vx * isl.radiusX * rScale + isl.x,
      vy + isl.topY - isl.depth * 0.5 - 0.12,
      vz * isl.radiusZ * rScale + isl.z,
    );
  }
  rockGeo.computeVertexNormals();
  applyVerticalGradient(rockGeo, '#9e755e', '#dfbfa1', 0.8);

  // 2. Softly bevelled plateau cap sitting flush at isl.topY
  const capGeo = new THREE.CylinderGeometry(0.99, 1.03, 0.95, 20, 2, false);
  const cPos = capGeo.getAttribute('position');
  for (let i = 0; i < cPos.count; i++) {
    const vx = cPos.getX(i);
    const vy = cPos.getY(i);
    const vz = cPos.getZ(i);
    const ang = Math.atan2(vz, vx);
    const edgeWobble = isl.kind === 'spire_pad' ? 1.0 : 1.0 + 0.03 * Math.sin(ang * 4 + seedIdx);
    // Keep top surface dead flat at isl.topY so walking & landing never clips or floats!
    const worldY = vy > 0.1 ? isl.topY : isl.topY - 0.55 + vy * 0.45;
    cPos.setXYZ(
      i,
      vx * isl.radiusX * edgeWobble + isl.x,
      worldY,
      vz * isl.radiusZ * edgeWobble + isl.z,
    );
  }
  capGeo.computeVertexNormals();
  const topCol = isl.kind === 'spire_pad' ? '#f2eadc' : '#b7c798';
  const botCol = isl.kind === 'spire_pad' ? '#d4c3af' : '#96aa79';
  applyVerticalGradient(capGeo, botCol, topCol, 0.65);

  return { rock: rockGeo, cap: capGeo };
}

/**
 * Builds stylized natural stone arches spanning the flight valley.
 */
function buildArchesGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const arch of FLIGHT_ARCHES) {
    const pts: THREE.Vector3[] = [];
    const steps = 11;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const theta = t * Math.PI;
      const lx = -Math.cos(theta) * arch.span * 0.5;
      const ly = Math.sin(theta) * arch.height;
      const cosY = Math.cos(arch.yaw);
      const sinY = Math.sin(arch.yaw);
      pts.push(
        new THREE.Vector3(
          arch.x + lx * cosY,
          arch.baseY + ly,
          arch.z - lx * sinY,
        ),
      );
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(curve, 22, arch.thickness, 9, false);
    const nonIdx = tube.index ? tube.toNonIndexed() : tube;
    if (nonIdx !== tube) tube.dispose();
    nonIdx.computeVertexNormals();
    applyVerticalGradient(nonIdx, '#a88068', '#e5ccb0', 0.75);
    parts.push(nonIdx);
  }
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return merged;
}

/**
 * Builds a single fluffy stylized cloud puff mesh for the sea of clouds InstancedMesh.
 */
function buildSeaCloudGeo(): THREE.BufferGeometry {
  const puffs: Array<[number, number, number, number, number, number]> = [
    [0, 0.25, 0, 0.72, 0.42, 0.68],
    [-0.52, 0.05, 0.14, 0.56, 0.34, 0.52],
    [0.54, 0.04, -0.1, 0.54, 0.32, 0.5],
    [0.08, 0.36, -0.22, 0.48, 0.34, 0.44],
    [-0.22, 0.12, -0.38, 0.44, 0.28, 0.42],
  ];
  const parts: THREE.BufferGeometry[] = [];
  for (const [px, py, pz, sx, sy, sz] of puffs) {
    const g = new THREE.SphereGeometry(1, 10, 8);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i);
      if (y < -0.1) y = -0.1 + (y + 0.1) * 0.3;
      pos.setXYZ(i, pos.getX(i) * sx + px, y * sy + py, pos.getZ(i) * sz + pz);
    }
    g.computeVertexNormals();
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return applyVerticalGradient(merged, '#e6cdb9', '#fffaf0', 0.65);
}

/**
 * Builds stylized rounded tree canopy for floating islands (matching city trees!).
 */
function buildCanopyGeo(): THREE.BufferGeometry {
  const blobs: Array<[number, number, number, number]> = [
    [0, 0.55, 0, 0.95],
    [0.52, 0.22, 0.25, 0.65],
    [-0.48, 0.28, -0.22, 0.62],
    [0.1, 0.95, -0.1, 0.58],
  ];
  const parts: THREE.BufferGeometry[] = [];
  for (const [bx, by, bz, r] of blobs) {
    const g = new THREE.SphereGeometry(r, 10, 8);
    g.translate(bx, by, bz);
    g.computeVertexNormals();
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return applyVerticalGradient(merged, '#859c6c', '#c6d69d', 0.8);
}

export function FlightTestZone() {
  const thermalMotesRef = useRef<THREE.InstancedMesh>(null);
  const thermalRingsRef = useRef<THREE.InstancedMesh>(null);
  const cloudSeaRef = useRef<THREE.InstancedMesh>(null);
  const beaconRef = useRef<THREE.Mesh>(null);
  const windsockRef = useRef<THREE.Mesh>(null);
  const timeRef = useRef(0);

  // Merge all 10 floating islands + 3 natural rock arches cleanly (~3 draw calls total!)
  const { rocksGeo, capsGeo, archesGeo, cloudPuffGeo, canopyGeo, trunkGeo, rockPropGeo, ringGeo, ringGlowGeo } =
    useMemo(() => {
      const rockParts: THREE.BufferGeometry[] = [];
      const capParts: THREE.BufferGeometry[] = [];
      FLOATING_ISLANDS.forEach((isl, idx) => {
        const { rock, cap } = buildIslandGeometries(isl, idx + 1);
        rockParts.push(rock);
        capParts.push(cap);
      });
      const rocks = mergeGeometries(rockParts, false)!;
      const caps = mergeGeometries(capParts, false)!;
      for (const p of rockParts) p.dispose();
      for (const p of capParts) p.dispose();

      const trunk = new THREE.CylinderGeometry(0.16, 0.26, 2.2, 8);
      trunk.translate(0, 1.1, 0);
      applyVerticalGradient(trunk, '#765745', '#9d7962', 0.8);

      const boulder = new THREE.DodecahedronGeometry(1.0, 1);
      applyVerticalGradient(boulder, '#a68d7b', '#dfd1c0', 0.7);

      return {
        rocksGeo: rocks,
        capsGeo: caps,
        archesGeo: buildArchesGeometry(),
        cloudPuffGeo: buildSeaCloudGeo(),
        canopyGeo: buildCanopyGeo(),
        trunkGeo: trunk,
        rockPropGeo: boulder,
        ringGeo: new THREE.TorusGeometry(4.8, 0.34, 12, 32),
        ringGlowGeo: new THREE.TorusGeometry(4.42, 0.11, 8, 32),
      };
    }, []);

  // Deterministic trees & boulders on island rims (leaving central landing/takeoff paths clear!)
  const { treeSpecs, boulderSpecs, seaClouds, thermalParticles } = useMemo(() => {
    const trees: Array<{ x: number; y: number; z: number; s: number; rot: number; tint: string }> = [];
    const boulders: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number }> = [];
    const tints = ['#b7cc94', '#a7bf87', '#c5d49f', '#9cb482'];

    FLOATING_ISLANDS.forEach((isl, idx) => {
      for (let t = 0; t < isl.treeCount; t++) {
        const seed = idx * 31 + t * 17 + 5;
        // Keep northern launch runway (-Z on start island) and delivery doorway 100% open!
        let angle = pseudoRand(seed) * Math.PI * 2;
        if (isl.kind === 'start') {
          // Place start-island trees exclusively along East, West, and South flanks (sin(angle) >= 0.08)
          const startAngles = [0.12, 0.38, 0.66, 0.92];
          angle = startAngles[t % startAngles.length] * Math.PI;
        } else if (isl.kind === 'spire_pad') {
          // Frame behind and beside the delivery shack cleanly
          const padAngles = [0.22, 0.78, -0.18];
          angle = padAngles[t % padAngles.length] * Math.PI;
        }
        const distFrac = 0.72 + pseudoRand(seed + 2) * 0.14;
        trees.push({
          x: isl.x + Math.cos(angle) * isl.radiusX * distFrac,
          y: isl.topY,
          z: isl.z + Math.sin(angle) * isl.radiusZ * distFrac,
          s: 0.9 + pseudoRand(seed + 3) * 0.45,
          rot: pseudoRand(seed + 4) * Math.PI * 2,
          tint: tints[(idx + t) % tints.length],
        });
      }

      // 2-3 rounded scenic boulders near each island rim (keeping launch deck clear)
      for (let b = 0; b < 3; b++) {
        const seed = idx * 53 + b * 23 + 9;
        let angle = pseudoRand(seed) * Math.PI * 2;
        if (isl.kind === 'start') {
          angle = (0.15 + (b / 3) * 0.7) * Math.PI;
        }
        const distFrac = 0.74 + pseudoRand(seed + 1) * 0.14;
        boulders.push({
          x: isl.x + Math.cos(angle) * isl.radiusX * distFrac,
          y: isl.topY + 0.15,
          z: isl.z + Math.sin(angle) * isl.radiusZ * distFrac,
          sx: 0.8 + pseudoRand(seed + 2) * 0.8,
          sy: 0.55 + pseudoRand(seed + 3) * 0.48,
          sz: 0.75 + pseudoRand(seed + 4) * 0.78,
          rot: pseudoRand(seed + 5) * Math.PI,
        });
      }
    });

    // Sweeping sunlit sea of clouds below the archipelago (56 large billowing cumulus banks)
    const clouds: SeaCloudSpec[] = [];
    for (let i = 0; i < 56; i++) {
      const ring = Math.floor(i / 14);
      const ang = ((i % 14) / 14) * Math.PI * 2 + ring * 0.42 + pseudoRand(i * 7) * 0.25;
      const dist = 24 + ring * 44 + pseudoRand(i * 11 + 3) * 24;
      clouds.push({
        x: Math.cos(ang) * dist,
        y: CLOUD_SEA_Y - 1.5 + (pseudoRand(i * 13) - 0.35) * 4.2,
        z: -55 + Math.sin(ang) * dist,
        sx: 15 + pseudoRand(i * 17) * 14,
        sy: 4.5 + pseudoRand(i * 19) * 3.8,
        sz: 12 + pseudoRand(i * 23) * 11,
        rotY: pseudoRand(i * 29) * Math.PI * 2,
        drift: 0.45 + pseudoRand(i * 31) * 0.55,
      });
    }

    // 18 rising shimmering particles per warm thermal column (108 total in 1 InstancedMesh!)
    const particles: ThermalParticle[] = [];
    FLIGHT_THERMALS.forEach((_th, thIdx) => {
      for (let p = 0; p < 18; p++) {
        const seed = thIdx * 97 + p * 19;
        particles.push({
          thermalIdx: thIdx,
          angle: (p / 18) * Math.PI * 2 + pseudoRand(seed) * 0.5,
          radiusFrac: 0.22 + pseudoRand(seed + 1) * 0.68,
          phase: pseudoRand(seed + 2),
          speed: 0.14 + pseudoRand(seed + 3) * 0.08,
          scale: 0.55 + pseudoRand(seed + 4) * 0.65,
        });
      }
    });

    return { treeSpecs: trees, boulderSpecs: boulders, seaClouds: clouds, thermalParticles: particles };
  }, []);

  // Materials (consistent soft matte PBR matching the city palette!)
  const materials = useMemo(() => {
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.01,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.01,
    });
    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.01,
    });
    const cloudMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      vertexColors: true,
      fog: true,
    });
    const cloudFloorMat = new THREE.MeshBasicMaterial({
      color: '#f2dfd0',
      fog: true,
    });
    const thermalMoteMat = new THREE.MeshBasicMaterial({
      color: '#ffe3a3',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const thermalRingMat = new THREE.MeshBasicMaterial({
      color: '#ffe5b0',
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ringStoneMat = new THREE.MeshStandardMaterial({
      color: '#efe2ce',
      roughness: 0.72,
      metalness: 0.05,
    });
    const ringGoldMat = new THREE.MeshStandardMaterial({
      color: '#ffe4a8',
      emissive: '#ffae54',
      emissiveIntensity: 1.35,
      roughness: 0.35,
    });
    const padPaintMat = new THREE.MeshStandardMaterial({
      color: VISUAL_PALETTE.uiCoral,
      roughness: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const padInnerMat = new THREE.MeshStandardMaterial({
      color: '#fdf7ec',
      roughness: 0.8,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const shackWallMat = new THREE.MeshStandardMaterial({
      color: '#f5ede0',
      roughness: 0.82,
    });
    const shackRoofMat = new THREE.MeshStandardMaterial({
      color: '#d96e52',
      roughness: 0.76,
    });
    const doorGlowMat = new THREE.MeshStandardMaterial({
      color: '#ffe8ba',
      emissive: '#ffaa4a',
      emissiveIntensity: 1.45,
      roughness: 0.3,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: '#a37b5c',
      roughness: 0.86,
    });

    return {
      rockMat,
      capMat,
      canopyMat,
      trunkMat,
      cloudMat,
      cloudFloorMat,
      thermalMoteMat,
      thermalRingMat,
      ringStoneMat,
      ringGoldMat,
      padPaintMat,
      padInnerMat,
      shackWallMat,
      shackRoofMat,
      doorGlowMat,
      woodMat,
    };
  }, []);

  // Extra reusable geometries for thermals & landing shack
  const extraGeos = useMemo(() => {
    const mote = new THREE.CapsuleGeometry(0.065, 1.35, 3, 5);
    const shimmerRing = new THREE.TorusGeometry(1.0, 0.04, 5, 22);
    shimmerRing.rotateX(Math.PI * 0.5);
    const shackBody = new RoundedBoxGeometry(4.8, 3.6, 4.0, 3, 0.24);
    const shackRoof = new RoundedBoxGeometry(5.5, 0.55, 4.7, 3, 0.16);
    const doorFrame = new RoundedBoxGeometry(1.75, 2.55, 0.25, 2, 0.06);
    const launchDeck = new RoundedBoxGeometry(3.8, 0.26, 6.2, 2, 0.08);
    return { mote, shimmerRing, shackBody, shackRoof, doorFrame, launchDeck };
  }, []);

  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const canopyRef = useRef<THREE.InstancedMesh>(null);
  const boulderRef = useRef<THREE.InstancedMesh>(null);
  const skyRingsRef = useRef<THREE.InstancedMesh>(null);
  const skyRingsGlowRef = useRef<THREE.InstancedMesh>(null);

  // Populate static instanced meshes once on mount & dispose all GPU resources cleanly on unmount
  useEffect(() => {
    if (trunkRef.current && canopyRef.current) {
      treeSpecs.forEach((t, i) => {
        _dummy.position.set(t.x, t.y - 0.08, t.z);
        _dummy.rotation.set(0, t.rot, 0);
        _dummy.scale.setScalar(t.s);
        _dummy.updateMatrix();
        trunkRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(t.x, t.y + 1.95 * t.s, t.z);
        _dummy.rotation.set(0, t.rot, 0);
        _dummy.scale.setScalar(t.s * 1.15);
        _dummy.updateMatrix();
        canopyRef.current!.setMatrixAt(i, _dummy.matrix);
        canopyRef.current!.setColorAt(i, _color.set(t.tint));
      });
      trunkRef.current.instanceMatrix.needsUpdate = true;
      canopyRef.current.instanceMatrix.needsUpdate = true;
      if (canopyRef.current.instanceColor) canopyRef.current.instanceColor.needsUpdate = true;
    }

    if (boulderRef.current) {
      boulderSpecs.forEach((b, i) => {
        _dummy.position.set(b.x, b.y, b.z);
        _dummy.rotation.set(0, b.rot, 0);
        _dummy.scale.set(b.sx, b.sy, b.sz);
        _dummy.updateMatrix();
        boulderRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      boulderRef.current.instanceMatrix.needsUpdate = true;
    }

    if (skyRingsRef.current && skyRingsGlowRef.current) {
      FLIGHT_RINGS.forEach((r, i) => {
        const sc = r.radius / 4.8;
        _dummy.position.set(r.x, r.y, r.z);
        _dummy.rotation.set(0, r.yaw, 0);
        _dummy.scale.setScalar(sc);
        _dummy.updateMatrix();
        skyRingsRef.current!.setMatrixAt(i, _dummy.matrix);
        skyRingsGlowRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      skyRingsRef.current.instanceMatrix.needsUpdate = true;
      skyRingsGlowRef.current.instanceMatrix.needsUpdate = true;
    }

    return () => {
      rocksGeo.dispose();
      capsGeo.dispose();
      archesGeo.dispose();
      cloudPuffGeo.dispose();
      canopyGeo.dispose();
      trunkGeo.dispose();
      rockPropGeo.dispose();
      ringGeo.dispose();
      ringGlowGeo.dispose();
      Object.values(extraGeos).forEach((g) => g.dispose());
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [
    treeSpecs,
    boulderSpecs,
    rocksGeo,
    capsGeo,
    archesGeo,
    cloudPuffGeo,
    canopyGeo,
    trunkGeo,
    rockPropGeo,
    ringGeo,
    ringGlowGeo,
    extraGeos,
    materials,
  ]);

  // Animate rising warm thermal particles, slowly drifting cloud sea, and delivery beacon (zero allocations!)
  useFrame((_state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    timeRef.current += dt;
    const t = timeRef.current;

    // 1. Shimmering spiral rising thermal motes
    const motes = thermalMotesRef.current;
    if (motes) {
      for (let i = 0; i < thermalParticles.length; i++) {
        const p = thermalParticles[i];
        const th = FLIGHT_THERMALS[p.thermalIdx];
        const cycle = (p.phase + t * p.speed) % 1;
        const height = th.topY - th.baseY;
        const y = th.baseY + cycle * height;
        const spin = p.angle + cycle * 4.5 + t * 0.45;
        const r = th.radius * p.radiusFrac * (0.88 + 0.16 * Math.sin(cycle * Math.PI));
        // Smooth fade-in at base & fade-out at top via scale
        const env = Math.sin(cycle * Math.PI);

        _dummy.position.set(th.x + Math.cos(spin) * r, y, th.z + Math.sin(spin) * r);
        _dummy.rotation.set(0, -spin, 0.08);
        _dummy.scale.set(p.scale * env, p.scale * (0.8 + env * 0.9), p.scale * env);
        _dummy.updateMatrix();
        motes.setMatrixAt(i, _dummy.matrix);
      }
      motes.instanceMatrix.needsUpdate = true;
    }

    // 2. Soft rising updraft rings (3 per thermal column = 18 total)
    const rings = thermalRingsRef.current;
    if (rings) {
      let idx = 0;
      for (let ti = 0; ti < FLIGHT_THERMALS.length; ti++) {
        const th = FLIGHT_THERMALS[ti];
        const span = th.topY - th.baseY;
        for (let k = 0; k < 3; k++) {
          const cycle = (k / 3 + t * 0.11 + ti * 0.19) % 1;
          const env = Math.sin(cycle * Math.PI);
          const rad = th.radius * (0.42 + 0.34 * env);
          _dummy.position.set(th.x, th.baseY + cycle * span, th.z);
          _dummy.rotation.set(0, t * 0.4 + k, 0);
          _dummy.scale.set(rad, 1, rad);
          _dummy.updateMatrix();
          rings.setMatrixAt(idx++, _dummy.matrix);
        }
      }
      rings.instanceMatrix.needsUpdate = true;
    }

    // 3. Lazy sunlit sea of clouds drifting below
    const cloudMesh = cloudSeaRef.current;
    if (cloudMesh) {
      for (let i = 0; i < seaClouds.length; i++) {
        const c = seaClouds[i];
        const driftX = ((c.x + t * c.drift + 220) % 440) - 220;
        const bobY = c.y + Math.sin(t * 0.45 + i * 0.7) * 0.45;
        _dummy.position.set(driftX, bobY, c.z);
        _dummy.rotation.set(0, c.rotY, 0);
        _dummy.scale.set(c.sx, c.sy, c.sz);
        _dummy.updateMatrix();
        cloudMesh.setMatrixAt(i, _dummy.matrix);
      }
      cloudMesh.instanceMatrix.needsUpdate = true;
    }

    // 4. Gentle delivery beacon & cliff windsock sway
    if (beaconRef.current) {
      const pulse = 1 + 0.08 * Math.sin(t * 3.1);
      beaconRef.current.scale.set(pulse, 1, pulse);
    }
    if (windsockRef.current) {
      windsockRef.current.rotation.y = Math.sin(t * 2.4) * 0.14;
      windsockRef.current.rotation.z = Math.PI * 0.5 + Math.sin(t * 4.2) * 0.08;
    }
  });

  return (
    <group name="FlightTestZone">
      {/* Batched sculpted floating rock islands + bevelled grass/stone caps + natural cliff arches (3 draw calls) */}
      <mesh geometry={rocksGeo} material={materials.rockMat} castShadow receiveShadow />
      <mesh geometry={capsGeo} material={materials.capMat} castShadow receiveShadow />
      <mesh geometry={archesGeo} material={materials.rockMat} castShadow receiveShadow />

      {/* Instanced island trees & boulders (3 draw calls) */}
      <instancedMesh
        ref={trunkRef}
        args={[trunkGeo, materials.trunkMat, treeSpecs.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={canopyRef}
        args={[canopyGeo, materials.canopyMat, treeSpecs.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={boulderRef}
        args={[rockPropGeo, materials.rockMat, boulderSpecs.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />

      {/* Suspended sky rings to fly through (2 draw calls) */}
      <instancedMesh
        ref={skyRingsRef}
        args={[ringGeo, materials.ringStoneMat, FLIGHT_RINGS.length]}
        castShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={skyRingsGlowRef}
        args={[ringGlowGeo, materials.ringGoldMat, FLIGHT_RINGS.length]}
        frustumCulled={false}
      />

      {/* Sea of Clouds below the floating archipelago (2 draw calls) */}
      <mesh
        position={[0, CLOUD_SEA_Y - 2.6, -55]}
        rotation={[-Math.PI * 0.5, 0, 0]}
        material={materials.cloudFloorMat}
        receiveShadow={false}
      >
        <circleGeometry args={[320, 40]} />
      </mesh>
      <instancedMesh
        ref={cloudSeaRef}
        args={[cloudPuffGeo, materials.cloudMat, seaClouds.length]}
        frustumCulled={false}
      />

      {/* Rising warm air columns: shimmering spiral motes + faint rising updraft rings (2 draw calls) */}
      <instancedMesh
        ref={thermalMotesRef}
        args={[extraGeos.mote, materials.thermalMoteMat, thermalParticles.length]}
        frustumCulled={false}
        renderOrder={4}
      />
      <instancedMesh
        ref={thermalRingsRef}
        args={[extraGeos.shimmerRing, materials.thermalRingMat, FLIGHT_THERMALS.length * 3]}
        frustumCulled={false}
        renderOrder={3}
      />

      {/* Low Start Island Wooden Cliff Launch Deck & Windsock pointing straight down the flight corridor */}
      <group position={[FLIGHT_SPAWN.x, FLIGHT_SPAWN.y, FLIGHT_SPAWN.z - 12.5]}>
        <mesh geometry={extraGeos.launchDeck} material={materials.woodMat} position={[0, 0.04, 0]} receiveShadow />
        {/* Warm windsock mast on edge of cliff */}
        <mesh position={[2.2, 1.5, -2.1]} material={materials.woodMat} castShadow>
          <cylinderGeometry args={[0.07, 0.09, 3.0, 8]} />
        </mesh>
        <mesh
          ref={windsockRef}
          position={[2.2, 2.75, -2.9]}
          rotation={[0, 0, Math.PI * 0.5]}
          material={materials.shackRoofMat}
        >
          <coneGeometry args={[0.32, 1.65, 10, 1, true]} />
        </mesh>
      </group>

      {/* High Island Landing Pad + Delivery Door ("Trạm gió đỉnh tháp") */}
      <group position={[FLIGHT_LANDING_PAD.x, FLIGHT_LANDING_PAD.y, FLIGHT_LANDING_PAD.z]}>
        {/* Painted coral outer ring & ivory center circle (lifted cleanly above topY to avoid z-fighting) */}
        <mesh position={[0, 0.035, 0.5]} rotation={[-Math.PI * 0.5, 0, 0]} material={materials.padPaintMat}>
          <ringGeometry args={[3.4, 4.4, 36]} />
        </mesh>
        <mesh position={[0, 0.038, 0.5]} rotation={[-Math.PI * 0.5, 0, 0]} material={materials.padInnerMat}>
          <circleGeometry args={[3.35, 36]} />
        </mesh>
        {/* Pulsing soft landing beacon ring */}
        <mesh
          ref={beaconRef}
          position={[0, 0.14, 0.5]}
          rotation={[-Math.PI * 0.5, 0, 0]}
          material={materials.ringGoldMat}
        >
          <ringGeometry args={[4.45, 4.75, 36]} />
        </mesh>

        {/* Rounded Diliveri Sky-Station Delivery Door at the back edge of the High Landing Pad */}
        <group position={[0, 0, -6.8]}>
          <mesh geometry={extraGeos.shackBody} material={materials.shackWallMat} position={[0, 1.8, 0]} castShadow receiveShadow />
          <mesh geometry={extraGeos.shackRoof} material={materials.shackRoofMat} position={[0, 3.82, 0]} castShadow receiveShadow />
          {/* Warm lit delivery doorway */}
          <mesh geometry={extraGeos.doorFrame} material={materials.doorGlowMat} position={[0, 1.3, 1.98]} />
          {/* Small wooden porch step */}
          <mesh position={[0, 0.12, 2.45]} material={materials.woodMat} receiveShadow>
            <boxGeometry args={[2.6, 0.24, 0.9]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
