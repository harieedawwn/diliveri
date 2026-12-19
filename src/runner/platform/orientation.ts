// Landscape on a touch device => "Xoay dọc để chơi" overlay + pause (spec v6).
import { isCoarse } from './env';

export function isLandscapeTouch(): boolean {
  if (typeof window === 'undefined' || !isCoarse()) return false;
  // The window decides (not screen.orientation: that reports the physical screen, which disagrees in emulation and split-screen).
  return window.innerWidth > window.innerHeight;
}
export function onOrientation(fn: () => void): () => void {
  const mq = window.matchMedia('(orientation: landscape)');
  mq.addEventListener?.('change', fn);
  screen.orientation?.addEventListener?.('change', fn);
  window.addEventListener('resize', fn);
  return () => { mq.removeEventListener?.('change', fn); screen.orientation?.removeEventListener?.('change', fn); window.removeEventListener('resize', fn); };
}
