// The first tap (and every BẮT ĐẦU): fullscreen request + AudioContext resume, both synchronous inside the gesture.
import { sound } from '../../audio/sound';
import { requestFullscreen } from './fullscreen';

let done = false;
export function onUserGesture(): void {
  requestFullscreen();   // no-op when unsupported / already fullscreen; portrait lock chained inside
  sound.unlock();        // creates + resumes the one shared AudioContext
  if (!done) {
    done = true;
    try { (navigator as Navigator & { audioSession?: { type: string } }).audioSession && ((navigator as Navigator & { audioSession: { type: string } }).audioSession.type = 'playback'); } catch { /* unsupported */ }
  }
}
/** Capture-phase listener: runs before any React handler, still inside the user activation. */
export function installFirstTap(): () => void {
  const fn = (e: Event) => { if (!done || (e.target as HTMLElement | null)?.closest?.('[data-testid=run],[data-testid=resume]')) onUserGesture(); };
  window.addEventListener('pointerup', fn, true);
  return () => window.removeEventListener('pointerup', fn, true);
}
