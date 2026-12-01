import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import { sound } from '../audio/sound';
import { CourierRig } from '../character/CourierRig';
import type { CharacterMotionSnapshot } from '../character/types';
import { TUNING } from '../config/tuning';
import { VI } from '../content/vi';
import { CameraRig } from '../fx/CameraRig';
import { DustParticles } from '../fx/DustParticles';
import { ScarfRibbon } from '../fx/ScarfRibbon';
import { getLocomotionMode } from '../locomotion';
import type { LocomotionState } from '../locomotion/types';
import { DEPOT_POINT, DESTINATIONS, PLAYER_SPAWN } from '../world/neighbourhoodData';
import { Neighbourhood } from '../world/Neighbourhood';
import { SkyAndLights } from '../world/SkyAndLights';
import { inputManager } from './input';
import { computeImpactDamage } from './rules';
import { runtimeState, useGameStore } from './store';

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
 * 1. Input -> 2. Fixed-timestep physics -> 3. Interpolated character/scarf/particles -> 4. Prompts/impacts -> 5. Debug stats
 * Camera runs right after at priority 1 in CameraRig.
 */
function SimulationController() {
  const { gl, scene } = useThree();

  const courierRig = useMemo(() => new CourierRig(), []);
  const scarf = useMemo(() => new ScarfRibbon(), []);
  const dust = useMemo(() => new DustParticles(), []);

  // Physics accumulator & previous/current state for micro-stutter-free interpolation
  const accumRef = useRef(0);
  const impactCooldownRef = useRef(0);
  const fpsAccumRef = useRef({ frames: 0, time: 0 });
  const prevPosRef = useRef({ x: PLAYER_SPAWN.x, y: PLAYER_SPAWN.y, z: PLAYER_SPAWN.z });

  const locoStateRef = useRef<LocomotionState>({
    x: PLAYER_SPAWN.x,
    y: PLAYER_SPAWN.y,
    z: PLAYER_SPAWN.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: PLAYER_SPAWN.yaw,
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
  });

  const motionSnapshotRef = useRef<CharacterMotionSnapshot>({
    x: PLAYER_SPAWN.x,
    y: PLAYER_SPAWN.y,
    z: PLAYER_SPAWN.z,
    yaw: PLAYER_SPAWN.yaw,
    speed: 0,
    vy: 0,
    grounded: true,
    running: false,
    turningRate: 0,
    justJumped: false,
    justLanded: false,
    landImpactSpeed: 0,
    stopSettle: 0,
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

    const locomotion = getLocomotionMode('tier_0_foot');
    locomotion.enter(locoStateRef.current);

    return () => {
      scene.remove(courierRig.group);
      scene.remove(scarf.mesh);
      scene.remove(dust.mesh);
      courierRig.dispose();
      scarf.dispose();
      dust.dispose();
    };
  }, [scene, courierRig, scarf, dust]);

  // Sync parcel visibility whenever activeDelivery changes
  const hasParcel = useGameStore((s) => Boolean(s.activeDelivery?.pickedUp));
  useEffect(() => {
    courierRig.setHasParcel(hasParcel);
  }, [courierRig, hasParcel]);

  // Sync spawn reset when returning to title screen ("Nghỉ ca")
  const phase = useGameStore((s) => s.phase);
  useEffect(() => {
    if (phase === 'title') {
      const s = locoStateRef.current;
      s.x = PLAYER_SPAWN.x;
      s.y = PLAYER_SPAWN.y;
      s.z = PLAYER_SPAWN.z;
      s.vx = 0;
      s.vy = 0;
      s.vz = 0;
      s.yaw = PLAYER_SPAWN.yaw;
      s.speed = 0;
      s.grounded = true;
      prevPosRef.current.x = PLAYER_SPAWN.x;
      prevPosRef.current.y = PLAYER_SPAWN.y;
      prevPosRef.current.z = PLAYER_SPAWN.z;
      accumRef.current = 0;
      inputManager.clearHeld();
    }
  }, [phase]);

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

    // Apply camera orbit deltas while playing & phone closed
    if (store.phase === 'playing' && !store.orderAppOpen) {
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

    const s = locoStateRef.current;
    const locomotion = getLocomotionMode('tier_0_foot');
    let frameJumped = false;
    let frameLanded = false;
    let frameLandSpeed = 0;

    if (store.phase === 'playing' && !store.orderAppOpen) {
      impactCooldownRef.current = Math.max(0, impactCooldownRef.current - dt);
      accumRef.current += dt;

      let steps = 0;
      while (accumRef.current >= FIXED_DT && steps < 4) {
        prevPosRef.current.x = s.x;
        prevPosRef.current.y = s.y;
        prevPosRef.current.z = s.z;

        locomotion.update(FIXED_DT, input, {
          cameraYaw: runtimeState.cameraYaw,
          state: s,
        });

        // Clear one-shot edge after first fixed sub-step
        input.jumpPressed = false;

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

          if (store.activeDelivery?.pickedUp && impactCooldownRef.current <= 0) {
            const dmg = computeImpactDamage('fall', s.landImpactSpeed);
            if (dmg > 0) {
              store.damageParcel(dmg);
              impactCooldownRef.current = TUNING.impactCooldown;
            }
          }
        }
        if (s.wallSlamImpactSpeed > 0) {
          if (store.activeDelivery?.pickedUp && impactCooldownRef.current <= 0) {
            const dmg = computeImpactDamage('wall', s.wallSlamImpactSpeed);
            if (dmg > 0) {
              store.damageParcel(dmg);
              impactCooldownRef.current = TUNING.impactCooldown;
              dust.emit(s.x, s.y + 0.8, s.z, 5, 1.2, 0.7);
            }
          }
        }
        if (s.steppedThisFrame) {
          sound.play('footstep');
          if (s.running) {
            dust.emit(s.x, s.y, s.z, 2, 0.6, 0.45);
          }
        }

        accumRef.current -= FIXED_DT;
        steps += 1;
      }

      // Check proximity to depot / destination & handle contextual E interaction
      const active = store.activeDelivery;
      const distDepot = Math.hypot(s.x - DEPOT_POINT.x, s.z - DEPOT_POINT.z);

      if (!active) {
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
      } else if (!active.pickedUp) {
        if (distDepot <= DEPOT_POINT.pickupRadius) {
          store.setPrompt({
            type: 'pickup',
            label: VI.buttons.pickupParcel,
            hint: VI.hud.pickupHint,
          });
          if (input.interactPressed) {
            store.pickupParcel();
            dust.emit(s.x, s.y + 0.9, s.z, 8, 1.3, 0.7);
          }
        } else {
          store.setPrompt(null);
        }
      } else {
        const dest = DESTINATIONS[active.order.destinationId];
        const distDest = Math.hypot(s.x - dest.x, s.z - dest.z);
        if (distDest <= TUNING.interactRadius) {
          store.setPrompt({
            type: 'deliver',
            label: VI.buttons.deliver,
            hint: VI.hud.deliverHint,
          });
          if (input.interactPressed) {
            store.completeDelivery();
            dust.emit(s.x, s.y + 0.9, s.z, 10, 1.5, 0.8);
          }
        } else {
          store.setPrompt(null);
        }
      }
    }

    // Interpolated render transform between previous & current physics step
    const alpha = store.phase === 'playing' && !store.orderAppOpen ? accumRef.current / FIXED_DT : 1;
    const rx = prevPosRef.current.x + (s.x - prevPosRef.current.x) * alpha;
    const ry = prevPosRef.current.y + (s.y - prevPosRef.current.y) * alpha;
    const rz = prevPosRef.current.z + (s.z - prevPosRef.current.z) * alpha;

    // Publish interpolated transform for CameraRig, SkyAndLights shadow snap, and Minimap
    runtimeState.playerX = rx;
    runtimeState.playerY = ry;
    runtimeState.playerZ = rz;
    runtimeState.playerYaw = s.yaw;
    runtimeState.playerVx = s.vx;
    runtimeState.playerVy = s.vy;
    runtimeState.playerVz = s.vz;
    runtimeState.playerSpeed = s.speed;
    runtimeState.grounded = s.grounded;

    // Decay diegetic scarf instability glow
    if (runtimeState.scarfInstabilityFlash > 0) {
      runtimeState.scarfInstabilityFlash = Math.max(0, runtimeState.scarfInstabilityFlash - dt * 0.9);
    }

    // Update courier rig visuals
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

    courierRig.update(dt, snap);
    courierRig.group.updateMatrixWorld(true);

    // Update physical Verlet scarf ribbon
    courierRig.getScarfAnchor(_scarfAnchorPos, _scarfBackDir);
    scarf.update(dt, _scarfAnchorPos, _scarfBackDir, ry, runtimeState.scarfInstabilityFlash);

    // Update pooled dust particles
    dust.update(dt);
  });

  return null;
}

