import { useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EASTERN_PASS_RAMP } from './districtData';
import { applyVerticalGradient, createSoftRadialTexture } from './geometryHelpers';
import { createWorldMaterials } from './materials';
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

/** Guarantees consistent non-indexed attributes (position, normal, uv, color) before mergeGeometries */
function normalizeGeometry(
  raw: THREE.BufferGeometry,
  withColor = true,
  bottomHex = '#d5c7ba',
  topHex = '#ffffff',
  power = 0.85,
): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw;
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

function pushRoundedBox(
  target: THREE.BufferGeometry[],
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rotY = 0,
  bottomHex = '#cfc3b6',
  topHex = '#ffffff',
  withColor = true,
): void {
  const bevel = Math.min(0.11, Math.min(w, h, d) * 0.22);
  const g = normalizeGeometry(
    new RoundedBoxGeometry(w, h, d, 1, bevel),
    withColor,
    bottomHex,
    topHex,
  );
  if (rotY !== 0) g.rotateY(rotY);
  g.translate(x, y, z);
  target.push(g);
}

/**
 * Sculpted tapered sandstone/terracotta cliff buttress with organic facet ridges and strata vertex colors.
 * Replaces raw rectangular cliff boxes along Đèo Đông and enveloping Hầm tối.
 */
function buildSculptedCliffMass(
  x: number,
  baseY: number,
  z: number,
  rx: number,
  height: number,
  rz: number,
  seed: number,
): THREE.BufferGeometry {
  const raw = new THREE.CylinderGeometry(0.58, 1.08, height, 9, 4, false);
  const g = raw.toNonIndexed();
  raw.dispose();

  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const cBase = new THREE.Color('#7c6355');
  const cMid = new THREE.Color('#bf8968');
  const cRim = new THREE.Color('#e2c3a4');
  const cTop = new THREE.Color('#9ea979'); // subtle warm scrub-grass crown on flat cliff tops
  const cMix = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (vy + height * 0.5) / Math.max(0.1, height)));
    const angle = Math.atan2(vz, vx);

    // Organic crag undulation along cliff sides (keep top softly plateaued)
    const radial = Math.hypot(vx, vz);
    const ridge =
      radial > 0.05
        ? 1.0 +
          0.14 * Math.sin(angle * 3.0 + seed * 1.7 + t * 2.4) +
          0.08 * Math.cos(angle * 5.0 - seed * 2.3 + t * 3.1)
        : 1.0;

    const nx = vx * rx * ridge;
    const nz = vz * rz * ridge;
    const ny = vy + (radial < 0.05 && vy > 0 ? 0.45 : 0);

    pos.setXYZ(i, nx, ny, nz);
    uv.setXY(i, (angle / (Math.PI * 2) + 0.5) * 2.5, t * (height / 6.5));

    if (t > 0.94) {
      cMix.copy(cRim).lerp(cTop, 0.48);
    } else if (t < 0.48) {
      cMix.copy(cBase).lerp(cMid, t / 0.48);
    } else {
      cMix.copy(cMid).lerp(cRim, (t - 0.48) / 0.52);
    }
    colors[i * 3] = cMix.r;
    colors[i * 3 + 1] = cMix.g;
    colors[i * 3 + 2] = cMix.b;
  }

  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.translate(x, baseY + height * 0.5, z);
  g.computeVertexNormals();
  return g;
}

/**
 * Builds a continuous subdivided road ribbon sampling sampleVanZonesTerrainHeight(x, z),
 * with world-space planar UVs so asphalt texture tiles cleanly without stretching.
 */
function buildTerrainRoadStrip(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  segX: number,
  segZ: number,
  yOffset = 0,
  withColor = false,
  bottomHex = '#cbc0b2',
  topHex = '#ffffff',
): THREE.BufferGeometry {
  const w = maxX - minX;
  const d = maxZ - minZ;
  const geo = new THREE.PlaneGeometry(w, d, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate((minX + maxX) * 0.5, 0, (minZ + maxZ) * 0.5);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const pz = pos.getZ(i);
    const h = sampleVanZonesTerrainHeight(px, pz) ?? INDUSTRIAL_Y;
    pos.setY(i, h + yOffset);
    uv.setXY(i, px * 0.06, pz * 0.06);
  }
  geo.computeVertexNormals();
  return normalizeGeometry(geo, withColor, bottomHex, topHex);
}

/**
 * Builds a continuous sloped masonry embankment skirt underneath the Mountain Pass road
 * whose top vertices hug sampleVanZonesTerrainHeight(x, z) - 0.14 seamlessly (zero steps poking through asphalt!).
 */
function buildPassEmbankmentSkirt(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const zMin = EASTERN_PASS_RAMP.endZ;
  const zMax = 114.2;
  const segs = 22;
  const xL = 168.1;
  const xR = 182.9;
  const baseY = -5.6;

  const positions: number[] = [];
  const uvs: number[] = [];

  const pushQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    u0: number,
    u1: number,
    v0: number,
    v1: number,
  ) => {
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    uvs.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  };

  for (let i = 0; i < segs; i++) {
    const z0 = zMin + ((zMax - zMin) * i) / segs;
    const z1 = zMin + ((zMax - zMin) * (i + 1)) / segs;
    const y0 = (sampleVanZonesTerrainHeight(175.5, z0) ?? 4.0) - 0.14;
    const y1 = (sampleVanZonesTerrainHeight(175.5, z1) ?? 4.0) - 0.14;
    const u0 = z0 * 0.12;
    const u1 = z1 * 0.12;

    // East outer cliff-side wall (+X normal)
    pushQuad([xR, baseY, z0], [xR, baseY, z1], [xR, y1, z1], [xR, y0, z0], u0, u1, 0, 1);
    // West wall (-X normal)
    pushQuad([xL, baseY, z1], [xL, baseY, z0], [xL, y0, z0], [xL, y1, z1], u1, u0, 0, 1);
  }

  const skirtGeo = new THREE.BufferGeometry();
  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  skirtGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  skirtGeo.computeVertexNormals();
  parts.push(applyVerticalGradient(skirtGeo, '#948676', '#d8cbb9', 0.82));

  // Summit plateau masonry foundation cleanly recessed below PASS_SUMMIT_Y & clear of x=194 viaduct slope
  const sumTop = PASS_SUMMIT_Y - 0.55;
  const sumH = sumTop - baseY;
  pushRoundedBox(
    parts,
    25.4,
    sumH,
    19.6,
    180.5,
    baseY + sumH * 0.5,
    123.0,
    0,
    '#948676',
    '#d6c8b6',
    true,
  );
  return parts;
}

