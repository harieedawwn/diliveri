import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { useGameStore } from '../game/store';
import { createWorldMaterials } from './materials';
import {
  BUILDINGS,
  DEPOT_POINT,
  DESTINATIONS,
  LANDMARK_TOWER,
  PERIMETER_WALLS,
  POWER_POLES,
  ROAD_RECTS,
  STREET_LAMPS,
  TREES,
  WIRE_PAIRS,
} from './neighbourhoodData';

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

/**
 * Stylized 120x120m late-afternoon Vietnamese neighbourhood.
 * Uses InstancedMesh and merged geometry to stay well under 80 draw calls on phones.
 */
export function Neighbourhood() {
  const { gl } = useThree();
  const materials = useMemo(
    () => createWorldMaterials(gl.capabilities.getMaxAnisotropy()),
    [gl],
  );

  // Refs for instanced meshes
  const buildingBodyRef = useRef<THREE.InstancedMesh>(null);
  const buildingParapetRef = useRef<THREE.InstancedMesh>(null);
  const pitchedRoofRef = useRef<THREE.InstancedMesh>(null);
  const trimBandRef = useRef<THREE.InstancedMesh>(null);
  const doorRef = useRef<THREE.InstancedMesh>(null);
  const windowRef = useRef<THREE.InstancedMesh>(null);
  const awningRef = useRef<THREE.InstancedMesh>(null);
  const waterTankRef = useRef<THREE.InstancedMesh>(null);

  const treeTrunkRef = useRef<THREE.InstancedMesh>(null);
  const treeCrownLowerRef = useRef<THREE.InstancedMesh>(null);
  const treeCrownUpperRef = useRef<THREE.InstancedMesh>(null);

  const lampPostRef = useRef<THREE.InstancedMesh>(null);
  const lampHeadRef = useRef<THREE.InstancedMesh>(null);
  const poleRef = useRef<THREE.InstancedMesh>(null);
  const poleCrossbarRef = useRef<THREE.InstancedMesh>(null);

  // Beacon marker for active pickup/destination (toggled via visible, never unmounted)
  const beaconGroupRef = useRef<THREE.Group>(null);
  const beaconRingRef = useRef<THREE.Mesh>(null);
  const beaconBeamRef = useRef<THREE.Mesh>(null);
  const beaconMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const activeDelivery = useGameStore((s) => s.activeDelivery);

  // Derived counts for instanced meshes
  const pitchedBuildings = useMemo(
    () => BUILDINGS.filter((b) => b.roofType === 'pitched'),
    [],
  );
  const awningBuildings = useMemo(
    () => BUILDINGS.filter((b) => b.hasAwning),
    [],
  );
  const tankBuildings = useMemo(
    () => BUILDINGS.filter((b) => b.hasWaterTank),
    [],
  );

  // Precompute all window placements (2-4 clean stylized windows per building)
  const windowPlacements = useMemo(() => {
    const list: Array<{ x: number; y: number; z: number; rotY: number; w: number; h: number }> = [];
    for (const b of BUILDINGS) {
      if (b.id === 'depot_booth') continue;
      const rotY =
        b.facing === 'N' ? Math.PI : b.facing === 'S' ? 0 : b.facing === 'E' ? Math.PI / 2 : -Math.PI / 2;
      const faceDist = b.facing === 'N' || b.facing === 'S' ? b.d * 0.5 + 0.04 : b.w * 0.5 + 0.04;
      const span = b.facing === 'N' || b.facing === 'S' ? b.w : b.d;
      const nx = b.facing === 'E' ? 1 : b.facing === 'W' ? -1 : 0;
      const nz = b.facing === 'S' ? 1 : b.facing === 'N' ? -1 : 0;
      const tx = -nz;
      const tz = nx;

      const floors = b.h >= 7.2 ? 2 : 1;
      for (let f = 0; f < floors; f++) {
        const y = 3.55 + f * 2.55;
        if (y + 0.8 > b.h) continue;
        const cols = span >= 11 ? 3 : 2;
        for (let c = 0; c < cols; c++) {
          const offset = ((c + 0.5) / cols - 0.5) * (span * 0.64);
          list.push({
            x: b.x + nx * faceDist + tx * offset,
            y,
            z: b.z + nz * faceDist + tz * offset,
            rotY,
            w: 1.25,
            h: 1.2,
          });
        }
      }
    }
    return list;
  }, []);

  // Merge all sagging power wires into a SINGLE BufferGeometry (1 draw call!)
  const mergedWiresGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    for (const [ia, ib] of WIRE_PAIRS) {
      const a = POWER_POLES[ia];
      const b = POWER_POLES[ib];
      for (const lateral of [-0.42, 0.42]) {
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1;
        const px = (-dz / len) * lateral;
        const pz = (dx / len) * lateral;

        const p0 = new THREE.Vector3(a.x + px, 6.25, a.z + pz);
        const p2 = new THREE.Vector3(b.x + px, 6.25, b.z + pz);
        const mid = new THREE.Vector3((p0.x + p2.x) * 0.5, 5.45, (p0.z + p2.z) * 0.5);
        const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2);
        parts.push(new THREE.TubeGeometry(curve, 12, 0.024, 5, false));
      }
    }
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    return merged;
  }, []);

  // Merge road dashes into a single geometry (1 draw call, zero Z-fighting at y = 0.045)
  const mergedRoadDashesGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    // N-S main avenue dashes
    for (let z = -42; z <= 42; z += 5.5) {
      if (Math.abs(z) < 7) continue;
      const g = new THREE.PlaneGeometry(0.24, 2.6);
      g.rotateX(-Math.PI / 2);
      g.translate(0, 0.045, z);
      parts.push(g);
    }
    // E-W main avenue dashes
    for (let x = -42; x <= 42; x += 5.5) {
      if (Math.abs(x) < 7) continue;
      const g = new THREE.PlaneGeometry(2.6, 0.24);
      g.rotateX(-Math.PI / 2);
      g.translate(x, 0.045, 0);
      parts.push(g);
    }
    // Crosswalk bars at the main intersection
    for (let i = -3; i <= 3; i++) {
      const offset = i * 1.15;
      for (const side of [-6.8, 6.8]) {
        const g1 = new THREE.PlaneGeometry(0.55, 1.9);
        g1.rotateX(-Math.PI / 2);
        g1.translate(offset, 0.045, side);
        parts.push(g1);

        const g2 = new THREE.PlaneGeometry(1.9, 0.55);
        g2.rotateX(-Math.PI / 2);
        g2.translate(side, 0.045, offset);
        parts.push(g2);
      }
    }
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    return merged;
  }, []);

  // Populate all static InstancedMeshes once on mount
  useEffect(() => {
    // 1. Buildings: bodies, roof parapets, trim bands, doors
    if (
      buildingBodyRef.current &&
      buildingParapetRef.current &&
      trimBandRef.current &&
      doorRef.current
    ) {
      BUILDINGS.forEach((b, i) => {
        // Main body (bottom flush at y = 0.02)
        _dummy.position.set(b.x, b.h * 0.5, b.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(b.w, b.h, b.d);
        _dummy.updateMatrix();
        buildingBodyRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.wallColor);
        buildingBodyRef.current!.setColorAt(i, _color);

        // Roof cornice / parapet cap
        _dummy.position.set(b.x, b.h + 0.16, b.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(b.w + 0.24, 0.34, b.d + 0.24);
        _dummy.updateMatrix();
        buildingParapetRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.roofColor);
        buildingParapetRef.current!.setColorAt(i, _color);

        // Architectural mid-level trim band
        _dummy.position.set(b.x, Math.min(2.7, b.h * 0.45), b.z);
        _dummy.scale.set(b.w + 0.12, 0.2, b.d + 0.12);
        _dummy.updateMatrix();
        trimBandRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.trimColor);
        trimBandRef.current!.setColorAt(i, _color);

        // Front doorway facing the street/alley
        const rotY =
          b.facing === 'N' ? Math.PI : b.facing === 'S' ? 0 : b.facing === 'E' ? Math.PI / 2 : -Math.PI / 2;
        const nx = b.facing === 'E' ? 1 : b.facing === 'W' ? -1 : 0;
        const nz = b.facing === 'S' ? 1 : b.facing === 'N' ? -1 : 0;
        const faceDist = b.facing === 'N' || b.facing === 'S' ? b.d * 0.5 + 0.04 : b.w * 0.5 + 0.04;
        const doorW = b.isShop ? 2.4 : 1.55;
        const doorH = b.isShop ? 2.35 : 2.25;

        _dummy.position.set(b.x + nx * faceDist, 0.16 + doorH * 0.5, b.z + nz * faceDist);
        _dummy.rotation.set(0, rotY, 0);
        _dummy.scale.set(doorW, doorH, 0.14);
        _dummy.updateMatrix();
        doorRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.doorColor ?? '#5b4b40');
        doorRef.current!.setColorAt(i, _color);
      });

      for (const m of [
        buildingBodyRef.current,
        buildingParapetRef.current,
        trimBandRef.current,
        doorRef.current,
      ]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
      }
    }

    // 2. Pitched roofs
    if (pitchedRoofRef.current) {
      pitchedBuildings.forEach((b, i) => {
        _dummy.position.set(b.x, b.h + 1.05, b.z);
        _dummy.rotation.set(0, Math.PI * 0.25, 0);
        const radius = Math.max(b.w, b.d) * 0.74;
        _dummy.scale.set(radius, 1.8, radius);
        _dummy.updateMatrix();
        pitchedRoofRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.roofColor);
        pitchedRoofRef.current!.setColorAt(i, _color);
      });
      pitchedRoofRef.current.instanceMatrix.needsUpdate = true;
      if (pitchedRoofRef.current.instanceColor) pitchedRoofRef.current.instanceColor.needsUpdate = true;
      pitchedRoofRef.current.computeBoundingSphere();
    }

    // 3. Shop awnings
    if (awningRef.current) {
      awningBuildings.forEach((b, i) => {
        const rotY =
          b.facing === 'N' ? Math.PI : b.facing === 'S' ? 0 : b.facing === 'E' ? Math.PI / 2 : -Math.PI / 2;
        const nx = b.facing === 'E' ? 1 : b.facing === 'W' ? -1 : 0;
        const nz = b.facing === 'S' ? 1 : b.facing === 'N' ? -1 : 0;
        const faceDist = (b.facing === 'N' || b.facing === 'S' ? b.d * 0.5 : b.w * 0.5) + 0.78;
        const span = (b.facing === 'N' || b.facing === 'S' ? b.w : b.d) * 0.72;

        _dummy.position.set(b.x + nx * faceDist, 2.72, b.z + nz * faceDist);
        _dummy.rotation.set(0, rotY, 0);
        _dummy.rotateX(0.24);
        _dummy.scale.set(span, 0.14, 1.55);
        _dummy.updateMatrix();
        awningRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(b.awningColor ?? '#d96b4e');
        awningRef.current!.setColorAt(i, _color);
      });
      awningRef.current.instanceMatrix.needsUpdate = true;
      if (awningRef.current.instanceColor) awningRef.current.instanceColor.needsUpdate = true;
      awningRef.current.computeBoundingSphere();
    }

    // 4. Rooftop stainless water tanks (iconic Vietnamese urban roofline detail)
    if (waterTankRef.current) {
      tankBuildings.forEach((b, i) => {
        _dummy.position.set(b.x + b.w * 0.2, b.h + 1.15, b.z - b.d * 0.2);
        _dummy.rotation.set(0, 0, Math.PI * 0.5);
        _dummy.scale.set(0.68, 1.45, 0.68);
        _dummy.updateMatrix();
        waterTankRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      waterTankRef.current.instanceMatrix.needsUpdate = true;
      waterTankRef.current.computeBoundingSphere();
    }

    // 5. Windows
    if (windowRef.current) {
      windowPlacements.forEach((w, i) => {
        _dummy.position.set(w.x, w.y, w.z);
        _dummy.rotation.set(0, w.rotY, 0);
        _dummy.scale.set(w.w, w.h, 0.12);
        _dummy.updateMatrix();
        windowRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      windowRef.current.instanceMatrix.needsUpdate = true;
      windowRef.current.computeBoundingSphere();
    }

    // 6. Stylized rounded trees with varied warm olive / sage / sunlit green tint
    const foliagePalette = ['#7c9668', '#8ba16b', '#6d8a62', '#99a86c', '#749164'];
    if (treeTrunkRef.current && treeCrownLowerRef.current && treeCrownUpperRef.current) {
      TREES.forEach((t, i) => {
        const sc = t.scale ?? 1;
        _dummy.position.set(t.x, 1.35 * sc, t.z);
        _dummy.rotation.set(0, i * 1.1, 0);
        _dummy.scale.set(0.28 * sc, 2.7 * sc, 0.28 * sc);
        _dummy.updateMatrix();
        treeTrunkRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(t.x, 3.15 * sc, t.z);
        _dummy.scale.set(1.55 * sc, 1.25 * sc, 1.55 * sc);
        _dummy.updateMatrix();
        treeCrownLowerRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(foliagePalette[i % foliagePalette.length]);
        treeCrownLowerRef.current!.setColorAt(i, _color);

        _dummy.position.set(t.x + 0.28 * sc, 4.15 * sc, t.z - 0.18 * sc);
        _dummy.scale.set(1.1 * sc, 0.95 * sc, 1.1 * sc);
        _dummy.updateMatrix();
        treeCrownUpperRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(foliagePalette[(i + 2) % foliagePalette.length]).offsetHSL(0, 0, 0.04);
        treeCrownUpperRef.current!.setColorAt(i, _color);
      });
      for (const m of [treeTrunkRef.current, treeCrownLowerRef.current, treeCrownUpperRef.current]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
      }
    }

    // 7. Street lamps
    if (lampPostRef.current && lampHeadRef.current) {
      STREET_LAMPS.forEach((l, i) => {
        const rot = l.rotY ?? 0;
        _dummy.position.set(l.x, 2.6, l.z);
        _dummy.rotation.set(0, rot, 0);
        _dummy.scale.set(0.11, 5.2, 0.11);
        _dummy.updateMatrix();
        lampPostRef.current!.setMatrixAt(i, _dummy.matrix);

        const armX = Math.sin(rot) * 0.65;
        const armZ = Math.cos(rot) * 0.65;
        _dummy.position.set(l.x + armX, 5.15, l.z + armZ);
        _dummy.rotation.set(0, rot, 0);
        _dummy.scale.set(0.26, 0.18, 0.34);
        _dummy.updateMatrix();
        lampHeadRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      lampPostRef.current.instanceMatrix.needsUpdate = true;
      lampHeadRef.current.instanceMatrix.needsUpdate = true;
      lampPostRef.current.computeBoundingSphere();
      lampHeadRef.current.computeBoundingSphere();
    }

    // 8. Power poles & crossbars
    if (poleRef.current && poleCrossbarRef.current) {
      POWER_POLES.forEach((p, i) => {
        _dummy.position.set(p.x, 3.3, p.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(0.16, 6.6, 0.16);
        _dummy.updateMatrix();
        poleRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(p.x, 6.25, p.z);
        _dummy.rotation.set(0, Math.abs(p.x) > 10 ? Math.PI / 2 : 0, 0);
        _dummy.scale.set(1.15, 0.12, 0.14);
        _dummy.updateMatrix();
        poleCrossbarRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      poleRef.current.instanceMatrix.needsUpdate = true;
      poleCrossbarRef.current.instanceMatrix.needsUpdate = true;
      poleRef.current.computeBoundingSphere();
      poleCrossbarRef.current.computeBoundingSphere();
    }
  }, [pitchedBuildings, awningBuildings, tankBuildings, windowPlacements]);

  // Dispose procedural materials & merged geometries on unmount
  useEffect(() => {
    return () => {
      materials.dispose();
      mergedWiresGeo?.dispose();
      mergedRoadDashesGeo?.dispose();
    };
  }, [materials, mergedWiresGeo, mergedRoadDashesGeo]);

  // Gentle animation for the active target / depot beacon (always mounted, toggled via visible)
  useFrame((state) => {
    const group = beaconGroupRef.current;
    if (!group) return;

    if (!activeDelivery) {
      group.visible = false;
      return;
    }

    group.visible = true;
    const t = state.clock.elapsedTime;
    const isPickup = !activeDelivery.pickedUp;
    const target = isPickup
      ? { x: DEPOT_POINT.x, z: DEPOT_POINT.z, color: '#e68c52' }
      : {
          x: DESTINATIONS[activeDelivery.order.destinationId].x,
          z: DESTINATIONS[activeDelivery.order.destinationId].z,
          color: DESTINATIONS[activeDelivery.order.destinationId].markerColor,
        };

    group.position.set(target.x, 0.2, target.z);

    if (beaconRingRef.current) {
      const pulse = 1 + 0.08 * Math.sin(t * 2.8);
      beaconRingRef.current.scale.set(pulse, pulse, 1);
    }
    if (beaconBeamRef.current) {
      beaconBeamRef.current.position.y = 3.2 + Math.sin(t * 2.0) * 0.2;
    }
    if (beaconMatRef.current) {
      beaconMatRef.current.color.set(target.color);
    }
  });

  return (
    <group name="Neighbourhood">
      {/* Extended warm ground apron so terrain never clips into empty void */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, 0]}
        material={materials.groundApron}
        receiveShadow
      >
        <planeGeometry args={[280, 280]} />
      </mesh>

      {/* Roads, narrow alleys, sidewalks, and plazas at disjoint Y heights (zero Z-fighting) */}
      {ROAD_RECTS.map((r, i) => {
        const mat =
          r.kind === 'road'
            ? materials.road
            : r.kind === 'alley'
              ? materials.alley
              : r.kind === 'plaza'
                ? materials.plaza
                : materials.sidewalk;
        const thickness = r.kind === 'road' ? 0.05 : r.y;
        return (
          <mesh
            key={`road_${i}`}
            position={[r.x, r.y - thickness * 0.5, r.z]}
            material={mat}
            receiveShadow
          >
            <boxGeometry args={[r.w, thickness, r.d]} />
          </mesh>
        );
      })}

      {/* Merged road dashes & crosswalk markings (1 draw call) */}
      {mergedRoadDashesGeo && (
        <mesh geometry={mergedRoadDashesGeo} material={materials.roadMark} receiveShadow />
      )}

      {/* Instanced Townhouses & Shops */}
      <instancedMesh
        ref={buildingBodyRef}
        args={[undefined, undefined, BUILDINGS.length]}
        material={materials.buildingWall}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>

      <instancedMesh
        ref={buildingParapetRef}
        args={[undefined, undefined, BUILDINGS.length]}
        material={materials.buildingRoof}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>

      <instancedMesh
        ref={trimBandRef}
        args={[undefined, undefined, BUILDINGS.length]}
        material={materials.buildingTrim}
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>

      <instancedMesh
        ref={doorRef}
        args={[undefined, undefined, BUILDINGS.length]}
        material={materials.doorWood}
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>

      <instancedMesh
        ref={pitchedRoofRef}
        args={[undefined, undefined, pitchedBuildings.length]}
        material={materials.buildingRoof}
        castShadow
        receiveShadow
      >
        <coneGeometry args={[1, 1, 4]} />
      </instancedMesh>

      <instancedMesh
        ref={awningRef}
        args={[undefined, undefined, awningBuildings.length]}
        material={materials.buildingTrim}
        castShadow
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>

      <instancedMesh
        ref={waterTankRef}
        args={[undefined, undefined, tankBuildings.length]}
        material={materials.waterTank}
        castShadow
      >
        <cylinderGeometry args={[0.5, 0.5, 1, 12]} />
      </instancedMesh>

      <instancedMesh
        ref={windowRef}
        args={[undefined, undefined, windowPlacements.length]}
        material={materials.windowGlass}
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>

      {/* Perimeter garden walls and dead-end iron gates */}
      {PERIMETER_WALLS.map((w) => (
        <mesh
          key={w.id}
          position={[w.x, w.h * 0.5, w.z]}
          material={w.kind === 'gate' ? materials.metalDark : materials.gardenWall}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[w.w, w.h, w.d]} />
        </mesh>
      ))}

      {/* Diliveri Depot Courtyard Props: stacked parcels beside booth */}
      <group position={[DEPOT_POINT.x - 1.1, 0.16, DEPOT_POINT.z - 0.5]}>
        <mesh position={[0, 0.25, 0]} material={materials.parcelCardboard} castShadow receiveShadow>
          <boxGeometry args={[0.62, 0.5, 0.52]} />
        </mesh>
        <mesh position={[0.55, 0.19, 0.35]} rotation={[0, 0.3, 0]} material={materials.parcelCardboard} castShadow receiveShadow>
          <boxGeometry args={[0.46, 0.38, 0.44]} />
        </mesh>
        <mesh position={[0.06, 0.68, -0.04]} rotation={[0, -0.18, 0]} material={materials.parcelCardboard} castShadow receiveShadow>
          <boxGeometry args={[0.42, 0.36, 0.38]} />
        </mesh>
      </group>

      {/* Tall Neighbourhood Water Tower Landmark visible from spawn down the main street */}
      <group position={[LANDMARK_TOWER.x, 0, LANDMARK_TOWER.z]}>
        {/* 4 angled support legs */}
        {[-1, 1].map((sx) =>
          [-1, 1].map((sz) => (
            <mesh
              key={`leg_${sx}_${sz}`}
              position={[sx * 1.1, 7.2, sz * 1.1]}
              rotation={[sz * -0.05, 0, sx * 0.05]}
              material={materials.metalDark}
              castShadow
            >
              <cylinderGeometry args={[0.16, 0.24, 14.4, 8]} />
            </mesh>
          )),
        )}
        {/* Cylindrical tank drum */}
        <mesh position={[0, 15.6, 0]} material={materials.gardenWall} castShadow receiveShadow>
          <cylinderGeometry args={[2.35, 2.35, 3.8, 18]} />
        </mesh>
        {/* Terracotta coral band & conical cap */}
        <mesh position={[0, 15.8, 0]} material={materials.buildingTrim}>
          <cylinderGeometry args={[2.4, 2.4, 0.72, 18]} />
        </mesh>
        <mesh position={[0, 18.2, 0]} material={materials.buildingRoof} castShadow>
          <coneGeometry args={[2.55, 1.5, 18]} />
        </mesh>
      </group>

      {/* Instanced Stylized Trees */}
      <instancedMesh
        ref={treeTrunkRef}
        args={[undefined, undefined, TREES.length]}
        material={materials.trunk}
        castShadow
      >
        <cylinderGeometry args={[0.45, 0.65, 1, 8]} />
      </instancedMesh>
      <instancedMesh
        ref={treeCrownLowerRef}
        args={[undefined, undefined, TREES.length]}
        material={materials.foliage}
        castShadow
        receiveShadow
      >
        <dodecahedronGeometry args={[1, 1]} />
      </instancedMesh>
      <instancedMesh
        ref={treeCrownUpperRef}
        args={[undefined, undefined, TREES.length]}
        material={materials.foliage}
        castShadow
      >
        <dodecahedronGeometry args={[1, 1]} />
      </instancedMesh>

      {/* Instanced Street Lamps */}
      <instancedMesh
        ref={lampPostRef}
        args={[undefined, undefined, STREET_LAMPS.length]}
        material={materials.metalDark}
        castShadow
      >
        <cylinderGeometry args={[0.5, 0.75, 1, 8]} />
      </instancedMesh>
      <instancedMesh
        ref={lampHeadRef}
        args={[undefined, undefined, STREET_LAMPS.length]}
        material={materials.lampGlow}
      >
        <sphereGeometry args={[0.5, 8, 8]} />
      </instancedMesh>

      {/* Instanced Power Poles & Merged Sagging Wires */}
      <instancedMesh
        ref={poleRef}
        args={[undefined, undefined, POWER_POLES.length]}
        material={materials.trunk}
        castShadow
      >
        <cylinderGeometry args={[0.48, 0.65, 1, 8]} />
      </instancedMesh>
      <instancedMesh
        ref={poleCrossbarRef}
        args={[undefined, undefined, POWER_POLES.length]}
        material={materials.metalDark}
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      {mergedWiresGeo && <mesh geometry={mergedWiresGeo} material={materials.wire} />}

      {/* Subtle Diegetic In-World Pickup / Delivery Beacon */}
      <group ref={beaconGroupRef} visible={false}>
        <mesh ref={beaconRingRef} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.05, 1.38, 28]} />
          <meshBasicMaterial
            ref={beaconMatRef}
            color="#e68c52"
            transparent
            opacity={0.72}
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
    </group>
  );
}
