import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  const isSingleFile = process.env.SINGLE_FILE === 'true';

  return {
    publicDir: isSingleFile ? (false as const) : 'public',
    plugins: [
      react(),
      tailwindcss(),
      ...(isSingleFile
        ? [
            {
              name: 'standalone-singlefile-offline',
              resolveId(id: string) {
                if (id === 'virtual:pwa-register') {
                  return '\0virtual:pwa-register';
                }
                return null;
              },
              load(id: string) {
                if (id === '\0virtual:pwa-register') {
                  return 'export function registerSW() { return () => Promise.resolve(); }';
                }
                return null;
              },
              transformIndexHtml(html: string) {
                const iconSvgPath = path.resolve(import.meta.dirname, 'public/icon.svg');
                const inlineIconLink = fs.existsSync(iconSvgPath)
                  ? `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(
                      fs.readFileSync(iconSvgPath, 'utf-8').replace(/\s+/g, ' ').trim()
                    )}" />`
                  : '';

                return html
                  .replace(/<link[^>]*href="\/apple-touch-icon\.png"[^>]*>\s*/gi, '')
                  .replace(/<link[^>]*href="\/pwa-192x192\.png"[^>]*>\s*/gi, '')
                  .replace(/<link[^>]*href="\/icon\.svg"[^>]*>\s*/gi, inlineIconLink ? `${inlineIconLink}\n    ` : '');
              },
            },
            viteSingleFile(),
          ]
        : [
            VitePWA({
              registerType: 'autoUpdate',
              includeAssets: [
                'icon.svg',
                'logo-kg.png',
                'apple-touch-icon.png',
                'pwa-192x192.png',
                'pwa-512x512.png',
                'pwa-maskable-512x512.png',
              ],
              manifest: {
                id: '/',
                name: 'Kalkulator GajiKu',
                short_name: 'Kalkulator GajiKu',
                description:
                  'Kalkulator pendapatan bulanan otomatis untuk menghitung gaji pokok, tunjangan, lemburan, bonus, potongan, simulasi THR & PKWT, dan slip gaji PDF.',
                theme_color: '#ffffff',
                background_color: '#f5faff',
                display: 'standalone',
                orientation: 'portrait-primary',
                lang: 'id',
                dir: 'ltr',
                start_url: '/',
                scope: '/',
                categories: ['finance', 'productivity', 'utilities'],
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
                maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
                globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,ttf}'],
                navigateFallback: '/index.html',
                navigateFallbackDenylist: [/^\/api\//],
                runtimeCaching: [
                  {
                    urlPattern: /^\/api\/.*/i,
                    handler: 'NetworkOnly',
                  },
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
                // Disable SW dev-mode HMR messaging to avoid Vite 8 SendBeforeConnectError on startup
                enabled: false,
                type: 'module',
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
                const distDir = path.resolve(import.meta.dirname, 'dist');
                const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
                const distAssets = path.resolve(distDir, 'src/assets');
                if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
                  fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
                }
              },
            },
          ]),
    ],
    define: {
      'import.meta.env.VITE_SINGLE_FILE': JSON.stringify(
        isSingleFile ? 'true' : 'false'
      ),
    },
    build: isSingleFile
      ? {
          outDir: 'dist-html',
          emptyOutDir: true,
        }
      : undefined,
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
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
