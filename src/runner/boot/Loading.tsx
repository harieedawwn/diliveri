// Loading screen (spec v5): kit logo + a thin progress bar on cream. The bar eases toward the real progress (transform only).
import { useEffect, useRef } from 'react';
import { VI } from '../../content/vi';
import { KitIcon } from '../ui/KitIcon';
import { useBoot } from './bootStore';

export function Loading({ state }: { state: 'enter' | 'exit' }) {
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    let raf = 0, shown = 0;
    const loop = () => {
      const p = useBoot.getState().progress;
      shown += (p - shown) * 0.18;
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, shown + 0.0005).toFixed(4)})`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="ui-loading" data-testid="loading" data-state={state} role="progressbar" aria-label={VI.runner.loading} aria-busy={state === 'enter'}>
      <KitIcon name="logo" size={104} alt={VI.brand} className="ui-loading-logo" />
      <span className="ui-loading-track"><i ref={bar} /></span>
    </div>
  );
}
