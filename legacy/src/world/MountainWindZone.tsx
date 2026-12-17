import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyVerticalGradient } from './geometryHelpers';
import { createWorldMaterials } from './materials';
import {
  CROSSWIND_ZONES,
  MOUNTAIN_PLATEAUS,
  MOUNTAIN_WIND_TOWER,
  type MountainPlateau,
} from './mountainZoneData';

function normalizeForMerge(
  raw: THREE.BufferGeometry,
  withColor = true,
  bottomHex = '#cbc0b2',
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
  if (!merged) throw new Error('Failed to merge MountainWindZone geometry');
  return merged;
}

/**
 * Sculpted stratified mountain peak mesa anchored cleanly down to y = -6.0.
 * Preserves the exact flat walkable top plateau (p.minX..p.maxX, p.minZ..p.maxZ, p.topY)
 * while flaring down in faceted sandstone/slate geological ridges instead of stacked boxes!
 */
function buildSculptedMesaRock(p: MountainPlateau, seed: number): THREE.BufferGeometry {
  const cx = (p.minX + p.maxX) * 0.5;
  const cz = (p.minZ + p.maxZ) * 0.5;
  const hw = (p.maxX - p.minX) * 0.5;
  const hd = (p.maxZ - p.minZ) * 0.5;
  const baseY = -6.0;
  const topY = p.topY - 0.55; // Leaves room for crisp flush flat plateau cap at exact p.topY
  const height = Math.max(4, topY - baseY);

  const radialSegs = 14;
  const heightSegs = 6;
  const raw = new THREE.CylinderGeometry(1.0, 1.0, height, radialSegs, heightSegs, false);
  const g = raw.toNonIndexed();
  raw.dispose();

  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const cBase = new THREE.Color('#6b5e58'); // cool deep valley slate
  const cMid = new THREE.Color('#a87e64'); // warm terracotta sandstone band
  const cUpper = new THREE.Color('#d6b99a'); // sunlit golden sandstone cliff
  const cRim = new THREE.Color('#b6b289'); // alpine scrub-sandstone rim
  const cMix = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (vy + height * 0.5) / height));
    const angle = Math.atan2(vz, vx);
    const rad = Math.hypot(vx, vz);

    // Superellipse mapping so top ring hugs the rectangular plateau footprint cleanly,
    // flaring into organic craggy buttresses lower down
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const sqX = Math.sign(cosA) * Math.pow(Math.abs(cosA), 0.72);
    const sqZ = Math.sign(sinA) * Math.pow(Math.abs(sinA), 0.72);

    // Progressive mountain flare + stepped strata ledges
    const flare = 1.04 + Math.pow(1 - t, 1.35) * (0.48 + p.skirt * 0.06);
    const strataStep = 1.0 + 0.045 * Math.sin(t * Math.PI * 5.0 + seed);
    const crag =
      rad > 0.05
        ? 1.0 +
          (1 - t * 0.62) *
            (0.14 * Math.sin(angle * 3.0 + seed * 1.9 + t * 2.0) +
              0.08 * Math.cos(angle * 5.0 - seed * 2.7))
        : 1.0;

    const sx = rad > 0.05 ? sqX * hw * flare * strataStep * crag : 0;
    const sz = rad > 0.05 ? sqZ * hd * flare * strataStep * crag : 0;
    pos.setXYZ(i, sx, vy, sz);

    uv.setXY(i, (angle / (Math.PI * 2) + 0.5) * 4.0, t * (height / 8.0));

    if (t > 0.94) {
      cMix.copy(cUpper).lerp(cRim, 0.55);
    } else if (t < 0.38) {
      cMix.copy(cBase).lerp(cMid, t / 0.38);
    } else if (t < 0.78) {
      cMix.copy(cMid).lerp(cUpper, (t - 0.38) / 0.4);
    } else {
      cMix.copy(cUpper);
    }
    colors[i * 3] = cMix.r;
    colors[i * 3 + 1] = cMix.g;
    colors[i * 3 + 2] = cMix.b;
  }

  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.translate(cx, baseY + height * 0.5, cz);
  g.computeVertexNormals();
  return g;
}

