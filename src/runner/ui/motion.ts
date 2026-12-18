// One small motion helper for the runner UI (spec v3 "Motion rules"): WAAPI on transform + opacity only,
// ease-out to enter, ease-in to exit, 300–600 ms, count-ups 700–1200 ms. Reduced motion: crossfades only.
import { formatMoney } from '../../content/vi';

/** UI timing in ms (spec v3 motion rules; UI-only numbers, so they live beside the UI). */
export const MO = {
  enter: 420, exit: 280, stagger: 70, press: 110,
  hudOut: 300, // end of run: HUD fades out
  endAppear: 380, endPlusDelay: 420, endHold: 520, countUp: 950, endSettle: 320, endMoveUp: 600,
  endStart: 650, // fall plays + world stops before the money line shows
  toast: 1400,
  tickEvery: 75, // count-up tick sound spacing
} as const;
export const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
export const EASE_IN = 'cubic-bezier(0.55, 0, 0.75, 0.2)';

export const reducedMotion = (): boolean =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

type Frame = { transform?: string; opacity?: number };
/** Animate transform/opacity with WAAPI. Under reduced motion the transforms are dropped (crossfade only). */
export function animate(el: Element | null, frames: Frame[], ms: number, ease = EASE_OUT, delay = 0): Promise<void> {
  if (!el || typeof (el as HTMLElement).animate !== 'function') return Promise.resolve();
  const reduced = reducedMotion();
  const kf = frames.map((f) => (reduced ? { opacity: f.opacity ?? 1 } : f));
  const a = (el as HTMLElement).animate(kf as Keyframe[], { duration: ms, easing: ease, delay, fill: 'forwards' });
  return a.finished.then(() => undefined, () => undefined);
}

export const wait = (ms: number): Promise<void> => new Promise((r) => window.setTimeout(r, ms));

/** Ease-out count from `from` to `to`, writing money text straight into `el` (no React renders). */
export function countUp(el: HTMLElement | null, from: number, to: number, ms: number, onTick?: () => void): Promise<void> {
  return new Promise((done) => {
    if (!el) { done(); return; }
    const t0 = performance.now();
    let lastTick = -1e9;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      el.textContent = formatMoney(from + (to - from) * e);
      if (onTick && k < 1 && t - lastTick >= MO.tickEvery) { lastTick = t; onTick(); }
      if (k < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  });
}
