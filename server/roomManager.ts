import crypto from 'crypto';
import type { WebSocket } from 'ws';
import {
  advanceRpsNextRound,
  chooseRpsBotMove,
  createInitialRpsState,
  isValidRpsChoice,
  resolveRpsRound,
  submitRpsChoice,
} from '../src/shared/games/rps.js';
import {
  applyCaroMove,
  chooseCaroBotMove,
  createInitialCaroState,
} from '../src/shared/games/caro.js';
import {
  applyOaqMove,
  chooseOaqBotMove,
  createInitialOaqState,
  getValidOaqPits,
} from '../src/shared/games/oanquan.js';
import {
  applyChessMove,
  chooseChessBotMove,
  createInitialChessState,
  resolveChessBoutEnd,
} from '../src/shared/games/chessEngine.js';
import {
  appendDrawActions,
  buildMaskedWord,
  createInitialDrawState,
  DRAW_ROUND_SECONDS,
  evaluateGuess,
  pickWordEntry,
  revealNextHintIndex,
  sanitizeDrawStateForPlayer,
  VECTOR_DRAW_WORD_BANK,
} from '../src/shared/games/draw.js';
import type {
  AnyGameState,
  BotDifficulty,
  ChatMessage,
  ClientToServerMessage,
  DrawAction,
  GameConfig,
  MatchSummary,
  OaqDirection,
  PublicRoomState,
  RoomPlayer,
  ServerToClientMessage,
} from '../src/shared/types.js';
import { Chess } from 'chess.js';
import { SmartMatchmaker } from './matchmaker.js';
import { persistence } from './persistence.js';

export const MAX_CCU = 100;
const RECONNECT_GRACE_MS = 20_000;
const ROOM_IDLE_GC_MS = 5 * 60 * 1000;

interface ClientConnection {
  ws: WebSocket;
  guestId: string | null;
  pingMs: number;
  lastHeartbeatAt: number;
  rateTokens: number;
  lastRateRefill: number;
}

interface InternalRoom {
  roomId: string;
  roomCode: string;
  config: GameConfig;
  status: 'waiting' | 'playing' | 'finished';
  hostId: string;
  players: RoomPlayer[];
  turnVersion: number;
  game: AnyGameState | null;
  chat: ChatMessage[];
  rematchVotes: string[];
  summary: MatchSummary | null;
  createdAt: number;
  lastActivityAt: number;
  revealUntil: number | null;
  drawRoundEndUntil: number | null;
  usedDrawWords: string[];
  hintStage: number;
  botTimers: ReturnType<typeof setTimeout>[];
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export class RoomManager {
  private connections = new Map<WebSocket, ClientConnection>();
  private guestSockets = new Map<string, WebSocket>();
  private guestRoomMap = new Map<string, string>();
  private rooms = new Map<string, InternalRoom>();
  private codeToRoomId = new Map<string, string>();
  private matchmaker = new SmartMatchmaker();
  private tickInterval: ReturnType<typeof setInterval>;

  constructor() {
    this.tickInterval = setInterval(() => this.onTick(), 500);
  }

  public destroy(): void {
    clearInterval(this.tickInterval);
    for (const room of this.rooms.values()) {
      this.clearBotTimers(room);
    }
  }

  public getCcu(): number {
    return this.connections.size;
  }

  public getActiveRoomCount(): number {
    return this.rooms.size;
  }

  public handleConnection(ws: WebSocket): boolean {
    if (this.connections.size >= MAX_CCU) {
      this.sendRaw(ws, {
        type: 'server_full',
        message: 'Máy chủ đang đạt giới hạn 100 người chơi đồng thời. Vui lòng thử lại sau ít phút.',
        ccu: this.connections.size,
        maxCcu: MAX_CCU,
      });
      return false;
    }

    this.connections.set(ws, {
      ws,
      guestId: null,
      pingMs: 25,
      lastHeartbeatAt: Date.now(),
      rateTokens: 45,
      lastRateRefill: Date.now(),
    });
    return true;
  }

  public handleDisconnect(ws: WebSocket): void {
    const conn = this.connections.get(ws);
    this.connections.delete(ws);
    if (!conn || !conn.guestId) return;

    const guestId = conn.guestId;
    if (this.guestSockets.get(guestId) === ws) {
      this.guestSockets.delete(guestId);
    }
    this.matchmaker.remove(guestId);

    const roomId = this.guestRoomMap.get(guestId);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room) {
      this.guestRoomMap.delete(guestId);
      return;
    }

    const player = room.players.find((p) => p.id === guestId);
    if (!player) return;

    if (room.status === 'playing') {
      player.connected = false;
      player.disconnectedAt = Date.now();
      this.pushSystemChat(room, `${player.nickname} mất kết nối. Đang chờ kết nối lại (20s)...`);
      this.broadcastRoomState(room);
    } else {
      this.removePlayerFromRoom(room, guestId);
    }
  }

  public handleMessage(ws: WebSocket, raw: string): void {
    const conn = this.connections.get(ws);
    if (!conn) return;

    if (!this.consumeRateLimit(conn)) {
      this.sendRaw(ws, {
        type: 'error_toast',
        message: 'Thao tác quá nhanh. Vui lòng chậm lại một chút.',
      });
      return;
    }

    let msg: ClientToServerMessage;
    try {
      msg = JSON.parse(raw) as ClientToServerMessage;
    } catch {
      return;
    }

    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'ping') {
      const now = Date.now();
      if (typeof msg.clientTime === 'number' && msg.clientTime > 0 && msg.clientTime <= now + 5000) {
        conn.pingMs = Math.max(1, Math.min(999, now - msg.clientTime));
      }
      conn.lastHeartbeatAt = now;
      this.sendRaw(ws, {
        type: 'pong',
        clientTime: msg.clientTime,
        serverTime: now,
        ccu: this.connections.size,
      });
      return;
    }

    if (msg.type === 'auth') {
      this.handleAuth(conn, msg.guestId, msg.sessionToken);
      return;
    }

    if (!conn.guestId) {
      this.sendRaw(ws, { type: 'auth_error', message: 'Phiên chưa xác thực.' });
      return;
    }

    const guestId = conn.guestId;

