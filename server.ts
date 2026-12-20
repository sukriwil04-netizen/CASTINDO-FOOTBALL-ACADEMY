import 'dotenv/config';
import express from 'express';
import http from 'http';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { academyApiMiddleware } from './server/apiPlugin.ts';
import { getDeployedBuildMetadata } from './server/versionStore.ts';
import viteConfigFn from './vite.config.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = 3000;
  const isProd = process.env.NODE_ENV === 'production';

  // Parse JSON and urlencoded payloads
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Mount API middleware first so all /api/* requests are processed by the academy backend
  app.use(academyApiMiddleware);

  // Serve /version.json directly without cache so PWA/browser clients always inspect hosting build state
  app.get('/version.json', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.json(getDeployedBuildMetadata(__dirname));
  });

  // Serve static assets from public folder (logos, favicons, attachments)
  const publicPath = path.resolve(__dirname, 'public');
  if (fs.existsSync(publicPath)) {
    app.use(express.static(publicPath));
  }

  const attachViteMiddleware = async () => {
    const resolvedViteConfig =
      typeof viteConfigFn === 'function'
        ? await viteConfigFn({
            command: 'serve',
            mode: isProd ? 'production' : 'development',
          })
        : viteConfigFn;

    const vite = await createViteServer({
      ...resolvedViteConfig,
      configFile: false,
      server: {
        ...(resolvedViteConfig.server || {}),
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  };

  if (!isProd) {
    // Development mode: attach Vite dev server middleware without HMR, binding WS cleanly to httpServer (port 3000)
    await attachViteMiddleware();
  } else {
    // Production mode: serve built assets from dist
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(
        express.static(distPath, {
          setHeaders: (res, filePath) => {
            if (
              filePath.endsWith('index.html') ||
              filePath.endsWith('sw.js') ||
              filePath.endsWith('registerSW.js') ||
              filePath.endsWith('manifest.webmanifest') ||
              filePath.endsWith('version.json')
            ) {
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
              res.setHeader('Pragma', 'no-cache');
              res.setHeader('Expires', '0');
            }
          },
        })
      );
      app.get('*', (req, res) => {
        if (req.path.startsWith('/api')) {
          return res.status(404).json({ error: 'Endpoint API tidak ditemukan' });
        }
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.sendFile(path.resolve(distPath, 'index.html'));
      });
    } else {
      // Fallback if dist hasn't been built yet
      await attachViteMiddleware();
    }
  }

  const server = httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[CASTINDO CFA] Server running on http://0.0.0.0:${PORT} (${
        isProd ? 'production' : 'development'
      })`
    );
  });

  server.on('error', (err: any) => {
    if (err.code === 'EADDRINUSE') {
      console.warn(`[CASTINDO CFA] Port ${PORT} temporarily in use, retrying in 1s...`);
      setTimeout(() => {
        try {
          server.close();
        } catch {}
        server.listen(PORT, '0.0.0.0');
      }, 1000);
    } else {
      console.error('[CASTINDO CFA] Server error:', err);
    }
  });

  process.on('SIGTERM', () => {
    server.close(() => process.exit(0));
  });
  process.on('SIGINT', () => {
    server.close(() => process.exit(0));
  });
}

startServer().catch((err) => {
  console.error('[CASTINDO CFA] Fatal error during server startup:', err);
  process.exit(1);
});
