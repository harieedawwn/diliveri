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
  EASTERN_PASS_RAMP,
  MARKET_STALLS,
  RIVER_LEVEL_Y,
  RIVERSIDE_ROAD_Y,
  SPEED_BUMPS,
  sampleDistrictTerrainHeight,
} from './districtData';
import { applyVerticalGradient } from './geometryHelpers';
import { createWorldMaterials } from './materials';

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

/**
 * Generates a continuous sculpted terrain mesh for Quận Ven Sông (x in [52..188], z in [-58..58])
 * with vertex colours smoothly distinguishing asphalt avenues, market plaza tiles, grassy slope banks,
 * and riverside stone embankment — all in 1 single draw call with zero Z-fighting!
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

    // Determine surface biome color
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
      // Grassy retaining slope terraces flanking the downhill road
      col = cGrass;
    } else if (Math.abs(z) > 42) {
      col = cGrass;
    }

    // Drop extreme river-edge vertices straight down into the river bed to form solid stone seawall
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

/**
 * Stylized 3D Quận Ven Sông (Market Square, North Hill, Sloped Descent, Riverside Promenade & Sông Chiều).
 * Budgeted strictly to ~22 draw calls via instancing & geometry merging so Neighbourhood + District
 * together stay well under 150 draw calls on mid-range phones.
 */