/** Tapered aerodynamic wind-turbine blade geometry (root at y=0, tip at y=10.6) */
function createTurbineBladeGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.46, 0);
  shape.lineTo(0.42, 0);
  shape.quadraticCurveTo(0.46, 3.2, 0.16, 10.6);
  shape.lineTo(-0.1, 10.6);
  shape.quadraticCurveTo(-0.48, 3.0, -0.46, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.translate(0, 0.4, -0.11);
  return geo;
}

const WIND_STREAK_COUNT = 72;
const VALLEY_CLOUD_COUNT = 16;

interface WindStreakSeed {
  zoneIdx: number;
  u: number;
  lateral: number;
  heightFrac: number;
  speedMult: number;
  length: number;
}

interface CloudSeed {
  baseX: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  speed: number;
  phase: number;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

/**
 * Stylized High Mountain Peaks, Towering Wind Station ("Trạm gió đỉnh tháp"),
 * sculpted stratified rock mesas, alpine pines, catenary guy-cables, fluttering windsocks,
 * valley cloud banks & visible crosswind air-streaks (~14 draw calls total).
 */
export function MountainWindZone({ visible }: { visible: boolean }) {
  const { gl } = useThree();
  const materials = useMemo(
    () => createWorldMaterials(gl.capabilities.getMaxAnisotropy()),
    [gl],
  );

  const rotorRef = useRef<THREE.Group>(null);
  const pennantRefs = useRef<Array<THREE.Mesh | null>>([]);
  const streakMeshRef = useRef<THREE.InstancedMesh>(null);
  const cloudMeshRef = useRef<THREE.InstancedMesh>(null);
  const pineTrunkRef = useRef<THREE.InstancedMesh>(null);
  const pineLowerRef = useRef<THREE.InstancedMesh>(null);
  const pineUpperRef = useRef<THREE.InstancedMesh>(null);
  const clockRef = useRef(0);

  const bladeGeo = useMemo(() => createTurbineBladeGeo(), []);
  const geos = useMemo(() => {
    const pineTrunk = applyVerticalGradient(
      new THREE.CylinderGeometry(0.18, 0.34, 1, 7),
      '#846f5e',
      '#dac8b6',
      0.8,
    );
    const pineCone = applyVerticalGradient(
      new THREE.ConeGeometry(1, 1, 7),
      '#788d68',
      '#ffffff',
      0.7,
    );
    const streakBox = new THREE.BoxGeometry(0.14, 0.08, 1.0);
    const cloudPuff = applyVerticalGradient(
      new THREE.IcosahedronGeometry(1, 1),
      '#e5ccb3',
      '#fff8ef',
      0.75,
    );
    const pennantCone = new THREE.ConeGeometry(0.28, 2.2, 7);
    pennantCone.rotateZ(-Math.PI * 0.5);
    pennantCone.translate(1.1, 0, 0);
    return { pineTrunk, pineCone, streakBox, cloudPuff, pennantCone };
  }, []);

  const merged = useMemo(() => {
    const rockParts: THREE.BufferGeometry[] = [];
    const capParts: THREE.BufferGeometry[] = [];
    const steelParts: THREE.BufferGeometry[] = [];
    const ivoryParts: THREE.BufferGeometry[] = [];
    const coralParts: THREE.BufferGeometry[] = [];
    const glowParts: THREE.BufferGeometry[] = [];

    const addRoundedBox = (
      target: THREE.BufferGeometry[],
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      radius = 0.25,
      rotY = 0,
      rotZ = 0,
      withColor = true,
      bottomHex = '#cbc0b2',
      topHex = '#ffffff',
    ) => {
      const r = Math.min(radius, w * 0.25, h * 0.25, d * 0.25);
      const raw = new RoundedBoxGeometry(w, h, d, 1, r);
      if (rotZ !== 0) raw.rotateZ(rotZ);
      if (rotY !== 0) raw.rotateY(rotY);
      raw.translate(x, y, z);
      target.push(normalizeForMerge(raw, withColor, bottomHex, topHex));
      raw.dispose();
    };

    const addCyl = (
      target: THREE.BufferGeometry[],
      x: number,
      y: number,
      z: number,
      rTop: number,
      rBot: number,
      h: number,
      segs = 8,
      rotX = 0,
      rotZ = 0,
      withColor = true,
    ) => {
      const raw = new THREE.CylinderGeometry(rTop, rBot, h, segs);
      if (rotX !== 0) raw.rotateX(rotX);
      if (rotZ !== 0) raw.rotateZ(rotZ);
      raw.translate(x, y, z);
      target.push(normalizeForMerge(raw, withColor));
      raw.dispose();
    };

    const addBoulder = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
      const raw = new THREE.DodecahedronGeometry(1, 0);
      raw.scale(sx, sy, sz);
      raw.translate(x, y, z);
      rockParts.push(normalizeForMerge(raw, true, '#7c6b61', '#d6bea4', 0.78));
      raw.dispose();
    };

    // 1. Sculpted Stratified Mountain Plateaus + exact walkable top decks & helipad markings
    MOUNTAIN_PLATEAUS.forEach((p, idx) => {
      const cx = (p.minX + p.maxX) * 0.5;
      const cz = (p.minZ + p.maxZ) * 0.5;
      const w = p.maxX - p.minX;
      const d = p.maxZ - p.minZ;

      if (p.id === 'mtn_wind_station_deck') {
        // Steel summit landing deck + underside structural collar
        addRoundedBox(steelParts, cx, p.topY - 0.65, cz, w, 1.3, d, 0.3, 0, 0, false);
        addRoundedBox(ivoryParts, cx, p.topY - 0.04, cz, w - 0.9, 0.14, d - 0.9, 0.05, 0, 0, true, '#dad0c0', '#faf4ea');
        // Helipad circular ring on summit deck
        const heliRing = normalizeForMerge(new THREE.RingGeometry(3.4, 3.9, 24), false);
        heliRing.rotateX(-Math.PI * 0.5);
        heliRing.translate(cx, p.topY + 0.04, cz + 0.8);
        coralParts.push(heliRing);
        // Coral safety edge rails on North/East/West borders (South approach stays wide open)
        addRoundedBox(coralParts, cx, p.topY + 0.35, p.minZ + 0.25, w - 1.2, 0.7, 0.26, 0.08, 0, 0, false);
        addRoundedBox(coralParts, p.minX + 0.25, p.topY + 0.35, cz, 0.26, 0.7, d - 1.2, 0.08, 0, 0, false);
        addRoundedBox(coralParts, p.maxX - 0.25, p.topY + 0.35, cz, 0.26, 0.7, d - 1.2, 0.08, 0, 0, false);

        const corners: Array<[number, number]> = [
          [p.minX + 1.2, p.minZ + 1.2],
          [p.maxX - 1.2, p.minZ + 1.2],
          [p.minX + 1.2, p.maxZ - 1.2],
          [p.maxX - 1.2, p.maxZ - 1.2],
        ];
        for (const [lx, lz] of corners) {
          addCyl(glowParts, lx, p.topY + 0.14, lz, 0.28, 0.32, 0.18, 8, 0, 0, false);
        }
        return;
      }

      // Organic sculpted stratified mountain rock body anchored to y = -6.0
      rockParts.push(buildSculptedMesaRock(p, idx + 1));

      // Exact flush flat plateau cap at p.topY (weathered alpine rock-concrete deck)
      addRoundedBox(capParts, cx, p.topY - 0.55, cz, w, 1.1, d, 0.34, 0, 0, true, '#ae9780', '#e3d1bc');

      // Decorative cliff shoulder boulders safely tucked outside walkable top footprint
      addBoulder(p.minX - 1.6, p.topY - 2.6, p.maxZ + 1.2, 2.8, 2.1, 2.5);
      addBoulder(p.maxX + 1.8, p.topY - 3.4, p.minZ - 1.4, 3.1, 2.4, 2.7);

      // Landing pad plate, circular ring & coral rim on destination plateaus
      if (p.hasPad) {
        const pw = Math.min(w - 3.6, 11.5);
        const pd = Math.min(d - 3.6, 11.5);
        addRoundedBox(ivoryParts, cx, p.topY - 0.03, cz, pw, 0.12, pd, 0.04, 0, 0, true, '#d8cebf', '#f8f2e6');
        addRoundedBox(coralParts, cx, p.topY + 0.04, cz - pd * 0.46, pw * 0.65, 0.08, 0.36, 0.03, 0, 0, false);
        addRoundedBox(coralParts, cx, p.topY + 0.04, cz + pd * 0.46, pw * 0.65, 0.08, 0.36, 0.03, 0, 0, false);
        const ring = normalizeForMerge(new THREE.RingGeometry(2.6, 3.0, 22), false);
        ring.rotateX(-Math.PI * 0.5);
        ring.translate(cx, p.topY + 0.045, cz);
        coralParts.push(ring);
      }
    });

    // 2. Towering Wind Station Structure ("Trạm gió đỉnh tháp") on summit peak
    const tx = MOUNTAIN_WIND_TOWER.x;
    const tz = MOUNTAIN_WIND_TOWER.z;
    addCyl(steelParts, tx, 38.0, tz, 2.2, 3.1, 12.6, 12, 0, 0, false);
    const legOffsets: Array<[number, number, number, number]> = [
      [-4.2, -4.2, 0.22, -0.22],
      [4.2, -4.2, -0.22, -0.22],
      [-4.2, 4.2, 0.22, 0.22],
      [4.2, 4.2, -0.22, 0.22],
    ];
    for (const [ox, oz, rz, rx] of legOffsets) {
      addCyl(steelParts, tx + ox, 37.6, tz + oz, 0.48, 0.72, 13.0, 8, rx, rz, false);
    }
    // Cross-bracing horizontal truss ring around the 4 slanted steel legs
    addRoundedBox(steelParts, tx, 37.8, tz - 4.2, 8.6, 0.42, 0.42, 0.08, 0, 0, false);
    addRoundedBox(steelParts, tx, 37.8, tz + 4.2, 8.6, 0.42, 0.42, 0.08, 0, 0, false);
    addRoundedBox(steelParts, tx - 4.2, 37.8, tz, 0.42, 0.42, 8.6, 0.08, 0, 0, false);
    addRoundedBox(steelParts, tx + 4.2, 37.8, tz, 0.42, 0.42, 8.6, 0.08, 0, 0, false);
    addCyl(coralParts, tx, 41.2, tz, 2.65, 2.75, 1.35, 12, 0, 0, false);

    // Control cabin on North-West corner of summit deck (y = 44..47.6)
    addRoundedBox(ivoryParts, -12.6, 45.7, -123.0, 4.2, 3.4, 4.2, 0.2, 0, 0, true, '#d8cebe', '#faf4e8');
    addRoundedBox(coralParts, -12.6, 47.55, -123.0, 4.6, 0.36, 4.6, 0.1, 0, 0, false);
    addRoundedBox(glowParts, -10.48, 46.1, -122.4, 0.14, 1.15, 2.2, 0.04, 0, 0, false);
    // Small roof comms antenna on cabin
    addCyl(steelParts, -13.6, 49.4, -124.0, 0.08, 0.14, 3.6, 6, 0, 0, false);
    addCyl(glowParts, -13.6, 51.3, -124.0, 0.2, 0.2, 0.22, 8, 0, 0, false);

    // Giant Wind Turbine Pylon rising behind the summit deck
    addCyl(ivoryParts, tx, 48.2, MOUNTAIN_WIND_TOWER.rotorZ + 0.6, 0.85, 1.38, 9.6, 12);
    addRoundedBox(
      coralParts,
      tx,
      MOUNTAIN_WIND_TOWER.rotorY,
      MOUNTAIN_WIND_TOWER.rotorZ + 0.9,
      2.2,
      2.1,
      3.9,
      0.45,
      0,
      0,
      false,
    );

    // Sweeping catenary steel suspension/guy cables anchoring the Wind Station to neighbouring peaks!
    const cableSpans: Array<[THREE.Vector3, THREE.Vector3, THREE.Vector3]> = [
      [
        new THREE.Vector3(tx - 6.8, 43.2, tz + 4.5),
        new THREE.Vector3(-24, 33.8, -108),
        new THREE.Vector3(-33, 31.2, -100),
      ],
      [
        new THREE.Vector3(tx + 6.8, 43.2, tz + 4.5),
        new THREE.Vector3(2.5, 32.5, -108),
        new THREE.Vector3(8.5, 28.4, -100),
      ],
      [
        new THREE.Vector3(-29.5, 33.0, -81.6),
        new THREE.Vector3(-34.5, 29.2, -93.0),
        new THREE.Vector3(-39.5, 31.6, -96.5),
      ],
    ];
    for (const [p0, pm, p1] of cableSpans) {
      const curve = new THREE.QuadraticBezierCurve3(p0, pm, p1);
      steelParts.push(normalizeForMerge(new THREE.TubeGeometry(curve, 14, 0.075, 5, false), false));
    }

    // 3. Ridge Relay Station landmarks (west_ridge: x=-23, z=-75, y=26) + tilted solar panel array
    addRoundedBox(ivoryParts, -30.0, 27.5, -81.6, 4.2, 3.1, 4.2, 0.2, 0, 0, true, '#d8cebe', '#faf4e8');
    addRoundedBox(coralParts, -30.0, 29.2, -81.6, 4.5, 0.34, 4.5, 0.08, 0, 0, false);
    addCyl(steelParts, -30.0, 33.4, -81.6, 0.2, 0.42, 8.2, 8, 0, 0, false);
    addCyl(coralParts, -30.0, 36.2, -81.6, 1.35, 0.25, 0.75, 10, Math.PI * 0.32, 0, false);
    addCyl(glowParts, -30.0, 37.7, -81.6, 0.26, 0.26, 0.35, 8, 0, 0, false);
    // Tilted solar panel frame on Relay roof
    addRoundedBox(steelParts, -30.0, 29.9, -81.6, 2.8, 0.14, 1.8, 0.03, 0, 0.36, false);

    // 4. North Crater Bunker landmarks (north_bunker: x=-35, z=-103, y=30.5)
    addRoundedBox(steelParts, -41.7, 32.4, -108.5, 4.8, 3.8, 5.8, 0.25, 0, 0, false);
    addRoundedBox(coralParts, -39.25, 32.1, -108.5, 0.22, 2.7, 3.2, 0.06, 0, 0, false);
    addRoundedBox(glowParts, -39.15, 33.75, -108.5, 0.22, 0.32, 2.4, 0.05, 0, 0, false);
    addCyl(steelParts, -30.5, 31.1, -96.5, 0.45, 0.55, 1.2, 8, 0, 0, false);
    addCyl(steelParts, -39.5, 31.1, -96.5, 0.45, 0.55, 1.2, 8, 0, 0, false);

    // 5. Windsock poles at Foothill Pad, West Ridge & Summit Deck (animated coral cones mounted separately!)
    const windsockPoles: Array<[number, number, number]> = [
      [19.6, 18.0, -61.2],
      [-14.2, 26.0, -67.2],
      [-3.2, 44.0, -113.5],
    ];
    for (const [wx, wy, wz] of windsockPoles) {
      addCyl(steelParts, wx, wy + 2.6, wz, 0.12, 0.2, 5.2, 8, 0, 0, false);
      addCyl(glowParts, wx, wy + 5.35, wz, 0.2, 0.2, 0.26, 8, 0, 0, false);
    }

    return {
      rock: mergeList(rockParts),
      cap: mergeList(capParts),
      steel: mergeList(steelParts),
      ivory: mergeList(ivoryParts),
      coral: mergeList(coralParts),
      glow: mergeList(glowParts),
    };
  }, []);

