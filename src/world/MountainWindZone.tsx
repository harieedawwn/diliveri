import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  applyVerticalGradient,
  createSculptedCliffColumnGeometry,
  createSculptedRockGeometry,
} from './geometryHelpers';
import { createAlpineRockTexture, createWoodPlankTexture } from './materials';
import {
  CROSSWIND_ZONES,
  MOUNTAIN_ALPINE_PINES,
  MOUNTAIN_PLATEAUS,
  MOUNTAIN_WIND_TOWER,
} from './mountainZoneData';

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

function mergeList(list: THREE.BufferGeometry[], keepColor = false): THREE.BufferGeometry {
  if (list.length === 0) return new THREE.BoxGeometry(0.05, 0.05, 0.05);
  const norm = list.map((g) => normalizeForMerge(g, keepColor));
  const merged = mergeGeometries(norm, false);
  for (const g of norm) g.dispose();
  if (!merged) throw new Error('Failed to merge MountainWindZone geometry');
  return merged;
}

const WIND_STREAK_COUNT = 72;

interface WindStreakSeed {
  zoneIdx: number;
  u: number;
  lateral: number;
  heightFrac: number;
  speedMult: number;
  length: number;
}

interface PennantSpec {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

const PENNANTS: ReadonlyArray<PennantSpec> = [
  { x: 19.6, y: 22.8, z: -61.2, yaw: 0.25 },
  { x: -14.2, y: 30.8, z: -66.5, yaw: 0.18 },
  { x: 15.8, y: 32.8, z: -92.5, yaw: -2.9 },
  { x: -26.5, y: 35.3, z: -94.2, yaw: -2.85 },
  { x: 0.2, y: 36.8, z: -110.5, yaw: 0.35 },
  { x: -2.2, y: 48.2, z: -112.4, yaw: 0.35 },
];

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

/**
 * Max-detail Alpine Mountain Peaks, Towering Wind Station ("Trạm gió đỉnh tháp"),
 * and visible Crosswind Corridors ("Gió ngang mạnh") for tier_5_mech (~15 draw calls total).
 */
export function MountainWindZone({ visible }: { visible: boolean }) {
  const { gl } = useThree();
  const rotorRef = useRef<THREE.Group>(null);
  const anemometerRef = useRef<THREE.Group>(null);
  const windsockRef = useRef<THREE.Group>(null);
  const streakMeshRef = useRef<THREE.InstancedMesh>(null);
  const pennantRefs = useRef<Array<THREE.Mesh | null>>([]);
  const pineTrunkRef = useRef<THREE.InstancedMesh>(null);
  const pineLowerRef = useRef<THREE.InstancedMesh>(null);
  const pineMidRef = useRef<THREE.InstancedMesh>(null);
  const pineTopRef = useRef<THREE.InstancedMesh>(null);
  const clockRef = useRef(0);

  const alpinePines = MOUNTAIN_ALPINE_PINES;

  const textures = useMemo(() => {
    const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
    const rockTex = createAlpineRockTexture(3, 2);
    const woodTex = createWoodPlankTexture(2, 2);
    rockTex.anisotropy = aniso;
    woodTex.anisotropy = aniso;
    return { rockTex, woodTex };
  }, [gl]);

  const geos = useMemo(() => {
    const pineTrunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 1.8, 7);
    const pineConeGeo = applyVerticalGradient(
      new THREE.ConeGeometry(1.12, 2.15, 7),
      '#466347',
      '#88a66e',
      0.85,
    );
    const streakGeo = new THREE.BoxGeometry(0.14, 0.08, 1.0);
    // Tapered aerodynamic turbine blade shape (ExtrudeGeometry for sleek beveled airfoil look)
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.32, 0);
    bladeShape.lineTo(0.32, 0);
    bladeShape.lineTo(0.46, 2.4);
    bladeShape.lineTo(0.24, 9.6);
    bladeShape.lineTo(0.06, 10.7);
    bladeShape.lineTo(-0.08, 10.7);
    bladeShape.lineTo(-0.26, 9.6);
    bladeShape.lineTo(-0.42, 2.4);
    bladeShape.closePath();
    const turbineBladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
    turbineBladeGeo.translate(0, 0.5, -0.09);

    // Triangular cloth pennant geometry (hinged at x=0)
    const penShape = new THREE.Shape();
    penShape.moveTo(0, 0.36);
    penShape.lineTo(1.75, 0.04);
    penShape.lineTo(0, -0.32);
    penShape.closePath();
    const pennantGeo = new THREE.ShapeGeometry(penShape);

    return { pineTrunkGeo, pineConeGeo, streakGeo, turbineBladeGeo, pennantGeo };
  }, []);

  const merged = useMemo(() => {
    const rockParts: THREE.BufferGeometry[] = [];
    const meadowParts: THREE.BufferGeometry[] = [];
    const steelParts: THREE.BufferGeometry[] = [];
    const ivoryParts: THREE.BufferGeometry[] = [];
    const coralParts: THREE.BufferGeometry[] = [];
    const woodParts: THREE.BufferGeometry[] = [];
    const solarParts: THREE.BufferGeometry[] = [];
    const glowParts: THREE.BufferGeometry[] = [];

    const addRoundedBox = (
      target: THREE.BufferGeometry[],
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      radius = 0.22,
      rotX = 0,
      rotY = 0,
      rotZ = 0,
    ) => {
      const r = Math.min(radius, w * 0.25, h * 0.25, d * 0.25);
      const raw = new RoundedBoxGeometry(w, h, d, 1, r);
      if (rotX !== 0) raw.rotateX(rotX);
      if (rotZ !== 0) raw.rotateZ(rotZ);
      if (rotY !== 0) raw.rotateY(rotY);
      raw.translate(x, y, z);
      target.push(raw);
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
    ) => {
      const raw = new THREE.CylinderGeometry(rTop, rBot, h, segs);
      if (rotX !== 0) raw.rotateX(rotX);
      if (rotZ !== 0) raw.rotateZ(rotZ);
      raw.translate(x, y, z);
      target.push(raw);
    };

    // 1. Sculpted Terraced Cliff Columns, Buttress Crags & Sunlit Alpine Meadow Caps
    MOUNTAIN_PLATEAUS.forEach((p, idx) => {
      const cx = (p.minX + p.maxX) * 0.5;
      const cz = (p.minZ + p.maxZ) * 0.5;
      const w = p.maxX - p.minX;
      const d = p.maxZ - p.minZ;

      if (p.id === 'mtn_wind_station_deck') {
        // Steel summit landing deck + crisp ivory helipad apron + painted coral H-pad markings & compass ticks
        addRoundedBox(steelParts, cx, p.topY - 0.68, cz, w, 1.36, d, 0.32);
        addRoundedBox(ivoryParts, cx, p.topY - 0.04, cz, w - 0.9, 0.12, d - 0.9, 0.04);
        const hx = cx + 0.8;
        const hz = cz + 0.8;
        const hRing = new THREE.TorusGeometry(4.2, 0.14, 6, 28);
        hRing.rotateX(Math.PI * 0.5);
        hRing.translate(hx, p.topY + 0.035, hz);
        coralParts.push(hRing);
        // Crisp painted coral "H" helipad bars & 4 radial approach chevrons
        addRoundedBox(coralParts, hx - 1.25, p.topY + 0.032, hz, 0.42, 0.04, 3.4, 0.01);
        addRoundedBox(coralParts, hx + 1.25, p.topY + 0.032, hz, 0.42, 0.04, 3.4, 0.01);
        addRoundedBox(coralParts, hx, p.topY + 0.032, hz, 2.5, 0.04, 0.42, 0.01);
        for (let tick = 0; tick < 4; tick++) {
          const ang = (tick * Math.PI) / 2;
          addRoundedBox(
            coralParts,
            hx + Math.cos(ang) * 4.85,
            p.topY + 0.032,
            hz + Math.sin(ang) * 4.85,
            tick % 2 === 0 ? 0.72 : 0.24,
            0.04,
            tick % 2 === 0 ? 0.24 : 0.72,
            0.01,
          );
        }
        // Galvanized cable tray & strapped alpine telemetry equipment cases beside the NW cabin
        addRoundedBox(steelParts, -10.8, p.topY + 0.05, -120.2, 0.42, 0.08, 4.6, 0.02);
        addRoundedBox(steelParts, -13.6, p.topY + 0.42, -118.4, 1.35, 0.82, 0.95, 0.06);
        addRoundedBox(coralParts, -13.6, p.topY + 0.45, -118.4, 1.4, 0.14, 0.99, 0.02);
        addRoundedBox(woodParts, -13.5, p.topY + 0.34, -116.8, 1.05, 0.68, 0.92, 0.05, 0, 0.18);
        addRoundedBox(steelParts, -14.7, p.topY + 1.68, -114.2, 0.12, 3.35, 0.12, 0.03); // Anemometer mast
        addCyl(steelParts, -2.8, p.topY + 1.65, -115.2, 0.06, 0.1, 3.3, 8); // Windsock mast

        // Open slatted steel safety railings + corner helipad stanchion lamps (South approach clear)
        const postCount = 5;
        for (let k = 0; k < postCount; k++) {
          const frac = k / (postCount - 1);
          const px = p.minX + 0.35 + (w - 0.7) * frac;
          const pz = p.minZ + 0.35 + (d - 0.7) * frac;
          addCyl(steelParts, px, p.topY + 0.45, p.minZ + 0.28, 0.06, 0.07, 0.9, 6);
          addCyl(steelParts, p.minX + 0.28, p.topY + 0.45, pz, 0.06, 0.07, 0.9, 6);
          addCyl(steelParts, p.maxX - 0.28, p.topY + 0.45, pz, 0.06, 0.07, 0.9, 6);
        }
        // Top & mid horizontal coral/steel railing bars
        addRoundedBox(coralParts, cx, p.topY + 0.88, p.minZ + 0.28, w - 0.5, 0.1, 0.1, 0.03);
        addRoundedBox(steelParts, cx, p.topY + 0.46, p.minZ + 0.28, w - 0.5, 0.07, 0.07, 0.02);
        addRoundedBox(coralParts, p.minX + 0.28, p.topY + 0.88, cz, 0.1, 0.1, d - 0.5, 0.03);
        addRoundedBox(steelParts, p.minX + 0.28, p.topY + 0.46, cz, 0.07, 0.07, d - 0.5, 0.02);
        addRoundedBox(coralParts, p.maxX - 0.28, p.topY + 0.88, cz, 0.1, 0.1, d - 0.5, 0.03);
        addRoundedBox(steelParts, p.maxX - 0.28, p.topY + 0.46, cz, 0.07, 0.07, d - 0.5, 0.02);

        const corners: Array<[number, number]> = [
          [p.minX + 0.9, p.minZ + 0.9],
          [p.maxX - 0.9, p.minZ + 0.9],
          [p.minX + 0.9, p.maxZ - 0.9],
          [p.maxX - 0.9, p.maxZ - 0.9],
        ];
        for (const [lx, lz] of corners) {
          addCyl(steelParts, lx, p.topY + 0.28, lz, 0.14, 0.2, 0.52, 8);
          const bulb = new THREE.SphereGeometry(0.2, 8, 8);
          bulb.translate(lx, p.topY + 0.62, lz);
          glowParts.push(bulb);
        }
        return;
      }

      const h = p.topY - p.baseY;
      // Organic sculpted terraced mountain cliff column (width, height, depth, skirtFlare, seed)
      const colH = h - 0.16;
      const colGeo = createSculptedCliffColumnGeometry(w, colH, d, p.skirt, 41 + idx * 23);
      colGeo.translate(cx, p.baseY + colH * 0.5, cz);
      rockParts.push(colGeo);

      // Sculpted organic buttress crags hugging mountain flanks
      const crag1 = createSculptedRockGeometry(
        p.skirt * 1.1,
        h * 0.38,
        p.skirt * 1.0,
        200 + idx * 19,
        '#7a685b',
        '#c6a587',
      );
      crag1.translate(p.minX - p.skirt * 0.42, p.baseY + h * 0.34, p.maxZ + p.skirt * 0.18);
      rockParts.push(crag1);

      const crag2 = createSculptedRockGeometry(
        p.skirt * 1.0,
        h * 0.32,
        p.skirt * 0.95,
        250 + idx * 29,
        '#7a685b',
        '#c9aa8d',
      );
      crag2.translate(p.maxX + p.skirt * 0.36, p.baseY + h * 0.28, p.minZ - p.skirt * 0.22);
      rockParts.push(crag2);

      // Sunlit sage-olive alpine meadow cap flush with walkable topY
      addRoundedBox(meadowParts, cx, p.topY - 0.14, cz, w - 0.25, 0.28, d - 0.25, 0.1);

      // Sculpted alpine granite boulders & low organic heather mounds perched strictly along outer grassy rims
      for (let t = 0; t < 6; t++) {
        const ang = (t / 6) * Math.PI * 2 + idx * 0.7;
        const gx = cx + Math.cos(ang) * (w * 0.455);
        const gz = cz + Math.sin(ang) * (d * 0.455);
        if (t % 2 === 0) {
          const rimRock = createSculptedRockGeometry(0.72, 0.42, 0.62, 500 + idx * 31 + t * 11, '#78695e', '#c6b19a');
          rimRock.translate(gx, p.topY + 0.18, gz);
          rockParts.push(rimRock);
        } else {
          const heather = new THREE.DodecahedronGeometry(0.54, 1);
          heather.scale(1.3, 0.52, 1.15);
          heather.translate(gx, p.topY + 0.16, gz);
          meadowParts.push(heather);
        }
      }

      // Crisp landing pad plate, coral H-pad ring/corners, approach beacons & alpine trail signpost
      if (p.hasPad) {
        const pw = Math.min(w - 4.0, 11.2);
        const pd = Math.min(d - 4.0, 11.2);
        addRoundedBox(ivoryParts, cx, p.topY + 0.02, cz, pw, 0.1, pd, 0.04);
        addRoundedBox(coralParts, cx, p.topY + 0.08, cz - pd * 0.46, pw * 0.62, 0.06, 0.32, 0.02);
        addRoundedBox(coralParts, cx, p.topY + 0.08, cz + pd * 0.46, pw * 0.62, 0.06, 0.32, 0.02);
        // Inner mech-landing pad target circle & corner amber approach bollards
        const padRing = new THREE.TorusGeometry(Math.min(pw, pd) * 0.3, 0.1, 6, 22);
        padRing.rotateX(Math.PI * 0.5);
        padRing.translate(cx, p.topY + 0.085, cz);
        coralParts.push(padRing);
        for (const sx of [-pw * 0.46, pw * 0.46]) {
          for (const sz of [-pd * 0.46, pd * 0.46]) {
            addCyl(steelParts, cx + sx, p.topY + 0.24, cz + sz, 0.1, 0.14, 0.44, 7);
            const led = new THREE.SphereGeometry(0.14, 7, 7);
            led.translate(cx + sx, p.topY + 0.5, cz + sz);
            glowParts.push(led);
          }
        }
        // Weathered wooden alpine trail marker signpost beside pad corner
        addCyl(woodParts, cx + pw * 0.5 + 0.75, p.topY + 1.05, cz + pd * 0.35, 0.07, 0.09, 2.1, 6);
        addRoundedBox(coralParts, cx + pw * 0.5 + 1.12, p.topY + 1.82, cz + pd * 0.35, 0.92, 0.26, 0.08, 0.02, 0, -0.2);
        addRoundedBox(ivoryParts, cx + pw * 0.5 + 0.55, p.topY + 1.48, cz + pd * 0.35, 0.78, 0.22, 0.08, 0.02, 0, 0.25);
      }
    });

    // 2. Towering Wind Station Structure ("Trạm gió đỉnh tháp") on summit peak
    const tx = MOUNTAIN_WIND_TOWER.x;
    const tz = MOUNTAIN_WIND_TOWER.z;
    // CRITICAL: central steel column y=37.3, h=11.2 -> top at 42.9m, flush UNDER y=44m deck!
    addCyl(steelParts, tx, 37.3, tz, 2.2, 3.1, 11.2, 12);
    const legOffsets: Array<[number, number, number, number]> = [
      [-4.2, -4.2, 0.22, -0.22],
      [4.2, -4.2, -0.22, -0.22],
      [-4.2, 4.2, 0.22, 0.22],
      [4.2, 4.2, -0.22, 0.22],
    ];
    for (const [ox, oz, rz, rx] of legOffsets) {
      addCyl(steelParts, tx + ox, 37.3, tz + oz, 0.48, 0.72, 11.8, 8, rx, rz);
    }
    addCyl(coralParts, tx, 40.6, tz, 2.65, 2.78, 1.25, 12);

    // Summit Control Cabin (NW corner, y=44..47.6) + glowing viewport + comms antenna
    addRoundedBox(ivoryParts, -12.6, 45.7, -123.0, 4.2, 3.4, 4.2, 0.22);
    addRoundedBox(coralParts, -12.6, 47.55, -123.0, 4.6, 0.36, 4.6, 0.1);
    addRoundedBox(glowParts, -10.48, 46.1, -122.4, 0.14, 1.15, 2.2, 0.04);
    addCyl(steelParts, -13.8, 49.4, -124.2, 0.05, 0.08, 3.4, 6);
    const cabBeacon = new THREE.SphereGeometry(0.16, 8, 8);
    cabBeacon.translate(-13.8, 51.2, -124.2);
    glowParts.push(cabBeacon);

    // Twin White Geodesic Weather Radar Domes on North edge of Summit Deck (x=-6.8 and x=-3.6, z=-124.4)
    for (const rx of [-6.8, -3.6]) {
      addCyl(steelParts, rx, 44.55, -124.4, 0.92, 1.08, 1.1, 10);
      addCyl(coralParts, rx, 45.14, -124.4, 0.98, 0.98, 0.16, 10);
      const dome = new THREE.IcosahedronGeometry(1.12, 1);
      dome.translate(rx, 46.05, -124.4);
      ivoryParts.push(dome);
    }

    // Giant Wind Turbine Pylon rising cleanly behind the summit deck
    addCyl(ivoryParts, tx, 48.0, MOUNTAIN_WIND_TOWER.rotorZ + 0.6, 0.85, 1.38, 9.8, 12);
    addRoundedBox(
      coralParts,
      tx,
      MOUNTAIN_WIND_TOWER.rotorY,
      MOUNTAIN_WIND_TOWER.rotorZ + 0.9,
      2.2,
      2.1,
      3.8,
      0.45,
    );

    // 3. Scenic East Buttress Alpine Timber Wind-Lookout Gazebo (x=9, z=-100, y=28)
    const gx = 9.0;
    const gz = -100.0;
    const gy = 28.0;
    addRoundedBox(woodParts, gx, gy + 0.14, gz, 5.4, 0.28, 5.4, 0.08);
    for (const sx of [-2.2, 2.2]) {
      for (const sz of [-2.2, 2.2]) {
        addRoundedBox(woodParts, gx + sx, gy + 1.85, gz + sz, 0.26, 3.3, 0.26, 0.04);
      }
    }
    const gRoof = new THREE.ConeGeometry(4.3, 1.9, 4);
    gRoof.rotateY(Math.PI * 0.25);
    gRoof.translate(gx, gy + 4.35, gz);
    coralParts.push(gRoof);
    addRoundedBox(woodParts, gx, gy + 0.62, gz - 1.95, 3.6, 0.14, 0.56, 0.03);
    addRoundedBox(woodParts, gx, gy + 0.62, gz + 1.95, 3.6, 0.14, 0.56, 0.03);
    // Hanging warm shelter lantern inside gazebo
    addCyl(steelParts, gx, gy + 3.1, gz, 0.03, 0.03, 0.7, 6);
    const gLantern = new THREE.SphereGeometry(0.26, 10, 8);
    gLantern.translate(gx, gy + 2.65, gz);
    glowParts.push(gLantern);

    // Helper for alpine tilted solar panel + wooden supply crate clusters
    const addSolarArray = (sx: number, sy: number, sz: number, rotY = 0) => {
      addCyl(steelParts, sx, sy + 0.5, sz, 0.08, 0.11, 1.0, 6);
      addRoundedBox(steelParts, sx, sy + 1.08, sz, 2.4, 0.12, 1.5, 0.03, 0.38, rotY);
      addRoundedBox(solarParts, sx, sy + 1.15, sz, 2.22, 0.06, 1.32, 0.02, 0.38, rotY);
    };
    const addCrateStack = (cx0: number, cy0: number, cz0: number) => {
      addRoundedBox(woodParts, cx0, cy0 + 0.45, cz0, 1.15, 0.9, 1.05, 0.06);
      addRoundedBox(woodParts, cx0 + 1.18, cy0 + 0.36, cz0 + 0.18, 0.88, 0.72, 0.88, 0.05, 0, 0.22);
      addRoundedBox(coralParts, cx0 + 0.15, cy0 + 1.18, cz0 - 0.05, 0.72, 0.56, 0.72, 0.05, 0, -0.16);
    };

    // 4. West Ridge Relay Station (x=-23, z=-75, y=26) + parabolic dish, solar arrays & crates
    addRoundedBox(ivoryParts, -30.0, 27.5, -81.6, 4.2, 3.1, 4.2, 0.2);
    addRoundedBox(coralParts, -30.0, 29.2, -81.6, 4.6, 0.34, 4.6, 0.08);
    addRoundedBox(glowParts, -27.86, 27.9, -81.6, 0.14, 0.95, 1.8, 0.04);
    addCyl(steelParts, -30.0, 33.4, -81.6, 0.2, 0.42, 8.2, 8);
    addCyl(coralParts, -30.0, 36.2, -81.6, 1.45, 0.24, 0.78, 12, Math.PI * 0.32);
    addCyl(glowParts, -30.0, 37.7, -81.6, 0.26, 0.26, 0.35, 8);
    addSolarArray(-24.2, 26.0, -83.4, 0.15);
    addCrateStack(-31.6, 26.0, -76.5);

    // 5. North Crater Bunker (x=-35, z=-103, y=30.5) + heavy bulkhead, solar panels, bollards & crates
    addRoundedBox(steelParts, -41.7, 32.4, -108.5, 4.8, 3.8, 5.8, 0.25);
    addRoundedBox(coralParts, -39.25, 32.1, -108.5, 0.22, 2.7, 3.2, 0.06);
    addRoundedBox(glowParts, -39.15, 33.75, -108.5, 0.22, 0.32, 2.4, 0.05);
    addCyl(steelParts, -30.5, 31.1, -96.5, 0.45, 0.55, 1.2, 8);
    addCyl(steelParts, -39.5, 31.1, -96.5, 0.45, 0.55, 1.2, 8);
    addSolarArray(-32.2, 30.5, -111.2, -0.2);
    addCrateStack(-42.5, 30.5, -101.8);

    // 6. Foothill Staging Mesa: stacked alpine stone cairn, solar beacon & supply crates
    const cairnBase = createSculptedRockGeometry(0.92, 0.42, 0.85, 701, '#857365', '#c9b29a');
    cairnBase.translate(7.2, 18.3, -64.5);
    rockParts.push(cairnBase);
    const cairnMid = createSculptedRockGeometry(0.62, 0.32, 0.58, 709, '#938173', '#d6c1aa');
    cairnMid.translate(7.2, 18.84, -64.5);
    rockParts.push(cairnMid);
    const cairnTop = createSculptedRockGeometry(0.38, 0.24, 0.35, 719, '#a69486', '#e2d0bc');
    cairnTop.translate(7.2, 19.24, -64.5);
    rockParts.push(cairnTop);
    addCrateStack(7.5, 18.0, -71.2);
    addSolarArray(15.2, 18.0, -72.0, 0);

    // 7. Lit Steel Wind-Signal Pennant Masts (matching PENNANTS array)
    for (const pen of PENNANTS) {
      const baseH = 4.9;
      addCyl(steelParts, pen.x, pen.y - baseH * 0.5 + 0.1, pen.z, 0.09, 0.16, baseH, 8);
      const topOrb = new THREE.SphereGeometry(0.18, 8, 8);
      topOrb.translate(pen.x, pen.y + 0.5, pen.z);
      glowParts.push(topOrb);
    }

    return {
      rock: mergeList(rockParts, true),
      meadow: mergeList(meadowParts, false),
      steel: mergeList(steelParts, false),
      ivory: mergeList(ivoryParts, false),
      coral: mergeList(coralParts, false),
      wood: mergeList(woodParts, false),
      solar: mergeList(solarParts, false),
      glow: mergeList(glowParts, false),
    };
  }, []);

  // Populate wind-swept alpine pine InstancedMeshes
  useEffect(() => {
    if (!pineTrunkRef.current || !pineLowerRef.current || !pineMidRef.current || !pineTopRef.current) return;
    const palette = ['#54724e', '#617e54', '#4b6848', '#6b8759'];
    alpinePines.forEach((p, i) => {
      _dummy.position.set(p.x, p.y + 0.9 * p.s, p.z);
      _dummy.rotation.set(0, i * 1.15, p.lean);
      _dummy.scale.set(p.s, p.s, p.s);
      _dummy.updateMatrix();
      pineTrunkRef.current!.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(p.x - p.lean * 0.45, p.y + 2.3 * p.s, p.z);
      _dummy.scale.set(1.18 * p.s, 1.05 * p.s, 1.18 * p.s);
      _dummy.updateMatrix();
      pineLowerRef.current!.setMatrixAt(i, _dummy.matrix);
      _color.set(palette[i % palette.length]);
      pineLowerRef.current!.setColorAt(i, _color);

      _dummy.position.set(p.x - p.lean * 0.72, p.y + 3.55 * p.s, p.z);
      _dummy.scale.set(0.9 * p.s, 0.94 * p.s, 0.9 * p.s);
      _dummy.updateMatrix();
      pineMidRef.current!.setMatrixAt(i, _dummy.matrix);
      pineMidRef.current!.setColorAt(i, _color);

      _dummy.position.set(p.x - p.lean * 0.98, p.y + 4.65 * p.s, p.z);
      _dummy.scale.set(0.6 * p.s, 0.8 * p.s, 0.6 * p.s);
      _dummy.updateMatrix();
      pineTopRef.current!.setMatrixAt(i, _dummy.matrix);
      pineTopRef.current!.setColorAt(i, _color);
    });
    for (const m of [pineTrunkRef.current, pineLowerRef.current, pineMidRef.current, pineTopRef.current]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, [alpinePines]);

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

  useEffect(() => {
    return () => {
      Object.values(merged).forEach((g) => g.dispose());
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(textures).forEach((t) => t.dispose());
      streakMat.dispose();
    };
  }, [merged, geos, textures, streakMat]);

  useFrame((_state, rawDt) => {
    if (!visible) return;
    const dt = Math.min(rawDt, 0.05);
    clockRef.current += dt;
    const t = clockRef.current;

    // Spin giant 3-blade summit wind turbine + 3-cup anemometer + flutter summit windsock
    if (rotorRef.current) {
      rotorRef.current.rotation.z -= dt * 1.25;
    }
    if (anemometerRef.current) {
      anemometerRef.current.rotation.y += dt * 4.8;
    }
    if (windsockRef.current) {
      windsockRef.current.rotation.y = 0.22 + Math.sin(t * 5.8) * 0.16;
      windsockRef.current.rotation.z = Math.sin(t * 8.2) * 0.07;
    }

    // Flutter coral wind-signal pennants smoothly in mountain gale
    for (let i = 0; i < PENNANTS.length; i++) {
      const pm = pennantRefs.current[i];
      if (!pm) continue;
      pm.rotation.y = PENNANTS[i].yaw + Math.sin(t * 7.2 + i * 1.4) * 0.18;
      pm.rotation.z = Math.sin(t * 9.5 + i * 2.1) * 0.07;
    }

    // Sweep visible crosswind air-streak ribbons across all 3 corridors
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
      const prog = (seed.u + (t * zone.speed * 0.65 * seed.speedMult) / Math.max(12, travelLen)) % 1;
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
      _dummy.scale.set(0.6 + fade * 0.7, 0.7 + fade * 0.5, seed.length * (0.35 + fade * 0.85));
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group name="MountainWindZone" visible={visible}>
      <mesh geometry={merged.rock} castShadow receiveShadow>
        <meshStandardMaterial
          color="#ffffff"
          map={textures.rockTex}
          vertexColors
          roughness={0.93}
          metalness={0.02}
        />
      </mesh>
      <mesh geometry={merged.meadow} receiveShadow>
        <meshStandardMaterial color="#879e6a" roughness={0.9} metalness={0.0} />
      </mesh>
      <mesh geometry={merged.steel} castShadow receiveShadow>
        <meshStandardMaterial color="#4a5058" roughness={0.54} metalness={0.44} />
      </mesh>
      <mesh geometry={merged.ivory} castShadow receiveShadow>
        <meshStandardMaterial color="#f1e7d7" roughness={0.76} metalness={0.08} />
      </mesh>
      <mesh geometry={merged.coral} castShadow receiveShadow>
        <meshStandardMaterial color="#df6b4e" roughness={0.62} metalness={0.12} />
      </mesh>
      <mesh geometry={merged.wood} castShadow receiveShadow>
        <meshStandardMaterial
          color="#ffffff"
          map={textures.woodTex}
          roughness={0.82}
          metalness={0.02}
        />
      </mesh>
      <mesh geometry={merged.solar} castShadow>
        <meshStandardMaterial color="#2b4257" roughness={0.24} metalness={0.42} />
      </mesh>
      <mesh geometry={merged.glow}>
        <meshStandardMaterial
          color="#ffd79a"
          emissive="#ffae5c"
          emissiveIntensity={1.6}
          roughness={0.35}
          toneMapped={false}
        />
      </mesh>

      {/* Fluttering coral wind-signal pennants on lit alpine masts */}
      {PENNANTS.map((pen, i) => (
        <mesh
          key={i}
          ref={(el) => {
            pennantRefs.current[i] = el;
          }}
          position={[pen.x, pen.y, pen.z]}
          rotation={[0, pen.yaw, 0]}
          geometry={geos.pennantGeo}
        >
          <meshStandardMaterial color="#df6b4e" roughness={0.72} side={THREE.DoubleSide} />
        </mesh>
      ))}

      {/* Live-spinning 3-cup alpine anemometer atop West summit deck mast */}
      <group ref={anemometerRef} position={[-14.7, 47.42, -114.2]}>
        {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((ang, idx) => (
          <group key={idx} rotation={[0, ang, 0]}>
            <mesh position={[0.42, 0, 0]} rotation={[0, 0, Math.PI * 0.5]}>
              <cylinderGeometry args={[0.025, 0.025, 0.84, 6]} />
              <meshStandardMaterial color="#585e68" roughness={0.45} metalness={0.5} />
            </mesh>
            <mesh position={[0.84, 0, 0]}>
              <sphereGeometry args={[0.14, 8, 8]} />
              <meshStandardMaterial color="#df6b4e" roughness={0.58} metalness={0.12} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Striped coral-and-ivory windsock fluttering horizontally on East summit deck mast */}
      <group ref={windsockRef} position={[-2.8, 47.1, -115.2]}>
        <mesh position={[0.55, 0, 0]} rotation={[0, 0, -Math.PI * 0.5]}>
          <cylinderGeometry args={[0.26, 0.34, 0.72, 10, 1, true]} />
          <meshStandardMaterial color="#df6b4e" roughness={0.74} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[1.22, 0, 0]} rotation={[0, 0, -Math.PI * 0.5]}>
          <cylinderGeometry args={[0.19, 0.26, 0.62, 10, 1, true]} />
          <meshStandardMaterial color="#f5ede0" roughness={0.78} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[1.82, 0, 0]} rotation={[0, 0, -Math.PI * 0.5]}>
          <cylinderGeometry args={[0.12, 0.19, 0.58, 10, 1, true]} />
          <meshStandardMaterial color="#df6b4e" roughness={0.74} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Animated giant 3-blade aerodynamic airfoil wind turbine rotor */}
      <group
        ref={rotorRef}
        position={[
          MOUNTAIN_WIND_TOWER.x,
          MOUNTAIN_WIND_TOWER.rotorY,
          MOUNTAIN_WIND_TOWER.rotorZ - 1.1,
        ]}
      >
        <mesh rotation={[Math.PI * 0.5, 0, 0]} castShadow>
          <cylinderGeometry args={[0.35, 1.05, 1.65, 12]} />
          <meshStandardMaterial color="#df6b4e" roughness={0.48} metalness={0.22} />
        </mesh>
        {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((ang, idx) => (
          <group key={idx} rotation={[0, 0, ang]}>
            <mesh geometry={geos.turbineBladeGeo} castShadow>
              <meshStandardMaterial color="#f5ede0" roughness={0.58} metalness={0.12} />
            </mesh>
            <mesh position={[0, 10.1, 0]}>
              <boxGeometry args={[0.42, 1.4, 0.28]} />
              <meshStandardMaterial color="#df6b4e" roughness={0.54} metalness={0.14} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Wind-swept 3-tier alpine pines */}
      <instancedMesh
        ref={pineTrunkRef}
        args={[geos.pineTrunkGeo, undefined, alpinePines.length]}
        castShadow
      >
        <meshStandardMaterial color="#735b49" roughness={0.92} />
      </instancedMesh>
      <instancedMesh
        ref={pineLowerRef}
        args={[geos.pineConeGeo, undefined, alpinePines.length]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#ffffff" vertexColors roughness={0.86} />
      </instancedMesh>
      <instancedMesh
        ref={pineMidRef}
        args={[geos.pineConeGeo, undefined, alpinePines.length]}
        castShadow
      >
        <meshStandardMaterial color="#ffffff" vertexColors roughness={0.86} />
      </instancedMesh>
      <instancedMesh
        ref={pineTopRef}
        args={[geos.pineConeGeo, undefined, alpinePines.length]}
        castShadow
      >
        <meshStandardMaterial color="#ffffff" vertexColors roughness={0.86} />
      </instancedMesh>

      {/* Visible crosswind air-streak ribbons */}
      <instancedMesh
        ref={streakMeshRef}
        args={[geos.streakGeo, streakMat, WIND_STREAK_COUNT]}
        frustumCulled={false}
      />
    </group>
  );
}