export function RiversideDistrict({ visible }: { visible: boolean }) {
  const { gl } = useThree();
  const materials = useMemo(
    () => createWorldMaterials(gl.capabilities.getMaxAnisotropy()),
    [gl],
  );

  const buildingBodyRef = useRef<THREE.InstancedMesh>(null);
  const buildingRoofRef = useRef<THREE.InstancedMesh>(null);
  const buildingTrimRef = useRef<THREE.InstancedMesh>(null);
  const stallCanopyRef = useRef<THREE.InstancedMesh>(null);
  const stallTableRef = useRef<THREE.InstancedMesh>(null);
  const stallCrateRef = useRef<THREE.InstancedMesh>(null);
  const treeTrunkRef = useRef<THREE.InstancedMesh>(null);
  const treeCrownLowerRef = useRef<THREE.InstancedMesh>(null);
  const treeCrownUpperRef = useRef<THREE.InstancedMesh>(null);
  const lampPostRef = useRef<THREE.InstancedMesh>(null);
  const lampHeadRef = useRef<THREE.InstancedMesh>(null);
  const riverMatRef = useRef<THREE.ShaderMaterial>(null);

  const terrainGeo = useMemo(() => buildSculptedDistrictTerrain(), []);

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
    const roundedProp = applyVerticalGradient(
      new RoundedBoxGeometry(1, 1, 1, 1, 0.09),
      '#e2d4c5',
      '#ffffff',
      0.8,
    );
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
    return { roundedWall, roundedRoof, roundedProp, treeTrunk, treeFoliage };
  }, []);

  // Merge static boulevard walls, embankment railing, wooden pier, speed bump stripes & far river bank (2 draw calls!)
  const { mergedStoneGeo, mergedAccentGeo, farHillsGeo } = useMemo(() => {
    const stoneParts: THREE.BufferGeometry[] = [];
    const accentParts: THREE.BufferGeometry[] = [];

    const addBox = (
      list: THREE.BufferGeometry[],
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      rotX = 0,
      rotZ = 0,
    ) => {
      const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(0.08, Math.min(w, h, d) * 0.25));
      if (rotX !== 0) g.rotateX(rotX);
      if (rotZ !== 0) g.rotateZ(rotZ);
      g.translate(x, y, z);
      list.push(g);
    };

    // Boulevard framing garden walls (x = 46.5..90)
    addBox(stoneParts, 68.25, 1.0, -9.3, 43.5, 2.0, 0.9);
    addBox(stoneParts, 68.25, 1.0, 9.3, 43.5, 2.0, 0.9);

    // East Canal concrete retaining banks (clearly shows a 6.2m drainage channel separating districts)
    addBox(stoneParts, EAST_CANAL.minX - 0.12, -0.78, 0, 0.36, 1.62, 18.2);
    addBox(stoneParts, EAST_CANAL.maxX + 0.12, -0.78, 0, 0.36, 1.62, 18.2);
    // West side stone service stair treads (North & South edges of canal so walkers can climb out cleanly)
    for (let step = 0; step < 5; step++) {
      const sx = EAST_CANAL.minX + 0.32 + step * 0.52;
      const sy = -0.18 - step * 0.31;
      addBox(stoneParts, sx, sy, -7.0, 0.56, 0.26, 2.9);
      addBox(stoneParts, sx, sy, 7.0, 0.56, 0.26, 2.9);
    }
    // Twin wooden launch ramps facing each other across the East Canal (communicates bike jump physically!)
    addBox(accentParts, 47.2, 0.18, 0, 2.55, 0.18, 10.6, 0, 0.185);
    addBox(accentParts, 55.8, 0.18, 0, 2.55, 0.18, 10.6, 0, -0.185);
    // Timber support beams under each launch ramp lip
    for (const rz of [-4.2, -1.4, 1.4, 4.2]) {
      addBox(stoneParts, EAST_CANAL.minX - 0.25, 0.2, rz, 0.28, 0.44, 0.28);
      addBox(stoneParts, EAST_CANAL.maxX + 0.25, 0.2, rz, 0.28, 0.44, 0.28);
    }

    // Gateway welcome pillars at x = 46.2 flanking East exit
    addBox(stoneParts, 46.2, 1.65, -7.8, 1.4, 3.3, 1.4);
    addBox(stoneParts, 46.2, 1.65, 7.8, 1.4, 3.3, 1.4);
    addBox(accentParts, 46.2, 3.42, -7.8, 1.65, 0.28, 1.65);
    addBox(accentParts, 46.2, 3.42, 7.8, 1.65, 0.28, 1.65);

    // Riverside stone embankment wall & top bar railing along x = 186.1
    for (let z = -42; z <= 42; z += 4.2) {
      addBox(stoneParts, 186.1, RIVERSIDE_ROAD_Y + 0.62, z, 0.48, 1.0, 0.48);
    }
    addBox(accentParts, 186.1, RIVERSIDE_ROAD_Y + 1.02, 0, 0.22, 0.14, 84.5);
    // North riverside end barrier & South steep Eastern Pass highway guard + distant overpass viaduct
    addBox(stoneParts, 172.5, RIVERSIDE_ROAD_Y + 0.9, -43.5, 28, 1.8, 1.2);
    addBox(stoneParts, 175.5, EASTERN_PASS_RAMP.topY + 0.65, 46.5, 16.5, 1.3, 1.0);
    // Steep pass side curbs framing the climb toward Chân đèo Đông
    addBox(stoneParts, 168.4, -1.3, 42.2, 0.65, 1.2, 7.6, -0.52, 0);
    addBox(stoneParts, 182.6, -1.3, 42.2, 0.65, 1.2, 7.6, -0.52, 0);
    // Distant elevated highway viaduct silhouette across the river & south pass (tier_3_van visual landmark)
    addBox(stoneParts, 186, 4.8, 66, 72, 1.2, 7.5);
    for (const vx of [158, 176, 194, 212]) {
      addBox(stoneParts, vx, 0.2, 66, 2.2, 9.2, 2.4);
    }

    // Wooden riverside pier at Bến đò cuối phố (z = -26, jutting out over Sông Chiều!)
    addBox(accentParts, 190.5, RIVERSIDE_ROAD_Y - 0.12, -26, 9.0, 0.24, 4.4);
    for (const px of [188.2, 191.5, 194.4]) {
      for (const pz of [-27.8, -24.2]) {
        addBox(stoneParts, px, RIVERSIDE_ROAD_Y - 0.95, pz, 0.34, 1.8, 0.34);
      }
    }

    // Subtle warm terracotta/cream visual markers across speed bumps so players spot them coming!
    for (const b of SPEED_BUMPS) {
      const baseY = sampleDistrictTerrainHeight(b.x, b.z);
      if (b.axis === 'x') {
        addBox(accentParts, b.x, baseY - 0.04, b.z, 0.55, 0.1, b.lenZ * 0.92);
      } else {
        addBox(accentParts, b.x, baseY - 0.04, b.z, b.lenX * 0.92, 0.1, 0.55);
      }
    }

    // Road center dashes along boulevard (starting east of canal) & riverside avenue
    for (let x = 59; x <= 130; x += 6.0) {
      const y = sampleDistrictTerrainHeight(x, 0) + 0.03;
      addBox(stoneParts, x, y, 0, 2.6, 0.03, 0.24);
    }
    for (let z = -36; z <= 36; z += 6.0) {
      addBox(stoneParts, 175.5, RIVERSIDE_ROAD_Y + 0.03, z, 0.24, 0.03, 2.6);
    }

    const mergedStone = mergeGeometries(stoneParts, false);
    const mergedAccent = mergeGeometries(accentParts, false);
    for (const p of stoneParts) p.dispose();
    for (const p of accentParts) p.dispose();

    // Far eastern riverbank hills across Sông Chiều (x = 248..275) framing the sunset river vista!
    const hillParts: THREE.BufferGeometry[] = [];
    const farHills: Array<[number, number, number, number]> = [
      [258, -56, 42, 22],
      [266, 0, 52, 26],
      [256, 58, 44, 21],
      [158, -104, 46, 20],
      [158, 104, 46, 20],
    ];
    for (const [hx, hz, r, h] of farHills) {
      const g = new THREE.SphereGeometry(r, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
      g.scale(1.15, h / r, 1.0);
      g.translate(hx, RIVER_LEVEL_Y - 1.5, hz);
      hillParts.push(applyVerticalGradient(g, '#b89c88', '#efe0cf', 0.85));
    }
    const mergedHills = mergeGeometries(hillParts, false);
    for (const p of hillParts) p.dispose();

    return {
      mergedStoneGeo: mergedStone,
      mergedAccentGeo: mergedAccent,
      farHillsGeo: mergedHills,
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

        _dummy.position.set(b.x, baseY + b.h + 0.18, b.z);
        _dummy.scale.set(b.w + 0.36, 0.42, b.d + 0.36);
        _dummy.updateMatrix();
        buildingRoofRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.roofColor);
        buildingRoofRef.current!.setColorAt(i, _color);

        _dummy.position.set(b.x, baseY + Math.min(2.8, b.h * 0.46), b.z);
        _dummy.scale.set(b.w + 0.18, 0.24, b.d + 0.18);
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

    // Market stalls: slanted colourful canopies, wooden display tables, stacked produce crates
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

        // Two colourful produce crates on top of each stall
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

    // Trees positioned cleanly on the sloped/hill/riverside ground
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

    // Street lamps along avenue, slope, and riverside promenade
    if (lampPostRef.current && lampHeadRef.current) {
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
      });
      lampPostRef.current.instanceMatrix.needsUpdate = true;
      lampHeadRef.current.instanceMatrix.needsUpdate = true;
      lampPostRef.current.computeBoundingSphere();
      lampHeadRef.current.computeBoundingSphere();
    }
  }, []);

  useEffect(() => {
    return () => {
      materials.dispose();
      terrainGeo.dispose();
      terrainMat.dispose();
      riverShader.dispose();
      mergedStoneGeo?.dispose();
      mergedAccentGeo?.dispose();
      farHillsGeo?.dispose();
      geos.roundedWall.dispose();
      geos.roundedRoof.dispose();
      geos.roundedProp.dispose();
      geos.treeTrunk.dispose();
      geos.treeFoliage.dispose();
    };
  }, [materials, terrainGeo, terrainMat, riverShader, mergedStoneGeo, mergedAccentGeo, farHillsGeo, geos]);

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
        position={[232, RIVER_LEVEL_Y, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={riverShader}
      >
        <planeGeometry args={[96, 220, 1, 1]} />
        <primitive object={riverShader} ref={riverMatRef} attach="material" />
      </mesh>
      <mesh
        position={[(EAST_CANAL.minX + EAST_CANAL.maxX) * 0.5, EAST_CANAL.bedY + 0.26, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={riverShader}
      >
        <planeGeometry args={[EAST_CANAL.maxX - EAST_CANAL.minX + 0.4, 20, 1, 1]} />
      </mesh>

      {mergedStoneGeo && (
        <mesh geometry={mergedStoneGeo} material={materials.gardenWall} castShadow receiveShadow />
      )}
      {mergedAccentGeo && (
        <mesh geometry={mergedAccentGeo} material={materials.cafeWood} castShadow receiveShadow />
      )}
      {farHillsGeo && <mesh geometry={farHillsGeo} material={materials.distantHill} />}

      {/* District buildings */}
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
        ref={buildingTrimRef}
        args={[geos.roundedProp, materials.buildingTrim, DISTRICT_BUILDINGS.length]}
        receiveShadow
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

      {/* Street lamps */}
      <instancedMesh
        ref={lampPostRef}
        args={[geos.roundedProp, materials.metalDark, DISTRICT_LAMPS.length]}
        castShadow
      />
      <instancedMesh
        ref={lampHeadRef}
        args={[geos.roundedProp, materials.lampGlow, DISTRICT_LAMPS.length]}
      />
    </group>
  );
}
