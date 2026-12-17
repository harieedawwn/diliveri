import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  DISTRICT_BUILDINGS,
  DISTRICT_LAMPS,
  DISTRICT_TREES,
  EAST_CANAL,
  MARKET_STALLS,
  RIVER_LEVEL_Y,
  RIVERSIDE_ROAD_Y,
  SPEED_BUMPS,
  sampleDistrictTerrainHeight,
} from './districtData';
import { applyVerticalGradient, createSoftRadialTexture } from './geometryHelpers';
import { createWorldMaterials } from './materials';

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

/** Normalizes any BufferGeometry so mergeGeometries never fails on mismatched index/attributes */
function prepForMerge(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (!g.getAttribute('uv')) {
    const count = g.getAttribute('position').count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  return g;
}

/** Unit-scale hipped/pitched clay roof geometry (1×1×1 bounding box centered at origin) */
function createPitchedRoofGeo(): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4);
  geo.rotateY(Math.PI * 0.25);
  return applyVerticalGradient(geo, '#d8beaa', '#ffffff', 0.72);
}

/**
 * Generates a continuous sculpted terrain mesh for Quận Ven Sông (x in [48.2..188], z in [-58..58])
 * with textured painterly vertex colours cleanly distinguishing asphalt avenues, market plaza tiles,
 * terraced grassy slope banks, and riverside stone embankment in 1 draw call.
 */
