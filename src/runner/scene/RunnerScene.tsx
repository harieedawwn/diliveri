// R3F scene root: one useFrame steps the simulation and syncs world, courier and camera.
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CourierRigHost } from '../../character/CourierRigHost';
import type { CharacterRig } from '../../character/types';
import { CAMERA, FLOW, LOOK } from '../config/tuning';
import { applyLookTree } from '../art/shaders/lookPatch';
import { makeSkyDome } from '../art/shaders/skyDome';
import type { RunSim } from '../state/RunSim';
import type { Game } from '../systems/Game';
import { EMPTY_HUD, useRunStore } from '../state/store';
import { useArt } from '../art/preload';
import { CameraRig } from './CameraRig';
import { dropHint } from '../systems/events';
import { PlayerView } from './PlayerView';
import { warmStreet } from './warm';
import { WorldView } from './WorldView';

export function RunnerScene({ sim, game, debug, onWorld }: { sim: RunSim; game: Game; debug: boolean; onWorld: (w: WorldView) => void }) {
  useArt(); // suspends until the Blender art kit is loaded and the street variants are built
  const courier = useRunStore((s) => s.courier);
  const toss = useRef({ key: 0, t: 0 });
  const { scene, gl, camera } = useThree();
  const world = useMemo(() => new WorldView(debug), [debug]);
  const camRig = useMemo(() => new CameraRig(), []);
  const player = useMemo(() => new PlayerView(), []);
  const sky = useMemo(() => makeSkyDome(), []);
  const looked = useRef(false);
  const rigRef = useRef<CharacterRig | null>(null);
  const acc = useRef({ t: 0, frames: 0, fps: 0 });

  useEffect(() => {
    scene.add(world.group);
    scene.add(sky);
    scene.background = new THREE.Color(LOOK.fogColor);
    scene.fog = new THREE.Fog(LOOK.fogColor, CAMERA.fogNear, CAMERA.fogFar);
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = LOOK.exposure;
    onWorld(world);
    if (debug) (window as unknown as { __cam: THREE.Camera }).__cam = camera; // QA: frame measurements
    warmStreet(gl, scene, camera);
    return () => { scene.remove(world.group); scene.remove(sky); };
  }, [scene, gl, camera, world, sky, onWorld, debug]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20);
    const paused = useRunStore.getState().paused;
    const gdt = paused ? 0 : dt * sim.power.timeScale * game.timeScale; // Slowmo / minimap hold scale the world and the runner, not the HUD clock
    if (!paused) {
      sim.step(gdt);
      game.tick(dt * game.timeScale);
      if (sim.justJumped) game.sfx('jump');
      if (sim.justLanded) game.sfx('land');
    }
    world.sync(sim); world.tickToss(sim, rawDt); world.tickFade(rawDt);
    const rig = rigRef.current, tz = toss.current;
    if (rig) {
      if (!looked.current) { looked.current = true; applyLookTree(rig.group, false); }
      if (game.stamp && game.stamp.key !== tz.key) { tz.key = game.stamp.key; tz.t = FLOW.tossSeconds; rig.setParcelCount(0); } // parcel leaves the hands
      else if (tz.t > 0 && (tz.t -= dt) <= 0) rig.setParcelCount(1);
      player.update(rig, sim, gdt);
      if (debug) (window as unknown as { __rig: CharacterRig }).__rig = rig; // QA: clip state
    }
    camRig.update(state.camera as THREE.PerspectiveCamera, sim, dt);
    sky.position.copy(state.camera.position);
    const a = acc.current;
    a.t += rawDt; a.frames++;
    if (a.t >= FLOW.hudEverySeconds) {
      a.fps = a.frames / a.t; a.t = 0; a.frames = 0;
      const info = gl.info.render;
      useRunStore.getState().setHud(game.hud({
        ...EMPTY_HUD, speed: sim.speed, blocks: sim.seg.blocks, charges: sim.charges, pipsFlash: sim.pipsFlash > 0,
        uturnHint: sim.seg.guide.move === 'back' && !sim.idle, dropHint: dropHint(sim), fps: a.fps, calls: info.calls, tris: info.triangles,
      }));
    }
  });

  return (
    <>
      <hemisphereLight args={[LOOK.hemiSky, LOOK.hemiGround, LOOK.hemiIntensity]} />
      <directionalLight position={LOOK.sunPos as [number, number, number]} color={LOOK.sunColor} intensity={LOOK.sunIntensity} />
      <Suspense fallback={null}>
        <CourierRigHost gender={courier} parcelCount={1} rigRef={rigRef} />
      </Suspense>
    </>
  );
}
