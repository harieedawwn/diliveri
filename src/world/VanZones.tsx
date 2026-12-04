import { useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EASTERN_PASS_RAMP, RIVER_LEVEL_Y } from './districtData';
import {
  applyVerticalGradient,
  createSculptedCliffColumnGeometry,
  createSculptedRockGeometry,
} from './geometryHelpers';
import {
  createAlpineRockTexture,
  createConcretePanelTexture,
  createCorrugatedMetalTexture,
  createWoodPlankTexture,
} from './materials';
import {
  HIGHWAY_EAST_Y,
  INDUSTRIAL_BUILDINGS,
  INDUSTRIAL_CONTAINERS,
  INDUSTRIAL_SILOS,
  INDUSTRIAL_Y,
  PASS_SUMMIT_Y,
  sampleVanZonesTerrainHeight,
} from './vanZonesData';

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function normalizeForMerge(raw: THREE.BufferGeometry, keepColor: boolean): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (!keepColor && g.attributes.color) {
    g.deleteAttribute('color');
  }
  raw.dispose();
  return g;
}

function finalizeMerged(parts: THREE.BufferGeometry[], keepColor = false): THREE.BufferGeometry {
  if (parts.length === 0) return new THREE.BoxGeometry(0.05, 0.05, 0.05);
  const norm = parts.map((g) => normalizeForMerge(g, keepColor));
  const merged = mergeGeometries(norm, false);
  for (const g of norm) g.dispose();
  return merged ?? new THREE.BoxGeometry(0.05, 0.05, 0.05);
}

function pushRoundedBox(
  target: THREE.BufferGeometry[],
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rotY = 0,
  rotZ = 0,
): void {
  const r = Math.min(0.09, Math.min(w, h, d) * 0.24);
  const g = new RoundedBoxGeometry(w, h, d, 1, r);
  if (rotZ !== 0) g.rotateZ(rotZ);
  if (rotY !== 0) g.rotateY(rotY);
  g.translate(x, y, z);
  target.push(g);
}

function pushCyl(
  target: THREE.BufferGeometry[],
  rt: number,
  rb: number,
  h: number,
  x: number,
  y: number,
  z: number,
  segs = 10,
  rotX = 0,
  rotZ = 0,
): void {
  const g = new THREE.CylinderGeometry(rt, rb, h, segs);
  if (rotX !== 0) g.rotateX(rotX);
  if (rotZ !== 0) g.rotateZ(rotZ);
  g.translate(x, y, z);
  target.push(g);
}

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/** Continuous smooth elevation functions matching vanZonesData.ts without edge-of-box cliff drops */
function samplePassAscentY(z: number): number {
  const t = smoothstep01((z - EASTERN_PASS_RAMP.endZ) / (114.0 - EASTERN_PASS_RAMP.endZ));
  return EASTERN_PASS_RAMP.topY + (PASS_SUMMIT_Y - EASTERN_PASS_RAMP.topY) * t;
}

function sampleViaductY(x: number): number {
  if (x <= 194) return PASS_SUMMIT_Y;
  if (x >= 264) return HIGHWAY_EAST_Y;
  const t = smoothstep01((x - 194) / (264 - 194));
  return PASS_SUMMIT_Y + (HIGHWAY_EAST_Y - PASS_SUMMIT_Y) * t;
}

function sampleOffRampY(z: number): number {
  const topRampY = sampleViaductY(246);
  const t = smoothstep01((113.0 - z) / (113.0 - 68.0));
  return topRampY + (INDUSTRIAL_Y - topRampY) * t;
}

/**
 * Builds a continuous subdivided road ribbon whose vertices sample a smooth analytical height function,
 * guaranteeing 100% seamless elevation transitions with zero cliff tears or protruding slab seams.
 */
function buildExactRoadStrip(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  segX: number,
  segZ: number,
  heightFn: (x: number, z: number) => number,
  yOffset = 0,
): THREE.BufferGeometry {
  const w = maxX - minX;
  const d = maxZ - minZ;
  const geo = new THREE.PlaneGeometry(w, d, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate((minX + maxX) * 0.5, 0, (minZ + maxZ) * 0.5);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const pz = pos.getZ(i);
    pos.setY(i, heightFn(px, pz) + yOffset);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Builds a slope-aligned parapet / edge girder beam smoothly connecting two heights along X or Z */
function pushSlopedBeam(
  target: THREE.BufferGeometry[],
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  height: number,
  thickness: number,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  const horizLen = Math.hypot(dx, dz);
  const len = Math.hypot(horizLen, dy) + 0.08;
  const pitch = Math.atan2(dy, horizLen);
  const yaw = Math.atan2(-dz, dx);
  const r = Math.min(0.08, Math.min(len, height, thickness) * 0.24);
  const g = new RoundedBoxGeometry(len, height, thickness, 1, r);
  g.rotateZ(pitch);
  g.rotateY(yaw);
  g.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
  target.push(g);
}

/** Curved gooseneck highway/industrial streetlamp (pivot at base y=0, arm extends +Z) */
function buildHighwayLampGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  pushCyl(parts, 0.16, 0.22, 0.45, 0, 0.225, 0, 8);
  pushCyl(parts, 0.075, 0.12, 5.85, 0, 3.15, 0, 8);
  const arm = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 5.9, 0),
    new THREE.Vector3(0, 6.45, 0.38),
    new THREE.Vector3(0, 6.42, 1.25),
    new THREE.Vector3(0, 6.26, 1.48),
  ]);
  parts.push(new THREE.TubeGeometry(arm, 10, 0.055, 6, false));
  pushRoundedBox(parts, 0.42, 0.16, 0.62, 0, 6.28, 1.54);
  return finalizeMerged(parts, false);
}

interface VanZonesProps {
  visible?: boolean;
}

/**
 * Max-detail van-tier zones budgeted strictly to ~18 draw calls via merged geometry & InstancedMesh:
 * 1. Đèo Đông (Mountain Pass): sculpted stratified sandstone crags, hillside pines & sage shrubs,
 *    chamfered guardrails with coral reflectors, km markers, hairpin chevrons, & Trạm gác Đèo Đông.
 * 2. Đường cao tốc & Hầm tối: paneled concrete viaduct with hexagonal piers, overhead arched steel
 *    highway gantry with directional signs & amber beacons, vaulted ribbed tunnel & glowing dead-end door.
 * 3. Khu công nghiệp: paneled yard, corrugated containers, windowless Kho không biển hiệu, sawtooth sheds
 *    with HVAC ducts, catwalk-linked silos, wooden cargo pallets, hero West Quay harbor gantry crane,
 *    moored river cargo barge, and channel buoys on Sông Chiều.
 */