  // Windsock pivot coordinates (animated in useFrame to flutter in the mountain gale!)
  const windsockCoords = useMemo<Array<[number, number, number, number]>>(
    () => [
      [19.6, 22.8, -61.2, 0.25],
      [-14.2, 30.8, -67.2, 0.15],
      [-3.2, 48.8, -113.5, -0.35],
    ],
    [],
  );

  // Wind-swept alpine pines perched safely on outer cliff rims (well clear of landing pads!)
  const alpinePines = useMemo<Array<{ x: number; y: number; z: number; s: number }>>(
    () => [
      { x: 5.5, y: 18.0, z: -72.5, s: 1.05 },
      { x: 20.5, y: 18.0, z: -72.2, s: 1.15 },
      { x: 5.8, y: 18.0, z: -59.6, s: 0.9 },
      { x: -32.2, y: 26.0, z: -66.0, s: 1.1 },
      { x: -14.2, y: 26.0, z: -84.0, s: 1.2 },
      { x: 2.0, y: 28.0, z: -92.0, s: 1.15 },
      { x: 16.0, y: 28.0, z: -108.0, s: 1.25 },
      { x: 15.8, y: 28.0, z: -92.5, s: 0.95 },
      { x: -26.0, y: 30.5, z: -112.2, s: 1.1 },
      { x: -44.0, y: 30.5, z: -94.0, s: 1.0 },
      { x: -18.2, y: 32.0, z: -110.0, s: 1.2 },
      { x: 0.2, y: 32.0, z: -128.0, s: 1.15 },
    ],
    [],
  );

