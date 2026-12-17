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
  let id = -1, sx = 0, sy = 0, st = 0, fired = false, maxDrift = 0;
  let lastTapT = -1e9, lastTapX = 0, lastTapY = 0;
  const down = (e: PointerEvent) => {
    if ((e.target as Element | null)?.closest?.('button')) return; // UI buttons keep their own clicks
    if (id !== -1 && e.pointerId !== id) return;
    id = e.pointerId; sx = e.clientX; sy = e.clientY; st = e.timeStamp; fired = false; maxDrift = 0;
    el.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== id || fired) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    const ax = Math.abs(dx), ay = Math.abs(dy);
    maxDrift = Math.max(maxDrift, ax, ay);
    if (e.timeStamp - st > INPUT.swipeMaxMs || Math.max(ax, ay) < INPUT.swipeMinPx) return;
    fired = true; lastTapT = -1e9; // a swipe breaks a double-tap in progress
    emit(ax > ay ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'jump' : 'slide');
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = -1;
    if (fired || maxDrift >= INPUT.doubleTapDriftPx) return;
    const near = Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < INPUT.doubleTapDriftPx * 2;
    if (e.timeStamp - lastTapT < INPUT.doubleTapMs && near) { emit('uturn'); lastTapT = -1e9; return; }
    lastTapT = e.timeStamp; lastTapX = e.clientX; lastTapY = e.clientY;
  };
  const cancel = (e: PointerEvent) => { if (e.pointerId === id) id = -1; };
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
