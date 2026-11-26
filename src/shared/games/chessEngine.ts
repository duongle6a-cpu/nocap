import { Chess, type Move, type PieceSymbol } from 'chess.js';
import type { BotDifficulty, ChessState } from '../types.js';

export const DEFAULT_CHESS_TIME_MS = 3 * 60 * 1000; // 3 minutes per side
export const CHESS_INCREMENT_MS = 2000; // +2s increment

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables from White's perspective (rank 8 at row 0 to rank 1 at row 7)
const PAWN_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5, 5, 10, 25, 25, 10, 5, 5],
  [0, 0, 0, 20, 20, 0, 0, 0],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [5, 10, 10, -20, -20, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const KNIGHT_PST = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-30, 0, 10, 15, 15, 10, 0, -30],
  [-30, 5, 15, 20, 20, 15, 5, -30],
  [-30, 0, 15, 20, 20, 15, 0, -30],
  [-30, 5, 10, 15, 15, 10, 5, -30],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-50, -40, -30, -30, -30, -30, -40, -50],
];

const BISHOP_PST = [
  [-20, -10, -10, -10, -10, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 10, 10, 5, 0, -10],
  [-10, 5, 5, 10, 10, 5, 5, -10],
  [-10, 0, 10, 10, 10, 10, 0, -10],
  [-10, 10, 10, 10, 10, 10, 10, -10],
  [-10, 5, 0, 0, 0, 0, 5, -10],
  [-20, -10, -10, -10, -10, -10, -10, -20],
];

const ROOK_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [5, 10, 10, 10, 10, 10, 10, 5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [0, 0, 0, 5, 5, 0, 0, 0],
];

const QUEEN_PST = [
  [-20, -10, -10, -5, -5, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 5, 5, 5, 0, -10],
  [-5, 0, 5, 5, 5, 5, 0, -5],
  [0, 0, 5, 5, 5, 5, 0, -5],
  [-10, 5, 5, 5, 5, 5, 0, -10],
  [-10, 0, 5, 0, 0, 0, 0, -10],
  [-20, -10, -10, -5, -5, -10, -10, -20],
];

const KING_MID_PST = [
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-20, -30, -30, -40, -40, -30, -30, -20],
  [-10, -20, -20, -20, -20, -20, -20, -10],
  [20, 20, 0, 0, 0, 0, 20, 20],
  [20, 30, 10, 0, 0, 10, 30, 20],
];

const PST_MAP: Record<PieceSymbol, number[][]> = {
  p: PAWN_PST,
  n: KNIGHT_PST,
  b: BISHOP_PST,
  r: ROOK_PST,
  q: QUEEN_PST,
  k: KING_MID_PST,
};

export function createInitialChessState(
  playerIds: string[],
  timeMs = DEFAULT_CHESS_TIME_MS,
  now = Date.now()
): ChessState {
  const isTrioRotation = playerIds.length >= 3;
  const whiteId = playerIds[0];
  const blackId = playerIds[1];
  const challengerId = isTrioRotation ? playerIds[2] : null;

  const clocksMs: Record<string, number> = {
    [whiteId]: timeMs,
    [blackId]: timeMs,
  };

  const kingStreaks: Record<string, number> = {};
  const kingWins: Record<string, number> = {};
  for (const id of playerIds) {
    kingStreaks[id] = 0;
    kingWins[id] = 0;
  }

  return {
    fen: new Chess().fen(),
    whiteId,
    blackId,
    challengerId,
    isTrioRotation,
    clocksMs,
    lastTickAt: now,
    lastMove: null,
    moveHistory: [],
    capturedByWhite: [],
    capturedByBlack: [],
    inCheck: false,
    isCheckmate: false,
    isDraw: false,
    drawReason: null,
    kingStreaks,
    kingWins,
    boutsPlayed: 0,
    targetKingWins: 2,
    boutHistory: [],
    winnerId: null,
    boutPauseUntil: null,
  };
}

export function getLegalChessMoves(fen: string, fromSquare?: string): Move[] {
  const chess = new Chess(fen);
  if (fromSquare) {
    return chess.moves({ square: fromSquare as Move['from'], verbose: true });
  }
  return chess.moves({ verbose: true });
}

