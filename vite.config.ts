import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import {academyApiPlugin} from './server/apiPlugin.ts';
import {computeSourceSnapshot} from './server/buildFingerprint.ts';

function readAppVersion(): string {
  try {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    if (typeof pkg?.version === 'string' && pkg.version && pkg.version !== '0.0.0') {
      return pkg.version;
    }
  } catch {
    // fallback
  }
  return '2.1.0';
}

export default defineConfig(({command}) => {
  const appVersion = readAppVersion();
  const initialSnapshot = computeSourceSnapshot(process.cwd(), {useCache: false});
  const buildTime =
    command === 'build' ? new Date().toISOString() : initialSnapshot.latestModifiedAt;
  const buildFingerprint = initialSnapshot.fingerprint;
  const semverParts = appVersion.split('.').map((p) => Number.parseInt(p, 10) || 0);
  const buildNumber =
    (semverParts[0] || 0) * 10000 + (semverParts[1] || 0) * 100 + (semverParts[2] || 0);

  return {
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
      __APP_BUILD_TIME__: JSON.stringify(buildTime),
      __APP_BUILD_FINGERPRINT__: JSON.stringify(buildFingerprint),
    },
    plugins: [
      react(),
      tailwindcss(),
      academyApiPlugin(),
      {
        name: 'castindo-version-manifest',
        transformIndexHtml(html) {
          const snapshot =
            command === 'build'
              ? {fingerprint: buildFingerprint, latestModifiedAt: buildTime}
              : computeSourceSnapshot(process.cwd());
          const metaTags = `<meta name="cfa-build-time" content="${snapshot.latestModifiedAt}" />\n    <meta name="cfa-build-fingerprint" content="${snapshot.fingerprint}" />`;
          return html.replace('</head>', `    ${metaTags}\n  </head>`);
        },
        generateBundle() {
          this.emitFile({
            type: 'asset',
            fileName: 'version.json',
            source: JSON.stringify(
              {
                version: appVersion,
                buildNumber,
                buildTime,
                buildFingerprint,
                environment: 'production',
              },
              null,
              2
            ),
          });
        },
      },
      VitePWA({
        registerType: 'prompt',
        includeAssets: [
          'logo.png',
          'favicon.png',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'isdn-logo.png',
          'isdn-logo-light.png',
        ],
        manifest: {
          id: '/',
          name: 'ISDN TRAINING MONITORING',
          short_name: 'ISDN CFA',
          description:
            'ISDN TRAINING MONITORING — Sistem pemantauan performa fisik, presensi, beban latihan, dan evaluasi Castindo Football Academy.',
          theme_color: '#0F2744',
          background_color: '#0A1B30',
          display: 'standalone',
          orientation: 'any',
          start_url: '/',
          scope: '/',
          lang: 'id',
          categories: ['sports', 'education', 'productivity'],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          navigateFallback: null,
          globPatterns: ['**/*.{js,css,ico,png,svg,woff,woff2}'],
          runtimeCaching: [
            // Always try network first for HTML navigations so fresh build fingerprints load on open
            {
              urlPattern: ({ request }) => request.mode === 'navigate',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'cfa-html-navigation',
                networkTimeoutSeconds: 4,
              },
            },
            // Cross-origin Firebase/Google APIs and /api/* are intentionally omitted here so the
            // Service Worker never intercepts live Firestore channels or Auth flows.
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
          suppressWarnings: true,
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve('.'),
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
