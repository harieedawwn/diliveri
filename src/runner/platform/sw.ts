// Service worker registration (vite-plugin-pwa, autoUpdate). Harmless where unsupported (iOS WKWebView) or in dev.
export function registerSW(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  void import('virtual:pwa-register').then((m) => m.registerSW({ immediate: true })).catch(() => { /* blocked */ });
}
