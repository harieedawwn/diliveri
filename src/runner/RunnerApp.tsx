// Runner root: canvas + input + screens. ?seed=123 fixes the city, ?debug=1 shows hitboxes and the perf line.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { sound } from '../audio/sound';
import { BUDGET, CAMERA } from './config/tuning';
import { attachInput } from './input/gestures';
import { RunnerScene } from './scene/RunnerScene';
import type { WorldView } from './scene/WorldView';
import { exits } from './core/grid';
import { RunSim } from './state/RunSim';
import { findJunction } from './state/segment';
import { Tab, useRunStore } from './state/store';
import { Game } from './systems/Game';
import { EndRun } from './ui/EndRun';
import { Hud } from './ui/Hud';
import { MO } from './ui/motion';
import { DeliveredToast, PauseScreen } from './ui/Overlays';
import { startBoot } from './boot/startBoot';
import { useBoot } from './boot/bootStore';
import { Loading } from './boot/Loading';
import { menuModeFor, panelMoving } from './ui/menuSync';
import { Presence } from './ui/Presence';
import { useMenu } from './scene/menu/menuState';
import { Shell } from './ui/Shell';

const SOUND_KEY = 'diliveri.runner.sound';
const SFX = { pickup: 'pickup', deliver: 'deliver', crash: 'crash', graze: 'graze', button: 'ui_tap', jump: 'jump', land: 'land', swipe: 'swipe', slide: 'slide', tick: 'coin_tick' } as const;
const TABS: ReadonlySet<string> = new Set<Tab>(['main', 'orders', 'picker', 'shop', 'settings']);

function params() {
  const q = new URLSearchParams(window.location.search);
  const seed = Number(q.get('seed'));
  return { seed: q.has('seed') && Number.isFinite(seed) ? seed : null, debug: q.get('debug') === '1' };
}
const soundSaved = (): boolean => { try { return localStorage.getItem(SOUND_KEY) !== '0'; } catch { return true; } };

export default function RunnerApp() {
  const { seed, debug } = useMemo(params, []);
  const { sim, game } = useMemo(() => {
    const sim = new RunSim(seed ?? 1);
    const game = new Game(sim, undefined, (e) => sound.play(SFX[e]), (p) => useRunStore.getState().patch(p));
    if (seed !== null) game.setSeed(seed); else game.setSeed(game.save.seed);
    return { sim, game };
  }, [seed]);
  const worldRef = useRef<WorldView | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const screen = useRunStore((s) => s.screen);
  const paused = useRunStore((s) => s.paused);
  const booted = useBoot((s) => s.ready);

  useEffect(() => { // UI drives the 3D menu scene (scene/menu/menuState.ts)
    const m = menuModeFor(screen);
    if (useMenu.getState().mode !== m) { useMenu.getState().setMode(m); if (m !== 'off') panelMoving(); }
  }, [screen]);

  const toMain = useCallback(() => { useRunStore.getState().patch({ paused: false }); game.toMain(); }, [game]);

  useEffect(() => {
    startBoot(useRunStore.getState().courier);
    const on = soundSaved();
    sound.setMuted(!on);
    useRunStore.getState().patch({ soundOn: on });
    const off = attachInput(boxRef.current!, (a) => {
      const st = useRunStore.getState();
      if (st.screen !== 'run' || st.paused) return;
      sim.input(a);
      game.sfx(a === 'left' || a === 'right' ? 'swipe' : a === 'slide' ? 'slide' : 'swipe');
    });
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'Escape' && e.code !== 'KeyP') return;
      const st = useRunStore.getState();
      if (st.screen === 'run') st.patch({ paused: !st.paused });
    };
    window.addEventListener('keydown', key);
    const hide = () => { // tab hidden / app backgrounded: pause so the run is not lost (the frame clock stops anyway)
      const st = useRunStore.getState();
      if (document.hidden && st.screen === 'run' && !st.paused) st.patch({ paused: true });
    };
    document.addEventListener('visibilitychange', hide);
    (window as unknown as { __runner: unknown }).__runner = {
      sim, game, seed, findJunction: (want: { left: boolean; straight: boolean; right: boolean }) => findJunction(sim.seed, sim.seg.far, want),
      hud: () => useRunStore.getState().hud,
      exitsOf: () => exits(sim.seed, sim.seg.far, sim.seg.heading),
      pieceIds: () => worldRef.current?.pieceIds() ?? [],
      restart: () => { game.startRun('standard'); },
    };
    return () => { off(); window.removeEventListener('keydown', key); document.removeEventListener('visibilitychange', hide); };
  }, [sim, game, seed]);

  const onWorld = useCallback((w: WorldView) => { worldRef.current = w; }, []);

  return (
    <div ref={boxRef} className="ui-root">
      <Canvas dpr={[1, BUDGET.dprCap]} camera={{ fov: CAMERA.fov, near: 0.1, far: CAMERA.far }} gl={{ antialias: false, powerPreference: 'high-performance' }}>
        <RunnerScene sim={sim} game={game} debug={debug} onWorld={onWorld} />
      </Canvas>
      <Presence show={TABS.has(screen) && booted} exitMs={MO.exit}>{(st) => <Shell game={game} tab={(TABS.has(screen) ? screen : 'main') as Tab} state={st} />}</Presence>
      <Presence show={screen === 'run'} exitMs={MO.hudOut}>{(st) => <Hud game={game} debug={debug} state={st} />}</Presence>
      <Presence show={!booted} exitMs={340}>{(st) => <Loading state={st} />}</Presence>
      {screen === 'run' && <DeliveredToast />}
      <EndRun game={game} />
      {screen === 'run' && paused && <PauseScreen game={game} onToMain={toMain} />}
    </div>
  );
}
