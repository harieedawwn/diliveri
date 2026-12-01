import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { TUNING } from '../config/tuning';
import { inputManager } from '../game/input';
import { dampAngle, dampScalar } from '../game/rules';
import { runtimeState, useGameStore } from '../game/store';
import { raycastCameraArm } from '../world/collision';
import { raycastFlightCameraArm } from '../world/flightZoneData';
import { SpeedLines } from './SpeedLines';

// Pre-allocated scratch vectors (zero allocation in useFrame)
const _anchor = new THREE.Vector3();
const _desiredCam = new THREE.Vector3();
const _smoothPos = new THREE.Vector3();
const _smoothLook = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

/**
 * Third-person collision-aware damped camera rig with:
 * - Diegetic title-screen framing of the courier at the Diliveri depot
 * - Mouse & touch drag orbit
 * - Smooth pullback, 3D velocity look-ahead, and wide FOV surge during tier_6_bio flight
 * - Subtle speed lines around periphery at top dive / skim speeds
 * - Decaying trauma^2 smooth noise shake on impacts
 * - Slab/island raycast spring arm so camera NEVER passes through buildings or cliffs
 */
export function CameraRig() {
  const { camera, gl, scene } = useThree();
  const initializedRef = useRef(false);
  const currentArmDistRef = useRef(TUNING.cameraDistance);
  const noiseTimeRef = useRef(0);
  const prevZoneRef = useRef(useGameStore.getState().activeZone);

  const speedLines = useMemo(() => new SpeedLines(), []);

  useEffect(() => {
    scene.add(speedLines.lines);
    return () => {
      scene.remove(speedLines.lines);
      speedLines.dispose();
    };
  }, [scene, speedLines]);

  // Pointer drag-to-orbit on canvas (mouse + touch outside virtual joystick/buttons)
  useEffect(() => {
    const dom = gl.domElement;
    let dragging = false;
    let pointerId = -1;
    let lastX = 0;
    let lastY = 0;

    const onPointerDown = (e: PointerEvent) => {
      const p = useGameStore.getState().phase;
      if (p !== 'playing' && p !== 'title') return;
      if (useGameStore.getState().orderAppOpen || useGameStore.getState().packingOpen) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      dragging = true;
      pointerId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragging || e.pointerId !== pointerId) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      inputManager.addOrbitDelta(dx, dy);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId === pointerId) {
        dragging = false;
        pointerId = -1;
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [gl]);

  // Run at priority 1 (after physics & character visuals)
  useFrame((_state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    noiseTimeRef.current += dt;
    const store = useGameStore.getState();
    const phase = store.phase;
    const isFlightZone = store.activeZone === 'flight_test';
    const persp = camera as THREE.PerspectiveCamera;

    // Reset smooth camera anchor cleanly on zone switch so camera doesn't fly across 100m of void
    if (prevZoneRef.current !== store.activeZone) {
      prevZoneRef.current = store.activeZone;
      initializedRef.current = false;
      const targetFar = isFlightZone ? 370 : 160;
      if (persp.far !== targetFar) {
        persp.far = targetFar;
        persp.updateProjectionMatrix();
      }
    }

    // --- Title Screen: Hero 3/4 Character Showcase at the Sunlit Depot ---
    if (phase === 'title') {
      speedLines.update(dt, persp, 0);
      const px = runtimeState.playerX;
      const py = runtimeState.playerY;
      const pz = runtimeState.playerZ;
      const sway = Math.sin(noiseTimeRef.current * 0.5) * 0.16;

      _desiredCam.set(px - 0.72 + sway * 0.6, py + 1.32, pz + 2.68);
      _targetLook.set(px - 0.78, py + 0.96, pz - 0.08);

      if (!initializedRef.current) {
        _smoothPos.copy(_desiredCam);
        _smoothLook.copy(_targetLook);
        initializedRef.current = true;
      } else {
        const alpha = 1 - Math.exp(-5.0 * dt);
        _smoothPos.lerp(_desiredCam, alpha);
        _smoothLook.lerp(_targetLook, alpha);
      }

      persp.position.copy(_smoothPos);
      persp.lookAt(_smoothLook);
      const nextFov = dampScalar(persp.fov, 40, 5, dt);
      if (Math.abs(nextFov - persp.fov) > 0.02) {
        persp.fov = nextFov;
        persp.updateProjectionMatrix();
      }
      return;
    }

    // --- Gameplay Third-Person Spring-Arm Camera (On-Foot + Flight Pullback) ---
    const isFlying = runtimeState.isFlying;
    const speed = runtimeState.playerSpeed;

    // In flight, gently recenter faster behind flight heading so stick-only soaring feels natural!
    if (runtimeState.manualOrbitCooldown > 0) {
      runtimeState.manualOrbitCooldown = Math.max(0, runtimeState.manualOrbitCooldown - dt);
    } else if ((isFlying || speed > 1.2) && phase === 'playing') {
      const behindYaw = runtimeState.playerYaw + Math.PI;
      const recenterLambda = isFlying ? TUNING.cameraRecenterRate * 2.15 : TUNING.cameraRecenterRate * 0.55;
      runtimeState.cameraYaw = dampAngle(runtimeState.cameraYaw, behindYaw, recenterLambda, dt);
    }

    // Anchor at courier's upper torso/shoulders
    const camHeight = isFlying ? TUNING.cameraHeight + 0.25 : TUNING.cameraHeight;
    _anchor.set(runtimeState.playerX, runtimeState.playerY + camHeight, runtimeState.playerZ);

    // Subtle pitch adaptation during dive/climb so horizon & landing pads stay clearly visible
    const flightPitchOffset = isFlying
      ? THREE.MathUtils.clamp(-runtimeState.flightPitch * 0.28 + runtimeState.diveBlend * 0.14, -0.2, 0.35)
      : 0;
    const pitch = THREE.MathUtils.clamp(runtimeState.cameraPitch + flightPitchOffset, -0.18, 0.85);
    const cosPitch = Math.cos(pitch);
    const sinPitch = Math.sin(pitch);
    const sinYaw = Math.sin(runtimeState.cameraYaw);
    const cosYaw = Math.cos(runtimeState.cameraYaw);

    // Pull back smoothly in flight + extra pullback at dive/skim speeds
    const flightSpeedNorm = isFlying
      ? THREE.MathUtils.clamp(
          (speed - TUNING.flightMinSpeed) / Math.max(1, TUNING.flightMaxDiveSpeed - TUNING.flightMinSpeed),
          0,
          1,
        )
      : 0;
    const maxDist = isFlying
      ? TUNING.flightCameraDistance + flightSpeedNorm * 1.45
      : TUNING.cameraDistance;

    _desiredCam.set(
      _anchor.x + sinYaw * cosPitch * maxDist,
      _anchor.y + sinPitch * maxDist,
      _anchor.z + cosYaw * cosPitch * maxDist,
    );

    // Zone-appropriate camera collision raycast so camera never clips inside houses or cliffs
    const hitFrac = isFlightZone
      ? raycastFlightCameraArm(
          _anchor.x,
          _anchor.y,
          _anchor.z,
          _desiredCam.x,
          _desiredCam.y,
          _desiredCam.z,
        )
      : raycastCameraArm(
          _anchor.x,
          _anchor.y,
          _anchor.z,
          _desiredCam.x,
          _desiredCam.y,
          _desiredCam.z,
          0.38,
        );
    const targetDist = maxDist * hitFrac;

    const armLambda = targetDist < currentArmDistRef.current ? 20 : 5.2;
    currentArmDistRef.current = dampScalar(currentArmDistRef.current, targetDist, armLambda, dt);

    const minCamY = isFlightZone ? -11.5 : runtimeState.playerY + 0.55;
    _desiredCam.set(
      _anchor.x + sinYaw * cosPitch * currentArmDistRef.current,
      Math.max(minCamY, _anchor.y + sinPitch * currentArmDistRef.current),
      _anchor.z + cosYaw * cosPitch * currentArmDistRef.current,
    );

    // Velocity look-ahead (3D in flight so dives & climbs feel expansive and readable)
    const refSpeed = isFlying ? TUNING.flightCruiseSpeed : TUNING.runSpeed;
    const lookAheadAmt = isFlying ? TUNING.flightCameraLookAhead : TUNING.cameraLookAhead;
    const lookAheadX = (runtimeState.playerVx / Math.max(0.5, refSpeed)) * lookAheadAmt;
    const lookAheadY = isFlying
      ? THREE.MathUtils.clamp((runtimeState.playerVy / Math.max(1, refSpeed)) * lookAheadAmt * 0.65, -2.2, 2.2)
      : -0.12;
    const lookAheadZ = (runtimeState.playerVz / Math.max(0.5, refSpeed)) * lookAheadAmt;

    _targetLook.set(_anchor.x + lookAheadX, _anchor.y + lookAheadY, _anchor.z + lookAheadZ);

    if (!initializedRef.current) {
      _smoothPos.copy(_desiredCam);
      _smoothLook.copy(_targetLook);
      initializedRef.current = true;
    } else {
      const followLambda = isFlying ? TUNING.cameraFollowLambda * 0.78 : TUNING.cameraFollowLambda;
      const followAlpha = 1 - Math.exp(-followLambda * dt);
      _smoothPos.lerp(_desiredCam, followAlpha);
      _smoothLook.lerp(_targetLook, followAlpha);
    }

    // Decaying trauma^2 smooth noise shake (never constant)
    let shakeX = 0;
    let shakeY = 0;
    if (runtimeState.cameraTrauma > 0.001) {
      const t2 = runtimeState.cameraTrauma * runtimeState.cameraTrauma;
      const nt = noiseTimeRef.current * 28;
      shakeX = (Math.sin(nt * 1.3) + Math.cos(nt * 2.1)) * 0.14 * t2;
      shakeY = (Math.cos(nt * 1.7) - Math.sin(nt * 2.5)) * 0.11 * t2;
      runtimeState.cameraTrauma = Math.max(
        0,
        runtimeState.cameraTrauma - TUNING.cameraTraumaDecay * dt,
      );
    }

    persp.position.set(_smoothPos.x + shakeX, _smoothPos.y + shakeY, _smoothPos.z);
    persp.lookAt(_smoothLook.x + shakeX * 0.4, _smoothLook.y + shakeY * 0.4, _smoothLook.z);

    // Smooth speed-based FOV widening (wide exhilarating rush during dive & pull-out!)
    const footSpeedRatio = Math.min(1, speed / Math.max(0.1, TUNING.runSpeed));
    const targetFov = isFlying
      ? TUNING.cameraBaseFov + 3 + flightSpeedNorm * TUNING.flightMaxFovBoost + runtimeState.skimFactor * 3.5
      : TUNING.cameraBaseFov + footSpeedRatio * TUNING.cameraRunFovBoost;
    const nextFov = dampScalar(persp.fov, targetFov, isFlying ? 4.8 : 6.5, dt);
    if (Math.abs(nextFov - persp.fov) > 0.02) {
      persp.fov = nextFov;
      persp.updateProjectionMatrix();
    }

    // Ultra-subtle speed lines only at top dive / pull-out / skim speeds
    const speedLineIntensity =
      isFlying && phase === 'playing'
        ? THREE.MathUtils.clamp((flightSpeedNorm - 0.52) / 0.48 + runtimeState.skimFactor * 0.35, 0, 1)
        : 0;
    speedLines.update(dt, persp, speedLineIntensity);
  });

  return null;
}
