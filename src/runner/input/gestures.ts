// Swipe / double-tap / keyboard -> runner actions (spec §3). Swipes fire on pointer move, not on release.
import { INPUT } from '../config/tuning';
import type { Action } from '../state/RunSim';

const KEYS: Record<string, Action> = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  KeyW: 'jump', ArrowUp: 'jump', Space: 'jump', KeyS: 'slide', ArrowDown: 'slide',
  KeyE: 'uturn', ShiftLeft: 'uturn', ShiftRight: 'uturn',
};

/** Attach input listeners to `el` (touch/mouse) and window (keys). Returns a detach function. */
export function attachInput(el: HTMLElement, emit: (a: Action) => void): () => void {
  // One track per finger, keyed by pointerId. Fingers that start on a button or a [data-no-swipe] element (minimap) get no track.
  interface Track { sx: number; sy: number; st: number; fired: boolean; maxDrift: number }
  const tracks = new Map<number, Track>();
  let lastTapT = -1e9, lastTapX = 0, lastTapY = 0;
  const down = (e: PointerEvent) => {
    if ((e.target as Element | null)?.closest?.('button, [data-no-swipe]')) return; // UI keeps its own pointers
    tracks.set(e.pointerId, { sx: e.clientX, sy: e.clientY, st: e.timeStamp, fired: false, maxDrift: 0 });
    try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    e.preventDefault();
  };
  const move = (e: PointerEvent) => {
    const t = tracks.get(e.pointerId);
    if (!t || t.fired) return;
    const dx = e.clientX - t.sx, dy = e.clientY - t.sy;
    const ax = Math.abs(dx), ay = Math.abs(dy);
    t.maxDrift = Math.max(t.maxDrift, ax, ay);
    // No time limit: a slow or stalled finger (busy phone frame, software GL) must still count. Distance alone decides.
    if (Math.max(ax, ay) < INPUT.swipeMinPx) return;
    t.fired = true; lastTapT = -1e9; // a swipe breaks a double-tap in progress
    emit(ax > ay ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'jump' : 'slide');
  };
  const up = (e: PointerEvent) => {
    const t = tracks.get(e.pointerId);
    if (!t) return;
    tracks.delete(e.pointerId);
    if (t.fired || t.maxDrift >= INPUT.doubleTapDriftPx || tracks.size > 0) return; // a tap while another finger is down is not a double-tap
    const near = Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < INPUT.doubleTapDriftPx * 2;
    if (e.timeStamp - lastTapT < INPUT.doubleTapMs && near) { emit('uturn'); lastTapT = -1e9; return; }
    lastTapT = e.timeStamp; lastTapX = e.clientX; lastTapY = e.clientY;
  };
  const cancel = (e: PointerEvent) => { tracks.delete(e.pointerId); };
  const key = (e: KeyboardEvent) => {
    const a = KEYS[e.code];
    if (!a || e.repeat) return;
    e.preventDefault();
    emit(a);
  };
  const block = (e: Event) => e.preventDefault();
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('contextmenu', block);
  el.addEventListener('touchmove', block, { passive: false });
  window.addEventListener('keydown', key);
  return () => {
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', cancel);
    el.removeEventListener('contextmenu', block);
    el.removeEventListener('touchmove', block);
    window.removeEventListener('keydown', key);
  };
}
