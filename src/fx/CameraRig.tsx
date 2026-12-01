import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { TUNING } from '../config/tuning';
import { inputManager } from '../game/input';
import { dampAngle, dampScalar } from '../game/rules';
import { runtimeState, useGameStore } from '../game/store';
import { raycastCameraArm } from '../world/collision';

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
 * - Gentle recentring behind the player while moving
 * - Velocity look-ahead & smooth speed-based FOV widening
 * - Decaying trauma^2 smooth noise shake on impacts
 * - Slab raycast spring arm so camera NEVER passes through buildings
 */
export function CameraRig() {
  const { camera, gl } = useThree();
  const initializedRef = useRef(false);
  const currentArmDistRef = useRef(TUNING.cameraDistance);
  const noiseTimeRef = useRef(0);

  // Pointer drag-to-orbit on canvas (mouse + touch outside virtual joystick/buttons)
  useEffect(() => {
    const dom = gl.domElement;
    let dragging = false;
    let pointerId = -1;
    let lastX = 0;
    let lastY = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (useGameStore.getState().phase !== 'playing') return;
      if (useGameStore.getState().orderAppOpen) return;
      // Ignore right click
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
    const phase = useGameStore.getState().phase;
    const persp = camera as THREE.PerspectiveCamera;

    // --- Title Screen: Diegetic In-World Awakening Framing ---
    if (phase === 'title') {
      const px = runtimeState.playerX;
      const py = runtimeState.playerY;
      const pz = runtimeState.playerZ;
      const sway = Math.sin(noiseTimeRef.current * 0.45) * 0.25;

      // Frame courier in right-center foreground with depot & warm street behind; calm left space for title
      _desiredCam.set(px - 0.6 + sway, py + 1.95, pz + 4.1);
      _targetLook.set(px - 1.65, py + 1.15, pz - 1.8);

      if (!initializedRef.current) {
        _smoothPos.copy(_desiredCam);
        _smoothLook.copy(_targetLook);
        initializedRef.current = true;
      } else {
        const alpha = 1 - Math.exp(-4.5 * dt);
        _smoothPos.lerp(_desiredCam, alpha);
        _smoothLook.lerp(_targetLook, alpha);
      }

      persp.position.copy(_smoothPos);
      persp.lookAt(_smoothLook);
      const nextFov = dampScalar(persp.fov, 46, 5, dt);
      if (Math.abs(nextFov - persp.fov) > 0.02) {
        persp.fov = nextFov;
        persp.updateProjectionMatrix();
      }
      return;
    }

    // --- Gameplay Third-Person Spring-Arm Camera ---
    // Decay manual orbit cooldown; gently recenter behind player while moving
    if (runtimeState.manualOrbitCooldown > 0) {
      runtimeState.manualOrbitCooldown = Math.max(0, runtimeState.manualOrbitCooldown - dt);
    } else if (runtimeState.playerSpeed > 1.2 && phase === 'playing') {
      const behindYaw = runtimeState.playerYaw + Math.PI;
      runtimeState.cameraYaw = dampAngle(
        runtimeState.cameraYaw,
        behindYaw,
        TUNING.cameraRecenterRate * 0.55,
        dt,
      );
    }

    // Anchor at courier's upper torso/shoulder
    _anchor.set(
      runtimeState.playerX,
      runtimeState.playerY + TUNING.cameraHeight,
      runtimeState.playerZ,
    );

    const pitch = THREE.MathUtils.clamp(runtimeState.cameraPitch, 0.08, 0.85);
    const cosPitch = Math.cos(pitch);
    const sinPitch = Math.sin(pitch);
    const sinYaw = Math.sin(runtimeState.cameraYaw);
    const cosYaw = Math.cos(runtimeState.cameraYaw);

    const maxDist = TUNING.cameraDistance;
    _desiredCam.set(
      _anchor.x + sinYaw * cosPitch * maxDist,
      _anchor.y + sinPitch * maxDist,
      _anchor.z + cosYaw * cosPitch * maxDist,
    );

    // Sphere-padded raycast against buildings & walls so camera never clips inside houses
    const hitFrac = raycastCameraArm(
      _anchor.x,
      _anchor.y,
      _anchor.z,
      _desiredCam.x,
      _desiredCam.y,
      _desiredCam.z,
      0.38,
    );
    const targetDist = maxDist * hitFrac;

    // Pull in rapidly on obstruction, ease out smoothly when clear
    const armLambda = targetDist < currentArmDistRef.current ? 24 : 7.5;
    currentArmDistRef.current = dampScalar(currentArmDistRef.current, targetDist, armLambda, dt);

    _desiredCam.set(
      _anchor.x + sinYaw * cosPitch * currentArmDistRef.current,
      Math.max(runtimeState.playerY + 0.55, _anchor.y + sinPitch * currentArmDistRef.current),
      _anchor.z + cosYaw * cosPitch * currentArmDistRef.current,
    );

    // Look slightly ahead of velocity for readable movement flow
    const speedRatio = Math.min(1, runtimeState.playerSpeed / Math.max(0.1, TUNING.runSpeed));
    const lookAheadX = (runtimeState.playerVx / Math.max(0.5, TUNING.runSpeed)) * TUNING.cameraLookAhead;
    const lookAheadZ = (runtimeState.playerVz / Math.max(0.5, TUNING.runSpeed)) * TUNING.cameraLookAhead;

    _targetLook.set(
      _anchor.x + lookAheadX,
      _anchor.y - 0.12,
      _anchor.z + lookAheadZ,
    );

    if (!initializedRef.current) {
      _smoothPos.copy(_desiredCam);
      _smoothLook.copy(_targetLook);
      initializedRef.current = true;
    } else {
      const followAlpha = 1 - Math.exp(-TUNING.cameraFollowLambda * dt);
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

    // Smooth speed-based FOV widening
    const targetFov = TUNING.cameraBaseFov + speedRatio * TUNING.cameraRunFovBoost;
    const nextFov = dampScalar(persp.fov, targetFov, 6.5, dt);
    if (Math.abs(nextFov - persp.fov) > 0.02) {
      persp.fov = nextFov;
      persp.updateProjectionMatrix();
    }
  });

  return null;
}
