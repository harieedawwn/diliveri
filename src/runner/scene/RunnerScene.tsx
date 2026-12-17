// R3F scene root: one useFrame steps the simulation and syncs world, courier and camera.
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CourierRigHost } from '../../character/CourierRigHost';
import type { CharacterRig } from '../../character/types';
import { CAMERA } from '../config/tuning';
import type { RunSim } from '../state/RunSim';
import { useRunStore } from '../state/store';
import { CameraRig } from './CameraRig';
import { PlayerView } from './PlayerView';
import { WorldView } from './WorldView';

const SKY = 0xcdd3cf;
const HUD_EVERY = 0.25;

export function RunnerScene({ sim, debug, onWorld }: { sim: RunSim; debug: boolean; onWorld: (w: WorldView) => void }) {
  const { scene, gl } = useThree();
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
    return () => { scene.remove(world.group); };
  }, [scene, world, onWorld]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20);
    sim.step(dt);
    world.sync(sim);
    if (rigRef.current) player.update(rigRef.current, sim, dt);
    camRig.update(state.camera as THREE.PerspectiveCamera, sim, dt);
    const a = acc.current;
    a.t += rawDt; a.frames++;
    if (a.t >= HUD_EVERY) {
      a.fps = a.frames / a.t; a.t = 0; a.frames = 0;
      const info = gl.info.render;
      useRunStore.getState().setHud({
        speed: sim.speed, blocks: sim.seg.blocks, charges: sim.charges, pipsFlash: sim.pipsFlash > 0,
        uturnHint: sim.seg.guide.move === 'back', fps: a.fps, calls: info.calls, tris: info.triangles,
      });
    }
  });

  return (
    <>
      <hemisphereLight args={[0xf3efe4, 0x6b6257, 1.6]} />
      <directionalLight position={[30, 60, 20]} intensity={1.4} />
      <Suspense fallback={null}>
        <CourierRigHost gender="female" parcelCount={1} rigRef={rigRef} />
      </Suspense>
    </>
  );
}
