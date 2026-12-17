import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import { sound } from '../audio/sound';
import { CargoSimulator } from '../cargo';
import { RoadsideIncidentController } from '../cargo/incidents';
import { CourierRigHost } from '../character/CourierRigHost';
import type { CharacterMotionSnapshot, CharacterRig } from '../character/types';
import { createVanRig, type VanRigPose } from '../character/VanRig';
import { BicycleRig, MotorbikeRig, type VehicleVisualState } from '../character/VehicleRigs';
import { TUNING } from '../config/tuning';
import { VI } from '../content/vi';
import { CameraRig } from '../fx/CameraRig';
import { DustParticles } from '../fx/DustParticles';
import { MechJetFX } from '../fx/MechJetFX';
import { PostEffects } from '../fx/PostEffects';
import { ScarfRibbon } from '../fx/ScarfRibbon';
import { SkateTrail } from '../fx/SkateTrail';
import { getLocomotionMode } from '../locomotion';
import type { LocomotionState } from '../locomotion/types';
import { findSafeDismountSpot, moveAndSlideHorizontal, sampleGroundHeight } from '../world/collision';
import { FLIGHT_LANDING_PAD, FLIGHT_SPAWN } from '../world/flightZoneData';
import { FlightTestZone } from '../world/FlightTestZone';
import { sampleMountainTopHeight } from '../world/mountainZoneData';
import { DEPOT_POINT, DESTINATIONS, PLAYER_SPAWN } from '../world/neighbourhoodData';
import { sampleElevatedTopHeight } from '../world/skateZoneData';
import { SkyAndLights } from '../world/SkyAndLights';
import { WorldZoneManager } from '../world/WorldZoneManager';
import { inputManager } from './input';
import { computeImpactDamage, dampAngle, dampScalar, getUpgradeBonuses, wrapAnglePi } from './rules';
import { runtimeState, useGameStore } from './store';
import type { ActiveParcel, LocomotionId, UpgradeBonusSummary, UpgradeId, VehicleKind } from './types';

const FIXED_DT = 1 / 60;
const MOUNT_DURATION = 0.32;
const MOUNT_RADIUS = 2.85;

// Scratch vectors & reusable visual state snapshots (zero allocation inside useFrame)
const _scarfAnchorPos = new THREE.Vector3();
const _scarfBackDir = new THREE.Vector3();
const _mechLeftNozzle = new THREE.Vector3();
const _mechRightNozzle = new THREE.Vector3();
const _mechBackDir = new THREE.Vector3();

const _bikeVisualState: VehicleVisualState = {
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  lean: 0,
  steerAngle: 0,
  wheelSpin: 0,
  pedalPhase: 0,
  boxSway: 0,
  cargoShake: 0,
  cargoLiftY: 0,
  braking: false,
  parcelCount: 0,
  mounted: false,
};

const _motoVisualState: VehicleVisualState = {
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  lean: 0,
  steerAngle: 0,
  wheelSpin: 0,
  pedalPhase: 0,
  boxSway: 0,
  cargoShake: 0,
  cargoLiftY: 0,
  braking: false,
  parcelCount: 0,
  mounted: false,
};

const EMPTY_PARCELS: ReadonlyArray<ActiveParcel> = [];

const _vanRigPose: VanRigPose = {
  wheelSpin: 0,
  steerAngle: 0,
  suspY: 0,
  bodyRoll: 0,
  bodyPitch: 0,
  flipRoll: 0,
  rearLift: 0,
  wheelFL: 0,
  wheelFR: 0,
  wheelRL: 0,
  wheelRR: 0,
  doorsOpenAmount: 0,
  latchLocked: true,
  incidentType: null,
  crateShake: 0,
  steamIntensity: 0,
  crateHoverY: 0,
  strapTension: 1,
  actionPulse: 0,
  time: 0,
  hasCargo: false,
};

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
      const sync =
        typeof ctx.fenceSync === 'function' ? ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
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

interface MountTransitionState {
  active: boolean;
  direction: 'mount' | 'dismount';
  kind: VehicleKind;
  elapsed: number;
  duration: number;
  fromX: number;
  fromY: number;
  fromZ: number;
  fromYaw: number;
  toX: number;
  toY: number;
  toZ: number;
  toYaw: number;
}

/**
 * Core simulation orchestrator inside R3F.
 * Enforces strict frame order:
 * 1. Input -> 2. Fixed-timestep cargo + locomotion physics -> 3. Interpolated character/vehicle/scarf/particles -> 4. Prompts/impacts -> 5. Debug stats
 * Camera runs right after in CameraRig.
 */