export function GameScene() {
  const isSoftwareGl = useMemo(() => detectSoftwareGl(), []);
  const [dpr, setDpr] = useState(() => (isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)));

  return (
    <div className="fixed inset-0 w-full h-[100dvh]" data-testid="game-viewport">
      <Canvas
        shadows={!isSoftwareGl}
        dpr={dpr}
        frameloop={isSoftwareGl ? 'demand' : 'always'}
        camera={{ fov: TUNING.cameraBaseFov, near: 0.15, far: 155, position: [-2.7, 2.3, 12] }}
        gl={{
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
        onCreated={({ gl }) => {
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
        }}
      >
        {!isSoftwareGl && (
          <PerformanceMonitor
            onDecline={() => setDpr((d) => Math.max(0.85, Number((d - 0.25).toFixed(2))))}
            onIncline={() =>
              setDpr((d) => Math.min(Math.min(window.devicePixelRatio || 1, 1.5), Number((d + 0.15).toFixed(2))))
            }
          />
        )}
        {isSoftwareGl && <SoftwareGlPacer />}
        <ShaderPrecompiler isSoftwareGl={isSoftwareGl} />
        <Neighbourhood />
        <SimulationController />
        <SkyAndLights isSoftwareGl={isSoftwareGl} />
        <CameraRig />
      </Canvas>
    </div>
  );
}