function buildSculptedDistrictTerrain(): THREE.BufferGeometry {
  const minX = 48.2;
  const maxX = 188;
  const minZ = -58;
  const maxZ = 58;
  const segX = 80;
  const segZ = 58;

  const geo = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate((minX + maxX) * 0.5, 0, (minZ + maxZ) * 0.5);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const cRoad = new THREE.Color('#73695f');
  const cPlaza = new THREE.Color('#e2d2ba');
  const cGrass = new THREE.Color('#8ba06d');
  const cGrassHigh = new THREE.Color('#9aad75');
  const cEmbankment = new THREE.Color('#d2c2ac');
  const cSlopeRoad = new THREE.Color('#7a7066');
  const cEarth = new THREE.Color('#cbbba4');
  const cCanalBed = new THREE.Color('#7e7b72');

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
    const onRiverRoad = x >= 167 && x <= 182.6 && z >= -42.5 && z <= 47.0;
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
      col = y > -1.2 ? cGrassHigh : cGrass;
    } else if (Math.abs(z) > 41 || (x >= 92 && x <= 136 && z < -34)) {
      col = y > 1.0 ? cGrassHigh : cGrass;
    }

    // Drop extreme river-edge vertices straight down into the river bed to form solid stone seawall
    if (x > 186.6) {
      y = RIVER_LEVEL_Y - 0.85;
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

interface LanternSpot {
  x: number;
  y: number;
  z: number;
}

/**
 * Stylized 3D Quận Ven Sông (Boulevard, Chợ Nhỏ, North Bakery Hill, Sloped Descent,
 * Riverside Promenade & Bến đò cuối phố).
 * Sông Chiều water & outer sunset hills now live permanently in WorldBackdrop so the river
 * never vanishes when moving into Đèo Đông / Khu công nghiệp.
 */
export function RiversideDistrict({ visible }: { visible: boolean }) {
  const { gl } = useThree();
  const materials = useMemo(
    () => createWorldMaterials(gl.capabilities.getMaxAnisotropy()),
    [gl],
  );

  // Building InstancedMesh refs
  const buildingBodyRef = useRef<THREE.InstancedMesh>(null);
  const buildingPlinthRef = useRef<THREE.InstancedMesh>(null);
  const buildingFlatRoofRef = useRef<THREE.InstancedMesh>(null);
  const buildingPitchedRoofRef = useRef<THREE.InstancedMesh>(null);
  const buildingTrimRef = useRef<THREE.InstancedMesh>(null);
  const buildingAwningRef = useRef<THREE.InstancedMesh>(null);
  const windowGlassRef = useRef<THREE.InstancedMesh>(null);
  const shutterRef = useRef<THREE.InstancedMesh>(null);
  const doorRef = useRef<THREE.InstancedMesh>(null);
  const waterTankRef = useRef<THREE.InstancedMesh>(null);

  // Market & prop refs
  const stallCanopyRef = useRef<THREE.InstancedMesh>(null);
  const stallTableRef = useRef<THREE.InstancedMesh>(null);
  const stallCrateRef = useRef<THREE.InstancedMesh>(null);
  const lanternOrbRef = useRef<THREE.InstancedMesh>(null);

  // Trees, lamps & contact AO
  const treeTrunkRef = useRef<THREE.InstancedMesh>(null);
  const treeCrownLowerRef = useRef<THREE.InstancedMesh>(null);
  const treeCrownMidRef = useRef<THREE.InstancedMesh>(null);
  const treeCrownUpperRef = useRef<THREE.InstancedMesh>(null);
  const lampPostRef = useRef<THREE.InstancedMesh>(null);
  const lampHeadRef = useRef<THREE.InstancedMesh>(null);
  const lampHaloRef = useRef<THREE.InstancedMesh>(null);
  const groundAoRef = useRef<THREE.InstancedMesh>(null);

  const canalMatRef = useRef<THREE.ShaderMaterial>(null);

  const terrainGeo = useMemo(() => buildSculptedDistrictTerrain(), []);

  // Pre-compute facade details counts & placements deterministically
  const facadeData = useMemo(() => {
    const flatRoofs: typeof DISTRICT_BUILDINGS = [];
    const pitchedRoofs: typeof DISTRICT_BUILDINGS = [];
    const awnings: typeof DISTRICT_BUILDINGS = [];
    const tanks: typeof DISTRICT_BUILDINGS = [];
    const windows: Array<{ x: number; y: number; z: number; rotY: number; w: number; h: number }> = [];
    const doors: Array<{ x: number; y: number; z: number; rotY: number; color: string }> = [];

    const doorPalette = ['#6d4c3b', '#4d6f6a', '#8c5a42', '#52606d'];

    DISTRICT_BUILDINGS.forEach((b, idx) => {
      const baseY = sampleDistrictTerrainHeight(b.x, b.z);
      if (b.roofType === 'pitched') pitchedRoofs.push(b);
      else {
        flatRoofs.push(b);
        if (idx % 2 === 0) tanks.push(b);
      }
      if (b.hasAwning) awnings.push(b);

      const facing = b.facing ?? 'S';
      let nx = 0;
      let nz = 1;
      let rotY = 0;
      let faceSpan = b.w;
      let halfDepth = b.d * 0.5;

      if (facing === 'N') {
        nz = -1;
        rotY = Math.PI;
      } else if (facing === 'E') {
        nx = 1;
        nz = 0;
        rotY = Math.PI * 0.5;
        faceSpan = b.d;
        halfDepth = b.w * 0.5;
      } else if (facing === 'W') {
        nx = -1;
        nz = 0;
        rotY = -Math.PI * 0.5;
        faceSpan = b.d;
        halfDepth = b.w * 0.5;
      }

      const tx = -nz;
      const tz = nx;

      // Ground-floor entrance door centered on street-facing facade
      const doorOffset = halfDepth + 0.05;
      doors.push({
        x: b.x + nx * doorOffset,
        y: baseY + 1.12,
        z: b.z + nz * doorOffset,
        rotY,
        color: doorPalette[idx % doorPalette.length],
      });

      // Upper-story and flanking ground-story windows
      const cols = Math.max(2, Math.min(4, Math.floor(faceSpan / 3.1)));
      const spacing = (faceSpan - 2.0) / Math.max(1, cols - 1);
      const startOff = -(faceSpan - 2.0) * 0.5;
      const winDist = halfDepth + 0.05;

      const floors = b.h >= 6.8 ? [baseY + 4.35, baseY + 2.05] : [baseY + 3.95];
      floors.forEach((fy, fIdx) => {
        for (let c = 0; c < cols; c++) {
          const lateral = cols === 1 ? 0 : startOff + c * spacing;
          // Leave center ground-floor open for the door
          if (fIdx === 1 && Math.abs(lateral) < 1.35) continue;
          if (fy > baseY + b.h - 1.15) continue;
          windows.push({
            x: b.x + nx * winDist + tx * lateral,
            y: fy,
            z: b.z + nz * winDist + tz * lateral,
            rotY,
            w: 1.08,
            h: 1.24,
          });
        }
      });
    });

    return { flatRoofs, pitchedRoofs, awnings, tanks, windows, doors };
  }, []);

  // Shared rounded & gradient-baked geometries
  const geos = useMemo(() => {
    const roundedWall = applyVerticalGradient(
      new RoundedBoxGeometry(1, 1, 1, 1, 0.045),
      '#d9cbbe',
      '#ffffff',
      0.85,
    );
    const roundedPlinth = applyVerticalGradient(
      new RoundedBoxGeometry(1, 1, 1, 1, 0.05),
      '#a89784',
      '#d5c7b7',
      0.8,
    );
    const roundedRoof = applyVerticalGradient(
      new RoundedBoxGeometry(1, 1, 1, 1, 0.08),
      '#dfc9b7',
      '#ffffff',
      0.75,
    );
    const pitchedRoof = createPitchedRoofGeo();
    const roundedProp = applyVerticalGradient(
      new RoundedBoxGeometry(1, 1, 1, 1, 0.09),
      '#e2d4c5',
      '#ffffff',
      0.8,
    );
    const windowPlane = new THREE.PlaneGeometry(1, 1);
    const shutterBox = new RoundedBoxGeometry(0.32, 1.26, 0.08, 1, 0.02);
    const doorBox = new RoundedBoxGeometry(1.22, 2.15, 0.12, 1, 0.03);
    const waterTank = new THREE.CylinderGeometry(0.55, 0.55, 1.35, 10);
    const treeTrunk = applyVerticalGradient(
      new THREE.CylinderGeometry(0.4, 0.68, 1, 8),
      '#b8a290',
      '#f8eee4',
      0.75,
    );
    const treeFoliage = applyVerticalGradient(
      new THREE.DodecahedronGeometry(1, 1),
      '#b8b29b',
      '#ffffff',
      0.72,
    );
    const lanternOrb = new THREE.SphereGeometry(0.22, 8, 6);
    const aoPlane = new THREE.PlaneGeometry(1, 1);
    aoPlane.rotateX(-Math.PI / 2);
    const haloPlane = new THREE.PlaneGeometry(1.9, 1.9);

    return {
      roundedWall,
      roundedPlinth,
      roundedRoof,
      pitchedRoof,
      roundedProp,
      windowPlane,
      shutterBox,
      doorBox,
      waterTank,
      treeTrunk,
      treeFoliage,
      lanternOrb,
      aoPlane,
      haloPlane,
    };
  }, []);

  const lampHaloMat = useMemo(() => {
    const tex = createSoftRadialTexture(
      'rgba(255,232,175,0.52)',
      'rgba(255,205,122,0.18)',
      'rgba(255,190,100,0.0)',
      64,
    );
    return new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
  }, []);

  // Merge static stone walls, timber stalls/pier/ferry boat, road markings, and overhead market lantern cables
  const { mergedStoneGeo, mergedAccentGeo, mergedRoadMarkGeo, mergedWireGeo, lanternSpots } =
    useMemo(() => {
      const stoneParts: THREE.BufferGeometry[] = [];
      const accentParts: THREE.BufferGeometry[] = [];
      const roadMarkParts: THREE.BufferGeometry[] = [];
      const wireParts: THREE.BufferGeometry[] = [];
      const lanterns: LanternSpot[] = [];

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
        gradBottom = '#d5c7ba',
        gradTop = '#ffffff',
      ) => {
        const g = applyVerticalGradient(
          prepForMerge(new RoundedBoxGeometry(w, h, d, 1, Math.min(0.08, Math.min(w, h, d) * 0.25))),
          gradBottom,
          gradTop,
          0.85,
        );
        if (rotX !== 0) g.rotateX(rotX);
        if (rotY !== 0) g.rotateY(rotY);
        if (rotZ !== 0) g.rotateZ(rotZ);
        g.translate(x, y, z);
        list.push(g);
      };

      const addMark = (x: number, y: number, z: number, w: number, d: number) => {
        const g = prepForMerge(new THREE.PlaneGeometry(w, d));
        g.rotateX(-Math.PI / 2);
        g.translate(x, y, z);
        roadMarkParts.push(g);
      };

      // Boulevard framing garden walls with top coping (x = 46.5..90)
      addBox(stoneParts, 68.25, 0.96, -9.3, 43.5, 1.92, 0.85);
      addBox(stoneParts, 68.25, 0.96, 9.3, 43.5, 1.92, 0.85);
      addBox(stoneParts, 68.25, 1.98, -9.3, 43.8, 0.16, 1.02, 0, 0, 0, '#d8c8b6', '#f6eee2');
      addBox(stoneParts, 68.25, 1.98, 9.3, 43.8, 0.16, 1.02, 0, 0, 0, '#d8c8b6', '#f6eee2');

      // East Canal concrete retaining banks + west stone service steps
      addBox(stoneParts, EAST_CANAL.minX - 0.12, -0.78, 0, 0.36, 1.62, 18.2);
      addBox(stoneParts, EAST_CANAL.maxX + 0.12, -0.78, 0, 0.36, 1.62, 18.2);
      for (let step = 0; step < 5; step++) {
        const sx = EAST_CANAL.minX + 0.32 + step * 0.52;
        const sy = -0.18 - step * 0.31;
        addBox(stoneParts, sx, sy, -7.0, 0.56, 0.26, 2.9);
        addBox(stoneParts, sx, sy, 7.0, 0.56, 0.26, 2.9);
      }

      // Twin wooden launch ramps facing each other across the East Canal
      addBox(accentParts, 47.2, 0.18, 0, 2.55, 0.18, 10.6, 0, 0, 0.185);
      addBox(accentParts, 55.8, 0.18, 0, 2.55, 0.18, 10.6, 0, 0, -0.185);
      for (const rz of [-4.2, -1.4, 1.4, 4.2]) {
        addBox(stoneParts, EAST_CANAL.minX - 0.25, 0.2, rz, 0.28, 0.44, 0.28);
        addBox(stoneParts, EAST_CANAL.maxX + 0.25, 0.2, rz, 0.28, 0.44, 0.28);
      }

      // Gateway welcome pillars at x = 46.2 flanking East exit
      addBox(stoneParts, 46.2, 1.65, -7.8, 1.4, 3.3, 1.4);
      addBox(stoneParts, 46.2, 1.65, 7.8, 1.4, 3.3, 1.4);
      addBox(accentParts, 46.2, 3.42, -7.8, 1.72, 0.28, 1.72);
      addBox(accentParts, 46.2, 3.42, 7.8, 1.72, 0.28, 1.72);

      // Market stall timber corner posts & crossbars (grounds every canopy firmly!)
      for (const st of MARKET_STALLS) {
        const baseY = sampleDistrictTerrainHeight(st.x, st.z);
        const hw = st.w * 0.45;
        const hd = st.d * 0.42;
        const frontBackSign = st.rotY === 0 ? 1 : -1;
        for (const sx of [-hw, hw]) {
          // Slightly taller back posts so canopy tilts cleanly forward
          addBox(accentParts, st.x + sx, baseY + 1.24, st.z - hd * frontBackSign, 0.13, 2.52, 0.13);
          addBox(accentParts, st.x + sx, baseY + 1.12, st.z + hd * frontBackSign, 0.13, 2.28, 0.13);
        }
        // Horizontal tie beams
        addBox(accentParts, st.x, baseY + 2.42, st.z - hd * frontBackSign, st.w * 0.92, 0.1, 0.1);
        addBox(accentParts, st.x, baseY + 2.22, st.z + hd * frontBackSign, st.w * 0.92, 0.1, 0.1);
      }

      // Festive warm catenary lantern strings crossing Chợ Nhỏ above the main avenue
      const stringXs = [101, 114, 127];
      for (const sx of stringXs) {
        const baseY = sampleDistrictTerrainHeight(sx, 0);
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(sx, baseY + 5.15, -10.8),
          new THREE.Vector3(sx, baseY + 4.35, 0),
          new THREE.Vector3(sx, baseY + 5.15, 10.8),
        );
        wireParts.push(prepForMerge(new THREE.TubeGeometry(curve, 14, 0.025, 5, false)));
        for (let k = 1; k <= 5; k++) {
          const p = curve.getPoint(k / 6);
          lanterns.push({ x: p.x, y: p.y - 0.22, z: p.z });
        }
        // Support poles at outer stall edges
        addBox(accentParts, sx, baseY + 2.6, -10.8, 0.14, 5.2, 0.14);
        addBox(accentParts, sx, baseY + 2.6, 10.8, 0.14, 5.2, 0.14);
      }

      // Riverside stone embankment parapet posts, low curb & timber handrail along x = 186.1
      for (let z = -42; z <= 42; z += 4.2) {
        addBox(stoneParts, 186.1, RIVERSIDE_ROAD_Y + 0.62, z, 0.48, 1.0, 0.48);
      }
      addBox(stoneParts, 186.1, RIVERSIDE_ROAD_Y + 0.24, 0, 0.34, 0.32, 84.5);
      addBox(accentParts, 186.1, RIVERSIDE_ROAD_Y + 1.02, 0, 0.22, 0.14, 84.5);

      // Riverside wooden benches along the embankment facing Sông Chiều (safe outside road)
      for (const bz of [-33, -15, 2, 19, 34]) {
        // Seat & backrest
        addBox(accentParts, 184.9, RIVERSIDE_ROAD_Y + 0.56, bz, 0.58, 0.1, 2.2);
        addBox(accentParts, 184.62, RIVERSIDE_ROAD_Y + 0.92, bz, 0.1, 0.42, 2.2, 0, 0, 0.12);
        // Stone bench legs
        addBox(stoneParts, 184.9, RIVERSIDE_ROAD_Y + 0.34, bz - 0.82, 0.48, 0.38, 0.18);
        addBox(stoneParts, 184.9, RIVERSIDE_ROAD_Y + 0.34, bz + 0.82, 0.48, 0.38, 0.18);
      }

      // North riverside end stone wall + West pass flank wall (leaves Đèo Đông x=168.5..182.5 cleanly OPEN!)
      addBox(stoneParts, 172.5, RIVERSIDE_ROAD_Y + 0.9, -43.5, 28, 1.8, 1.2);
      addBox(stoneParts, 163.2, 1.25, 46.5, 10.4, 1.6, 1.1);
      // Steep pass side curbs framing the climb toward Chân đèo Đông
      addBox(stoneParts, 168.4, -1.3, 42.2, 0.65, 1.2, 7.6, -0.52, 0, 0);
      addBox(stoneParts, 182.6, -1.3, 42.2, 0.65, 1.2, 7.6, -0.52, 0, 0);

      // Wooden riverside pier at Bến đò cuối phố (z = -26, jutting out over Sông Chiều)
      addBox(accentParts, 190.5, RIVERSIDE_ROAD_Y - 0.12, -26, 9.0, 0.24, 4.4);
      // Pier plank ribs & wooden mooring bollards
      for (let px = 186.8; px <= 194.4; px += 0.95) {
        addBox(accentParts, px, RIVERSIDE_ROAD_Y + 0.01, -26, 0.16, 0.05, 4.32);
      }
      for (const px of [188.2, 191.5, 194.4]) {
        for (const pz of [-27.8, -24.2]) {
          addBox(stoneParts, px, RIVERSIDE_ROAD_Y - 0.95, pz, 0.34, 1.8, 0.34);
        }
      }
      addBox(accentParts, 194.55, RIVERSIDE_ROAD_Y + 0.32, -27.7, 0.3, 0.65, 0.3);
      addBox(accentParts, 194.55, RIVERSIDE_ROAD_Y + 0.32, -24.3, 0.3, 0.65, 0.3);

      // Stylized moored wooden ferry boat (thuyền gỗ) docked beside Bến đò cuối phố
      const boatX = 197.2;
      const boatY = RIVER_LEVEL_Y + 0.12;
      const boatZ = -26.0;
      // Main hull bottom & curved gunwales + prow/stern tapered blocks
      addBox(accentParts, boatX, boatY, boatZ, 2.25, 0.56, 6.2, 0, 0.08, 0, '#7c553b', '#b5845d');
      addBox(accentParts, boatX + 0.14, boatY + 0.12, boatZ - 3.35, 1.35, 0.5, 1.5, -0.22, 0.08, 0);
      addBox(accentParts, boatX - 0.14, boatY + 0.12, boatZ + 3.35, 1.35, 0.5, 1.5, 0.22, 0.08, 0);
      // Wooden cross benches (thwarts) & arched bamboo canopy ribs
      addBox(accentParts, boatX, boatY + 0.34, boatZ - 1.4, 2.1, 0.1, 0.48, 0, 0.08, 0);
      addBox(accentParts, boatX, boatY + 0.34, boatZ + 1.4, 2.1, 0.1, 0.48, 0, 0.08, 0);
      addBox(stoneParts, boatX, boatY + 1.12, boatZ, 2.15, 0.92, 2.9, 0, 0.08, 0, '#d8c3a5', '#f3e5cf');
      // Resting wooden oar
      addBox(accentParts, boatX - 0.72, boatY + 0.44, boatZ + 0.6, 0.1, 0.1, 3.6, 0.04, 0.18, 0);

      // Speed bump warm timber-terracotta warning strips
      for (const b of SPEED_BUMPS) {
        const baseY = sampleDistrictTerrainHeight(b.x, b.z);
        if (b.axis === 'x') {
          addBox(accentParts, b.x, baseY - 0.04, b.z, 0.55, 0.1, b.lenZ * 0.92);
        } else {
          addBox(accentParts, b.x, baseY - 0.04, b.z, b.lenX * 0.92, 0.1, 0.55);
        }
      }

      // Crisp road center dashes + market pedestrian crosswalks (polygonOffset material, +0.04m lift)
      for (let x = 59; x <= 131; x += 6.0) {
        const y = sampleDistrictTerrainHeight(x, 0) + 0.045;
        addMark(x, y, 0, 2.6, 0.24);
      }
      for (let z = -36; z <= 36; z += 6.0) {
        addMark(175.5, RIVERSIDE_ROAD_Y + 0.045, z, 0.24, 2.6);
      }
      // Crosswalk zebra bars flanking Chợ Nhỏ entrances (x = 92.5 and x = 134.5)
      for (const cx of [92.5, 134.5]) {
        const y = sampleDistrictTerrainHeight(cx, 0) + 0.045;
        for (let cz = -5.2; cz <= 5.2; cz += 1.3) {
          addMark(cx, y, cz, 2.1, 0.55);
        }
      }

      const mergedStone = mergeGeometries(stoneParts, false);
      const mergedAccent = mergeGeometries(accentParts, false);
      const mergedRoadMark = mergeGeometries(roadMarkParts, false);
      const mergedWire = wireParts.length > 0 ? mergeGeometries(wireParts, false) : null;

      for (const p of stoneParts) p.dispose();
      for (const p of accentParts) p.dispose();
      for (const p of roadMarkParts) p.dispose();
      for (const p of wireParts) p.dispose();

      return {
        mergedStoneGeo: mergedStone,
        mergedAccentGeo: mergedAccent,
        mergedRoadMarkGeo: mergedRoadMark,
        mergedWireGeo: mergedWire,
        lanternSpots: lanterns,
      };
    }, []);

  // East Canal water shader (main Sông Chiều water is now permanently rendered in WorldBackdrop!)
  const canalShader = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uWaterDeep: { value: new THREE.Color('#6a95a1') },
        uWaterShallow: { value: new THREE.Color('#92b5bd') },
        uSunHighlight: { value: new THREE.Color('#ffdfad') },
        uFogColor: { value: new THREE.Color('#ebd1b4') },
        uFogNear: { value: 45.0 },
        uFogFar: { value: 195.0 },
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
          float wave1 = sin(vWorldPos.z * 0.46 + uTime * 1.15 + sin(vWorldPos.x * 0.35));
          float wave2 = sin(vWorldPos.x * 0.65 - vWorldPos.z * 0.30 + uTime * 0.82);
          float ripple = (wave1 + wave2) * 0.5;
          float bank = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
          vec3 col = mix(uWaterShallow, uWaterDeep, bank);
          float glint = smoothstep(0.56, 0.94, ripple) * (0.30 + 0.20 * bank);
          col = mix(col, uSunHighlight, glint);

          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = smoothstep(uFogNear, uFogFar, dist);
          col = mix(col, uFogColor, fogFactor);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, []);

  const totalAoCount = DISTRICT_BUILDINGS.length + MARKET_STALLS.length + DISTRICT_TREES.length;

  // Populate all district InstancedMeshes once
  useEffect(() => {
    const syncMesh = (m: THREE.InstancedMesh | null) => {
      if (!m) return;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    };

    // 1. Buildings: walls, stone plinths, belt trim
    if (buildingBodyRef.current && buildingPlinthRef.current && buildingTrimRef.current) {
      DISTRICT_BUILDINGS.forEach((b, i) => {
        const baseY = sampleDistrictTerrainHeight(b.x, b.z);
        _dummy.position.set(b.x, baseY + b.h * 0.5 - 0.08, b.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(b.w, b.h + 0.16, b.d);
        _dummy.updateMatrix();
        buildingBodyRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.wallColor);
        buildingBodyRef.current!.setColorAt(i, _color);

        // Grounded foundation plinth
        _dummy.position.set(b.x, baseY + 0.34, b.z);
        _dummy.scale.set(b.w + 0.28, 0.78, b.d + 0.28);
        _dummy.updateMatrix();
        buildingPlinthRef.current!.setMatrixAt(i, _dummy.matrix);

        // Mid-story belt cornice
        _dummy.position.set(b.x, baseY + Math.min(3.0, b.h * 0.46), b.z);
        _dummy.scale.set(b.w + 0.22, 0.22, b.d + 0.22);
        _dummy.updateMatrix();
        buildingTrimRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.trimColor);
        buildingTrimRef.current!.setColorAt(i, _color);
      });
      syncMesh(buildingBodyRef.current);
      syncMesh(buildingPlinthRef.current);
      syncMesh(buildingTrimRef.current);
    }

    // 2. Flat & Terrace roofs
    if (buildingFlatRoofRef.current) {
      facadeData.flatRoofs.forEach((b, i) => {
        const baseY = sampleDistrictTerrainHeight(b.x, b.z);
        _dummy.position.set(b.x, baseY + b.h + 0.2, b.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(b.w + 0.44, 0.46, b.d + 0.44);
        _dummy.updateMatrix();
        buildingFlatRoofRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.roofColor);
        buildingFlatRoofRef.current!.setColorAt(i, _color);
      });
      syncMesh(buildingFlatRoofRef.current);
    }

    // 3. Pitched hipped tiled roofs
    if (buildingPitchedRoofRef.current) {
      facadeData.pitchedRoofs.forEach((b, i) => {
        const baseY = sampleDistrictTerrainHeight(b.x, b.z);
        const roofH = Math.min(3.1, Math.min(b.w, b.d) * 0.32);
        _dummy.position.set(b.x, baseY + b.h + roofH * 0.5 - 0.06, b.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(b.w + 0.9, roofH, b.d + 0.9);
        _dummy.updateMatrix();
        buildingPitchedRoofRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.roofColor);
        buildingPitchedRoofRef.current!.setColorAt(i, _color);
      });
      syncMesh(buildingPitchedRoofRef.current);
    }

    // 4. Striped shop awnings
    if (buildingAwningRef.current) {
      facadeData.awnings.forEach((b, i) => {
        const baseY = sampleDistrictTerrainHeight(b.x, b.z);
        const facing = b.facing ?? 'S';
        let ax = b.x;
        let az = b.z;
        let rotY = 0;
        let span = b.w * 0.74;
        if (facing === 'S') {
          az = b.z + b.d * 0.5 + 0.82;
          rotY = 0;
        } else if (facing === 'N') {
          az = b.z - b.d * 0.5 - 0.82;
          rotY = Math.PI;
        } else if (facing === 'E') {
          ax = b.x + b.w * 0.5 + 0.82;
          rotY = Math.PI * 0.5;
          span = b.d * 0.74;
        } else {
          ax = b.x - b.w * 0.5 - 0.82;
          rotY = -Math.PI * 0.5;
          span = b.d * 0.74;
        }
        _dummy.position.set(ax, baseY + 2.95, az);
        _dummy.rotation.set(0, rotY, 0);
        _dummy.rotateX(0.32);
        _dummy.scale.set(span, 0.14, 1.85);
        _dummy.updateMatrix();
        buildingAwningRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.awningColor ?? '#d97a58');
        buildingAwningRef.current!.setColorAt(i, _color);
      });
      syncMesh(buildingAwningRef.current);
    }

    // 5. Facade windows & paired wooden shutters
    if (windowGlassRef.current && shutterRef.current) {
      facadeData.windows.forEach((w, i) => {
        _dummy.position.set(w.x, w.y, w.z);
        _dummy.rotation.set(0, w.rotY, 0);
        _dummy.scale.set(w.w, w.h, 1);
        _dummy.updateMatrix();
        windowGlassRef.current!.setMatrixAt(i, _dummy.matrix);

        const tx = Math.cos(w.rotY);
        const tz = -Math.sin(w.rotY);
        const sideOffset = w.w * 0.5 + 0.17;

        _dummy.position.set(w.x - tx * sideOffset, w.y, w.z - tz * sideOffset);
        _dummy.rotation.set(0, w.rotY, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        shutterRef.current!.setMatrixAt(i * 2, _dummy.matrix);

        _dummy.position.set(w.x + tx * sideOffset, w.y, w.z + tz * sideOffset);
        _dummy.updateMatrix();
        shutterRef.current!.setMatrixAt(i * 2 + 1, _dummy.matrix);
      });
      syncMesh(windowGlassRef.current);
      syncMesh(shutterRef.current);
    }

    // 6. Ground-floor street doors
    if (doorRef.current) {
      facadeData.doors.forEach((d, i) => {
        _dummy.position.set(d.x, d.y, d.z);
        _dummy.rotation.set(0, d.rotY, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        doorRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(d.color);
        doorRef.current!.setColorAt(i, _color);
      });
      syncMesh(doorRef.current);
    }

    // 7. Rooftop water tanks on flat buildings
    if (waterTankRef.current) {
      facadeData.tanks.forEach((b, i) => {
        const baseY = sampleDistrictTerrainHeight(b.x, b.z);
        _dummy.position.set(b.x - b.w * 0.26, baseY + b.h + 1.05, b.z - b.d * 0.24);
        _dummy.rotation.set(0, 0, Math.PI * 0.5);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        waterTankRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      syncMesh(waterTankRef.current);
    }

    // 8. Market stalls: slanted striped canopies, wooden display tables, produce crates
    if (stallCanopyRef.current && stallTableRef.current && stallCrateRef.current) {
      MARKET_STALLS.forEach((st, i) => {
        const baseY = sampleDistrictTerrainHeight(st.x, st.z);
        _dummy.position.set(st.x, baseY + 2.42, st.z);
        _dummy.rotation.set(st.rotY === 0 ? 0.12 : -0.12, st.rotY, 0);
        _dummy.scale.set(st.w + 0.34, 0.16, st.d + 0.44);
        _dummy.updateMatrix();
        stallCanopyRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(st.canopyColor);
        stallCanopyRef.current!.setColorAt(i, _color);

        _dummy.position.set(st.x, baseY + 0.52, st.z);
        _dummy.rotation.set(0, st.rotY, 0);
        _dummy.scale.set(st.w * 0.9, 0.92, st.d * 0.7);
        _dummy.updateMatrix();
        stallTableRef.current!.setMatrixAt(i, _dummy.matrix);

        for (let c = 0; c < 2; c++) {
          const offsetX = c === 0 ? -1.12 : 1.12;
          _dummy.position.set(st.x + offsetX, baseY + 1.16, st.z);
          _dummy.rotation.set(0, st.rotY + (c === 0 ? 0.12 : -0.18), 0);
          _dummy.scale.set(1.05, 0.44, 0.88);
          _dummy.updateMatrix();
          stallCrateRef.current!.setMatrixAt(i * 2 + c, _dummy.matrix);
          _color.set(c === 0 ? st.crateColor : '#8ba66b');
          stallCrateRef.current!.setColorAt(i * 2 + c, _color);
        }
      });
      syncMesh(stallCanopyRef.current);
      syncMesh(stallTableRef.current);
      syncMesh(stallCrateRef.current);
    }

    // 9. Chợ Nhỏ hanging warm paper lanterns
    if (lanternOrbRef.current) {
      lanternSpots.forEach((l, i) => {
        _dummy.position.set(l.x, l.y, l.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1.0, 1.25, 1.0);
        _dummy.updateMatrix();
        lanternOrbRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      syncMesh(lanternOrbRef.current);
    }

    // 10. Trees with 3-lobe fluffy crowns matching Neighbourhood
    const foliagePalette = ['#7d9a66', '#8ea66a', '#6d8d61', '#a0ac6a', '#769363'];
    if (
      treeTrunkRef.current &&
      treeCrownLowerRef.current &&
      treeCrownMidRef.current &&
      treeCrownUpperRef.current
    ) {
      DISTRICT_TREES.forEach((t, i) => {
        const baseY = sampleDistrictTerrainHeight(t.x, t.z);
        const sc = t.scale ?? 1;
        _dummy.position.set(t.x, baseY + 1.38 * sc, t.z);
        _dummy.rotation.set(0, i * 1.2, 0);
        _dummy.scale.set(0.28 * sc, 2.8 * sc, 0.28 * sc);
        _dummy.updateMatrix();
        treeTrunkRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(t.x - 0.18 * sc, baseY + 3.05 * sc, t.z + 0.15 * sc);
        _dummy.scale.set(1.65 * sc, 1.22 * sc, 1.65 * sc);
        _dummy.updateMatrix();
        treeCrownLowerRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(foliagePalette[i % foliagePalette.length]);
        treeCrownLowerRef.current!.setColorAt(i, _color);

        _dummy.position.set(t.x + 0.56 * sc, baseY + 3.55 * sc, t.z - 0.34 * sc);
        _dummy.scale.set(1.32 * sc, 1.04 * sc, 1.32 * sc);
        _dummy.updateMatrix();
        treeCrownMidRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(foliagePalette[(i + 1) % foliagePalette.length]).offsetHSL(0.008, 0.03, 0.03);
        treeCrownMidRef.current!.setColorAt(i, _color);

        _dummy.position.set(t.x - 0.12 * sc, baseY + 4.32 * sc, t.z - 0.12 * sc);
        _dummy.scale.set(1.08 * sc, 0.92 * sc, 1.08 * sc);
        _dummy.updateMatrix();
        treeCrownUpperRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(foliagePalette[(i + 2) % foliagePalette.length]).offsetHSL(0.015, 0.05, 0.06);
        treeCrownUpperRef.current!.setColorAt(i, _color);
      });
      syncMesh(treeTrunkRef.current);
      syncMesh(treeCrownLowerRef.current);
      syncMesh(treeCrownMidRef.current);
      syncMesh(treeCrownUpperRef.current);
    }

    // 11. Street lamps + soft dusk glow halos
    if (lampPostRef.current && lampHeadRef.current && lampHaloRef.current) {
      DISTRICT_LAMPS.forEach((l, i) => {
        const baseY = sampleDistrictTerrainHeight(l.x, l.z);
        const rot = l.rotY ?? 0;
        _dummy.position.set(l.x, baseY + 2.6, l.z);
        _dummy.rotation.set(0, rot, 0);
        _dummy.scale.set(0.11, 5.2, 0.11);
        _dummy.updateMatrix();
        lampPostRef.current!.setMatrixAt(i, _dummy.matrix);

        const armX = Math.sin(rot) * 0.65;
        const armZ = Math.cos(rot) * 0.65;
        _dummy.position.set(l.x + armX, baseY + 5.15, l.z + armZ);
        _dummy.scale.set(0.28, 0.2, 0.36);
        _dummy.updateMatrix();
        lampHeadRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(l.x + armX, baseY + 5.05, l.z + armZ);
        _dummy.rotation.set(0, rot + Math.PI * 0.25, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        lampHaloRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      syncMesh(lampPostRef.current);
      syncMesh(lampHeadRef.current);
      syncMesh(lampHaloRef.current);
    }

    // 12. Ground contact AO pads under buildings, stalls & trees
    if (groundAoRef.current) {
      let idx = 0;
      for (const b of DISTRICT_BUILDINGS) {
        const baseY = sampleDistrictTerrainHeight(b.x, b.z);
        _dummy.position.set(b.x, baseY + 0.04, b.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(b.w * 1.24, 1, b.d * 1.24);
        _dummy.updateMatrix();
        groundAoRef.current.setMatrixAt(idx++, _dummy.matrix);
      }
      for (const st of MARKET_STALLS) {
        const baseY = sampleDistrictTerrainHeight(st.x, st.z);
        _dummy.position.set(st.x, baseY + 0.04, st.z);
        _dummy.rotation.set(0, st.rotY, 0);
        _dummy.scale.set(st.w * 1.28, 1, st.d * 1.32);
        _dummy.updateMatrix();
        groundAoRef.current.setMatrixAt(idx++, _dummy.matrix);
      }
      for (const t of DISTRICT_TREES) {
        const baseY = sampleDistrictTerrainHeight(t.x, t.z);
        const sc = t.scale ?? 1;
        _dummy.position.set(t.x, baseY + 0.04, t.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(3.4 * sc, 1, 3.4 * sc);
        _dummy.updateMatrix();
        groundAoRef.current.setMatrixAt(idx++, _dummy.matrix);
      }
      syncMesh(groundAoRef.current);
    }
  }, [facadeData, lanternSpots]);

  useEffect(() => {
    return () => {
      materials.dispose();
      terrainGeo.dispose();
      canalShader.dispose();
      lampHaloMat.map?.dispose();
      lampHaloMat.dispose();
      mergedStoneGeo?.dispose();
      mergedAccentGeo?.dispose();
      mergedRoadMarkGeo?.dispose();
      mergedWireGeo?.dispose();
      Object.values(geos).forEach((g) => g.dispose());
    };
  }, [
    materials,
    terrainGeo,
    canalShader,
    lampHaloMat,
    mergedStoneGeo,
    mergedAccentGeo,
    mergedRoadMarkGeo,
    mergedWireGeo,
    geos,
  ]);

  useFrame((state) => {
    if (!visible) return;
    if (canalMatRef.current) {
      canalMatRef.current.uniforms.uTime.value = state.clock.elapsedTime;
      const fog = state.scene.fog;
      if (fog instanceof THREE.Fog) {
        canalMatRef.current.uniforms.uFogColor.value.copy(fog.color);
        canalMatRef.current.uniforms.uFogNear.value = fog.near;
        canalMatRef.current.uniforms.uFogFar.value = fog.far;
      }
    }
  });

  return (
    <group name="RiversideDistrict" visible={visible}>
      {/* Textured sculpted terrain: boulevard, Chợ Nhỏ plaza, north hill, slopes, riverside road */}
      <mesh geometry={terrainGeo} material={materials.terrainVertex} receiveShadow />

      {/* East Canal water strip (main Sông Chiều lives permanently in WorldBackdrop) */}
      <mesh
        position={[(EAST_CANAL.minX + EAST_CANAL.maxX) * 0.5, EAST_CANAL.bedY + 0.26, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <planeGeometry args={[EAST_CANAL.maxX - EAST_CANAL.minX + 0.4, 20, 1, 1]} />
        <primitive object={canalShader} ref={canalMatRef} attach="material" />
      </mesh>

      {mergedStoneGeo && (
        <mesh geometry={mergedStoneGeo} material={materials.gardenWall} castShadow receiveShadow />
      )}
      {mergedAccentGeo && (
        <mesh geometry={mergedAccentGeo} material={materials.cafeWood} castShadow receiveShadow />
      )}
      {mergedRoadMarkGeo && (
        <mesh geometry={mergedRoadMarkGeo} material={materials.roadMark} receiveShadow />
      )}
      {mergedWireGeo && <mesh geometry={mergedWireGeo} material={materials.wire} />}

      {/* Ground contact AO pads */}
      <instancedMesh
        ref={groundAoRef}
        args={[geos.aoPlane, materials.groundAo, totalAoCount]}
      />

      {/* District buildings — full Neighbourhood-grade architecture */}
      <instancedMesh
        ref={buildingBodyRef}
        args={[geos.roundedWall, materials.buildingWall, DISTRICT_BUILDINGS.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={buildingPlinthRef}
        args={[geos.roundedPlinth, materials.buildingPlinth, DISTRICT_BUILDINGS.length]}
        receiveShadow
      />
      {facadeData.flatRoofs.length > 0 && (
        <instancedMesh
          ref={buildingFlatRoofRef}
          args={[geos.roundedRoof, materials.buildingRoof, facadeData.flatRoofs.length]}
          castShadow
          receiveShadow
        />
      )}
      {facadeData.pitchedRoofs.length > 0 && (
        <instancedMesh
          ref={buildingPitchedRoofRef}
          args={[geos.pitchedRoof, materials.buildingRoof, facadeData.pitchedRoofs.length]}
          castShadow
          receiveShadow
        />
      )}
      <instancedMesh
        ref={buildingTrimRef}
        args={[geos.roundedProp, materials.buildingTrim, DISTRICT_BUILDINGS.length]}
        receiveShadow
      />
      {facadeData.awnings.length > 0 && (
        <instancedMesh
          ref={buildingAwningRef}
          args={[geos.roundedProp, materials.shopAwning, facadeData.awnings.length]}
          castShadow
        />
      )}
      {facadeData.windows.length > 0 && (
        <>
          <instancedMesh
            ref={windowGlassRef}
            args={[geos.windowPlane, materials.windowGlass, facadeData.windows.length]}
          />
          <instancedMesh
            ref={shutterRef}
            args={[geos.shutterBox, materials.shutterWood, facadeData.windows.length * 2]}
          />
        </>
      )}
      {facadeData.doors.length > 0 && (
        <instancedMesh
          ref={doorRef}
          args={[geos.doorBox, materials.doorWood, facadeData.doors.length]}
        />
      )}
      {facadeData.tanks.length > 0 && (
        <instancedMesh
          ref={waterTankRef}
          args={[geos.waterTank, materials.waterTank, facadeData.tanks.length]}
          castShadow
        />
      )}

      {/* Market stalls (Chợ Nhỏ) + overhead warm lanterns */}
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
      {lanternSpots.length > 0 && (
        <instancedMesh
          ref={lanternOrbRef}
          args={[geos.lanternOrb, materials.lanternGlow, lanternSpots.length]}
        />
      )}

      {/* District shade & riverside trees (3-lobe fluffy crowns) */}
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
        ref={treeCrownMidRef}
        args={[geos.treeFoliage, materials.foliage, DISTRICT_TREES.length]}
        castShadow
      />
      <instancedMesh
        ref={treeCrownUpperRef}
        args={[geos.treeFoliage, materials.foliage, DISTRICT_TREES.length]}
        castShadow
      />

      {/* Street lamps + soft dusk halos */}
      <instancedMesh
        ref={lampPostRef}
        args={[geos.roundedProp, materials.metalDark, DISTRICT_LAMPS.length]}
        castShadow
      />
      <instancedMesh
        ref={lampHeadRef}
        args={[geos.roundedProp, materials.lampGlow, DISTRICT_LAMPS.length]}
      />
      <instancedMesh
        ref={lampHaloRef}
        args={[geos.haloPlane, lampHaloMat, DISTRICT_LAMPS.length]}
      />
    </group>
  );
}
