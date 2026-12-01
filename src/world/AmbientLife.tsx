import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { runtimeState, useGameStore } from '../game/store';
import { createSoftRadialTexture } from './geometryHelpers';
import { STREET_LAMPS } from './neighbourhoodData';

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _projScreen = new THREE.Matrix4();
const _frustum = new THREE.Frustum();
const _probe = new THREE.Vector3();

// Alley washing line spans (endpoints in 3D space between neighbourhood walls)
const WASHING_LINES: Array<[[number, number, number], [number, number, number]]> = [
  [[-14.3, 4.9, -18.5], [-20.3, 4.7, -18.5]],
  [[14.8, 4.8, 19.2], [21.9, 4.7, 19.2]],
  [[-14.3, 5.0, 22.0], [-20.3, 4.9, 22.0]],
];

const CLOTH_COLORS = ['#f5ede0', '#df7d61', '#8ca79f', '#ebd2ab', '#d4866b', '#f0e7d8'];

// Street lantern warm halo coordinates matching Neighbourhood lantern spans
const HALO_SPANS: Array<[[number, number, number], [number, number, number]]> = [
  [[-11.8, 3.6, 8.8], [-6.6, 4.4, 15.2]],
  [[-14.2, 4.4, -12.5], [-20.4, 4.4, -12.5]],
  [[-14.2, 4.4, -26.5], [-20.4, 4.4, -26.5]],
  [[14.8, 4.3, 12.0], [22.0, 4.3, 11.5]],
  [[14.8, 4.3, 27.5], [22.0, 4.3, 27.5]],
  [[-25.1, 3.8, 24.5], [-29.0, 4.4, 21.8]],
];

interface BirdData {
  homeX: number;
  homeY: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  state: 'perched' | 'flying' | 'returning';
  timer: number;
  phase: number;
}

const BIRD_PERCHES: Array<[number, number, number, number]> = [
  [-5.2, 0.28, -2.6, 0.8],
  [-4.4, 0.28, -3.4, -0.5],
  [5.4, 0.28, 3.2, 2.2],
  [6.1, 0.28, 2.6, 1.5],
  [-15.8, 0.28, -9.8, 0.3],
  [16.2, 0.28, -11.4, -1.2],
  [-11.0, 0.28, 17.5, 2.6],
  [10.2, 0.28, 22.8, -2.1],
];

interface LeafSeed {
  bx: number;
  by: number;
  bz: number;
  speed: number;
  amp: number;
  phase: number;
  spin: number;
}

const LEAF_COUNT = 26;
const LEAF_COLORS = ['#c9874e', '#d9a459', '#97ab69', '#d27354'];

/**
 * Cheap, stylized ambient life that breathes warmth into the neighbourhood:
 * - Drifting sunlit leaves (1 InstancedMesh)
 * - Startled neighbourhood birds taking off when the courier runs past (2 InstancedMeshes)
 * - Gently swaying alley washing lines (1 rope mesh + 1 InstancedMesh)
 * - Soft dusk lamp & lantern glow halos (1 InstancedMesh)
 * Everything pauses simulation when off-screen or far from the player.
 */
