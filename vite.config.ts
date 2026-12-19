import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

// patch-test comment
export default defineConfig(() => {
  return {
    // GitHub Pages serves at /diliveri/; CI sets BASE_PATH. Local dev stays at '/'.
    base: process.env.BASE_PATH || '/',
    plugins: [
      react(),
      tailwindcss(),
      // Service worker (P26): no precache; runtime caching only. Hashed build assets + GLB/WASM/fonts/images are CacheFirst,
      // index.html (navigations) NetworkFirst, so a new deploy is picked up on the next online load (skipWaiting + clientsClaim).
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false,
        manifest: false, // public/manifest.webmanifest is linked from index.html
        workbox: {
          globPatterns: [],
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          navigateFallback: null,
          runtimeCaching: [
            { urlPattern: ({request}: {request: Request}) => request.mode === 'navigate', handler: 'NetworkFirst', options: {cacheName: 'dlv-pages', networkTimeoutSeconds: 4} },
            { urlPattern: /\.(?:js|css|glb|wasm|woff2?|webp|png|json)$/i, handler: 'CacheFirst', options: {cacheName: 'dlv-assets', expiration: {maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 60}, cacheableResponse: {statuses: [0, 200]}} },
          ],
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
