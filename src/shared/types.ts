export type GameType = 'rps' | 'caro' | 'oanquan' | 'chess' | 'draw';

export type PlayerCount = 1 | 2 | 3;

export type RoomMode = 'bot' | 'ranked' | 'custom';

export type BotDifficulty = 'easy' | 'medium' | 'hard';

export type GameStatus = 'waiting' | 'playing' | 'finished';

export type RankTitle =
  | 'Tân binh'
  | 'Kỳ thủ'
  | 'Cao thủ'
  | 'Kiện tướng'
  | 'Đại kiện tướng';

export interface GameStats {
  gamesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  winStreak: number;
  bestStreak: number;
}

export interface GuestProfile {
  guestId: string;
  nickname: string;
  avatarId: string;
  avatarColor: string;
  overallElo: number;
  eloByGame: Record<GameType, number>;
  overallStats: GameStats;
  statsByGame: Record<GameType, GameStats>;
  reputation: number;
  createdAt: number;
  lastSeen: number;
}

export interface GuestSessionResponse {
  profile: GuestProfile;
  sessionToken: string;
}

export interface RoomPlayer {
  id: string;
  nickname: string;
  avatarId: string;
  avatarColor: string;
  elo: number;
  isBot: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  seatIndex: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
  isCorrectGuess?: boolean;
  isCloseGuess?: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  guestId: string;
  nickname: string;
  avatarId: string;
  avatarColor: string;
  elo: number;
  title: RankTitle;
  gamesPlayed: number;
  wins: number;
  winrate: number;
  bestStreak: number;
  reputation: number;
}

export interface MatchRecord {
  id: string;
  gameType: GameType;
  mode: RoomMode;
  playerCount: number;
  timestamp: number;
  participants: Array<{
    id: string;
    nickname: string;
    isBot: boolean;
    rank: number; // 1 = winner, 2, 3
    eloBefore: number;
    eloAfter: number;
    eloDelta: number;
  }>;
  reason: string;
}

export interface GameConfig {
  gameType: GameType;
  playerCount: PlayerCount;
  mode: RoomMode;
  botDifficulty: BotDifficulty;
  // Game-specific options
  rpsBestOf?: 3 | 5;
  caroBlockBothEnds?: boolean;
  oanquanQuanValue?: 5 | 10;
  chessTimeSeconds?: number;
  drawRoundSeconds?: number;
}

export interface MatchSummary {
  winnerIds: string[];
  rankings: Array<{
    playerId: string;
    nickname: string;
    rank: number;
    scoreLabel: string;
    eloDelta: number;
    newElo: number;
  }>;
  reason: string;
}

// ==========================================
// Game-Specific State Types
// ==========================================

export type RpsChoice = 'rock' | 'paper' | 'scissors';

export interface RpsRoundHistory {
  round: number;
  choices: Record<string, RpsChoice>;
  roundWinnerIds: string[];
  isDraw: boolean;
}

export interface RpsState {
  bestOf: 3 | 5;
  targetWins: number;
  round: number;
  scores: Record<string, number>;
  currentChoices: Record<string, RpsChoice | null>;
  lockedPlayerIds: string[];
  history: RpsRoundHistory[];
  phase: 'choosing' | 'reveal' | 'finished';
  roundDeadline: number;
}

export type CaroSymbol = 'X' | 'O' | 'T';

export interface CaroCoord {
  r: number;
  c: number;
}

export interface CaroState {
  size: 15 | 19;
  board: Array<Array<CaroSymbol | null>>;
  currentTurnIndex: number;
  symbols: Record<string, CaroSymbol>;
  blockBothEnds: boolean;
  lastMove: CaroCoord | null;
  winningLine: CaroCoord[];
  winnerId: string | null;
  isDraw: boolean;
  turnDeadline: number;
  moveCount: number;
}

export type OaqDirection = 'cw' | 'ccw';

export interface OaqPit {
  index: number;
  isQuan: boolean;
  ownerIndex: number | null; // 0, 1, or 2 (null for Quan)
  stones: number;
  quanCount: number; // 1 if Quan piece is still present, 0 if captured
}

export interface OaqSowStep {
  pitIndex: number;
  type: 'pickup' | 'drop' | 'capture' | 'rebuy';
  stonesInPit: number;
  quanInPit: number;
  playerIndex: number;
  capturedPoints?: number;
}

