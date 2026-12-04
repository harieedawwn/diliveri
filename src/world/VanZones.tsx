import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EASTERN_PASS_RAMP } from './districtData';
import {
  HIGHWAY_EAST_Y,
  INDUSTRIAL_BUILDINGS,
  INDUSTRIAL_CONTAINERS,
  INDUSTRIAL_SILOS,
  INDUSTRIAL_Y,
  PASS_SUMMIT_Y,
  sampleVanZonesTerrainHeight,
} from './vanZonesData';

function pushBox(
  target: THREE.BufferGeometry[],
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rotY = 0,
): void {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rotY !== 0) g.rotateY(rotY);
  g.translate(x, y, z);
  target.push(g);
}

/**
 * Builds a continuous subdivided road ribbon whose vertices sample sampleVanZonesTerrainHeight(x, z),
 * ensuring 100% seamless contact between 3D visuals and 4-wheel van suspension physics.
 */
function buildTerrainRoadStrip(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  segX: number,
  segZ: number,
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
    const h = sampleVanZonesTerrainHeight(px, pz) ?? INDUSTRIAL_Y;
    pos.setY(i, h + yOffset);
  }
  geo.computeVertexNormals();
  return geo;
}

function finalizeMerged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(normalized, false);
  for (const g of parts) g.dispose();
  for (const g of normalized) {
    if (!parts.includes(g)) g.dispose();
  }
  return merged ?? new THREE.BoxGeometry(0.1, 0.1, 0.1);
}

interface VanZonesProps {
  visible?: boolean;
}

/**
 * Renders the three van-tier zones in ~16 draw calls via merged geometry & InstancedMesh:
 * 1. Đèo Đông (Mountain Pass): steep winding road, warm terracotta cliffs, stone guardrails, summit overlook.
 * 2. Đường cao tốc (Elevated Highway) & Hầm tối (Dark Tunnel): viaduct over Sông Chiều, piers, lamps,
 *    pitch-dark concrete tunnel bore with a single luminous warm doorway at the dead end.
 * 3. Khu công nghiệp (Industrial Area): broad concrete yard, windowless Kho không biển hiệu,
 *    corrugated steel sheds, silos, and instanced shipping containers.
 */