function SimulationController() {
  const { gl, scene } = useThree();

  const courierRigRef = useRef<CharacterRig | null>(null);
  const bikeRig = useMemo(() => new BicycleRig(), []);
  const motoRig = useMemo(() => new MotorbikeRig(), []);
  const vanRig = useMemo(() => createVanRig(), []);
  const scarf = useMemo(() => new ScarfRibbon(), []);
  const dust = useMemo(() => new DustParticles(), []);
  const skateTrail = useMemo(() => new SkateTrail(), []);
  const mechJetFX = useMemo(() => new MechJetFX(), []);
  const cargoSim = useMemo(() => new CargoSimulator(), []);
  const incidentCtrl = useMemo(() => new RoadsideIncidentController(), []);

  // Physics accumulator & previous/current state for micro-stutter-free interpolation
  const accumRef = useRef(0);
  const impactCooldownRef = useRef(0);
  const thermalSoundCooldownRef = useRef(0);
  const gravSparkCooldownRef = useRef(0);
  const mechWindWarnCooldownRef = useRef(0);
  const wasInThermalRef = useRef(false);
  const prevLocomotionIdRef = useRef<LocomotionId>(useGameStore.getState().locomotionId);
  const lastHandledTransitionSeqRef = useRef(runtimeState.vehicleTransitionReq.seq);
  const lastHandledGravWarpSeqRef = useRef(runtimeState.gravWarpReq.seq);
  const lastHandledDoorsToggleSeqRef = useRef(runtimeState.vanDoorsToggleReq);
  const lastHandledIncidentActionSeqRef = useRef(runtimeState.vanIncidentActionReq);
  const lastHandledDebugIncidentSeqRef = useRef(runtimeState.vanDebugTriggerIncidentReq);
  const vanDoorsTargetRef = useRef(0);
  const vanActionPulseRef = useRef(0);
  const vanVisualTimeRef = useRef(0);
  const vanLatestCrateShakeRef = useRef(0);
  const vanLatestSteamRef = useRef(0);
  const vanLatestHoverRef = useRef(0);
  const vanLatestStrapRef = useRef(1);
  const fpsAccumRef = useRef({ frames: 0, time: 0 });
  const titleTurnBlendRef = useRef(false);
  const prevPosRef = useRef({ x: PLAYER_SPAWN.x, y: PLAYER_SPAWN.y, z: PLAYER_SPAWN.z });
  const prevUpgradesRef = useRef<ReadonlyArray<UpgradeId>>(useGameStore.getState().purchasedUpgrades);
  const prevUnlockedTiersRef = useRef<ReadonlyArray<LocomotionId>>(
    useGameStore.getState().unlockedTiers,
  );
  const upgradeBonusesRef = useRef<UpgradeBonusSummary>(
    getUpgradeBonuses(
      useGameStore.getState().purchasedUpgrades,
      useGameStore.getState().unlockedTiers,
    ),
  );

  const mountTransRef = useRef<MountTransitionState>({
    active: false,
    direction: 'mount',
    kind: 'bike',
    elapsed: 0,
    duration: MOUNT_DURATION,
    fromX: 0,
    fromY: 0,
    fromZ: 0,
    fromYaw: 0,
    toX: 0,
    toY: 0,
    toZ: 0,
    toYaw: 0,
  });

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
    vehicleLean: 0,
    vehiclePitch: 0,
    steerAngle: 0,
    wheelSpin: 0,
    pedalPhase: 0,
    pedalCadence: 0,
    engineRpm: 0,
    engineGear: 1,
    boxSway: 0,
    braking: false,
    justShiftedGear: false,
    justCrashed: false,
    pedalTicked: false,
    freewheelTicked: false,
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
    vehicleMode: 'none',
    mountBlend: 0,
    pedalPhase: 0,
    steerAngle: 0,
    vehicleLean: 0,
    vehiclePitch: 0,
  });

  // Mount parked/active vehicles, scarf, and dust particles once & dispose cleanly
  useEffect(() => {
    scene.add(bikeRig.group);
    scene.add(motoRig.group);
    scene.add(vanRig.root);
    scene.add(scarf.mesh);
    scene.add(dust.mesh);
    scene.add(skateTrail.group);
    scene.add(mechJetFX.group);

    _scarfAnchorPos.set(PLAYER_SPAWN.x, PLAYER_SPAWN.y + 1.12, PLAYER_SPAWN.z - 0.14);
    _scarfBackDir.set(-0.24, -0.14, -0.96).normalize();
    scarf.reset(_scarfAnchorPos, _scarfBackDir);

    const locomotion = getLocomotionMode(useGameStore.getState().locomotionId);
    locomotion.enter(locoStateRef.current);

    return () => {
      sound.updateWind(0, false, false, false);
      sound.updateEngine(0, 1, false);
      sound.updateGravHum(0, false, false, false);
      sound.updateMechJet(0, 0, false, false);
      scene.remove(bikeRig.group);
      scene.remove(motoRig.group);
      scene.remove(vanRig.root);
      scene.remove(scarf.mesh);
      scene.remove(dust.mesh);
      scene.remove(skateTrail.group);
      scene.remove(mechJetFX.group);
      bikeRig.dispose();
      motoRig.dispose();
      vanRig.dispose();
      scarf.dispose();
      dust.dispose();
      skateTrail.dispose();
      mechJetFX.dispose();
    };
  }, [scene, bikeRig, motoRig, vanRig, scarf, dust, skateTrail, mechJetFX]);

  // Sync carried parcel count & gender appearance cleanly without remounting simulation
  // Parcels move from courier onto bike rack / motorbike delivery box when mounted!
  const remainingParcelCount = useGameStore((s) =>
    s.activeRun ? s.activeRun.parcels.filter((p) => !p.delivered).length : 0,
  );
  const mountedVehicle = useGameStore((s) => s.mountedVehicle);
  const gender = useGameStore((s) => s.gender);

  const handleRigReady = useCallback(
    (rig: CharacterRig) => {
      const s = locoStateRef.current;
      rig.group.position.set(s.x, s.y, s.z);
      rig.group.rotation.set(0, s.yaw, 0);
      rig.group.updateMatrixWorld(true);
      rig.getScarfAnchor(_scarfAnchorPos, _scarfBackDir);
      scarf.reset(_scarfAnchorPos, _scarfBackDir);
    },
    [scarf],
  );

  const prevGenderRef = useRef(gender);
  useEffect(() => {
    if (prevGenderRef.current !== gender) {
      prevGenderRef.current = gender;
      if (useGameStore.getState().phase === 'title') {
        dust.emit(PLAYER_SPAWN.x, PLAYER_SPAWN.y + 0.12, PLAYER_SPAWN.z, 5, 1.35, 0.35);
      }
    }
  }, [dust, gender]);

  // Sync zone / flight reset transitions cleanly (ONLY teleports to spawn on activeZone or flightResetSeq!)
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
    const store = useGameStore.getState();
    const prevMode = getLocomotionMode(prevLocomotionIdRef.current);
    const nextMode = getLocomotionMode(store.locomotionId);
    if (prevLocomotionIdRef.current !== store.locomotionId) {
      prevMode.exit(s);
      prevLocomotionIdRef.current = store.locomotionId;
    }
    nextMode.enter(s);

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
    mountTransRef.current.active = false;
    accumRef.current = 0;
    wasInThermalRef.current = false;
    inputManager.clearHeld();
    cargoSim.syncRun(store.activeRun);
    incidentCtrl.reset();
    vanDoorsTargetRef.current = 0;
    runtimeState.vanDoorsOpenAmount = 0;
    runtimeState.vanRearCamActive = false;

    runtimeState.cameraYaw = spawn.yaw - Math.PI;
    runtimeState.cameraPitch = activeZone === 'flight_test' ? 0.24 : 0.28;
    runtimeState.manualOrbitCooldown = 0;
    sound.updateWind(0, false, false, false);
    sound.updateEngine(0, 1, false);
    sound.updateGravHum(0, false, false, false);
    sound.updateMechJet(0, 0, false, false);
    skateTrail.reset();
    mechJetFX.reset();

    const rig = courierRigRef.current;
    scarf.mesh.visible = true;
    if (rig) {
      rig.group.visible = true;
      rig.group.position.set(spawn.x, spawn.y, spawn.z);
      rig.group.rotation.set(0, s.yaw, 0);
      rig.group.updateMatrixWorld(true);
      rig.getScarfAnchor(_scarfAnchorPos, _scarfBackDir);
      scarf.reset(_scarfAnchorPos, _scarfBackDir);
    }
  }, [activeZone, flightResetSeq, scarf, skateTrail, mechJetFX, cargoSim, incidentCtrl]);

  // In-place locomotion mode handoff (foot <-> bike <-> moto) without teleporting to spawn
  useEffect(() => {
    if (prevLocomotionIdRef.current === locomotionId) return;
    const s = locoStateRef.current;
    const prevMode = getLocomotionMode(prevLocomotionIdRef.current);
    const nextMode = getLocomotionMode(locomotionId);
    prevMode.exit(s);
    prevLocomotionIdRef.current = locomotionId;
    nextMode.enter(s);
  }, [locomotionId]);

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
      mountTransRef.current.active = false;
      accumRef.current = 0;
      inputManager.clearHeld();
      cargoSim.syncRun(null);
      incidentCtrl.reset();
      vanDoorsTargetRef.current = 0;
      runtimeState.vanDoorsOpenAmount = 0;
      runtimeState.vanRearCamActive = false;
      if (courierRigRef.current) courierRigRef.current.group.visible = true;
      scarf.mesh.visible = true;
      sound.updateWind(0, false, false, false);
      sound.updateEngine(0, 1, false);
      sound.updateGravHum(0, false, false, false);
      sound.updateMechJet(0, 0, false, false);
      skateTrail.reset();
      mechJetFX.reset();
    } else if (
      phase === 'playing' &&
      prevPhaseRef.current === 'title' &&
      useGameStore.getState().activeZone === 'neighbourhood'
    ) {
      // Smoothly turn courier to face down the open street instead of an abrupt 180° snap
      titleTurnBlendRef.current = true;
      runtimeState.cameraYaw = PLAYER_SPAWN.yaw - Math.PI;
      runtimeState.cameraPitch = TUNING.cameraPitchDefault;
      runtimeState.manualOrbitCooldown = 0;
    }
    prevPhaseRef.current = phase;
  }, [phase, cargoSim, incidentCtrl, scarf, skateTrail, mechJetFX]);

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
    const isModalOpen =
      store.orderAppOpen || store.packingOpen || store.upgradeOpen || store.mapOpen;

    if (
      prevUpgradesRef.current !== store.purchasedUpgrades ||
      prevUnlockedTiersRef.current !== store.unlockedTiers
    ) {
      prevUpgradesRef.current = store.purchasedUpgrades;
      prevUnlockedTiersRef.current = store.unlockedTiers;
      upgradeBonusesRef.current = getUpgradeBonuses(
        store.purchasedUpgrades,
        store.unlockedTiers,
      );
    }
    const bonuses = upgradeBonusesRef.current;

    // Handle queued ?debug rooftop warp cleanly without resetting the entire scene
    if (runtimeState.gravWarpReq.seq !== lastHandledGravWarpSeqRef.current) {
      lastHandledGravWarpSeqRef.current = runtimeState.gravWarpReq.seq;
      const req = runtimeState.gravWarpReq;
      s.x = req.x;
      s.y = req.y;
      s.z = req.z;
      s.yaw = req.yaw;
      s.vx = 0;
      s.vy = 0;
      s.vz = 0;
      s.speed = 0;
      s.grounded = true;
      s.isFlying = false;
      s.gravOnRail = false;
      s.gravWallRideSide = 0;
      s.mechHeat = 0;
      s.mechOverheated = false;
      s.mechBurstActive = false;
      s.mechBurstPulse = 0;
      s.mechThrustLevel = 0;
      prevPosRef.current.x = req.x;
      prevPosRef.current.y = req.y;
      prevPosRef.current.z = req.z;
      mountTransRef.current.active = false;
      accumRef.current = 0;
      runtimeState.cameraYaw = req.yaw - Math.PI;
      runtimeState.cameraPitch = 0.25;
      runtimeState.manualOrbitCooldown = 0;
      skateTrail.reset();
      mechJetFX.reset();
      scarf.mesh.visible = true;
      const rigWarp = courierRigRef.current;
      if (rigWarp) {
        rigWarp.group.visible = true;
        rigWarp.group.position.set(req.x, req.y, req.z);
        rigWarp.group.rotation.set(0, req.yaw, 0);
        rigWarp.group.updateMatrixWorld(true);
        rigWarp.getScarfAnchor(_scarfAnchorPos, _scarfBackDir);
        scarf.reset(_scarfAnchorPos, _scarfBackDir);
      }
    }

    // Handle queued smooth mount/dismount transition request (no teleport!)
    if (runtimeState.vehicleTransitionReq.seq !== lastHandledTransitionSeqRef.current) {
      lastHandledTransitionSeqRef.current = runtimeState.vehicleTransitionReq.seq;
      const req = runtimeState.vehicleTransitionReq;
      const mt = mountTransRef.current;

      if (req.type === 'mount') {
        const parked = runtimeState.vehicles[req.kind];
        const vehGroundY = sampleGroundHeight(parked.x, parked.z, parked.y + 0.5, 0.8);
        parked.y = vehGroundY;

        if (req.kind === 'van') {
          vanDoorsTargetRef.current = 0;
          runtimeState.vanRearCamActive = false;
        }

        mt.active = true;
        mt.direction = 'mount';
        mt.kind = req.kind;
        mt.elapsed = 0;
        mt.duration = MOUNT_DURATION;
        mt.fromX = s.x;
        mt.fromY = s.y;
        mt.fromZ = s.z;
        mt.fromYaw = s.yaw;
        mt.toX = parked.x;
        mt.toY = vehGroundY;
        mt.toZ = parked.z;
        mt.toYaw = parked.yaw;

        // Place locomotion state onto vehicle spot with zero initial velocity until hop completes
        s.x = parked.x;
        s.y = vehGroundY;
        s.z = parked.z;
        s.yaw = parked.yaw;
        s.vx = 0;
        s.vy = 0;
        s.vz = 0;
        s.speed = 0;
        s.grounded = true;
        prevPosRef.current.x = s.x;
        prevPosRef.current.y = s.y;
        prevPosRef.current.z = s.z;

        sound.play(req.kind === 'van' ? 'van_door' : 'vehicle_mount');
        dust.emit(parked.x, vehGroundY + 0.08, parked.z, 5, 0.9, 0.45);
      } else {
        // Save parked vehicle cleanly on ground at current spot
        const vehGroundY = sampleGroundHeight(s.x, s.z, s.y + 0.5, 0.8);
        const parked = runtimeState.vehicles[req.kind];
        parked.x = s.x;
        parked.y = vehGroundY;
        parked.z = s.z;
        parked.yaw = s.yaw;

        // Find guaranteed collision-free, grounded dismount spot beside vehicle (wider clearance for van!)
        const safeSpot = findSafeDismountSpot(
          s.x,
          vehGroundY,
          s.z,
          s.yaw,
          undefined,
          req.kind === 'van' ? 1.65 : 1.18,
        );

        mt.active = true;
        mt.direction = 'dismount';
        mt.kind = req.kind;
        mt.elapsed = 0;
        mt.duration = MOUNT_DURATION;
        mt.fromX = s.x;
        mt.fromY = vehGroundY;
        mt.fromZ = s.z;
        mt.fromYaw = s.yaw;
        mt.toX = safeSpot.x;
        mt.toY = safeSpot.y;
        mt.toZ = safeSpot.z;
        mt.toYaw = s.yaw;

        s.x = safeSpot.x;
        s.y = safeSpot.y;
        s.z = safeSpot.z;
        s.vx = 0;
        s.vy = 0;
        s.vz = 0;
        s.speed = 0;
        s.grounded = true;
        prevPosRef.current.x = s.x;
        prevPosRef.current.y = s.y;
        prevPosRef.current.z = s.z;

        sound.play(req.kind === 'van' ? 'van_door' : 'vehicle_dismount');
        dust.emit(safeSpot.x, safeSpot.y + 0.08, safeSpot.z, 5, 0.85, 0.45);
      }
    }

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

    // Advance smooth mount/dismount hop animation
    const mt = mountTransRef.current;
    if (mt.active) {
      mt.elapsed += dt;
      if (mt.elapsed >= mt.duration) {
        mt.active = false;
        mt.elapsed = mt.duration;
      }
    }

    if (store.phase === 'playing' && !isModalOpen) {
      // Smoothly ease courier yaw out of the 3/4 title showcase pose until player steers or turn finishes
      if (titleTurnBlendRef.current) {
        if (Math.hypot(input.moveX, input.moveY) > 0.1 || mt.active) {
          titleTurnBlendRef.current = false;
        } else {
          s.yaw = dampAngle(s.yaw, PLAYER_SPAWN.yaw, 9.5, dt);
          if (Math.abs(wrapAnglePi(PLAYER_SPAWN.yaw - s.yaw)) < 0.015) {
            s.yaw = PLAYER_SPAWN.yaw;
            titleTurnBlendRef.current = false;
          }
        }
      }

      impactCooldownRef.current = Math.max(0, impactCooldownRef.current - dt);
      thermalSoundCooldownRef.current = Math.max(0, thermalSoundCooldownRef.current - dt);
      mechWindWarnCooldownRef.current = Math.max(0, mechWindWarnCooldownRef.current - dt);
      vanActionPulseRef.current = Math.max(0, vanActionPulseRef.current - dt * 3.8);

      const vanUnlocked = store.unlockedTiers.includes('tier_3_van');
      const isRidingNow = store.mountedVehicle !== null;

      // Consume ?debug "Gây sự cố" request immediately so testing roadside incidents takes 1 click
      if (runtimeState.vanDebugTriggerIncidentReq !== lastHandledDebugIncidentSeqRef.current) {
        lastHandledDebugIncidentSeqRef.current = runtimeState.vanDebugTriggerIncidentReq;
        const activeParcels = store.activeRun ? store.activeRun.parcels : EMPTY_PARCELS;
        const picked = incidentCtrl.pickIncidentForParcels(activeParcels);
        const trigSound = incidentCtrl.triggerIncident(picked ?? undefined);
        sound.play(trigSound);
        runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.25);
        runtimeState.scarfInstabilityFlash = 0.85;
        const incType = incidentCtrl.getType();
        if (incType === 'creature_stall') store.showWarning(VI.warnings.vanStalled);
        else if (incType === 'pressure_pull') store.showWarning(VI.warnings.vanPulling);
        else if (incType === 'float_rollback') store.showWarning(VI.warnings.vanRollingBack);
      }

      // Compute proximity to parked van's rear doors for hands-on roadside incident resolution
      const parkedVan = runtimeState.vehicles.van;
      const rearDoorX = parkedVan.x - Math.sin(parkedVan.yaw) * 2.55;
      const rearDoorZ = parkedVan.z - Math.cos(parkedVan.yaw) * 2.55;
      const distVanRear = Math.hypot(s.x - rearDoorX, s.z - rearDoorZ);
      const nearVanRear =
        !isRidingNow &&
        !mt.active &&
        store.activeZone === 'neighbourhood' &&
        vanUnlocked &&
        distVanRear <= 3.1;

      // Consume UI/touch door-toggle or incident-action button taps
      let uiDoorsToggle = false;
      if (runtimeState.vanDoorsToggleReq !== lastHandledDoorsToggleSeqRef.current) {
        lastHandledDoorsToggleSeqRef.current = runtimeState.vanDoorsToggleReq;
        uiDoorsToggle = true;
      }
      let uiIncidentTap = false;
      if (runtimeState.vanIncidentActionReq !== lastHandledIncidentActionSeqRef.current) {
        lastHandledIncidentActionSeqRef.current = runtimeState.vanIncidentActionReq;
        uiIncidentTap = true;
      }

      // If player walks away from open rear doors before finishing, close doors smoothly & restore camera
      if (incidentCtrl.getPhase() === 'doors_open' && (isRidingNow || distVanRear > 4.4)) {
        const closeSnd = incidentCtrl.closeRearDoors();
        sound.play(closeSnd);
        vanDoorsTargetRef.current = 0;
        runtimeState.vanRearCamActive = false;
      }

      // Handle opening rear doors via E or HUD/touch button
      const doorsOpenWanted =
        nearVanRear &&
        incidentCtrl.getPhase() === 'active_driving' &&
        (uiDoorsToggle || input.interactPressed);
      if (doorsOpenWanted) {
        const openSnd = incidentCtrl.openRearDoors();
        sound.play(openSnd);
        vanDoorsTargetRef.current = 1;
        runtimeState.vanRearCamActive = true;
        runtimeState.vanRearCamX = parkedVan.x;
        runtimeState.vanRearCamY = parkedVan.y;
        runtimeState.vanRearCamZ = parkedVan.z;
        runtimeState.vanRearCamYaw = parkedVan.yaw;
        input.interactPressed = false;
      }

      // Keep rear inspection camera synced while resolving incident at open doors
      const atOpenDoors = nearVanRear && incidentCtrl.getPhase() === 'doors_open';
      if (atOpenDoors) {
        vanDoorsTargetRef.current = 1;
        runtimeState.vanRearCamActive = true;
        runtimeState.vanRearCamX = parkedVan.x;
        runtimeState.vanRearCamY = parkedVan.y;
        runtimeState.vanRearCamZ = parkedVan.z;
        runtimeState.vanRearCamYaw = parkedVan.yaw;
      } else if (incidentCtrl.getPhase() !== 'doors_open') {
        runtimeState.vanRearCamActive = false;
      }

      const incidentPressedNow = atOpenDoors && (uiIncidentTap || input.interactPressed);
      const incidentHeldNow = atOpenDoors && inputManager.isInteractHeld();
      if (incidentPressedNow) {
        vanActionPulseRef.current = 1.0;
        runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.08);
        dust.emit(rearDoorX, parkedVan.y + 0.85, rearDoorZ, 4, 0.85, 0.45);
        input.interactPressed = false;
      }

      const incRes = incidentCtrl.step({
        dt,
        drivingVan: store.locomotionId === 'tier_3_van' && !mt.active,
        vanSpeed: s.speed,
        parcels: store.activeRun ? store.activeRun.parcels : EMPTY_PARCELS,
        latchLocked: store.vanLatchLocked,
        hasVanLatchUpgrade: store.purchasedUpgrades.includes('van_latch'),
        interactPressed: incidentPressedNow,
        interactHeld: incidentHeldNow,
      });

      vanLatestCrateShakeRef.current = incRes.crateShake;
      vanLatestSteamRef.current = incRes.steamIntensity;
      vanLatestHoverRef.current = incRes.crateHoverY;
      vanLatestStrapRef.current = incRes.strapTension;

      if (incRes.soundEvent) {
        sound.play(incRes.soundEvent);
      }
      if (incRes.justTriggered) {
        runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.24);
        runtimeState.scarfInstabilityFlash = 0.85;
        if (incRes.snapshot.type === 'creature_stall') store.showWarning(VI.warnings.vanStalled);
        else if (incRes.snapshot.type === 'pressure_pull') store.showWarning(VI.warnings.vanPulling);
        else if (incRes.snapshot.type === 'float_rollback') {
          store.showWarning(VI.warnings.vanRollingBack);
        }
      }
      if (incRes.justResolved) {
        vanDoorsTargetRef.current = 0;
        runtimeState.vanRearCamActive = false;
        runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.12);
        dust.emit(rearDoorX, parkedVan.y + 0.9, rearDoorZ, 8, 1.35, 0.65);
        store.showWarning(VI.warnings.parcelIntact);
      }

      if (!mt.active) {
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

          const devActive = runtimeState.devCheats.active;
          const devFreeFly = devActive && runtimeState.devCheats.freeFly;
          const devInfiniteEnergy = devActive && runtimeState.devCheats.infiniteEnergy;
          const devSuperSpeed = devActive && runtimeState.devCheats.superSpeed;
          const devGodCargo = devActive && runtimeState.devCheats.godCargo;

          if (devFreeFly) {
            // 3D noclip free-fly along camera look direction (WASD + Space up + C/Ctrl down + Shift fast)
            const camYaw = runtimeState.cameraYaw;
            const fwdX = -Math.sin(camYaw);
            const fwdZ = -Math.cos(camYaw);
            const rightX = Math.cos(camYaw);
            const rightZ = -Math.sin(camYaw);
            const climbBtn = (input.jumpHeld ? 1 : 0) - (inputManager.isDescendHeld() ? 1 : 0);
            const pitchLift = -Math.sin(runtimeState.cameraPitch) * input.moveY * 0.55;
            let dx = fwdX * input.moveY + rightX * input.moveX;
            let dy = climbBtn + pitchLift;
            let dz = fwdZ * input.moveY + rightZ * input.moveX;
            const len = Math.hypot(dx, dy, dz);
            const baseFlySpeed = (input.sprint ? 48 : 22) * (devSuperSpeed ? 1.5 : 1);
            if (len > 0.001) {
              dx = (dx / len) * baseFlySpeed;
              dy = (dy / len) * baseFlySpeed;
              dz = (dz / len) * baseFlySpeed;
            } else {
              dx = 0;
              dy = 0;
              dz = 0;
            }
            const blend = 1 - Math.exp(-10 * FIXED_DT);
            s.vx += (dx - s.vx) * blend;
            s.vy += (dy - s.vy) * blend;
            s.vz += (dz - s.vz) * blend;
            s.x += s.vx * FIXED_DT;
            s.y = Math.max(-8, s.y + s.vy * FIXED_DT);
            s.z += s.vz * FIXED_DT;
            s.speed = Math.hypot(s.vx, s.vy, s.vz);
            s.grounded = false;
            s.running = input.sprint;
            s.justJumped = false;
            s.justLanded = false;
            s.wallSlamImpactSpeed = 0;
            s.steppedThisFrame = false;
            s.isFlying =
              store.locomotionId === 'tier_6_bio' || store.locomotionId === 'tier_5_mech';
            if (store.locomotionId === 'tier_6_bio') {
              s.wingDeploy = dampScalar(s.wingDeploy, 1.0, 8, FIXED_DT);
            }
            if (Math.hypot(s.vx, s.vz) > 0.4) {
              const targetYaw = Math.atan2(s.vx, s.vz);
              const diff = wrapAnglePi(targetYaw - s.yaw);
              s.yaw = wrapAnglePi(s.yaw + diff * (1 - Math.exp(-12 * FIXED_DT)));
            }
          } else {
            // 2. Step movement controller with cargo effects, upgrade bonuses & van roadside incidents
            locomotion.update(FIXED_DT, input, {
              cameraYaw: runtimeState.cameraYaw,
              state: s,
              cargoEffect,
              gripBonus: bonuses.gripMultiplier,
              scarfEnergyBonus: bonuses.scarfEnergyMultiplier,
              vanIncident: incRes.forceInput,
              vanLatchLocked: store.vanLatchLocked,
              activeZone: store.activeZone,
              infiniteEnergy: devInfiniteEnergy,
            });

            // Dev Mode Super Speed (~1.75x wall-safe extra stride across every tier)
            if (devSuperSpeed && s.speed > 0.35) {
              const extraX = s.vx * FIXED_DT * 0.78;
              const extraZ = s.vz * FIXED_DT * 0.78;
              if (store.activeZone === 'neighbourhood') {
                const rad = store.mountedVehicle === 'van' ? 1.15 : 0.36;
                const slid = moveAndSlideHorizontal(s.x, s.z, s.x + extraX, s.z + extraZ, s.y, rad);
                s.x = slid.x;
                s.z = slid.z;
                if (s.grounded && !s.isFlying) {
                  const nextGroundY = sampleGroundHeight(s.x, s.z, s.y + 0.65, 0.7);
                  if (nextGroundY <= s.y + 0.65) {
                    s.y = nextGroundY;
                  }
                }
              } else {
                s.x += extraX;
                s.z += extraZ;
              }
            }
          }

          if (devInfiniteEnergy) {
            s.scarfEnergy = 1.0;
            s.mechHeat = 0;
            s.mechOverheated = false;
          }

          // Clear one-shot edge after first fixed sub-step
          input.jumpPressed = false;

          // 3. Dispatch cargo audio, scarf warning flash, camera trauma & continuous loss
          if (cargoEffect.scarfInstability > runtimeState.scarfInstabilityFlash) {
            runtimeState.scarfInstabilityFlash = cargoEffect.scarfInstability;
          }
          if (cargoEffect.cameraTrauma > 0) {
            runtimeState.cameraTrauma = Math.min(
              1,
              runtimeState.cameraTrauma + cargoEffect.cameraTrauma,
            );
          }
          if (cargoEffect.soundEvent) {
            sound.play(cargoEffect.soundEvent);
          }
          if (cargoEffect.warningText) {
            store.showWarning(cargoEffect.warningText);
          }
          if (cargoEffect.integrityLoss > 0 && !devGodCargo) {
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
          if (s.justCrashed) {
            sound.play('bump');
            runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.36);
            dust.emit(s.x, s.y + 0.55, s.z, 8, 1.6, 0.75);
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
          if (s.pedalTicked) {
            sound.play('bike_pedal');
          }
          if (s.freewheelTicked) {
            sound.play('bike_freewheel');
          }
          if (s.justShiftedGear) {
            sound.play(store.locomotionId === 'tier_3_van' ? 'van_shift' : 'moto_shift');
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
          if (s.gravJustKicked) {
            sound.play('grav_kick');
            skateTrail.emitSparks(s.x, s.y, s.z, -s.vx * 0.28, 0.9, -s.vz * 0.28, 4, 2.0);
            runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.055);
          }
          if (s.gravJustRailLocked) {
            sound.play('grav_rail');
            skateTrail.emitSparks(s.x, s.y, s.z, -s.vx * 0.35, 1.4, -s.vz * 0.35, 7, 2.4);
            runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.085);
          }
          if (s.gravJustWallLocked) {
            sound.play('grav_wall');
            skateTrail.emitSparks(s.x, s.y + 0.25, s.z, -s.vx * 0.28, 1.2, -s.vz * 0.28, 6, 2.2);
            runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.075);
          }
          if (s.gravSlopeLanded) {
            sound.play('grav_slope_land');
            skateTrail.emitSparks(s.x, s.y, s.z, s.vx * 0.2, 0.8, s.vz * 0.2, 6, 2.1);
            runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.045);
          }

          // tier_5_mech: heavy turbine thrust bursts, overheat lock, cool-down ready, heavy steps & hydraulic landing
          if (s.mechJustBurst) {
            sound.play('mech_burst');
            runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.28);
          }
          if (s.mechJustOverheated) {
            sound.play('mech_overheat');
            store.showWarning(VI.warnings.thrusterOverheat);
            runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.24);
          }
          if (s.mechJustCooled) {
            sound.play('mech_cool_ready');
          }
          if (s.mechHeavyStep) {
            sound.play('mech_step');
            mechJetFX.emitStompDust(s.x, s.y, s.z, false);
            runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.055);
          }
          if (s.mechHeavyLand) {
            sound.play('mech_land');
            mechJetFX.emitStompDust(s.x, s.y, s.z, true);
            runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.34);
          }
          if ((s.mechWindStrength ?? 0) > 0.42 && mechWindWarnCooldownRef.current <= 0) {
            store.showWarning(VI.warnings.crosswind);
            mechWindWarnCooldownRef.current = 4.6;
          }

          accumRef.current -= FIXED_DT;
          steps += 1;
        }
      } else {
        accumRef.current = 0;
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

      // Contextual proximity prompts:
      // Deliver > Open rear van doors / Handle roadside incident > Calm restless cargo > Dismount > Mount > Open Depot orders
      const activeRun = store.activeRun;
      const isRiding = store.mountedVehicle !== null;

      // 1. Check delivery stop proximity
      let deliverableOrderId: string | null = null;
      if (activeRun) {
        let bestDist = Infinity;
        for (let i = 0; i < activeRun.parcels.length; i++) {
          const p = activeRun.parcels[i];
          if (p.delivered) continue;
          if (p.order.destinationId === 'sky_pad') {
            const dXZ = Math.hypot(s.x - FLIGHT_LANDING_PAD.x, s.z - FLIGHT_LANDING_PAD.z);
            const dDoor = Math.hypot(s.x - FLIGHT_LANDING_PAD.doorX, s.z - FLIGHT_LANDING_PAD.doorZ);
            const dY = Math.abs(s.y - FLIGHT_LANDING_PAD.y);
            if (
              (dXZ <= FLIGHT_LANDING_PAD.deliverRadius + 2.8 || dDoor <= 6.2) &&
              dY <= 3.2 &&
              s.grounded
            ) {
              bestDist = Math.min(dXZ, dDoor);
              deliverableOrderId = p.order.id;
            }
          } else {
            const dest = DESTINATIONS[p.order.destinationId];
            const mountainY = sampleMountainTopHeight(dest.x, dest.z);
            const elevatedY = sampleElevatedTopHeight(dest.x, dest.z);
            const destY = mountainY ?? elevatedY ?? sampleGroundHeight(dest.x, dest.z, 2.0, 2.0);
            const d = Math.hypot(s.x - dest.x, s.z - dest.z);
            const dY = Math.abs(s.y - destY);
            const radius =
              store.mountedVehicle === 'van'
                ? TUNING.interactRadius + 2.6
                : store.locomotionId === 'tier_5_mech'
                  ? TUNING.interactRadius + 2.4
                  : isRiding
                    ? TUNING.interactRadius + 1.3
                    : TUNING.interactRadius;
            if (d <= radius && dY <= 4.8 && d < bestDist) {
              bestDist = d;
              deliverableOrderId = p.order.id;
            }
          }
        }
      }

      // 2. Check nearest owned parked vehicle when on foot in neighbourhood
      const bikeUnlocked = store.unlockedTiers.includes('tier_1_bike');
      const motoUnlocked = store.unlockedTiers.includes('tier_2_moto');
      let nearbyVehicleKind: VehicleKind | null = null;
      if (!isRiding && !mt.active && store.activeZone === 'neighbourhood') {
        const dBike = bikeUnlocked
          ? Math.hypot(
              s.x - runtimeState.vehicles.bike.x,
              s.z - runtimeState.vehicles.bike.z,
            )
          : Infinity;
        const dMoto = motoUnlocked
          ? Math.hypot(
              s.x - runtimeState.vehicles.moto.x,
              s.z - runtimeState.vehicles.moto.z,
            )
          : Infinity;
        const dVan = vanUnlocked
          ? Math.hypot(
              s.x - runtimeState.vehicles.van.x,
              s.z - runtimeState.vehicles.van.z,
            )
          : Infinity;
        let bestDist = Infinity;
        if (dBike <= MOUNT_RADIUS && dBike < bestDist) {
          bestDist = dBike;
          nearbyVehicleKind = 'bike';
        }
        if (dMoto <= MOUNT_RADIUS && dMoto < bestDist) {
          bestDist = dMoto;
          nearbyVehicleKind = 'moto';
        }
        if (dVan <= MOUNT_RADIUS + 0.95 && dVan < bestDist) {
          nearbyVehicleKind = 'van';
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
      } else if (atOpenDoors) {
        const act = incRes.snapshot.actionKind;
        const incLabel =
          act === 'vent'
            ? VI.buttons.vent
            : act === 'tug'
              ? VI.buttons.pullStrap
              : VI.buttons.patBox;
        store.setPrompt({
          type: 'van_incident',
          label: incLabel,
          hint: VI.hud.handleHint,
          handleAction: act,
          incidentProgress: Math.round(incRes.snapshot.progress * 100) / 100,
        });
      } else if (nearVanRear && incidentCtrl.getPhase() === 'active_driving') {
        store.setPrompt({
          type: 'van_doors',
          label: VI.buttons.openRearDoors,
          hint: VI.hud.handleHint,
        });
      } else if (
        activeRun &&
        liveEffect.needsHandle &&
        !(store.mountedVehicle === 'van' && incidentCtrl.isActive())
      ) {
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
      } else if (isRiding && !mt.active && s.speed < 8.5) {
        store.setPrompt({
          type: 'dismount',
          label: VI.buttons.dismount,
          hint: VI.hud.dismountHint,
          vehicleKind: store.mountedVehicle ?? undefined,
        });
        if (input.interactPressed) {
          store.dismountVehicle();
        }
      } else if (nearbyVehicleKind) {
        store.setPrompt({
          type: 'mount',
          label:
            nearbyVehicleKind === 'van'
              ? VI.buttons.mountVan
              : nearbyVehicleKind === 'moto'
                ? VI.buttons.mountMoto
                : VI.buttons.mountBike,
          hint: VI.hud.mountHint,
          vehicleKind: nearbyVehicleKind,
        });
        if (input.interactPressed) {
          store.mountVehicle(nearbyVehicleKind);
        }
      } else if (!isRiding && !mt.active && !activeRun && store.activeZone === 'neighbourhood') {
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
    }

    // Interpolated render transform between previous & current physics step (or mount hop arc)
    const alpha = store.phase === 'playing' && !isModalOpen && !mt.active ? accumRef.current / FIXED_DT : 1;
    let rx = prevPosRef.current.x + (s.x - prevPosRef.current.x) * alpha;
    let ry = prevPosRef.current.y + (s.y - prevPosRef.current.y) * alpha;
    let rz = prevPosRef.current.z + (s.z - prevPosRef.current.z) * alpha;
    let rYaw = s.yaw;

    let mountBlend = store.mountedVehicle ? 1 : 0;
    let visualVehicleMode: 'none' | 'bike' | 'moto' =
      store.mountedVehicle === 'bike' || store.mountedVehicle === 'moto'
        ? store.mountedVehicle
        : 'none';

    if (mt.active) {
      const t = Math.min(1, mt.elapsed / Math.max(0.01, mt.duration));
      // Smooth ease-out cubic interpolation with gentle hop arc
      const ease = 1 - (1 - t) * (1 - t) * (1 - t);
      rx = mt.fromX + (mt.toX - mt.fromX) * ease;
      ry = mt.fromY + (mt.toY - mt.fromY) * ease;
      rz = mt.fromZ + (mt.toZ - mt.fromZ) * ease;
      rYaw = wrapAnglePi(mt.fromYaw + wrapAnglePi(mt.toYaw - mt.fromYaw) * ease);
      mountBlend = mt.direction === 'mount' ? ease : 1 - ease;
      visualVehicleMode = mt.kind === 'bike' || mt.kind === 'moto' ? mt.kind : 'none';
    }

    // Publish interpolated transform & telemetry for CameraRig, SkyAndLights, and Minimap
    runtimeState.playerX = rx;
    runtimeState.playerY = ry;
    runtimeState.playerZ = rz;
    runtimeState.playerYaw = rYaw;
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
    runtimeState.mechHeat = s.mechHeat ?? 0;
    runtimeState.mechOverheated = Boolean(s.mechOverheated);
    runtimeState.mechBurstActive = Boolean(s.mechBurstActive);
    runtimeState.mechBurstPulse = s.mechBurstPulse ?? 0;
    runtimeState.vehicleSpeed = s.speed;
    runtimeState.vehicleLean = s.vehicleLean;
    runtimeState.vehiclePitch =
      store.locomotionId === 'tier_4_gravboots' ? (s.gravSlopePitch ?? 0) : s.vehiclePitch;
    runtimeState.engineRpm = s.engineRpm;
    runtimeState.engineGear = s.engineGear;

    // Continuous motorbike & van diesel engine synth (silenced when van is stalled by creature_stall!)
    const isVanActive = store.locomotionId === 'tier_3_van';
    const isGravActive = store.locomotionId === 'tier_4_gravboots' && !mt.active;
    const isMechActive = store.locomotionId === 'tier_5_mech' && !mt.active;
    const engineActive =
      store.phase === 'playing' &&
      !isModalOpen &&
      (store.locomotionId === 'tier_2_moto' || (isVanActive && !s.vanStalled)) &&
      !mt.active;
    sound.updateEngine(
      s.engineRpm,
      s.engineGear,
      engineActive,
      isVanActive ? 'van' : 'moto',
    );

    // Continuous harmonic air-hover hum & rail/brake resonance for tier_4_gravboots
    const gravSpeedNorm = THREE.MathUtils.clamp(s.speed / Math.max(1, TUNING.gravTopSpeed), 0, 1);
    sound.updateGravHum(
      gravSpeedNorm,
      Boolean(s.gravBraking && s.speed > 1.5),
      Boolean(s.gravOnRail),
      store.phase === 'playing' && !isModalOpen && isGravActive,
    );

    // Deep continuous mechanical jet rumble & overheat hiss for tier_5_mech
    sound.updateMechJet(
      s.mechThrustLevel ?? 0,
      s.mechHeat ?? 0,
      Boolean(s.mechOverheated),
      store.phase === 'playing' && !isModalOpen && isMechActive,
    );

    // Continuous speed-reactive wind synth for flight, mountain crosswinds & high-speed rides
    const isVehicleFast =
      (store.locomotionId === 'tier_1_bike' ||
        store.locomotionId === 'tier_2_moto' ||
        store.locomotionId === 'tier_3_van' ||
        store.locomotionId === 'tier_4_gravboots') &&
      s.speed > 7.5;
    const mechWindAmt = isMechActive ? (s.mechWindStrength ?? 0) : 0;
    const windActive =
      store.phase === 'playing' &&
      !isModalOpen &&
      (s.isFlying ||
        store.activeZone === 'flight_test' ||
        isVehicleFast ||
        (isMechActive && (s.speed > 6 || mechWindAmt > 0.15)));
    const windSpeedNorm =
      store.locomotionId === 'tier_6_bio' && s.isFlying
        ? THREE.MathUtils.clamp(
            (s.speed - TUNING.flightMinSpeed * 0.4) /
              Math.max(1, TUNING.flightMaxDiveSpeed - TUNING.flightMinSpeed * 0.4),
            0.14,
            1,
          )
        : isMechActive
          ? THREE.MathUtils.clamp(
              Math.max(s.speed / Math.max(1, TUNING.mechMaxSpeed), mechWindAmt * 0.85),
              0.08,
              0.92,
            )
          : isVehicleFast
            ? THREE.MathUtils.clamp((s.speed - 7.5) / 14, 0.05, 0.45)
            : THREE.MathUtils.clamp(s.speed / 14, 0, 0.22);
    sound.updateWind(
      windSpeedNorm,
      s.inThermal,
      s.diveBlend > 0.35 || (isMechActive && Boolean(s.mechBurstActive)),
      windActive,
    );

    // Decay diegetic scarf instability glow smoothly
    if (runtimeState.scarfInstabilityFlash > 0) {
      runtimeState.scarfInstabilityFlash = Math.max(
        0,
        runtimeState.scarfInstabilityFlash - dt * 1.15,
      );
    }

    // Update vehicle 3D rigs (always mounted; visible only once unlocked in Nâng cấp & inside city!)
    const showVehicles = store.activeZone === 'neighbourhood';
    const showBike = showVehicles && store.unlockedTiers.includes('tier_1_bike');
    const showMoto = showVehicles && store.unlockedTiers.includes('tier_2_moto');
    const showVan = showVehicles && store.unlockedTiers.includes('tier_3_van');
    bikeRig.group.visible = showBike;
    motoRig.group.visible = showMoto;
    vanRig.root.visible = showVan;

    const activeParcelCount = store.activeRun
      ? store.activeRun.parcels.filter((p) => !p.delivered).length
      : 0;

    if (showBike || showMoto) {
      const bikeMounted = store.mountedVehicle === 'bike';
      const motoMounted = store.mountedVehicle === 'moto';

      // Bicycle visual update
      if (bikeMounted && !mt.active) {
        _bikeVisualState.x = rx;
        _bikeVisualState.y = ry;
        _bikeVisualState.z = rz;
        _bikeVisualState.yaw = rYaw;
        _bikeVisualState.pitch = s.vehiclePitch;
        _bikeVisualState.lean = s.vehicleLean;
        _bikeVisualState.steerAngle = s.steerAngle;
        _bikeVisualState.wheelSpin = s.wheelSpin;
        _bikeVisualState.pedalPhase = s.pedalPhase;
        _bikeVisualState.boxSway = s.boxSway;
        _bikeVisualState.cargoShake = store.activeRun ? cargoSim.effect.boxShake : 0;
        _bikeVisualState.cargoLiftY = store.activeRun ? cargoSim.effect.boxLiftY : 0;
        _bikeVisualState.braking = s.braking;
        _bikeVisualState.parcelCount = activeParcelCount;
        _bikeVisualState.mounted = true;
      } else {
        const parked = runtimeState.vehicles.bike;
        _bikeVisualState.x = parked.x;
        _bikeVisualState.y = parked.y;
        _bikeVisualState.z = parked.z;
        _bikeVisualState.yaw = parked.yaw;
        _bikeVisualState.pitch = 0;
        _bikeVisualState.lean = 0;
        _bikeVisualState.steerAngle = 0.24;
        _bikeVisualState.wheelSpin = 0;
        _bikeVisualState.pedalPhase = 0.4;
        _bikeVisualState.boxSway = 0;
        _bikeVisualState.cargoShake = 0;
        _bikeVisualState.cargoLiftY = 0;
        _bikeVisualState.braking = false;
        _bikeVisualState.parcelCount = bikeMounted ? activeParcelCount : 0;
        _bikeVisualState.mounted = bikeMounted;
      }
      bikeRig.update(dt, _bikeVisualState);

      // Motorbike visual update
      if (motoMounted && !mt.active) {
        _motoVisualState.x = rx;
        _motoVisualState.y = ry;
        _motoVisualState.z = rz;
        _motoVisualState.yaw = rYaw;
        _motoVisualState.pitch = s.vehiclePitch;
        _motoVisualState.lean = s.vehicleLean;
        _motoVisualState.steerAngle = s.steerAngle;
        _motoVisualState.wheelSpin = s.wheelSpin;
        _motoVisualState.pedalPhase = 0;
        _motoVisualState.boxSway = s.boxSway;
        _motoVisualState.cargoShake = store.activeRun ? cargoSim.effect.boxShake : 0;
        _motoVisualState.cargoLiftY = store.activeRun ? cargoSim.effect.boxLiftY : 0;
        _motoVisualState.braking = s.braking;
        _motoVisualState.parcelCount = activeParcelCount;
        _motoVisualState.mounted = true;
      } else {
        const parked = runtimeState.vehicles.moto;
        _motoVisualState.x = parked.x;
        _motoVisualState.y = parked.y;
        _motoVisualState.z = parked.z;
        _motoVisualState.yaw = parked.yaw;
        _motoVisualState.pitch = 0;
        _motoVisualState.lean = 0;
        _motoVisualState.steerAngle = -0.22;
        _motoVisualState.wheelSpin = 0;
        _motoVisualState.pedalPhase = 0;
        _motoVisualState.boxSway = 0;
        _motoVisualState.cargoShake = 0;
        _motoVisualState.cargoLiftY = 0;
        _motoVisualState.braking = false;
        _motoVisualState.parcelCount = motoMounted ? activeParcelCount : 0;
        _motoVisualState.mounted = motoMounted;
      }
      motoRig.update(dt, _motoVisualState);
    }

    // Enclosed delivery van 3D update (articulated 4-wheel suspension, rear doors, incident bay props)
    if (showVan) {
      vanVisualTimeRef.current += dt;
      runtimeState.vanDoorsOpenAmount = dampScalar(
        runtimeState.vanDoorsOpenAmount,
        vanDoorsTargetRef.current,
        6.5,
        dt,
      );
      const vanMounted = store.mountedVehicle === 'van';
      if (vanMounted && !mt.active) {
        vanRig.root.position.set(rx, ry, rz);
        vanRig.root.rotation.set(0, rYaw, 0);
        _vanRigPose.wheelSpin = s.wheelSpin;
        _vanRigPose.steerAngle = s.steerAngle;
        _vanRigPose.suspY = s.vanSuspY ?? 0;
        _vanRigPose.bodyRoll = s.vanBodyRoll ?? s.vehicleLean;
        _vanRigPose.bodyPitch = s.vehiclePitch;
        _vanRigPose.flipRoll = s.vanFlipRoll ?? 0;
        _vanRigPose.rearLift = s.vanRearLift ?? 0;
        _vanRigPose.wheelFL = s.vanWheelCompressFL ?? 0;
        _vanRigPose.wheelFR = s.vanWheelCompressFR ?? 0;
        _vanRigPose.wheelRL = s.vanWheelCompressRL ?? 0;
        _vanRigPose.wheelRR = s.vanWheelCompressRR ?? 0;
      } else {
        const parked = runtimeState.vehicles.van;
        vanRig.root.position.set(parked.x, parked.y, parked.z);
        vanRig.root.rotation.set(0, parked.yaw, 0);
        _vanRigPose.wheelSpin = 0;
        _vanRigPose.steerAngle = 0;
        _vanRigPose.suspY = 0;
        _vanRigPose.bodyRoll = 0;
        _vanRigPose.bodyPitch = 0;
        _vanRigPose.flipRoll = 0;
        _vanRigPose.rearLift = incidentCtrl.getType() === 'float_rollback' && incidentCtrl.isActive() ? 0.24 : 0;
        _vanRigPose.wheelFL = 0;
        _vanRigPose.wheelFR = 0;
        _vanRigPose.wheelRL = 0;
        _vanRigPose.wheelRR = 0;
      }
      _vanRigPose.doorsOpenAmount = runtimeState.vanDoorsOpenAmount;
      _vanRigPose.latchLocked = store.vanLatchLocked;
      _vanRigPose.incidentType = incidentCtrl.isActive() ? incidentCtrl.getType() : null;
      _vanRigPose.crateShake = vanLatestCrateShakeRef.current;
      _vanRigPose.steamIntensity = vanLatestSteamRef.current;
      _vanRigPose.crateHoverY = vanLatestHoverRef.current;
      _vanRigPose.strapTension = vanLatestStrapRef.current;
      _vanRigPose.actionPulse = vanActionPulseRef.current;
      _vanRigPose.time = vanVisualTimeRef.current;
      _vanRigPose.hasCargo = activeParcelCount > 0 || incidentCtrl.isActive();
      vanRig.update(_vanRigPose);
    }

    // Hide courier inside van cab; hide scarf tail when wings are unfolded (scarf transforms into wings!)
    const courierRig = courierRigRef.current;
    const insideVanCab = store.mountedVehicle === 'van' && !mt.active;
    const wingsReplaceScarf = !isMechActive && s.wingDeploy > 0.52;
    if (courierRig) courierRig.group.visible = !insideVanCab;
    scarf.mesh.visible = !insideVanCab && Boolean(courierRig) && !wingsReplaceScarf;

    // Update courier rig visuals with zero-alloc cargo, flight & vehicle riding pose
    if (!insideVanCab && courierRig) {
      const snap = motionSnapshotRef.current;
      snap.x = rx;
      snap.y = ry;
      snap.z = rz;
      snap.groundY = s.grounded
        ? ry
        : store.activeZone === 'neighbourhood'
          ? sampleGroundHeight(rx, rz, ry + 0.25, 0.25)
          : ry - 10;
      snap.yaw = rYaw;
      snap.speed = store.phase === 'playing' ? s.speed : 0;
      snap.vy = s.vy;
      snap.grounded = s.grounded;
      snap.running = s.running;
      snap.turningRate = s.turningRate;
      snap.justJumped = frameJumped;
      snap.justLanded = frameLanded;
      snap.landImpactSpeed = frameLandSpeed;
      snap.stopSettle = s.stopSettle;

      // Soft head look-at target: nearest undelivered destination during an active run
      let lookX: number | undefined;
      let lookZ: number | undefined;
      if (store.phase === 'playing' && store.activeRun) {
        let bestSq = Infinity;
        for (let i = 0; i < store.activeRun.parcels.length; i++) {
          const p = store.activeRun.parcels[i];
          if (p.delivered) continue;
          const tx =
            p.order.destinationId === 'sky_pad'
              ? FLIGHT_LANDING_PAD.x
              : DESTINATIONS[p.order.destinationId].x;
          const tz =
            p.order.destinationId === 'sky_pad'
              ? FLIGHT_LANDING_PAD.z
              : DESTINATIONS[p.order.destinationId].z;
          const dSq = (tx - rx) * (tx - rx) + (tz - rz) * (tz - rz);
          if (dSq < bestSq) {
            bestSq = dSq;
            lookX = tx;
            lookZ = tz;
          }
        }
      }
      snap.lookTargetX = lookX;
      snap.lookTargetZ = lookZ;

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
      snap.vehicleMode = visualVehicleMode;
      snap.mountBlend = mountBlend;
      snap.pedalPhase = s.pedalPhase;
      snap.steerAngle = s.steerAngle;
      snap.vehicleLean = mt.active ? 0 : s.vehicleLean;
      snap.vehiclePitch = mt.active ? 0 : s.vehiclePitch;
      snap.gravActive = isGravActive;
      snap.gravHoverY = s.gravHoverY ?? 0;
      snap.gravMomentum = s.gravMomentum ?? 0;
      snap.gravCarveAngle = s.gravCarveAngle ?? 0;
      snap.gravSlopePitch = s.gravSlopePitch ?? 0;
      snap.gravStridePhase = s.gravStridePhase ?? 0;
      snap.gravStrideSide = s.gravStrideSide === -1 ? -1 : 1;
      snap.gravKickPulse = s.gravKickPulse ?? 0;
      snap.gravBraking = Boolean(s.gravBraking);
      snap.gravOnRail = Boolean(s.gravOnRail);
      snap.gravWallRideSide =
        s.gravWallRideSide === -1 ? -1 : s.gravWallRideSide === 1 ? 1 : 0;
      snap.mechActive = isMechActive;
      snap.mechHeat = s.mechHeat ?? 0;
      snap.mechOverheated = Boolean(s.mechOverheated);
      snap.mechBurstActive = Boolean(s.mechBurstActive);
      snap.mechBurstPulse = s.mechBurstPulse ?? 0;
      snap.mechThrustLevel = s.mechThrustLevel ?? 0;
      snap.mechWingSpread = s.mechWingSpread ?? 0;
      snap.mechTurnLag = s.mechTurnLag ?? 0;

      courierRig.update(dt, snap);
      courierRig.group.updateMatrixWorld(true);

      // Update pooled twin heat-jet flame plumes & overheat steam venting from the exo-frame nozzles
      if (courierRig.getMechNozzles) {
        courierRig.getMechNozzles(_mechLeftNozzle, _mechRightNozzle, _mechBackDir);
      }
      mechJetFX.update(
        dt,
        isMechActive && store.phase === 'playing',
        _mechLeftNozzle,
        _mechRightNozzle,
        _mechBackDir,
        s.mechThrustLevel ?? 0,
        s.mechHeat ?? 0,
        Boolean(s.mechOverheated),
        s.mechBurstPulse ?? 0,
      );

      // Update physical Verlet scarf ribbon (streams behind vividly, shows mech heat creep & crosswind gusts!)
      if (!wingsReplaceScarf) {
        courierRig.getScarfAnchor(_scarfAnchorPos, _scarfBackDir);
        scarf.update(
          dt,
          _scarfAnchorPos,
          _scarfBackDir,
          ry,
          runtimeState.scarfInstabilityFlash,
          !s.grounded || store.mountedVehicle !== null || (isGravActive && s.speed > 2.8),
          s.scarfEnergy,
          s.speed,
          isMechActive ? (s.mechHeat ?? 0) : 0,
          isMechActive ? Boolean(s.mechOverheated) : false,
          isMechActive ? (s.mechWindX ?? 0) : 0,
          isMechActive ? (s.mechWindZ ?? 0) : 0,
          isMechActive ? 0 : s.wingDeploy,
        );
      }
    } else {
      mechJetFX.update(dt, false, _mechLeftNozzle, _mechRightNozzle, _mechBackDir, 0, 0, false, 0);
    }

    // Update gravboots ground ribbon trail & continuous braking / rail / wall-ride spark spray
    const gravSurfaceContact =
      isGravActive &&
      store.phase === 'playing' &&
      (s.grounded || Boolean(s.gravOnRail) || (s.gravWallRideSide ?? 0) !== 0);
    if (isGravActive && store.phase === 'playing' && !isModalOpen) {
      gravSparkCooldownRef.current = Math.max(0, gravSparkCooldownRef.current - dt);
      if (gravSparkCooldownRef.current <= 0) {
        if (s.gravBraking && s.speed > 2.0) {
          skateTrail.emitSparks(rx, ry, rz, s.vx * 0.25, 1.35, s.vz * 0.25, 4, 2.9);
          gravSparkCooldownRef.current = 0.042;
        } else if (s.gravOnRail && s.speed > 2.2) {
          skateTrail.emitSparks(rx, ry, rz, -s.vx * 0.22, 1.15, -s.vz * 0.22, 3, 1.8);
          gravSparkCooldownRef.current = 0.055;
        } else if ((s.gravWallRideSide ?? 0) !== 0 && s.speed > 3.2) {
          skateTrail.emitSparks(rx, ry + 0.18, rz, -s.vx * 0.2, 0.9, -s.vz * 0.2, 2, 1.7);
          gravSparkCooldownRef.current = 0.07;
        }
      }
    }
    skateTrail.update(
      dt,
      rx,
      ry,
      rz,
      s.vx,
      s.vz,
      s.speed,
      gravSurfaceContact,
      s.gravMomentum ?? 0,
      Boolean(s.gravBraking),
      Boolean(s.gravOnRail),
    );

    // Update pooled dust particles
    dust.update(dt);
  });

  return (
    <Suspense fallback={null}>
      <CourierRigHost
        gender={gender}
        parcelCount={mountedVehicle ? 0 : remainingParcelCount}
        rigRef={courierRigRef}
        onRigReady={handleRigReady}
      />
    </Suspense>
  );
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
        camera={{ fov: TUNING.cameraBaseFov, near: 0.15, far: 360, position: [-2.7, 2.3, 12] }}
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
        {activeZone === 'flight_test' ? <FlightTestZone /> : <WorldZoneManager />}
        <SimulationController />
        <SkyAndLights isSoftwareGl={isSoftwareGl} />
        <CameraRig />
        {enablePost && <PostEffects />}
      </Canvas>
    </div>
  );
}
