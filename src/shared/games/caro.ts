import type { BotDifficulty, CaroCoord, CaroState, CaroSymbol } from '../types.js';

export const CARO_TURN_SECONDS = 30;
const DIRECTIONS: Array<[number, number]> = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

export function createInitialCaroState(
  playerIds: string[],
  blockBothEnds = true,
  now = Date.now()
): CaroState {
  const size: 15 | 19 = playerIds.length >= 3 ? 19 : 15;
  const board: Array<Array<CaroSymbol | null>> = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => null)
  );
  const symbolOrder: CaroSymbol[] = ['X', 'O', 'T'];
  const symbols: Record<string, CaroSymbol> = {};
  playerIds.forEach((id, idx) => {
    symbols[id] = symbolOrder[idx] ?? 'X';
  });

  return {
    size,
    board,
    currentTurnIndex: 0,
    symbols,
    blockBothEnds,
    lastMove: null,
    winningLine: [],
    winnerId: null,
    isDraw: false,
    turnDeadline: now + CARO_TURN_SECONDS * 1000,
    moveCount: 0,
  };
}

export function checkCaroWinAt(
  board: Array<Array<CaroSymbol | null>>,
  r: number,
  c: number,
  symbol: CaroSymbol,
  blockBothEnds: boolean
): CaroCoord[] | null {
  const size = board.length;

  for (const [dr, dc] of DIRECTIONS) {
    const line: CaroCoord[] = [{ r, c }];

    // Forward
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr][nc] === symbol) {
      line.push({ r: nr, c: nc });
      nr += dr;
      nc += dc;
    }
    const endForwardBlocked =
      nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr][nc] !== null && board[nr][nc] !== symbol;

    // Backward
    let br = r - dr;
    let bc = c - dc;
    while (br >= 0 && br < size && bc >= 0 && bc < size && board[br][bc] === symbol) {
      line.unshift({ r: br, c: bc });
      br -= dr;
      bc -= dc;
    }
    const endBackwardBlocked =
      br >= 0 && br < size && bc >= 0 && bc < size && board[br][bc] !== null && board[br][bc] !== symbol;

    if (line.length >= 5) {
      // Standard Vietnamese Caro rule: exactly 5 blocked on both ends doesn't win if blockBothEnds is enabled (6+ always wins)
      if (blockBothEnds && line.length === 5 && endForwardBlocked && endBackwardBlocked) {
        continue;
      }
      return line;
    }
  }

  return null;
}

export function applyCaroMove(
  state: CaroState,
  playerIds: string[],
  playerId: string,
  r: number,
  c: number,
  now = Date.now()
): { state: CaroState; error?: string } {
  if (state.winnerId || state.isDraw) {
    return { state, error: 'Ván cờ đã kết thúc.' };
  }
  const activePlayerId = playerIds[state.currentTurnIndex];
  if (playerId !== activePlayerId) {
    return { state, error: 'Chưa đến lượt của bạn.' };
  }
  if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r >= state.size || c < 0 || c >= state.size) {
    return { state, error: 'Tọa độ không hợp lệ.' };
  }
  if (state.board[r][c] !== null) {
    return { state, error: 'Ô này đã có quân.' };
  }

  const symbol = state.symbols[playerId];
  const nextBoard = state.board.map((row, rowIdx) =>
    rowIdx === r ? row.map((cell, colIdx) => (colIdx === c ? symbol : cell)) : row
  );
  const nextMoveCount = state.moveCount + 1;
  const winLine = checkCaroWinAt(nextBoard, r, c, symbol, state.blockBothEnds);

  if (winLine) {
    return {
      state: {
        ...state,
        board: nextBoard,
        lastMove: { r, c },
        winningLine: winLine,
        winnerId: playerId,
        moveCount: nextMoveCount,
      },
    };
  }

  const isDraw = nextMoveCount >= state.size * state.size;
  const nextTurnIndex = isDraw ? state.currentTurnIndex : (state.currentTurnIndex + 1) % playerIds.length;

  return {
    state: {
      ...state,
      board: nextBoard,
      currentTurnIndex: nextTurnIndex,
      lastMove: { r, c },
      isDraw,
      moveCount: nextMoveCount,
      turnDeadline: now + CARO_TURN_SECONDS * 1000,
    },
  };
}

// ==========================================
// Caro AI Engine (Heuristic + Alpha-Beta Minimax)
// ==========================================

function getCandidateMoves(board: Array<Array<CaroSymbol | null>>): CaroCoord[] {
  const size = board.length;
  const visited = new Set<number>();
  const candidates: CaroCoord[] = [];
  let hasAny = false;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (board[r][c] !== null) {
        hasAny = true;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr][nc] === null) {
              const key = nr * size + nc;
              if (!visited.has(key)) {
                visited.add(key);
                candidates.push({ r: nr, c: nc });
              }
            }
          }
        }
      }
    }
  }

  if (!hasAny) {
    const center = Math.floor(size / 2);
    return [{ r: center, c: center }];
  }
  return candidates;
}

function evaluatePatternScore(count: number, openEnds: number, isSelf: boolean): number {
  if (count >= 5) return isSelf ? 1_000_000 : 900_000;
  if (openEnds === 0) return 0;

  if (count === 4) {
    if (openEnds === 2) return isSelf ? 120_000 : 95_000;
    return isSelf ? 18_000 : 14_000;
  }
  if (count === 3) {
    if (openEnds === 2) return isSelf ? 10_000 : 8_200;
    return isSelf ? 1_200 : 900;
  }
  if (count === 2) {
    if (openEnds === 2) return isSelf ? 650 : 500;
    return isSelf ? 120 : 90;
  }
  return openEnds === 2 ? 30 : 10;
}