export function VanZones({ visible = true }: VanZonesProps) {
  const containerInstRef = useRef<THREE.InstancedMesh>(null);
  const lampPostInstRef = useRef<THREE.InstancedMesh>(null);
  const lampHeadInstRef = useRef<THREE.InstancedMesh>(null);

  const merged = useMemo(() => {
    const asphaltParts: THREE.BufferGeometry[] = [];
    const concreteParts: THREE.BufferGeometry[] = [];
    const rockParts: THREE.BufferGeometry[] = [];
    const wallParts: THREE.BufferGeometry[] = [];
    const roofParts: THREE.BufferGeometry[] = [];
    const darkTunnelParts: THREE.BufferGeometry[] = [];
    const laneLineParts: THREE.BufferGeometry[] = [];

    // 1. Continuous road surfaces (zero cracks, zero z-fighting)
    asphaltParts.push(
      buildTerrainRoadStrip(168.4, 182.6, EASTERN_PASS_RAMP.endZ, 114.2, 2, 24, 0.01),
      buildTerrainRoadStrip(168.4, 194.2, 113.8, 132.4, 6, 4, 0.01),
      buildTerrainRoadStrip(193.8, 265.0, 113.8, 132.4, 18, 2, 0.01),
      buildTerrainRoadStrip(264.2, 293.0, 115.6, 130.4, 6, 2, 0.015),
      buildTerrainRoadStrip(237.8, 254.2, 67.8, 114.2, 2, 16, 0.01),
    );

    // Viaduct deck underside slabs so elevated highway has solid concrete thickness
    concreteParts.push(
      buildTerrainRoadStrip(193.6, 266.0, 112.8, 133.4, 12, 2, -0.78),
      buildTerrainRoadStrip(236.8, 255.2, 68.0, 113.8, 2, 10, -0.68),
    );
    // Viaduct vertical bridge piers down into Sông Chiều
    for (let px = 198; px <= 262; px += 16) {
      const deckY = sampleVanZonesTerrainHeight(px, 123) ?? HIGHWAY_EAST_Y;
      const pierH = deckY - -5.4;
      pushBox(concreteParts, 2.2, pierH, 2.2, px, -5.4 + pierH * 0.5, 116.4);
      pushBox(concreteParts, 2.2, pierH, 2.2, px, -5.4 + pierH * 0.5, 129.6);
      pushBox(concreteParts, 2.6, 1.1, 16.5, px, deckY - 1.1, 123.0);
    }
    // Off-ramp support piers
    for (let pz = 76; pz <= 106; pz += 15) {
      const deckY = sampleVanZonesTerrainHeight(246, pz) ?? 4.5;
      const pierH = Math.max(1.2, deckY - -4.5);
      pushBox(concreteParts, 2.0, pierH, 2.0, 240.5, -4.5 + pierH * 0.5, pz);
      pushBox(concreteParts, 2.0, pierH, 2.0, 251.5, -4.5 + pierH * 0.5, pz);
    }

    // Highway dashed center markings (lifted 2.5cm to avoid z-fighting)
    for (let lx = 196; lx <= 284; lx += 8.5) {
      const ly = (sampleVanZonesTerrainHeight(lx, 123) ?? HIGHWAY_EAST_Y) + 0.032;
      pushBox(laneLineParts, 4.2, 0.02, 0.24, lx, ly, 123.0);
    }
    for (let lz = 50; lz <= 112; lz += 8.5) {
      const ly = (sampleVanZonesTerrainHeight(175.5, lz) ?? 5.0) + 0.032;
      pushBox(laneLineParts, 0.24, 0.02, 3.8, 175.5, ly, lz);
    }

    // Mountain Pass guardrails & warm terracotta cliff masses on West flank
    for (let gz = 48; gz <= 112; gz += 5.5) {
      const gy = sampleVanZonesTerrainHeight(175.5, gz) ?? 4.0;
      // East stone guardrail blocks
      pushBox(concreteParts, 0.75, 1.05, 4.8, 183.1, gy + 0.45, gz);
      // West rock cliff blocks rising above pass
      const cliffH = 7.5 + ((gz * 13) % 5);
      pushBox(rockParts, 10.5, cliffH, 6.2, 162.8, gy + cliffH * 0.42 - 1.2, gz);
    }
    // Summit & highway side concrete parapet rails
    for (let hx = 172; hx <= 262; hx += 10) {
      const hy = sampleVanZonesTerrainHeight(hx, 123) ?? HIGHWAY_EAST_Y;
      pushBox(concreteParts, 9.6, 1.05, 0.7, hx, hy + 0.48, 132.7);
      if (hx < 234 || hx > 256) {
        pushBox(concreteParts, 9.6, 1.05, 0.7, hx, hy + 0.48, 113.3);
      }
    }
    // Off-ramp concrete guardrails
    for (let rz = 71; rz <= 110; rz += 6.5) {
      const ry = sampleVanZonesTerrainHeight(246, rz) ?? 4.5;
      pushBox(concreteParts, 0.65, 0.95, 6.2, 237.2, ry + 0.45, rz);
      pushBox(concreteParts, 0.65, 0.95, 6.2, 254.8, ry + 0.45, rz);
    }

    // 2. Dark Tunnel Vault (Hầm tối) at East end of Highway (x = 264..294, z = 115.5..130.5)
    // Thick dark matte interior shell + rugged rock hill mound over the portal
    pushBox(darkTunnelParts, 30.0, 6.8, 2.2, 279.0, HIGHWAY_EAST_Y + 3.4, 114.5); // North tunnel wall
    pushBox(darkTunnelParts, 30.0, 6.8, 2.2, 279.0, HIGHWAY_EAST_Y + 3.4, 131.5); // South tunnel wall
    pushBox(darkTunnelParts, 30.0, 1.8, 19.2, 279.0, HIGHWAY_EAST_Y + 6.9, 123.0); // Tunnel ceiling slab
    pushBox(darkTunnelParts, 2.4, 7.2, 18.8, 293.6, HIGHWAY_EAST_Y + 3.4, 123.0); // Dead-end back wall
    // Concrete portal arch collar at entrance (x = 264)
    pushBox(concreteParts, 1.8, 8.2, 2.6, 264.0, HIGHWAY_EAST_Y + 3.9, 114.2);
    pushBox(concreteParts, 1.8, 8.2, 2.6, 264.0, HIGHWAY_EAST_Y + 3.9, 131.8);
    pushBox(concreteParts, 2.2, 2.2, 20.6, 264.0, HIGHWAY_EAST_Y + 7.4, 123.0);
    // Warm rock hill enveloping the tunnel
    pushBox(rockParts, 34, 13.5, 28, 281.5, HIGHWAY_EAST_Y + 12.0, 123.0);
    pushBox(rockParts, 26, 10.0, 12, 280.0, HIGHWAY_EAST_Y + 3.5, 106.5);
    pushBox(rockParts, 26, 10.0, 12, 280.0, HIGHWAY_EAST_Y + 3.5, 139.5);

    // 3. Industrial Area concrete yard slab & perimeter walls (x = 207..287, z = -30..69)
    pushBox(concreteParts, 80.5, 6.5, 99.5, 247.0, INDUSTRIAL_Y - 3.25, 19.5);
    // Perimeter low concrete walls & river quay embankment
    pushBox(concreteParts, 1.2, 1.4, 99.5, 207.2, INDUSTRIAL_Y + 0.65, 19.5);
    pushBox(concreteParts, 1.2, 2.2, 99.5, 286.8, INDUSTRIAL_Y + 1.05, 19.5);
    pushBox(concreteParts, 80.0, 2.2, 1.2, 247.0, INDUSTRIAL_Y + 1.05, -29.8);
    pushBox(concreteParts, 30.5, 1.8, 1.2, 222.0, INDUSTRIAL_Y + 0.85, 68.8);
    pushBox(concreteParts, 32.0, 1.8, 1.2, 270.8, INDUSTRIAL_Y + 0.85, 68.8);

    // Yard painted lane apron
    pushBox(asphaltParts, 14.0, 0.04, 92.0, 246.0, INDUSTRIAL_Y + 0.02, 19.0);
    pushBox(asphaltParts, 30.0, 0.04, 14.0, 256.0, INDUSTRIAL_Y + 0.02, -12.0);
    pushBox(asphaltParts, 22.0, 0.04, 16.0, 244.0, INDUSTRIAL_Y + 0.02, 4.0);

    // Industrial buildings (including windowless Kho không biển hiệu & Trạm gác Đèo Đông)
    for (const b of INDUSTRIAL_BUILDINGS) {
      const baseY = sampleVanZonesTerrainHeight(b.x, b.z) ?? INDUSTRIAL_Y;
      pushBox(wallParts, b.w, b.h, b.d, b.x, baseY + b.h * 0.5, b.z);
      pushBox(roofParts, b.w + 0.7, 0.55, b.d + 0.7, b.x, baseY + b.h + 0.28, b.z);
    }

    // Blank steel rolling shutter on Kho không biển hiệu (x = 236.55, z = 4.0) — zero signage!
    pushBox(roofParts, 0.3, 4.4, 5.2, 236.58, INDUSTRIAL_Y + 2.2, 4.0);
    // Horizontal shutter ribs
    for (let ry = 0.7; ry <= 3.9; ry += 0.65) {
      pushBox(concreteParts, 0.36, 0.08, 5.0, 236.64, INDUSTRIAL_Y + ry, 4.0);
    }

    // Tall industrial cylindrical silos
    for (const silo of INDUSTRIAL_SILOS) {
      const cyl = new THREE.CylinderGeometry(silo.radius, silo.radius, silo.height, 14);
      cyl.translate(silo.x, INDUSTRIAL_Y + silo.height * 0.5, silo.z);
      concreteParts.push(cyl);

      const cap = new THREE.CylinderGeometry(silo.radius * 0.65, silo.radius + 0.15, 1.2, 14);
      cap.translate(silo.x, INDUSTRIAL_Y + silo.height + 0.6, silo.z);
      roofParts.push(cap);
    }

    return {
      asphalt: finalizeMerged(asphaltParts),
      concrete: finalizeMerged(concreteParts),
      rock: finalizeMerged(rockParts),
      walls: finalizeMerged(wallParts),
      roofs: finalizeMerged(roofParts),
      darkTunnel: finalizeMerged(darkTunnelParts),
      laneLines: finalizeMerged(laneLineParts),
    };
  }, []);

  // Instanced shipping containers & highway/yard streetlamps (only 3 draw calls!)
  const lampPoints = useMemo(() => {
    const pts: Array<{ x: number; y: number; z: number; rotY: number }> = [];
    // Pass & highway lamps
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
    // Industrial yard sodium lamps
    pts.push(
      { x: 237.4, y: INDUSTRIAL_Y, z: 12.5, rotY: 0 },
      { x: 237.4, y: INDUSTRIAL_Y, z: -4.5, rotY: 0 },
      { x: 256.0, y: INDUSTRIAL_Y, z: -22.0, rotY: Math.PI },
      { x: 256.0, y: INDUSTRIAL_Y, z: 20.0, rotY: Math.PI },
    );
    return pts;
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (containerInstRef.current) {
      INDUSTRIAL_CONTAINERS.forEach((c, i) => {
        // Stack the 3rd container visually on top of the 2nd for authentic industrial skyline
        const yCenter = i === 2 ? INDUSTRIAL_Y + c.h * 1.5 : INDUSTRIAL_Y + c.h * 0.5;
        dummy.position.set(c.x, yCenter, c.z);
        dummy.rotation.set(0, c.rotY, 0);
        dummy.scale.set(c.w, c.h, c.d);
        dummy.updateMatrix();
        containerInstRef.current!.setMatrixAt(i, dummy.matrix);
        color.set(c.color);
        containerInstRef.current!.setColorAt(i, color);
      });
      containerInstRef.current.instanceMatrix.needsUpdate = true;
      if (containerInstRef.current.instanceColor) {
        containerInstRef.current.instanceColor.needsUpdate = true;
      }
    }

    if (lampPostInstRef.current && lampHeadInstRef.current) {
      lampPoints.forEach((p, i) => {
        dummy.position.set(p.x, p.y + 3.2, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampPostInstRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.x, p.y + 6.3, p.z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampHeadInstRef.current!.setMatrixAt(i, dummy.matrix);
      });
      lampPostInstRef.current.instanceMatrix.needsUpdate = true;
      lampHeadInstRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [lampPoints]);

  useEffect(() => {
    return () => {
      Object.values(merged).forEach((g) => g.dispose());
    };
  }, [merged]);

  return (
    <group name="VanZones" visible={visible}>
      <mesh geometry={merged.asphalt} receiveShadow>
        <meshStandardMaterial color="#5c5957" roughness={0.92} metalness={0.02} />
      </mesh>
      <mesh geometry={merged.concrete} castShadow receiveShadow>
        <meshStandardMaterial color="#cfc5b5" roughness={0.9} metalness={0.03} />
      </mesh>
      <mesh geometry={merged.rock} castShadow receiveShadow>
        <meshStandardMaterial color="#b98766" roughness={0.96} metalness={0.0} />
      </mesh>
      <mesh geometry={merged.walls} castShadow receiveShadow>
        <meshStandardMaterial color="#e6dfd2" roughness={0.88} metalness={0.03} />
      </mesh>
      <mesh geometry={merged.roofs} castShadow receiveShadow>
        <meshStandardMaterial color="#58616c" roughness={0.82} metalness={0.14} />
      </mesh>
      <mesh geometry={merged.darkTunnel} receiveShadow>
        <meshStandardMaterial color="#1f2024" roughness={0.96} metalness={0.05} />
      </mesh>
      <mesh geometry={merged.laneLines}>
        <meshStandardMaterial color="#efe3c6" roughness={0.84} />
      </mesh>

      {/* Single luminous doorway at the dead end of the dark highway tunnel ("Cửa sáng cuối hầm tối") */}
      <group position={[292.35, HIGHWAY_EAST_Y, 123.0]}>
        {/* Outer warm metal frame */}
        <mesh position={[0, 1.75, 0]}>
          <boxGeometry args={[0.28, 3.5, 2.3]} />
          <meshStandardMaterial color="#3c3a3e" roughness={0.75} metalness={0.2} />
        </mesh>
        {/* Glowing cream-gold door panel (exceeds bloom threshold cleanly for subtle calm glow) */}
        <mesh position={[-0.12, 1.72, 0]}>
          <boxGeometry args={[0.14, 3.18, 1.85]} />
          <meshStandardMaterial
            color="#fff6e0"
            emissive="#ffd699"
            emissiveIntensity={1.65}
            roughness={0.3}
          />
        </mesh>
        {/* Soft warm floor spill directly outside the lit threshold */}
        <mesh position={[-2.2, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[4.4, 3.2]} />
          <meshBasicMaterial
            color="#ffe5b4"
            transparent
            opacity={0.28}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Instanced shipping containers in Khu công nghiệp */}
      <instancedMesh
        ref={containerInstRef}
        args={[undefined, undefined, INDUSTRIAL_CONTAINERS.length]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.8} metalness={0.16} />
      </instancedMesh>

      {/* Instanced highway & industrial streetlamps */}
      <instancedMesh
        ref={lampPostInstRef}
        args={[undefined, undefined, lampPoints.length]}
        castShadow
      >
        <cylinderGeometry args={[0.09, 0.13, 6.4, 6]} />
        <meshStandardMaterial color="#4b4f56" roughness={0.78} metalness={0.25} />
      </instancedMesh>
      <instancedMesh
        ref={lampHeadInstRef}
        args={[undefined, undefined, lampPoints.length]}
      >
        <boxGeometry args={[0.68, 0.2, 0.34]} />
        <meshStandardMaterial
          color="#fff1cc"
          emissive="#ffd18a"
          emissiveIntensity={1.15}
          roughness={0.4}
        />
      </instancedMesh>
    </group>
  );
}
