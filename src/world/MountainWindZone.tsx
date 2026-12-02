import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  CROSSWIND_ZONES,
  MOUNTAIN_PLATEAUS,
  MOUNTAIN_WIND_TOWER,
} from './mountainZoneData';

function normalizeForMerge(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  g.deleteAttribute('uv');
  return g;
}

function mergeList(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  if (!merged) throw new Error('Failed to merge MountainWindZone geometry');
  return merged;
}

const WIND_STREAK_COUNT = 72;

interface WindStreakSeed {
  zoneIdx: number;
  u: number; // progress along corridor 0..1
  lateral: number; // -0.5..0.5 across corridor
  heightFrac: number; // 0.1..0.9 inside altitude band
  speedMult: number;
  length: number;
}

const _dummy = new THREE.Object3D();

/**
 * Stylized Mountain Peaks, Towering Wind Station ("Trạm gió đỉnh tháp"), and visible
 * Crosswind Corridors ("Gió ngang mạnh") for tier_5_mech.
 * Aggressively merged by material + 1 InstancedMesh for wind streaks => ~7 draw calls total.
 */
export function MountainWindZone({ visible }: { visible: boolean }) {
  const rotorRef = useRef<THREE.Group>(null);
  const streakMeshRef = useRef<THREE.InstancedMesh>(null);
  const clockRef = useRef(0);

  const merged = useMemo(() => {
    const rockDarkParts: THREE.BufferGeometry[] = [];
    const rockLightParts: THREE.BufferGeometry[] = [];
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
    ) => {
      const r = Math.min(radius, w * 0.25, h * 0.25, d * 0.25);
      const raw = new RoundedBoxGeometry(w, h, d, 2, r);
      if (rotZ !== 0) raw.rotateZ(rotZ);
      if (rotY !== 0) raw.rotateY(rotY);
      raw.translate(x, y, z);
      target.push(normalizeForMerge(raw));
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
    ) => {
      const raw = new THREE.CylinderGeometry(rTop, rBot, h, segs);
      if (rotX !== 0) raw.rotateX(rotX);
      if (rotZ !== 0) raw.rotateZ(rotZ);
      raw.translate(x, y, z);
      target.push(normalizeForMerge(raw));
      raw.dispose();
    };

    // 1. Mountain plateaus — stylized warm sandstone & slate strata (rounded, layered mesas)
    for (const p of MOUNTAIN_PLATEAUS) {
      const cx = (p.minX + p.maxX) * 0.5;
      const cz = (p.minZ + p.maxZ) * 0.5;
      const w = p.maxX - p.minX;
      const d = p.maxZ - p.minZ;

      if (p.id === 'mtn_wind_station_deck') {
        // Steel summit landing deck + underside truss ring
        addRoundedBox(steelParts, cx, p.topY - 0.65, cz, w, 1.3, d, 0.35);
        addRoundedBox(ivoryParts, cx, p.topY - 0.04, cz, w - 0.9, 0.14, d - 0.9, 0.05);
        // Coral safety edge rails on North/East/West borders (leave South approach clear)
        addRoundedBox(coralParts, cx, p.topY + 0.35, p.minZ + 0.25, w - 1.2, 0.7, 0.26, 0.08);
        addRoundedBox(coralParts, p.minX + 0.25, p.topY + 0.35, cz, 0.26, 0.7, d - 1.2, 0.08);
        addRoundedBox(coralParts, p.maxX - 0.25, p.topY + 0.35, cz, 0.26, 0.7, d - 1.2, 0.08);
        // Corner helipad marker lights
        const corners: Array<[number, number]> = [
          [p.minX + 1.2, p.minZ + 1.2],
          [p.maxX - 1.2, p.minZ + 1.2],
          [p.minX + 1.2, p.maxZ - 1.2],
          [p.maxX - 1.2, p.maxZ - 1.2],
        ];
        for (const [lx, lz] of corners) {
          addCyl(glowParts, lx, p.topY + 0.14, lz, 0.28, 0.32, 0.18, 8);
        }
        continue;
      }

      const h = p.topY - p.baseY;
      // Wide lower mountain skirt (warm slate rock)
      const lowerH = h * 0.62;
      addRoundedBox(
        rockDarkParts,
        cx,
        p.baseY + lowerH * 0.5,
        cz,
        w + p.skirt * 1.45,
        lowerH,
        d + p.skirt * 1.45,
        1.8,
      );
      // Mid sandstone rock tier
      const midH = h * 0.34;
      addRoundedBox(
        rockLightParts,
        cx,
        p.baseY + lowerH + midH * 0.42,
        cz,
        w + p.skirt * 0.52,
        midH,
        d + p.skirt * 0.52,
        1.1,
      );
      // Flat mesa rock cap (exact walkable topY)
      addRoundedBox(rockLightParts, cx, p.topY - 0.85, cz, w, 1.7, d, 0.38);

      // Decorative stepped rock outcrops around mountain shoulders
      addRoundedBox(
        rockDarkParts,
        p.minX - p.skirt * 0.38,
        p.baseY + h * 0.35,
        p.maxZ + p.skirt * 0.18,
        p.skirt * 0.9,
        h * 0.7,
        p.skirt * 0.85,
        0.95,
        0.22,
      );
      addRoundedBox(
        rockDarkParts,
        p.maxX + p.skirt * 0.34,
        p.baseY + h * 0.28,
        p.minZ - p.skirt * 0.22,
        p.skirt * 0.82,
        h * 0.56,
        p.skirt * 0.9,
        0.85,
        -0.18,
      );

      // Landing pad plate & coral rim on destination plateaus
      if (p.hasPad) {
        const pw = Math.min(w - 3.6, 11.5);
        const pd = Math.min(d - 3.6, 11.5);
        addRoundedBox(ivoryParts, cx, p.topY - 0.04, cz, pw, 0.14, pd, 0.05);
        addRoundedBox(coralParts, cx, p.topY + 0.04, cz - pd * 0.46, pw * 0.65, 0.08, 0.36, 0.03);
        addRoundedBox(coralParts, cx, p.topY + 0.04, cz + pd * 0.46, pw * 0.65, 0.08, 0.36, 0.03);
      }
    }

    // 2. Towering Wind Station Structure ("Trạm gió đỉnh tháp") on summit peak
    const tx = MOUNTAIN_WIND_TOWER.x;
    const tz = MOUNTAIN_WIND_TOWER.z;
    // Main central steel cylinder column + 4 slanted heavy truss legs
    addCyl(steelParts, tx, 38.0, tz, 2.2, 3.1, 12.6, 10);
    const legOffsets: Array<[number, number, number, number]> = [
      [-4.2, -4.2, 0.22, -0.22],
      [4.2, -4.2, -0.22, -0.22],
      [-4.2, 4.2, 0.22, 0.22],
      [4.2, 4.2, -0.22, 0.22],
    ];
    for (const [ox, oz, rz, rx] of legOffsets) {
      addCyl(steelParts, tx + ox, 37.6, tz + oz, 0.48, 0.72, 13.0, 8, rx, rz);
    }
    // Coral structural collar band around column
    addCyl(coralParts, tx, 41.2, tz, 2.65, 2.75, 1.35, 10);

    // Control cabin on North-West corner of summit deck (y = 44..47.6)
    addRoundedBox(ivoryParts, -12.6, 45.7, -123.0, 4.2, 3.4, 4.2, 0.22);
    addRoundedBox(coralParts, -12.6, 47.55, -123.0, 4.5, 0.36, 4.5, 0.1);
    // Warm sunlit cabin viewport window
    addRoundedBox(glowParts, -10.48, 46.1, -122.4, 0.14, 1.15, 2.2, 0.04);

    // Giant Wind Turbine Pylon rising behind the summit deck (rotor mounted separately to animate)
    addCyl(ivoryParts, tx, 48.2, MOUNTAIN_WIND_TOWER.rotorZ + 0.6, 0.85, 1.35, 9.5, 10);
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

    // 3. Ridge Relay Station landmarks (west_ridge: x=-23, z=-75, y=26)
    addRoundedBox(ivoryParts, -30.0, 27.5, -81.6, 4.2, 3.1, 4.2, 0.2);
    addRoundedBox(coralParts, -30.0, 29.2, -81.6, 4.5, 0.34, 4.5, 0.08);
    addCyl(steelParts, -30.0, 33.4, -81.6, 0.2, 0.42, 8.2, 8);
    addCyl(coralParts, -30.0, 36.2, -81.6, 1.35, 0.25, 0.75, 10, Math.PI * 0.32);
    addCyl(glowParts, -30.0, 37.7, -81.6, 0.26, 0.26, 0.35, 8);

    // 4. North Crater Bunker landmarks (north_bunker: x=-35, z=-103, y=30.5)
    addRoundedBox(steelParts, -41.7, 32.4, -108.5, 4.8, 3.8, 5.8, 0.25);
    addRoundedBox(coralParts, -39.25, 32.1, -108.5, 0.22, 2.7, 3.2, 0.06);
    addRoundedBox(glowParts, -39.15, 33.75, -108.5, 0.22, 0.32, 2.4, 0.05);
    // Heavy anchor cable bollards along bunker edge
    addCyl(steelParts, -30.5, 31.1, -96.5, 0.45, 0.55, 1.2, 8);
    addCyl(steelParts, -39.5, 31.1, -96.5, 0.45, 0.55, 1.2, 8);

    // 5. Foothill Pad wind-direction beacon pole (x=19, z=-61, y=18)
    addCyl(steelParts, 19.6, 20.6, -61.2, 0.14, 0.22, 5.2, 8);
    addCyl(coralParts, 20.5, 22.8, -61.0, 0.16, 0.34, 1.8, 8, 0, -Math.PI * 0.46);
    addCyl(glowParts, 19.6, 23.35, -61.2, 0.22, 0.22, 0.28, 8);

    return {
      rockDark: mergeList(rockDarkParts),
      rockLight: mergeList(rockLightParts),
      steel: mergeList(steelParts),
      ivory: mergeList(ivoryParts),
      coral: mergeList(coralParts),
      glow: mergeList(glowParts),
    };
  }, []);

  // Deterministic wind streak seeds across the 3 crosswind corridors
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

  const streakGeo = useMemo(() => new THREE.BoxGeometry(0.14, 0.08, 1.0), []);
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

  // Dispose merged geometries & instanced wind streak resources cleanly on unmount
  useEffect(() => {
    return () => {
      merged.rockDark.dispose();
      merged.rockLight.dispose();
      merged.steel.dispose();
      merged.ivory.dispose();
      merged.coral.dispose();
      merged.glow.dispose();
      streakGeo.dispose();
      streakMat.dispose();
    };
  }, [merged, streakGeo, streakMat]);

  useFrame((_state, rawDt) => {
    if (!visible) return;
    const dt = Math.min(rawDt, 0.05);
    clockRef.current += dt;

    // Spin the giant 3-blade summit wind turbine steadily in the mountain gale
    if (rotorRef.current) {
      rotorRef.current.rotation.z -= dt * 1.15;
    }

    // Animate visible wind-streak ribbons sweeping across each crosswind corridor
    const mesh = streakMeshRef.current;
    if (!mesh) return;

    const t = clockRef.current;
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

      // Perpendicular lateral vector (-dirZ, dirX)
      const px = cx + zone.dirX * along - zone.dirZ * across;
      const pz = cz + zone.dirZ * along + zone.dirX * across;
      const py =
        zone.minY +
        (zone.maxY - zone.minY) * seed.heightFrac +
        Math.sin(t * 2.4 + i) * 0.45;

      // Soft taper in/out near corridor entry & exit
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
      <mesh geometry={merged.rockDark} castShadow receiveShadow>
        <meshStandardMaterial color="#8f7f73" roughness={0.94} metalness={0.04} />
      </mesh>
      <mesh geometry={merged.rockLight} castShadow receiveShadow>
        <meshStandardMaterial color="#c4ab93" roughness={0.9} metalness={0.04} />
      </mesh>
      <mesh geometry={merged.steel} castShadow receiveShadow>
        <meshStandardMaterial color="#4a5057" roughness={0.56} metalness={0.42} />
      </mesh>
      <mesh geometry={merged.ivory} castShadow receiveShadow>
        <meshStandardMaterial color="#efe5d4" roughness={0.78} metalness={0.08} />
      </mesh>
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

      {/* Animated giant 3-blade summit wind turbine rotor */}
      <group
        ref={rotorRef}
        position={[
          MOUNTAIN_WIND_TOWER.x,
          MOUNTAIN_WIND_TOWER.rotorY,
          MOUNTAIN_WIND_TOWER.rotorZ - 1.1,
        ]}
      >
        <mesh rotation={[Math.PI * 0.5, 0, 0]} castShadow>
          <cylinderGeometry args={[0.75, 0.95, 1.3, 10]} />
          <meshStandardMaterial color="#df6b4e" roughness={0.5} metalness={0.22} />
        </mesh>
        {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((ang, idx) => (
          <group key={idx} rotation={[0, 0, ang]}>
            <mesh position={[0, 5.4, 0]} castShadow>
              <boxGeometry args={[0.72, 10.4, 0.24]} />
              <meshStandardMaterial color="#f5ede0" roughness={0.62} metalness={0.1} />
            </mesh>
            <mesh position={[0, 9.7, 0]}>
              <boxGeometry args={[0.68, 1.85, 0.26]} />
              <meshStandardMaterial color="#df6b4e" roughness={0.55} metalness={0.14} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Visible crosswind air-streak ribbons (1 draw call) */}
      <instancedMesh
        ref={streakMeshRef}
        args={[streakGeo, streakMat, WIND_STREAK_COUNT]}
        frustumCulled={false}
      />
    </group>
  );
}
