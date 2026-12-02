import { Suspense, lazy, useEffect, useMemo } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import { GameScene } from './game/GameScene';
import { inputManager } from './game/input';
import { useGameStore } from './game/store';
import { DevModePanel } from './ui/DevModePanel';
import { HUD } from './ui/HUD';
import { MapModal } from './ui/MapModal';
import { OrderAppModal } from './ui/OrderAppModal';
import { PackingModal } from './ui/PackingModal';
import { PauseModal } from './ui/PauseModal';
import { ResultModal } from './ui/ResultModal';
import { StartScreen } from './ui/StartScreen';
import { TouchControls } from './ui/TouchControls';
import { UpgradeModal } from './ui/UpgradeModal';

const LazyDebugOverlay = lazy(() => import('./ui/DebugOverlay'));

export default function App() {
  const phase = useGameStore((s) => s.phase);
  const devMode = useGameStore((s) => s.devMode);
  const orderAppOpen = useGameStore((s) => s.orderAppOpen);
  const packingOpen = useGameStore((s) => s.packingOpen);
  const upgradeOpen = useGameStore((s) => s.upgradeOpen);
  const mapOpen = useGameStore((s) => s.mapOpen);

  const queryFlags = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      debug: params.has('debug'),
      autostart: params.get('autostart') === '1',
      dev: params.get('dev') === '1' || params.get('dev') === 'true',
    };
  }, []);

  // Attach global keyboard input and honor ?autostart=1 & ?dev=1
  useEffect(() => {
    document.body.dataset.state = useGameStore.getState().phase;
    const detachInput = inputManager.attach();

    if (queryFlags.autostart && useGameStore.getState().phase === 'title') {
      useGameStore.getState().startShift();
    }
    if (queryFlags.dev && !useGameStore.getState().devMode) {
      useGameStore.getState().enableDevMode();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const store = useGameStore.getState();

      // F9 or Backquote toggles Dev Mode from anywhere (unpauses if turning ON while paused)
      if (
        (e.code === 'F9' || e.code === 'Backquote') &&
        document.activeElement?.tagName !== 'INPUT'
      ) {
        e.preventDefault();
        const turningOn = !store.devMode;
        store.toggleDevMode();
        if (turningOn && store.phase === 'paused') {
          store.setPaused(false);
        }
        return;
      }

      if (store.phase === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          store.startShift();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        if (store.packingOpen) {
          store.closePackingToOrders();
        } else if (store.orderAppOpen) {
          store.closeOrderApp();
        } else if (store.upgradeOpen) {
          store.closeUpgradeModal();
        } else if (store.mapOpen) {
          store.closeMapModal();
        } else if (store.phase === 'playing') {
          store.setPaused(true);
        } else if (store.phase === 'paused') {
          store.setPaused(false);
        }
        return;
      }

      if (e.code === 'KeyM' && store.phase === 'playing' && store.activeZone === 'neighbourhood') {
        e.preventDefault();
        if (store.mapOpen) store.closeMapModal();
        else store.openMapModal();
        return;
      }

      if (e.code === 'Tab' && store.phase === 'playing' && store.activeZone === 'neighbourhood') {
        e.preventDefault();
        if (store.packingOpen) store.closePacking();
        else if (store.orderAppOpen) store.closeOrderApp();
        else store.openOrderApp();
        return;
      }

      if (
        e.code === 'KeyQ' &&
        store.phase === 'playing' &&
        store.activeZone === 'neighbourhood' &&
        !store.orderAppOpen &&
        !store.packingOpen &&
        !store.upgradeOpen &&
        !store.mapOpen
      ) {
        e.preventDefault();
        store.toggleGravBoots();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      detachInput();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [queryFlags.autostart, queryFlags.dev]);

  const anyModalOpen = orderAppOpen || packingOpen || upgradeOpen || mapOpen;

  return (
    <MotionConfig reducedMotion="user">
      <main className="relative w-full h-[100dvh] overflow-hidden select-none">
        {/* Persistent 3D viewport mounted once outside UI overlays */}
        <GameScene />

        {/* Title Screen */}
        <AnimatePresence>{phase === 'title' && <StartScreen />}</AnimatePresence>

        {/* Active Gameplay HUD, Dev Sandbox Panel & Touch Controls */}
        {phase === 'playing' && (
          <>
            <HUD />
            {devMode && !anyModalOpen && <DevModePanel />}
            {!anyModalOpen && <TouchControls />}
          </>
        )}

        {/* In-game Diliveri Order Phone App */}
        <AnimatePresence>
          {phase === 'playing' && orderAppOpen && <OrderAppModal />}
        </AnimatePresence>

        {/* 4–6 Slot Carrying Grid ("Xếp lên khoang") */}
        <AnimatePresence>
          {phase === 'playing' && packingOpen && <PackingModal />}
        </AnimatePresence>

        {/* Upgrade Screen ("Nâng cấp") */}
        <AnimatePresence>
          {phase === 'playing' && upgradeOpen && <UpgradeModal />}
        </AnimatePresence>

        {/* World Zone & Order Map Screen ("Bản đồ") */}
        <AnimatePresence>
          {phase === 'playing' && mapOpen && <MapModal />}
        </AnimatePresence>

        {/* Delivery Result Summary */}
        <AnimatePresence>{phase === 'result' && <ResultModal />}</AnimatePresence>

        {/* Pause Menu */}
        <AnimatePresence>{phase === 'paused' && <PauseModal />}</AnimatePresence>

        {/* Lazy ?debug performance & tuning panel */}
        {queryFlags.debug && (
          <Suspense fallback={null}>
            <LazyDebugOverlay />
          </Suspense>
        )}
      </main>
    </MotionConfig>
  );
}
