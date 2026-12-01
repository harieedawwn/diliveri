import { Suspense, lazy, useEffect, useMemo } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import { GameScene } from './game/GameScene';
import { inputManager } from './game/input';
import { useGameStore } from './game/store';
import { HUD } from './ui/HUD';
import { OrderAppModal } from './ui/OrderAppModal';
import { PackingModal } from './ui/PackingModal';
import { PauseModal } from './ui/PauseModal';
import { ResultModal } from './ui/ResultModal';
import { StartScreen } from './ui/StartScreen';
import { TouchControls } from './ui/TouchControls';

const LazyDebugOverlay = lazy(() => import('./ui/DebugOverlay'));

export default function App() {
  const phase = useGameStore((s) => s.phase);
  const orderAppOpen = useGameStore((s) => s.orderAppOpen);
  const packingOpen = useGameStore((s) => s.packingOpen);

  const queryFlags = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      debug: params.has('debug'),
      autostart: params.get('autostart') === '1',
    };
  }, []);

  // Attach global keyboard input and honor ?autostart=1
  useEffect(() => {
    document.body.dataset.state = useGameStore.getState().phase;
    const detachInput = inputManager.attach();

    if (queryFlags.autostart && useGameStore.getState().phase === 'title') {
      useGameStore.getState().startShift();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const store = useGameStore.getState();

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
        } else if (store.phase === 'playing') {
          store.setPaused(true);
        } else if (store.phase === 'paused') {
          store.setPaused(false);
        }
        return;
      }

      if (e.code === 'Tab' && store.phase === 'playing' && store.activeZone === 'neighbourhood') {
        e.preventDefault();
        if (store.packingOpen) store.closePacking();
        else if (store.orderAppOpen) store.closeOrderApp();
        else store.openOrderApp();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      detachInput();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [queryFlags.autostart]);

  return (
    <MotionConfig reducedMotion="user">
      <main className="relative w-full h-[100dvh] overflow-hidden select-none">
        {/* Persistent 3D viewport mounted once outside UI overlays */}
        <GameScene />

        {/* Title Screen */}
        <AnimatePresence>{phase === 'title' && <StartScreen />}</AnimatePresence>

        {/* Active Gameplay HUD & Touch Controls */}
        {phase === 'playing' && (
          <>
            <HUD />
            {!orderAppOpen && !packingOpen && <TouchControls />}
          </>
        )}

        {/* In-game Diliveri Order Phone App */}
        <AnimatePresence>
          {phase === 'playing' && orderAppOpen && <OrderAppModal />}
        </AnimatePresence>

        {/* 4-Slot Carrying Grid ("Xếp lên khoang") */}
        <AnimatePresence>
          {phase === 'playing' && packingOpen && <PackingModal />}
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
