// Environment detection (spec v6 "Platform shell"). Pure reads of navigator/window; every call is safe in SSR/tests.
const ua = (): string => (typeof navigator === 'undefined' ? '' : navigator.userAgent || '');

export const isZalo = (u: string = ua()): boolean => /zalo/i.test(u);
export const isFbIab = (u: string = ua()): boolean => /FBAN|FBAV|FB_IAB|Messenger/i.test(u);
export const isInApp = (u: string = ua()): boolean => isZalo(u) || isFbIab(u);
export const isIOS = (u: string = ua()): boolean =>
  /iPad|iPhone|iPod/.test(u) || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = (): boolean =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches === true || (navigator as Navigator & { standalone?: boolean }).standalone === true);
export const isCoarse = (): boolean => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;

/** Tiny persisted flags (dismissed banners). Every access is try/catch: storage can be blocked in WebViews. */
export function flag(key: string): boolean { try { return localStorage.getItem(`diliveri.platform.${key}`) === '1'; } catch { return false; } }
export function setFlag(key: string): void { try { localStorage.setItem(`diliveri.platform.${key}`, '1'); } catch { /* private mode */ } }
