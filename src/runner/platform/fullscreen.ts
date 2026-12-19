// Fullscreen + portrait lock: progressive enhancement, all errors swallowed (no lock in WebViews/iOS, no Fullscreen API on iOS).
type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitFullscreenEnabled?: boolean };

export const canFullscreen = (): boolean => typeof document !== 'undefined' && (document.fullscreenEnabled === true || (document as FsDoc).webkitFullscreenEnabled === true);
export const isFullscreen = (): boolean => typeof document !== 'undefined' && !!(document.fullscreenElement || (document as FsDoc).webkitFullscreenElement);

/** MUST be called synchronously inside a user gesture. Returns whether a request was made. */
export function requestFullscreen(): boolean {
  if (!canFullscreen() || isFullscreen()) return false;
  try {
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : (el.webkitRequestFullscreen?.(), undefined);
    void p?.then(lockPortrait, () => { /* refused */ });
    return true;
  } catch { return false; }
}
export function exitFullscreen(): void {
  try { void document.exitFullscreen?.(); } catch { /* ignore */ }
}
export function toggleFullscreen(): void { if (isFullscreen()) exitFullscreen(); else requestFullscreen(); }

export function lockPortrait(): void {
  try {
    const o = screen.orientation as ScreenOrientation & { lock?: (t: string) => Promise<void> };
    void o?.lock?.('portrait-primary')?.catch(() => { /* WebView / iOS: no lock */ });
  } catch { /* unsupported */ }
}
export function onFullscreenChange(fn: () => void): () => void {
  document.addEventListener('fullscreenchange', fn);
  document.addEventListener('webkitfullscreenchange', fn);
  return () => { document.removeEventListener('fullscreenchange', fn); document.removeEventListener('webkitfullscreenchange', fn); };
}
