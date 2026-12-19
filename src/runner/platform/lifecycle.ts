// Pause the run + silence audio when the page is hidden/backgrounded; handle context loss and fullscreen exit.
import { sound } from '../../audio/sound';
import { useRunStore } from '../state/store';
import { isFullscreen, onFullscreenChange } from './fullscreen';
import { isLandscapeTouch, onOrientation } from './orientation';
import { usePlatform } from './platformStore';

export function pauseRun(): void {
  const st = useRunStore.getState();
  if (st.screen === 'run' && !st.paused) st.patch({ paused: true });
}

/** Installs every listener once. Returns a cleanup. */
export function installLifecycle(): () => void {
  const offs: Array<() => void> = [];
  const on = <K extends keyof WindowEventMap>(t: K, fn: (e: WindowEventMap[K]) => void) => { window.addEventListener(t, fn); offs.push(() => window.removeEventListener(t, fn)); };

  const hide = () => { pauseRun(); sound.suspend(); };
  const show = () => { if (!document.hidden) sound.resumeContext(); };
  document.addEventListener('visibilitychange', () => (document.hidden ? hide() : show()));
  on('pagehide', hide);
  on('pageshow', show);

  const orient = () => { const l = isLandscapeTouch(); usePlatform.getState().set({ landscape: l }); if (l) pauseRun(); };
  orient();
  offs.push(onOrientation(orient));

  let wasFs = isFullscreen();
  offs.push(onFullscreenChange(() => { const f = isFullscreen(); if (wasFs && !f) pauseRun(); wasFs = f; }));

  // webglcontextlost does not bubble: capture it on window. preventDefault allows a restore; we offer a reload instead.
  window.addEventListener('webglcontextlost', (e) => { e.preventDefault(); pauseRun(); usePlatform.getState().set({ contextLost: true }); }, true);
  return () => offs.forEach((f) => f());
}
