import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import { CreateRoomPayload, RoomJoinPayload, RoomRules } from '@sam-loc/shared';
import { db } from './db.js';
import { RoomManager } from './roomManager.js';

const PORT = Number(process.env.PORT) || 3001;
const RAW_CORS = process.env.CORS_ORIGIN || '*';
const ALLOWED_ORIGINS =
  RAW_CORS === '*'
    ? '*'
    : RAW_CORS.split(',')
        .map((s) => s.trim())
        .filter(Boolean);

const app = express();
app.use(
  cors({
    origin: ALLOWED_ORIGINS,
    methods: ['GET', 'POST'],
  })
);
app.use(express.json());

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: ALLOWED_ORIGINS,
    methods: ['GET', 'POST'],
  },
  pingInterval: 15000,
  pingTimeout: 20000,
});

const roomManager = new RoomManager(io);

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'sam-loc-server',
    database: db.isEnabled() ? 'postgresql' : 'in-memory',
    ...roomManager.getStats(),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/matches', async (_req, res) => {
  const matches = await db.getRecentRounds(20);
  res.json({
    databaseEnabled: db.isEnabled(),
    matches,
  });
});

io.on('connection', (socket) => {
  socket.on('room:create', (payload: CreateRoomPayload, ack) => {
    roomManager.handleCreateRoom(socket, payload, ack);
  });

  socket.on('room:join', (payload: RoomJoinPayload, ack) => {
    roomManager.handleJoinRoom(socket, payload, ack);
  });

  socket.on('room:updateRules', (partial: Partial<RoomRules>, ack) => {
    roomManager.handleUpdateRules(socket, partial, ack);
  });

  socket.on('room:leave', () => {
    roomManager.handleLeaveRoom(socket);
  });

  socket.on('room:kick', (payload: { targetPlayerId: string }, ack) => {
    roomManager.handleKickPlayer(socket, payload?.targetPlayerId, ack);
  });

  socket.on('game:start', (ack) => {
    roomManager.handleStartGame(socket, ack);
  });

  socket.on('game:sam', (payload: { action: 'sam' | 'pass' }, ack) => {
    roomManager.handleSamResponse(socket, payload?.action, ack);
  });

  socket.on('game:play', (payload: { cardIds: string[] }, ack) => {
    roomManager.handlePlayCards(socket, payload?.cardIds ?? [], ack);
  });

  socket.on('game:pass', (ack) => {
    roomManager.handlePassTurn(socket, ack);
  });

  socket.on('chat:send', (payload: { text: string }) => {
    if (typeof payload?.text === 'string') {
      roomManager.handleChat(socket, payload.text);
    }
  });

  socket.on('disconnect', () => {
    roomManager.handleDisconnect(socket);
  });
});

async function bootstrap() {
  await db.init();
  httpServer.listen(PORT, () => {
    console.log(`[Server] Sâm Lốc WebSocket server listening on port ${PORT}`);
  });
}

void bootstrap();
