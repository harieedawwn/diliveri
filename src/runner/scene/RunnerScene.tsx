// R3F scene root: one useFrame steps the simulation and syncs world, courier and camera.
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CourierRigHost } from '../../character/CourierRigHost';
import type { CharacterRig } from '../../character/types';
import { CAMERA, FLOW } from '../config/tuning';
import type { RunSim } from '../state/RunSim';
import type { Game } from '../systems/Game';
import { EMPTY_HUD, useRunStore } from '../state/store';
import { useArt } from '../art/preload';
import { CameraRig } from './CameraRig';
import { dropHint } from '../systems/events';
import { PlayerView } from './PlayerView';
import { warmStreet } from './warm';
import { WorldView } from './WorldView';

const SKY = 0xcdd3cf;

export function RunnerScene({ sim, game, debug, onWorld }: { sim: RunSim; game: Game; debug: boolean; onWorld: (w: WorldView) => void }) {
  useArt(); // suspends until the Blender art kit is loaded and the street variants are built
  const courier = useRunStore((s) => s.courier);
  const toss = useRef({ key: 0, t: 0 });
  const { scene, gl, camera } = useThree();
  const world = useMemo(() => new WorldView(debug), [debug]);
  const camRig = useMemo(() => new CameraRig(), []);
  const player = useMemo(() => new PlayerView(), []);
  const rigRef = useRef<CharacterRig | null>(null);
  const acc = useRef({ t: 0, frames: 0, fps: 0 });

  useEffect(() => {
    scene.add(world.group);
    scene.background = new THREE.Color(SKY);
    scene.fog = new THREE.Fog(SKY, CAMERA.fogNear, CAMERA.fogFar);
    onWorld(world);
    warmStreet(gl, scene, camera);
    return () => { scene.remove(world.group); };
  }, [scene, gl, camera, world, onWorld]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20);
    const paused = useRunStore.getState().paused;
    const gdt = paused ? 0 : dt * sim.power.timeScale; // Slowmo scales the world and the runner, not the HUD clock
    if (!paused) {
      sim.step(gdt);
      game.tick(dt);
      if (sim.justJumped) game.sfx('jump');
      if (sim.justLanded) game.sfx('land');
    }
    world.sync(sim); world.tickToss(sim, rawDt);
    const rig = rigRef.current, tz = toss.current;
    if (rig) {
      if (game.stamp && game.stamp.key !== tz.key) { tz.key = game.stamp.key; tz.t = FLOW.tossSeconds; rig.setParcelCount(0); } // parcel leaves the hands
      else if (tz.t > 0 && (tz.t -= dt) <= 0) rig.setParcelCount(1);
      player.update(rig, sim, gdt);
    }
    camRig.update(state.camera as THREE.PerspectiveCamera, sim, dt);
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
      <hemisphereLight args={[0xf3efe4, 0x6b6257, 1.6]} />
      <directionalLight position={[30, 60, 20]} intensity={1.4} />
      <Suspense fallback={null}>
        <CourierRigHost gender={courier} parcelCount={1} rigRef={rigRef} />
      </Suspense>
    </>
  );
}
