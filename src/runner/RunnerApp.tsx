// Runner root: canvas + input + debug HUD + crash/restart. ?seed=123 fixes the city, ?debug=1 shows hitboxes.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { VI } from '../content/vi';
import { BUDGET, CAMERA } from './config/tuning';
import { attachInput } from './input/gestures';
import { DebugHud } from './scene/DebugHud';
import { RunnerScene } from './scene/RunnerScene';
import type { WorldView } from './scene/WorldView';
import { RunSim } from './state/RunSim';
import { findJunction } from './state/segment';
import { useRunStore } from './state/store';

function params() {
  const q = new URLSearchParams(window.location.search);
  const seed = Number(q.get('seed'));
  return { seed: Number.isFinite(seed) && q.has('seed') ? seed : (Date.now() % 100000), debug: q.get('debug') === '1' };
}

export default function RunnerApp() {
  const { seed, debug } = useMemo(params, []);
  const sim = useMemo(() => new RunSim(seed), [seed]);
  const worldRef = useRef<WorldView | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const screen = useRunStore((s) => s.screen);
  const reason = useRunStore((s) => s.crashReason);

  useEffect(() => {
    sim.onCrash = (r) => useRunStore.getState().crashed(r);
    const off = attachInput(boxRef.current!, (a) => sim.input(a));
    (window as unknown as { __runner: unknown }).__runner = {
      sim, seed, findJunction: (want: { left: boolean; straight: boolean; right: boolean }) => findJunction(sim.seed, sim.seg.far, want),
      pieceIds: () => worldRef.current?.pieceIds() ?? [], restart,
    };
    return off;
  }, [sim, seed]); // eslint-disable-line react-hooks/exhaustive-deps

  const restart = useCallback(() => { sim.reset(); useRunStore.getState().restarted(); }, [sim]);
  const onWorld = useCallback((w: WorldView) => { worldRef.current = w; }, []);

  return (
    <div ref={boxRef} style={{ position: 'fixed', inset: 0, touchAction: 'none' }}>
      <Canvas dpr={[1, BUDGET.dprCap]} camera={{ fov: CAMERA.fov, near: 0.1, far: CAMERA.far }} gl={{ antialias: false, powerPreference: 'high-performance' }}>
        <RunnerScene sim={sim} debug={debug} onWorld={onWorld} />
      </Canvas>
      <DebugHud />
      {screen === 'crashed' && (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
          <div className="ticket" style={{ background: 'var(--color-paper)', padding: 'var(--space-4)', borderRadius: 'var(--radius-plate)', boxShadow: 'var(--shadow-lift)', textAlign: 'center', minWidth: 220 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, color: 'var(--color-stamp)', fontWeight: 800 }}>{reason ? VI.runner.crashed[reason] : ''}</div>
            <button data-testid="restart" onPointerDown={(e) => e.stopPropagation()} onClick={restart}
              style={{ marginTop: 'var(--space-3)', minHeight: 'var(--tap)', padding: '0 var(--space-4)', background: 'var(--color-ink)', color: 'var(--color-paper-hi)', border: 0, borderRadius: 'var(--radius-tag)', fontSize: 18, fontWeight: 700 }}>
              {VI.runner.restart}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
