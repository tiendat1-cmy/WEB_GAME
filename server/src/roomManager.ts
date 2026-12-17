import { Server, Socket } from 'socket.io';
import { CreateRoomPayload, RoomJoinPayload, RoomRules } from '@sam-loc/shared';
import { GameRoomEngine } from './gameEngine.js';
import { db } from './db.js';

const CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

interface ManagedRoom {
  engine: GameRoomEngine;
  samTimer: NodeJS.Timeout | null;
  turnTimer: NodeJS.Timeout | null;
  cleanupTimer: NodeJS.Timeout | null;
  lastActivityAt: number;
}

export class RoomManager {
  private rooms = new Map<string, ManagedRoom>();
  private socketToRoom = new Map<string, string>();
  private io: Server;

  constructor(io: Server) {
    this.io = io;

    // Periodic sweep for abandoned empty/stale rooms
    setInterval(() => {
      const now = Date.now();
      for (const [code, managed] of this.rooms.entries()) {
        const anyConnected = managed.engine.players.some((p) => p.connected);
        if (!anyConnected && now - managed.lastActivityAt > 15 * 60 * 1000) {
          this.clearTimers(managed);
          this.rooms.delete(code);
        }
      }
    }, 60_000);
  }

  private generateRoomCode(): string {
    for (let attempt = 0; attempt < 20; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return `RM${Date.now().toString(36).toUpperCase().slice(-4)}`;
  }

  public getStats() {
    let totalPlayers = 0;
    for (const r of this.rooms.values()) {
      totalPlayers += r.engine.players.filter((p) => p.connected).length;
    }
    return {
      activeRooms: this.rooms.size,
      connectedPlayers: totalPlayers,
    };
  }

  public handleCreateRoom(
    socket: Socket,
    payload: CreateRoomPayload,
    ack?: (res: { ok: boolean; roomCode?: string; playerToken?: string; error?: string }) => void
  ): void {
    // Leave previous room if any
    this.leaveCurrentRoomExplicitly(socket);

    const roomCode = this.generateRoomCode();
    const engine = new GameRoomEngine(roomCode, payload.rules);
    const managed: ManagedRoom = {
      engine,
      samTimer: null,
      turnTimer: null,
      cleanupTimer: null,
      lastActivityAt: Date.now(),
    };
    this.rooms.set(roomCode, managed);

    const joined = engine.addPlayer({
      name: payload.playerName,
      avatar: payload.avatar,
      socketId: socket.id,
    });

    if (!joined.ok || !joined.player) {
      this.rooms.delete(roomCode);
      ack?.({ ok: false, error: joined.error ?? 'Không thể tạo phòng.' });
      return;
    }

    this.socketToRoom.set(socket.id, roomCode);
    socket.join(roomCode);

    ack?.({
      ok: true,
      roomCode,
      playerToken: joined.player.token,
    });

    this.broadcastRoomState(roomCode);
  }

  public handleJoinRoom(
    socket: Socket,
    payload: RoomJoinPayload,
    ack?: (res: { ok: boolean; roomCode?: string; playerToken?: string; error?: string }) => void
  ): void {
    const code = (payload.roomCode || '').trim().toUpperCase();
    const managed = this.rooms.get(code);
    if (!managed) {
      ack?.({ ok: false, error: `Không tìm thấy phòng có mã "${code}".` });
      return;
    }

    // Check if socket is currently in another room
    const prevCode = this.socketToRoom.get(socket.id);
    if (prevCode && prevCode !== code) {
      this.leaveCurrentRoomExplicitly(socket);
    }

    managed.lastActivityAt = Date.now();
    const joined = managed.engine.addPlayer({
      name: payload.playerName,
      avatar: payload.avatar,
      socketId: socket.id,
      playerToken: payload.playerToken,
    });

    if (!joined.ok || !joined.player) {
      ack?.({ ok: false, error: joined.error ?? 'Không thể vào phòng.' });
      return;
    }

    this.socketToRoom.set(socket.id, code);
    socket.join(code);

    ack?.({
      ok: true,
      roomCode: code,
      playerToken: joined.player.token,
    });

    this.broadcastRoomState(code);
  }

  public handleUpdateRules(
    socket: Socket,
    partial: Partial<RoomRules>,
    ack?: (res: { ok: boolean; error?: string }) => void
  ): void {
    const ctx = this.getSocketContext(socket);
    if (!ctx) {
      ack?.({ ok: false, error: 'Bạn chưa ở trong phòng nào.' });
      return;
    }
    const res = ctx.managed.engine.updateRules(ctx.playerId, partial);
    ack?.(res);
    if (res.ok) {
      this.broadcastRoomState(ctx.roomCode);
    }
  }

  public handleStartGame(
    socket: Socket,
    ack?: (res: { ok: boolean; error?: string }) => void
  ): void {
    const ctx = this.getSocketContext(socket);
    if (!ctx) {
      ack?.({ ok: false, error: 'Bạn chưa ở trong phòng nào.' });
      return;
    }

    const res = ctx.managed.engine.startRound(ctx.playerId);
    ack?.({ ok: res.ok, error: res.error });

    if (res.ok) {
      this.syncTimers(ctx.managed);
      this.broadcastRoomState(ctx.roomCode);
      if (res.roundEnded) {
        void db.saveRoundResult(ctx.roomCode, res.roundEnded);
      }
    }
  }

  public handleSamResponse(
    socket: Socket,
    action: 'sam' | 'pass',
    ack?: (res: { ok: boolean; error?: string }) => void
  ): void {
    const ctx = this.getSocketContext(socket);
    if (!ctx) {
      ack?.({ ok: false, error: 'Bạn chưa ở trong phòng nào.' });
      return;
    }

    const res = ctx.managed.engine.respondSam(ctx.playerId, action);
    ack?.({ ok: res.ok, error: res.error });

    if (res.ok) {
      this.syncTimers(ctx.managed);
      this.broadcastRoomState(ctx.roomCode);
    }
  }

  public handlePlayCards(
    socket: Socket,
    cardIds: string[],
    ack?: (res: { ok: boolean; error?: string }) => void
  ): void {
    const ctx = this.getSocketContext(socket);
    if (!ctx) {
      ack?.({ ok: false, error: 'Bạn chưa ở trong phòng nào.' });
      return;
    }

    const res = ctx.managed.engine.playCards(ctx.playerId, cardIds);
    ack?.({ ok: res.ok, error: res.error });

    if (res.ok) {
      this.syncTimers(ctx.managed);
      this.broadcastRoomState(ctx.roomCode);
      if (res.roundEnded) {
        void db.saveRoundResult(ctx.roomCode, res.roundEnded);
      }
    }
  }

  public handlePassTurn(
    socket: Socket,
    ack?: (res: { ok: boolean; error?: string }) => void
  ): void {
    const ctx = this.getSocketContext(socket);
    if (!ctx) {
      ack?.({ ok: false, error: 'Bạn chưa ở trong phòng nào.' });
      return;
    }

    const res = ctx.managed.engine.passTurn(ctx.playerId);
    ack?.({ ok: res.ok, error: res.error });

    if (res.ok) {
      this.syncTimers(ctx.managed);
      this.broadcastRoomState(ctx.roomCode);
    }
  }

  public handleKickPlayer(
    socket: Socket,
    targetPlayerId: string,
    ack?: (res: { ok: boolean; error?: string }) => void
  ): void {
    const ctx = this.getSocketContext(socket);
    if (!ctx) {
      ack?.({ ok: false, error: 'Bạn chưa ở trong phòng nào.' });
      return;
    }

    const target = ctx.managed.engine.getPlayer(targetPlayerId);
    const targetSocketId = target?.socketId ?? null;

    const res = ctx.managed.engine.kickPlayer(ctx.playerId, targetPlayerId);
    ack?.(res);

    if (res.ok) {
      if (targetSocketId) {
        this.socketToRoom.delete(targetSocketId);
        const targetSocket = this.io.sockets.sockets.get(targetSocketId);
        targetSocket?.leave(ctx.roomCode);
        targetSocket?.emit('room:kicked', { message: 'Bạn đã bị chủ phòng mời khỏi phòng.' });
      }
      this.broadcastRoomState(ctx.roomCode);
    }
  }

  public handleChat(socket: Socket, text: string): void {
    const ctx = this.getSocketContext(socket);
    if (!ctx) return;
    const msg = ctx.managed.engine.addChatMessage(ctx.playerId, text);
    if (msg) {
      this.io.to(ctx.roomCode).emit('chat:message', msg);
    }
  }

  public handleLeaveRoom(socket: Socket): void {
    this.leaveCurrentRoomExplicitly(socket);
  }

  public handleDisconnect(socket: Socket): void {
    const roomCode = this.socketToRoom.get(socket.id);
    if (!roomCode) return;
    this.socketToRoom.delete(socket.id);

    const managed = this.rooms.get(roomCode);
    if (!managed) return;

    managed.lastActivityAt = Date.now();
    const player = managed.engine.markDisconnected(socket.id);
    if (!player) return;

    this.broadcastRoomState(roomCode);

    // If waiting/round_end and player stays disconnected > 90s, free their seat
    const disconnectedPlayerId = player.id;
    setTimeout(() => {
      const currentRoom = this.rooms.get(roomCode);
      if (!currentRoom) return;
      const p = currentRoom.engine.getPlayer(disconnectedPlayerId);
      if (
        p &&
        !p.connected &&
        (currentRoom.engine.status === 'waiting' || currentRoom.engine.status === 'round_end')
      ) {
        currentRoom.engine.removePlayer(disconnectedPlayerId);
        if (currentRoom.engine.players.length === 0) {
          this.clearTimers(currentRoom);
          this.rooms.delete(roomCode);
        } else {
          this.broadcastRoomState(roomCode);
        }
      }
    }, 90_000);
  }

  private leaveCurrentRoomExplicitly(socket: Socket): void {
    const roomCode = this.socketToRoom.get(socket.id);
    if (!roomCode) return;
    this.socketToRoom.delete(socket.id);
    socket.leave(roomCode);

    const managed = this.rooms.get(roomCode);
    if (!managed) return;

    const player = managed.engine.getPlayerBySocketId(socket.id);
    if (!player) return;

    managed.engine.removePlayer(player.id);
    managed.lastActivityAt = Date.now();

    if (managed.engine.players.length === 0) {
      this.clearTimers(managed);
      this.rooms.delete(roomCode);
      return;
    }

    this.syncTimers(managed);
    this.broadcastRoomState(roomCode);
  }

  private getSocketContext(
    socket: Socket
  ): { roomCode: string; managed: ManagedRoom; playerId: string } | null {
    const roomCode = this.socketToRoom.get(socket.id);
    if (!roomCode) return null;
    const managed = this.rooms.get(roomCode);
    if (!managed) return null;
    const player = managed.engine.getPlayerBySocketId(socket.id);
    if (!player) return null;
    managed.lastActivityAt = Date.now();
    return { roomCode, managed, playerId: player.id };
  }

  private clearTimers(managed: ManagedRoom): void {
    if (managed.samTimer) {
      clearTimeout(managed.samTimer);
      managed.samTimer = null;
    }
    if (managed.turnTimer) {
      clearTimeout(managed.turnTimer);
      managed.turnTimer = null;
    }
    if (managed.cleanupTimer) {
      clearTimeout(managed.cleanupTimer);
      managed.cleanupTimer = null;
    }
  }

  private syncTimers(managed: ManagedRoom): void {
    if (managed.samTimer) {
      clearTimeout(managed.samTimer);
      managed.samTimer = null;
    }
    if (managed.turnTimer) {
      clearTimeout(managed.turnTimer);
      managed.turnTimer = null;
    }

    const { engine } = managed;
    const roomCode = engine.roomCode;

    if (engine.status === 'sam_declaration' && engine.samDeadline) {
      const delay = Math.max(200, engine.samDeadline - Date.now());
      managed.samTimer = setTimeout(() => {
        const room = this.rooms.get(roomCode);
        if (!room) return;
        if (room.engine.handleSamTimeout()) {
          this.syncTimers(room);
          this.broadcastRoomState(roomCode);
        }
      }, delay);
    } else if (engine.status === 'playing' && engine.turnDeadline) {
      const delay = Math.max(200, engine.turnDeadline - Date.now());
      managed.turnTimer = setTimeout(() => {
        const room = this.rooms.get(roomCode);
        if (!room) return;
        const res = room.engine.handleTurnTimeout();
        if (res.ok) {
          this.syncTimers(room);
          this.broadcastRoomState(roomCode);
          if (res.roundEnded) {
            void db.saveRoundResult(roomCode, res.roundEnded);
          }
        }
      }, delay);
    }
  }

  private broadcastRoomState(roomCode: string): void {
    const managed = this.rooms.get(roomCode);
    if (!managed) return;

    for (const player of managed.engine.players) {
      if (player.socketId && player.connected) {
        const sanitized = managed.engine.getClientStateForPlayer(player.id);
        this.io.to(player.socketId).emit('state:update', sanitized);
      }
    }
  }
}