export interface OaqState {
  playerCount: 2 | 3;
  pitCount: 12 | 18;
  quanValue: 5 | 10;
  pits: OaqPit[];
  scores: number[];
  borrowed: number[];
  currentTurnIndex: number;
  lastSteps: OaqSowStep[];
  lastActorIndex: number | null;
  winnerIndex: number | null;
  isDraw: boolean;
  turnDeadline: number;
  turnNumber: number;
}

export interface ChessBoutRecord {
  boutNumber: number;
  whiteId: string;
  blackId: string;
  winnerId: string | null;
  reason: string;
}

export interface ChessState {
  fen: string;
  whiteId: string;
  blackId: string;
  challengerId: string | null;
  isTrioRotation: boolean;
  clocksMs: Record<string, number>;
  lastTickAt: number;
  lastMove: { from: string; to: string; san: string } | null;
  moveHistory: string[];
  capturedByWhite: string[];
  capturedByBlack: string[];
  inCheck: boolean;
  isCheckmate: boolean;
  isDraw: boolean;
  drawReason: string | null;
  kingStreaks: Record<string, number>;
  kingWins: Record<string, number>;
  boutsPlayed: number;
  targetKingWins: number;
  boutHistory: ChessBoutRecord[];
  winnerId: string | null;
  boutPauseUntil: number | null;
}

export interface DrawPoint {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export type DrawAction =
  | {
      type: 'stroke';
      id: string;
      color: string;
      size: number;
      isEraser: boolean;
      points: DrawPoint[];
    }
  | {
      type: 'fill';
      id: string;
      color: string;
      x: number;
      y: number;
    }
  | {
      type: 'clear';
      id: string;
    };

export interface DrawState {
  round: number;
  totalRounds: number;
  drawerId: string;
  drawerOrder: string[];
  maskedWord: string;
  wordLength: number;
  category: string;
  revealedIndices: number[];
  roundDeadline: number;
  scores: Record<string, number>;
  guessedPlayerIds: string[];
  strokes: DrawAction[];
  phase: 'drawing' | 'round_end' | 'finished';
  lastWord?: string;
  isBotDrawing: boolean;
  // Server-only fields stripped before sending to guessers
  secretWord?: string;
}

export type AnyGameState =
  | { kind: 'rps'; state: RpsState }
  | { kind: 'caro'; state: CaroState }
  | { kind: 'oanquan'; state: OaqState }
  | { kind: 'chess'; state: ChessState }
  | { kind: 'draw'; state: DrawState };

export interface PublicRoomState {
  roomId: string;
  roomCode: string;
  config: GameConfig;
  status: GameStatus;
  hostId: string;
  players: RoomPlayer[];
  turnVersion: number;
  serverTime: number;
  game: AnyGameState | null;
  chat: ChatMessage[];
  rematchVotes: string[];
  summary: MatchSummary | null;
}

// ==========================================
// WebSocket Protocol Messages
// ==========================================

export type ClientToServerMessage =
  | { type: 'auth'; guestId: string; sessionToken: string }
  | { type: 'ping'; clientTime: number }
  | { type: 'queue_join'; config: GameConfig }
  | { type: 'queue_leave' }
  | { type: 'queue_add_bot' }
  | { type: 'room_create'; config: GameConfig }
  | { type: 'room_join'; roomCode: string }
  | { type: 'room_leave' }
  | { type: 'room_start' }
  | { type: 'room_rematch' }
  | { type: 'game_action'; roomId: string; turnVersion: number; payload: Record<string, unknown> }
  | { type: 'draw_batch'; roomId: string; actions: DrawAction[] }
  | { type: 'draw_undo'; roomId: string }
  | { type: 'chat_send'; roomId: string; text: string }
  | { type: 'resign'; roomId: string };

export type ServerToClientMessage =
  | { type: 'auth_ok'; profile: GuestProfile; ccu: number; maxCcu: number }
  | { type: 'auth_error'; message: string }
  | { type: 'server_full'; message: string; ccu: number; maxCcu: number }
  | { type: 'pong'; clientTime: number; serverTime: number; ccu: number }
  | { type: 'queue_status'; waitingSeconds: number; eloRange: number; queuedPlayers: number; canAddBot: boolean }
  | { type: 'queue_cancelled' }
  | { type: 'room_state'; room: PublicRoomState }
  | { type: 'room_closed'; reason: string }
  | { type: 'draw_actions'; roomId: string; actions: DrawAction[]; resetAll?: boolean }
  | { type: 'chat_message'; roomId: string; message: ChatMessage }
  | { type: 'secret_word'; roomId: string; word: string }
  | { type: 'profile_updated'; profile: GuestProfile }
  | { type: 'error_toast'; message: string };
