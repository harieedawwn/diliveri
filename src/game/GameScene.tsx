import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import { sound } from '../audio/sound';
import { CargoSimulator } from '../cargo';
import { CourierRig } from '../character/CourierRig';
import type { CharacterMotionSnapshot } from '../character/types';
import { TUNING } from '../config/tuning';
import { VI } from '../content/vi';
import { CameraRig } from '../fx/CameraRig';
import { DustParticles } from '../fx/DustParticles';
import { PostEffects } from '../fx/PostEffects';
import { ScarfRibbon } from '../fx/ScarfRibbon';
import { getLocomotionMode } from '../locomotion';
import type { LocomotionState } from '../locomotion/types';
import { AmbientLife } from '../world/AmbientLife';
import { FLIGHT_LANDING_PAD, FLIGHT_SPAWN } from '../world/flightZoneData';
import { FlightTestZone } from '../world/FlightTestZone';
import { DEPOT_POINT, DESTINATIONS, PLAYER_SPAWN } from '../world/neighbourhoodData';
import { Neighbourhood } from '../world/Neighbourhood';
import { SkyAndLights } from '../world/SkyAndLights';
import { inputManager } from './input';
import { computeImpactDamage } from './rules';
import { runtimeState, useGameStore } from './store';
import type { LocomotionId } from './types';

const FIXED_DT = 1 / 60;

// Scratch vectors (zero allocation inside useFrame)
const _scarfAnchorPos = new THREE.Vector3();
const _scarfBackDir = new THREE.Vector3();

/**
 * Detects software WebGL (SwiftShader / llvmpipe / WARP) via GPU renderer string.
 * Used ONLY for rendering cost (pixel ratio, shadow map, afterDraw pacing);
 * scene content, layout, and gameplay logic stay 100% identical.
 */
function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

/**
 * Paces R3F demand rendering on software WebGL via WebGL2 fenceSync + 80ms breathe
 * so headless Chromium & software-WebGL users never stall the main thread.
 */
function SoftwareGlPacer() {
  const { gl, invalidate } = useThree();

  useEffect(() => {
    let disposed = false;
    let timerId = 0;

    const scheduleAfterDraw = () => {
      if (disposed) return;
      const ctx = gl.getContext() as WebGL2RenderingContext;
      const sync = typeof ctx.fenceSync === 'function' ? ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (sync) {
        ctx.flush();
        const poll = () => {
          if (disposed) {
            ctx.deleteSync(sync);
            return;
          }
          const state = ctx.getSyncParameter(sync, ctx.SYNC_STATUS);
          if (state === ctx.UNSIGNALED) {
            timerId = window.setTimeout(poll, 6);
          } else {
            ctx.deleteSync(sync);
            timerId = window.setTimeout(() => {
              if (!disposed) {
                invalidate();
                timerId = window.setTimeout(scheduleAfterDraw, 16);
              }
            }, 80);
          }
        };
        timerId = window.setTimeout(poll, 6);
      } else {
        timerId = window.setTimeout(() => {
          if (!disposed) {
            invalidate();
            scheduleAfterDraw();
          }
        }, 90);
      }
    };

    invalidate();
    timerId = window.setTimeout(scheduleAfterDraw, 30);

    return () => {
      disposed = true;
      window.clearTimeout(timerId);
    };
  }, [gl, invalidate]);

  return null;
}

/**
 * Precompiles shaders on real GPUs before play starts so moving around never hitches.
 */
function ShaderPrecompiler({ isSoftwareGl }: { isSoftwareGl: boolean }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    if (!isSoftwareGl) {
      gl.compile(scene, camera);
    }
  }, [gl, scene, camera, isSoftwareGl]);
  return null;
}

/**
 * Core simulation orchestrator inside R3F.
 * Enforces strict frame order:
 * 1. Input -> 2. Fixed-timestep cargo + locomotion physics -> 3. Interpolated character/scarf/particles -> 4. Prompts/impacts -> 5. Debug stats
 * Camera runs right after at priority 1 in CameraRig.
 */
