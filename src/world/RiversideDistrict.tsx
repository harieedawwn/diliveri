import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  DISTRICT_BENCHES,
  DISTRICT_BUILDINGS,
  DISTRICT_LAMPS,
  DISTRICT_PARASOLS,
  DISTRICT_PARKED_SCOOTERS,
  DISTRICT_PLANTERS,
  DISTRICT_TREES,
  DISTRICT_UTILITY_POLES,
  EAST_CANAL,
  EASTERN_PASS_RAMP,
  MARKET_STALLS,
  RIVER_LEVEL_Y,
  RIVERSIDE_ROAD_Y,
  RIVERSIDE_TEA_PAVILION,
  SPEED_BUMPS,
  sampleDistrictTerrainHeight,
} from './districtData';
import { applyVerticalGradient } from './geometryHelpers';
import { createWorldMaterials } from './materials';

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

function mergeNormalized(parts: THREE.BufferGeometry[], keepColor: boolean): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;
  const norm = parts.map((p) => normalizeForMerge(p, keepColor));
  const merged = mergeGeometries(norm, false);
  for (const g of norm) g.dispose();
  return merged;
}

/**
 * Generates a continuous sculpted terrain mesh for Quận Ven Sông (x in [48.2..188], z in [-58..58])
 * with vertex colours smoothly distinguishing asphalt avenues, market plaza tiles, grassy slope banks,
 * and riverside stone embankment — all in 1 single draw call with zero Z-fighting.
 */
function buildSculptedDistrictTerrain(): THREE.BufferGeometry {
  const minX = 48.2;
  const maxX = 188;
  const minZ = -58;
  const maxZ = 58;
  const segX = 64;
  const segZ = 44;

  const geo = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate((minX + maxX) * 0.5, 0, (minZ + maxZ) * 0.5);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const cRoad = new THREE.Color('#7f756a');
  const cPlaza = new THREE.Color('#dfd1bc');
  const cGrass = new THREE.Color('#97a778');
  const cEmbankment = new THREE.Color('#cbbca8');
  const cSlopeRoad = new THREE.Color('#847a6e');
  const cEarth = new THREE.Color('#c8baa5');
  const cCanalBed = new THREE.Color('#8e8b82');

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    let y = sampleDistrictTerrainHeight(x, z);

    let col = cEarth;
    const inCanal = x >= EAST_CANAL.minX - 0.1 && x <= EAST_CANAL.maxX + 0.1 && Math.abs(z) <= 10;
    const onBlvd = x >= EAST_CANAL.maxX && x <= 93 && Math.abs(z) <= 6.5;
    const onMarketMain = x >= 91 && x <= 137 && Math.abs(z) <= 7.0;
    const onMarketPlaza = x >= 94 && x <= 134 && Math.abs(z) <= 21.0;
    const onNorthHillRoad = x >= 107.5 && x <= 120.5 && z <= -6 && z >= -40;
    const onSouthCross = x >= 94 && x <= 137 && z >= 21.5 && z <= 32.5;
    const onMainSlope = x >= 135 && x <= 169 && Math.abs(z) <= 7.2;
    const onSouthSlope = x >= 135 && x <= 169 && z >= 21.5 && z <= 32.5;
    const onRiverRoad = x >= 167 && x <= 182.6 && z >= -42.5 && z <= EASTERN_PASS_RAMP.endZ + 0.8;
    const onEmbankment = x >= 182.4 && x <= 187.5 && Math.abs(z) <= 44.5;

    if (inCanal) {
      col = cCanalBed;
    } else if (onEmbankment) {
      y += 0.14;
      col = cEmbankment;
    } else if (onRiverRoad || onBlvd || onMarketMain || onNorthHillRoad || onSouthCross) {
      col = cRoad;
    } else if (onMainSlope || onSouthSlope) {
      col = cSlopeRoad;
    } else if (onMarketPlaza) {
      col = cPlaza;
    } else if (x >= 134 && x <= 168 && Math.abs(z) > 7.5 && !(z >= 21.5 && z <= 32.5)) {
      col = cGrass;
    } else if (Math.abs(z) > 42) {
      col = cGrass;
    }

    if (x > 186.6) {
      y = RIVER_LEVEL_Y - 0.8;
      col = cEmbankment;
    }

    pos.setY(i, y);
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Curved Vietnamese gooseneck streetlamp post geometry (pivot at base y=0, arm extends +Z) */
function buildGooseneckLampPostGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const base = new THREE.CylinderGeometry(0.14, 0.2, 0.42, 8);
  base.translate(0, 0.21, 0);
  parts.push(base);

  const shaft = new THREE.CylinderGeometry(0.055, 0.085, 4.75, 8);
  shaft.translate(0, 2.58, 0);
  parts.push(shaft);

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 4.82, 0),
    new THREE.Vector3(0, 5.26, 0.22),
    new THREE.Vector3(0, 5.22, 0.66),
    new THREE.Vector3(0, 5.05, 0.78),
  ]);
  parts.push(new THREE.TubeGeometry(curve, 10, 0.042, 6, false));

  const shade = new THREE.ConeGeometry(0.24, 0.16, 10);
  shade.translate(0, 5.04, 0.78);
  parts.push(shade);

  return mergeNormalized(parts, false)!;
}

interface WindowPlacement {
  x: number;
  y: number;
  z: number;
  rotY: number;
  hasShutters: boolean;
}

interface DoorPlacement {
  x: number;
  y: number;
  z: number;
  rotY: number;
  color: string;
}

/**
 * Stylized 3D Quận Ven Sông (Boulevard, Chợ Nhỏ, North Bakery Hill, Sloped Descent,
 * Riverside Promenade & Sông Chiều) with rich Vietnamese coastal shophouse architecture,
 * pitched roofs, windows/shutters, moored sampan boat, parasols, festive lanterns, planters, and reeds.
 */
