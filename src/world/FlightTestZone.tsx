import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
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
import { createAlpineRockTexture, createWoodPlankTexture } from './materials';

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

interface PollenMote {
  x: number;
  y: number;
  z: number;
  ampX: number;
  ampY: number;
  speed: number;
  phase: number;
  scale: number;
}

function pseudoRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function normalizeForMerge(raw: THREE.BufferGeometry, keepColor: boolean): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (!g.getAttribute('uv')) {
    const count = g.getAttribute('position').count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (!keepColor && g.getAttribute('color')) g.deleteAttribute('color');
  raw.dispose();
  return g;
}

function mergeNormalized(parts: THREE.BufferGeometry[], keepColor: boolean): THREE.BufferGeometry {
  if (parts.length === 0) return new THREE.BoxGeometry(0.05, 0.05, 0.05);
  const norm = parts.map((p) => normalizeForMerge(p, keepColor));
  const merged = mergeGeometries(norm, false)!;
  for (const g of norm) g.dispose();
  return merged;
}

/**
 * Builds sculpted tapered floating-rock geometry + softly bevelled meadow/stone cap for one island.
 */
function buildIslandGeometries(isl: FloatingIslandSpec, seedIdx: number): {
  rock: THREE.BufferGeometry;
  cap: THREE.BufferGeometry;
} {
  const radSegs = 16;
  const heightSegs = 7;
  const rockGeo = new THREE.CylinderGeometry(1.0, 0.16, isl.depth, radSegs, heightSegs, false);
  const pos = rockGeo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const t = (vy + isl.depth * 0.5) / isl.depth;
    const ang = Math.atan2(vz, vx);

    const ridge =
      1.0 +
      0.08 * Math.sin(ang * 3 + seedIdx * 1.7) * (1 - t * 0.55) +
      0.055 * Math.cos(ang * 5 - t * 4.2 + seedIdx) * (0.25 + 0.75 * (1 - t));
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

  const capGeo = new THREE.CylinderGeometry(0.99, 1.03, 0.95, 20, 2, false);
  const cPos = capGeo.getAttribute('position');
  for (let i = 0; i < cPos.count; i++) {
    const vx = cPos.getX(i);
    const vy = cPos.getY(i);
    const vz = cPos.getZ(i);
    const ang = Math.atan2(vz, vx);
    const edgeWobble = isl.kind === 'spire_pad' ? 1.0 : 1.0 + 0.03 * Math.sin(ang * 4 + seedIdx);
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
        new THREE.Vector3(arch.x + lx * cosY, arch.baseY + ly, arch.z - lx * sinY),
      );
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(curve, 22, arch.thickness, 9, false);
    const nonIdx = tube.index ? tube.toNonIndexed() : tube;
    if (nonIdx !== tube) tube.dispose();
    nonIdx.computeVertexNormals();
    applyVerticalGradient(nonIdx, '#a88068', '#e5ccb0', 0.75);
    parts.push(nonIdx);

    // Carved ancient keystone crown & twin stone plinth bases anchoring each arch
    const keystone = new RoundedBoxGeometry(arch.thickness * 2.5, arch.thickness * 2.6, arch.thickness * 2.4, 1, 0.22);
    keystone.rotateY(arch.yaw);
    keystone.translate(arch.x, arch.baseY + arch.height + arch.thickness * 0.25, arch.z);
    const ksNorm = normalizeForMerge(keystone, false);
    applyVerticalGradient(ksNorm, '#c9ab8e', '#f2e5d2', 0.75);
    parts.push(ksNorm);
  }
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return merged;
}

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

/** Soft stylized rounded meadow grass cushion (3 clustered low rounded fronds, zero sharp pyramid spikes!) */
function buildGrassTuftGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const puffs: Array<[number, number, number, number, number, number]> = [
    [0, 0.12, 0, 0.34, 0.16, 0.32],
    [0.2, 0.1, 0.14, 0.24, 0.14, 0.24],
    [-0.18, 0.09, -0.12, 0.26, 0.13, 0.22],
  ];
  for (const [px, py, pz, sx, sy, sz] of puffs) {
    const g = new THREE.SphereGeometry(1, 7, 6);
    g.scale(sx, sy, sz);
    g.translate(px, py, pz);
    parts.push(g);
  }
  const merged = mergeNormalized(parts, false);
  return applyVerticalGradient(merged, '#76915e', '#bdd08e', 0.85);
}