function scoreCellForSymbol(
  board: Array<Array<CaroSymbol | null>>,
  r: number,
  c: number,
  symbol: CaroSymbol,
  isSelf: boolean,
  blockBothEnds: boolean
): number {
  const size = board.length;
  let total = 0;

  for (const [dr, dc] of DIRECTIONS) {
    let count = 1;
    let openEnds = 0;

    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr][nc] === symbol) {
      count++;
      nr += dr;
      nc += dc;
    }
    if (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr][nc] === null) {
      openEnds++;
    }

    let br = r - dr;
    let bc = c - dc;
    while (br >= 0 && br < size && bc >= 0 && bc < size && board[br][bc] === symbol) {
      count++;
      br -= dr;
      bc -= dc;
    }
    if (br >= 0 && br < size && bc >= 0 && bc < size && board[br][bc] === null) {
      openEnds++;
    }

    if (blockBothEnds && count === 5 && openEnds === 0) {
      continue;
    }
    total += evaluatePatternScore(count, openEnds, isSelf);
  }
  return total;
}

function evaluateBoardHeuristic(
  board: Array<Array<CaroSymbol | null>>,
  botSymbol: CaroSymbol,
  oppSymbols: CaroSymbol[],
  blockBothEnds: boolean
): number {
  const size = board.length;
  let score = 0;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const cell = board[r][c];
      if (!cell) continue;
      if (cell === botSymbol) {
        score += scoreCellForSymbol(board, r, c, botSymbol, true, blockBothEnds) * 0.1;
      } else if (oppSymbols.includes(cell)) {
        score -= scoreCellForSymbol(board, r, c, cell, false, blockBothEnds) * 0.11;
      }
    }
  }
  return score;
}

export function chooseCaroBotMove(
  state: CaroState,
  botId: string,
  difficulty: BotDifficulty,
  randomFn: () => number = Math.random
): CaroCoord {
  const botSymbol = state.symbols[botId];
  const oppSymbols = Object.entries(state.symbols)
    .filter(([id]) => id !== botId)
    .map(([, sym]) => sym);

  const candidates = getCandidateMoves(state.board);
  if (candidates.length === 1) return candidates[0];

  // Score every candidate move immediately for attack + defense
  const scored = candidates.map((coord) => {
    const attack = scoreCellForSymbol(
      state.board,
      coord.r,
      coord.c,
      botSymbol,
      true,
      state.blockBothEnds
    );
    let defense = 0;
    for (const oppSym of oppSymbols) {
      defense = Math.max(
        defense,
        scoreCellForSymbol(state.board, coord.r, coord.c, oppSym, false, state.blockBothEnds)
      );
    }
    const centerBias =
      15 - (Math.abs(coord.r - state.size / 2) + Math.abs(coord.c - state.size / 2));
    return {
      coord,
      score: attack * 1.05 + defense + centerBias,
      attack,
      defense,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  // Immediate win or mandatory block
  if (scored[0].attack >= 900_000 || scored[0].defense >= 800_000) {
    return scored[0].coord;
  }

  if (difficulty === 'easy') {
    const topPool = scored.slice(0, Math.min(5, scored.length));
    return topPool[Math.floor(randomFn() * topPool.length)].coord;
  }

  if (difficulty === 'medium') {
    if (randomFn() < 0.8) return scored[0].coord;
    const second = scored[Math.min(1, scored.length - 1)];
    return second.coord;
  }

  // Hard: 2-ply lookahead on top 8 candidates
  const topCandidates = scored.slice(0, Math.min(8, scored.length));
  const primaryOpp = oppSymbols[0] ?? 'O';
  let bestCoord = topCandidates[0].coord;
  let bestVal = -Infinity;

  const workingBoard = state.board.map((row) => [...row]);

  for (const cand of topCandidates) {
    workingBoard[cand.coord.r][cand.coord.c] = botSymbol;
    if (checkCaroWinAt(workingBoard, cand.coord.r, cand.coord.c, botSymbol, state.blockBothEnds)) {
      workingBoard[cand.coord.r][cand.coord.c] = null;
      return cand.coord;
    }

    // Find opponent's strongest reply among local candidates
    const oppCands = getCandidateMoves(workingBoard)
      .map((oc) => ({
        oc,
        val:
          scoreCellForSymbol(workingBoard, oc.r, oc.c, primaryOpp, true, state.blockBothEnds) +
          scoreCellForSymbol(workingBoard, oc.r, oc.c, botSymbol, false, state.blockBothEnds),
      }))
      .sort((a, b) => b.val - a.val)
      .slice(0, 5);

    let worstReply = Infinity;
    for (const opp of oppCands) {
      workingBoard[opp.oc.r][opp.oc.c] = primaryOpp;
      let val: number;
      if (checkCaroWinAt(workingBoard, opp.oc.r, opp.oc.c, primaryOpp, state.blockBothEnds)) {
        val = -800_000;
      } else {
        val =
          cand.score * 0.5 +
          evaluateBoardHeuristic(workingBoard, botSymbol, oppSymbols, state.blockBothEnds);
      }
      workingBoard[opp.oc.r][opp.oc.c] = null;
      if (val < worstReply) worstReply = val;
    }

    workingBoard[cand.coord.r][cand.coord.c] = null;
    if (worstReply > bestVal) {
      bestVal = worstReply;
      bestCoord = cand.coord;
    }
  }

  return bestCoord;
}
