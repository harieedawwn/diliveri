// R3F scene root: one useFrame steps the simulation and syncs world, courier and camera.
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CourierRigHost } from '../../character/CourierRigHost';
import type { CharacterRig } from '../../character/types';
import type { CourierModelId } from '../../character/models';
import { CAMERA, FLOW, LOOK } from '../config/tuning';
import { applyLookTree } from '../art/shaders/lookPatch';
import { makeSkyDome } from '../art/shaders/skyDome';
import type { RunSim } from '../state/RunSim';
import type { Game } from '../systems/Game';
import { EMPTY_HUD, useRunStore } from '../state/store';
import { useArt } from '../art/preload';
import { rigReady } from '../boot/startBoot';
import { CameraRig } from './CameraRig';
import { dropHint } from '../systems/events';
import { PlayerView } from './PlayerView';
import { warmStreet } from './warm';
import { WorldView } from './WorldView';
import { MenuDirector, type MenuInput, type Rigs } from './menu/MenuDirector';
import { useMenu, type MenuMode } from './menu/menuState';
import type { Screen } from '../state/store';

/** Gameplay owns the scene during a run and its end-of-run sequence; the picker tab always shows the 3D picker. */
function menuMode(screen: Screen, m: MenuMode): MenuMode {
  if (screen === 'run' || screen === 'crash') return 'off';
  if (screen === 'picker') return 'picker';
  return m === 'off' ? 'street' : m;
}
const GENDERS: readonly CourierModelId[] = ['female', 'male'];

export function RunnerScene({ sim, game, debug, onWorld }: { sim: RunSim; game: Game; debug: boolean; onWorld: (w: WorldView) => void }) {
  useArt(); // suspends until the Blender art kit is loaded and the street variants are built
  const courier = useRunStore((s) => s.courier);
  const screen = useRunStore((s) => s.screen);
  const uiMode = useMenu((s) => s.mode);
  const mode = menuMode(screen, uiMode);
  const [both, setBoth] = useState(false); // the second courier is cloned lazily, once, the first time the picker opens
  useEffect(() => { if (mode === 'picker') setBoth(true); }, [mode]);
  const toss = useRef({ key: 0, t: 0 });
  const { scene, gl, camera } = useThree();
  const world = useMemo(() => new WorldView(debug), [debug]);
  const camRig = useMemo(() => new CameraRig(), []);
  const player = useMemo(() => new PlayerView(), []);
  const sky = useMemo(() => makeSkyDome(), []);
  const femaleRef = useRef<CharacterRig | null>(null);
  const maleRef = useRef<CharacterRig | null>(null);
  const rigRefs = useMemo(() => ({ female: femaleRef, male: maleRef }), []);
  const rigs = useMemo<Rigs>(() => ({ female: null, male: null }), []);
  const director = useMemo(() => new MenuDirector(sim.seed), [sim]);
  const inp = useMemo<MenuInput>(() => ({ mode: 'street', preview: 'female', panelBusy: false, courier: 'female' }), []);
  const looked = useMemo(() => new WeakSet<CharacterRig>(), []);
  const synced = useRef<{ src: RunSim | null; ver: number }>({ src: null, ver: -1 });
  const acc = useRef({ t: 0, frames: 0, fps: 0 });

  useEffect(() => {
    scene.add(world.group);
    scene.add(sky);
    scene.add(director.fade.mesh);
    scene.background = new THREE.Color(LOOK.fogColor);
    scene.fog = new THREE.Fog(LOOK.fogColor, CAMERA.fogNear, CAMERA.fogFar);
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = LOOK.exposure;
    onWorld(world);
    if (debug) (window as unknown as { __cam: THREE.Camera }).__cam = camera; // QA: frame measurements
    Object.assign(window, { __menu: { director, rigs, store: useMenu, cam: camera } }); // QA: menu scenes
    warmStreet(gl, scene, camera);
    return () => { scene.remove(world.group); scene.remove(sky); scene.remove(director.fade.mesh); };
  }, [scene, gl, camera, world, sky, onWorld, debug, director, rigs]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20);
    const cam = state.camera as THREE.PerspectiveCamera;
    const st = useRunStore.getState(), mn = useMenu.getState();
    inp.mode = menuMode(st.screen, mn.mode); inp.preview = mn.preview; inp.panelBusy = mn.panelBusy; inp.courier = st.courier;
    rigs.female = femaleRef.current; rigs.male = maleRef.current;
    for (const g of GENDERS) { const r = rigs[g]; if (r && !looked.has(r)) { looked.add(r); applyLookTree(r.group, false); } }
    const wasMenu = director.active;
    director.begin(inp.mode, inp, sim, cam, rigs);
    if (wasMenu && !director.active) camRig.reset(); // run start: the chase cam starts from the courier's heading
    const paused = useRunStore.getState().paused;
    const gdt = paused ? 0 : dt * game.timeScale; // the minimap hold scales the world and the runner, not the HUD clock (Slowmo only pauses the tip drain)
    if (!paused) {
      sim.step(gdt);
      game.tick(dt * game.timeScale);
      if (sim.justJumped) game.sfx('jump');
      if (sim.justLanded) game.sfx('land');
    }
    const src = director.active ? director.walker.sim : sim, sy = synced.current;
    if (src !== sy.src && src.version === sy.ver) src.version++; // another sim drew the street: force a rebuild
    world.sync(src); world.tickToss(src, rawDt); world.tickFade(rawDt);
    sy.src = src; sy.ver = src.version;
    const rig = rigs[st.courier], tz = toss.current;
    if (director.active) director.menu(cam, dt, inp, rigs);
    else if (rig) {
      if (game.stamp && game.stamp.key !== tz.key) { tz.key = game.stamp.key; tz.t = FLOW.tossSeconds; rig.setParcelCount(0); } // parcel leaves the hands
      else if (tz.t > 0 && (tz.t -= dt) <= 0) rig.setParcelCount(1);
      player.update(rig, sim, gdt);
      if (debug) (window as unknown as { __rig: CharacterRig }).__rig = rig; // QA: clip state
    }
    if (!director.active) { camRig.update(cam, sim, dt); director.game(cam, dt); }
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
        {GENDERS.map((g) => (g === courier || both) && <CourierRigHost key={g} gender={g} parcelCount={mode === 'off' && g === courier ? 1 : 0} rigRef={rigRefs[g]} onRigReady={g === courier ? rigReady : undefined} />)}
      </Suspense>
    </>
  );
}