function finalizeMerged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (parts.length === 0) return new THREE.BoxGeometry(0.01, 0.01, 0.01);
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  return merged ?? new THREE.BoxGeometry(0.01, 0.01, 0.01);
}

interface VanZonesProps {
  visible?: boolean;
}

/**
 * Renders the three van-tier zones in ~20 draw calls with stylized textured materials:
 * 1. Đèo Đông (Mountain Pass): sculpted sandstone cliffs, hillside pines, solid masonry embankment,
 *    beveled guardrails, and detailed Trạm gác Đèo Đông.
 * 2. Đường cao tốc (Elevated Highway) & Hầm tối (Dark Tunnel): textured asphalt viaduct with
 *    flared bridge pier capitals over Sông Chiều, concrete tunnel arch ribs, warm amber cat-eyes,
 *    and the single luminous doorway at the dead end ("Cửa sáng cuối hầm tối").
 * 3. Khu công nghiệp (Industrial Area): weathered concrete harbour yard, stark windowless
 *    Kho không biển hiệu (with pilasters & rolling shutter hood, zero signage), corrugated steel
 *    containers & sheds, twin silos with overhead catwalk, quay bollards, and warm sodium lamps.
 */
export function VanZones({ visible = true }: VanZonesProps) {
  const { gl } = useThree();
  const materials = useMemo(
    () => createWorldMaterials(gl.capabilities.getMaxAnisotropy()),
    [gl],
  );

  const containerInstRef = useRef<THREE.InstancedMesh>(null);
  const pineTrunkRef = useRef<THREE.InstancedMesh>(null);
  const pineLowerRef = useRef<THREE.InstancedMesh>(null);
  const pineUpperRef = useRef<THREE.InstancedMesh>(null);
  const lampPostInstRef = useRef<THREE.InstancedMesh>(null);
  const lampHeadInstRef = useRef<THREE.InstancedMesh>(null);
  const lampHaloInstRef = useRef<THREE.InstancedMesh>(null);
  const groundAoRef = useRef<THREE.InstancedMesh>(null);

  const geos = useMemo(() => {
    const containerBox = new RoundedBoxGeometry(1, 1, 1, 1, 0.045);
    const pineTrunk = applyVerticalGradient(
      new THREE.CylinderGeometry(0.22, 0.38, 1, 7),
      '#8f7865',
      '#e2d0be',
      0.8,
    );
    const pineCone = applyVerticalGradient(
      new THREE.ConeGeometry(1, 1, 7),
      '#8e9e79',
      '#ffffff',
      0.7,
    );
    const lampPost = new THREE.CylinderGeometry(0.085, 0.135, 6.4, 7);
    const lampHead = new RoundedBoxGeometry(0.85, 0.2, 0.36, 1, 0.04);
    const haloPlane = new THREE.PlaneGeometry(2.4, 2.4);
    const aoPlane = new THREE.PlaneGeometry(1, 1);
    aoPlane.rotateX(-Math.PI / 2);
    return { containerBox, pineTrunk, pineCone, lampPost, lampHead, haloPlane, aoPlane };
  }, []);

  const customMats = useMemo(() => {
    const haloTex = createSoftRadialTexture(
      'rgba(255,222,158,0.52)',
      'rgba(255,192,108,0.16)',
      'rgba(255,180,90,0.0)',
      64,
    );
    const lampHalo = new THREE.MeshBasicMaterial({
      map: haloTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const spillTex = createSoftRadialTexture(
      'rgba(255,228,176,0.44)',
      'rgba(255,212,142,0.16)',
      'rgba(255,200,120,0.0)',
      64,
    );
    const doorSpill = new THREE.MeshBasicMaterial({
      map: spillTex,
      transparent: true,
      depthWrite: false,
    });
    const tunnelDark = new THREE.MeshStandardMaterial({
      color: '#1e1f24',
      roughness: 0.96,
      metalness: 0.04,
      vertexColors: true,
    });
    const steelRoof = new THREE.MeshStandardMaterial({
      color: '#5b636e',
      map: materials.corrugatedMetal.map,
      roughness: 0.74,
      metalness: 0.24,
      vertexColors: true,
    });
    const accentCoral = new THREE.MeshStandardMaterial({
      color: '#c96d4f',
      roughness: 0.76,
      metalness: 0.08,
      vertexColors: true,
    });
    const catEyeGlow = new THREE.MeshStandardMaterial({
      color: '#ffebd0',
      emissive: '#ffb964',
      emissiveIntensity: 1.45,
      roughness: 0.3,
    });
    return { lampHalo, doorSpill, tunnelDark, steelRoof, accentCoral, catEyeGlow };
  }, [materials.corrugatedMetal.map]);

  const merged = useMemo(() => {
    const asphaltParts: THREE.BufferGeometry[] = [];
    const concreteParts: THREE.BufferGeometry[] = [];
    const rockParts: THREE.BufferGeometry[] = [];
    const wallParts: THREE.BufferGeometry[] = [];
    const roofParts: THREE.BufferGeometry[] = [];
    const accentParts: THREE.BufferGeometry[] = [];
    const darkTunnelParts: THREE.BufferGeometry[] = [];
    const laneLineParts: THREE.BufferGeometry[] = [];
    const catEyeParts: THREE.BufferGeometry[] = [];

    // 1. Continuous textured asphalt road surfaces
    asphaltParts.push(
      buildTerrainRoadStrip(168.4, 182.6, EASTERN_PASS_RAMP.endZ, 114.2, 2, 24, 0.015),
      buildTerrainRoadStrip(168.4, 194.2, 113.8, 132.4, 6, 4, 0.015),
      buildTerrainRoadStrip(193.8, 265.0, 113.8, 132.4, 18, 2, 0.015),
      buildTerrainRoadStrip(264.2, 293.0, 115.6, 130.4, 6, 2, 0.02),
      buildTerrainRoadStrip(237.8, 254.2, 67.8, 114.2, 2, 16, 0.015),
    );

    // Solid grounded stone masonry skirt beneath Đèo Đông & summit overlook
    concreteParts.push(...buildPassEmbankmentSkirt());

    // Viaduct deck structural girders & underside concrete slabs
    concreteParts.push(
      buildTerrainRoadStrip(193.6, 266.0, 112.8, 133.4, 12, 2, -0.82, true, '#aba092', '#d7cbbd'),
      buildTerrainRoadStrip(236.8, 255.2, 68.0, 113.8, 2, 10, -0.72, true, '#aba092', '#d7cbbd'),
    );
    // Viaduct side fascia edge beams
    for (let vx = 198; vx <= 262; vx += 16) {
      const deckY = sampleVanZonesTerrainHeight(vx, 123) ?? HIGHWAY_EAST_Y;
      pushRoundedBox(concreteParts, 16.2, 0.92, 0.72, vx, deckY - 0.36, 113.2, 0, '#9f9385', '#dbd0c2');
      pushRoundedBox(concreteParts, 16.2, 0.92, 0.72, vx, deckY - 0.36, 132.8, 0, '#9f9385', '#dbd0c2');

      // Flared water-cut footings, chamfered bridge piers & structural hammerhead pier capitals
      const pierH = deckY - -5.5;
      for (const pz of [116.4, 129.6]) {
        pushRoundedBox(concreteParts, 3.2, 1.5, 3.2, vx, -4.95, pz, 0, '#8d8276', '#bab0a3');
        pushRoundedBox(concreteParts, 2.2, pierH, 2.2, vx, -5.5 + pierH * 0.5, pz, 0, '#9b9084', '#d8cdc0');
        // Flared pier capital collar
        pushRoundedBox(concreteParts, 3.1, 0.9, 3.1, vx, deckY - 1.55, pz, 0, '#a69a8d', '#dfd4c7');
      }
      // Crossbeam girder joining twin piers
      pushRoundedBox(concreteParts, 2.8, 1.15, 17.4, vx, deckY - 1.05, 123.0, 0, '#a29688', '#dcd0c2');
    }

    // Off-ramp support piers with flared capitals
    for (let pz = 76; pz <= 106; pz += 15) {
      const deckY = sampleVanZonesTerrainHeight(246, pz) ?? 4.5;
      const pierH = Math.max(1.4, deckY - -5.2);
      for (const px of [240.5, 251.5]) {
        pushRoundedBox(concreteParts, 2.0, pierH, 2.0, px, -5.2 + pierH * 0.5, pz, 0, '#9b9084', '#d8cdc0');
        pushRoundedBox(concreteParts, 2.7, 0.75, 2.7, px, deckY - 1.2, pz, 0, '#a69a8d', '#dfd4c7');
      }
      pushRoundedBox(concreteParts, 14.4, 0.95, 2.4, 246.0, deckY - 0.85, pz, 0, '#a29688', '#dcd0c2');
    }

    // Crisp road center dashes + outer edge shoulder stripes
    const addFlatMark = (w: number, d: number, x: number, y: number, z: number) => {
      const g = normalizeGeometry(new THREE.PlaneGeometry(w, d), false);
      g.rotateX(-Math.PI / 2);
      g.translate(x, y, z);
      laneLineParts.push(g);
    };
    for (let lx = 196; lx <= 286; lx += 8.0) {
      const ly = (sampleVanZonesTerrainHeight(lx, 123) ?? HIGHWAY_EAST_Y) + 0.04;
      addFlatMark(4.0, 0.24, lx, ly, 123.0);
    }
    for (let lz = 50; lz <= 112; lz += 8.0) {
      const ly = (sampleVanZonesTerrainHeight(175.5, lz) ?? 5.0) + 0.04;
      addFlatMark(0.24, 3.6, 175.5, ly, lz);
    }
    for (let lz = 72; lz <= 108; lz += 8.0) {
      const ly = (sampleVanZonesTerrainHeight(246, lz) ?? 4.0) + 0.04;
      addFlatMark(0.24, 3.6, 246.0, ly, lz);
    }
    // Loading bay rectangular markings in Khu công nghiệp (Kho không biển hiệu & Bãi container số 9)
    addFlatMark(0.22, 10.0, 239.2, INDUSTRIAL_Y + 0.055, 4.0);
    addFlatMark(0.22, 10.0, 244.6, INDUSTRIAL_Y + 0.055, 4.0);
    addFlatMark(5.4, 0.22, 241.9, INDUSTRIAL_Y + 0.055, -1.0);
    addFlatMark(5.4, 0.22, 241.9, INDUSTRIAL_Y + 0.055, 9.0);
    addFlatMark(0.22, 9.0, 261.2, INDUSTRIAL_Y + 0.055, -12.0);
    addFlatMark(0.22, 9.0, 266.2, INDUSTRIAL_Y + 0.055, -12.0);

    // Mountain Pass guardrails, sculpted West sandstone cliffs & summit chevron markers
    for (let gz = 48; gz <= 112; gz += 5.5) {
      const gy = sampleVanZonesTerrainHeight(175.5, gz) ?? 4.0;
      pushRoundedBox(concreteParts, 0.72, 1.05, 4.9, 183.1, gy + 0.45, gz, 0, '#a89c8e', '#e5dacb');
      // Subtle top stone coping post between guardrail blocks
      pushRoundedBox(accentParts, 0.42, 0.26, 0.42, 183.1, gy + 1.04, gz, 0, '#b96449', '#e49c7c');
    }

    // Sculpted layered sandstone cliffs flanking the West side of Đèo Đông & summit ridge
    const cliffSpecs: Array<[number, number, number, number, number, number, number]> = [
      [158.5, -5.2, 52, 8.8, 13.5, 9.2, 1],
      [157.0, -5.0, 64, 10.2, 17.5, 10.5, 2],
      [159.5, -4.5, 76, 8.5, 19.8, 9.8, 3],
      [156.5, -4.0, 89, 10.8, 22.8, 11.4, 4],
      [158.8, -3.5, 102, 9.2, 24.5, 10.2, 5],
      [156.0, -3.5, 116, 11.5, 26.2, 12.2, 6],
      [157.5, -3.5, 131, 10.5, 24.5, 11.6, 7],
      [148.0, -5.6, 72, 11.0, 15.5, 13.0, 8],
      [147.0, -5.6, 98, 12.0, 19.0, 14.0, 9],
      [148.5, -5.6, 122, 11.5, 21.0, 13.5, 10],
    ];
    for (const [cx, cy, cz, rx, h, rz, seed] of cliffSpecs) {
      rockParts.push(buildSculptedCliffMass(cx, cy, cz, rx, h, rz, seed));
    }

    // Summit & highway concrete parapet barriers with coral-terracotta curve reflector caps
    for (let hx = 172; hx <= 262; hx += 10) {
      const hy = sampleVanZonesTerrainHeight(hx, 123) ?? HIGHWAY_EAST_Y;
      pushRoundedBox(concreteParts, 9.6, 1.05, 0.72, hx, hy + 0.48, 132.7, 0, '#a89c8e', '#e5dacb');
      if (hx < 234 || hx > 256) {
        pushRoundedBox(concreteParts, 9.6, 1.05, 0.72, hx, hy + 0.48, 113.3, 0, '#a89c8e', '#e5dacb');
      }
    }
    // Summit turn chevron guide posts along the outer bend (z = 132.4)
    for (let cx = 172; cx <= 192; cx += 4.8) {
      pushRoundedBox(accentParts, 0.45, 0.65, 0.22, cx, PASS_SUMMIT_Y + 1.25, 132.5, 0, '#bd6448', '#eb9c7a');
    }

    // Off-ramp concrete guardrails
    for (let rz = 71; rz <= 110; rz += 6.5) {
      const ry = sampleVanZonesTerrainHeight(246, rz) ?? 4.5;
      pushRoundedBox(concreteParts, 0.65, 0.95, 6.2, 237.2, ry + 0.45, rz, 0, '#a89c8e', '#e5dacb');
      pushRoundedBox(concreteParts, 0.65, 0.95, 6.2, 254.8, ry + 0.45, rz, 0, '#a89c8e', '#e5dacb');
    }

    // 2. Dark Tunnel Vault (Hầm tối) at East end of Highway (x = 264..294, z = 115.5..130.5)
    pushRoundedBox(darkTunnelParts, 30.0, 6.8, 2.2, 279.0, HIGHWAY_EAST_Y + 3.4, 114.5, 0, '#16171b', '#26282e');
    pushRoundedBox(darkTunnelParts, 30.0, 6.8, 2.2, 279.0, HIGHWAY_EAST_Y + 3.4, 131.5, 0, '#16171b', '#26282e');
    pushRoundedBox(darkTunnelParts, 30.0, 1.8, 19.2, 279.0, HIGHWAY_EAST_Y + 6.9, 123.0, 0, '#18191e', '#26282f');
    pushRoundedBox(darkTunnelParts, 2.4, 7.2, 18.8, 293.6, HIGHWAY_EAST_Y + 3.4, 123.0, 0, '#141519', '#22242a');

    // Interior concrete arch ribs & warm amber cat-eye road studs leading toward Cửa sáng cuối hầm tối
    for (let tx = 268; tx <= 288; tx += 5.0) {
      pushRoundedBox(darkTunnelParts, 0.65, 6.4, 0.55, tx, HIGHWAY_EAST_Y + 3.2, 115.7, 0, '#23252c', '#363942');
      pushRoundedBox(darkTunnelParts, 0.65, 6.4, 0.55, tx, HIGHWAY_EAST_Y + 3.2, 130.3, 0, '#23252c', '#363942');
      pushRoundedBox(darkTunnelParts, 0.65, 0.55, 15.0, tx, HIGHWAY_EAST_Y + 5.85, 123.0, 0, '#23252c', '#363942');
      // Subtle low amber cat-eye reflector studs hugging the tunnel base curbs
      pushRoundedBox(catEyeParts, 0.34, 0.14, 0.16, tx, HIGHWAY_EAST_Y + 0.14, 116.05, 0, '#ffd088', '#fff5dc', false);
      pushRoundedBox(catEyeParts, 0.34, 0.14, 0.16, tx, HIGHWAY_EAST_Y + 0.14, 129.95, 0, '#ffd088', '#fff5dc', false);
    }

    // Architectural portal arch collar at tunnel entrance (x = 264)
    pushRoundedBox(concreteParts, 2.1, 8.4, 2.8, 264.0, HIGHWAY_EAST_Y + 4.0, 114.2, 0, '#a39789', '#e0d5c6');
    pushRoundedBox(concreteParts, 2.1, 8.4, 2.8, 264.0, HIGHWAY_EAST_Y + 4.0, 131.8, 0, '#a39789', '#e0d5c6');
    pushRoundedBox(concreteParts, 2.5, 2.4, 21.0, 264.0, HIGHWAY_EAST_Y + 7.5, 123.0, 0, '#a39789', '#e4d9ca');
    pushRoundedBox(accentParts, 0.35, 1.4, 0.55, 262.9, HIGHWAY_EAST_Y + 1.1, 115.2, 0, '#bd6448', '#ea9b79');
    pushRoundedBox(accentParts, 0.35, 1.4, 0.55, 262.9, HIGHWAY_EAST_Y + 1.1, 130.8, 0, '#bd6448', '#ea9b79');

    // Sculpted rocky mountain hill enveloping the dark tunnel portal (replaces blocky rectangle mound)
    const tunnelHills: Array<[number, number, number, number, number, number, number]> = [
      [281.5, HIGHWAY_EAST_Y + 6.4, 123.0, 18.5, 15.5, 17.5, 21],
      [279.0, HIGHWAY_EAST_Y - 5.5, 104.5, 14.5, 19.5, 11.5, 22],
      [279.0, HIGHWAY_EAST_Y - 5.5, 141.5, 14.5, 19.5, 11.5, 23],
      [298.5, HIGHWAY_EAST_Y - 5.5, 123.0, 13.5, 23.5, 18.0, 24],
    ];
    for (const [cx, cy, cz, rx, h, rz, seed] of tunnelHills) {
      rockParts.push(buildSculptedCliffMass(cx, cy, cz, rx, h, rz, seed));
    }

    // 3. Industrial Area weathered concrete yard slab & perimeter walls (x = 207..287, z = -30..69)
    pushRoundedBox(concreteParts, 80.5, 6.8, 99.5, 247.0, INDUSTRIAL_Y - 3.4, 19.5, 0, '#8d8378', '#d5c9b8');
    // Riverfront quay wall + mooring bollards overlooking Sông Chiều
    pushRoundedBox(concreteParts, 1.2, 1.35, 99.5, 207.2, INDUSTRIAL_Y + 0.62, 19.5, 0, '#9d9184', '#dfd4c4');
    for (let bz = -22; bz <= 60; bz += 12) {
      pushRoundedBox(roofParts, 0.52, 0.85, 0.52, 207.2, INDUSTRIAL_Y + 1.55, bz, 0, '#464d56', '#727b86');
    }
    pushRoundedBox(concreteParts, 1.2, 2.2, 99.5, 286.8, INDUSTRIAL_Y + 1.05, 19.5, 0, '#9d9184', '#dfd4c4');
    pushRoundedBox(concreteParts, 80.0, 2.2, 1.2, 247.0, INDUSTRIAL_Y + 1.05, -29.8, 0, '#9d9184', '#dfd4c4');
    pushRoundedBox(concreteParts, 30.5, 1.8, 1.2, 222.0, INDUSTRIAL_Y + 0.85, 68.8, 0, '#9d9184', '#dfd4c4');
    pushRoundedBox(concreteParts, 32.0, 1.8, 1.2, 270.8, INDUSTRIAL_Y + 0.85, 68.8, 0, '#9d9184', '#dfd4c4');

    // Yard textured asphalt circulation lanes
    asphaltParts.push(
      buildTerrainRoadStrip(239.0, 253.0, -27.0, 65.0, 2, 10, 0.025),
      buildTerrainRoadStrip(241.0, 271.0, -19.0, -5.0, 4, 2, 0.025),
      buildTerrainRoadStrip(233.0, 255.0, -4.0, 12.0, 3, 2, 0.025),
    );

    // Industrial buildings + Trạm gác Đèo Đông with plinths, pilasters, fascia trims & vents
    for (const b of INDUSTRIAL_BUILDINGS) {
      const baseY = sampleVanZonesTerrainHeight(b.x, b.z) ?? INDUSTRIAL_Y;
      // Grounded concrete foundation plinth
      pushRoundedBox(concreteParts, b.w + 0.45, 0.85, b.d + 0.45, b.x, baseY + 0.36, b.z, 0, '#95897d', '#c7bbb0');
      // Main plastered concrete wall body
      pushRoundedBox(wallParts, b.w, b.h, b.d, b.x, baseY + b.h * 0.5, b.z, 0, '#d6cab9', '#f7f1e6');

      if (b.id === 'pass_overlook_booth') {
        // Trạm gác Đèo Đông: overhanging terracotta fascia roof, porch step & raised boom gate arm
        pushRoundedBox(accentParts, b.w + 1.35, 0.48, b.d + 1.35, b.x + 0.25, baseY + b.h + 0.22, b.z, 0, '#a3563e', '#d67b5c');
        pushRoundedBox(concreteParts, 1.1, 0.22, 2.4, b.x + b.w * 0.5 + 0.5, baseY + 0.11, b.z, 0, '#9d9184', '#d8cdc0');
        // Raised barrier post & angled arm right beside booth
        pushRoundedBox(roofParts, 0.36, 1.2, 0.36, b.x + b.w * 0.5 + 0.65, baseY + 0.6, b.z - 2.4, 0, '#444a53', '#6b737f');
        const arm = normalizeGeometry(new RoundedBoxGeometry(0.14, 3.6, 0.14, 1, 0.03), true, '#bd6448', '#f0d5be');
        arm.rotateZ(-0.28);
        arm.translate(b.x + b.w * 0.5 + 1.05, baseY + 2.45, b.z - 2.4);
        accentParts.push(arm);
      } else if (b.roofType === 'pitched') {
        // Pitched corrugated shed roof with skylight ridge monitor
        pushRoundedBox(roofParts, b.w + 0.85, 0.55, b.d + 0.85, b.x, baseY + b.h + 0.26, b.z, 0, '#4f5761', '#77808b');
        pushRoundedBox(roofParts, b.w * 0.72, 1.15, b.d * 0.34, b.x, baseY + b.h + 1.05, b.z, 0, '#5a636e', '#86909c');
      } else {
        // Flat industrial parapet & steel roof deck
        pushRoundedBox(roofParts, b.w + 0.7, 0.62, b.d + 0.7, b.x, baseY + b.h + 0.3, b.z, 0, '#495059', '#6c7580');
        // Low metal rooftop exhaust vents
        pushRoundedBox(roofParts, 2.0, 0.9, 2.0, b.x - b.w * 0.22, baseY + b.h + 0.95, b.z - b.d * 0.22, 0, '#555d67', '#838c96');
        pushRoundedBox(roofParts, 1.6, 0.75, 1.6, b.x + b.w * 0.2, baseY + b.h + 0.88, b.z + b.d * 0.22, 0, '#555d67', '#838c96');
      }

      // Rhythmic vertical structural wall pilasters on the large industrial halls (clean architectural depth, zero signage!)
      if (b.id !== 'pass_overlook_booth') {
        const pilCount = 4;
        for (let k = 0; k < pilCount; k++) {
          const pz = b.z - b.d * 0.42 + (k / (pilCount - 1)) * (b.d * 0.84);
          pushRoundedBox(concreteParts, 0.48, b.h, 0.55, b.x + b.w * 0.5 + 0.08, baseY + b.h * 0.5, pz, 0, '#b0a496', '#dfd5c8');
        }
      }
    }

    // Blank steel rolling shutter + cantilevered rain hood + rubber dock bumpers on Kho không biển hiệu
    // (Strictly windowless & zero signage per docs/bible.md!)
    pushRoundedBox(roofParts, 0.34, 4.4, 5.2, 236.58, INDUSTRIAL_Y + 2.2, 4.0, 0, '#464d56', '#69727d');
    for (let ry = 0.7; ry <= 3.9; ry += 0.65) {
      pushRoundedBox(concreteParts, 0.4, 0.09, 5.0, 236.64, INDUSTRIAL_Y + ry, 4.0, 0, '#9c9286', '#cfc4b7');
    }
    // Steel loading canopy hood & coral-terracotta dock bumper posts flanking the blank shutter
    pushRoundedBox(roofParts, 1.9, 0.24, 6.2, 237.45, INDUSTRIAL_Y + 4.72, 4.0, 0, '#454c55', '#6b747f');
    pushRoundedBox(accentParts, 0.32, 1.25, 0.32, 237.0, INDUSTRIAL_Y + 0.62, 1.15, 0, '#a85940', '#db8466');
    pushRoundedBox(accentParts, 0.32, 1.25, 0.32, 237.0, INDUSTRIAL_Y + 0.62, 6.85, 0, '#a85940', '#db8466');

    // Industrial yard shipping pallets & steel drums tucked safely beside shed corners
    const palletSpots: Array<[number, number]> = [
      [235.6, -15.0],
      [235.6, -12.6],
      [235.2, 34.5],
      [268.2, -16.5],
    ];
    for (const [px, pz] of palletSpots) {
      pushRoundedBox(accentParts, 1.45, 0.26, 1.45, px, INDUSTRIAL_Y + 0.13, pz, 0.08, '#916c4d', '#c59970');
      pushRoundedBox(wallParts, 1.15, 0.95, 1.15, px, INDUSTRIAL_Y + 0.72, pz, -0.05, '#c8a074', '#e5c195');
    }

    // Tall industrial cylindrical silos + structural rings + overhead connecting pipe catwalk
    for (const silo of INDUSTRIAL_SILOS) {
      const cyl = normalizeGeometry(
        new THREE.CylinderGeometry(silo.radius, silo.radius, silo.height, 14),
        true,
        '#a89e92',
        '#e5dbd0',
      );
      cyl.translate(silo.x, INDUSTRIAL_Y + silo.height * 0.5, silo.z);
      concreteParts.push(cyl);

      // Horizontal steel stiffening rings
      for (const ringFrac of [0.32, 0.66, 0.96]) {
        const ring = normalizeGeometry(
          new THREE.CylinderGeometry(silo.radius + 0.16, silo.radius + 0.16, 0.24, 14),
          true,
          '#4a515a',
          '#757f8a',
        );
        ring.translate(silo.x, INDUSTRIAL_Y + silo.height * ringFrac, silo.z);
        roofParts.push(ring);
      }

      const cap = normalizeGeometry(
        new THREE.CylinderGeometry(silo.radius * 0.58, silo.radius + 0.18, 1.35, 14),
        true,
        '#4c545e',
        '#7d8792',
      );
      cap.translate(silo.x, INDUSTRIAL_Y + silo.height + 0.65, silo.z);
      roofParts.push(cap);
    }
    // Overhead steel pipe bridge linking twin South-East silos ((276, 54) <-> (267, 56))
    pushRoundedBox(roofParts, 9.6, 0.45, 1.2, 271.5, INDUSTRIAL_Y + 11.4, 55.0, -0.22, '#49505a', '#747e8a');
    pushRoundedBox(accentParts, 9.8, 0.32, 0.32, 271.5, INDUSTRIAL_Y + 12.15, 55.0, -0.22, '#ad5e44', '#de8b6b');

    return {
      asphalt: finalizeMerged(asphaltParts),
      concrete: finalizeMerged(concreteParts),
      rock: finalizeMerged(rockParts),
      walls: finalizeMerged(wallParts),
      roofs: finalizeMerged(roofParts),
      accents: finalizeMerged(accentParts),
      darkTunnel: finalizeMerged(darkTunnelParts),
      laneLines: finalizeMerged(laneLineParts),
      catEyes: finalizeMerged(catEyeParts),
    };
  }, []);

  // Roadside mountain pines & cypress perched along Đèo Đông cliffs and tunnel hill
  const mountainPines = useMemo(() => {
    const spots: Array<{ x: number; y: number; z: number; scale: number }> = [
      { x: 162.0, y: 3.4, z: 51, scale: 1.05 },
      { x: 160.5, y: 5.2, z: 61, scale: 1.2 },
      { x: 163.2, y: 6.5, z: 71, scale: 0.95 },
      { x: 160.2, y: 8.8, z: 83, scale: 1.3 },
      { x: 162.8, y: 10.6, z: 95, scale: 1.15 },
      { x: 160.0, y: 12.2, z: 107, scale: 1.25 },
      { x: 158.8, y: 14.5, z: 120, scale: 1.35 },
      { x: 161.2, y: 13.8, z: 134, scale: 1.1 },
      { x: 152.5, y: 9.2, z: 68, scale: 1.4 },
      { x: 151.0, y: 12.5, z: 92, scale: 1.45 },
      { x: 152.5, y: 14.2, z: 118, scale: 1.35 },
      // Tunnel hill pines framing the hillside above Hầm tối
      { x: 270.0, y: HIGHWAY_EAST_Y + 9.2, z: 112.0, scale: 1.25 },
      { x: 275.5, y: HIGHWAY_EAST_Y + 12.4, z: 116.5, scale: 1.35 },
      { x: 282.5, y: HIGHWAY_EAST_Y + 14.0, z: 122.0, scale: 1.45 },
      { x: 276.0, y: HIGHWAY_EAST_Y + 11.8, z: 131.5, scale: 1.2 },
      { x: 269.5, y: HIGHWAY_EAST_Y + 8.8, z: 135.5, scale: 1.15 },
      { x: 288.0, y: HIGHWAY_EAST_Y + 12.5, z: 114.0, scale: 1.3 },
      { x: 288.5, y: HIGHWAY_EAST_Y + 12.0, z: 132.5, scale: 1.25 },
    ];
    return spots;
  }, []);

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
      { x: 237.4, y: INDUSTRIAL_Y, z: 12.5, rotY: 0 },
      { x: 237.4, y: INDUSTRIAL_Y, z: -4.5, rotY: 0 },
      { x: 256.0, y: INDUSTRIAL_Y, z: -22.0, rotY: Math.PI },
      { x: 256.0, y: INDUSTRIAL_Y, z: 20.0, rotY: Math.PI },
      { x: 256.0, y: INDUSTRIAL_Y, z: 50.0, rotY: Math.PI },
    );
    return pts;
  }, []);

  const totalAoCount = INDUSTRIAL_BUILDINGS.length + INDUSTRIAL_CONTAINERS.length;

  useEffect(() => {
    const sync = (m: THREE.InstancedMesh | null) => {
      if (!m) return;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    };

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
      sync(containerInstRef.current);
    }

    const pinePalette = ['#5e7858', '#68835e', '#536d52', '#738d62'];
    if (pineTrunkRef.current && pineLowerRef.current && pineUpperRef.current) {
      mountainPines.forEach((p, i) => {
        const sc = p.scale;
        _dummy.position.set(p.x, p.y + 1.0 * sc, p.z);
        _dummy.rotation.set(0, i * 1.1, 0);
        _dummy.scale.set(sc, 2.2 * sc, sc);
        _dummy.updateMatrix();
        pineTrunkRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(p.x, p.y + 2.85 * sc, p.z);
        _dummy.scale.set(1.65 * sc, 2.9 * sc, 1.65 * sc);
        _dummy.updateMatrix();
        pineLowerRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(pinePalette[i % pinePalette.length]);
        pineLowerRef.current!.setColorAt(i, _color);

        _dummy.position.set(p.x, p.y + 4.45 * sc, p.z);
        _dummy.scale.set(1.18 * sc, 2.35 * sc, 1.18 * sc);
        _dummy.updateMatrix();
        pineUpperRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(pinePalette[(i + 1) % pinePalette.length]).offsetHSL(0.01, 0.03, 0.04);
        pineUpperRef.current!.setColorAt(i, _color);
      });
      sync(pineTrunkRef.current);
      sync(pineLowerRef.current);
      sync(pineUpperRef.current);
    }

    if (lampPostInstRef.current && lampHeadInstRef.current && lampHaloInstRef.current) {
      lampPoints.forEach((p, i) => {
        _dummy.position.set(p.x, p.y + 3.2, p.z);
        _dummy.rotation.set(0, p.rotY, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        lampPostInstRef.current!.setMatrixAt(i, _dummy.matrix);

        const armX = Math.sin(p.rotY) * 0.55;
        const armZ = Math.cos(p.rotY) * 0.55;
        _dummy.position.set(p.x + armX, p.y + 6.32, p.z + armZ);
        _dummy.rotation.set(0, p.rotY, 0);
        _dummy.updateMatrix();
        lampHeadInstRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(p.x + armX, p.y + 6.18, p.z + armZ);
        _dummy.rotation.set(0, p.rotY + Math.PI * 0.25, 0);
        _dummy.updateMatrix();
        lampHaloInstRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      sync(lampPostInstRef.current);
      sync(lampHeadInstRef.current);
      sync(lampHaloInstRef.current);
    }

    if (groundAoRef.current) {
      let idx = 0;
      for (const b of INDUSTRIAL_BUILDINGS) {
        const baseY = sampleVanZonesTerrainHeight(b.x, b.z) ?? INDUSTRIAL_Y;
        _dummy.position.set(b.x, baseY + 0.04, b.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(b.w * 1.18, 1, b.d * 1.18);
        _dummy.updateMatrix();
        groundAoRef.current.setMatrixAt(idx++, _dummy.matrix);
      }
      for (const c of INDUSTRIAL_CONTAINERS) {
        _dummy.position.set(c.x, INDUSTRIAL_Y + 0.04, c.z);
        _dummy.rotation.set(0, c.rotY, 0);
        _dummy.scale.set(c.w * 1.22, 1, c.d * 1.28);
        _dummy.updateMatrix();
        groundAoRef.current.setMatrixAt(idx++, _dummy.matrix);
      }
      sync(groundAoRef.current);
    }
  }, [lampPoints, mountainPines]);

  useEffect(() => {
    return () => {
      materials.dispose();
      Object.values(merged).forEach((g) => g.dispose());
      Object.values(geos).forEach((g) => g.dispose());
      customMats.lampHalo.map?.dispose();
      customMats.doorSpill.map?.dispose();
      Object.values(customMats).forEach((m) => m.dispose());
    };
  }, [materials, merged, geos, customMats]);

  return (
    <group name="VanZones" visible={visible}>
      <mesh geometry={merged.asphalt} material={materials.road} receiveShadow />
      <mesh geometry={merged.concrete} material={materials.concrete} castShadow receiveShadow />
      <mesh geometry={merged.rock} material={materials.rockStrata} castShadow receiveShadow />
      <mesh geometry={merged.walls} material={materials.buildingWall} castShadow receiveShadow />
      <mesh geometry={merged.roofs} material={customMats.steelRoof} castShadow receiveShadow />
      <mesh geometry={merged.accents} material={customMats.accentCoral} castShadow receiveShadow />
      <mesh geometry={merged.darkTunnel} material={customMats.tunnelDark} receiveShadow />
      <mesh geometry={merged.laneLines} material={materials.roadMark} />
      <mesh geometry={merged.catEyes} material={customMats.catEyeGlow} />

      {/* Warm service window on Trạm gác Đèo Đông facing the overlook road */}
      <mesh position={[168.54, PASS_SUMMIT_Y + 2.15, 127.0]} rotation={[0, Math.PI * 0.5, 0]}>
        <planeGeometry args={[2.3, 1.3]} />
        <primitive object={materials.windowGlass} attach="material" />
      </mesh>

      {/* Single luminous doorway at the dead end of the dark highway tunnel ("Cửa sáng cuối hầm tối") */}
      <group position={[292.35, HIGHWAY_EAST_Y, 123.0]}>
        <mesh position={[0, 1.75, 0]}>
          <boxGeometry args={[0.3, 3.55, 2.38]} />
          <meshStandardMaterial color="#3c3a3e" roughness={0.72} metalness={0.22} />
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
        <mesh
          position={[-2.4, 0.035, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={customMats.doorSpill}
        >
          <planeGeometry args={[5.4, 4.2]} />
        </mesh>
      </group>

      {/* Ground contact AO pads under buildings & containers */}
      <instancedMesh
        ref={groundAoRef}
        args={[geos.aoPlane, materials.groundAo, totalAoCount]}
      />

      {/* Instanced ribbed corrugated shipping containers in Khu công nghiệp */}
      <instancedMesh
        ref={containerInstRef}
        args={[geos.containerBox, materials.corrugatedMetal, INDUSTRIAL_CONTAINERS.length]}
        castShadow
        receiveShadow
      />

      {/* Mountain pines perched along Đèo Đông sandstone cliffs & tunnel hill */}
      <instancedMesh
        ref={pineTrunkRef}
        args={[geos.pineTrunk, materials.trunk, mountainPines.length]}
        castShadow
      />
      <instancedMesh
        ref={pineLowerRef}
        args={[geos.pineCone, materials.foliage, mountainPines.length]}
        castShadow
      />
      <instancedMesh
        ref={pineUpperRef}
        args={[geos.pineCone, materials.foliage, mountainPines.length]}
        castShadow
      />

      {/* Instanced highway & industrial streetlamps + soft sodium glow halos */}
      <instancedMesh
        ref={lampPostInstRef}
        args={[geos.lampPost, materials.metalDark, lampPoints.length]}
        castShadow
      />
      <instancedMesh
        ref={lampHeadInstRef}
        args={[geos.lampHead, materials.lampGlow, lampPoints.length]}
      />
      <instancedMesh
        ref={lampHaloInstRef}
        args={[geos.haloPlane, customMats.lampHalo, lampPoints.length]}
      />
    </group>
  );
}