    switch (msg.type) {
      case 'queue_join':
        this.handleQueueJoin(conn, msg.config);
        break;
      case 'queue_leave':
        this.matchmaker.remove(guestId);
        this.sendRaw(ws, { type: 'queue_cancelled' });
        break;
      case 'queue_add_bot':
        this.handleQueueAddBot(guestId);
        break;
      case 'room_create':
        this.handleRoomCreate(guestId, msg.config);
        break;
      case 'room_join':
        this.handleRoomJoin(guestId, msg.roomCode);
        break;
      case 'room_leave':
        this.handleRoomLeave(guestId);
        break;
      case 'room_start':
        this.handleRoomStart(guestId);
        break;
      case 'room_rematch':
        this.handleRoomRematch(guestId);
        break;
      case 'game_action':
        this.handleGameAction(guestId, msg.roomId, msg.turnVersion, msg.payload);
        break;
      case 'draw_batch':
        this.handleDrawBatch(guestId, msg.roomId, msg.actions);
        break;
      case 'draw_undo':
        this.handleDrawUndo(guestId, msg.roomId);
        break;
      case 'chat_send':
        this.handleChatSend(guestId, msg.roomId, msg.text);
        break;
      case 'resign':
        this.handleResign(guestId, msg.roomId);
        break;
    }
  }

  private consumeRateLimit(conn: ClientConnection): boolean {
    const now = Date.now();
    const elapsedSec = (now - conn.lastRateRefill) / 1000;
    conn.rateTokens = Math.min(50, conn.rateTokens + elapsedSec * 40);
    conn.lastRateRefill = now;
    if (conn.rateTokens < 1) return false;
    conn.rateTokens -= 1;
    return true;
  }

  private handleAuth(conn: ClientConnection, guestId: string, sessionToken: string): void {
    if (!persistence.verifyGuestToken(guestId, sessionToken)) {
      this.sendRaw(conn.ws, {
        type: 'auth_error',
        message: 'Phiên đăng nhập không hợp lệ.',
      });
      return;
    }

    const profile = persistence.getProfile(guestId);
    if (!profile) {
      this.sendRaw(conn.ws, {
        type: 'auth_error',
        message: 'Không tìm thấy hồ sơ người chơi.',
      });
      return;
    }

    // Replace old socket if player reconnected in another tab / reload
    const oldSocket = this.guestSockets.get(guestId);
    if (oldSocket && oldSocket !== conn.ws) {
      const oldConn = this.connections.get(oldSocket);
      if (oldConn) oldConn.guestId = null;
      try {
        oldSocket.close();
      } catch {
        // ignore
      }
    }

    conn.guestId = guestId;
    this.guestSockets.set(guestId, conn.ws);

    this.sendRaw(conn.ws, {
      type: 'auth_ok',
      profile,
      ccu: this.connections.size,
      maxCcu: MAX_CCU,
    });

    // Restore active room on reconnect!
    const activeRoomId = this.guestRoomMap.get(guestId);
    if (activeRoomId) {
      const room = this.rooms.get(activeRoomId);
      if (room) {
        const player = room.players.find((p) => p.id === guestId);
        if (player) {
          player.connected = true;
          player.disconnectedAt = null;
          room.lastActivityAt = Date.now();
          if (room.status === 'playing') {
            this.pushSystemChat(room, `${player.nickname} đã kết nối lại.`);
          }
          this.broadcastRoomState(room);
          if (
            room.game?.kind === 'draw' &&
            room.game.state.drawerId === guestId &&
            room.game.state.secretWord
          ) {
            this.sendRaw(conn.ws, {
              type: 'secret_word',
              roomId: room.roomId,
              word: room.game.state.secretWord,
            });
          }
        }
      } else {
        this.guestRoomMap.delete(guestId);
      }
    }
  }

  private handleQueueJoin(conn: ClientConnection, config: GameConfig): void {
    const guestId = conn.guestId;
    if (!guestId) return;

    if (this.guestRoomMap.has(guestId)) {
      this.handleRoomLeave(guestId);
    }

    const profile = persistence.getProfile(guestId);
    if (!profile) return;

    if (config.playerCount === 1 || config.mode === 'bot') {
      // Immediate Solo vs AI room
      this.createBotRoom(guestId, { ...config, mode: 'bot', playerCount: 1 });
      return;
    }

    const sanitizedConfig: GameConfig = {
      ...config,
      mode: 'ranked',
      playerCount: config.playerCount === 3 ? 3 : 2,
    };

    this.matchmaker.enqueue({
      guestId,
      elo: profile.eloByGame[sanitizedConfig.gameType],
      pingMs: conn.pingMs,
      config: sanitizedConfig,
      joinedAt: Date.now(),
    });

    this.sendRaw(conn.ws, {
      type: 'queue_status',
      waitingSeconds: 0,
      eloRange: 120,
      queuedPlayers: this.matchmaker.getQueueCount(
        sanitizedConfig.gameType,
        sanitizedConfig.playerCount
      ),
      canAddBot: false,
    });
  }

  private handleQueueAddBot(guestId: string): void {
    const entry = this.matchmaker.getEntry(guestId);
    if (!entry) return;
    this.matchmaker.remove(guestId);

    const room = this.createRoomInternal(guestId, {
      ...entry.config,
      mode: 'custom', // Filling with Bot switches to non-ranked or bot-assisted custom
    });

    const target = entry.config.playerCount === 3 ? 3 : 2;
    while (room.players.length < target) {
      this.addBotToRoom(room, entry.config.botDifficulty || 'medium');
    }
    this.startRoomMatch(room);
  }

  private createBotRoom(guestId: string, config: GameConfig): void {
    const room = this.createRoomInternal(guestId, {
      ...config,
      mode: 'bot',
      playerCount: 1,
    });
    this.addBotToRoom(room, config.botDifficulty || 'medium');
    this.startRoomMatch(room);
  }

  private handleRoomCreate(guestId: string, config: GameConfig): void {
    if (this.guestRoomMap.has(guestId)) {
      this.handleRoomLeave(guestId);
    }
    this.matchmaker.remove(guestId);

    if (config.mode === 'bot' || config.playerCount === 1) {
      this.createBotRoom(guestId, config);
      return;
    }

    const room = this.createRoomInternal(guestId, {
      ...config,
      mode: 'custom',
      playerCount: config.playerCount === 3 ? 3 : 2,
    });
    this.broadcastRoomState(room);
  }

  private handleRoomJoin(guestId: string, rawCode: string): void {
    const code = rawCode.trim().toUpperCase();
    const roomId = this.codeToRoomId.get(code);
    if (!roomId) {
      this.sendToGuest(guestId, {
        type: 'error_toast',
        message: 'Không tìm thấy phòng với mã này.',
      });
      return;
    }

    const room = this.rooms.get(roomId);
    if (!room) {
      this.codeToRoomId.delete(code);
      this.sendToGuest(guestId, {
        type: 'error_toast',
        message: 'Phòng không còn tồn tại.',
      });
      return;
    }

    if (room.players.some((p) => p.id === guestId)) {
      this.broadcastRoomState(room);
      return;
    }

    const maxPlayers = room.config.playerCount === 3 ? 3 : 2;
    if (room.status !== 'waiting' || room.players.length >= maxPlayers) {
      this.sendToGuest(guestId, {
        type: 'error_toast',
        message: 'Phòng đã đầy hoặc trận đấu đã bắt đầu.',
      });
      return;
    }

    if (this.guestRoomMap.has(guestId)) {
      this.handleRoomLeave(guestId);
    }
    this.matchmaker.remove(guestId);

    const profile = persistence.getProfile(guestId);
    if (!profile) return;

    room.players.push({
      id: profile.guestId,
      nickname: profile.nickname,
      avatarId: profile.avatarId,
      avatarColor: profile.avatarColor,
      elo: profile.eloByGame[room.config.gameType],
      isBot: false,
      connected: true,
      disconnectedAt: null,
      seatIndex: room.players.length,
    });
    room.lastActivityAt = Date.now();
    this.guestRoomMap.set(guestId, room.roomId);
    this.pushSystemChat(room, `${profile.nickname} đã tham gia phòng.`);
    this.broadcastRoomState(room);

    // Auto-start custom room when full
    if (room.players.length === maxPlayers) {
      this.startRoomMatch(room);
    }
  }

  private handleRoomLeave(guestId: string): void {
    const roomId = this.guestRoomMap.get(guestId);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room) {
      this.guestRoomMap.delete(guestId);
      return;
    }

    if (room.status === 'playing') {
      // Leaving mid-match counts as resign/abandon
      this.handleResign(guestId, roomId, true);
    }
    this.removePlayerFromRoom(room, guestId);
  }

  private removePlayerFromRoom(room: InternalRoom, guestId: string): void {
    this.guestRoomMap.delete(guestId);
    room.players = room.players.filter((p) => p.id !== guestId);
    room.rematchVotes = room.rematchVotes.filter((id) => id !== guestId);
    room.players.forEach((p, idx) => {
      p.seatIndex = idx;
    });

    const remainingHumans = room.players.filter((p) => !p.isBot);
    if (remainingHumans.length === 0) {
      this.destroyRoom(room);
      return;
    }

    if (room.hostId === guestId) {
      room.hostId = remainingHumans[0].id;
    }
    room.lastActivityAt = Date.now();
    this.pushSystemChat(room, 'Một người chơi đã rời phòng.');
    this.broadcastRoomState(room);
  }

  private handleRoomStart(guestId: string): void {
    const roomId = this.guestRoomMap.get(guestId);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room || room.hostId !== guestId || room.status !== 'waiting') return;

    const maxPlayers = room.config.playerCount === 3 ? 3 : 2;
    while (room.players.length < maxPlayers) {
      this.addBotToRoom(room, room.config.botDifficulty || 'medium');
    }
    this.startRoomMatch(room);
  }

  private handleRoomRematch(guestId: string): void {
    const roomId = this.guestRoomMap.get(guestId);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room || room.status !== 'finished') return;

    if (!room.rematchVotes.includes(guestId)) {
      room.rematchVotes.push(guestId);
    }

    const humanIds = room.players.filter((p) => !p.isBot && p.connected).map((p) => p.id);
    const allAgreed = humanIds.length > 0 && humanIds.every((id) => room.rematchVotes.includes(id));

    if (allAgreed) {
      // Rotate seat order fairly for rematch
      if (room.players.length >= 2) {
        const first = room.players.shift();
        if (first) room.players.push(first);
        room.players.forEach((p, idx) => {
          p.seatIndex = idx;
        });
      }
      this.startRoomMatch(room);
    } else {
      this.broadcastRoomState(room);
    }
  }

  private createRoomInternal(hostId: string, config: GameConfig): InternalRoom {
    const profile = persistence.getProfile(hostId);
    const roomId = `r_${crypto.randomBytes(6).toString('hex')}`;
    const roomCode = this.generateUniqueRoomCode();
    const now = Date.now();

    const hostPlayer: RoomPlayer = {
      id: hostId,
      nickname: profile?.nickname ?? 'Khách',
      avatarId: profile?.avatarId ?? 'fox',
      avatarColor: profile?.avatarColor ?? '#E11D48',
      elo: profile?.eloByGame[config.gameType] ?? 1200,
      isBot: false,
      connected: true,
      disconnectedAt: null,
      seatIndex: 0,
    };

    const room: InternalRoom = {
      roomId,
      roomCode,
      config,
      status: 'waiting',
      hostId,
      players: [hostPlayer],
      turnVersion: 0,
      game: null,
      chat: [],
      rematchVotes: [],
      summary: null,
      createdAt: now,
      lastActivityAt: now,
      revealUntil: null,
      drawRoundEndUntil: null,
      usedDrawWords: [],
      hintStage: 0,
      botTimers: [],
    };

    this.rooms.set(roomId, room);
    this.codeToRoomId.set(roomCode, roomId);
    this.guestRoomMap.set(hostId, roomId);
    return room;
  }

  private addBotToRoom(room: InternalRoom, difficulty: BotDifficulty): void {
    const botIndex = room.players.filter((p) => p.isBot).length + 1;
    const diffLabel =
      difficulty === 'hard' ? 'Cao thủ' : difficulty === 'medium' ? 'Trung bình' : 'Tập sự';
    const botPlayer: RoomPlayer = {
      id: `bot_${crypto.randomBytes(4).toString('hex')}`,
      nickname: `Máy ${diffLabel} ${botIndex > 1 ? botIndex : ''}`.trim(),
      avatarId: difficulty === 'hard' ? 'phoenix' : difficulty === 'medium' ? 'owl' : 'koi',
      avatarColor: difficulty === 'hard' ? '#D97706' : '#64748B',
      elo: difficulty === 'hard' ? 1550 : difficulty === 'medium' ? 1250 : 950,
      isBot: true,
      connected: true,
      disconnectedAt: null,
      seatIndex: room.players.length,
    };
    room.players.push(botPlayer);
  }

  private generateUniqueRoomCode(): string {
    for (let attempt = 0; attempt < 20; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
      }
      if (!this.codeToRoomId.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  private startRoomMatch(room: InternalRoom): void {
    this.clearBotTimers(room);
    const now = Date.now();
    const playerIds = room.players.map((p) => p.id);

    room.status = 'playing';
    room.turnVersion = 1;
    room.rematchVotes = [];
    room.summary = null;
    room.revealUntil = null;
    room.drawRoundEndUntil = null;
    room.usedDrawWords = [];
    room.hintStage = 0;
    room.lastActivityAt = now;

    switch (room.config.gameType) {
      case 'rps':
        room.game = {
          kind: 'rps',
          state: createInitialRpsState(playerIds, room.config.rpsBestOf ?? 3, now),
        };
        break;
      case 'caro':
        room.game = {
          kind: 'caro',
          state: createInitialCaroState(
            playerIds,
            room.config.caroBlockBothEnds ?? true,
            now
          ),
        };
        break;
      case 'oanquan':
        room.game = {
          kind: 'oanquan',
          state: createInitialOaqState(
            playerIds.length >= 3 ? 3 : 2,
            room.config.oanquanQuanValue ?? 10,
            now
          ),
        };
        break;
      case 'chess':
        room.game = {
          kind: 'chess',
          state: createInitialChessState(
            playerIds,
            (room.config.chessTimeSeconds ?? 180) * 1000,
            now
          ),
        };
        break;
      case 'draw': {
        const bot = room.players.find((p) => p.isBot);
        const drawState = createInitialDrawState(
          playerIds,
          bot ? bot.id : null,
          room.config.drawRoundSeconds ?? DRAW_ROUND_SECONDS,
          now
        );
        if (drawState.secretWord) room.usedDrawWords.push(drawState.secretWord);
        room.game = { kind: 'draw', state: drawState };
        break;
      }
    }

    this.pushSystemChat(room, 'Trận đấu đã bắt đầu!');
    this.broadcastRoomState(room);

    if (room.game?.kind === 'draw' && room.game.state.secretWord) {
      const drawState = room.game.state;
      const drawer = room.players.find((p) => p.id === drawState.drawerId);
      if (drawer && !drawer.isBot && drawState.secretWord) {
        this.sendToGuest(drawer.id, {
          type: 'secret_word',
          roomId: room.roomId,
          word: drawState.secretWord,
        });
      }
    }

    this.scheduleBotTurnIfNeeded(room);
  }

  private handleGameAction(
    guestId: string,
    roomId: string,
    turnVersion: number,
    payload: Record<string, unknown>
  ): void {
    const room = this.rooms.get(roomId);
    if (!room || room.status !== 'playing' || !room.game) return;
    if (!room.players.some((p) => p.id === guestId)) return;

    if (turnVersion !== room.turnVersion) {
      this.sendToGuest(guestId, {
        type: 'error_toast',
        message: 'Trạng thái lượt vừa cập nhật, vui lòng thử lại.',
      });
      this.broadcastRoomState(room);
      return;
    }

    const now = Date.now();
    room.lastActivityAt = now;
    const playerIds = room.players.map((p) => p.id);

    if (room.game.kind === 'rps') {
      const choice = payload.choice;
      if (!isValidRpsChoice(choice)) return;
      const res = submitRpsChoice(room.game.state, guestId, choice);
      if (res.error) {
        this.sendToGuest(guestId, { type: 'error_toast', message: res.error });
        return;
      }
      room.game.state = res.state;
      room.turnVersion += 1;

      if (res.allLocked) {
        this.finalizeRpsRound(room);
      } else {
        this.broadcastRoomState(room);
      }
      return;
    }

    if (room.game.kind === 'caro') {
      const r = Number(payload.r);
      const c = Number(payload.c);
      const res = applyCaroMove(room.game.state, playerIds, guestId, r, c, now);
      if (res.error) {
        this.sendToGuest(guestId, { type: 'error_toast', message: res.error });
        return;
      }
      room.game.state = res.state;
      room.turnVersion += 1;

      if (res.state.winnerId || res.state.isDraw) {
        this.concludeCaro(room);
      } else {
        this.broadcastRoomState(room);
        this.scheduleBotTurnIfNeeded(room);
      }
      return;
    }

    if (room.game.kind === 'oanquan') {
      const pitIndex = Number(payload.pitIndex);
      const direction = payload.direction as OaqDirection;
      if (direction !== 'cw' && direction !== 'ccw') return;
      const playerIndex = room.players.findIndex((p) => p.id === guestId);
      const res = applyOaqMove(room.game.state, playerIndex, pitIndex, direction, now);
      if (res.error) {
        this.sendToGuest(guestId, { type: 'error_toast', message: res.error });
        return;
      }
      room.game.state = res.state;
      room.turnVersion += 1;

      if (res.state.winnerIndex !== null || res.state.isDraw) {
        this.concludeOaq(room);
      } else {
        this.broadcastRoomState(room);
        this.scheduleBotTurnIfNeeded(room);
      }
      return;
    }

    if (room.game.kind === 'chess') {
      const from = String(payload.from ?? '');
      const to = String(payload.to ?? '');
      const promotion = payload.promotion as 'q' | 'r' | 'b' | 'n' | undefined;
      const res = applyChessMove(room.game.state, guestId, from, to, promotion, now);
      if (res.error) {
        this.sendToGuest(guestId, { type: 'error_toast', message: res.error });
        return;
      }
      room.game.state = res.state;
      room.turnVersion += 1;

      if (res.state.winnerId !== null || (!res.state.isTrioRotation && (res.state.isCheckmate || res.state.isDraw))) {
        this.concludeChess(room, res.state.boutHistory[res.state.boutHistory.length - 1]?.reason ?? 'Kết thúc');
      } else {
        if (res.boutEnded) {
          this.pushSystemChat(room, 'Kết thúc hiệp! Người thách đấu chuẩn bị vào bàn.');
        }
        this.broadcastRoomState(room);
        this.scheduleBotTurnIfNeeded(room);
      }
    }
  }

  private handleDrawBatch(guestId: string, roomId: string, actions: DrawAction[]): void {
    const room = this.rooms.get(roomId);
    if (!room || room.status !== 'playing' || room.game?.kind !== 'draw') return;
    const state = room.game.state;
    if (state.phase !== 'drawing' || state.drawerId !== guestId) return;
    if (!Array.isArray(actions) || actions.length === 0 || actions.length > 40) return;

    // Validate normalized coordinates
    const safeActions: DrawAction[] = [];
    for (const act of actions) {
      if (act.type === 'clear') {
        safeActions.push({ type: 'clear', id: String(act.id ?? '').slice(0, 24) });
      } else if (act.type === 'fill') {
        safeActions.push({
          type: 'fill',
          id: String(act.id ?? '').slice(0, 24),
          color: String(act.color ?? '#1E293B').slice(0, 16),
          x: Math.max(0, Math.min(1, Number(act.x) || 0)),
          y: Math.max(0, Math.min(1, Number(act.y) || 0)),
        });
      } else if (act.type === 'stroke' && Array.isArray(act.points)) {
        const pts = act.points.slice(0, 64).map((pt) => ({
          x: Math.max(0, Math.min(1, Number(pt.x) || 0)),
          y: Math.max(0, Math.min(1, Number(pt.y) || 0)),
        }));
        if (pts.length > 0) {
          safeActions.push({
            type: 'stroke',
            id: String(act.id ?? '').slice(0, 24),
            color: String(act.color ?? '#1E293B').slice(0, 16),
            size: Math.max(1, Math.min(40, Number(act.size) || 4)),
            isEraser: Boolean(act.isEraser),
            points: pts,
          });
        }
      }
    }

    if (safeActions.length === 0) return;
    state.strokes = appendDrawActions(state.strokes, safeActions);
    room.lastActivityAt = Date.now();

    for (const p of room.players) {
      if (p.isBot || !p.connected || p.id === guestId) continue;
      this.sendToGuest(p.id, {
        type: 'draw_actions',
        roomId: room.roomId,
        actions: safeActions,
      });
    }
  }

  private handleDrawUndo(guestId: string, roomId: string): void {
    const room = this.rooms.get(roomId);
    if (!room || room.status !== 'playing' || room.game?.kind !== 'draw') return;
    const state = room.game.state;
    if (state.phase !== 'drawing' || state.drawerId !== guestId) return;
    if (state.strokes.length === 0) return;

    const lastStrokeId = state.strokes[state.strokes.length - 1].id;
    state.strokes = state.strokes.filter((s) => s.id !== lastStrokeId);
    room.lastActivityAt = Date.now();

    for (const p of room.players) {
      if (p.isBot || !p.connected) continue;
      this.sendToGuest(p.id, {
        type: 'draw_actions',
        roomId: room.roomId,
        actions: state.strokes,
        resetAll: true,
      });
    }
  }

  private handleChatSend(guestId: string, roomId: string, rawText: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    const player = room.players.find((p) => p.id === guestId);
    if (!player) return;

    const text = rawText.trim().slice(0, 140);
    if (!text) return;
    room.lastActivityAt = Date.now();

    // Check Draw & Guess secret word matching
    if (room.status === 'playing' && room.game?.kind === 'draw') {
      const ds = room.game.state;
      if (ds.phase === 'drawing' && ds.secretWord) {
        if (guestId === ds.drawerId) {
          this.sendToGuest(guestId, {
            type: 'error_toast',
            message: 'Người vẽ không được chat gợi ý lộ đáp án.',
          });
          return;
        }
        if (ds.guessedPlayerIds.includes(guestId)) {
          // Already guessed -> private or quiet chat without spoiling
          return;
        }

        const match = evaluateGuess(text, ds.secretWord);
        if (match === 'exact') {
          const remainingRatio = Math.max(
            0.2,
            (ds.roundDeadline - Date.now()) / ((room.config.drawRoundSeconds ?? DRAW_ROUND_SECONDS) * 1000)
          );
          const guessPoints = Math.round(60 + remainingRatio * 80);
          const drawerBonus = ds.isBotDrawing ? 0 : 40;

          ds.guessedPlayerIds.push(guestId);
          ds.scores[guestId] = (ds.scores[guestId] ?? 0) + guessPoints;
          if (!ds.isBotDrawing) {
            ds.scores[ds.drawerId] = (ds.scores[ds.drawerId] ?? 0) + drawerBonus;
          }

          const msg: ChatMessage = {
            id: crypto.randomBytes(4).toString('hex'),
            senderId: 'system',
            senderName: 'Trọng tài',
            text: `${player.nickname} đã đoán trúng! (+${guessPoints} điểm)`,
            timestamp: Date.now(),
            isSystem: true,
            isCorrectGuess: true,
          };
          room.chat.push(msg);
          if (room.chat.length > 60) room.chat.shift();
          this.broadcastChat(room, msg);

          // Check if all guessers guessed
          const guessers = room.players.filter((p) => p.id !== ds.drawerId && !p.isBot);
          const allGuessed = guessers.every((g) => ds.guessedPlayerIds.includes(g.id));
          if (allGuessed) {
            this.endDrawRound(room);
          } else {
            this.broadcastRoomState(room);
          }
          return;
        }

        if (match === 'close') {
          this.sendToGuest(guestId, {
            type: 'chat_message',
            roomId: room.roomId,
            message: {
              id: crypto.randomBytes(4).toString('hex'),
              senderId: 'system',
              senderName: 'Gợi ý',
              text: `"${text}" gần đúng rồi! Thử lại nhé.`,
              timestamp: Date.now(),
              isSystem: true,
              isCloseGuess: true,
            },
          });
        }
      }
    }

    const msg: ChatMessage = {
      id: crypto.randomBytes(4).toString('hex'),
      senderId: guestId,
      senderName: player.nickname,
      text,
      timestamp: Date.now(),
    };
    room.chat.push(msg);
    if (room.chat.length > 60) room.chat.shift();
    this.broadcastChat(room, msg);
  }

  private handleResign(guestId: string, roomId: string, isAbandon = false): void {
    const room = this.rooms.get(roomId);
    if (!room || room.status !== 'playing') return;
    const player = room.players.find((p) => p.id === guestId);
    if (!player) return;

    if (isAbandon) {
      persistence.applyAbandonPenalty(guestId, room.config.gameType, room.config.mode);
    }

    const others = room.players.filter((p) => p.id !== guestId);
    const rankings = [
      ...others.map((p) => ({ id: p.id, nickname: p.nickname, isBot: p.isBot, rank: 1, scoreLabel: 'Thắng (Đối thủ bỏ cuộc)' })),
      { id: player.id, nickname: player.nickname, isBot: player.isBot, rank: 2, scoreLabel: isAbandon ? 'Thoát trận' : 'Đầu hàng' },
    ];

    this.finishRoomMatch(
      room,
      rankings,
      isAbandon ? `${player.nickname} đã thoát trận` : `${player.nickname} đã xin thua`
    );
  }

  // ==========================================
  // Server-Authoritative Tick & Bot Scheduling
  // ==========================================

  private onTick(): void {
    const now = Date.now();

    // 1. Run Smart Matchmaker
    const matchedGroups = this.matchmaker.findMatches(now);
    for (const group of matchedGroups) {
      const host = group.entries[0];
      const room = this.createRoomInternal(host.guestId, {
        ...host.config,
        mode: 'ranked',
        playerCount: group.targetPlayers,
      });

      for (let i = 1; i < group.entries.length; i++) {
        const entry = group.entries[i];
        const prof = persistence.getProfile(entry.guestId);
        if (!prof) continue;
        room.players.push({
          id: prof.guestId,
          nickname: prof.nickname,
          avatarId: prof.avatarId,
          avatarColor: prof.avatarColor,
          elo: prof.eloByGame[group.gameType],
          isBot: false,
          connected: true,
          disconnectedAt: null,
          seatIndex: room.players.length,
        });
        this.guestRoomMap.set(entry.guestId, room.roomId);
      }

      this.startRoomMatch(room);
    }

    // 2. Broadcast Queue Status updates
    for (const snap of this.matchmaker.getStatusSnapshot(now)) {
      this.sendToGuest(snap.entry.guestId, {
        type: 'queue_status',
        waitingSeconds: snap.waitingSeconds,
        eloRange: snap.eloRange,
        queuedPlayers: snap.queuedPlayers,
        canAddBot: snap.canAddBot,
      });
    }

    // 3. Process Active Rooms (Reconnect timeouts, Turn deadlines, GC)
    for (const room of this.rooms.values()) {
      // Garbage collect stale waiting/finished rooms
      if (room.status !== 'playing' && now - room.lastActivityAt > ROOM_IDLE_GC_MS) {
        this.destroyRoom(room);
        continue;
      }

      if (room.status !== 'playing' || !room.game) continue;

      // Check 20-second reconnect grace timeout
      const expiredDisconnect = room.players.find(
        (p) => !p.isBot && !p.connected && p.disconnectedAt !== null && now - p.disconnectedAt >= RECONNECT_GRACE_MS
      );
      if (expiredDisconnect) {
        this.handleResign(expiredDisconnect.id, room.roomId, true);
        continue;
      }

      // Game-specific clocks & deadlines
      if (room.game.kind === 'rps') {
        const rs = room.game.state;
        if (rs.phase === 'choosing' && now >= rs.roundDeadline) {
          this.finalizeRpsRound(room);
        } else if (rs.phase === 'reveal' && room.revealUntil && now >= room.revealUntil) {
          room.revealUntil = null;
          room.game.state = advanceRpsNextRound(rs, room.players.map((p) => p.id), now);
          room.turnVersion += 1;
          this.broadcastRoomState(room);
          this.scheduleBotTurnIfNeeded(room);
        }
      } else if (room.game.kind === 'caro') {
        const cs = room.game.state;
        if (!cs.winnerId && !cs.isDraw && now >= cs.turnDeadline) {
          const activeId = room.players[cs.currentTurnIndex]?.id;
          if (activeId) {
            const fallback = chooseCaroBotMove(cs, activeId, 'easy');
            const res = applyCaroMove(cs, room.players.map((p) => p.id), activeId, fallback.r, fallback.c, now);
            room.game.state = res.state;
            room.turnVersion += 1;
            if (res.state.winnerId || res.state.isDraw) this.concludeCaro(room);
            else {
              this.broadcastRoomState(room);
              this.scheduleBotTurnIfNeeded(room);
            }
          }
        }
      } else if (room.game.kind === 'oanquan') {
        const os = room.game.state;
        if (os.winnerIndex === null && !os.isDraw && now >= os.turnDeadline) {
          const validPits = getValidOaqPits(os, os.currentTurnIndex);
          if (validPits.length > 0) {
            const res = applyOaqMove(os, os.currentTurnIndex, validPits[0], 'cw', now);
            room.game.state = res.state;
            room.turnVersion += 1;
            if (res.state.winnerIndex !== null || res.state.isDraw) this.concludeOaq(room);
            else {
              this.broadcastRoomState(room);
              this.scheduleBotTurnIfNeeded(room);
            }
          }
        }
      } else if (room.game.kind === 'chess') {
        const ch = room.game.state;
        if (ch.winnerId !== null) continue;
        if (ch.boutPauseUntil) {
          if (now >= ch.boutPauseUntil) {
            ch.boutPauseUntil = null;
            ch.lastTickAt = now;
            this.broadcastRoomState(room);
            this.scheduleBotTurnIfNeeded(room);
          }
          continue;
        }
        const chess = new Chess(ch.fen);
        const activeId = chess.turn() === 'w' ? ch.whiteId : ch.blackId;
        const elapsed = now - ch.lastTickAt;
        const remaining = (ch.clocksMs[activeId] ?? 0) - elapsed;
        if (remaining <= 0) {
          const oppId = chess.turn() === 'w' ? ch.blackId : ch.whiteId;
          const nextClocks = { ...ch.clocksMs, [activeId]: 0 };
          const res = resolveChessBoutEnd(ch, nextClocks, oppId, 'Hết giờ', now);
          room.game.state = res.state;
          room.turnVersion += 1;
          if (res.state.winnerId !== null || (!res.state.isTrioRotation && (res.state.isCheckmate || res.state.isDraw))) {
            this.concludeChess(room, 'Hết giờ');
          } else {
            this.broadcastRoomState(room);
            this.scheduleBotTurnIfNeeded(room);
          }
        }
      } else if (room.game.kind === 'draw') {
        const ds = room.game.state;
        if (ds.phase === 'drawing') {
          const totalMs = (room.config.drawRoundSeconds ?? DRAW_ROUND_SECONDS) * 1000;
          const remainingMs = ds.roundDeadline - now;
          if (room.hintStage === 0 && remainingMs <= totalMs * 0.65) {
            room.hintStage = 1;
            room.game.state = revealNextHintIndex(ds);
            this.broadcastRoomState(room);
          } else if (room.hintStage === 1 && remainingMs <= totalMs * 0.35) {
            room.hintStage = 2;
            room.game.state = revealNextHintIndex(ds);
            this.broadcastRoomState(room);
          }
          if (now >= ds.roundDeadline) {
            this.endDrawRound(room);
          }
        } else if (ds.phase === 'round_end' && room.drawRoundEndUntil && now >= room.drawRoundEndUntil) {
          room.drawRoundEndUntil = null;
          this.advanceDrawRound(room);
        }
      }
    }
  }

  private scheduleBotTurnIfNeeded(room: InternalRoom): void {
    this.clearBotTimers(room);
    if (room.status !== 'playing' || !room.game) return;

    const difficulty = room.config.botDifficulty ?? 'medium';

    if (room.game.kind === 'rps') {
      const rs = room.game.state;
      if (rs.phase !== 'choosing') return;
      const bots = room.players.filter((p) => p.isBot && !rs.lockedPlayerIds.includes(p.id));
      for (const bot of bots) {
        const delay = 500 + Math.floor(Math.random() * 450);
        const timer = setTimeout(() => {
          if (room.status !== 'playing' || room.game?.kind !== 'rps') return;
          const choice = chooseRpsBotMove(
            room.game.state,
            bot.id,
            room.players.map((p) => p.id),
            difficulty
          );
          const res = submitRpsChoice(room.game.state, bot.id, choice);
          if (!res.error) {
            room.game.state = res.state;
            room.turnVersion += 1;
            if (res.allLocked) this.finalizeRpsRound(room);
            else this.broadcastRoomState(room);
          }
        }, delay);
        room.botTimers.push(timer);
      }
      return;
    }

    if (room.game.kind === 'caro') {
      const cs = room.game.state;
      if (cs.winnerId || cs.isDraw) return;
      const activePlayer = room.players[cs.currentTurnIndex];
      if (!activePlayer?.isBot) return;

      const timer = setTimeout(() => {
        if (room.status !== 'playing' || room.game?.kind !== 'caro') return;
        const coord = chooseCaroBotMove(room.game.state, activePlayer.id, difficulty);
        const res = applyCaroMove(
          room.game.state,
          room.players.map((p) => p.id),
          activePlayer.id,
          coord.r,
          coord.c,
          Date.now()
        );
        if (!res.error) {
          room.game.state = res.state;
          room.turnVersion += 1;
          if (res.state.winnerId || res.state.isDraw) this.concludeCaro(room);
          else {
            this.broadcastRoomState(room);
            this.scheduleBotTurnIfNeeded(room);
          }
        }
      }, 550);
      room.botTimers.push(timer);
      return;
    }

    if (room.game.kind === 'oanquan') {
      const os = room.game.state;
      if (os.winnerIndex !== null || os.isDraw) return;
      const activePlayer = room.players[os.currentTurnIndex];
      if (!activePlayer?.isBot) return;

      const timer = setTimeout(() => {
        if (room.status !== 'playing' || room.game?.kind !== 'oanquan') return;
        const move = chooseOaqBotMove(room.game.state, os.currentTurnIndex, difficulty);
        const res = applyOaqMove(
          room.game.state,
          os.currentTurnIndex,
          move.pitIndex,
          move.direction,
          Date.now()
        );
        if (!res.error) {
          room.game.state = res.state;
          room.turnVersion += 1;
          if (res.state.winnerIndex !== null || res.state.isDraw) this.concludeOaq(room);
          else {
            this.broadcastRoomState(room);
            this.scheduleBotTurnIfNeeded(room);
          }
        }
      }, 750);
      room.botTimers.push(timer);
      return;
    }

    if (room.game.kind === 'chess') {
      const ch = room.game.state;
      if (ch.winnerId !== null || ch.boutPauseUntil) return;
      const chess = new Chess(ch.fen);
      const activeId = chess.turn() === 'w' ? ch.whiteId : ch.blackId;
      const activePlayer = room.players.find((p) => p.id === activeId);
      if (!activePlayer?.isBot) return;

      const timer = setTimeout(() => {
        if (room.status !== 'playing' || room.game?.kind !== 'chess') return;
        const botMove = chooseChessBotMove(room.game.state.fen, difficulty);
        if (!botMove) return;
        const res = applyChessMove(
          room.game.state,
          activePlayer.id,
          botMove.from,
          botMove.to,
          botMove.promotion,
          Date.now()
        );
        if (!res.error) {
          room.game.state = res.state;
          room.turnVersion += 1;
          if (
            res.state.winnerId !== null ||
            (!res.state.isTrioRotation && (res.state.isCheckmate || res.state.isDraw))
          ) {
            this.concludeChess(
              room,
              res.state.boutHistory[res.state.boutHistory.length - 1]?.reason ?? 'Kết thúc'
            );
          } else {
            this.broadcastRoomState(room);
            this.scheduleBotTurnIfNeeded(room);
          }
        }
      }, 600);
      room.botTimers.push(timer);
      return;
    }

    if (room.game.kind === 'draw') {
      const ds = room.game.state;
      if (ds.phase !== 'drawing' || !ds.isBotDrawing || !ds.secretWord) return;
      const entry = VECTOR_DRAW_WORD_BANK.find((w) => w.word === ds.secretWord);
      if (!entry?.strokes) return;

      entry.strokes.forEach((stroke, idx) => {
        const timer = setTimeout(() => {
          if (room.status !== 'playing' || room.game?.kind !== 'draw') return;
          if (room.game.state.phase !== 'drawing') return;
          const act: DrawAction = {
            type: 'stroke',
            id: `bot_s_${ds.round}_${idx}`,
            color: stroke.color,
            size: stroke.size,
            isEraser: false,
            points: stroke.points,
          };
          room.game.state.strokes = appendDrawActions(room.game.state.strokes, [act]);
          for (const p of room.players) {
            if (!p.isBot && p.connected) {
              this.sendToGuest(p.id, {
                type: 'draw_actions',
                roomId: room.roomId,
                actions: [act],
              });
            }
          }
        }, 700 + idx * 1400);
        room.botTimers.push(timer);
      });
    }
  }

  private finalizeRpsRound(room: InternalRoom): void {
    if (room.game?.kind !== 'rps') return;
    const playerIds = room.players.map((p) => p.id);
    const { state, matchWinners } = resolveRpsRound(room.game.state, playerIds);
    room.game.state = state;
    room.turnVersion += 1;

    if (matchWinners) {
      const sorted = [...room.players].sort(
        (a, b) => (state.scores[b.id] ?? 0) - (state.scores[a.id] ?? 0)
      );
      const rankings = this.assignRankingsWithTies(sorted, (p) => state.scores[p.id] ?? 0, (p) => `${state.scores[p.id] ?? 0} điểm`);
      this.finishRoomMatch(room, rankings, 'Hoàn thành loạt đấu Oẳn Tù Xì');
    } else {
      room.revealUntil = Date.now() + 2400;
      this.broadcastRoomState(room);
    }
  }

  private concludeCaro(room: InternalRoom): void {
    if (room.game?.kind !== 'caro') return;
    const cs = room.game.state;
    const rankings = room.players.map((p) => {
      const won = cs.winnerId === p.id;
      return {
        id: p.id,
        nickname: p.nickname,
        isBot: p.isBot,
        rank: cs.isDraw ? 1 : won ? 1 : 2,
        scoreLabel: cs.isDraw ? 'Hòa cờ' : won ? '5 quân liên tiếp' : 'Thua',
      };
    });
    this.finishRoomMatch(
      room,
      rankings,
      cs.isDraw ? 'Bàn cờ đã đầy (Hòa)' : 'Đạt 5 quân liên tiếp'
    );
  }

  private concludeOaq(room: InternalRoom): void {
    if (room.game?.kind !== 'oanquan') return;
    const os = room.game.state;
    const sorted = [...room.players].sort(
      (a, b) => (os.scores[b.seatIndex] ?? 0) - (os.scores[a.seatIndex] ?? 0)
    );
    const rankings = this.assignRankingsWithTies(
      sorted,
      (p) => os.scores[p.seatIndex] ?? 0,
      (p) => `${os.scores[p.seatIndex] ?? 0} sỏi`
    );
    this.finishRoomMatch(room, rankings, 'Hai ô Quan đã cạn');
  }

  private concludeChess(room: InternalRoom, reason: string): void {
    if (room.game?.kind !== 'chess') return;
    const ch = room.game.state;

    if (ch.isTrioRotation) {
      const sorted = [...room.players].sort(
        (a, b) => (ch.kingWins[b.id] ?? 0) - (ch.kingWins[a.id] ?? 0)
      );
      const rankings = this.assignRankingsWithTies(
        sorted,
        (p) => ch.kingWins[p.id] ?? 0,
        (p) => `${ch.kingWins[p.id] ?? 0} trận thắng Vua`
      );
      this.finishRoomMatch(room, rankings, `Vua ở lại bàn (${reason})`);
      return;
    }

    const rankings = room.players.map((p) => {
      const won = ch.winnerId === p.id;
      return {
        id: p.id,
        nickname: p.nickname,
        isBot: p.isBot,
        rank: ch.isDraw ? 1 : won ? 1 : 2,
        scoreLabel: ch.isDraw ? reason : won ? 'Chiến thắng' : 'Thua',
      };
    });
    this.finishRoomMatch(room, rankings, reason);
  }

  private endDrawRound(room: InternalRoom): void {
    if (room.game?.kind !== 'draw') return;
    this.clearBotTimers(room);
    const ds = room.game.state;
    ds.phase = 'round_end';
    ds.lastWord = ds.secretWord;
    ds.maskedWord = ds.secretWord ?? ds.maskedWord;
    room.turnVersion += 1;

    this.pushSystemChat(room, `Hết lượt! Đáp án là: ${ds.secretWord ?? ''}`);

    if (ds.round >= ds.totalRounds) {
      const sorted = [...room.players]
        .filter((p) => !ds.isBotDrawing || !p.isBot)
        .sort((a, b) => (ds.scores[b.id] ?? 0) - (ds.scores[a.id] ?? 0));

      if (ds.isBotDrawing) {
        const human = sorted[0];
        const score = human ? ds.scores[human.id] ?? 0 : 0;
        const rankings = [
          {
            id: human.id,
            nickname: human.nickname,
            isBot: false,
            rank: score >= 150 ? 1 : 2,
            scoreLabel: `${score} điểm`,
          },
          ...room.players
            .filter((p) => p.isBot)
            .map((b) => ({
              id: b.id,
              nickname: b.nickname,
              isBot: true,
              rank: score >= 150 ? 2 : 1,
              scoreLabel: 'Mục tiêu 150đ',
            })),
        ];
        this.finishRoomMatch(room, rankings, 'Hoàn thành thử thách Vẽ & Đoán');
      } else {
        const rankings = this.assignRankingsWithTies(
          sorted,
          (p) => ds.scores[p.id] ?? 0,
          (p) => `${ds.scores[p.id] ?? 0} điểm`
        );
        this.finishRoomMatch(room, rankings, 'Hoàn thành tất cả lượt vẽ');
      }
      return;
    }

    room.drawRoundEndUntil = Date.now() + 3000;
    this.broadcastRoomState(room);
  }

  private advanceDrawRound(room: InternalRoom): void {
    if (room.game?.kind !== 'draw') return;
    const ds = room.game.state;
    const nextRound = ds.round + 1;
    const nextDrawerId = ds.drawerOrder[(nextRound - 1) % ds.drawerOrder.length];
    const entry = pickWordEntry(ds.isBotDrawing, room.usedDrawWords);
    room.usedDrawWords.push(entry.word);
    room.hintStage = 0;

    const now = Date.now();
    room.game.state = {
      ...ds,
      round: nextRound,
      drawerId: nextDrawerId,
      maskedWord: buildMaskedWord(entry.word, []),
      wordLength: entry.word.replace(/\s+/g, '').length,
      category: entry.category,
      revealedIndices: [],
      roundDeadline: now + (room.config.drawRoundSeconds ?? DRAW_ROUND_SECONDS) * 1000,
      guessedPlayerIds: [],
      strokes: [],
      phase: 'drawing',
      secretWord: entry.word,
    };
    room.turnVersion += 1;

    this.broadcastRoomState(room);
    for (const p of room.players) {
      if (!p.isBot && p.connected) {
        this.sendToGuest(p.id, {
          type: 'draw_actions',
          roomId: room.roomId,
          actions: [],
          resetAll: true,
        });
      }
    }

    if (!ds.isBotDrawing) {
      this.sendToGuest(nextDrawerId, {
        type: 'secret_word',
        roomId: room.roomId,
        word: entry.word,
      });
    }

    this.scheduleBotTurnIfNeeded(room);
  }

  private assignRankingsWithTies(
    sortedPlayers: RoomPlayer[],
    getScore: (p: RoomPlayer) => number,
    getLabel: (p: RoomPlayer) => string
  ) {
    let currentRank = 1;
    return sortedPlayers.map((p, idx) => {
      if (idx > 0 && getScore(p) < getScore(sortedPlayers[idx - 1])) {
        currentRank = idx + 1;
      }
      return {
        id: p.id,
        nickname: p.nickname,
        isBot: p.isBot,
        rank: currentRank,
        scoreLabel: getLabel(p),
      };
    });
  }

  private finishRoomMatch(
    room: InternalRoom,
    rankings: Array<{
      id: string;
      nickname: string;
      isBot: boolean;
      rank: number;
      scoreLabel: string;
    }>,
    reason: string
  ): void {
    this.clearBotTimers(room);
    room.status = 'finished';
    room.lastActivityAt = Date.now();

    const eloResults = persistence.applyMatchOutcome({
      gameType: room.config.gameType,
      mode: room.config.mode,
      reason,
      participants: rankings.map((r) => ({
        id: r.id,
        nickname: r.nickname,
        isBot: r.isBot,
        rank: r.rank,
      })),
    });

    const minRank = Math.min(...rankings.map((r) => r.rank));
    const winnerIds = rankings.filter((r) => r.rank === minRank).map((r) => r.id);

    room.summary = {
      winnerIds,
      rankings: rankings.map((r) => ({
        playerId: r.id,
        nickname: r.nickname,
        rank: r.rank,
        scoreLabel: r.scoreLabel,
        eloDelta: eloResults[r.id]?.eloDelta ?? 0,
        newElo: eloResults[r.id]?.newElo ?? 1200,
      })),
      reason,
    };

    for (const p of room.players) {
      if (!p.isBot) {
        p.elo = eloResults[p.id]?.newElo ?? p.elo;
        const prof = persistence.getProfile(p.id);
        if (prof && p.connected) {
          this.sendToGuest(p.id, { type: 'profile_updated', profile: prof });
        }
      }
    }

    this.broadcastRoomState(room);
  }

  private clearBotTimers(room: InternalRoom): void {
    for (const t of room.botTimers) {
      clearTimeout(t);
    }
    room.botTimers = [];
  }

  private destroyRoom(room: InternalRoom): void {
    this.clearBotTimers(room);
    for (const p of room.players) {
      if (!p.isBot && this.guestRoomMap.get(p.id) === room.roomId) {
        this.guestRoomMap.delete(p.id);
      }
    }
    this.codeToRoomId.delete(room.roomCode);
    this.rooms.delete(room.roomId);
  }

  private pushSystemChat(room: InternalRoom, text: string): void {
    const msg: ChatMessage = {
      id: crypto.randomBytes(4).toString('hex'),
      senderId: 'system',
      senderName: 'Hệ thống',
      text,
      timestamp: Date.now(),
      isSystem: true,
    };
    room.chat.push(msg);
    if (room.chat.length > 60) room.chat.shift();
    this.broadcastChat(room, msg);
  }

  private broadcastChat(room: InternalRoom, message: ChatMessage): void {
    for (const p of room.players) {
      if (!p.isBot && p.connected) {
        this.sendToGuest(p.id, {
          type: 'chat_message',
          roomId: room.roomId,
          message,
        });
      }
    }
  }

  private broadcastRoomState(room: InternalRoom): void {
    const serverTime = Date.now();
    for (const p of room.players) {
      if (p.isBot || !p.connected) continue;
      let gamePayload: AnyGameState | null = room.game;
      if (room.game?.kind === 'draw') {
        gamePayload = {
          kind: 'draw',
          state: sanitizeDrawStateForPlayer(room.game.state, p.id),
        };
      }
      const publicRoom: PublicRoomState = {
        roomId: room.roomId,
        roomCode: room.roomCode,
        config: room.config,
        status: room.status,
        hostId: room.hostId,
        players: room.players,
        turnVersion: room.turnVersion,
        serverTime,
        game: gamePayload,
        chat: room.chat,
        rematchVotes: room.rematchVotes,
        summary: room.summary,
      };
      this.sendToGuest(p.id, { type: 'room_state', room: publicRoom });
    }
  }

  private sendToGuest(guestId: string, payload: ServerToClientMessage): void {
    const ws = this.guestSockets.get(guestId);
    if (ws) {
      this.sendRaw(ws, payload);
    }
  }

  private sendRaw(ws: WebSocket, payload: ServerToClientMessage): void {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }
}