function SimulationController() {
  const { gl, scene } = useThree();

  const courierRig = useMemo(() => new CourierRig(useGameStore.getState().gender), []);
  const scarf = useMemo(() => new ScarfRibbon(), []);
  const dust = useMemo(() => new DustParticles(), []);
  const cargoSim = useMemo(() => new CargoSimulator(), []);

  // Physics accumulator & previous/current state for micro-stutter-free interpolation
  const accumRef = useRef(0);
  const impactCooldownRef = useRef(0);
  const thermalSoundCooldownRef = useRef(0);
  const wasInThermalRef = useRef(false);
  const prevLocomotionIdRef = useRef<LocomotionId>(useGameStore.getState().locomotionId);
  const fpsAccumRef = useRef({ frames: 0, time: 0 });
  const prevPosRef = useRef({ x: PLAYER_SPAWN.x, y: PLAYER_SPAWN.y, z: PLAYER_SPAWN.z });

  const locoStateRef = useRef<LocomotionState>({
    x: PLAYER_SPAWN.x,
    y: PLAYER_SPAWN.y,
    z: PLAYER_SPAWN.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: useGameStore.getState().phase === 'title' ? -0.32 : PLAYER_SPAWN.yaw,
    speed: 0,
    grounded: true,
    running: false,
    turningRate: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    justJumped: false,
    justLanded: false,
    landImpactSpeed: 0,
    wallSlamImpactSpeed: 0,
    stepDistanceAccum: 0,
    steppedThisFrame: false,
    stopSettle: 0,
    isFlying: false,
    wingDeploy: 0,
    wingDeployVel: 0,
    diveBlend: 0,
    flapPulse: 0,
    flareBlend: 0,
    flightPitch: 0,
    flightRoll: 0,
    scarfEnergy: 1.0,
    inThermal: false,
    thermalStrength: 0,
    skimFactor: 0,
    airHoldTimer: 0,
    flapCooldown: 0,
    ringCooldown: 0,
    justUnfoldedWings: false,
    justFlapped: false,
    justFoldedWings: false,
    justPassedRing: false,
  });

  const motionSnapshotRef = useRef<CharacterMotionSnapshot>({
    x: PLAYER_SPAWN.x,
    y: PLAYER_SPAWN.y,
    z: PLAYER_SPAWN.z,
    yaw: -0.32,
    speed: 0,
    vy: 0,
    grounded: true,
    running: false,
    turningRate: 0,
    justJumped: false,
    justLanded: false,
    landImpactSpeed: 0,
    stopSettle: 0,
    cargoShake: 0,
    cargoTiltZ: 0,
    cargoLiftY: 0,
    cargoTiltBias: 0,
    isFlying: false,
    wingDeploy: 0,
    diveBlend: 0,
    flapPulse: 0,
    flareBlend: 0,
    flightPitch: 0,
    flightRoll: 0,
    scarfEnergy: 1.0,
  });

  // Mount character rig, scarf, and dust particles once & dispose cleanly on unmount
  useEffect(() => {
    scene.add(courierRig.group);
    scene.add(scarf.mesh);
    scene.add(dust.mesh);

    courierRig.group.position.set(PLAYER_SPAWN.x, PLAYER_SPAWN.y, PLAYER_SPAWN.z);
    courierRig.group.updateMatrixWorld(true);
    courierRig.getScarfAnchor(_scarfAnchorPos, _scarfBackDir);
    scarf.reset(_scarfAnchorPos, _scarfBackDir);

    const locomotion = getLocomotionMode(useGameStore.getState().locomotionId);
    locomotion.enter(locoStateRef.current);

    return () => {
      sound.updateWind(0, false, false, false);
      scene.remove(courierRig.group);
      scene.remove(scarf.mesh);
      scene.remove(dust.mesh);
      courierRig.dispose();
      scarf.dispose();
      dust.dispose();
    };
  }, [scene, courierRig, scarf, dust]);

  // Sync carried parcel count & gender appearance cleanly without remounting rig
  const remainingParcelCount = useGameStore((s) =>
    s.activeRun ? s.activeRun.parcels.filter((p) => !p.delivered).length : 0,
  );
  const gender = useGameStore((s) => s.gender);
  useEffect(() => {
    courierRig.setParcelCount(remainingParcelCount);
  }, [courierRig, remainingParcelCount]);

  const prevGenderRef = useRef(gender);
  useEffect(() => {
    courierRig.setGender(gender);
    if (prevGenderRef.current !== gender) {
      prevGenderRef.current = gender;
      if (useGameStore.getState().phase === 'title') {
        dust.emit(PLAYER_SPAWN.x, PLAYER_SPAWN.y + 0.12, PLAYER_SPAWN.z, 5, 1.35, 0.35);
      }
    }
  }, [courierRig, dust, gender]);

  // Sync zone / locomotion / flight reset transitions cleanly without remounting rig
  const activeZone = useGameStore((s) => s.activeZone);
  const locomotionId = useGameStore((s) => s.locomotionId);
  const flightResetSeq = useGameStore((s) => s.flightResetSeq);
  const firstZoneEffectRef = useRef(true);

  useEffect(() => {
    if (firstZoneEffectRef.current) {
      firstZoneEffectRef.current = false;
      return;
    }

    const s = locoStateRef.current;
    const prevMode = getLocomotionMode(prevLocomotionIdRef.current);
    const nextMode = getLocomotionMode(locomotionId);
    if (prevLocomotionIdRef.current !== locomotionId) {
      prevMode.exit(s);
      prevLocomotionIdRef.current = locomotionId;
    }
    nextMode.enter(s);

    const store = useGameStore.getState();
    const spawn = activeZone === 'flight_test' ? FLIGHT_SPAWN : PLAYER_SPAWN;
    s.x = spawn.x;
    s.y = spawn.y;
    s.z = spawn.z;
    s.vx = 0;
    s.vy = 0;
    s.vz = 0;
    s.yaw = store.phase === 'title' && activeZone === 'neighbourhood' ? -0.32 : spawn.yaw;
    s.speed = 0;
    s.grounded = true;
    prevPosRef.current.x = spawn.x;
    prevPosRef.current.y = spawn.y;
    prevPosRef.current.z = spawn.z;
    accumRef.current = 0;
    wasInThermalRef.current = false;
    inputManager.clearHeld();
    cargoSim.syncRun(store.activeRun);

    runtimeState.cameraYaw = spawn.yaw - Math.PI;
    runtimeState.cameraPitch = activeZone === 'flight_test' ? 0.24 : 0.28;
    runtimeState.manualOrbitCooldown = 0;
    sound.updateWind(0, false, false, false);

    courierRig.group.position.set(spawn.x, spawn.y, spawn.z);
    courierRig.group.rotation.set(0, s.yaw, 0);
    courierRig.group.updateMatrixWorld(true);
    courierRig.getScarfAnchor(_scarfAnchorPos, _scarfBackDir);
    scarf.reset(_scarfAnchorPos, _scarfBackDir);
  }, [activeZone, locomotionId, flightResetSeq, courierRig, scarf, cargoSim]);

  // Sync spawn reset when returning to title screen ("Nghỉ ca") or starting shift ("Vào ca")
  const phase = useGameStore((s) => s.phase);
  const prevPhaseRef = useRef(phase);
  useEffect(() => {
    const s = locoStateRef.current;
    if (phase === 'title') {
      s.x = PLAYER_SPAWN.x;
      s.y = PLAYER_SPAWN.y;
      s.z = PLAYER_SPAWN.z;
      s.vx = 0;
      s.vy = 0;
      s.vz = 0;
      s.yaw = -0.32; // Hero 3/4 front showcase facing title camera
      s.speed = 0;
      s.grounded = true;
      prevPosRef.current.x = PLAYER_SPAWN.x;
      prevPosRef.current.y = PLAYER_SPAWN.y;
      prevPosRef.current.z = PLAYER_SPAWN.z;
      accumRef.current = 0;
      inputManager.clearHeld();
      cargoSim.syncRun(null);
      sound.updateWind(0, false, false, false);
    } else if (
      phase === 'playing' &&
      prevPhaseRef.current === 'title' &&
      useGameStore.getState().activeZone === 'neighbourhood'
    ) {
      // Turn courier to face down the open street toward crossroads & water tower
      s.yaw = PLAYER_SPAWN.yaw;
      runtimeState.cameraYaw = PLAYER_SPAWN.yaw - Math.PI;
    }
    prevPhaseRef.current = phase;
  }, [phase, cargoSim]);

  useFrame((_state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const store = useGameStore.getState();

    // Update FPS & renderer debug counters (~4 Hz)
    fpsAccumRef.current.frames += 1;
    fpsAccumRef.current.time += rawDt;
    if (fpsAccumRef.current.time >= 0.25) {
      runtimeState.debugStats.fps = Math.round(
        fpsAccumRef.current.frames / fpsAccumRef.current.time,
      );
      runtimeState.debugStats.drawCalls = gl.info.render.calls;
      runtimeState.debugStats.triangles = gl.info.render.triangles;
      fpsAccumRef.current.frames = 0;
      fpsAccumRef.current.time = 0;
    }

    const input = inputManager.consumeFrame();
    const s = locoStateRef.current;
    const isModalOpen = store.orderAppOpen || store.packingOpen;

    // Apply camera orbit deltas while playing, or smoothly spin courier 360° on title screen
    if (store.phase === 'title') {
      if (Math.abs(input.orbitDeltaX) > 0.001) {
        s.yaw += input.orbitDeltaX * 0.0085;
      }
    } else if (store.phase === 'playing' && !isModalOpen) {
      if (Math.abs(input.orbitDeltaX) > 0.001 || Math.abs(input.orbitDeltaY) > 0.001) {
        runtimeState.cameraYaw -= input.orbitDeltaX * 0.0055;
        runtimeState.cameraPitch = THREE.MathUtils.clamp(
          runtimeState.cameraPitch + input.orbitDeltaY * 0.0045,
          0.1,
          0.82,
        );
        runtimeState.manualOrbitCooldown = 1.8;
      }
    }

    const locomotion = getLocomotionMode(store.locomotionId);
    let frameJumped = false;
    let frameLanded = false;
    let frameLandSpeed = 0;

    // Sync cargo simulator pool with active run (no-op unless run or delivered count changed)
    cargoSim.syncRun(store.activeRun);

    if (store.phase === 'playing' && !isModalOpen) {
      impactCooldownRef.current = Math.max(0, impactCooldownRef.current - dt);
      thermalSoundCooldownRef.current = Math.max(0, thermalSoundCooldownRef.current - dt);
      accumRef.current += dt;

      let steps = 0;
      while (accumRef.current >= FIXED_DT && steps < 4) {
        prevPosRef.current.x = s.x;
        prevPosRef.current.y = s.y;
        prevPosRef.current.z = s.z;

        // 1. Evaluate active cargo tag effects through shared zero-allocation interface
        const cargoEffect = cargoSim.update(
          FIXED_DT,
          s.speed,
          s.vx,
          s.vy,
          s.vz,
          s.yaw,
          s.turningRate,
          s.grounded,
          s.justJumped,
        );

        // 2. Step movement controller with cargo effects injected uniformly
        locomotion.update(FIXED_DT, input, {
          cameraYaw: runtimeState.cameraYaw,
          state: s,
          cargoEffect,
        });

        // Clear one-shot edge after first fixed sub-step
        input.jumpPressed = false;

        // 3. Dispatch cargo audio, scarf warning flash, camera trauma & continuous loss
        if (cargoEffect.scarfInstability > runtimeState.scarfInstabilityFlash) {
          runtimeState.scarfInstabilityFlash = cargoEffect.scarfInstability;
        }
        if (cargoEffect.cameraTrauma > 0) {
          runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + cargoEffect.cameraTrauma);
        }
        if (cargoEffect.soundEvent) {
          sound.play(cargoEffect.soundEvent);
        }
        if (cargoEffect.warningText) {
          store.showWarning(cargoEffect.warningText);
        }
        if (cargoEffect.integrityLoss > 0) {
          store.applyContinuousLoss(cargoEffect.integrityLoss);
        }

        if (s.justJumped) {
          frameJumped = true;
          sound.play('jump');
          dust.emit(s.x, s.y, s.z, 4, 0.85, 0.6);
        }
        if (s.justLanded) {
          frameLanded = true;
          frameLandSpeed = Math.max(frameLandSpeed, s.landImpactSpeed);
          sound.play('land');
          dust.emit(s.x, s.y, s.z, 6, 1.1, 0.75);

          if (store.activeRun && impactCooldownRef.current <= 0) {
            const baseDmg = computeImpactDamage('fall', s.landImpactSpeed);
            const tagDmg = cargoSim.evaluateImpact('fall', s.landImpactSpeed, baseDmg);
            if (tagDmg > 0) {
              store.damageActiveParcels(tagDmg, true);
              impactCooldownRef.current = TUNING.impactCooldown;
            }
          }
        }
        if (s.wallSlamImpactSpeed > 0) {
          if (store.activeRun && impactCooldownRef.current <= 0) {
            const baseDmg = computeImpactDamage('wall', s.wallSlamImpactSpeed);
            const tagDmg = cargoSim.evaluateImpact('wall', s.wallSlamImpactSpeed, baseDmg);
            if (tagDmg > 0) {
              store.damageActiveParcels(tagDmg, true);
              impactCooldownRef.current = TUNING.impactCooldown;
              dust.emit(s.x, s.y + 0.8, s.z, 5, 1.2, 0.7);
            }
          }
        }
        if (s.justUnfoldedWings) {
          sound.play('wing_unfold');
          dust.emit(s.x, s.y + 0.85, s.z, 8, 1.5, 0.75);
          runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.1);
        }
        if (s.justFlapped) {
          sound.play('wing_flap');
          dust.emit(s.x, s.y + 0.6, s.z, 5, 1.25, 0.6);
          runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.08);
        }
        if (s.justFoldedWings) {
          sound.play('wing_fold');
        }
        if (s.justPassedRing) {
          sound.play('ring_chime');
          dust.emit(s.x, s.y + 0.9, s.z, 10, 1.8, 0.9);
          runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.14);
        }
        if (s.inThermal && !wasInThermalRef.current && thermalSoundCooldownRef.current <= 0) {
          sound.play('thermal_whoosh');
          thermalSoundCooldownRef.current = 1.6;
        }
        wasInThermalRef.current = s.inThermal;

        if (s.steppedThisFrame) {
          sound.play('footstep');
          if (s.running) {
            dust.emit(s.x, s.y, s.z, 2, 0.6, 0.45);
          }
        }

        accumRef.current -= FIXED_DT;
        steps += 1;
      }

      const liveEffect = cargoSim.effect;
      runtimeState.cargoNeedsHandle = liveEffect.needsHandle;
      runtimeState.cargoHandleAction = liveEffect.handleAction;
      runtimeState.cargoInstability = liveEffect.maxInstability;

      // Consume explicit handle request from HUD/touch button
      if (runtimeState.cargoHandleRequested) {
        runtimeState.cargoHandleRequested = false;
        if (cargoSim.handleCargo()) {
          if (cargoSim.effect.soundEvent) sound.play(cargoSim.effect.soundEvent);
          runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.1);
          dust.emit(s.x, s.y + 1.0, s.z, 5, 0.9, 0.55);
          store.showWarning(VI.warnings.parcelIntact);
        }
      }

      // Contextual proximity prompts: Deliver > Calm restless cargo > Open depot orders
      const activeRun = store.activeRun;
      if (!activeRun) {
        if (store.activeZone === 'neighbourhood') {
          const distDepot = Math.hypot(s.x - DEPOT_POINT.x, s.z - DEPOT_POINT.z);
          if (distDepot <= DEPOT_POINT.pickupRadius + 0.8) {
            store.setPrompt({
              type: 'orders',
              label: VI.buttons.orders,
              hint: VI.hud.orderAppTitle,
            });
            if (input.interactPressed) {
              store.openOrderApp();
            }
          } else {
            store.setPrompt(null);
          }
        } else {
          store.setPrompt(null);
        }
      } else {
        // Check if within delivery radius of any undelivered stop
        let deliverableOrderId: string | null = null;
        let bestDist = Infinity;
        for (let i = 0; i < activeRun.parcels.length; i++) {
          const p = activeRun.parcels[i];
          if (p.delivered) continue;
          if (p.order.destinationId === 'sky_pad') {
            const dXZ = Math.hypot(s.x - FLIGHT_LANDING_PAD.x, s.z - FLIGHT_LANDING_PAD.z);
            const dDoor = Math.hypot(s.x - FLIGHT_LANDING_PAD.doorX, s.z - FLIGHT_LANDING_PAD.doorZ);
            const dY = Math.abs(s.y - FLIGHT_LANDING_PAD.y);
            if ((dXZ <= FLIGHT_LANDING_PAD.deliverRadius + 2.8 || dDoor <= 6.2) && dY <= 3.2 && s.grounded) {
              bestDist = Math.min(dXZ, dDoor);
              deliverableOrderId = p.order.id;
            }
          } else {
            const dest = DESTINATIONS[p.order.destinationId];
            const d = Math.hypot(s.x - dest.x, s.z - dest.z);
            if (d <= TUNING.interactRadius && d < bestDist) {
              bestDist = d;
              deliverableOrderId = p.order.id;
            }
          }
        }

        if (deliverableOrderId) {
          store.setPrompt({
            type: 'deliver',
            label: VI.buttons.deliver,
            hint: VI.hud.deliverHint,
            orderId: deliverableOrderId,
          });
          if (input.interactPressed) {
            store.deliverStop(deliverableOrderId);
            dust.emit(s.x, s.y + 0.9, s.z, 10, 1.5, 0.8);
          }
        } else if (liveEffect.needsHandle) {
          const actionLabel =
            liveEffect.handleAction === 'vent' ? VI.buttons.vent : VI.buttons.patBox;
          store.setPrompt({
            type: 'handle',
            label: actionLabel,
            hint: VI.hud.handleHint,
            handleAction: liveEffect.handleAction,
          });
          if (input.interactPressed) {
            if (cargoSim.handleCargo()) {
              if (cargoSim.effect.soundEvent) sound.play(cargoSim.effect.soundEvent);
              runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.1);
              dust.emit(s.x, s.y + 1.0, s.z, 5, 0.9, 0.55);
              store.showWarning(VI.warnings.parcelIntact);
            }
          }
        } else {
          store.setPrompt(null);
        }
      }
    }

    // Interpolated render transform between previous & current physics step
    const alpha = store.phase === 'playing' && !isModalOpen ? accumRef.current / FIXED_DT : 1;
    const rx = prevPosRef.current.x + (s.x - prevPosRef.current.x) * alpha;
    const ry = prevPosRef.current.y + (s.y - prevPosRef.current.y) * alpha;
    const rz = prevPosRef.current.z + (s.z - prevPosRef.current.z) * alpha;

    // Publish interpolated transform & flight telemetry for CameraRig, SkyAndLights, and Minimap
    runtimeState.playerX = rx;
    runtimeState.playerY = ry;
    runtimeState.playerZ = rz;
    runtimeState.playerYaw = s.yaw;
    runtimeState.playerVx = s.vx;
    runtimeState.playerVy = s.vy;
    runtimeState.playerVz = s.vz;
    runtimeState.playerSpeed = s.speed;
    runtimeState.grounded = s.grounded;
    runtimeState.isFlying = s.isFlying;
    runtimeState.flightPitch = s.flightPitch;
    runtimeState.diveBlend = s.diveBlend;
    runtimeState.skimFactor = s.skimFactor;
    runtimeState.scarfEnergy = s.scarfEnergy;
    runtimeState.wingDeploy = s.wingDeploy;

    // Continuous speed-reactive wind synth for flight feel
    const windActive = store.phase === 'playing' && !isModalOpen && (s.isFlying || store.activeZone === 'flight_test');
    const windSpeedNorm = s.isFlying
      ? THREE.MathUtils.clamp(
          (s.speed - TUNING.flightMinSpeed * 0.4) /
            Math.max(1, TUNING.flightMaxDiveSpeed - TUNING.flightMinSpeed * 0.4),
          0.14,
          1,
        )
      : THREE.MathUtils.clamp(s.speed / 14, 0, 0.22);
    sound.updateWind(windSpeedNorm, s.inThermal, s.diveBlend > 0.35, windActive);

    // Decay diegetic scarf instability glow smoothly
    if (runtimeState.scarfInstabilityFlash > 0) {
      runtimeState.scarfInstabilityFlash = Math.max(0, runtimeState.scarfInstabilityFlash - dt * 1.15);
    }

    // Update courier rig visuals with zero-alloc cargo & flight feedback
    const snap = motionSnapshotRef.current;
    snap.x = rx;
    snap.y = ry;
    snap.z = rz;
    snap.yaw = s.yaw;
    snap.speed = store.phase === 'playing' ? s.speed : 0;
    snap.vy = s.vy;
    snap.grounded = s.grounded;
    snap.running = s.running;
    snap.turningRate = s.turningRate;
    snap.justJumped = frameJumped;
    snap.justLanded = frameLanded;
    snap.landImpactSpeed = frameLandSpeed;
    snap.stopSettle = s.stopSettle;
    snap.cargoShake = store.activeRun ? cargoSim.effect.boxShake : 0;
    snap.cargoTiltZ = store.activeRun ? cargoSim.effect.boxTiltZ : 0;
    snap.cargoLiftY = store.activeRun ? cargoSim.effect.boxLiftY : 0;
    snap.cargoTiltBias = store.activeRun ? cargoSim.effect.tiltBias : 0;
    snap.isFlying = s.isFlying;
    snap.wingDeploy = s.wingDeploy;
    snap.diveBlend = s.diveBlend;
    snap.flapPulse = s.flapPulse;
    snap.flareBlend = s.flareBlend;
    snap.flightPitch = s.flightPitch;
    snap.flightRoll = s.flightRoll;
    snap.scarfEnergy = s.scarfEnergy;

    courierRig.update(dt, snap);
    courierRig.group.updateMatrixWorld(true);

    // Update physical Verlet scarf ribbon (diegetic energy length + brightness + instability flash)
    courierRig.getScarfAnchor(_scarfAnchorPos, _scarfBackDir);
    scarf.update(
      dt,
      _scarfAnchorPos,
      _scarfBackDir,
      ry,
      runtimeState.scarfInstabilityFlash,
      !s.grounded,
      s.scarfEnergy,
      s.speed,
    );

    // Update pooled dust particles
    dust.update(dt);
  });

  return null;
}