export function AmbientLife() {
  const effectiveQuality = useGameStore((s) => s.effectiveQuality);
  const fullLife = effectiveQuality !== 'low';

  const leavesRef = useRef<THREE.InstancedMesh>(null);
  const birdBodyRef = useRef<THREE.InstancedMesh>(null);
  const birdWingRef = useRef<THREE.InstancedMesh>(null);
  const clothesRef = useRef<THREE.InstancedMesh>(null);
  const lampHaloRef = useRef<THREE.InstancedMesh>(null);

  // Deterministic leaf seeds across the walkable streets
  const leafSeeds = useMemo<LeafSeed[]>(() => {
    const arr: LeafSeed[] = [];
    let s = 2048;
    const rnd = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (let i = 0; i < LEAF_COUNT; i++) {
      arr.push({
        bx: (rnd() - 0.5) * 76,
        by: 1.4 + rnd() * 5.2,
        bz: (rnd() - 0.5) * 76,
        speed: 0.45 + rnd() * 0.45,
        amp: 0.9 + rnd() * 1.4,
        phase: rnd() * Math.PI * 2,
        spin: 1.1 + rnd() * 1.8,
      });
    }
    return arr;
  }, []);

  // Mutable bird runtime state (zero React state inside useFrame)
  const birdsRef = useRef<BirdData[]>(
    BIRD_PERCHES.map(([x, y, z, yaw], i) => ({
      homeX: x,
      homeY: y,
      homeZ: z,
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw,
      state: 'perched',
      timer: 0,
      phase: i * 1.37,
    })),
  );

  // Precompute clothes hanging along each washing line
  const clothSpecs = useMemo(() => {
    const items: Array<{
      x: number;
      y: number;
      z: number;
      rotY: number;
      w: number;
      h: number;
      color: string;
      phase: number;
    }> = [];
    WASHING_LINES.forEach(([a, b], lineIdx) => {
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const rotY = Math.atan2(dx, dz) + Math.PI * 0.5;
      const count = 6;
      for (let i = 1; i <= count; i++) {
        const t = i / (count + 1);
        const sag = Math.sin(t * Math.PI) * 0.38;
        const h = 0.55 + ((i + lineIdx) % 3) * 0.14;
        const w = 0.42 + ((i * 2 + lineIdx) % 3) * 0.1;
        items.push({
          x: a[0] + dx * t,
          y: a[1] + (b[1] - a[1]) * t - sag,
          z: a[2] + dz * t,
          rotY,
          w,
          h,
          color: CLOTH_COLORS[(lineIdx * 5 + i) % CLOTH_COLORS.length],
          phase: lineIdx * 1.7 + i * 0.65,
        });
      }
    });
    return items;
  }, []);

  // Precompute warm dusk halo positions for every street lamp & string lantern
  const haloPositions = useMemo(() => {
    const list: Array<{ x: number; y: number; z: number; size: number }> = [];
    for (const l of STREET_LAMPS) {
      const rot = l.rotY ?? 0;
      list.push({
        x: l.x + Math.sin(rot) * 0.65,
        y: 5.15,
        z: l.z + Math.cos(rot) * 0.65,
        size: 2.35,
      });
    }
    for (const [a, b] of HALO_SPANS) {
      const count = 5;
      for (let i = 1; i <= count; i++) {
        const t = i / (count + 1);
        const sag = Math.sin(t * Math.PI) * 0.48;
        list.push({
          x: a[0] + (b[0] - a[0]) * t,
          y: a[1] + (b[1] - a[1]) * t - sag - 0.12,
          z: a[2] + (b[2] - a[2]) * t,
          size: 1.05,
        });
      }
    }
    return list;
  }, []);

  // Shared geometries & materials
  const resources = useMemo(() => {
    // Merged washing line ropes (1 draw call)
    const ropeParts: THREE.BufferGeometry[] = [];
    for (const [a, b] of WASHING_LINES) {
      const p0 = new THREE.Vector3(a[0], a[1], a[2]);
      const p2 = new THREE.Vector3(b[0], b[1], b[2]);
      const mid = new THREE.Vector3(
        (a[0] + b[0]) * 0.5,
        (a[1] + b[1]) * 0.5 - 0.4,
        (a[2] + b[2]) * 0.5,
      );
      ropeParts.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p0, mid, p2), 10, 0.012, 4, false));
    }
    const ropeGeo = mergeGeometries(ropeParts, false)!;
    for (const p of ropeParts) p.dispose();
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#6b6057', roughness: 0.9 });

    // Rounded laundry cloth pivoted at TOP edge so rotation.x swings it naturally!
    const clothGeo = new RoundedBoxGeometry(1, 1, 0.04, 2, 0.015);
    clothGeo.translate(0, -0.5, 0);
    const clothMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.86,
      metalness: 0.01,
    });

    // Stylized leaf lozenge
    const leafGeo = new THREE.OctahedronGeometry(0.11, 0);
    leafGeo.scale(1.2, 0.22, 0.65);
    const leafMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.82,
      metalness: 0,
    });

    // Stylized rounded bird body & paired wing geometry
    const birdBodyGeo = new THREE.SphereGeometry(0.11, 10, 8);
    birdBodyGeo.scale(0.85, 0.82, 1.45);
    const birdBodyMat = new THREE.MeshStandardMaterial({
      color: '#f2eadc',
      roughness: 0.78,
      metalness: 0.02,
    });

    const birdWingGeo = new RoundedBoxGeometry(0.24, 0.028, 0.14, 1, 0.01);
    birdWingGeo.translate(0.12, 0, 0);
    const birdWingMat = new THREE.MeshStandardMaterial({
      color: '#766f6b',
      roughness: 0.8,
      metalness: 0.02,
    });

    // Soft dusk warm glow sprite for lamps & hanging lanterns
    const haloTex = createSoftRadialTexture(
      'rgba(255, 224, 160, 0.46)',
      'rgba(255, 190, 110, 0.16)',
      'rgba(255, 175, 95, 0.0)',
      64,
    );
    const haloGeo = new THREE.PlaneGeometry(1, 1);
    const haloMat = new THREE.MeshBasicMaterial({
      map: haloTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return {
      ropeGeo,
      ropeMat,
      clothGeo,
      clothMat,
      leafGeo,
      leafMat,
      birdBodyGeo,
      birdBodyMat,
      birdWingGeo,
      birdWingMat,
      haloTex,
      haloGeo,
      haloMat,
    };
  }, []);

  // Initialize static colors & base matrices once
  useEffect(() => {
    if (clothesRef.current) {
      clothSpecs.forEach((c, i) => {
        _dummy.position.set(c.x, c.y, c.z);
        _dummy.rotation.set(0, c.rotY, 0);
        _dummy.scale.set(c.w, c.h, 1);
        _dummy.updateMatrix();
        clothesRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(c.color);
        clothesRef.current!.setColorAt(i, _color);
      });
      clothesRef.current.instanceMatrix.needsUpdate = true;
      if (clothesRef.current.instanceColor) clothesRef.current.instanceColor.needsUpdate = true;
      clothesRef.current.computeBoundingSphere();
    }

    if (leavesRef.current) {
      leafSeeds.forEach((l, i) => {
        _dummy.position.set(l.bx, l.by, l.bz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        leavesRef.current!.setMatrixAt(i, _dummy.matrix);
        _color.set(LEAF_COLORS[i % LEAF_COLORS.length]);
        leavesRef.current!.setColorAt(i, _color);
      });
      leavesRef.current.instanceMatrix.needsUpdate = true;
      if (leavesRef.current.instanceColor) leavesRef.current.instanceColor.needsUpdate = true;
    }

    if (lampHaloRef.current) {
      haloPositions.forEach((h, i) => {
        _dummy.position.set(h.x, h.y, h.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(h.size, h.size, 1);
        _dummy.updateMatrix();
        lampHaloRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      lampHaloRef.current.instanceMatrix.needsUpdate = true;
      lampHaloRef.current.computeBoundingSphere();
    }
  }, [clothSpecs, leafSeeds, haloPositions, fullLife]);

  useEffect(() => {
    return () => {
      resources.ropeGeo.dispose();
      resources.ropeMat.dispose();
      resources.clothGeo.dispose();
      resources.clothMat.dispose();
      resources.leafGeo.dispose();
      resources.leafMat.dispose();
      resources.birdBodyGeo.dispose();
      resources.birdBodyMat.dispose();
      resources.birdWingGeo.dispose();
      resources.birdWingMat.dispose();
      resources.haloTex.dispose();
      resources.haloGeo.dispose();
      resources.haloMat.dispose();
    };
  }, [resources]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = state.clock.elapsedTime;
    const px = runtimeState.playerX;
    const pz = runtimeState.playerZ;

    // Build camera frustum once per frame so off-screen life stays still
    _projScreen.multiplyMatrices(state.camera.projectionMatrix, state.camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_projScreen);

    // 1. Billboard dusk lamp glow halos cleanly toward camera (cheap, atmospheric)
    const halos = lampHaloRef.current;
    if (halos) {
      const camQuat = state.camera.quaternion;
      let dirty = false;
      for (let i = 0; i < haloPositions.length; i++) {
        const h = haloPositions[i];
        _probe.set(h.x, h.y, h.z);
        if (!_frustum.containsPoint(_probe)) continue;
        const pulse = 1 + 0.05 * Math.sin(t * 1.8 + i * 0.9);
        _dummy.position.set(h.x, h.y, h.z);
        _dummy.quaternion.copy(camQuat);
        _dummy.scale.set(h.size * pulse, h.size * pulse, 1);
        _dummy.updateMatrix();
        halos.setMatrixAt(i, _dummy.matrix);
        dirty = true;
      }
      if (dirty) halos.instanceMatrix.needsUpdate = true;
    }

    if (!fullLife) return;

    // 2. Swaying alley washing lines (only animate when within 42m & visible)
    const clothes = clothesRef.current;
    if (clothes) {
      let dirty = false;
      for (let i = 0; i < clothSpecs.length; i++) {
        const c = clothSpecs[i];
        if (Math.hypot(c.x - px, c.z - pz) > 42) continue;
        _probe.set(c.x, c.y, c.z);
        if (!_frustum.containsPoint(_probe)) continue;
        const sway = Math.sin(t * 2.1 + c.phase) * 0.16 + Math.sin(t * 3.7 + c.phase * 1.4) * 0.06;
        _dummy.position.set(c.x, c.y, c.z);
        _dummy.rotation.set(sway, c.rotY, sway * 0.25);
        _dummy.scale.set(c.w, c.h, 1);
        _dummy.updateMatrix();
        clothes.setMatrixAt(i, _dummy.matrix);
        dirty = true;
      }
      if (dirty) clothes.instanceMatrix.needsUpdate = true;
    }

    // 3. Drifting afternoon leaves (freeze far/off-screen leaves)
    const leaves = leavesRef.current;
    if (leaves) {
      let dirty = false;
      for (let i = 0; i < leafSeeds.length; i++) {
        const l = leafSeeds[i];
        const fall = (t * l.speed + l.phase) % 5.4;
        const ly = Math.max(0.25, 5.8 - fall);
        const lx = l.bx + Math.sin(t * 0.9 + l.phase) * l.amp;
        const lz = l.bz + Math.cos(t * 0.75 + l.phase) * l.amp;
        if (Math.hypot(lx - px, lz - pz) > 38) continue;
        _probe.set(lx, ly, lz);
        if (!_frustum.containsPoint(_probe)) continue;

        _dummy.position.set(lx, ly, lz);
        _dummy.rotation.set(t * l.spin + l.phase, t * l.spin * 0.7, Math.sin(t * 2.2 + l.phase) * 0.8);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        leaves.setMatrixAt(i, _dummy.matrix);
        dirty = true;
      }
      if (dirty) leaves.instanceMatrix.needsUpdate = true;
    }

    // 4. Startled neighbourhood birds taking off when courier approaches
    const bodies = birdBodyRef.current;
    const wings = birdWingRef.current;
    if (bodies && wings) {
      const birds = birdsRef.current;
      let dirty = false;
      for (let i = 0; i < birds.length; i++) {
        const b = birds[i];
        const distPlayer = Math.hypot(b.x - px, b.z - pz);

        // Trigger startled takeoff when player runs or walks close
        if (b.state === 'perched' && distPlayer < 6.2 && runtimeState.playerSpeed > 1.2) {
          b.state = 'flying';
          b.timer = 0;
          const awayAngle = Math.atan2(b.x - px, b.z - pz) + (i % 2 === 0 ? 0.35 : -0.35);
          b.yaw = awayAngle;
          b.vx = Math.sin(awayAngle) * 5.8;
          b.vz = Math.cos(awayAngle) * 5.8;
          b.vy = 4.4;
        }

        if (b.state === 'flying') {
          b.timer += dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.z += b.vz * dt;
          b.vy = THREE.MathUtils.lerp(b.vy, 0.35, 1 - Math.exp(-1.8 * dt));
          // Gentle curved bank
          const turn = 0.65 * dt * (i % 2 === 0 ? 1 : -1);
          const cosT = Math.cos(turn);
          const sinT = Math.sin(turn);
          const nvx = b.vx * cosT - b.vz * sinT;
          const nvz = b.vx * sinT + b.vz * cosT;
          b.vx = nvx;
          b.vz = nvz;
          b.yaw = Math.atan2(b.vx, b.vz);
          if (b.timer > 4.2) {
            b.state = 'returning';
          }
        } else if (b.state === 'returning') {
          const dx = b.homeX - b.x;
          const dy = b.homeY - b.y;
          const dz = b.homeZ - b.z;
          const distHome = Math.hypot(dx, dy, dz);
          if (distHome < 0.25) {
            b.x = b.homeX;
            b.y = b.homeY;
            b.z = b.homeZ;
            b.state = 'perched';
            b.timer = 0;
          } else {
            const spd = Math.min(4.8, distHome * 1.4 + 0.8);
            b.x += (dx / distHome) * spd * dt;
            b.y += (dy / distHome) * spd * dt;
            b.z += (dz / distHome) * spd * dt;
            b.yaw = Math.atan2(dx, dz);
          }
        }

        _probe.set(b.x, b.y, b.z);
        if (b.state === 'perched' && !_frustum.containsPoint(_probe)) continue;

        const peck = b.state === 'perched' ? Math.max(0, Math.sin(t * 2.4 + b.phase) - 0.72) * 1.2 : 0;
        const pitch = b.state === 'perched' ? peck : -0.22;

        _dummy.position.set(b.x, b.y, b.z);
        _dummy.rotation.set(pitch, b.yaw, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        bodies.setMatrixAt(i, _dummy.matrix);

        // Two wings per bird
        const flap =
          b.state === 'perched'
            ? -0.22
            : Math.sin(t * 22 + b.phase) * 0.78 + 0.15;
        for (let side = 0; side < 2; side++) {
          const sgn = side === 0 ? 1 : -1;
          _dummy.position.set(b.x, b.y + 0.03, b.z);
          _dummy.rotation.set(0, b.yaw + (sgn < 0 ? Math.PI : 0), flap);
          _dummy.scale.set(1, 1, sgn);
          _dummy.updateMatrix();
          wings.setMatrixAt(i * 2 + side, _dummy.matrix);
        }
        dirty = true;
      }
      if (dirty) {
        bodies.instanceMatrix.needsUpdate = true;
        wings.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return (
    <group name="AmbientLife">
      {/* Swaying alley washing lines */}
      <mesh geometry={resources.ropeGeo} material={resources.ropeMat} />
      <instancedMesh
        ref={clothesRef}
        args={[resources.clothGeo, resources.clothMat, clothSpecs.length]}
        castShadow={effectiveQuality === 'high'}
      />

      {/* Warm dusk street-lamp & lantern glow halos */}
      <instancedMesh
        ref={lampHaloRef}
        args={[resources.haloGeo, resources.haloMat, haloPositions.length]}
        frustumCulled={false}
      />

      {/* Drifting sunlit leaves & startled neighbourhood birds (Medium / High tiers) */}
      {fullLife && (
        <>
          <instancedMesh
            ref={leavesRef}
            args={[resources.leafGeo, resources.leafMat, LEAF_COUNT]}
            frustumCulled={false}
          />
          <instancedMesh
            ref={birdBodyRef}
            args={[resources.birdBodyGeo, resources.birdBodyMat, BIRD_PERCHES.length]}
            frustumCulled={false}
          />
          <instancedMesh
            ref={birdWingRef}
            args={[resources.birdWingGeo, resources.birdWingMat, BIRD_PERCHES.length * 2]}
            frustumCulled={false}
          />
        </>
      )}
    </group>
  );
}