export function RiversideDistrict({ visible }: { visible: boolean }) {
  const { gl } = useThree();
  const materials = useMemo(
    () => createWorldMaterials(gl.capabilities.getMaxAnisotropy()),
    [gl],
  );

  const buildingBodyRef = useRef<THREE.InstancedMesh>(null);
  const buildingRoofRef = useRef<THREE.InstancedMesh>(null);
  const pitchedRoofRef = useRef<THREE.InstancedMesh>(null);
  const buildingTrimRef = useRef<THREE.InstancedMesh>(null);
  const awningRef = useRef<THREE.InstancedMesh>(null);
  const windowRef = useRef<THREE.InstancedMesh>(null);
  const shutterRef = useRef<THREE.InstancedMesh>(null);
  const doorRef = useRef<THREE.InstancedMesh>(null);
  const balconyRef = useRef<THREE.InstancedMesh>(null);

  const stallCanopyRef = useRef<THREE.InstancedMesh>(null);
  const stallTableRef = useRef<THREE.InstancedMesh>(null);
  const stallCrateRef = useRef<THREE.InstancedMesh>(null);
  const stallProduceRef = useRef<THREE.InstancedMesh>(null);

  const treeTrunkRef = useRef<THREE.InstancedMesh>(null);
  const treeCrownLowerRef = useRef<THREE.InstancedMesh>(null);
  const treeCrownUpperRef = useRef<THREE.InstancedMesh>(null);
  const lampPostRef = useRef<THREE.InstancedMesh>(null);
  const lampHeadRef = useRef<THREE.InstancedMesh>(null);

  const planterPotRef = useRef<THREE.InstancedMesh>(null);
  const planterBushRef = useRef<THREE.InstancedMesh>(null);
  const planterBloomRef = useRef<THREE.InstancedMesh>(null);
  const hedgeRef = useRef<THREE.InstancedMesh>(null);
  const reedRef = useRef<THREE.InstancedMesh>(null);

  const riverMatRef = useRef<THREE.ShaderMaterial>(null);

  const terrainGeo = useMemo(() => buildSculptedDistrictTerrain(), []);

  const pitchedBuildings = useMemo(
    () => DISTRICT_BUILDINGS.filter((b) => b.roofType === 'pitched'),
    [],
  );
  const awningBuildings = useMemo(
    () => DISTRICT_BUILDINGS.filter((b) => b.hasAwning),
    [],
  );
  const balconyBuildings = useMemo(
    () => DISTRICT_BUILDINGS.filter((b) => b.h >= 6.4),
    [],
  );

  // Compute front & side windows, shutters, and shopfront doors for every district building
  const { windowPlacements, doorPlacements } = useMemo(() => {
    const wins: WindowPlacement[] = [];
    const doors: DoorPlacement[] = [];
    const doorColors = ['#8c6244', '#5c817d', '#a66549', '#6e7c82'];

    DISTRICT_BUILDINGS.forEach((b, idx) => {
      const baseY = sampleDistrictTerrainHeight(b.x, b.z);
      const facing = b.facing;
      const rotY =
        facing === 'S' ? 0 : facing === 'N' ? Math.PI : facing === 'E' ? Math.PI / 2 : -Math.PI / 2;
      const nx = facing === 'E' ? 1 : facing === 'W' ? -1 : 0;
      const nz = facing === 'S' ? 1 : facing === 'N' ? -1 : 0;
      const frontWidth = facing === 'N' || facing === 'S' ? b.w : b.d;
      const frontHalf = facing === 'N' || facing === 'S' ? b.d * 0.5 : b.w * 0.5;
      const tx = facing === 'N' || facing === 'S' ? 1 : 0;
      const tz = facing === 'E' || facing === 'W' ? 1 : 0;

      // Ground-floor door on front facade
      doors.push({
        x: b.x + nx * (frontHalf + 0.04),
        y: baseY + 1.15,
        z: b.z + nz * (frontHalf + 0.04),
        rotY,
        color: doorColors[idx % doorColors.length],
      });

      // Upper-floor windows along front facade (raised cleanly above balcony railing height)
      const cols = Math.max(2, Math.min(4, Math.floor(frontWidth / 3.1)));
      const upperY = baseY + Math.min(b.h - 1.32, 4.68);
      for (let c = 0; c < cols; c++) {
        const u = cols === 1 ? 0 : (c / (cols - 1) - 0.5) * (frontWidth - 2.6);
        wins.push({
          x: b.x + nx * (frontHalf + 0.05) + tx * u,
          y: upperY,
          z: b.z + nz * (frontHalf + 0.05) + tz * u,
          rotY,
          hasShutters: true,
        });
      }
      // Ground-floor flank windows beside shopfront door
      if (frontWidth >= 8.5) {
        const flank = frontWidth * 0.31;
        for (const s of [-1, 1]) {
          wins.push({
            x: b.x + nx * (frontHalf + 0.05) + tx * flank * s,
            y: baseY + 1.85,
            z: b.z + nz * (frontHalf + 0.05) + tz * flank * s,
            rotY,
            hasShutters: false,
          });
        }
      }
      // Side-wall accent window so side alleys aren't blank plaster
      const sideRot = rotY + Math.PI * 0.5;
      const sideHalf = facing === 'N' || facing === 'S' ? b.w * 0.5 : b.d * 0.5;
      wins.push({
        x: b.x + tx * (sideHalf + 0.05),
        y: upperY,
        z: b.z + tz * (sideHalf + 0.05),
        rotY: sideRot,
        hasShutters: false,
      });
    });

    return { windowPlacements: wins, doorPlacements: doors };
  }, []);

  const shutterCount = useMemo(
    () => windowPlacements.filter((w) => w.hasShutters).length * 2,
    [windowPlacements],
  );

  // Shared terracotta flower planters matching DISTRICT_PLANTERS hitboxes
  const planterCoords = DISTRICT_PLANTERS;

  // Dense layered bush hedges filling boulevard walls, North Hill edges, slope terraces & riverside garden strips
  const hedgeCoords = useMemo<Array<{ x: number; z: number; sx: number; sy: number; sz: number }>>(
    () => [
      // Boulevard garden hedges hugging behind the low walls
      { x: 52.2, z: -10.3, sx: 1.55, sy: 0.95, sz: 0.95 },
      { x: 59.0, z: -10.2, sx: 1.4, sy: 0.85, sz: 0.85 },
      { x: 66.2, z: -10.2, sx: 1.35, sy: 0.9, sz: 0.85 },
      { x: 74.2, z: -10.2, sx: 1.45, sy: 0.88, sz: 0.85 },
      { x: 82.8, z: -10.2, sx: 1.5, sy: 0.92, sz: 0.9 },
      { x: 52.2, z: 10.3, sx: 1.55, sy: 0.95, sz: 0.95 },
      { x: 59.0, z: 10.2, sx: 1.4, sy: 0.85, sz: 0.85 },
      { x: 66.2, z: 10.2, sx: 1.35, sy: 0.9, sz: 0.85 },
      { x: 74.2, z: 10.2, sx: 1.45, sy: 0.88, sz: 0.85 },
      { x: 82.8, z: 10.2, sx: 1.5, sy: 0.92, sz: 0.9 },
      // Second-row courtyard greenery behind boulevard houses
      { x: 55.5, z: -20.5, sx: 1.85, sy: 1.15, sz: 1.4 },
      { x: 68.5, z: -20.8, sx: 1.75, sy: 1.05, sz: 1.35 },
      { x: 83.2, z: -20.6, sx: 1.8, sy: 1.1, sz: 1.4 },
      { x: 55.5, z: 20.5, sx: 1.85, sy: 1.15, sz: 1.4 },
      { x: 68.5, z: 20.8, sx: 1.75, sy: 1.05, sz: 1.35 },
      { x: 83.2, z: 20.6, sx: 1.8, sy: 1.1, sz: 1.4 },
      // North Market Hill & Bakery garden hedges (strictly clear of north_gate_launch_ramp x=121.5..131.5)
      { x: 106.2, z: -28.0, sx: 1.2, sy: 0.85, sz: 1.5 },
      { x: 106.2, z: -32.2, sx: 1.15, sy: 0.82, sz: 1.4 },
      { x: 106.2, z: -39.5, sx: 1.2, sy: 0.9, sz: 1.5 },
      { x: 106.8, z: -43.5, sx: 1.35, sy: 0.95, sz: 1.25 },
      { x: 120.8, z: -43.5, sx: 1.1, sy: 0.85, sz: 1.1 },
      { x: 133.4, z: -32.0, sx: 1.25, sy: 0.95, sz: 1.45 },
      { x: 134.2, z: -40.5, sx: 1.4, sy: 1.0, sz: 1.4 },
      // Lush Slope Bank terraces (North bank z=-10..-36, Mid bank z=10..19, South bank z=34..42)
      { x: 139.2, z: -10.4, sx: 1.55, sy: 0.95, sz: 1.05 },
      { x: 144.8, z: -10.6, sx: 1.75, sy: 1.05, sz: 1.15 },
      { x: 151.8, z: -10.5, sx: 1.7, sy: 1.0, sz: 1.1 },
      { x: 156.4, z: -10.4, sx: 1.45, sy: 0.92, sz: 1.0 },
      { x: 143.5, z: -16.5, sx: 1.45, sy: 1.05, sz: 1.55 },
      { x: 143.8, z: -23.0, sx: 1.6, sy: 1.1, sz: 1.4 },
      { x: 144.5, z: -30.0, sx: 1.5, sy: 1.05, sz: 1.5 },
      { x: 155.2, z: -18.5, sx: 1.35, sy: 0.95, sz: 1.45 },
      { x: 155.4, z: -27.5, sx: 1.4, sy: 1.0, sz: 1.5 },
      { x: 139.2, z: 10.2, sx: 1.45, sy: 0.92, sz: 0.95 },
      { x: 145.2, z: 10.2, sx: 1.6, sy: 0.98, sz: 1.0 },
      { x: 152.2, z: 10.2, sx: 1.55, sy: 0.95, sz: 1.0 },
      { x: 156.2, z: 10.2, sx: 1.4, sy: 0.9, sz: 0.95 },
      { x: 142.2, z: 18.8, sx: 1.55, sy: 0.95, sz: 1.05 },
      { x: 149.2, z: 18.8, sx: 1.65, sy: 0.98, sz: 1.05 },
      { x: 155.4, z: 18.8, sx: 1.5, sy: 0.92, sz: 1.0 },
      // South market & slope verge hedges
      { x: 96.5, z: 33.8, sx: 1.5, sy: 0.95, sz: 1.1 },
      { x: 114.5, z: 33.8, sx: 1.7, sy: 0.92, sz: 1.05 },
      { x: 133.5, z: 34.0, sx: 1.6, sy: 0.96, sz: 1.15 },
      { x: 143.0, z: 34.2, sx: 1.65, sy: 0.98, sz: 1.15 },
      { x: 152.5, z: 34.4, sx: 1.6, sy: 0.95, sz: 1.1 },
      // Riverside promenade verge shrubs along shophouse side & embankment corners
      { x: 167.2, z: -38.8, sx: 1.25, sy: 0.88, sz: 1.3 },
      { x: 167.2, z: -26.4, sx: 1.15, sy: 0.82, sz: 1.1 },
      { x: 167.2, z: -18.5, sx: 1.15, sy: 0.85, sz: 1.15 },
      { x: 167.2, z: -8.5, sx: 1.2, sy: 0.85, sz: 1.1 },
      { x: 167.2, z: 8.8, sx: 1.2, sy: 0.85, sz: 1.15 },
      { x: 167.2, z: 19.2, sx: 1.2, sy: 0.88, sz: 1.2 },
      { x: 184.9, z: -41.2, sx: 1.25, sy: 0.92, sz: 1.25 },
      { x: 184.9, z: -16.0, sx: 1.05, sy: 0.78, sz: 1.15 },
      { x: 184.9, z: -0.2, sx: 1.1, sy: 0.82, sz: 1.15 },
      { x: 184.9, z: 8.2, sx: 1.1, sy: 0.82, sz: 1.15 },
      { x: 184.9, z: 21.0, sx: 1.05, sy: 0.8, sz: 1.2 },
      { x: 184.9, z: 37.2, sx: 1.25, sy: 0.92, sz: 1.25 },
    ],
    [],
  );

  // ~72 riverside reed & cattail stalks hugging Sông Chiều water's edge (clear of Bến đò pier z=-29..-23)
  const reedCoords = useMemo<Array<{ x: number; z: number; h: number; leanX: number; leanZ: number }>>(() => {
    const out: Array<{ x: number; z: number; h: number; leanX: number; leanZ: number }> = [];
    for (let i = 0; i < 72; i++) {
      const z = -43 + (i / 71) * 84 + Math.sin(i * 3.7) * 0.6;
      if (z > -29.2 && z < -22.8) continue; // Keep Bến đò wooden pier unobstructed
      out.push({
        x: 187.1 + Math.cos(i * 5.3) * 0.42,
        z,
        h: 1.05 + ((i * 37) % 10) * 0.085,
        leanX: Math.sin(i * 2.1) * 0.14,
        leanZ: Math.cos(i * 1.7) * 0.14,
      });
    }
    return out;
  }, []);

  // Shared rounded & gradient-baked geometries
  const geos = useMemo(() => {
    const roundedWall = applyVerticalGradient(
      new RoundedBoxGeometry(1, 1, 1, 1, 0.045),
      '#d9cbbe',
      '#ffffff',
      0.85,
    );
    const roundedRoof = applyVerticalGradient(
      new RoundedBoxGeometry(1, 1, 1, 1, 0.08),
      '#dfc9b7',
      '#ffffff',
      0.75,
    );
    // Pitched hip roof: pre-rotated 45 deg around Y so edges align cleanly with rectangular building walls
    const rawHip = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4);
    rawHip.rotateY(Math.PI * 0.25);
    const pitchedRoof = applyVerticalGradient(rawHip, '#c69e88', '#ffffff', 0.85);

    const roundedProp = applyVerticalGradient(
      new RoundedBoxGeometry(1, 1, 1, 1, 0.09),
      '#e2d4c5',
      '#ffffff',
      0.8,
    );
    const windowPlane = new THREE.BoxGeometry(1.12, 1.38, 0.08);
    const shutterBox = new RoundedBoxGeometry(0.32, 1.36, 0.06, 1, 0.015);
    const doorBox = new RoundedBoxGeometry(1.55, 2.3, 0.12, 1, 0.03);
    const balconyBox = new RoundedBoxGeometry(1, 1, 1, 1, 0.04);

    const treeTrunk = applyVerticalGradient(
      new THREE.CylinderGeometry(0.42, 0.65, 1, 8),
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
    const gooseneckLamp = buildGooseneckLampPostGeometry();
    const lampGlobe = new THREE.SphereGeometry(0.15, 10, 8);
    const potGeo = applyVerticalGradient(
      new THREE.CylinderGeometry(0.42, 0.3, 0.54, 10),
      '#9d5239',
      '#f0a07d',
      0.85,
    );
    const reedGeo = applyVerticalGradient(
      new THREE.CylinderGeometry(0.025, 0.06, 1, 5),
      '#586e46',
      '#b8c788',
      0.9,
    );

    const produceSphere = new THREE.SphereGeometry(0.18, 8, 7);

    return {
      roundedWall,
      roundedRoof,
      pitchedRoof,
      roundedProp,
      windowPlane,
      shutterBox,
      doorBox,
      balconyBox,
      treeTrunk,
      treeFoliage,
      gooseneckLamp,
      lampGlobe,
      potGeo,
      reedGeo,
      produceSphere,
    };
  }, []);

  // Merge static architecture, canal/pier, moored wooden sampan boat, parasols, market lantern string & road marks
  const {
    mergedStoneGeo,
    mergedWoodGeo,
    mergedRoadMarksGeo,
    mergedParasolGeo,
    mergedMetalGeo,
    mergedLanternGeo,
  } = useMemo(() => {
    const stoneParts: THREE.BufferGeometry[] = [];
    const woodParts: THREE.BufferGeometry[] = [];
    const roadMarkParts: THREE.BufferGeometry[] = [];
    const parasolParts: THREE.BufferGeometry[] = [];
    const metalParts: THREE.BufferGeometry[] = [];
    const lanternParts: THREE.BufferGeometry[] = [];

    const addBox = (
      list: THREE.BufferGeometry[],
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      rotX = 0,
      rotY = 0,
      rotZ = 0,
    ) => {
      const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(0.08, Math.min(w, h, d) * 0.25));
      if (rotX !== 0) g.rotateX(rotX);
      if (rotY !== 0) g.rotateY(rotY);
      if (rotZ !== 0) g.rotateZ(rotZ);
      g.translate(x, y, z);
      list.push(g);
    };

    const addCyl = (
      list: THREE.BufferGeometry[],
      x: number,
      y: number,
      z: number,
      rt: number,
      rb: number,
      h: number,
      segs = 8,
      rotX = 0,
      rotZ = 0,
    ) => {
      const g = new THREE.CylinderGeometry(rt, rb, h, segs);
      if (rotX !== 0) g.rotateX(rotX);
      if (rotZ !== 0) g.rotateZ(rotZ);
      g.translate(x, y, z);
      list.push(g);
    };

    // Boulevard framing garden walls with stone coping caps (x = 46.5..90)
    addBox(stoneParts, 68.25, 0.96, -9.3, 43.5, 1.92, 0.9);
    addBox(stoneParts, 68.25, 0.96, 9.3, 43.5, 1.92, 0.9);
    addBox(woodParts, 68.25, 1.98, -9.3, 43.7, 0.14, 1.04);
    addBox(woodParts, 68.25, 1.98, 9.3, 43.7, 0.14, 1.04);

    // East Canal concrete retaining banks & service stair treads
    addBox(stoneParts, EAST_CANAL.minX - 0.12, -0.78, 0, 0.36, 1.62, 18.2);
    addBox(stoneParts, EAST_CANAL.maxX + 0.12, -0.78, 0, 0.36, 1.62, 18.2);
    for (let step = 0; step < 5; step++) {
      const sx = EAST_CANAL.minX + 0.32 + step * 0.52;
      const sy = -0.18 - step * 0.31;
      addBox(stoneParts, sx, sy, -7.0, 0.56, 0.26, 2.9);
      addBox(stoneParts, sx, sy, 7.0, 0.56, 0.26, 2.9);
    }
    // Twin wooden launch ramps facing each other across the East Canal
    addBox(woodParts, 47.2, 0.18, 0, 2.55, 0.18, 10.6, 0, 0, 0.185);
    addBox(woodParts, 55.8, 0.18, 0, 2.55, 0.18, 10.6, 0, 0, -0.185);
    for (const rz of [-4.2, -1.4, 1.4, 4.2]) {
      addBox(stoneParts, EAST_CANAL.minX - 0.25, 0.2, rz, 0.28, 0.44, 0.28);
      addBox(stoneParts, EAST_CANAL.maxX + 0.25, 0.2, rz, 0.28, 0.44, 0.28);
    }

    // Gateway welcome pillars at x = 46.2 flanking East exit (topped with warm lanterns!)
    for (const gz of [-7.8, 7.8]) {
      addBox(stoneParts, 46.2, 1.65, gz, 1.4, 3.3, 1.4);
      addBox(woodParts, 46.2, 3.42, gz, 1.68, 0.26, 1.68);
      const orb = new THREE.SphereGeometry(0.24, 10, 8);
      orb.translate(46.2, 3.74, gz);
      lanternParts.push(orb);
    }

    // Riverside stone embankment balustrade posts + timber top rail along x = 186.1
    for (let z = -42; z <= 42; z += 4.2) {
      addBox(stoneParts, 186.1, RIVERSIDE_ROAD_Y + 0.62, z, 0.48, 1.0, 0.48);
    }
    addBox(woodParts, 186.1, RIVERSIDE_ROAD_Y + 1.04, 0, 0.24, 0.14, 84.5);
    addBox(metalParts, 186.1, RIVERSIDE_ROAD_Y + 0.56, 0, 0.08, 0.08, 84.2);

    // North riverside end barrier & South steep Eastern Pass highway guard
    addBox(stoneParts, 172.5, RIVERSIDE_ROAD_Y + 0.9, -43.5, 28, 1.8, 1.2);
    addBox(stoneParts, 175.5, EASTERN_PASS_RAMP.topY + 0.65, 46.5, 16.5, 1.3, 1.0);
    addBox(stoneParts, 168.4, -1.3, 42.2, 0.65, 1.2, 7.6, -0.52, 0, 0);
    addBox(stoneParts, 182.6, -1.3, 42.2, 0.65, 1.2, 7.6, -0.52, 0, 0);

    // Wooden riverside pier at Bến đò cuối phố (z = -26, jutting out over Sông Chiều)
    addBox(woodParts, 190.5, RIVERSIDE_ROAD_Y - 0.12, -26, 9.0, 0.24, 4.4);
    for (const px of [188.2, 191.5, 194.4]) {
      for (const pz of [-27.8, -24.2]) {
        addBox(stoneParts, px, RIVERSIDE_ROAD_Y - 0.95, pz, 0.34, 1.8, 0.34);
        // Mooring bollard cap above pier deck
        addCyl(woodParts, px, RIVERSIDE_ROAD_Y + 0.34, pz, 0.15, 0.17, 0.62, 8);
      }
    }
    // Glowing pier-end beacon lantern
    addCyl(metalParts, 194.6, RIVERSIDE_ROAD_Y + 1.15, -24.2, 0.05, 0.07, 2.3, 8);
    const pierOrb = new THREE.SphereGeometry(0.2, 10, 8);
    pierOrb.translate(194.6, RIVERSIDE_ROAD_Y + 2.36, -24.2);
    lanternParts.push(pierOrb);

    // Handcrafted Moored Wooden Vietnamese River Sampan Boat (Thuyền gỗ) on Sông Chiều beside Bến đò!
    const bx = 197.4;
    const by = RIVER_LEVEL_Y + 0.12;
    const bz = -26.2;
    // Tapered hull (main belly + raised bow & stern tips)
    addBox(woodParts, bx, by + 0.14, bz, 2.1, 0.48, 5.4, 0, 0.14, 0);
    const bow = new THREE.ConeGeometry(1.15, 2.2, 4);
    bow.rotateY(Math.PI * 0.25);
    bow.rotateX(Math.PI * 0.5);
    bow.scale(0.95, 0.42, 1);
    bow.rotateY(0.14);
    bow.translate(bx + Math.sin(0.14) * 3.5, by + 0.24, bz + Math.cos(0.14) * 3.5);
    woodParts.push(bow);
    const stern = new THREE.ConeGeometry(1.15, 2.0, 4);
    stern.rotateY(Math.PI * 0.25);
    stern.rotateX(-Math.PI * 0.5);
    stern.scale(0.95, 0.42, 1);
    stern.rotateY(0.14);
    stern.translate(bx - Math.sin(0.14) * 3.4, by + 0.22, bz - Math.cos(0.14) * 3.4);
    woodParts.push(stern);
    // Woven bamboo arched canopy over mid-boat
    const canopy = new THREE.CylinderGeometry(1.02, 1.06, 2.7, 10, 1, true, -Math.PI * 0.5, Math.PI);
    canopy.rotateZ(Math.PI * 0.5);
    canopy.rotateY(Math.PI * 0.5 + 0.14);
    canopy.translate(bx - Math.sin(0.14) * 0.25, by + 0.42, bz - Math.cos(0.14) * 0.25);
    parasolParts.push(canopy);
    // Warm bow lantern pole + glowing lantern on the sampan
    addCyl(metalParts, bx + Math.sin(0.14) * 2.55, by + 0.92, bz + Math.cos(0.14) * 2.55, 0.03, 0.04, 1.25, 6);
    const boatOrb = new THREE.SphereGeometry(0.17, 8, 8);
    boatOrb.translate(bx + Math.sin(0.14) * 2.55, by + 1.56, bz + Math.cos(0.14) * 2.55);
    lanternParts.push(boatOrb);

    // Two traditional Vietnamese woven bamboo basket-boats (thuyền thúng) moored beside Bến đò
    for (const [tx, tz, rot] of [
      [194.2, -30.4, 0.4],
      [196.4, -20.8, -0.55],
    ]) {
      const thungY = RIVER_LEVEL_Y + 0.14;
      addCyl(woodParts, tx, thungY, tz, 1.18, 0.78, 0.56, 12);
      const rim = new THREE.TorusGeometry(1.16, 0.09, 6, 16);
      rim.rotateX(Math.PI * 0.5);
      rim.translate(tx, thungY + 0.28, tz);
      metalParts.push(rim);
      // Bamboo oar resting across the rim
      addBox(woodParts, tx, thungY + 0.36, tz, 2.35, 0.06, 0.14, 0, rot, 0);
    }
    // Dockside wooden cargo barrels & coiled mooring rope on pier corner
    addCyl(woodParts, 188.6, RIVERSIDE_ROAD_Y + 0.34, -27.4, 0.28, 0.26, 0.68, 10);
    addCyl(woodParts, 189.25, RIVERSIDE_ROAD_Y + 0.3, -27.55, 0.24, 0.24, 0.6, 10);
    const ropeCoil = new THREE.TorusGeometry(0.24, 0.07, 6, 12);
    ropeCoil.rotateX(Math.PI * 0.5);
    ropeCoil.translate(193.6, RIVERSIDE_ROAD_Y + 0.06, -24.5);
    woodParts.push(ropeCoil);

    // Grounded timber stall frames, support poles, eaves cross-beams, baskets & hanging stall lanterns for MARKET_STALLS
    for (const st of MARKET_STALLS) {
      const baseY = sampleDistrictTerrainHeight(st.x, st.z);
      const tilt = st.rotY === 0 ? 0.14 : -0.14;
      const halfW = st.w * 0.45;
      const halfD = st.d * 0.42;
      // 4 grounded corner timber posts anchoring each canopy cleanly to the ground
      for (const sx of [-halfW, halfW]) {
        for (const sz of [-halfD, halfD]) {
          // Account for canopy pitch along Z so every pole meets the underside cleanly
          const roofH = 2.52 - Math.sin(tilt) * sz * (st.rotY === 0 ? 1 : -1);
          addCyl(woodParts, st.x + sx, baseY + roofH * 0.5, st.z + sz, 0.065, 0.075, roofH, 7);
        }
      }
      // Upper eaves beams & mid tie rails stabilizing the wooden stall frame
      addBox(woodParts, st.x, baseY + 2.38, st.z - halfD, st.w * 0.94, 0.1, 0.1);
      addBox(woodParts, st.x, baseY + 2.38, st.z + halfD, st.w * 0.94, 0.1, 0.1);
      addBox(woodParts, st.x - halfW, baseY + 2.38, st.z, 0.1, 0.1, st.d * 0.88, tilt);
      addBox(woodParts, st.x + halfW, baseY + 2.38, st.z, 0.1, 0.1, st.d * 0.88, tilt);
      // Hanging warm paper stall lantern suspended from center roof beam
      addCyl(metalParts, st.x, baseY + 2.34, st.z, 0.02, 0.02, 0.34, 5);
      const stBulb = new THREE.SphereGeometry(0.16, 8, 8);
      stBulb.scale(1, 1.22, 1);
      stBulb.translate(st.x, baseY + 2.08, st.z);
      lanternParts.push(stBulb);
      // Woven display baskets on table + low wooden vendor stool beside stall flank
      addCyl(woodParts, st.x, baseY + 1.09, st.z, 0.36, 0.28, 0.24, 10);
      addCyl(woodParts, st.x + halfW + 0.52, baseY + 0.22, st.z, 0.22, 0.2, 0.44, 8);
    }

    // Low stone planter curbs framing the North & South flanks of Chợ Nhỏ plaza
    addBox(stoneParts, 114.0, sampleDistrictTerrainHeight(114.0, -18.2) + 0.12, -18.2, 30.0, 0.24, 0.46);
    addBox(stoneParts, 114.0, sampleDistrictTerrainHeight(114.0, 18.2) + 0.12, 18.2, 30.0, 0.24, 0.46);

    // Second Moored Wooden River Sampan Boat on Sông Chiều South (near Tea Pavilion & Promenade!)
    {
      const bx2 = 195.8;
      const by2 = RIVER_LEVEL_Y + 0.12;
      const bz2 = 16.5;
      const rot2 = -0.22;
      addBox(woodParts, bx2, by2 + 0.14, bz2, 1.95, 0.44, 4.9, 0, rot2, 0);
      const bow2 = new THREE.ConeGeometry(1.05, 1.9, 4);
      bow2.rotateY(Math.PI * 0.25);
      bow2.rotateX(Math.PI * 0.5);
      bow2.scale(0.92, 0.4, 1);
      bow2.rotateY(rot2);
      bow2.translate(bx2 + Math.sin(rot2) * 3.15, by2 + 0.22, bz2 + Math.cos(rot2) * 3.15);
      woodParts.push(bow2);
      const stern2 = new THREE.ConeGeometry(1.05, 1.8, 4);
      stern2.rotateY(Math.PI * 0.25);
      stern2.rotateX(-Math.PI * 0.5);
      stern2.scale(0.92, 0.4, 1);
      stern2.rotateY(rot2);
      stern2.translate(bx2 - Math.sin(rot2) * 3.05, by2 + 0.2, bz2 - Math.cos(rot2) * 3.05);
      woodParts.push(stern2);
      const canopy2 = new THREE.CylinderGeometry(0.94, 0.98, 2.35, 10, 1, true, -Math.PI * 0.5, Math.PI);
      canopy2.rotateZ(Math.PI * 0.5);
      canopy2.rotateY(Math.PI * 0.5 + rot2);
      canopy2.translate(bx2 - Math.sin(rot2) * 0.2, by2 + 0.38, bz2 - Math.cos(rot2) * 0.2);
      parasolParts.push(canopy2);
      addCyl(metalParts, bx2 + Math.sin(rot2) * 2.2, by2 + 0.85, bz2 + Math.cos(rot2) * 2.2, 0.03, 0.04, 1.15, 6);
      const boatOrb2 = new THREE.SphereGeometry(0.16, 8, 8);
      boatOrb2.translate(bx2 + Math.sin(rot2) * 2.2, by2 + 1.46, bz2 + Math.cos(rot2) * 2.2);
      lanternParts.push(boatOrb2);
    }

    // Riverside Wooden Tea Pavilion Gazebo perched on embankment at (184.2, z = 4.0)
    {
      const gx = RIVERSIDE_TEA_PAVILION.x;
      const gz = RIVERSIDE_TEA_PAVILION.z;
      const gy = RIVERSIDE_ROAD_Y + 0.14;
      const hw = RIVERSIDE_TEA_PAVILION.halfW;
      const hd = RIVERSIDE_TEA_PAVILION.halfD;
      addBox(woodParts, gx, gy + 0.08, gz, hw * 2 + 0.2, 0.16, hd * 2 + 0.2);
      for (const sx of [-hw + 0.15, hw - 0.15]) {
        for (const sz of [-hd + 0.15, hd - 0.15]) {
          addCyl(woodParts, gx + sx, gy + 1.55, gz + sz, 0.09, 0.11, 2.95, 8);
        }
      }
      addBox(woodParts, gx, gy + 2.96, gz - hd + 0.15, hw * 2, 0.16, 0.16);
      addBox(woodParts, gx, gy + 2.96, gz + hd - 0.15, hw * 2, 0.16, 0.16);
      addBox(woodParts, gx - hw + 0.15, gy + 2.96, gz, 0.16, 0.16, hd * 2);
      addBox(woodParts, gx + hw - 0.15, gy + 2.96, gz, 0.16, 0.16, hd * 2);
      const pavRoof = new THREE.ConeGeometry(Math.SQRT1_2, 1.45, 4);
      pavRoof.rotateY(Math.PI * 0.25);
      pavRoof.scale(hw * 2 + 1.1, 1.0, hd * 2 + 1.1);
      pavRoof.translate(gx, gy + 3.68, gz);
      parasolParts.push(pavRoof);
      // Built-in low side tea benches & central hanging lantern
      addBox(woodParts, gx, gy + 0.46, gz - hd + 0.42, hw * 1.5, 0.12, 0.44);
      addBox(woodParts, gx, gy + 0.46, gz + hd - 0.42, hw * 1.5, 0.12, 0.44);
      addCyl(metalParts, gx, gy + 2.75, gz, 0.025, 0.025, 0.55, 6);
      const pavBulb = new THREE.SphereGeometry(0.22, 8, 8);
      pavBulb.scale(1, 1.2, 1);
      pavBulb.translate(gx, gy + 2.38, gz);
      lanternParts.push(pavBulb);
    }

    const sidewalkLift = (x: number, z: number) =>
      (x >= 56 && x <= 140 && Math.abs(z) >= 8.0) || x >= 182.4 ? 0.14 : 0;

    // Roadside Wooden Park Benches matching DISTRICT_BENCHES hitboxes
    for (const b of DISTRICT_BENCHES) {
      const by = sampleDistrictTerrainHeight(b.x, b.z) + sidewalkLift(b.x, b.z);
      addBox(woodParts, b.x, by + 0.46, b.z, 1.72, 0.1, 0.52, 0, b.rotY, 0);
      const bxOff = Math.sin(b.rotY) * -0.22;
      const bzOff = Math.cos(b.rotY) * -0.22;
      addBox(woodParts, b.x + bxOff, by + 0.82, b.z + bzOff, 1.72, 0.36, 0.09, 0, b.rotY, 0);
      for (const legOff of [-0.66, 0.66]) {
        const lx = b.x + Math.cos(b.rotY) * legOff;
        const lz = b.z - Math.sin(b.rotY) * legOff;
        addBox(metalParts, lx, by + 0.24, lz, 0.1, 0.46, 0.44, 0, b.rotY, 0);
      }
    }

    // Stylized Parked Curbside Scooters / Mopeds tucked neatly beside shophouses
    for (const sc of DISTRICT_PARKED_SCOOTERS) {
      const sy = sampleDistrictTerrainHeight(sc.x, sc.z) + sidewalkLift(sc.x, sc.z);
      const cosR = Math.cos(sc.rotY);
      const sinR = Math.sin(sc.rotY);
      // Front & rear wheels
      for (const zOff of [-0.52, 0.52]) {
        const wx = sc.x + sinR * zOff;
        const wz = sc.z + cosR * zOff;
        const wheel = new THREE.CylinderGeometry(0.24, 0.24, 0.14, 10);
        wheel.rotateZ(Math.PI * 0.5);
        wheel.rotateY(sc.rotY);
        wheel.translate(wx, sy + 0.24, wz);
        metalParts.push(wheel);
      }
      // Curved coral/warm scooter body, seat & front leg shield
      addBox(parasolParts, sc.x, sy + 0.54, sc.z, 0.38, 0.34, 1.24, 0, sc.rotY, 0);
      addBox(metalParts, sc.x - sinR * 0.18, sy + 0.76, sc.z - cosR * 0.18, 0.34, 0.14, 0.66, 0, sc.rotY, 0);
      addBox(parasolParts, sc.x + sinR * 0.44, sy + 0.78, sc.z + cosR * 0.44, 0.42, 0.52, 0.16, 0, sc.rotY, 0);
      addBox(metalParts, sc.x + sinR * 0.44, sy + 1.06, sc.z + cosR * 0.44, 0.68, 0.07, 0.08, 0, sc.rotY, 0);
      const headlight = new THREE.SphereGeometry(0.09, 7, 7);
      headlight.translate(sc.x + sinR * 0.54, sy + 0.98, sc.z + cosR * 0.54);
      lanternParts.push(headlight);
    }

    // Boulevard & Market Wooden Utility Poles + Overhead Sagging Power Wires
    for (let i = 0; i < DISTRICT_UTILITY_POLES.length; i++) {
      const [px, pz] = DISTRICT_UTILITY_POLES[i];
      const py = sampleDistrictTerrainHeight(px, pz);
      addCyl(woodParts, px, py + 3.4, pz, 0.11, 0.15, 6.8, 7);
      addBox(metalParts, px, py + 6.42, pz, 0.12, 0.12, 1.35);
      addBox(metalParts, px, py + 5.95, pz, 0.1, 0.1, 1.05);
    }
    const poleWirePairs: Array<[number, number]> = [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5],
      [6, 7], [7, 8], [8, 9], [9, 10], [10, 11],
      [1, 7], [3, 9], [4, 10],
    ];
    for (const [aIdx, bIdx] of poleWirePairs) {
      const [ax, az] = DISTRICT_UTILITY_POLES[aIdx];
      const [bx, bz] = DISTRICT_UTILITY_POLES[bIdx];
      const ay = sampleDistrictTerrainHeight(ax, az) + 6.4;
      const by = sampleDistrictTerrainHeight(bx, bz) + 6.4;
      const sag = Math.min(0.85, Math.hypot(bx - ax, bz - az) * 0.045);
      const wire = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ax, ay, az),
        new THREE.Vector3((ax + bx) * 0.5, (ay + by) * 0.5 - sag, (az + bz) * 0.5),
        new THREE.Vector3(bx, by, bz),
      ]);
      metalParts.push(new THREE.TubeGeometry(wire, 10, 0.022, 4, false));
    }

    // Colorful Market & Riverside Promenade Parasols + Café Patio Tables matching DISTRICT_PARASOLS
    for (const [px, pz] of DISTRICT_PARASOLS) {
      const py = sampleDistrictTerrainHeight(px, pz) + (px >= 182.4 ? 0.14 : 0);
      addCyl(woodParts, px, py + 0.72, pz, 0.62, 0.62, 0.08, 12);
      addCyl(metalParts, px, py + 1.32, pz, 0.04, 0.055, 2.6, 8);
      addCyl(woodParts, px - 0.72, py + 0.24, pz + 0.16, 0.22, 0.2, 0.44, 8);
      addCyl(woodParts, px + 0.72, py + 0.24, pz - 0.16, 0.22, 0.2, 0.44, 8);
      const cone = new THREE.ConeGeometry(1.45, 0.56, 8);
      cone.translate(px, py + 2.66, pz);
      parasolParts.push(cone);
    }

    // Festive hanging warm lantern garlands across Chợ Nhỏ, Boulevard & Riverside Promenade!
    const addLanternGarland = (
      x0: number,
      y0: number,
      z0: number,
      x1: number,
      y1: number,
      z1: number,
      sag: number,
      bulbs: number,
    ) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x0, y0, z0),
        new THREE.Vector3((x0 + x1) * 0.5, (y0 + y1) * 0.5 - sag, (z0 + z1) * 0.5),
        new THREE.Vector3(x1, y1, z1),
      ]);
      metalParts.push(new THREE.TubeGeometry(curve, 14, 0.03, 5, false));
      for (let k = 1; k <= bulbs; k++) {
        const p = curve.getPoint(k / (bulbs + 1));
        const orb = new THREE.SphereGeometry(0.21, 8, 8);
        orb.scale(1, 1.24, 1);
        orb.translate(p.x, p.y - 0.25, p.z);
        lanternParts.push(orb);
      }
    };
    // Chợ Nhỏ cross-plaza X garlands
    addLanternGarland(103.5, 6.2, -9.8, 124.5, 6.2, 9.8, 0.75, 7);
    addLanternGarland(103.5, 6.2, 9.8, 124.5, 6.2, -9.8, 0.65, 7);
    // Boulevard welcoming lantern strings
    addLanternGarland(64.0, 5.9, -9.2, 64.0, 5.9, 9.2, 0.65, 5);
    addLanternGarland(80.0, 5.9, -9.2, 80.0, 5.9, 9.2, 0.65, 5);
    // Riverside Promenade festive strings arching between shophouses & river embankment
    addLanternGarland(167.2, RIVERSIDE_ROAD_Y + 5.8, -24.5, 184.2, RIVERSIDE_ROAD_Y + 5.2, -24.5, 0.65, 5);
    addLanternGarland(167.2, RIVERSIDE_ROAD_Y + 5.8, 11.5, 184.2, RIVERSIDE_ROAD_Y + 5.2, 11.5, 0.65, 5);

    // Subtle warm terracotta/wood visual markers across speed bumps
    for (const b of SPEED_BUMPS) {
      const baseY = sampleDistrictTerrainHeight(b.x, b.z);
      if (b.axis === 'x') {
        addBox(woodParts, b.x, baseY - 0.04, b.z, 0.55, 0.1, b.lenZ * 0.92);
      } else {
        addBox(woodParts, b.x, baseY - 0.04, b.z, b.lenX * 0.92, 0.1, 0.55);
      }
    }

    // Road center dashes & pedestrian zebra crosswalks flanking Chợ Nhỏ (separate bucket — no vertexColors!)
    for (let x = 59; x <= 130; x += 6.0) {
      const y = sampleDistrictTerrainHeight(x, 0) + 0.035;
      addBox(roadMarkParts, x, y, 0, 2.6, 0.03, 0.24);
    }
    for (const cx of [92.5, 135.2]) {
      const cy = sampleDistrictTerrainHeight(cx, 0) + 0.036;
      for (let cz = -4.8; cz <= 4.8; cz += 1.2) {
        addBox(roadMarkParts, cx, cy, cz, 2.2, 0.03, 0.48);
      }
    }
    for (let z = -36; z <= 36; z += 6.0) {
      addBox(roadMarkParts, 175.5, RIVERSIDE_ROAD_Y + 0.035, z, 0.24, 0.03, 2.6);
    }

    const rawStone = mergeNormalized(stoneParts, false);
    const rawWood = mergeNormalized(woodParts, false);
    const rawRoadMarks = mergeNormalized(roadMarkParts, false);
    const rawParasols = mergeNormalized(parasolParts, false);
    const rawMetal = mergeNormalized(metalParts, false);
    const rawLanterns = mergeNormalized(lanternParts, false);

    // IMPORTANT: materials.gardenWall, materials.cafeWood & materials.shopAwning use vertexColors: true!
    const mergedStone = rawStone
      ? applyVerticalGradient(rawStone, '#d8c9b6', '#ffffff', 0.85)
      : null;
    const mergedWood = rawWood
      ? applyVerticalGradient(rawWood, '#c4a688', '#ffffff', 0.8)
      : null;
    const mergedParasol = rawParasols
      ? applyVerticalGradient(rawParasols, '#d87353', '#f5c088', 0.85)
      : null;

    return {
      mergedStoneGeo: mergedStone,
      mergedWoodGeo: mergedWood,
      mergedRoadMarksGeo: rawRoadMarks,
      mergedParasolGeo: mergedParasol,
      mergedMetalGeo: rawMetal,
      mergedLanternGeo: rawLanterns,
    };
  }, []);

  // Stylized warm late-afternoon river shader (shimmering gold sun reflection on pale teal water)
  const riverShader = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uWaterDeep: { value: new THREE.Color('#6f9aa6') },
        uWaterShallow: { value: new THREE.Color('#95b7be') },
        uSunHighlight: { value: new THREE.Color('#ffdfad') },
        uFogColor: { value: new THREE.Color('#ebd1b4') },
        uFogNear: { value: 38.0 },
        uFogFar: { value: 138.0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uWaterDeep;
        uniform vec3 uWaterShallow;
        uniform vec3 uSunHighlight;
        uniform vec3 uFogColor;
        uniform float uFogNear;
        uniform float uFogFar;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        void main() {
          float wave1 = sin(vWorldPos.z * 0.38 + uTime * 1.15 + sin(vWorldPos.x * 0.22));
          float wave2 = sin(vWorldPos.x * 0.55 - vWorldPos.z * 0.24 + uTime * 0.82);
          float ripple = (wave1 + wave2) * 0.5;
          float shore = smoothstep(0.0, 0.28, vUv.x);
          vec3 col = mix(uWaterShallow, uWaterDeep, shore);
          float glint = smoothstep(0.58, 0.95, ripple) * (0.32 + 0.22 * shore);
          col = mix(col, uSunHighlight, glint);

          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = smoothstep(uFogNear, uFogFar, dist);
          col = mix(col, uFogColor, fogFactor);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, []);

  const terrainMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.0,
      }),
    [],
  );

  // Populate all district InstancedMeshes once
  useEffect(() => {
    // 1. Buildings: walls, flat parapets, pitched terracotta hip roofs, floor trim ledges
    if (buildingBodyRef.current && buildingRoofRef.current && buildingTrimRef.current) {
      DISTRICT_BUILDINGS.forEach((b, i) => {
        const baseY = sampleDistrictTerrainHeight(b.x, b.z);
        _dummy.position.set(b.x, baseY + b.h * 0.5 - 0.1, b.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(b.w, b.h + 0.2, b.d);
        _dummy.updateMatrix();
        buildingBodyRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.wallColor);
        buildingBodyRef.current!.setColorAt(i, _color);

        const isPitched = b.roofType === 'pitched';
        _dummy.position.set(b.x, baseY + b.h + (isPitched ? 0.06 : 0.18), b.z);
        _dummy.scale.set(
          b.w + (isPitched ? 0.08 : 0.36),
          isPitched ? 0.2 : 0.42,
          b.d + (isPitched ? 0.08 : 0.36),
        );
        _dummy.updateMatrix();
        buildingRoofRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.roofColor);
        buildingRoofRef.current!.setColorAt(i, _color);

        _dummy.position.set(b.x, baseY + Math.min(2.9, b.h * 0.46), b.z);
        _dummy.scale.set(b.w + 0.2, 0.24, b.d + 0.2);
        _dummy.updateMatrix();
        buildingTrimRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.trimColor);
        buildingTrimRef.current!.setColorAt(i, _color);
      });
      for (const m of [buildingBodyRef.current, buildingRoofRef.current, buildingTrimRef.current]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
      }
    }

    if (pitchedRoofRef.current) {
      pitchedBuildings.forEach((b, i) => {
        const baseY = sampleDistrictTerrainHeight(b.x, b.z);
        _dummy.position.set(b.x, baseY + b.h + 1.02, b.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(b.w + 0.65, 1.85, b.d + 0.65);
        _dummy.updateMatrix();
        pitchedRoofRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.roofColor);
        pitchedRoofRef.current!.setColorAt(i, _color);
      });
      pitchedRoofRef.current.instanceMatrix.needsUpdate = true;
      if (pitchedRoofRef.current.instanceColor) pitchedRoofRef.current.instanceColor.needsUpdate = true;
      pitchedRoofRef.current.computeBoundingSphere();
    }

    // 2. Striped shop awnings on ground-floor shops
    if (awningRef.current) {
      awningBuildings.forEach((b, i) => {
        const baseY = sampleDistrictTerrainHeight(b.x, b.z);
        const rotY =
          b.facing === 'S' ? 0 : b.facing === 'N' ? Math.PI : b.facing === 'E' ? Math.PI / 2 : -Math.PI / 2;
        const nx = b.facing === 'E' ? 1 : b.facing === 'W' ? -1 : 0;
        const nz = b.facing === 'S' ? 1 : b.facing === 'N' ? -1 : 0;
        const frontW = b.facing === 'N' || b.facing === 'S' ? b.w : b.d;
        const frontHalf = b.facing === 'N' || b.facing === 'S' ? b.d * 0.5 : b.w * 0.5;
        _dummy.position.set(
          b.x + nx * (frontHalf + 0.82),
          baseY + 2.86,
          b.z + nz * (frontHalf + 0.82),
        );
        _dummy.rotation.set(0, rotY, 0);
        _dummy.rotateX(0.28);
        _dummy.scale.set(Math.min(frontW - 1.2, 6.4), 0.14, 1.65);
        _dummy.updateMatrix();
        awningRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.awningColor ?? '#d97a58');
        awningRef.current!.setColorAt(i, _color);
      });
      awningRef.current.instanceMatrix.needsUpdate = true;
      if (awningRef.current.instanceColor) awningRef.current.instanceColor.needsUpdate = true;
      awningRef.current.computeBoundingSphere();
    }

    // 3. Windows, wooden shutters, shopfront doors & wrought-iron balconies
    if (windowRef.current && shutterRef.current) {
      let sIdx = 0;
      windowPlacements.forEach((w, i) => {
        _dummy.position.set(w.x, w.y, w.z);
        _dummy.rotation.set(0, w.rotY, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        windowRef.current!.setMatrixAt(i, _dummy.matrix);

        if (w.hasShutters) {
          const sx = Math.cos(w.rotY) * 0.72;
          const sz = -Math.sin(w.rotY) * 0.72;
          for (const side of [-1, 1]) {
            _dummy.position.set(w.x + sx * side, w.y, w.z + sz * side);
            _dummy.rotation.set(0, w.rotY + side * 0.16, 0);
            _dummy.scale.set(1, 1, 1);
            _dummy.updateMatrix();
            shutterRef.current!.setMatrixAt(sIdx++, _dummy.matrix);
          }
        }
      });
      windowRef.current.instanceMatrix.needsUpdate = true;
      windowRef.current.computeBoundingSphere();
      shutterRef.current.instanceMatrix.needsUpdate = true;
      shutterRef.current.computeBoundingSphere();
    }

    if (doorRef.current) {
      doorPlacements.forEach((d, i) => {
        _dummy.position.set(d.x, d.y, d.z);
        _dummy.rotation.set(0, d.rotY, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        doorRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(d.color);
        doorRef.current!.setColorAt(i, _color);
      });
      doorRef.current.instanceMatrix.needsUpdate = true;
      if (doorRef.current.instanceColor) doorRef.current.instanceColor.needsUpdate = true;
      doorRef.current.computeBoundingSphere();
    }

    if (balconyRef.current) {
      balconyBuildings.forEach((b, i) => {
        const baseY = sampleDistrictTerrainHeight(b.x, b.z);
        const rotY =
          b.facing === 'S' ? 0 : b.facing === 'N' ? Math.PI : b.facing === 'E' ? Math.PI / 2 : -Math.PI / 2;
        const nx = b.facing === 'E' ? 1 : b.facing === 'W' ? -1 : 0;
        const nz = b.facing === 'S' ? 1 : b.facing === 'N' ? -1 : 0;
        const frontW = b.facing === 'N' || b.facing === 'S' ? b.w : b.d;
        const frontHalf = b.facing === 'N' || b.facing === 'S' ? b.d * 0.5 : b.w * 0.5;
        // Positioned cleanly below upper-floor windows (upperY >= 4.0 bottom) with zero clipping
        _dummy.position.set(
          b.x + nx * (frontHalf + 0.42),
          baseY + Math.min(b.h - 2.65, 3.22),
          b.z + nz * (frontHalf + 0.42),
        );
        _dummy.rotation.set(0, rotY, 0);
        _dummy.scale.set(Math.min(frontW - 2.2, 5.2), 0.56, 0.72);
        _dummy.updateMatrix();
        balconyRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      balconyRef.current.instanceMatrix.needsUpdate = true;
      balconyRef.current.computeBoundingSphere();
    }

    // 4. Market stalls: slanted colourful canopies, wooden display tables, stacked produce crates
    if (stallCanopyRef.current && stallTableRef.current && stallCrateRef.current) {
      MARKET_STALLS.forEach((st, i) => {
        const baseY = sampleDistrictTerrainHeight(st.x, st.z);
        _dummy.position.set(st.x, baseY + 2.55, st.z);
        _dummy.rotation.set(st.rotY === 0 ? 0.14 : -0.14, st.rotY, 0);
        _dummy.scale.set(st.w + 0.3, 0.18, st.d + 0.4);
        _dummy.updateMatrix();
        stallCanopyRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(st.canopyColor);
        stallCanopyRef.current!.setColorAt(i, _color);

        _dummy.position.set(st.x, baseY + 0.52, st.z);
        _dummy.rotation.set(0, st.rotY, 0);
        _dummy.scale.set(st.w * 0.92, 0.95, st.d * 0.72);
        _dummy.updateMatrix();
        stallTableRef.current!.setMatrixAt(i, _dummy.matrix);

        for (let c = 0; c < 2; c++) {
          const offsetX = c === 0 ? -1.1 : 1.1;
          _dummy.position.set(st.x + offsetX, baseY + 1.18, st.z);
          _dummy.rotation.set(0, st.rotY + (c === 0 ? 0.12 : -0.18), 0);
          _dummy.scale.set(1.05, 0.45, 0.9);
          _dummy.updateMatrix();
          stallCrateRef.current!.setMatrixAt(i * 2 + c, _dummy.matrix);
          _color.set(c === 0 ? st.crateColor : '#8ba66b');
          stallCrateRef.current!.setColorAt(i * 2 + c, _color);
        }
      });
      for (const m of [stallCanopyRef.current, stallTableRef.current, stallCrateRef.current]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
      }
    }

    // 4b. Colorful piled market produce (oranges, pomelos, coral dragonfruit, golden mangoes) on every stall
    if (stallProduceRef.current) {
      const fruitPalette = ['#e67f45', '#92ad58', '#d95d54', '#ecc056', '#7fa15b', '#e28848'];
      const clusterOffsets: Array<[number, number, number]> = [
        [-1.25, 1.44, -0.14],
        [-0.96, 1.44, 0.14],
        [-1.1, 1.58, 0.0],
        [-0.14, 1.25, -0.1],
        [0.14, 1.25, 0.1],
        [0.0, 1.38, 0.0],
        [0.96, 1.44, -0.14],
        [1.24, 1.44, 0.14],
        [1.1, 1.58, 0.0],
      ];
      let pIdx = 0;
      MARKET_STALLS.forEach((st, si) => {
        const baseY = sampleDistrictTerrainHeight(st.x, st.z);
        clusterOffsets.forEach(([ox, oy, oz], ci) => {
          _dummy.position.set(st.x + ox, baseY + oy, st.z + oz);
          _dummy.rotation.set(0, ci * 0.7, 0);
          const sc = ci % 3 === 2 ? 0.92 : 1.05;
          _dummy.scale.set(sc, sc * 0.92, sc);
          _dummy.updateMatrix();
          stallProduceRef.current!.setMatrixAt(pIdx, _dummy.matrix);
          const colorIdx = (si * 2 + Math.floor(ci / 3)) % fruitPalette.length;
          _color.set(fruitPalette[colorIdx]);
          stallProduceRef.current!.setColorAt(pIdx, _color);
          pIdx++;
        });
      });
      stallProduceRef.current.instanceMatrix.needsUpdate = true;
      if (stallProduceRef.current.instanceColor) stallProduceRef.current.instanceColor.needsUpdate = true;
      stallProduceRef.current.computeBoundingSphere();
    }

    // 5. Trees positioned cleanly on sloped/hill/riverside ground
    const foliagePalette = ['#7d9a66', '#8ea66a', '#6d8d61', '#a0ac6a', '#769363'];
    if (treeTrunkRef.current && treeCrownLowerRef.current && treeCrownUpperRef.current) {
      DISTRICT_TREES.forEach((t, i) => {
        const baseY = sampleDistrictTerrainHeight(t.x, t.z);
        const sc = t.scale ?? 1;
        _dummy.position.set(t.x, baseY + 1.35 * sc, t.z);
        _dummy.rotation.set(0, i * 1.2, 0);
        _dummy.scale.set(0.28 * sc, 2.75 * sc, 0.28 * sc);
        _dummy.updateMatrix();
        treeTrunkRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(t.x, baseY + 3.15 * sc, t.z);
        _dummy.scale.set(1.65 * sc, 1.25 * sc, 1.65 * sc);
        _dummy.updateMatrix();
        treeCrownLowerRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(foliagePalette[i % foliagePalette.length]);
        treeCrownLowerRef.current!.setColorAt(i, _color);

        _dummy.position.set(t.x + 0.32 * sc, baseY + 4.18 * sc, t.z - 0.18 * sc);
        _dummy.scale.set(1.18 * sc, 0.96 * sc, 1.18 * sc);
        _dummy.updateMatrix();
        treeCrownUpperRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(foliagePalette[(i + 2) % foliagePalette.length]).offsetHSL(0.01, 0.04, 0.05);
        treeCrownUpperRef.current!.setColorAt(i, _color);
      });
      for (const m of [treeTrunkRef.current, treeCrownLowerRef.current, treeCrownUpperRef.current]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
      }
    }

    // 6. Curved gooseneck streetlamps & warm glowing globes
    if (lampPostRef.current && lampHeadRef.current) {
      DISTRICT_LAMPS.forEach((l, i) => {
        const baseY = sampleDistrictTerrainHeight(l.x, l.z);
        const rot = l.rotY ?? 0;
        _dummy.position.set(l.x, baseY, l.z);
        _dummy.rotation.set(0, rot, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        lampPostRef.current!.setMatrixAt(i, _dummy.matrix);

        const armX = Math.sin(rot) * 0.78;
        const armZ = Math.cos(rot) * 0.78;
        _dummy.position.set(l.x + armX, baseY + 4.92, l.z + armZ);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        lampHeadRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      lampPostRef.current.instanceMatrix.needsUpdate = true;
      lampHeadRef.current.instanceMatrix.needsUpdate = true;
      lampPostRef.current.computeBoundingSphere();
      lampHeadRef.current.computeBoundingSphere();
    }

    // 7. Terracotta flower planters with lush greenery & bougainvillea blooms
    const bloomPalette = ['#e46c62', '#f2b857', '#d86685', '#f3e5c8'];
    if (planterPotRef.current && planterBushRef.current && planterBloomRef.current) {
      planterCoords.forEach(([px, pz], i) => {
        const baseY = sampleDistrictTerrainHeight(px, pz) + (px >= 182.4 ? 0.14 : 0);
        _dummy.position.set(px, baseY + 0.27, pz);
        _dummy.rotation.set(0, i * 0.7, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        planterPotRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(px, baseY + 0.74, pz);
        _dummy.scale.set(0.52, 0.44, 0.52);
        _dummy.updateMatrix();
        planterBushRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(foliagePalette[i % foliagePalette.length]);
        planterBushRef.current!.setColorAt(i, _color);

        _dummy.position.set(px + 0.14, baseY + 0.96, pz - 0.1);
        _dummy.scale.set(0.28, 0.24, 0.28);
        _dummy.updateMatrix();
        planterBloomRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(bloomPalette[i % bloomPalette.length]);
        planterBloomRef.current!.setColorAt(i, _color);
      });
      for (const m of [planterPotRef.current, planterBushRef.current, planterBloomRef.current]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
      }
    }

    // 7b. Lush roadside & hillside bush hedges filling terraces and garden strips
    if (hedgeRef.current) {
      hedgeCoords.forEach((h, i) => {
        const baseY = sampleDistrictTerrainHeight(h.x, h.z) + (h.x >= 182.4 ? 0.14 : 0);
        _dummy.position.set(h.x, baseY + h.sy * 0.52, h.z);
        _dummy.rotation.set(0, i * 0.85, 0);
        _dummy.scale.set(h.sx, h.sy, h.sz);
        _dummy.updateMatrix();
        hedgeRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(foliagePalette[i % foliagePalette.length]);
        hedgeRef.current!.setColorAt(i, _color);
      });
      hedgeRef.current.instanceMatrix.needsUpdate = true;
      if (hedgeRef.current.instanceColor) hedgeRef.current.instanceColor.needsUpdate = true;
      hedgeRef.current.computeBoundingSphere();
    }

    // 8. Riverside reed/cattail stalks along Sông Chiều embankment edge
    if (reedRef.current) {
      reedCoords.forEach((r, i) => {
        _dummy.position.set(r.x, RIVER_LEVEL_Y + r.h * 0.45, r.z);
        _dummy.rotation.set(r.leanX, i * 0.9, r.leanZ);
        _dummy.scale.set(1, r.h, 1);
        _dummy.updateMatrix();
        reedRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(i % 3 === 0 ? '#9ab070' : '#7b955c');
        reedRef.current!.setColorAt(i, _color);
      });
      reedRef.current.instanceMatrix.needsUpdate = true;
      if (reedRef.current.instanceColor) reedRef.current.instanceColor.needsUpdate = true;
      reedRef.current.computeBoundingSphere();
    }
  }, [
    awningBuildings,
    balconyBuildings,
    doorPlacements,
    hedgeCoords,
    pitchedBuildings,
    planterCoords,
    reedCoords,
    windowPlacements,
  ]);

  useEffect(() => {
    return () => {
      materials.dispose();
      terrainGeo.dispose();
      terrainMat.dispose();
      riverShader.dispose();
      mergedStoneGeo?.dispose();
      mergedWoodGeo?.dispose();
      mergedRoadMarksGeo?.dispose();
      mergedParasolGeo?.dispose();
      mergedMetalGeo?.dispose();
      mergedLanternGeo?.dispose();
      Object.values(geos).forEach((g) => g.dispose());
    };
  }, [
    materials,
    terrainGeo,
    terrainMat,
    riverShader,
    mergedStoneGeo,
    mergedWoodGeo,
    mergedRoadMarksGeo,
    mergedParasolGeo,
    mergedMetalGeo,
    mergedLanternGeo,
    geos,
  ]);

  useFrame((state) => {
    if (!visible) return;
    if (riverMatRef.current) {
      riverMatRef.current.uniforms.uTime.value = state.clock.elapsedTime;
    }
  });

  return (
    <group name="RiversideDistrict" visible={visible}>
      {/* Continuous sculpted terrain: boulevard, market plaza, north hill, slopes, riverside road */}
      <mesh geometry={terrainGeo} material={terrainMat} receiveShadow />

      {/* Shimmering late-afternoon Sông Chiều & East Canal water strip */}
      <mesh
        position={[232, RIVER_LEVEL_Y, 35]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={riverShader}
      >
        <planeGeometry args={[112, 310, 1, 1]} />
        <primitive object={riverShader} ref={riverMatRef} attach="material" />
      </mesh>
      <mesh
        position={[(EAST_CANAL.minX + EAST_CANAL.maxX) * 0.5, EAST_CANAL.bedY + 0.26, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={riverShader}
      >
        <planeGeometry args={[EAST_CANAL.maxX - EAST_CANAL.minX + 0.4, 20, 1, 1]} />
      </mesh>

      {/* Merged static stone, wood (pier/ramps/boat/tables), parasols, road marks, ironwork & warm lanterns */}
      {mergedStoneGeo && (
        <mesh geometry={mergedStoneGeo} material={materials.gardenWall} castShadow receiveShadow />
      )}
      {mergedWoodGeo && (
        <mesh geometry={mergedWoodGeo} material={materials.cafeWood} castShadow receiveShadow />
      )}
      {mergedRoadMarksGeo && (
        <mesh geometry={mergedRoadMarksGeo} material={materials.roadMark} receiveShadow />
      )}
      {mergedParasolGeo && (
        <mesh geometry={mergedParasolGeo} material={materials.shopAwning} castShadow receiveShadow />
      )}
      {mergedMetalGeo && (
        <mesh geometry={mergedMetalGeo} material={materials.metalDark} castShadow />
      )}
      {mergedLanternGeo && (
        <mesh geometry={mergedLanternGeo} material={materials.lanternGlow} />
      )}

      {/* District shophouses: walls, parapets, pitched terracotta roofs, trims, awnings, windows, shutters, doors & balconies */}
      <instancedMesh
        ref={buildingBodyRef}
        args={[geos.roundedWall, materials.buildingWall, DISTRICT_BUILDINGS.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={buildingRoofRef}
        args={[geos.roundedRoof, materials.buildingRoof, DISTRICT_BUILDINGS.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={pitchedRoofRef}
        args={[geos.pitchedRoof, materials.buildingRoof, pitchedBuildings.length]}
        castShadow
      />
      <instancedMesh
        ref={buildingTrimRef}
        args={[geos.roundedProp, materials.buildingTrim, DISTRICT_BUILDINGS.length]}
        receiveShadow
      />
      <instancedMesh
        ref={awningRef}
        args={[geos.roundedProp, materials.shopAwning, awningBuildings.length]}
        castShadow
      />
      <instancedMesh
        ref={windowRef}
        args={[geos.windowPlane, materials.windowGlass, windowPlacements.length]}
      />
      <instancedMesh
        ref={shutterRef}
        args={[geos.shutterBox, materials.shutterWood, shutterCount]}
      />
      <instancedMesh
        ref={doorRef}
        args={[geos.doorBox, materials.doorWood, doorPlacements.length]}
      />
      <instancedMesh
        ref={balconyRef}
        args={[geos.balconyBox, materials.blueIron, balconyBuildings.length]}
        castShadow
      />

      {/* Market stalls (Chợ Nhỏ) */}
      <instancedMesh
        ref={stallCanopyRef}
        args={[geos.roundedProp, materials.shopAwning, MARKET_STALLS.length]}
        castShadow
      />
      <instancedMesh
        ref={stallTableRef}
        args={[geos.roundedProp, materials.cafeWood, MARKET_STALLS.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={stallCrateRef}
        args={[geos.roundedProp, materials.buildingWall, MARKET_STALLS.length * 2]}
        castShadow
      />
      <instancedMesh
        ref={stallProduceRef}
        args={[geos.produceSphere, materials.blossom, MARKET_STALLS.length * 9]}
        castShadow
      />

      {/* District shade & riverside trees */}
      <instancedMesh
        ref={treeTrunkRef}
        args={[geos.treeTrunk, materials.trunk, DISTRICT_TREES.length]}
        castShadow
      />
      <instancedMesh
        ref={treeCrownLowerRef}
        args={[geos.treeFoliage, materials.foliage, DISTRICT_TREES.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={treeCrownUpperRef}
        args={[geos.treeFoliage, materials.foliage, DISTRICT_TREES.length]}
        castShadow
      />

      {/* Curved gooseneck street lamps */}
      <instancedMesh
        ref={lampPostRef}
        args={[geos.gooseneckLamp, materials.metalDark, DISTRICT_LAMPS.length]}
        castShadow
      />
      <instancedMesh
        ref={lampHeadRef}
        args={[geos.lampGlobe, materials.lampGlow, DISTRICT_LAMPS.length]}
      />

      {/* Terracotta flower planters & bougainvillea */}
      <instancedMesh
        ref={planterPotRef}
        args={[geos.potGeo, materials.terracottaPot, planterCoords.length]}
        castShadow
      />
      <instancedMesh
        ref={planterBushRef}
        args={[geos.treeFoliage, materials.foliage, planterCoords.length]}
        castShadow
      />
      <instancedMesh
        ref={planterBloomRef}
        args={[geos.treeFoliage, materials.blossom, planterCoords.length]}
      />

      {/* Lush roadside & hillside hedges */}
      <instancedMesh
        ref={hedgeRef}
        args={[geos.treeFoliage, materials.foliage, hedgeCoords.length]}
        castShadow
        receiveShadow
      />

      {/* Riverside reeds along Sông Chiều */}
      <instancedMesh
        ref={reedRef}
        args={[geos.reedGeo, materials.foliage, reedCoords.length]}
      />
    </group>
  );
}