export function applyChessMove(
  state: ChessState,
  playerId: string,
  from: string,
  to: string,
  promotion?: 'q' | 'r' | 'b' | 'n',
  now = Date.now()
): { state: ChessState; boutEnded: boolean; boutWinnerId: string | null; error?: string } {
  if (state.winnerId !== null || (!state.isTrioRotation && (state.isCheckmate || state.isDraw))) {
    return { state, boutEnded: false, boutWinnerId: null, error: 'Ván cờ đã kết thúc.' };
  }
  if (state.boutPauseUntil && now < state.boutPauseUntil) {
    return { state, boutEnded: false, boutWinnerId: null, error: 'Đang chuyển lượt hiệp mới.' };
  }

  const chess = new Chess(state.fen);
  const activeTurn = chess.turn();
  const activePlayerId = activeTurn === 'w' ? state.whiteId : state.blackId;

  if (playerId !== activePlayerId) {
    return { state, boutEnded: false, boutWinnerId: null, error: 'Chưa đến lượt đi của bạn.' };
  }

  // Update active player's clock before applying move
  const elapsed = Math.max(0, now - state.lastTickAt);
  const nextClocks = { ...state.clocksMs };
  nextClocks[activePlayerId] = Math.max(0, (nextClocks[activePlayerId] ?? 0) - elapsed);

  if (nextClocks[activePlayerId] <= 0) {
    const oppId = activeTurn === 'w' ? state.blackId : state.whiteId;
    return resolveChessBoutEnd(state, nextClocks, oppId, 'Hết giờ', now);
  }

  let moveResult: Move | null = null;
  try {
    moveResult = chess.move({ from, to, promotion: promotion ?? 'q' });
  } catch {
    return { state, boutEnded: false, boutWinnerId: null, error: 'Nước đi không hợp lệ theo luật FIDE.' };
  }

  if (!moveResult) {
    return { state, boutEnded: false, boutWinnerId: null, error: 'Nước đi không hợp lệ.' };
  }

  // Apply increment after valid move
  nextClocks[activePlayerId] += CHESS_INCREMENT_MS;

  const capturedByWhite = [...state.capturedByWhite];
  const capturedByBlack = [...state.capturedByBlack];
  if (moveResult.captured) {
    if (activeTurn === 'w') capturedByWhite.push(moveResult.captured);
    else capturedByBlack.push(moveResult.captured);
  }

  const nextBase: ChessState = {
    ...state,
    fen: chess.fen(),
    clocksMs: nextClocks,
    lastTickAt: now,
    lastMove: { from: moveResult.from, to: moveResult.to, san: moveResult.san },
    moveHistory: [...state.moveHistory, moveResult.san],
    capturedByWhite,
    capturedByBlack,
    inCheck: chess.inCheck(),
  };

  if (chess.isCheckmate()) {
    return resolveChessBoutEnd(nextBase, nextClocks, activePlayerId, 'Chiếu hết (Checkmate)', now);
  }

  if (chess.isDraw()) {
    let reason = 'Hòa cờ';
    if (chess.isStalemate()) reason = 'Hết nước đi (Stalemate)';
    else if (chess.isThreefoldRepetition()) reason = 'Lặp lại thế cờ 3 lần';
    else if (chess.isInsufficientMaterial()) reason = 'Không đủ quân chiếu hết';
    return resolveChessBoutEnd(nextBase, nextClocks, null, reason, now);
  }

  return { state: nextBase, boutEnded: false, boutWinnerId: null };
}

export function resolveChessBoutEnd(
  state: ChessState,
  clocksMs: Record<string, number>,
  boutWinnerId: string | null,
  reason: string,
  now = Date.now()
): { state: ChessState; boutEnded: boolean; boutWinnerId: string | null } {
  const boutsPlayed = state.boutsPlayed + 1;
  const boutHistory = [
    ...state.boutHistory,
    {
      boutNumber: boutsPlayed,
      whiteId: state.whiteId,
      blackId: state.blackId,
      winnerId: boutWinnerId,
      reason,
    },
  ];

  if (!state.isTrioRotation) {
    return {
      state: {
        ...state,
        clocksMs,
        isCheckmate: reason.includes('Chiếu hết'),
        isDraw: boutWinnerId === null,
        drawReason: boutWinnerId === null ? reason : null,
        boutsPlayed,
        boutHistory,
        winnerId: boutWinnerId,
      },
      boutEnded: true,
      boutWinnerId,
    };
  }

  // Trio Survival Rotation ("Vua ở lại bàn")
  const kingWins = { ...state.kingWins };
  const kingStreaks = { ...state.kingStreaks };

  if (boutWinnerId) {
    kingWins[boutWinnerId] = (kingWins[boutWinnerId] ?? 0) + 1;
    kingStreaks[boutWinnerId] = (kingStreaks[boutWinnerId] ?? 0) + 1;
    const loserId = boutWinnerId === state.whiteId ? state.blackId : state.whiteId;
    kingStreaks[loserId] = 0;
  } else {
    kingStreaks[state.whiteId] = 0;
    kingStreaks[state.blackId] = 0;
  }

  // Check if Trio session ends (first to 2 King Wins or 3 bouts completed with unique leader)
  const sortedPlayers = Object.keys(kingWins).sort((a, b) => (kingWins[b] ?? 0) - (kingWins[a] ?? 0));
  const topWins = kingWins[sortedPlayers[0]] ?? 0;
  const secondWins = kingWins[sortedPlayers[1]] ?? 0;
  const trioFinished =
    topWins >= state.targetKingWins || (boutsPlayed >= 3 && topWins > secondWins);

  if (trioFinished) {
    return {
      state: {
        ...state,
        clocksMs,
        isCheckmate: reason.includes('Chiếu hết'),
        isDraw: false,
        drawReason: null,
        kingWins,
        kingStreaks,
        boutsPlayed,
        boutHistory,
        winnerId: sortedPlayers[0],
      },
      boutEnded: true,
      boutWinnerId,
    };
  }

  // Rotate Challenger into next bout!
  const stayingKing = boutWinnerId ?? state.whiteId;
  const rotatedOut = stayingKing === state.whiteId ? state.blackId : state.whiteId;
  const nextWhite = stayingKing;
  const nextBlack = state.challengerId ?? rotatedOut;
  const nextChallenger = rotatedOut;
  const freshTime = DEFAULT_CHESS_TIME_MS;

  return {
    state: {
      ...state,
      fen: new Chess().fen(),
      whiteId: nextWhite,
      blackId: nextBlack,
      challengerId: nextChallenger,
      clocksMs: { [nextWhite]: freshTime, [nextBlack]: freshTime },
      lastTickAt: now + 2200,
      lastMove: null,
      moveHistory: [],
      capturedByWhite: [],
      capturedByBlack: [],
      inCheck: false,
      isCheckmate: false,
      isDraw: false,
      drawReason: reason,
      kingWins,
      kingStreaks,
      boutsPlayed,
      boutHistory,
      boutPauseUntil: now + 2200,
    },
    boutEnded: true,
    boutWinnerId,
  };
}

