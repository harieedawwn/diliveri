// Minimap (spec v2 §6): canvas redrawn ~20 fps from refs, not React state. Press-and-hold enlarges it and slows world time;
// the wrapper carries data-no-swipe so the gesture layer never turns this finger into a swipe.
import { useCallback, useEffect, useRef, useState } from 'react';
import { VI } from '../../content/vi';
import { MINIMAP } from '../config/navTuning';
import { drawMinimap } from '../nav/drawMinimap';
import { navFor } from '../nav/feed';
import type { Game } from '../systems/Game';
import { useRunStore } from '../state/store';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const mapSize = (big: boolean): number => (big
  ? Math.min(MINIMAP.bigMaxPx, window.innerWidth * MINIMAP.bigWidthFrac)
  : clamp(window.innerWidth * MINIMAP.smallWidthFrac, MINIMAP.smallMinPx, MINIMAP.smallMaxPx));

export function Minimap({ game }: { game: Game }) {
  const pos = useRunStore((s) => s.minimapPos);
  const [big, setBig] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null);
  const bigRef = useRef(false);
  const timer = useRef(0);
  const holdId = useRef(-1);

  const release = useCallback(() => {
    window.clearTimeout(timer.current); holdId.current = -1; bigRef.current = false; game.timeScale = 1; setBig(false);
  }, [game]);
  const press = (e: React.PointerEvent) => {
    if (holdId.current !== -1) return;
    holdId.current = e.pointerId; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    bigRef.current = true; game.timeScale = MINIMAP.holdTimeScale; setBig(true);
    window.clearTimeout(timer.current); timer.current = window.setTimeout(release, MINIMAP.holdAutoCloseSeconds * 1000);
  };
  const lift = (e: React.PointerEvent) => { if (e.pointerId === holdId.current) release(); };
  useEffect(() => release, [release]); // leaving the run (crash, pause to main) restores world time

  useEffect(() => {
    const sim = game.sim, feed = navFor(sim), c = cv.current!;
    const g = c.getContext('2d')!;
    let raf = 0, last = 0, px = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last < 1000 / MINIMAP.redrawHz) return;
      last = t;
      const size = Math.round(mapSize(bigRef.current)), dpr = Math.min(2, window.devicePixelRatio || 1);
      const want = Math.round(size * dpr);
      if (px !== want) { px = want; c.width = want; c.height = want; }
      g.setTransform(want / size, 0, 0, want / size, 0, 0);
      const plan = feed.refresh();
      drawMinimap(g, size, { seed: sim.seed, x: sim.x, z: sim.z, yaw: sim.yaw, speed: sim.speed, big: bigRef.current, dest: sim.dest, route: plan.nodes });
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [game]);

  return (
    <div className={`ui-map ui-map-${pos} ${big ? 'big' : ''}`} data-no-swipe data-testid="minimap" data-big={big ? '1' : '0'} role="img" aria-label={VI.runner.nav.map}
      onPointerDown={press} onPointerUp={lift} onPointerCancel={lift} onLostPointerCapture={lift} onContextMenu={(e) => e.preventDefault()}>
      <canvas ref={cv} />
    </div>
  );
}
