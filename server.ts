import http from 'http';
import path from 'path';
import fs from 'fs';
import express from 'express';
import dotenv from 'dotenv';
import { WebSocketServer } from 'ws';
import { ZipArchive } from 'archiver';
import { MultiplayerRoomManager } from './server/rooms';

dotenv.config();

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  const roomManager = new MultiplayerRoomManager();
  roomManager.start();

  // REST Health & Live Room Discovery
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'nightfall-multiplayer',
      ...roomManager.getStats(),
      timestamp: Date.now(),
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({
      rooms: roomManager.getPublicRooms(),
    });
  });

  // Real full-project ZIP export endpoint
  app.get('/api/download-project', (req, res) => {
    const projectRoot = process.cwd();
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="nightfall-oxirgi-signal.zip"',
    );

    const archive = new ZipArchive({ zlib: { level: 6 } });
    archive.on('error', () => {
      if (!res.headersSent) {
        res.status(500).json({ error: 'ZIP yaratishda xatolik yuz berdi.' });
      }
    });
    archive.pipe(res);

    const skipDirs = new Set(['node_modules', 'dist', '.git', '.cache']);
    const entries = fs.readdirSync(projectRoot, { withFileTypes: true });
    for (const entry of entries) {
      if (skipDirs.has(entry.name)) continue;
      if (entry.name.startsWith('.env') && entry.name !== '.env.example') continue;
      const fullPath = path.join(projectRoot, entry.name);
      if (entry.isDirectory()) {
        archive.directory(fullPath, entry.name);
      } else {
        archive.file(fullPath, { name: entry.name });
      }
    }

    res.on('close', () => {
      if (!res.writableEnded) {
        archive.abort();
      }
    });

    void archive.finalize();
  });

  // WebSocket Multiplayer Server mounted on same HTTP server (/ws)
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (socket) => {
    socket.on('message', (data) => {
      const text = typeof data === 'string' ? data : data.toString('utf8');
      roomManager.handleMessage(socket, text);
    });
    socket.on('close', () => {
      roomManager.handleDisconnect(socket);
    });
    socket.on('error', () => {
      roomManager.handleDisconnect(socket);
    });
  });

  // Dev Vite middleware OR static production dist
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd && !fs.existsSync(path.join(distDir, 'index.html'))) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(port, '0.0.0.0', () => {
    console.log(`NIGHTFALL server ready on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NIGHTFALL server:', err);
  process.exit(1);
});