  const streakSeeds = useMemo<WindStreakSeed[]>(() => {
    const out: WindStreakSeed[] = [];
    for (let i = 0; i < WIND_STREAK_COUNT; i++) {
      const zoneIdx = i % CROSSWIND_ZONES.length;
      const hash1 = ((i * 73 + 19) % 97) / 97;
      const hash2 = ((i * 41 + 11) % 89) / 89;
      const hash3 = ((i * 29 + 7) % 83) / 83;
      out.push({
        zoneIdx,
        u: hash1,
        lateral: hash2 - 0.5,
        heightFrac: 0.14 + hash3 * 0.72,
        speedMult: 0.78 + (i % 5) * 0.11,
        length: 4.5 + (i % 4) * 1.8,
      });
    }
    return out;
  }, []);

  // Low valley golden-hour cloud banks cradling the mountain gorge below (y = 6..13m)
  const cloudSeeds = useMemo<CloudSeed[]>(() => {
    const out: CloudSeed[] = [];
    for (let i = 0; i < VALLEY_CLOUD_COUNT; i++) {
      const h1 = ((i * 53 + 17) % 89) / 89;
      const h2 = ((i * 37 + 23) % 79) / 79;
      out.push({
        baseX: -58 + h1 * 96,
        y: 6.2 + (i % 4) * 2.1,
        z: -138 + h2 * 82,
        sx: 7.5 + (i % 4) * 2.8,
        sy: 1.9 + (i % 3) * 0.65,
        sz: 5.5 + (i % 3) * 2.1,
        speed: 1.4 + (i % 5) * 0.45,
        phase: i * 1.3,
      });
    }
    return out;
  }, []);

