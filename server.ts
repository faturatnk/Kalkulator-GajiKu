import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  // Pastikan manifest, service worker, dan ikon PWA dapat dibaca oleh validator/PWABuilder saat di-deploy publik
  app.use((req, res, next) => {
    if (
      req.path === '/manifest.webmanifest' ||
      req.path === '/sw.js' ||
      req.path.endsWith('.png') ||
      req.path === '/icon.svg'
    ) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    next();
  });

  if (!IS_PROD) {
    app.get('/manifest.webmanifest', (_req, res) => {
      res.setHeader('Content-Type', 'application/manifest+json');
      res.setHeader('Cache-Control', 'no-cache');
      res.json({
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
      });
    });

    app.get('/sw.js', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(
        "self.addEventListener('install', () => self.skipWaiting());\nself.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));\n"
      );
    });
  }

  app.get('/api/apk-proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const rawFileName =
      typeof req.query.fileName === 'string'
        ? req.query.fileName.trim()
        : 'Kalkulator-GajiKu.apk';
    const safeFileName =
      rawFileName.replace(/[^a-zA-Z0-9._-]/g, '-') || 'Kalkulator-GajiKu.apk';

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      res.status(400).json({ error: 'URL APK tidak valid.' });
      return;
    }

    const host = parsedUrl.hostname.toLowerCase();
    const isAllowedGithubHost =
      parsedUrl.protocol === 'https:' &&
      ((host === 'github.com' &&
        parsedUrl.pathname.includes('/releases/download/')) ||
        host === 'objects.githubusercontent.com' ||
        host === 'release-assets.githubusercontent.com');

    if (!isAllowedGithubHost) {
      res.status(403).json({ error: 'Sumber unduhan APK tidak diizinkan.' });
      return;
    }

    try {
      const upstream = await fetch(parsedUrl.toString(), {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'User-Agent': 'Kalkulator-GajiKu-Updater',
          Accept: 'application/vnd.android.package-archive, application/octet-stream, */*',
        },
      });

      if (!upstream.ok || !upstream.body) {
        res
          .status(upstream.status || 502)
          .json({ error: 'Gagal mengambil file APK dari server rilis.' });
        return;
      }

      const contentLength = upstream.headers.get('content-length');
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeFileName}"`
      );
      if (contentLength) {
        res.setHeader('Content-Length', contentLength);
      }
      res.setHeader('Cache-Control', 'no-store');

      const reader = upstream.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          res.write(Buffer.from(value));
        }
      }
      res.end();
    } catch {
      if (!res.headersSent) {
        res.status(502).json({ error: 'Koneksi ke server rilis gagal.' });
      } else {
        res.end();
      }
    }
  });

  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Kalkulator GajiKu server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
