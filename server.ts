import express from 'express';
import http from 'http';
import path from 'path';
import { WebSocketServer } from 'ws';
import { createServer as createViteServer } from 'vite';
import type { GameType } from './src/shared/types.js';
import { persistence } from './server/persistence.js';
import { MAX_CCU, RoomManager } from './server/roomManager.js';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 128 * 1024 });
  const roomManager = new RoomManager();

  // REST API endpoints
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      ccu: roomManager.getCcu(),
      maxCcu: MAX_CCU,
      rooms: roomManager.getActiveRoomCount(),
      serverTime: Date.now(),
    });
  });

  app.post('/api/guest/session', (req, res) => {
    const body = req.body as {
      guestId?: unknown;
      sessionToken?: unknown;
      nickname?: unknown;
      avatarId?: unknown;
      avatarColor?: unknown;
    };

    const nickname = typeof body?.nickname === 'string' ? body.nickname : '';
    const guestId = typeof body?.guestId === 'string' ? body.guestId : undefined;
    const sessionToken = typeof body?.sessionToken === 'string' ? body.sessionToken : undefined;
    const avatarId = typeof body?.avatarId === 'string' ? body.avatarId : undefined;
    const avatarColor = typeof body?.avatarColor === 'string' ? body.avatarColor : undefined;

    const session = persistence.createOrUpdateGuest({
      guestId,
      sessionToken,
      nickname,
      avatarId,
      avatarColor,
    });
    res.json(session);
  });

  app.get('/api/leaderboard', (req, res) => {
    const rawGame = String(req.query.game ?? 'all');
    const validGames: Array<GameType | 'all'> = [
      'all',
      'rps',
      'caro',
      'oanquan',
      'chess',
      'draw',
    ];
    const game = validGames.includes(rawGame as GameType | 'all')
      ? (rawGame as GameType | 'all')
      : 'all';
    const entries = persistence.getLeaderboard(game, 50);
    res.json({ game, entries });
  });

  app.get('/api/history/:guestId', (req, res) => {
    const guestId = String(req.params.guestId ?? '');
    if (!/^g_[a-f0-9]{16}$/.test(guestId)) {
      res.status(400).json({ error: 'Invalid guestId' });
      return;
    }
    res.json({ matches: persistence.getPlayerHistory(guestId, 20) });
  });

  // WebSocket handling
  wss.on('connection', (ws) => {
    const accepted = roomManager.handleConnection(ws);
    if (!accepted) {
      ws.close(1013, 'Server full');
      return;
    }

    ws.on('message', (data) => {
      roomManager.handleMessage(ws, data.toString('utf-8'));
    });

    ws.on('close', () => {
      roomManager.handleDisconnect(ws);
    });

    ws.on('error', () => {
      roomManager.handleDisconnect(ws);
    });
  });

  // Vite middleware in dev, static dist in production
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const shutdown = () => {
    roomManager.destroy();
    persistence.flushNow();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Ky Dai Arcade server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