  const streakMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#fff6e6',
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      }),
    [],
  );
  const cloudMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.96,
        metalness: 0.0,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    [],
  );

  // Populate static alpine pine InstancedMeshes once
  useEffect(() => {
    const sync = (m: THREE.InstancedMesh | null) => {
      if (!m) return;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    };
    const palette = ['#567052', '#627c58', '#4d664d', '#6e875e'];
    if (pineTrunkRef.current && pineLowerRef.current && pineUpperRef.current) {
      alpinePines.forEach((p, i) => {
        // Slight wind-swept lean (+X) for atmospheric high-altitude storytelling
        _dummy.position.set(p.x, p.y + 0.9 * p.s, p.z);
        _dummy.rotation.set(0, i * 1.2, -0.07);
        _dummy.scale.set(p.s, 1.9 * p.s, p.s);
        _dummy.updateMatrix();
        pineTrunkRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(p.x + 0.12 * p.s, p.y + 2.45 * p.s, p.z);
        _dummy.scale.set(1.42 * p.s, 2.55 * p.s, 1.42 * p.s);
        _dummy.updateMatrix();
        pineLowerRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(palette[i % palette.length]);
        pineLowerRef.current!.setColorAt(i, _color);

        _dummy.position.set(p.x + 0.22 * p.s, p.y + 3.85 * p.s, p.z);
        _dummy.scale.set(1.0 * p.s, 2.05 * p.s, 1.0 * p.s);
        _dummy.updateMatrix();
        pineUpperRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(palette[(i + 1) % palette.length]).offsetHSL(0.01, 0.03, 0.04);
        pineUpperRef.current!.setColorAt(i, _color);
      });
      sync(pineTrunkRef.current);
      sync(pineLowerRef.current);
      sync(pineUpperRef.current);
    }
  }, [alpinePines]);

  useEffect(() => {
    return () => {
      materials.dispose();
      bladeGeo.dispose();
      Object.values(merged).forEach((g) => g.dispose());
      Object.values(geos).forEach((g) => g.dispose());
      streakMat.dispose();
      cloudMat.dispose();
    };
  }, [materials, bladeGeo, merged, geos, streakMat, cloudMat]);

  useFrame((_state, rawDt) => {
    if (!visible) return;
    const dt = Math.min(rawDt, 0.05);
    clockRef.current += dt;
    const t = clockRef.current;

    if (rotorRef.current) {
      rotorRef.current.rotation.z -= dt * 1.15;
    }

    // Flutter coral windsocks briskly in the crosswind
    for (let i = 0; i < windsockCoords.length; i++) {
      const m = pennantRefs.current[i];
      if (!m) continue;
      const baseYaw = windsockCoords[i][3];
      m.rotation.y = baseYaw + Math.sin(t * 5.2 + i * 1.9) * 0.16;
      m.rotation.z = Math.sin(t * 7.8 + i * 2.3) * 0.08 - 0.06;
    }

    // Drift low golden valley cloud banks slowly across the canyon floor
    const cloudMesh = cloudMeshRef.current;
    if (cloudMesh) {
      for (let i = 0; i < VALLEY_CLOUD_COUNT; i++) {
        const c = cloudSeeds[i];
        const span = 104;
        const wrappedX = (((c.baseX + t * c.speed + 60) % span) + span) % span - 60;
        _dummy.position.set(wrappedX, c.y + Math.sin(t * 0.45 + c.phase) * 0.35, c.z);
        _dummy.rotation.set(0, c.phase * 0.5, 0);
        _dummy.scale.set(c.sx, c.sy, c.sz);
        _dummy.updateMatrix();
        cloudMesh.setMatrixAt(i, _dummy.matrix);
      }
      cloudMesh.instanceMatrix.needsUpdate = true;
    }

    // Animate visible crosswind air-streak ribbons
    const mesh = streakMeshRef.current;
    if (!mesh) return;

    for (let i = 0; i < WIND_STREAK_COUNT; i++) {
      const seed = streakSeeds[i];
      const zone = CROSSWIND_ZONES[seed.zoneIdx];
      const spanX = zone.maxX - zone.minX;
      const spanZ = zone.maxZ - zone.minZ;
      const cx = (zone.minX + zone.maxX) * 0.5;
      const cz = (zone.minZ + zone.maxZ) * 0.5;

      const travelLen = Math.abs(zone.dirX) * spanX + Math.abs(zone.dirZ) * spanZ;
      const crossSpan = Math.abs(zone.dirZ) * spanX + Math.abs(zone.dirX) * spanZ;
      const prog =
        (seed.u + (t * zone.speed * 0.65 * seed.speedMult) / Math.max(12, travelLen)) % 1;
      const along = (prog - 0.5) * travelLen;
      const across = seed.lateral * crossSpan * 0.86;

      const px = cx + zone.dirX * along - zone.dirZ * across;
      const pz = cz + zone.dirZ * along + zone.dirX * across;
      const py =
        zone.minY +
        (zone.maxY - zone.minY) * seed.heightFrac +
        Math.sin(t * 2.4 + i) * 0.45;

      const fade = Math.sin(prog * Math.PI);
      const yaw = Math.atan2(zone.dirX, zone.dirZ);

      _dummy.position.set(px, py, pz);
      _dummy.rotation.set(0, yaw, 0);
      _dummy.scale.set(
        0.6 + fade * 0.7,
        0.7 + fade * 0.5,
        seed.length * (0.35 + fade * 0.85),
      );
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group name="MountainWindZone" visible={visible}>
      {/* Sculpted stratified mountain rock peaks & flush plateau caps */}
      <mesh geometry={merged.rock} material={materials.rockStrata} castShadow receiveShadow />
      <mesh geometry={merged.cap} material={materials.concrete} castShadow receiveShadow />
      <mesh geometry={merged.steel} castShadow receiveShadow>
        <meshStandardMaterial color="#4a5057" roughness={0.54} metalness={0.44} />
      </mesh>
      <mesh geometry={merged.ivory} material={materials.buildingWall} castShadow receiveShadow />
      <mesh geometry={merged.coral} castShadow receiveShadow>
        <meshStandardMaterial color="#df6b4e" roughness={0.62} metalness={0.12} />
      </mesh>
      <mesh geometry={merged.glow}>
        <meshStandardMaterial
          color="#ffd79a"
          emissive="#ffae5c"
          emissiveIntensity={1.65}
          roughness={0.35}
          toneMapped={false}
        />
      </mesh>

      {/* Fluttering coral windsocks at Foothill Pad, Ridge Relay & Summit */}
      {windsockCoords.map(([wx, wy, wz], idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            pennantRefs.current[idx] = el;
          }}
          position={[wx, wy, wz]}
          geometry={geos.pennantCone}
          castShadow
        >
          <meshStandardMaterial color="#e36d4f" roughness={0.65} metalness={0.05} />
        </mesh>
      ))}

      {/* Animated giant 3-blade summit wind turbine rotor with tapered aerodynamic blades */}
      <group
        ref={rotorRef}
        position={[
          MOUNTAIN_WIND_TOWER.x,
          MOUNTAIN_WIND_TOWER.rotorY,
          MOUNTAIN_WIND_TOWER.rotorZ - 1.1,
        ]}
      >
        {/* Sculpted aerodynamic nose cone */}
        <mesh rotation={[-Math.PI * 0.5, 0, 0]} castShadow>
          <coneGeometry args={[1.05, 1.9, 12]} />
          <meshStandardMaterial color="#df6b4e" roughness={0.48} metalness={0.22} />
        </mesh>
        {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((ang, idx) => (
          <group key={idx} rotation={[0, 0, ang]}>
            <mesh geometry={bladeGeo} castShadow>
              <meshStandardMaterial color="#f5ede0" roughness={0.58} metalness={0.12} />
            </mesh>
            <mesh position={[0.03, 9.75, 0]}>
              <boxGeometry args={[0.38, 1.75, 0.34]} />
              <meshStandardMaterial color="#df6b4e" roughness={0.52} metalness={0.14} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Wind-swept alpine pines on outer mountain shoulders */}
      <instancedMesh
        ref={pineTrunkRef}
        args={[geos.pineTrunk, materials.trunk, alpinePines.length]}
        castShadow
      />
      <instancedMesh
        ref={pineLowerRef}
        args={[geos.pineCone, materials.foliage, alpinePines.length]}
        castShadow
      />
      <instancedMesh
        ref={pineUpperRef}
        args={[geos.pineCone, materials.foliage, alpinePines.length]}
        castShadow
      />

      {/* Low golden valley cloud banks cradling the mountain gorge */}
      <instancedMesh
        ref={cloudMeshRef}
        args={[geos.cloudPuff, cloudMat, VALLEY_CLOUD_COUNT]}
        frustumCulled={false}
      />

      {/* Visible crosswind air-streak ribbons */}
      <instancedMesh
        ref={streakMeshRef}
        args={[geos.streakBox, streakMat, WIND_STREAK_COUNT]}
        frustumCulled={false}
      />
    </group>
  );
}