export function GameScene() {
  const isSoftwareGl = useMemo(() => detectSoftwareGl(), []);
  const effectiveQuality = useGameStore((s) => s.effectiveQuality);
  const stepAutoQuality = useGameStore((s) => s.stepAutoQuality);
  const activeZone = useGameStore((s) => s.activeZone);

  const maxTierDpr =
    effectiveQuality === 'low' ? 1.0 : effectiveQuality === 'medium' ? 1.25 : 1.5;
  const nativeCap = Math.min(window.devicePixelRatio || 1, maxTierDpr);
  const [dpr, setDpr] = useState(() => (isSoftwareGl ? 1 : nativeCap));

  useEffect(() => {
    if (!isSoftwareGl) {
      setDpr(nativeCap);
    }
  }, [isSoftwareGl, nativeCap]);

  const enablePost = !isSoftwareGl && effectiveQuality === 'high';

  return (
    <div className="fixed inset-0 w-full h-[100dvh]" data-testid="game-viewport">
      <Canvas
        shadows={!isSoftwareGl && effectiveQuality !== 'low'}
        dpr={dpr}
        frameloop={isSoftwareGl ? 'demand' : 'always'}
        camera={{ fov: TUNING.cameraBaseFov, near: 0.15, far: 160, position: [-2.7, 2.3, 12] }}
        gl={{
          antialias: !isSoftwareGl && !enablePost,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: TUNING.toneMappingExposure,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
        onCreated={({ gl }) => {
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
        }}
      >
        {!isSoftwareGl && (
          <PerformanceMonitor
            onDecline={() => {
              stepAutoQuality('down');
              setDpr((d) => Math.max(0.85, Number((d - 0.2).toFixed(2))));
            }}
            onIncline={() => {
              stepAutoQuality('up');
              setDpr((d) => Math.min(nativeCap, Number((d + 0.15).toFixed(2))));
            }}
          />
        )}
        {isSoftwareGl && <SoftwareGlPacer />}
        <ShaderPrecompiler isSoftwareGl={isSoftwareGl} />
        {activeZone === 'flight_test' ? (
          <FlightTestZone />
        ) : (
          <>
            <Neighbourhood />
            <AmbientLife />
          </>
        )}
        <SimulationController />
        <SkyAndLights isSoftwareGl={isSoftwareGl} />
        <CameraRig />
        {enablePost && <PostEffects />}
      </Canvas>
    </div>
  );
}