export function VanZones({ visible = true }: VanZonesProps) {
  const { gl } = useThree();
  const containerInstRef = useRef<THREE.InstancedMesh>(null);
  const lampPostInstRef = useRef<THREE.InstancedMesh>(null);
  const lampHeadInstRef = useRef<THREE.InstancedMesh>(null);
  const pineTrunkRef = useRef<THREE.InstancedMesh>(null);
  const pineLowerRef = useRef<THREE.InstancedMesh>(null);
  const pineMidRef = useRef<THREE.InstancedMesh>(null);
  const pineTopRef = useRef<THREE.InstancedMesh>(null);

  // 17 pine trees perched cleanly along Đèo Đông cliff ledges, summit overlook & industrial perimeter
  const pineTrees = useMemo<Array<{ x: number; y: number; z: number; s: number }>>(
    () => [
      { x: 164.0, y: 4.5, z: 54.0, s: 1.15 },
      { x: 162.5, y: 5.8, z: 68.0, s: 1.28 },
      { x: 163.5, y: 7.4, z: 82.0, s: 1.12 },
      { x: 162.0, y: 9.0, z: 96.0, s: 1.32 },
      { x: 163.2, y: 10.6, z: 110.0, s: 1.2 },
      { x: 161.2, y: PASS_SUMMIT_Y + 0.6, z: 121.0, s: 1.25 },
      { x: 164.5, y: PASS_SUMMIT_Y + 0.2, z: 134.5, s: 1.18 },
      { x: 175.0, y: PASS_SUMMIT_Y + 0.1, z: 136.2, s: 1.1 },
      { x: 274.0, y: HIGHWAY_EAST_Y + 13.4, z: 112.0, s: 1.35 },
      { x: 284.0, y: HIGHWAY_EAST_Y + 14.2, z: 129.0, s: 1.4 },
      { x: 268.5, y: HIGHWAY_EAST_Y + 11.2, z: 134.0, s: 1.22 },
      { x: 211.5, y: INDUSTRIAL_Y, z: -26.5, s: 1.05 },
      { x: 237.0, y: INDUSTRIAL_Y, z: -27.2, s: 1.12 },
      { x: 264.0, y: INDUSTRIAL_Y, z: -27.2, s: 1.08 },
      { x: 283.5, y: INDUSTRIAL_Y, z: -26.5, s: 1.15 },
      { x: 283.5, y: INDUSTRIAL_Y, z: 65.5, s: 1.12 },
      { x: 211.0, y: INDUSTRIAL_Y, z: 65.5, s: 1.18 },
    ],
    [],
  );

  const lampPoints = useMemo(() => {
    const pts: Array<{ x: number; y: number; z: number; rotY: number }> = [];
    for (let z = 58; z <= 110; z += 17) {
      pts.push({
        x: 182.2,
        y: sampleVanZonesTerrainHeight(175.5, z) ?? 5,
        z,
        rotY: -Math.PI * 0.5,
      });
    }
    for (let x = 200; x <= 258; x += 19) {
      pts.push({
        x,
        y: sampleVanZonesTerrainHeight(x, 123) ?? HIGHWAY_EAST_Y,
        z: 131.6,
        rotY: Math.PI,
      });
    }
    pts.push(
      { x: 237.4, y: INDUSTRIAL_Y, z: 12.5, rotY: Math.PI * 0.5 },
      { x: 237.4, y: INDUSTRIAL_Y, z: -4.5, rotY: Math.PI * 0.5 },
      { x: 256.0, y: INDUSTRIAL_Y, z: -22.0, rotY: 0 },
      { x: 256.0, y: INDUSTRIAL_Y, z: 20.0, rotY: -Math.PI * 0.5 },
    );
    return pts;
  }, []);

  // Procedural textures with proper anisotropy & sRGB
  const textures = useMemo(() => {
    const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
    const concreteTex = createConcretePanelTexture(12, 14);
    const rockTex = createAlpineRockTexture(3, 2);
    const corrugatedTex = createCorrugatedMetalTexture(12);
    const woodTex = createWoodPlankTexture(2, 2);
    for (const t of [concreteTex, rockTex, corrugatedTex, woodTex]) {
      t.anisotropy = aniso;
    }
    return { concreteTex, rockTex, corrugatedTex, woodTex };
  }, [gl]);

  const geos = useMemo(() => {
    const containerGeo = new RoundedBoxGeometry(1, 1, 1, 1, 0.045);
    const lampPostGeo = buildHighwayLampGeo();
    const lampHeadGeo = new RoundedBoxGeometry(0.32, 0.12, 0.44, 1, 0.04);
    const pineTrunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 1.8, 7);
    const pineConeGeo = applyVerticalGradient(
      new THREE.ConeGeometry(1.15, 2.2, 7),
      '#4f6a49',
      '#94ae74',
      0.85,
    );
    return { containerGeo, lampPostGeo, lampHeadGeo, pineTrunkGeo, pineConeGeo };
  }, []);

  const merged = useMemo(() => {
    const asphaltParts: THREE.BufferGeometry[] = [];
    const concreteParts: THREE.BufferGeometry[] = [];
    const rockParts: THREE.BufferGeometry[] = [];
    const wallParts: THREE.BufferGeometry[] = [];
    const steelParts: THREE.BufferGeometry[] = [];
    const coralParts: THREE.BufferGeometry[] = [];
    const tealSignParts: THREE.BufferGeometry[] = [];
    const woodParts: THREE.BufferGeometry[] = [];
    const shrubParts: THREE.BufferGeometry[] = [];
    const darkTunnelParts: THREE.BufferGeometry[] = [];
    const laneLineParts: THREE.BufferGeometry[] = [];
    const glowParts: THREE.BufferGeometry[] = [];

    // 1. Continuous road surfaces (zero cracks, zero cliff tears at x=194, zero z-fighting)
    asphaltParts.push(
      buildExactRoadStrip(168.4, 182.6, EASTERN_PASS_RAMP.endZ, 114.2, 2, 24, (_x, z) => samplePassAscentY(z), 0.01),
      buildExactRoadStrip(168.4, 194.2, 113.8, 132.4, 6, 4, () => PASS_SUMMIT_Y, 0.01),
      buildExactRoadStrip(193.8, 265.0, 113.8, 132.4, 24, 2, (x) => sampleViaductY(x), 0.01),
      buildExactRoadStrip(264.2, 293.0, 115.6, 130.4, 6, 2, () => HIGHWAY_EAST_Y, 0.015),
      buildExactRoadStrip(237.8, 254.2, 67.8, 114.2, 2, 20, (_x, z) => sampleOffRampY(z), 0.01),
    );

    // Viaduct deck underside slabs, continuous sloped fascia girders & tapered hexagonal concrete piers
    concreteParts.push(
      buildExactRoadStrip(193.6, 266.0, 112.8, 133.4, 18, 2, (x) => sampleViaductY(x), -0.78),
      buildExactRoadStrip(236.8, 255.2, 68.0, 113.8, 2, 14, (_x, z) => sampleOffRampY(z), -0.68),
    );
    // Solid summit deck skirt under x=168..194 so the overlook bend never looks paper-thin
    pushRoundedBox(concreteParts, 26.8, 1.1, 20.0, 181.3, PASS_SUMMIT_Y - 0.56, 123.1);
    for (let px = 198; px <= 262; px += 16) {
      const deckY = sampleViaductY(px);
      const pierH = deckY - -5.4;
      pushCyl(concreteParts, 1.15, 1.48, pierH, px, -5.4 + pierH * 0.5, 116.4, 6);
      pushCyl(concreteParts, 1.15, 1.48, pierH, px, -5.4 + pierH * 0.5, 129.6, 6);
      pushRoundedBox(concreteParts, 2.8, 1.05, 16.4, px, deckY - 1.24, 123.0);
    }
    for (let pz = 76; pz <= 106; pz += 15) {
      const deckY = sampleOffRampY(pz);
      const pierH = Math.max(1.2, deckY - -4.5);
      pushCyl(concreteParts, 1.0, 1.26, pierH, 240.5, -4.5 + pierH * 0.5, pz, 6);
      pushCyl(concreteParts, 1.0, 1.26, pierH, 251.5, -4.5 + pierH * 0.5, pz, 6);
      pushRoundedBox(concreteParts, 13.4, 0.88, 2.2, 246.0, deckY - 1.05, pz);
    }

    // Highway dashed center markings (aligned cleanly to analytical height)
    for (let lx = 196; lx <= 284; lx += 8.5) {
      const ly = sampleViaductY(lx) + 0.032;
      pushRoundedBox(laneLineParts, 4.2, 0.025, 0.24, lx, ly, 123.0);
    }
    for (let lz = 50; lz <= 112; lz += 8.5) {
      const ly = samplePassAscentY(lz) + 0.032;
      pushRoundedBox(laneLineParts, 0.24, 0.025, 3.8, 175.5, ly, lz);
    }
    for (let rz = 73; rz <= 109; rz += 7.5) {
      const ry = sampleOffRampY(rz) + 0.032;
      pushRoundedBox(laneLineParts, 0.24, 0.025, 3.4, 246.0, ry, rz);
    }

    // 2. Mountain Pass (Đèo Đông): sculpted multi-tiered sandstone cliffs, hillside shrubs, guardrails & markers
    for (let i = 0; i < 11; i++) {
      const gz = 48 + i * 7.2;
      const gy = sampleVanZonesTerrainHeight(175.5, Math.min(114, gz)) ?? PASS_SUMMIT_Y;
      const cragR = 6.2 + (i % 3) * 1.45;
      const cragH = 9.5 + ((i * 7) % 5) * 1.4;
      const rock = createSculptedRockGeometry(
        cragR,
        cragH * 0.52,
        cragR * 0.9,
        100 + i * 17,
        '#a87659',
        '#e2bc96',
      );
      rock.translate(160.2 - (i % 2) * 2.1, gy + cragH * 0.38 - 2.2, gz);
      rockParts.push(rock);

      // Hillside sage shrubs clinging to cliff ledges
      const shrub = new THREE.DodecahedronGeometry(1.05 + (i % 3) * 0.28, 1);
      shrub.scale(1.2, 0.72, 1.1);
      shrub.translate(166.2, gy + 1.15 + (i % 2) * 0.8, gz + 1.4);
      shrubParts.push(shrub);
    }
    // Chamfered stone guardrails + coral reflector bollards + km stone posts along pass East edge
    for (let gz = 48; gz <= 112; gz += 5.5) {
      const gy = sampleVanZonesTerrainHeight(175.5, gz) ?? 4.0;
      pushRoundedBox(concreteParts, 0.75, 1.02, 4.85, 183.1, gy + 0.45, gz);
      pushRoundedBox(coralParts, 0.18, 0.24, 0.42, 182.75, gy + 0.82, gz);
    }
    // White-and-coral km stone markers along pass west shoulder
    for (const kz of [58, 78, 98]) {
      const ky = sampleVanZonesTerrainHeight(175.5, kz) ?? 5.0;
      pushRoundedBox(laneLineParts, 0.42, 0.86, 0.28, 168.1, ky + 0.43, kz);
      pushRoundedBox(coralParts, 0.44, 0.22, 0.3, 168.1, ky + 0.78, kz);
    }
    // Hairpin curve chevron warning signposts around pass summit south bend (z = 132.7)
    for (const cx of [171, 177, 183, 189]) {
      pushCyl(steelParts, 0.05, 0.06, 2.2, cx, PASS_SUMMIT_Y + 1.1, 132.7, 6);
      pushRoundedBox(coralParts, 0.82, 0.56, 0.08, cx, PASS_SUMMIT_Y + 1.92, 132.62);
      pushRoundedBox(laneLineParts, 0.36, 0.36, 0.1, cx, PASS_SUMMIT_Y + 1.92, 132.59, 0, Math.PI * 0.25);
    }

    // Slope-aligned continuous concrete parapet rails + bridge fascia skirts + coral safety rail strips
    const viaductStep = 6.0;
    for (let hx = 168.4; hx < 264.0; hx += viaductStep) {
      const x1 = Math.min(264.0, hx + viaductStep);
      const y0 = sampleViaductY(hx);
      const y1 = sampleViaductY(x1);
      // South parapet & deck fascia skirt (continuous from summit bend into tunnel)
      pushSlopedBeam(concreteParts, hx, y0 + 0.5, 132.85, x1, y1 + 0.5, 132.85, 1.05, 0.72);
      pushSlopedBeam(concreteParts, hx, y0 - 0.42, 133.0, x1, y1 - 0.42, 133.0, 0.88, 0.55);
      pushSlopedBeam(coralParts, hx, y0 + 0.92, 132.5, x1, y1 + 0.92, 132.5, 0.14, 0.14);
      // North parapet & deck fascia skirt (split cleanly around the north off-ramp opening x=237.4..254.6)
      if (x1 <= 237.5 || hx >= 254.5) {
        if (hx >= 183.0) {
          pushSlopedBeam(concreteParts, hx, y0 + 0.5, 113.15, x1, y1 + 0.5, 113.15, 1.05, 0.72);
          pushSlopedBeam(concreteParts, hx, y0 - 0.42, 113.0, x1, y1 - 0.42, 113.0, 0.88, 0.55);
          pushSlopedBeam(coralParts, hx, y0 + 0.92, 113.5, x1, y1 + 0.92, 113.5, 0.14, 0.14);
        }
      }
    }
    // Slope-aligned continuous off-ramp side parapets & fascia girders (z = 68..113)
    const rampStep = 5.0;
    for (let rz = 68.0; rz < 113.0; rz += rampStep) {
      const z1 = Math.min(113.0, rz + rampStep);
      const y0 = sampleOffRampY(rz);
      const y1 = sampleOffRampY(z1);
      for (const sideX of [237.2, 254.8]) {
        pushSlopedBeam(concreteParts, sideX, y0 + 0.46, rz, sideX, y1 + 0.46, z1, 0.96, 0.68);
        pushSlopedBeam(concreteParts, sideX, y0 - 0.36, rz, sideX, y1 - 0.36, z1, 0.78, 0.52);
      }
    }

    // 3. Overhead Arched Steel Highway Gantry Frame at x = 256 (before Dark Tunnel portal)
    const gx = 256.0;
    const gy = sampleVanZonesTerrainHeight(gx, 123) ?? HIGHWAY_EAST_Y;
    pushRoundedBox(steelParts, 0.72, 8.2, 0.72, gx, gy + 4.1, 113.4);
    pushRoundedBox(steelParts, 0.72, 8.2, 0.72, gx, gy + 4.1, 132.6);
    pushRoundedBox(steelParts, 0.62, 0.62, 20.2, gx, gy + 8.1, 123.0);
    pushRoundedBox(steelParts, 0.48, 0.48, 20.0, gx, gy + 7.2, 123.0);
    // Directional highway signboards (teal-green with ivory border bars) + glowing amber lane beacons
    pushRoundedBox(tealSignParts, 0.18, 2.0, 5.4, gx - 0.34, gy + 7.45, 118.8);
    pushRoundedBox(tealSignParts, 0.18, 2.0, 4.8, gx - 0.34, gy + 7.45, 126.8);
    pushRoundedBox(laneLineParts, 0.22, 0.16, 4.4, gx - 0.38, gy + 7.82, 118.8);
    pushRoundedBox(laneLineParts, 0.22, 0.16, 3.8, gx - 0.38, gy + 7.1, 118.8);
    pushRoundedBox(laneLineParts, 0.22, 0.16, 3.6, gx - 0.38, gy + 7.55, 126.8);
    for (const bz of [118.8, 126.8]) {
      const orb = new THREE.SphereGeometry(0.22, 8, 8);
      orb.translate(gx - 0.42, gy + 6.25, bz);
      glowParts.push(orb);
    }

    // 4. Dark Tunnel Vault (Hầm tối) with ribbed concrete lining, walkways, jet-fans, fire niches & amber guides
    pushRoundedBox(darkTunnelParts, 30.0, 6.8, 2.2, 279.0, HIGHWAY_EAST_Y + 3.4, 114.5);
    pushRoundedBox(darkTunnelParts, 30.0, 6.8, 2.2, 279.0, HIGHWAY_EAST_Y + 3.4, 131.5);
    pushRoundedBox(darkTunnelParts, 30.0, 1.8, 19.2, 279.0, HIGHWAY_EAST_Y + 6.9, 123.0);
    pushRoundedBox(darkTunnelParts, 2.4, 7.2, 18.8, 293.6, HIGHWAY_EAST_Y + 3.4, 123.0);
    // Portal arch collar + coral safety stripe + twin portal clearance lights
    pushRoundedBox(concreteParts, 2.0, 8.4, 2.6, 264.0, HIGHWAY_EAST_Y + 4.0, 114.2);
    pushRoundedBox(concreteParts, 2.0, 8.4, 2.6, 264.0, HIGHWAY_EAST_Y + 4.0, 131.8);
    pushRoundedBox(concreteParts, 2.4, 2.2, 20.8, 264.0, HIGHWAY_EAST_Y + 7.5, 123.0);
    pushRoundedBox(coralParts, 2.52, 0.42, 19.6, 263.95, HIGHWAY_EAST_Y + 6.6, 123.0);
    // Raised concrete maintenance walkways + coral curb trim along both tunnel sides (clear of center lane)
    pushRoundedBox(concreteParts, 27.6, 0.42, 0.95, 278.4, HIGHWAY_EAST_Y + 0.21, 116.05);
    pushRoundedBox(concreteParts, 27.6, 0.42, 0.95, 278.4, HIGHWAY_EAST_Y + 0.21, 129.95);
    pushRoundedBox(coralParts, 27.6, 0.14, 0.16, 278.4, HIGHWAY_EAST_Y + 0.42, 116.52);
    pushRoundedBox(coralParts, 27.6, 0.14, 0.16, 278.4, HIGHWAY_EAST_Y + 0.42, 129.48);
    // Interior tunnel structural ribs, ceiling lamps, wall cable trays & cat's-eye curb guides
    for (let tx = 267; tx <= 290; tx += 5.5) {
      pushRoundedBox(concreteParts, 0.55, 6.2, 0.65, tx, HIGHWAY_EAST_Y + 3.1, 115.8);
      pushRoundedBox(concreteParts, 0.55, 6.2, 0.65, tx, HIGHWAY_EAST_Y + 3.1, 130.2);
      pushRoundedBox(concreteParts, 0.55, 0.55, 15.0, tx, HIGHWAY_EAST_Y + 5.95, 123.0);
      pushRoundedBox(glowParts, 0.85, 0.14, 0.4, tx, HIGHWAY_EAST_Y + 5.7, 123.0);
      // Warm low curb cat's-eye guide reflectors on both tunnel walls
      pushRoundedBox(glowParts, 0.42, 0.14, 0.1, tx, HIGHWAY_EAST_Y + 0.95, 115.65);
      pushRoundedBox(glowParts, 0.42, 0.14, 0.1, tx, HIGHWAY_EAST_Y + 0.95, 130.35);
    }
    // Suspended twin ceiling jet-ventilation fan housings (4 pairs down the tunnel bore)
    for (const vx of [271.5, 281.5]) {
      for (const vz of [120.2, 125.8]) {
        pushCyl(steelParts, 0.58, 0.58, 2.2, vx, HIGHWAY_EAST_Y + 5.22, vz, 10, 0, Math.PI * 0.5);
        pushRoundedBox(steelParts, 0.24, 0.72, 0.24, vx, HIGHWAY_EAST_Y + 5.82, vz);
      }
    }
    // Recessed coral emergency fire-hydrant cabinets & electrical conduit runs on tunnel walls
    pushRoundedBox(steelParts, 26.5, 0.16, 0.18, 278.5, HIGHWAY_EAST_Y + 2.35, 115.68);
    pushRoundedBox(steelParts, 26.5, 0.16, 0.18, 278.5, HIGHWAY_EAST_Y + 2.35, 130.32);
    for (const fx of [273.5, 284.5]) {
      pushRoundedBox(coralParts, 0.95, 1.35, 0.26, fx, HIGHWAY_EAST_Y + 1.65, 115.72);
      pushRoundedBox(laneLineParts, 0.62, 0.22, 0.3, fx, HIGHWAY_EAST_Y + 2.02, 115.74);
    }
    // Sculpted coastal headland rock domes & grounded flanking cliffs enveloping the tunnel exterior
    const tunnelRocks: Array<[number, number, number, number, number, number]> = [
      [279, HIGHWAY_EAST_Y + 13.8, 123, 15.0, 9.6, 301],
      [288, HIGHWAY_EAST_Y + 11.4, 108.5, 10.4, 10.6, 309],
      [287, HIGHWAY_EAST_Y + 11.4, 137.5, 10.6, 10.4, 317],
    ];
    for (const [rx, ry, rz, rad, h, seed] of tunnelRocks) {
      const r = createSculptedRockGeometry(rad, h * 0.52, rad * 0.88, seed, '#9f7054', '#dfba94');
      r.translate(rx, ry, rz);
      rockParts.push(r);
    }
    const flankBaseY = -4.2;
    const flankH = HIGHWAY_EAST_Y + 10.6 - flankBaseY;
    for (const [fx, fz, seed] of [
      [276, 104.2, 323],
      [276, 141.8, 331],
    ] as const) {
      const col = createSculptedCliffColumnGeometry(
        18.5,
        flankH,
        14.0,
        1.32,
        seed,
        '#9c6e52',
        '#dfba94',
      );
      col.translate(fx, flankBaseY + flankH * 0.5, fz);
      rockParts.push(col);
    }

    // 5. Industrial Area yard slab, quay embankment & circulation lanes
    pushRoundedBox(concreteParts, 80.5, 6.5, 99.5, 247.0, INDUSTRIAL_Y - 3.25, 19.5);
    pushRoundedBox(concreteParts, 1.2, 1.4, 99.5, 207.2, INDUSTRIAL_Y + 0.65, 19.5);
    pushRoundedBox(concreteParts, 1.2, 2.2, 99.5, 286.8, INDUSTRIAL_Y + 1.05, 19.5);
    pushRoundedBox(concreteParts, 80.0, 2.2, 1.2, 247.0, INDUSTRIAL_Y + 1.05, -29.8);
    pushRoundedBox(concreteParts, 30.5, 1.8, 1.2, 222.0, INDUSTRIAL_Y + 0.85, 68.8);
    pushRoundedBox(concreteParts, 32.0, 1.8, 1.2, 270.8, INDUSTRIAL_Y + 0.85, 68.8);

    pushRoundedBox(asphaltParts, 14.0, 0.04, 92.0, 246.0, INDUSTRIAL_Y + 0.02, 19.0);
    pushRoundedBox(asphaltParts, 30.0, 0.04, 14.0, 256.0, INDUSTRIAL_Y + 0.026, -12.0);
    pushRoundedBox(asphaltParts, 22.0, 0.04, 16.0, 244.0, INDUSTRIAL_Y + 0.032, 4.0);

    // Painted industrial avenue center dashes, crosswalk & loading-bay guidelines
    for (let iz = -20; iz <= 60; iz += 8.0) {
      pushRoundedBox(laneLineParts, 0.24, 0.025, 3.6, 246.0, INDUSTRIAL_Y + 0.045, iz);
    }
    for (let cz = 0.4; cz <= 7.6; cz += 1.2) {
      pushRoundedBox(laneLineParts, 2.2, 0.025, 0.48, 241.5, INDUSTRIAL_Y + 0.052, cz);
    }
    // Painted loading bay box lines in front of Kho không biển hiệu & Container Yard #9
    pushRoundedBox(laneLineParts, 0.18, 0.025, 8.0, 238.5, INDUSTRIAL_Y + 0.052, 4.0);
    pushRoundedBox(laneLineParts, 6.2, 0.025, 0.18, 263.5, INDUSTRIAL_Y + 0.048, -16.2);
    pushRoundedBox(laneLineParts, 6.2, 0.025, 0.18, 263.5, INDUSTRIAL_Y + 0.048, -7.8);

    // 6. Industrial buildings with architectural pilasters, datum bands, cantilevered loading canopies & HVAC
    for (const b of INDUSTRIAL_BUILDINGS) {
      const baseY = sampleVanZonesTerrainHeight(b.x, b.z) ?? INDUSTRIAL_Y;
      pushRoundedBox(wallParts, b.w, b.h, b.d, b.x, baseY + b.h * 0.5, b.z);
      pushRoundedBox(steelParts, b.w + 0.72, 0.55, b.d + 0.72, b.x, baseY + b.h + 0.28, b.z);

      if (b.id === 'pass_overlook_booth') {
        // Pitched terracotta roof, lookout awning, warm glowing booth window & radio mast
        const hip = new THREE.ConeGeometry(Math.SQRT1_2, 1.45, 4);
        hip.rotateY(Math.PI * 0.25);
        hip.scale(b.w + 0.5, 1, b.d + 0.5);
        hip.translate(b.x, baseY + b.h + 1.15, b.z);
        coralParts.push(hip);
        pushRoundedBox(glowParts, 0.16, 1.15, 2.8, b.x + b.w * 0.5 + 0.06, baseY + 2.25, b.z);
        pushRoundedBox(coralParts, 1.1, 0.14, 3.6, b.x + b.w * 0.5 + 0.55, baseY + 3.05, b.z, 0, -0.22);
        // Tall lookout radio mast + glowing aviation beacon
        pushCyl(steelParts, 0.06, 0.1, 5.2, b.x - 1.6, baseY + b.h + 3.0, b.z - 2.0, 6);
        const beacon = new THREE.SphereGeometry(0.18, 8, 8);
        beacon.translate(b.x - 1.6, baseY + b.h + 5.7, b.z - 2.0);
        glowParts.push(beacon);
      } else {
        // Industrial warehouse base plinth, upper coral architectural stripe & vertical structural pilasters
        pushRoundedBox(steelParts, b.w + 0.24, 0.95, b.d + 0.24, b.x, baseY + 0.48, b.z);
        pushRoundedBox(
          b.id === 'unmarked_warehouse_bldg' ? steelParts : coralParts,
          b.w + 0.22,
          0.52,
          b.d + 0.22,
          b.x,
          baseY + b.h - 1.35,
          b.z,
        );
        // Structural vertical steel pilasters breaking up the East-facing warehouse wall
        const eastFaceX = b.x + b.w * 0.5 + 0.12;
        const pCount = Math.max(3, Math.floor(b.d / 5.2) + 1);
        for (let p = 0; p < pCount; p++) {
          const pz = b.z - b.d * 0.46 + (b.d * 0.92 * p) / (pCount - 1);
          pushRoundedBox(steelParts, 0.34, b.h - 0.4, 0.42, eastFaceX, baseY + b.h * 0.5, pz);
        }
        // North & South flank pilasters so side views never look like blank plaster cubes
        for (const sideZ of [b.z - b.d * 0.5 - 0.12, b.z + b.d * 0.5 + 0.12]) {
          for (let px = -1; px <= 1; px++) {
            pushRoundedBox(steelParts, 0.42, b.h - 0.4, 0.34, b.x + px * (b.w * 0.36), baseY + b.h * 0.5, sideZ);
          }
        }
        // Exterior vent louvers & electrical junction box on east facade
        pushRoundedBox(steelParts, 0.28, 1.3, 1.8, eastFaceX + 0.04, baseY + b.h - 2.6, b.z - b.d * 0.34);
        pushRoundedBox(steelParts, 0.28, 1.3, 1.8, eastFaceX + 0.04, baseY + b.h - 2.6, b.z + b.d * 0.34);

        if (b.id === 'ind_shed_nw' || b.id === 'ind_shed_sw') {
          // Sawtooth skylight ridges + rooftop HVAC chillers, exhaust stacks & east roller loading bays
          const bays = 3;
          const bayW = (b.w - 2) / bays;
          for (let k = 0; k < bays; k++) {
            const rx = b.x - b.w * 0.5 + 1 + (k + 0.5) * bayW;
            pushRoundedBox(steelParts, bayW * 0.85, 1.15, b.d - 1.2, rx, baseY + b.h + 1.0, b.z, 0, 0.24);
          }
          pushRoundedBox(concreteParts, 2.4, 1.35, 2.1, b.x - 4.2, baseY + b.h + 1.1, b.z + 2.5);
          pushCyl(steelParts, 0.42, 0.42, 2.4, b.x + 3.5, baseY + b.h + 1.6, b.z - 2.2, 8);
          // Ribbed roller loading door + cantilevered rain canopy + hazard bollards on East face
          const doorX = b.x + b.w * 0.5 + 0.08;
          pushRoundedBox(steelParts, 0.28, 4.0, 4.6, doorX, baseY + 2.0, b.z);
          for (let ry = 0.7; ry <= 3.6; ry += 0.65) {
            pushRoundedBox(concreteParts, 0.34, 0.08, 4.4, doorX + 0.06, baseY + ry, b.z);
          }
          pushRoundedBox(tealSignParts, 1.9, 0.16, 5.4, doorX + 0.95, baseY + 4.35, b.z, 0, -0.14);
          for (const dz of [-2.6, 2.6]) {
            pushCyl(coralParts, 0.14, 0.16, 1.05, doorX + 0.6, baseY + 0.52, b.z + dz, 8);
          }
        }
      }
    }

    // Ribbed steel rolling shutter on Kho không biển hiệu (x = 236.58, z = 4.0) + cantilevered steel canopy + bollards
    pushRoundedBox(steelParts, 0.3, 4.4, 5.2, 236.58, INDUSTRIAL_Y + 2.2, 4.0);
    for (let ry = 0.7; ry <= 3.9; ry += 0.65) {
      pushRoundedBox(concreteParts, 0.36, 0.08, 5.0, 236.64, INDUSTRIAL_Y + ry, 4.0);
    }
    pushRoundedBox(steelParts, 2.0, 0.18, 6.2, 237.55, INDUSTRIAL_Y + 4.78, 4.0, 0, -0.12);
    for (const dz of [-2.9, 2.9]) {
      pushCyl(steelParts, 0.05, 0.05, 2.2, 237.4, INDUSTRIAL_Y + 5.55, 4.0 + dz, 6, 0, -0.72);
      pushCyl(coralParts, 0.16, 0.18, 1.1, 237.25, INDUSTRIAL_Y + 0.55, 4.0 + dz, 8);
      pushCyl(laneLineParts, 0.17, 0.17, 0.18, 237.25, INDUSTRIAL_Y + 0.85, 4.0 + dz, 8);
    }
    pushRoundedBox(steelParts, 0.42, 0.22, 0.58, 236.75, INDUSTRIAL_Y + 5.15, 4.0);
    pushRoundedBox(glowParts, 0.3, 0.12, 0.46, 236.82, INDUSTRIAL_Y + 5.02, 4.0);

    // Tall cylindrical silos with coral safety bands, dome caps & elevated connecting catwalk
    for (const silo of INDUSTRIAL_SILOS) {
      pushCyl(concreteParts, silo.radius, silo.radius, silo.height, silo.x, INDUSTRIAL_Y + silo.height * 0.5, silo.z, 14);
      pushCyl(coralParts, silo.radius + 0.08, silo.radius + 0.08, 0.9, silo.x, INDUSTRIAL_Y + silo.height - 2.1, silo.z, 14);
      pushCyl(steelParts, silo.radius * 0.62, silo.radius + 0.16, 1.25, silo.x, INDUSTRIAL_Y + silo.height + 0.62, silo.z, 14);
    }
    // Overhead steel catwalk linking the two SE silos (276, 54) and (267, 56)
    pushRoundedBox(steelParts, 9.4, 0.32, 1.4, 271.5, INDUSTRIAL_Y + 12.1, 55.0, 0.22);
    pushRoundedBox(coralParts, 9.4, 0.16, 0.14, 271.5, INDUSTRIAL_Y + 13.05, 54.35, 0.22);
    pushRoundedBox(coralParts, 9.4, 0.16, 0.14, 271.5, INDUSTRIAL_Y + 13.05, 55.65, 0.22);

    // 7. Stacked Wooden Cargo Pallets, Crates & Industrial Cable Spools (safely tucked beside buildings)
    const palletSpots: Array<[number, number]> = [
      [237.4, -15.5],
      [237.4, -21.5],
      [234.8, 36.5],
      [234.8, 46.0],
      [268.2, -16.5],
      [268.2, 16.5],
    ];
    for (const [px, pz] of palletSpots) {
      pushRoundedBox(woodParts, 1.85, 0.22, 1.65, px, INDUSTRIAL_Y + 0.11, pz);
      pushRoundedBox(woodParts, 1.25, 0.95, 1.15, px - 0.15, INDUSTRIAL_Y + 0.7, pz + 0.1);
      pushRoundedBox(woodParts, 0.72, 0.65, 0.72, px + 0.32, INDUSTRIAL_Y + 1.45, pz - 0.15);
    }
    // Two giant timber cable spools near south warehouse wall
    for (const [sx, sz] of [
      [235.2, 29.0],
      [235.2, 31.8],
    ]) {
      pushCyl(woodParts, 1.05, 1.05, 0.14, sx, INDUSTRIAL_Y + 1.05, sz - 0.45, 12, Math.PI * 0.5);
      pushCyl(woodParts, 1.05, 1.05, 0.14, sx, INDUSTRIAL_Y + 1.05, sz + 0.45, 12, Math.PI * 0.5);
      pushCyl(steelParts, 0.55, 0.55, 0.84, sx, INDUSTRIAL_Y + 1.05, sz, 10, Math.PI * 0.5);
    }

    // 7b. Distinct Industrial Port Yard Props (safely clear of driving lanes & drop zones)
    // Parked Industrial Forklift near Kho không biển hiệu (x = 238.4, z = -3.8)
    const fx0 = 238.4;
    const fz0 = -3.8;
    const fy0 = INDUSTRIAL_Y;
    pushRoundedBox(coralParts, 1.95, 0.82, 1.25, fx0, fy0 + 0.74, fz0);
    pushRoundedBox(steelParts, 0.65, 0.92, 1.22, fx0 - 0.78, fy0 + 0.78, fz0); // Rear counterweight
    for (const wx of [-0.62, 0.64]) {
      for (const wz of [-0.62, 0.62]) {
        pushCyl(steelParts, 0.34, 0.34, 0.24, fx0 + wx, fy0 + 0.34, fz0 + wz, 10, Math.PI * 0.5);
      }
    }
    // Forklift overhead steel roll-cage + twin vertical mast + forward forks
    for (const cx of [-0.45, 0.45]) {
      for (const cz of [-0.52, 0.52]) {
        pushCyl(steelParts, 0.045, 0.045, 1.35, fx0 + cx, fy0 + 1.75, fz0 + cz, 6);
      }
    }
    pushRoundedBox(steelParts, 1.15, 0.1, 1.18, fx0, fy0 + 2.42, fz0);
    pushRoundedBox(steelParts, 0.16, 2.75, 0.16, fx0 + 1.02, fy0 + 1.5, fz0 - 0.36);
    pushRoundedBox(steelParts, 0.16, 2.75, 0.16, fx0 + 1.02, fy0 + 1.5, fz0 + 0.36);
    pushRoundedBox(steelParts, 1.18, 0.08, 0.14, fx0 + 1.62, fy0 + 0.24, fz0 - 0.32);
    pushRoundedBox(steelParts, 1.18, 0.08, 0.14, fx0 + 1.62, fy0 + 0.24, fz0 + 0.32);
    pushRoundedBox(woodParts, 1.25, 0.18, 1.18, fx0 + 1.68, fy0 + 0.1, fz0);

    // Clusters of ribbed teal & coral steel oil drums tucked beside sheds & container stacks
    for (const [dx, dz] of [
      [237.4, 10.8],
      [268.2, -2.2],
      [268.2, 25.2],
    ]) {
      pushCyl(tealSignParts, 0.34, 0.34, 0.96, dx, INDUSTRIAL_Y + 0.48, dz, 10);
      pushCyl(coralParts, 0.34, 0.34, 0.96, dx + 0.72, INDUSTRIAL_Y + 0.48, dz + 0.25, 10);
      pushCyl(tealSignParts, 0.34, 0.34, 0.96, dx + 0.34, INDUSTRIAL_Y + 0.48, dz - 0.64, 10);
    }

    // Safety traffic cones along warehouse loading apron corners
    for (const [cx, cz] of [
      [238.5, 8.6],
      [238.5, -0.6],
      [268.2, -8.5],
      [268.2, -15.5],
    ]) {
      pushRoundedBox(steelParts, 0.42, 0.08, 0.42, cx, INDUSTRIAL_Y + 0.04, cz);
      const cone = new THREE.ConeGeometry(0.18, 0.62, 8);
      cone.translate(cx, INDUSTRIAL_Y + 0.35, cz);
      coralParts.push(cone);
    }

    // Heavy cast-steel quay mooring bollards along West river embankment (x = 208.1)
    for (const mz of [-22, -14, 6, 18, 32, 46]) {
      pushCyl(steelParts, 0.24, 0.3, 0.65, 208.1, INDUSTRIAL_Y + 0.34, mz, 8);
      pushCyl(steelParts, 0.32, 0.28, 0.18, 208.1, INDUSTRIAL_Y + 0.7, mz, 8);
    }

    // Tall Yard Floodlight Mast near Container Yard #9 (x = 266.8, z = 34.0)
    pushCyl(steelParts, 0.18, 0.32, 12.2, 266.8, INDUSTRIAL_Y + 6.1, 34.0, 8);
    pushRoundedBox(steelParts, 0.55, 0.42, 2.8, 266.5, INDUSTRIAL_Y + 12.2, 34.0);
    for (const fz of [33.1, 34.0, 34.9]) {
      pushRoundedBox(glowParts, 0.24, 0.26, 0.52, 266.2, INDUSTRIAL_Y + 12.15, fz);
    }

    // 8. HERO LANDMARK: Coral & Slate Harbor Gantry Crane on the West Quay (x=211.5, z=-5.5)
    const cx = 211.5;
    const cz = -5.5;
    const cy = INDUSTRIAL_Y;
    // Four A-frame steel legs straddling the quay apron
    for (const dz of [-3.4, 3.4]) {
      pushRoundedBox(coralParts, 0.65, 14.2, 0.65, cx - 2.1, cy + 7.0, cz + dz, 0, -0.14);
      pushRoundedBox(coralParts, 0.65, 14.2, 0.65, cx + 2.1, cy + 7.0, cz + dz, 0, 0.14);
      pushRoundedBox(steelParts, 5.4, 0.55, 0.55, cx, cy + 6.4, cz + dz);
      pushRoundedBox(steelParts, 3.2, 0.55, 0.55, cx, cy + 12.6, cz + dz);
    }
    // Upper portal cross-beams & horizontal truss boom reaching West over Sông Chiều
    pushRoundedBox(coralParts, 1.2, 1.1, 8.2, cx, cy + 13.8, cz);
    pushRoundedBox(coralParts, 21.0, 1.05, 1.15, cx - 4.2, cy + 14.8, cz);
    pushRoundedBox(steelParts, 21.0, 0.35, 1.25, cx - 4.2, cy + 15.65, cz);
    // Counterweight box on East tail + operator cabin with glowing window
    pushRoundedBox(steelParts, 3.2, 2.2, 2.6, cx + 4.8, cy + 14.5, cz);
    pushRoundedBox(wallParts, 2.4, 2.3, 2.2, cx - 2.6, cy + 12.6, cz + 1.6);
    pushRoundedBox(glowParts, 1.6, 1.1, 0.18, cx - 2.6, cy + 12.75, cz + 2.72);
    // Suspended hoist trolley + spreader cables + boom floodlights
    pushRoundedBox(steelParts, 2.2, 0.75, 1.8, cx - 10.6, cy + 13.9, cz);
    pushCyl(steelParts, 0.05, 0.05, 5.2, cx - 11.2, cy + 11.2, cz - 0.5, 6);
    pushCyl(steelParts, 0.05, 0.05, 5.2, cx - 10.0, cy + 11.2, cz + 0.5, 6);
    pushRoundedBox(coralParts, 3.8, 0.52, 2.1, cx - 10.6, cy + 8.5, cz);
    for (const fx of [cx - 13.5, cx - 7.5]) {
      const lamp = new THREE.SphereGeometry(0.28, 8, 8);
      lamp.translate(fx, cy + 14.1, cz);
      glowParts.push(lamp);
    }

    // 9. Moored Industrial River Cargo Barge & 2 Floating Channel Buoys on Sông Chiều (y = RIVER_LEVEL_Y)
    const bargeX = 199.6;
    const bargeZ = -5.5;
    const bargeY = RIVER_LEVEL_Y;
    pushRoundedBox(steelParts, 6.2, 1.6, 18.5, bargeX, bargeY + 0.55, bargeZ);
    pushRoundedBox(coralParts, 6.5, 0.38, 18.8, bargeX, bargeY + 1.38, bargeZ);
    // Wheelhouse stern cabin + 2 cargo containers seated on barge deck
    pushRoundedBox(wallParts, 4.4, 2.5, 3.6, bargeX, bargeY + 2.6, bargeZ + 6.4);
    pushRoundedBox(glowParts, 3.2, 0.82, 0.16, bargeX, bargeY + 2.95, bargeZ + 4.55);
    pushRoundedBox(coralParts, 2.6, 2.4, 6.0, bargeX - 1.35, bargeY + 2.55, bargeZ - 2.2);
    pushRoundedBox(tealSignParts, 2.6, 2.4, 6.0, bargeX + 1.45, bargeY + 2.55, bargeZ - 1.6);

    // 2 Floating river channel buoys along Sông Chiều
    for (const bz of [28, 78]) {
      pushCyl(coralParts, 0.85, 1.15, 0.72, 196.2, bargeY + 0.25, bz, 10);
      pushCyl(laneLineParts, 0.36, 0.58, 1.25, 196.2, bargeY + 1.15, bz, 8);
      const bOrb = new THREE.SphereGeometry(0.22, 8, 8);
      bOrb.translate(196.2, bargeY + 1.92, bz);
      glowParts.push(bOrb);
    }

    return {
      asphalt: finalizeMerged(asphaltParts, false),
      concrete: finalizeMerged(concreteParts, false),
      rock: finalizeMerged(rockParts, true),
      walls: finalizeMerged(wallParts, false),
      steel: finalizeMerged(steelParts, false),
      coral: finalizeMerged(coralParts, false),
      tealSign: finalizeMerged(tealSignParts, false),
      wood: finalizeMerged(woodParts, false),
      shrubs: finalizeMerged(shrubParts, false),
      darkTunnel: finalizeMerged(darkTunnelParts, false),
      laneLines: finalizeMerged(laneLineParts, false),
      glow: finalizeMerged(glowParts, false),
    };
  }, []);

  useEffect(() => {
    if (containerInstRef.current) {
      INDUSTRIAL_CONTAINERS.forEach((c, i) => {
        const yCenter = i === 2 ? INDUSTRIAL_Y + c.h * 1.5 : INDUSTRIAL_Y + c.h * 0.5;
        _dummy.position.set(c.x, yCenter, c.z);
        _dummy.rotation.set(0, c.rotY, 0);
        _dummy.scale.set(c.w, c.h, c.d);
        _dummy.updateMatrix();
        containerInstRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(c.color);
        containerInstRef.current!.setColorAt(i, _color);
      });
      containerInstRef.current.instanceMatrix.needsUpdate = true;
      if (containerInstRef.current.instanceColor) {
        containerInstRef.current.instanceColor.needsUpdate = true;
      }
      containerInstRef.current.computeBoundingSphere();
    }

    if (lampPostInstRef.current && lampHeadInstRef.current) {
      lampPoints.forEach((p, i) => {
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.rotation.set(0, p.rotY, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        lampPostInstRef.current!.setMatrixAt(i, _dummy.matrix);

        const armX = Math.sin(p.rotY) * 1.54;
        const armZ = Math.cos(p.rotY) * 1.54;
        _dummy.position.set(p.x + armX, p.y + 6.18, p.z + armZ);
        _dummy.rotation.set(0, p.rotY, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        lampHeadInstRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      lampPostInstRef.current.instanceMatrix.needsUpdate = true;
      lampHeadInstRef.current.instanceMatrix.needsUpdate = true;
      lampPostInstRef.current.computeBoundingSphere();
      lampHeadInstRef.current.computeBoundingSphere();
    }

    if (pineTrunkRef.current && pineLowerRef.current && pineMidRef.current && pineTopRef.current) {
      const pinePalette = ['#5f7e52', '#6a8756', '#54734c', '#748e5b'];
      pineTrees.forEach((p, i) => {
        _dummy.position.set(p.x, p.y + 0.9 * p.s, p.z);
        _dummy.rotation.set(0, i * 1.1, 0);
        _dummy.scale.set(p.s, p.s, p.s);
        _dummy.updateMatrix();
        pineTrunkRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(p.x, p.y + 2.35 * p.s, p.z);
        _dummy.scale.set(1.2 * p.s, 1.05 * p.s, 1.2 * p.s);
        _dummy.updateMatrix();
        pineLowerRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(pinePalette[i % pinePalette.length]);
        pineLowerRef.current!.setColorAt(i, _color);

        _dummy.position.set(p.x, p.y + 3.65 * p.s, p.z);
        _dummy.scale.set(0.92 * p.s, 0.95 * p.s, 0.92 * p.s);
        _dummy.updateMatrix();
        pineMidRef.current!.setMatrixAt(i, _dummy.matrix);
        pineMidRef.current!.setColorAt(i, _color);

        _dummy.position.set(p.x, p.y + 4.78 * p.s, p.z);
        _dummy.scale.set(0.62 * p.s, 0.82 * p.s, 0.62 * p.s);
        _dummy.updateMatrix();
        pineTopRef.current!.setMatrixAt(i, _dummy.matrix);
        pineTopRef.current!.setColorAt(i, _color);
      });
      for (const m of [pineTrunkRef.current, pineLowerRef.current, pineMidRef.current, pineTopRef.current]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
      }
    }
  }, [lampPoints, pineTrees]);

  useEffect(() => {
    return () => {
      Object.values(merged).forEach((g) => g.dispose());
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(textures).forEach((t) => t.dispose());
    };
  }, [merged, geos, textures]);

  return (
    <group name="VanZones" visible={visible}>
      <mesh geometry={merged.asphalt} receiveShadow>
        <meshStandardMaterial color="#5c5957" roughness={0.92} metalness={0.02} />
      </mesh>
      <mesh geometry={merged.concrete} castShadow receiveShadow>
        <meshStandardMaterial
          color="#e4dac9"
          map={textures.concreteTex}
          roughness={0.9}
          metalness={0.03}
        />
      </mesh>
      <mesh geometry={merged.rock} castShadow receiveShadow>
        <meshStandardMaterial
          color="#ffffff"
          map={textures.rockTex}
          vertexColors
          roughness={0.95}
          metalness={0.0}
        />
      </mesh>
      <mesh geometry={merged.walls} castShadow receiveShadow>
        <meshStandardMaterial
          color="#eae2d5"
          map={textures.concreteTex}
          roughness={0.86}
          metalness={0.03}
        />
      </mesh>
      <mesh geometry={merged.steel} castShadow receiveShadow>
        <meshStandardMaterial color="#55606c" roughness={0.68} metalness={0.28} />
      </mesh>
      <mesh geometry={merged.coral} castShadow receiveShadow>
        <meshStandardMaterial color="#c96548" roughness={0.72} metalness={0.14} />
      </mesh>
      <mesh geometry={merged.tealSign} castShadow receiveShadow>
        <meshStandardMaterial color="#467c7d" roughness={0.65} metalness={0.12} />
      </mesh>
      <mesh geometry={merged.wood} castShadow receiveShadow>
        <meshStandardMaterial
          color="#ffffff"
          map={textures.woodTex}
          roughness={0.82}
          metalness={0.02}
        />
      </mesh>
      <mesh geometry={merged.shrubs} castShadow receiveShadow>
        <meshStandardMaterial color="#758f5e" roughness={0.9} metalness={0.0} />
      </mesh>
      <mesh geometry={merged.darkTunnel} receiveShadow>
        <meshStandardMaterial
          color="#32363e"
          map={textures.concreteTex}
          roughness={0.92}
          metalness={0.05}
        />
      </mesh>
      <mesh geometry={merged.laneLines}>
        <meshStandardMaterial color="#f2e6ca" roughness={0.84} />
      </mesh>
      <mesh geometry={merged.glow}>
        <meshStandardMaterial
          color="#fff4d6"
          emissive="#ffca78"
          emissiveIntensity={1.45}
          roughness={0.3}
        />
      </mesh>

      {/* Recessed concrete service bulkhead & luminous doorway at the dead end of Hầm tối ("Cửa sáng cuối hầm tối") */}
      <group position={[292.35, HIGHWAY_EAST_Y, 123.0]}>
        {/* Recessed bulkhead jamb pillars & lintel beam */}
        <mesh position={[-0.25, 1.9, -1.55]}>
          <boxGeometry args={[0.72, 3.8, 0.56]} />
          <meshStandardMaterial color="#4d525c" roughness={0.78} metalness={0.18} />
        </mesh>
        <mesh position={[-0.25, 1.9, 1.55]}>
          <boxGeometry args={[0.72, 3.8, 0.56]} />
          <meshStandardMaterial color="#4d525c" roughness={0.78} metalness={0.18} />
        </mesh>
        <mesh position={[-0.25, 3.85, 0]}>
          <boxGeometry args={[0.85, 0.55, 3.85]} />
          <meshStandardMaterial color="#585e68" roughness={0.74} metalness={0.22} />
        </mesh>
        {/* Overhead coral caution stripe & exit bulkhead lamp hood */}
        <mesh position={[-0.62, 3.85, 0]}>
          <boxGeometry args={[0.14, 0.24, 3.55]} />
          <meshStandardMaterial color="#c96548" roughness={0.68} />
        </mesh>
        <mesh position={[-0.64, 4.25, 0]}>
          <boxGeometry args={[0.32, 0.22, 1.15]} />
          <meshStandardMaterial color="#4a5058" roughness={0.6} metalness={0.3} />
        </mesh>
        <mesh position={[-0.66, 4.12, 0]}>
          <boxGeometry args={[0.24, 0.1, 0.92]} />
          <meshStandardMaterial
            color="#fff2cc"
            emissive="#ffcf78"
            emissiveIntensity={1.6}
            roughness={0.3}
          />
        </mesh>
        {/* Flanking steel crash bollards & side conduit junction box */}
        <mesh position={[-0.82, 0.55, -2.05]}>
          <cylinderGeometry args={[0.14, 0.16, 1.1, 8]} />
          <meshStandardMaterial color="#c96548" roughness={0.68} />
        </mesh>
        <mesh position={[-0.82, 0.55, 2.05]}>
          <cylinderGeometry args={[0.14, 0.16, 1.1, 8]} />
          <meshStandardMaterial color="#c96548" roughness={0.68} />
        </mesh>
        <mesh position={[-0.28, 1.75, -2.45]}>
          <boxGeometry args={[0.28, 0.85, 0.55]} />
          <meshStandardMaterial color="#58616c" roughness={0.65} metalness={0.32} />
        </mesh>
        {/* Heavy steel door frame & warm luminous threshold */}
        <mesh position={[0, 1.75, 0]}>
          <boxGeometry args={[0.28, 3.5, 2.3]} />
          <meshStandardMaterial color="#3c3f46" roughness={0.72} metalness={0.25} />
        </mesh>
        <mesh position={[-0.12, 1.72, 0]}>
          <boxGeometry args={[0.14, 3.18, 1.85]} />
          <meshStandardMaterial
            color="#fff6e0"
            emissive="#ffd699"
            emissiveIntensity={1.65}
            roughness={0.3}
          />
        </mesh>
        {/* Floor threshold grate & warm light pool */}
        <mesh position={[-0.55, 0.03, 0]}>
          <boxGeometry args={[0.92, 0.05, 2.35]} />
          <meshStandardMaterial color="#464b54" roughness={0.62} metalness={0.4} />
        </mesh>
        <mesh position={[-2.4, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[4.6, 3.2]} />
          <meshBasicMaterial
            color="#ffe5b4"
            transparent
            opacity={0.28}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Instanced corrugated shipping containers in Khu công nghiệp */}
      <instancedMesh
        ref={containerInstRef}
        args={[geos.containerGeo, undefined, INDUSTRIAL_CONTAINERS.length]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color="#ffffff"
          map={textures.corrugatedTex}
          roughness={0.76}
          metalness={0.18}
        />
      </instancedMesh>

      {/* Instanced curved gooseneck highway & industrial streetlamps */}
      <instancedMesh
        ref={lampPostInstRef}
        args={[geos.lampPostGeo, undefined, lampPoints.length]}
        castShadow
      >
        <meshStandardMaterial color="#4b5058" roughness={0.62} metalness={0.32} />
      </instancedMesh>
      <instancedMesh
        ref={lampHeadInstRef}
        args={[geos.lampHeadGeo, undefined, lampPoints.length]}
      >
        <meshStandardMaterial
          color="#fff1cc"
          emissive="#ffd18a"
          emissiveIntensity={1.35}
          roughness={0.35}
        />
      </instancedMesh>

      {/* Instanced 3-tier hillside & perimeter pine trees */}
      <instancedMesh
        ref={pineTrunkRef}
        args={[geos.pineTrunkGeo, undefined, pineTrees.length]}
        castShadow
      >
        <meshStandardMaterial color="#735b49" roughness={0.92} />
      </instancedMesh>
      <instancedMesh
        ref={pineLowerRef}
        args={[geos.pineConeGeo, undefined, pineTrees.length]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#ffffff" vertexColors roughness={0.86} />
      </instancedMesh>
      <instancedMesh
        ref={pineMidRef}
        args={[geos.pineConeGeo, undefined, pineTrees.length]}
        castShadow
      >
        <meshStandardMaterial color="#ffffff" vertexColors roughness={0.86} />
      </instancedMesh>
      <instancedMesh
        ref={pineTopRef}
        args={[geos.pineConeGeo, undefined, pineTrees.length]}
        castShadow
      >
        <meshStandardMaterial color="#ffffff" vertexColors roughness={0.86} />
      </instancedMesh>
    </group>
  );
}
