import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WORLD_ZONES } from '../config/progression';
import { runtimeState, useGameStore } from '../game/store';
import type { LocomotionId, WorldLayerZoneId } from '../game/types';
import { AmbientLife } from './AmbientLife';
import { sampleWorldTerrainHeight } from './collision';
import { ElevatedSkateZone } from './ElevatedSkateZone';
import { MountainWindZone } from './MountainWindZone';
import { sampleMountainTopHeight } from './mountainZoneData';
import { DESTINATIONS } from './neighbourhoodData';
import { Neighbourhood } from './Neighbourhood';
import { RiversideDistrict } from './RiversideDistrict';
import { sampleElevatedTopHeight } from './skateZoneData';
import { VanZones } from './VanZones';

/**
 * Diegetic destination ring + sunlit beam kept at the WorldZoneManager root so
 * delivery beacons in Quận Ven Sông remain visible even when Neighbourhood culls.
 */
function DestinationBeacon() {
  const beaconGroupRef = useRef<THREE.Group>(null);
  const beaconRingRef = useRef<THREE.Mesh>(null);
  const beaconBeamRef = useRef<THREE.Mesh>(null);
  const beaconMatRef = useRef<THREE.MeshBasicMaterial>(null);

  useFrame((state) => {
    const group = beaconGroupRef.current;
    if (!group) return;

    const activeRun = useGameStore.getState().activeRun;
    if (!activeRun) {
      group.visible = false;
      return;
    }

    let nearestDest: (typeof DESTINATIONS)[keyof typeof DESTINATIONS] | null = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < activeRun.parcels.length; i++) {
      const p = activeRun.parcels[i];
      if (p.delivered) continue;
      if (p.order.destinationId === 'sky_pad') continue;
      const d = DESTINATIONS[p.order.destinationId];
      if (!d) continue;
      const dx = d.x - runtimeState.playerX;
      const dz = d.z - runtimeState.playerZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        nearestDest = d;
      }
    }

    if (!nearestDest) {
      group.visible = false;
      return;
    }

    group.visible = true;
    const t = state.clock.elapsedTime;
    const mtnY = sampleMountainTopHeight(nearestDest.x, nearestDest.z);
    const elevY = sampleElevatedTopHeight(nearestDest.x, nearestDest.z);
    const destGroundY =
      mtnY !== null
        ? mtnY
        : elevY !== null
          ? elevY
          : sampleWorldTerrainHeight(nearestDest.x, nearestDest.z);
    group.position.set(nearestDest.x, destGroundY + 0.18, nearestDest.z);

    if (beaconRingRef.current) {
      const pulse = 1 + 0.08 * Math.sin(t * 2.8);
      beaconRingRef.current.scale.set(pulse, pulse, 1);
    }
    if (beaconBeamRef.current) {
      beaconBeamRef.current.position.y = 3.2 + Math.sin(t * 2.0) * 0.2;
    }
    if (beaconMatRef.current) {
      beaconMatRef.current.color.set(nearestDest.markerColor);
    }
  });

  return (
    <group ref={beaconGroupRef} visible={false}>
      <mesh ref={beaconRingRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.05, 1.38, 28]} />
        <meshBasicMaterial
          ref={beaconMatRef}
          color="#e68c52"
          transparent
          opacity={0.75}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh ref={beaconBeamRef} position={[0, 3.2, 0]}>
        <cylinderGeometry args={[0.16, 0.42, 6.2, 12, 1, true]} />
        <meshBasicMaterial
          color="#ffe5b8"
          transparent
          opacity={0.18}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

export { WORLD_ZONES } from '../config/progression';

export function isWorldZoneUnlocked(
  zoneId: WorldLayerZoneId,
  unlockedTiers: ReadonlyArray<LocomotionId>,
): boolean {
  const decl = WORLD_ZONES.find((z) => z.id === zoneId);
  if (!decl) return false;
  return unlockedTiers.includes(decl.requiredTier);
}

/**
 * Streams city zones smoothly by player position with generous hysteresis beyond
 * the afternoon fog horizon so there is zero pop-in at vehicle speed while keeping
 * draw calls comfortably below 150 on mid-range phones:
 * - Each world layer declares its requiredTier in WORLD_ZONES (physical terrain barriers gate access, never text walls).
 * - Neighbourhood (x in [-48..48.4]): active when playerX < 142 (re-enables < 130)
 * - RiversideDistrict + East Canal (x in [48.2..188]): active when playerX > 2 (re-enables > 10)
 * Keeping both mounted and toggling `visible` avoids runtime shader compile hitches.
 */
export function WorldZoneManager() {
  const [showNeighbourhood, setShowNeighbourhood] = useState(true);
  const [showRiverside, setShowRiverside] = useState(false);
  const [showVanZones, setShowVanZones] = useState(false);
  const [showElevated, setShowElevated] = useState(false);
  const [showMountains, setShowMountains] = useState(false);

  const hoodRef = useRef(true);
  const riverRef = useRef(false);
  const vanRef = useRef(false);
  const elevRef = useRef(false);
  const mtnRef = useRef(false);
  const timerRef = useRef(0);

  useFrame((_state, rawDt) => {
    timerRef.current += Math.min(rawDt, 0.05);
    if (timerRef.current < 0.15) return;
    timerRef.current = 0;

    const px = runtimeState.playerX;
    const pz = runtimeState.playerZ;

    // Hysteresis prevents rapid toggling at zone boundaries while keeping draw calls < 150
    const nextHood = hoodRef.current ? px < 138 && pz < 62 && pz > -78 : px < 126 && pz < 52 && pz > -68;
    const nextRiver = riverRef.current
      ? px > 2 && !(px > 224 && pz < 85) && pz > -85
      : px > 10 && !(px > 234 && pz < 75) && pz > -75;
    const nextVan = vanRef.current ? (px > 105 || pz > 18) && pz > -56 : (px > 118 || pz > 26) && pz > -48;
    const nextElev = elevRef.current ? px > -12 && pz < 26 : px > -4 && pz < 16;
    const nextMtn = mtnRef.current ? px < 88 && pz < -16 : px < 74 && pz < -24;

    if (nextHood !== hoodRef.current) {
      hoodRef.current = nextHood;
      setShowNeighbourhood(nextHood);
    }
    if (nextRiver !== riverRef.current) {
      riverRef.current = nextRiver;
      setShowRiverside(nextRiver);
    }
    if (nextVan !== vanRef.current) {
      vanRef.current = nextVan;
      setShowVanZones(nextVan);
    }
    if (nextElev !== elevRef.current) {
      elevRef.current = nextElev;
      setShowElevated(nextElev);
    }
    if (nextMtn !== mtnRef.current) {
      mtnRef.current = nextMtn;
      setShowMountains(nextMtn);
    }
  });

  return (
    <group name="WorldZoneManager">
      <group visible={showNeighbourhood}>
        <Neighbourhood />
        {showNeighbourhood && <AmbientLife />}
      </group>
      <RiversideDistrict visible={showRiverside} />
      <VanZones visible={showVanZones} />
      <ElevatedSkateZone visible={showElevated} />
      <MountainWindZone visible={showMountains} />
      <DestinationBeacon />
    </group>
  );
}