/** Delicate 5-petal radial wildflower cluster sitting low atop meadow cushions (no raw faceted dodecahedrons!) */
function buildWildflowerClusterGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let p = 0; p < 5; p++) {
    const ang = (p / 5) * Math.PI * 2;
    const petal = new THREE.SphereGeometry(0.11, 6, 5);
    petal.scale(1.25, 0.42, 0.85);
    petal.rotateY(ang);
    petal.translate(Math.cos(ang) * 0.12, 0.04, Math.sin(ang) * 0.12);
    parts.push(petal);
  }
  const center = new THREE.SphereGeometry(0.085, 6, 5);
  center.scale(1, 0.65, 1);
  center.translate(0, 0.065, 0);
  parts.push(center);
  return mergeNormalized(parts, false);
}

/**
 * Max-detail floating sky-island flight sanctuary ("Bãi thử bay") with textured rock undersides,
 * sandstone stepping stones, timber cliff launch deck with sky-lanterns & pennants, meadow grass
 * tufts & wildflowers, outer island stone lantern shrines, storybook gabled Sky-Station delivery
 * cottage with rotating weathervane, sea of clouds, thermals, and drifting golden sky-pollen motes.
 */
export function FlightTestZone() {
  const { gl } = useThree();
  const thermalMotesRef = useRef<THREE.InstancedMesh>(null);
  const thermalRingsRef = useRef<THREE.InstancedMesh>(null);
  const cloudSeaRef = useRef<THREE.InstancedMesh>(null);
  const pollenRef = useRef<THREE.InstancedMesh>(null);
  const beaconRef = useRef<THREE.Mesh>(null);
  const windsockRef = useRef<THREE.Mesh>(null);
  const pennantLeftRef = useRef<THREE.Mesh>(null);
  const pennantRightRef = useRef<THREE.Mesh>(null);
  const weathervaneRef = useRef<THREE.Group>(null);
  const timeRef = useRef(0);

  const textures = useMemo(() => {
    const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
    const rockTex = createAlpineRockTexture(3, 2);
    const woodTex = createWoodPlankTexture(2, 3);
    rockTex.anisotropy = aniso;
    woodTex.anisotropy = aniso;
    return { rockTex, woodTex };
  }, [gl]);

  // Core floating island meshes + outer stone shrines + stepping stones
  const {
    rocksGeo,
    capsGeo,
    archesGeo,
    cloudPuffGeo,
    canopyGeo,
    trunkGeo,
    rockPropGeo,
    grassTuftGeo,
    flowerGeo,
    ringGeo,
    ringGlowGeo,
    shrineStoneGeo,
    shrineGlowGeo,
    steppingStonesGeo,
  } = useMemo(() => {
    const rockParts: THREE.BufferGeometry[] = [];
    const capParts: THREE.BufferGeometry[] = [];
    FLOATING_ISLANDS.forEach((isl, idx) => {
      const { rock, cap } = buildIslandGeometries(isl, idx + 1);
      rockParts.push(rock);
      capParts.push(cap);
      // Floating detached rock shards orbiting softly below each island underside for a magical sky-archipelago silhouette
      for (let sh = 0; sh < 3; sh++) {
        const ang = idx * 2.1 + sh * 2.09;
        const rad = Math.max(isl.radiusX, isl.radiusZ) * (0.48 + sh * 0.18);
        const shard = new THREE.DodecahedronGeometry(0.55 + (sh % 2) * 0.38, 1);
        shard.scale(1.1, 1.45, 0.95);
        shard.translate(
          isl.x + Math.cos(ang) * rad,
          isl.topY - isl.depth * (0.58 + sh * 0.16) - 1.2,
          isl.z + Math.sin(ang) * rad,
        );
        applyVerticalGradient(shard, '#9c755e', '#dcc0a4', 0.75);
        rockParts.push(shard);
      }
    });
    const rocks = mergeNormalized(rockParts, true);
    const caps = mergeNormalized(capParts, true);

    const trunk = new THREE.CylinderGeometry(0.16, 0.26, 2.2, 8);
    trunk.translate(0, 1.1, 0);
    applyVerticalGradient(trunk, '#765745', '#9d7962', 0.8);

    const boulder = new THREE.DodecahedronGeometry(1.0, 1);
    applyVerticalGradient(boulder, '#a68d7b', '#dfd1c0', 0.7);

    // Outer island ancient sandstone monolith shrines + Start Island sanctuary columns, broken pillars & glowing stone braziers
    const shrineStoneParts: THREE.BufferGeometry[] = [];
    const shrineGlowParts: THREE.BufferGeometry[] = [];
    const shrineIds = new Set(['west_terrace', 'east_cliff', 'west_high_shelf']);
    for (const isl of FLOATING_ISLANDS) {
      if (!shrineIds.has(isl.id)) continue;
      const sx = isl.x;
      const sy = isl.topY;
      const sz = isl.z;
      // Twin weathered sandstone monolith pillars + curved lintel stone cap
      const pL = new RoundedBoxGeometry(0.78, 3.6, 0.78, 1, 0.12);
      pL.translate(sx - 1.75, sy + 1.8, sz);
      shrineStoneParts.push(pL);
      const pR = new RoundedBoxGeometry(0.78, 3.6, 0.78, 1, 0.12);
      pR.translate(sx + 1.75, sy + 1.8, sz);
      shrineStoneParts.push(pR);
      const lintel = new RoundedBoxGeometry(4.8, 0.56, 1.02, 1, 0.12);
      lintel.translate(sx, sy + 3.72, sz);
      shrineStoneParts.push(lintel);
      const topBar = new RoundedBoxGeometry(5.3, 0.34, 1.22, 1, 0.08);
      topBar.translate(sx, sy + 4.18, sz);
      shrineStoneParts.push(topBar);
      // Stone lantern pedestal & warm amber glowing lantern hanging beneath arch
      const ped = new THREE.CylinderGeometry(0.42, 0.52, 0.32, 8);
      ped.translate(sx, sy + 0.16, sz);
      shrineStoneParts.push(ped);
      const orb = new THREE.SphereGeometry(0.28, 10, 8);
      orb.translate(sx, sy + 2.95, sz);
      shrineGlowParts.push(orb);
    }

    // Ancient weathered fluted stone sanctuary columns & carved stone braziers on Start Island (clear of runway!)
    const startColSpecs: Array<[number, number, number]> = [
      [-6.8, 4.2, 3.8],
      [-5.6, 6.8, 2.3],
      [6.8, 3.6, 3.4],
      [5.8, 6.4, 1.9],
      [-7.4, -2.5, 2.8],
      [7.4, -2.0, 3.1],
    ];
    for (const [cx, cz, ch] of startColSpecs) {
      const sy = FLIGHT_SPAWN.y;
      const plinth = new RoundedBoxGeometry(1.15, 0.36, 1.15, 1, 0.08);
      plinth.translate(cx, sy + 0.18, cz);
      shrineStoneParts.push(plinth);
      const shaft = new THREE.CylinderGeometry(0.36, 0.42, ch, 8);
      shaft.translate(cx, sy + 0.36 + ch * 0.5, cz);
      shrineStoneParts.push(shaft);
      if (ch > 2.9) {
        const cap = new RoundedBoxGeometry(1.06, 0.3, 1.06, 1, 0.08);
        cap.translate(cx, sy + 0.44 + ch, cz);
        shrineStoneParts.push(cap);
      }
    }
    // Glowing carved stone fire braziers lining the stepping-stone sanctuary path to the cliff launch deck
    for (const [bx, bz] of [
      [-2.35, 5.2],
      [2.35, 5.2],
      [-2.35, 1.1],
      [2.35, 1.1],
    ]) {
      const sy = FLIGHT_SPAWN.y;
      const stand = new THREE.CylinderGeometry(0.24, 0.34, 0.85, 8);
      stand.translate(bx, sy + 0.42, bz);
      shrineStoneParts.push(stand);
      const bowl = new THREE.CylinderGeometry(0.46, 0.24, 0.34, 8);
      bowl.translate(bx, sy + 0.96, bz);
      shrineStoneParts.push(bowl);
      const ember = new THREE.SphereGeometry(0.24, 8, 8);
      ember.scale(1.1, 0.72, 1.1);
      ember.translate(bx, sy + 1.18, bz);
      shrineGlowParts.push(ember);
    }
    // Carved stone resting bench beside the launch pier approach
    const benchSeat = new RoundedBoxGeometry(2.1, 0.2, 0.68, 1, 0.05);
    benchSeat.rotateY(0.32);
    benchSeat.translate(-4.2, FLIGHT_SPAWN.y + 0.52, -0.4);
    shrineStoneParts.push(benchSeat);
    for (const legOff of [-0.72, 0.72]) {
      const leg = new RoundedBoxGeometry(0.24, 0.48, 0.56, 1, 0.04);
      leg.rotateY(0.32);
      leg.translate(-4.2 + Math.cos(0.32) * legOff, FLIGHT_SPAWN.y + 0.24, -0.4 - Math.sin(0.32) * legOff);
      shrineStoneParts.push(leg);
    }

    // Warm sandstone stepping stones leading from FLIGHT_SPAWN (0,14,8) onto Launch Deck (z=-4.5)
    const stepParts: THREE.BufferGeometry[] = [];
    const stonePts: Array<[number, number, number, number]> = [
      [0.0, 7.6, 1.25, 0.92],
      [-0.35, 5.7, 1.15, 0.85],
      [0.25, 3.9, 1.28, 0.9],
      [-0.22, 2.0, 1.12, 0.86],
      [0.18, 0.25, 1.22, 0.88],
      [-0.1, -1.25, 1.32, 0.92],
    ];
    for (const [sx, sz, rx, rz] of stonePts) {
      const st = new THREE.CylinderGeometry(1, 1.06, 0.16, 9);
      st.scale(rx, 1, rz);
      st.translate(sx, FLIGHT_SPAWN.y + 0.05, sz);
      stepParts.push(st);
    }

    return {
      rocksGeo: rocks,
      capsGeo: caps,
      archesGeo: buildArchesGeometry(),
      cloudPuffGeo: buildSeaCloudGeo(),
      canopyGeo: buildCanopyGeo(),
      trunkGeo: trunk,
      rockPropGeo: boulder,
      grassTuftGeo: buildGrassTuftGeo(),
      flowerGeo: buildWildflowerClusterGeo(),
      ringGeo: new THREE.TorusGeometry(4.8, 0.34, 12, 32),
      ringGlowGeo: new THREE.TorusGeometry(4.42, 0.11, 8, 32),
      shrineStoneGeo: mergeNormalized(shrineStoneParts, false),
      shrineGlowGeo: mergeNormalized(shrineGlowParts, false),
      steppingStonesGeo: mergeNormalized(stepParts, false),
    };
  }, []);

  // Deterministic trees, boulders, grass tufts, wildflowers, clouds, thermals, and sky-pollen motes
  const {
    treeSpecs,
    boulderSpecs,
    grassSpecs,
    flowerSpecs,
    seaClouds,
    thermalParticles,
    pollenMotes,
  } = useMemo(() => {
    const trees: Array<{ x: number; y: number; z: number; s: number; rot: number; tint: string }> = [];
    const boulders: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number }> = [];
    const grass: Array<{ x: number; y: number; z: number; s: number; rot: number }> = [];
    const flowers: Array<{ x: number; y: number; z: number; s: number; color: string }> = [];
    const tints = ['#b7cc94', '#a7bf87', '#c5d49f', '#9cb482'];
    const flowerColors = ['#f07862', '#f7cb64', '#fff5dc', '#a9c5e0', '#e88aa0'];

    FLOATING_ISLANDS.forEach((isl, idx) => {
      for (let t = 0; t < isl.treeCount; t++) {
        const seed = idx * 31 + t * 17 + 5;
        let angle = pseudoRand(seed) * Math.PI * 2;
        if (isl.kind === 'start') {
          const startAngles = [0.12, 0.38, 0.66, 0.92];
          angle = startAngles[t % startAngles.length] * Math.PI;
        } else if (isl.kind === 'spire_pad') {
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

      // Grass tufts & wildflowers across every grassy island (skip paved high landing pad)
      if (isl.kind !== 'spire_pad') {
        const tuftCount = isl.kind === 'start' ? 24 : 13;
        for (let g = 0; g < tuftCount; g++) {
          const seed = idx * 89 + g * 13 + 3;
          const ang = pseudoRand(seed) * Math.PI * 2;
          const distFrac = 0.25 + pseudoRand(seed + 1) * 0.65;
          const gx = isl.x + Math.cos(ang) * isl.radiusX * distFrac;
          const gz = isl.z + Math.sin(ang) * isl.radiusZ * distFrac;
          // Keep central start stepping-stone corridor & launch deck tidy
          if (isl.kind === 'start' && Math.abs(gx) < 2.2 && gz < 8.5 && gz > -8.5) continue;
          grass.push({
            x: gx,
            y: isl.topY,
            z: gz,
            s: 0.8 + pseudoRand(seed + 2) * 0.65,
            rot: pseudoRand(seed + 3) * Math.PI * 2,
          });
          if (g % 2 === 0) {
            flowers.push({
              x: gx + (pseudoRand(seed + 4) - 0.5) * 0.42,
              y: isl.topY + 0.14,
              z: gz + (pseudoRand(seed + 5) - 0.5) * 0.42,
              s: 0.78 + pseudoRand(seed + 6) * 0.42,
              color: flowerColors[(idx + g) % flowerColors.length],
            });
          }
        }
      }
    });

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

    // 90 soft golden sky-pollen motes drifting through the floating archipelago
    const pollen: PollenMote[] = [];
    for (let i = 0; i < 90; i++) {
      const seed = i * 47 + 19;
      pollen.push({
        x: (pseudoRand(seed) - 0.5) * 120,
        y: 12 + pseudoRand(seed + 1) * 44,
        z: 14 - pseudoRand(seed + 2) * 150,
        ampX: 1.2 + pseudoRand(seed + 3) * 2.4,
        ampY: 0.8 + pseudoRand(seed + 4) * 1.6,
        speed: 0.35 + pseudoRand(seed + 5) * 0.45,
        phase: pseudoRand(seed + 6) * Math.PI * 2,
        scale: 0.09 + pseudoRand(seed + 7) * 0.12,
      });
    }

    return {
      treeSpecs: trees,
      boulderSpecs: boulders,
      grassSpecs: grass,
      flowerSpecs: flowers,
      seaClouds: clouds,
      thermalParticles: particles,
      pollenMotes: pollen,
    };
  }, []);

  const materials = useMemo(() => {
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.rockTex,
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.02,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.86,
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
    const grassMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.0,
    });
    const flowerMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.72,
      metalness: 0.0,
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
    const pollenMat = new THREE.MeshBasicMaterial({
      color: '#ffebb8',
      transparent: true,
      opacity: 0.52,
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
      color: '#ebe0cc',
      roughness: 0.76,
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
      roughness: 0.74,
      side: THREE.DoubleSide,
    });
    const doorGlowMat = new THREE.MeshStandardMaterial({
      color: '#ffe8ba',
      emissive: '#ffaa4a',
      emissiveIntensity: 1.5,
      roughness: 0.3,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.woodTex,
      roughness: 0.82,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d4a65a',
      roughness: 0.32,
      metalness: 0.65,
    });

    return {
      rockMat,
      capMat,
      canopyMat,
      trunkMat,
      grassMat,
      flowerMat,
      cloudMat,
      cloudFloorMat,
      thermalMoteMat,
      pollenMat,
      thermalRingMat,
      ringStoneMat,
      ringGoldMat,
      padPaintMat,
      padInnerMat,
      shackWallMat,
      shackRoofMat,
      doorGlowMat,
      woodMat,
      brassMat,
    };
  }, [textures]);

  const extraGeos = useMemo(() => {
    const mote = new THREE.CapsuleGeometry(0.065, 1.35, 3, 5);
    const pollenSphere = new THREE.SphereGeometry(1, 6, 6);
    const shimmerRing = new THREE.TorusGeometry(1.0, 0.04, 5, 22);
    shimmerRing.rotateX(Math.PI * 0.5);
    const shackBody = new RoundedBoxGeometry(5.0, 3.6, 4.4, 2, 0.22);
    const doorFrame = new RoundedBoxGeometry(1.75, 2.55, 0.25, 2, 0.06);
    const launchDeck = new RoundedBoxGeometry(4.0, 0.28, 6.6, 2, 0.08);
    // Triangular launch pennant
    const penShape = new THREE.Shape();
    penShape.moveTo(0, 0.28);
    penShape.lineTo(1.2, 0.0);
    penShape.lineTo(0, -0.24);
    penShape.closePath();
    const pennant = new THREE.ShapeGeometry(penShape);
    return { mote, pollenSphere, shimmerRing, shackBody, doorFrame, launchDeck, pennant };
  }, []);

  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const canopyRef = useRef<THREE.InstancedMesh>(null);
  const boulderRef = useRef<THREE.InstancedMesh>(null);
  const grassRef = useRef<THREE.InstancedMesh>(null);
  const flowerRef = useRef<THREE.InstancedMesh>(null);
  const skyRingsRef = useRef<THREE.InstancedMesh>(null);
  const skyRingsGlowRef = useRef<THREE.InstancedMesh>(null);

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

    if (grassRef.current) {
      grassSpecs.forEach((g, i) => {
        _dummy.position.set(g.x, g.y, g.z);
        _dummy.rotation.set(0, g.rot, 0);
        _dummy.scale.setScalar(g.s);
        _dummy.updateMatrix();
        grassRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      grassRef.current.instanceMatrix.needsUpdate = true;
    }

    if (flowerRef.current) {
      flowerSpecs.forEach((f, i) => {
        _dummy.position.set(f.x, f.y, f.z);
        _dummy.rotation.set(0, i * 0.9, 0);
        _dummy.scale.setScalar(f.s);
        _dummy.updateMatrix();
        flowerRef.current!.setMatrixAt(i, _dummy.matrix);
        flowerRef.current!.setColorAt(i, _color.set(f.color));
      });
      flowerRef.current.instanceMatrix.needsUpdate = true;
      if (flowerRef.current.instanceColor) flowerRef.current.instanceColor.needsUpdate = true;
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
      grassTuftGeo.dispose();
      flowerGeo.dispose();
      ringGeo.dispose();
      ringGlowGeo.dispose();
      shrineStoneGeo.dispose();
      shrineGlowGeo.dispose();
      steppingStonesGeo.dispose();
      Object.values(extraGeos).forEach((g) => g.dispose());
      Object.values(materials).forEach((m) => m.dispose());
      Object.values(textures).forEach((t) => t.dispose());
    };
  }, [
    treeSpecs,
    boulderSpecs,
    grassSpecs,
    flowerSpecs,
    rocksGeo,
    capsGeo,
    archesGeo,
    cloudPuffGeo,
    canopyGeo,
    trunkGeo,
    rockPropGeo,
    grassTuftGeo,
    flowerGeo,
    ringGeo,
    ringGlowGeo,
    shrineStoneGeo,
    shrineGlowGeo,
    steppingStonesGeo,
    extraGeos,
    materials,
    textures,
  ]);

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
        const env = Math.sin(cycle * Math.PI);

        _dummy.position.set(th.x + Math.cos(spin) * r, y, th.z + Math.sin(spin) * r);
        _dummy.rotation.set(0, -spin, 0.08);
        _dummy.scale.set(p.scale * env, p.scale * (0.8 + env * 0.9), p.scale * env);
        _dummy.updateMatrix();
        motes.setMatrixAt(i, _dummy.matrix);
      }
      motes.instanceMatrix.needsUpdate = true;
    }

    // 2. Soft rising updraft rings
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

    // 4. Drifting golden sky-pollen motes across the archipelago
    const pollenMesh = pollenRef.current;
    if (pollenMesh) {
      for (let i = 0; i < pollenMotes.length; i++) {
        const m = pollenMotes[i];
        _dummy.position.set(
          m.x + Math.sin(t * m.speed + m.phase) * m.ampX,
          m.y + Math.cos(t * m.speed * 0.8 + m.phase) * m.ampY,
          m.z,
        );
        _dummy.rotation.set(0, 0, 0);
        const pulse = m.scale * (0.75 + 0.25 * Math.sin(t * 2.2 + m.phase));
        _dummy.scale.setScalar(pulse);
        _dummy.updateMatrix();
        pollenMesh.setMatrixAt(i, _dummy.matrix);
      }
      pollenMesh.instanceMatrix.needsUpdate = true;
    }

    // 5. Delivery beacon, launch windsock, fluttering pennants & rotating brass weathervane
    if (beaconRef.current) {
      const pulse = 1 + 0.08 * Math.sin(t * 3.1);
      beaconRef.current.scale.set(pulse, 1, pulse);
    }
    if (windsockRef.current) {
      windsockRef.current.rotation.y = Math.sin(t * 2.4) * 0.14;
      windsockRef.current.rotation.z = Math.PI * 0.5 + Math.sin(t * 4.2) * 0.08;
    }
    if (pennantLeftRef.current) {
      pennantLeftRef.current.rotation.y = Math.PI * 0.5 + Math.sin(t * 6.5) * 0.2;
    }
    if (pennantRightRef.current) {
      pennantRightRef.current.rotation.y = Math.PI * 0.5 + Math.sin(t * 6.5 + 1.2) * 0.2;
    }
    if (weathervaneRef.current) {
      weathervaneRef.current.rotation.y = Math.sin(t * 0.7) * 0.85 + t * 0.35;
    }
  });

  return (
    <group name="FlightTestZone">
      {/* Sculpted floating rock islands, meadow caps, cliff arches, stepping stones & outer island shrines */}
      <mesh geometry={rocksGeo} material={materials.rockMat} castShadow receiveShadow />
      <mesh geometry={capsGeo} material={materials.capMat} castShadow receiveShadow />
      <mesh geometry={archesGeo} material={materials.rockMat} castShadow receiveShadow />
      <mesh geometry={steppingStonesGeo} material={materials.ringStoneMat} receiveShadow />
      <mesh geometry={shrineStoneGeo} material={materials.ringStoneMat} castShadow receiveShadow />
      <mesh geometry={shrineGlowGeo} material={materials.doorGlowMat} />

      {/* Instanced island trees, boulders, lush meadow grass tufts & wildflowers */}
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
      <instancedMesh
        ref={grassRef}
        args={[grassTuftGeo, materials.grassMat, grassSpecs.length]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={flowerRef}
        args={[flowerGeo, materials.flowerMat, flowerSpecs.length]}
        frustumCulled={false}
      />

      {/* Suspended sky rings */}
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

      {/* Sea of Clouds below the floating archipelago */}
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

      {/* Rising warm air columns + drifting golden sky-pollen motes */}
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
      <instancedMesh
        ref={pollenRef}
        args={[extraGeos.pollenSphere, materials.pollenMat, pollenMotes.length]}
        frustumCulled={false}
        renderOrder={5}
      />

      {/* Low Start Island Wooden Cliff Launch Deck, Guardrails, Stone Sky-Lanterns, Pennants & Windsock */}
      <group position={[FLIGHT_SPAWN.x, FLIGHT_SPAWN.y, FLIGHT_SPAWN.z - 12.5]}>
        <mesh geometry={extraGeos.launchDeck} material={materials.woodMat} position={[0, 0.04, 0]} receiveShadow />
        {/* Low wooden side guardrails flanking the takeoff deck (keeping runway wide open!) */}
        {[-1.92, 1.92].map((gx, idx) => (
          <group key={idx} position={[gx, 0, 0]}>
            <mesh position={[0, 0.52, -2.5]} material={materials.woodMat} castShadow>
              <cylinderGeometry args={[0.07, 0.08, 0.96, 6]} />
            </mesh>
            <mesh position={[0, 0.52, 0]} material={materials.woodMat} castShadow>
              <cylinderGeometry args={[0.07, 0.08, 0.96, 6]} />
            </mesh>
            <mesh position={[0, 0.52, 2.5]} material={materials.woodMat} castShadow>
              <cylinderGeometry args={[0.07, 0.08, 0.96, 6]} />
            </mesh>
            <mesh position={[0, 0.86, 0]} material={materials.woodMat} castShadow>
              <boxGeometry args={[0.1, 0.1, 5.2]} />
            </mesh>
            {/* Carved stone sky-lantern post greeting the courier at launch deck entrance */}
            <mesh position={[gx > 0 ? 0.32 : -0.32, 0.72, 2.9]} material={materials.ringStoneMat} castShadow>
              <cylinderGeometry args={[0.16, 0.24, 1.44, 6]} />
            </mesh>
            <mesh position={[gx > 0 ? 0.32 : -0.32, 1.62, 2.9]} material={materials.doorGlowMat}>
              <sphereGeometry args={[0.2, 8, 8]} />
            </mesh>
            <mesh position={[gx > 0 ? 0.32 : -0.32, 1.92, 2.9]} material={materials.ringStoneMat}>
              <coneGeometry args={[0.34, 0.28, 6]} />
            </mesh>
          </group>
        ))}

        {/* Twin fluttering coral launch pennants at cliff edge */}
        <mesh position={[-1.92, 1.65, -2.85]} material={materials.woodMat} castShadow>
          <cylinderGeometry args={[0.05, 0.07, 3.3, 6]} />
        </mesh>
        <mesh
          ref={pennantLeftRef}
          position={[-1.92, 3.0, -2.85]}
          geometry={extraGeos.pennant}
          material={materials.shackRoofMat}
        />
        <mesh position={[1.92, 1.65, -2.85]} material={materials.woodMat} castShadow>
          <cylinderGeometry args={[0.05, 0.07, 3.3, 6]} />
        </mesh>
        <mesh
          ref={pennantRightRef}
          position={[1.92, 3.0, -2.85]}
          geometry={extraGeos.pennant}
          material={materials.shackRoofMat}
        />

        {/* Warm windsock mast on east cliff corner */}
        <mesh position={[2.65, 1.55, -2.0]} material={materials.woodMat} castShadow>
          <cylinderGeometry args={[0.07, 0.09, 3.1, 8]} />
        </mesh>
        <mesh
          ref={windsockRef}
          position={[2.65, 2.82, -2.8]}
          rotation={[0, 0, Math.PI * 0.5]}
          material={materials.shackRoofMat}
        >
          <coneGeometry args={[0.32, 1.65, 10, 1, true]} />
        </mesh>
      </group>

      {/* High Island Landing Pad + Storybook Gabled Sky-Station Delivery House */}
      <group position={[FLIGHT_LANDING_PAD.x, FLIGHT_LANDING_PAD.y, FLIGHT_LANDING_PAD.z]}>
        <mesh position={[0, 0.035, 0.5]} rotation={[-Math.PI * 0.5, 0, 0]} material={materials.padPaintMat}>
          <ringGeometry args={[3.4, 4.4, 36]} />
        </mesh>
        <mesh position={[0, 0.038, 0.5]} rotation={[-Math.PI * 0.5, 0, 0]} material={materials.padInnerMat}>
          <circleGeometry args={[3.35, 36]} />
        </mesh>
        <mesh
          ref={beaconRef}
          position={[0, 0.14, 0.5]}
          rotation={[-Math.PI * 0.5, 0, 0]}
          material={materials.ringGoldMat}
        >
          <ringGeometry args={[4.45, 4.75, 36]} />
        </mesh>

        {/* Storybook Gabled Sky-Station Delivery Cottage */}
        <group position={[0, 0, -6.8]}>
          <mesh geometry={extraGeos.shackBody} material={materials.shackWallMat} position={[0, 1.8, 0]} castShadow receiveShadow />
          {/* Pitched terracotta gable roof halves + ridge cap */}
          <mesh position={[-1.5, 4.32, 0]} rotation={[0, 0, 0.52]} material={materials.shackRoofMat} castShadow>
            <boxGeometry args={[3.5, 0.24, 5.2]} />
          </mesh>
          <mesh position={[1.5, 4.32, 0]} rotation={[0, 0, -0.52]} material={materials.shackRoofMat} castShadow>
            <boxGeometry args={[3.5, 0.24, 5.2]} />
          </mesh>
          <mesh position={[0, 5.18, 0]} material={materials.shackRoofMat} castShadow>
            <boxGeometry args={[0.42, 0.3, 5.3]} />
          </mesh>
          {/* Gable pediment triangles (front & back) */}
          <mesh position={[0, 4.3, 2.08]} rotation={[0, Math.PI * 0.25, 0]} scale={[3.4, 1.6, 0.24]} material={materials.shackWallMat}>
            <coneGeometry args={[0.72, 1, 4]} />
          </mesh>
          {/* Carved stone chimney rising from east roof slope */}
          <mesh position={[1.55, 4.95, -0.95]} material={materials.ringStoneMat} castShadow>
            <boxGeometry args={[0.76, 1.9, 0.76]} />
          </mesh>
          {/* Slowly rotating brass weathervane atop the gable ridge */}
          <group ref={weathervaneRef} position={[0, 5.85, 0.9]}>
            <mesh position={[0, -0.32, 0]} material={materials.brassMat}>
              <cylinderGeometry args={[0.04, 0.05, 0.9, 6]} />
            </mesh>
            <mesh rotation={[0, 0, Math.PI * 0.5]} material={materials.brassMat}>
              <cylinderGeometry args={[0.03, 0.03, 1.35, 6]} />
            </mesh>
            <mesh position={[0.68, 0, 0]} rotation={[0, 0, -Math.PI * 0.5]} material={materials.brassMat}>
              <coneGeometry args={[0.14, 0.34, 4]} />
            </mesh>
          </group>
          {/* Warm lit delivery doorway + front timber porch awning & steps */}
          <mesh geometry={extraGeos.doorFrame} material={materials.doorGlowMat} position={[0, 1.3, 2.15]} />
          <mesh position={[0, 2.75, 2.68]} rotation={[0.25, 0, 0]} material={materials.shackRoofMat} castShadow>
            <boxGeometry args={[3.1, 0.14, 1.35]} />
          </mesh>
          <mesh position={[-1.25, 1.35, 3.12]} material={materials.woodMat} castShadow>
            <cylinderGeometry args={[0.07, 0.08, 2.65, 6]} />
          </mesh>
          <mesh position={[1.25, 1.35, 3.12]} material={materials.woodMat} castShadow>
            <cylinderGeometry args={[0.07, 0.08, 2.65, 6]} />
          </mesh>
          <mesh position={[0, 0.14, 2.65]} material={materials.woodMat} receiveShadow>
            <boxGeometry args={[3.0, 0.28, 1.25]} />
          </mesh>
          {/* Warm glowing side windows on East & West cottage walls */}
          <mesh position={[-2.52, 2.05, 0.1]} material={materials.doorGlowMat}>
            <boxGeometry args={[0.12, 1.05, 1.3]} />
          </mesh>
          <mesh position={[2.52, 2.05, 0.1]} material={materials.doorGlowMat}>
            <boxGeometry args={[0.12, 1.05, 1.3]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