// ==========================================
// Chess Bot AI (Minimax + Alpha-Beta + PST)
// ==========================================

function evaluateChessBoard(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -999_999 : 999_999;
  }
  if (chess.isDraw()) return 0;

  const board = chess.board();
  let score = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      const base = PIECE_VALUES[piece.type];
      const pstRow = piece.color === 'w' ? r : 7 - r;
      const positional = PST_MAP[piece.type][pstRow][c];
      const val = base + positional;
      score += piece.color === 'w' ? val : -val;
    }
  }
  return score;
}

function orderChessMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => {
    const scoreA =
      (a.captured ? PIECE_VALUES[a.captured] * 10 - PIECE_VALUES[a.piece] : 0) +
      (a.promotion ? 800 : 0) +
      (a.san.includes('+') ? 60 : 0);
    const scoreB =
      (b.captured ? PIECE_VALUES[b.captured] * 10 - PIECE_VALUES[b.piece] : 0) +
      (b.promotion ? 800 : 0) +
      (b.san.includes('+') ? 60 : 0);
    return scoreB - scoreA;
  });
}

function alphaBeta(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean
): number {
  if (depth === 0 || chess.isGameOver()) {
    return evaluateChessBoard(chess);
  }

  const moves = orderChessMoves(chess.moves({ verbose: true }));
  if (maximizingWhite) {
    let best = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const val = alphaBeta(chess, depth - 1, alpha, beta, false);
      chess.undo();
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const move of moves) {
      chess.move(move);
      const val = alphaBeta(chess, depth - 1, alpha, beta, true);
      chess.undo();
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function chooseChessBotMove(
  fen: string,
  difficulty: BotDifficulty,
  randomFn: () => number = Math.random
): { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' } | null {
  const chess = new Chess(fen);
  const moves = orderChessMoves(chess.moves({ verbose: true }));
  if (moves.length === 0) return null;

  const botIsWhite = chess.turn() === 'w';

  if (difficulty === 'easy') {
    if (randomFn() < 0.45) {
      const pick = moves[Math.floor(randomFn() * Math.min(moves.length, 6))];
      return { from: pick.from, to: pick.to, promotion: pick.promotion as 'q' | undefined };
    }
  }

  const depth = difficulty === 'easy' ? 1 : difficulty === 'medium' ? 2 : 3;
  let bestMove = moves[0];
  let bestVal = botIsWhite ? -Infinity : Infinity;

  // Limit branching on depth 3 slightly for sub-150ms server responsiveness
  const searchPool = depth >= 3 ? moves.slice(0, 26) : moves;

  for (const move of searchPool) {
    chess.move(move);
    const val = alphaBeta(chess, depth - 1, -Infinity, Infinity, !botIsWhite);
    chess.undo();

    if (botIsWhite ? val > bestVal : val < bestVal) {
      bestVal = val;
      bestMove = move;
    }
  }

  return {
    from: bestMove.from,
    to: bestMove.to,
    promotion: bestMove.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
  };
}
