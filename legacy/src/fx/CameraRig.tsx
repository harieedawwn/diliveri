import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { TUNING } from '../config/tuning';
import { inputManager } from '../game/input';
import { dampAngle, dampScalar } from '../game/rules';
import { runtimeState, useGameStore } from '../game/store';
import { getLocomotionMode } from '../locomotion';
import { raycastCameraArm, sampleGroundHeight } from '../world/collision';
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
  const prevPhaseRef = useRef(useGameStore.getState().phase);
  const titleExitTimerRef = useRef(0);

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
      const targetFar = isFlightZone ? 400 : 360;
      if (persp.far !== targetFar) {
        persp.far = targetFar;
        persp.updateProjectionMatrix();
      }
    }

    // Track Title -> Play transition so camera sweeps cleanly around the courier on an outer arc
    if (prevPhaseRef.current === 'title' && phase === 'playing') {
      titleExitTimerRef.current = 0.65;
    }
    prevPhaseRef.current = phase;
    if (titleExitTimerRef.current > 0) {
      titleExitTimerRef.current = Math.max(0, titleExitTimerRef.current - dt);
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

    // --- Rear-Door Cargo Inspection Camera (smoothly looks into open van doors during roadside incident) ---
    if (runtimeState.vanRearCamActive && phase === 'playing') {
      speedLines.update(dt, persp, 0);
      const vx = runtimeState.vanRearCamX;
      const vy = runtimeState.vanRearCamY;
      const vz = runtimeState.vanRearCamZ;
      const sinV = Math.sin(runtimeState.vanRearCamYaw);
      const cosV = Math.cos(runtimeState.vanRearCamYaw);

      // Anchor inside the rear cargo bay, pull camera cleanly behind the open twin doors
      _targetLook.set(vx - sinV * 0.95, vy + 1.26, vz - cosV * 0.95);
      const rearDist = 4.95;
      _desiredCam.set(vx - sinV * rearDist, vy + 1.82, vz - cosV * rearDist);

      const hitFrac = raycastCameraArm(
        _targetLook.x,
        _targetLook.y,
        _targetLook.z,
        _desiredCam.x,
        _desiredCam.y,
        _desiredCam.z,
        0.34,
      );
      if (hitFrac < 0.99) {
        _desiredCam.lerpVectors(_targetLook, _desiredCam, Math.max(0.42, hitFrac));
      }

      if (!initializedRef.current) {
        _smoothPos.copy(_desiredCam);
        _smoothLook.copy(_targetLook);
        initializedRef.current = true;
      } else {
        const alpha = 1 - Math.exp(-8.5 * dt);
        _smoothPos.lerp(_desiredCam, alpha);
        _smoothLook.lerp(_targetLook, alpha);
      }

      // Include decaying trauma shake during creature thuds / steam puffs
      let shakeX = 0;
      let shakeY = 0;
      if (runtimeState.cameraTrauma > 0.001) {
        const t2 = runtimeState.cameraTrauma * runtimeState.cameraTrauma;
        const nt = noiseTimeRef.current * 28;
        shakeX = (Math.sin(nt * 1.3) + Math.cos(nt * 2.1)) * 0.11 * t2;
        shakeY = (Math.cos(nt * 1.7) - Math.sin(nt * 2.5)) * 0.09 * t2;
        runtimeState.cameraTrauma = Math.max(
          0,
          runtimeState.cameraTrauma - TUNING.cameraTraumaDecay * dt,
        );
      }

      persp.position.set(_smoothPos.x + shakeX, _smoothPos.y + shakeY, _smoothPos.z);
      persp.lookAt(_smoothLook.x + shakeX * 0.4, _smoothLook.y + shakeY * 0.4, _smoothLook.z);

      const nextFov = dampScalar(persp.fov, 44, 5.5, dt);
      if (Math.abs(nextFov - persp.fov) > 0.02) {
        persp.fov = nextFov;
        persp.updateProjectionMatrix();
      }
      return;
    }

    // --- Gameplay Third-Person Spring-Arm Camera (On-Foot + Gravboots + Mech + Vehicle + Flight) ---
    const isMech = store.locomotionId === 'tier_5_mech';
    const isBioFlight = store.locomotionId === 'tier_6_bio' && runtimeState.isFlying;
    const isFlying = runtimeState.isFlying;
    const isGrav = store.locomotionId === 'tier_4_gravboots';
    const isVan = store.locomotionId === 'tier_3_van';
    const isMoto = store.locomotionId === 'tier_2_moto';
    const isVehicle =
      store.locomotionId === 'tier_1_bike' || isMoto || isVan;
    const camProfile = getLocomotionMode(store.locomotionId).getCameraProfile();
    const speed = runtimeState.playerSpeed;

    // Recenter behind vehicle / skating / mech / flight heading smoothly
    if (runtimeState.manualOrbitCooldown > 0) {
      runtimeState.manualOrbitCooldown = Math.max(0, runtimeState.manualOrbitCooldown - dt);
    } else if (
      (isBioFlight || (isMech && (isFlying || speed > 1.2)) || ((isVehicle || isGrav) && speed > 0.65) || speed > 1.2) &&
      phase === 'playing'
    ) {
      const behindYaw = runtimeState.playerYaw + Math.PI;
      const recenterLambda = isBioFlight
        ? TUNING.cameraRecenterRate * 2.15
        : isMech
          ? TUNING.cameraRecenterRate * (isFlying ? 1.55 : 0.85)
          : isGrav
            ? TUNING.cameraRecenterRate * 1.85
            : isVan
              ? TUNING.cameraRecenterRate * 1.75
              : isVehicle
                ? TUNING.cameraRecenterRate * 1.95
                : TUNING.cameraRecenterRate * 0.55;
      runtimeState.cameraYaw = dampAngle(runtimeState.cameraYaw, behindYaw, recenterLambda, dt);
    }

    // Anchor at courier's upper torso (lower on bike/moto/gravboots, wider & taller on mech/van)
    const camHeight = isBioFlight
      ? TUNING.cameraHeight + 0.25
      : isMech
        ? camProfile.height + (isFlying ? 0.2 : 0)
        : isVehicle || isGrav
          ? camProfile.height
          : TUNING.cameraHeight;
    _anchor.set(runtimeState.playerX, runtimeState.playerY + camHeight, runtimeState.playerZ);

    // Subtle pitch adaptation during dive/climb, mech climb, skating ramps, or hills
    const flightPitchOffset = isBioFlight
      ? THREE.MathUtils.clamp(-runtimeState.flightPitch * 0.28 + runtimeState.diveBlend * 0.14, -0.2, 0.35)
      : isMech
        ? THREE.MathUtils.clamp(-runtimeState.flightPitch * 0.22 + (runtimeState.mechBurstActive ? -0.04 : 0), -0.18, 0.24)
        : isGrav
          ? THREE.MathUtils.clamp(-0.04 - runtimeState.vehiclePitch * 0.22, -0.15, 0.16)
          : isVan
            ? THREE.MathUtils.clamp(-0.02 - runtimeState.vehiclePitch * 0.2, -0.1, 0.14)
            : isVehicle
              ? THREE.MathUtils.clamp(-0.075 - runtimeState.vehiclePitch * 0.25, -0.16, 0.12)
              : 0;
    const pitch = THREE.MathUtils.clamp(runtimeState.cameraPitch + flightPitchOffset, -0.18, 0.85);
    const cosPitch = Math.cos(pitch);
    const sinPitch = Math.sin(pitch);
    const sinYaw = Math.sin(runtimeState.cameraYaw);
    const cosYaw = Math.cos(runtimeState.cameraYaw);

    // Pull back smoothly in flight, mech bursts, gravboots top glide, or at vehicle speed
    const flightSpeedNorm = isBioFlight
      ? THREE.MathUtils.clamp(
          (speed - TUNING.flightMinSpeed) / Math.max(1, TUNING.flightMaxDiveSpeed - TUNING.flightMinSpeed),
          0,
          1,
        )
      : 0;
    const mechSpeedNorm = isMech
      ? THREE.MathUtils.clamp(speed / Math.max(1, TUNING.mechMaxSpeed), 0, 1)
      : 0;
    const gravSpeedNorm = isGrav
      ? THREE.MathUtils.clamp(speed / Math.max(1, TUNING.gravTopSpeed), 0, 1)
      : 0;
    const vehicleTopRef = isVan
      ? TUNING.vanMaxSpeed
      : isMoto
        ? TUNING.motoMaxSpeed
        : TUNING.bikeDownhillMaxSpeed;
    const vehicleSpeedNorm = isVehicle ? THREE.MathUtils.clamp(speed / Math.max(1, vehicleTopRef), 0, 1) : 0;

    const maxDist = isBioFlight
      ? TUNING.flightCameraDistance + flightSpeedNorm * 1.45
      : isMech
        ? camProfile.distance + mechSpeedNorm * 1.65 + (runtimeState.mechBurstActive ? 0.55 : 0)
        : isGrav
          ? camProfile.distance + gravSpeedNorm * 1.15
          : isVehicle
            ? camProfile.distance + vehicleSpeedNorm * (isVan ? 1.15 : isMoto ? 0.95 : 0.65)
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

    const desiredX = _anchor.x + sinYaw * cosPitch * currentArmDistRef.current;
    const desiredZ = _anchor.z + cosYaw * cosPitch * currentArmDistRef.current;
    const camGroundY =
      !isFlightZone ? sampleGroundHeight(desiredX, desiredZ, runtimeState.playerY + 1.5, 0.8) : -12;
    const minCamY = isFlightZone
      ? -11.5
      : isMech && isFlying
        ? Math.max(0.9, camGroundY + 0.5)
        : Math.max(runtimeState.playerY + 0.55, camGroundY + 0.55);
    _desiredCam.set(
      desiredX,
      Math.max(minCamY, _anchor.y + sinPitch * currentArmDistRef.current),
      desiredZ,
    );

    // Velocity look-ahead (stronger on mech bursts, gravboots/vehicles & 3D in flight)
    const refSpeed = isBioFlight
      ? TUNING.flightCruiseSpeed
      : isMech
        ? TUNING.mechMaxSpeed
        : isGrav
          ? TUNING.gravTopSpeed
          : isVehicle
            ? vehicleTopRef
            : TUNING.runSpeed;
    const lookAheadAmt = isBioFlight
      ? TUNING.flightCameraLookAhead
      : isMech || isVehicle || isGrav
        ? camProfile.lookAhead
        : TUNING.cameraLookAhead;
    const lookAheadX = (runtimeState.playerVx / Math.max(0.5, refSpeed)) * lookAheadAmt;
    const lookAheadY = isBioFlight
      ? THREE.MathUtils.clamp((runtimeState.playerVy / Math.max(1, refSpeed)) * lookAheadAmt * 0.65, -2.2, 2.2)
      : isMech
        ? THREE.MathUtils.clamp((runtimeState.playerVy / Math.max(1, refSpeed)) * 2.1, -1.35, 1.5)
        : isGrav
          ? THREE.MathUtils.clamp((runtimeState.playerVy / Math.max(1, refSpeed)) * 1.2, -0.5, 0.85)
          : isVehicle
            ? -0.06
            : -0.12;
    const lookAheadZ = (runtimeState.playerVz / Math.max(0.5, refSpeed)) * lookAheadAmt;

    _targetLook.set(_anchor.x + lookAheadX, _anchor.y + lookAheadY, _anchor.z + lookAheadZ);

    const teleportJump = _smoothPos.distanceToSquared(_desiredCam) > 40 * 40;
    if (!initializedRef.current || teleportJump) {
      _smoothPos.copy(_desiredCam);
      _smoothLook.copy(_targetLook);
      initializedRef.current = true;
    } else {
      const followLambda = isBioFlight
        ? TUNING.cameraFollowLambda * 0.78
        : isMech
          ? TUNING.cameraFollowLambda * (isFlying ? 0.72 : 0.84)
          : isGrav
            ? TUNING.cameraFollowLambda * 0.88
            : isVan
              ? TUNING.cameraFollowLambda * 0.84
              : isVehicle
                ? TUNING.cameraFollowLambda * 0.92
                : TUNING.cameraFollowLambda;
      const followAlpha = 1 - Math.exp(-followLambda * dt);
      _smoothPos.lerp(_desiredCam, followAlpha);
      // During Title -> Play sweep, keep camera outside a 2.1m clearance radius around the courier's torso so it orbits smoothly instead of cutting through their head
      if (titleExitTimerRef.current > 0) {
        const dx = _smoothPos.x - _anchor.x;
        const dz = _smoothPos.z - _anchor.z;
        const horizDist = Math.hypot(dx, dz);
        if (horizDist < 2.2) {
          const pushScale = 2.2 / Math.max(0.05, horizDist);
          _smoothPos.x = _anchor.x + (horizDist > 0.05 ? dx * pushScale : -2.2);
          _smoothPos.z = _anchor.z + (horizDist > 0.05 ? dz * pushScale : 0);
        }
      }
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

    // Smooth speed-based FOV widening (with punchy surge on mech thrust bursts)
    const footSpeedRatio = Math.min(1, speed / Math.max(0.1, TUNING.runSpeed));
    const mechBurstPunch = isMech
      ? (runtimeState.mechBurstActive ? 3.2 : 0) + runtimeState.mechBurstPulse * 3.8
      : 0;
    const targetFov = isBioFlight
      ? TUNING.cameraBaseFov + 3 + flightSpeedNorm * TUNING.flightMaxFovBoost + runtimeState.skimFactor * 3.5
      : isMech
        ? camProfile.baseFov + mechSpeedNorm * camProfile.runFovBoost + mechBurstPunch
        : isGrav
          ? camProfile.baseFov + gravSpeedNorm * camProfile.runFovBoost
          : isVehicle
            ? camProfile.baseFov + vehicleSpeedNorm * camProfile.runFovBoost
            : TUNING.cameraBaseFov + footSpeedRatio * TUNING.cameraRunFovBoost;
    const nextFov = dampScalar(persp.fov, targetFov, isBioFlight || isMech ? 4.8 : 5.8, dt);
    if (Math.abs(nextFov - persp.fov) > 0.02) {
      persp.fov = nextFov;
      persp.updateProjectionMatrix();
    }

    // Subtle speed lines at top dive/skim, mech thrust bursts, fast gravboots gliding, or high motorbike speeds
    let speedLineIntensity = 0;
    if (phase === 'playing') {
      if (isBioFlight) {
        speedLineIntensity = THREE.MathUtils.clamp(
          (flightSpeedNorm - 0.52) / 0.48 + runtimeState.skimFactor * 0.35,
          0,
          1,
        );
      } else if (isMech && (speed > 15.5 || runtimeState.mechBurstActive)) {
        speedLineIntensity = THREE.MathUtils.clamp(
          (speed - 14.5) / 11 + (runtimeState.mechBurstActive ? 0.22 : 0),
          0,
          0.78,
        );
      } else if (isGrav && speed > 13.5) {
        speedLineIntensity = THREE.MathUtils.clamp((speed - 13.5) / 8.5, 0, 0.62);
      } else if (isVehicle && speed > 13.5) {
        speedLineIntensity = THREE.MathUtils.clamp((speed - 13.5) / 8.5, 0, 0.55);
      } else if (!isVehicle && !isGrav && !isMech && speed > TUNING.jogSpeed * 1.12) {
        speedLineIntensity = THREE.MathUtils.clamp(
          (speed - TUNING.jogSpeed * 1.12) / Math.max(0.5, TUNING.runSpeed - TUNING.jogSpeed * 1.12) * 0.24,
          0,
          0.26,
        );
      }
    }
    speedLines.update(dt, persp, speedLineIntensity);
  });

  return null;
}
