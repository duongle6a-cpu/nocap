import type { BotDifficulty, OaqDirection, OaqPit, OaqSowStep, OaqState } from '../types.js';

export const OAQ_TURN_SECONDS = 35;

export function createInitialOaqState(
  playerCount: 2 | 3,
  quanValue: 5 | 10 = 10,
  now = Date.now()
): OaqState {
  const pitCount: 12 | 18 = playerCount === 3 ? 18 : 12;
  const pits: OaqPit[] = [];

  for (let i = 0; i < pitCount; i++) {
    const isQuan = i % 6 === 0;
    const ownerIndex = isQuan ? null : Math.floor(i / 6);
    pits.push({
      index: i,
      isQuan,
      ownerIndex,
      stones: isQuan ? 0 : 5,
      quanCount: isQuan ? 1 : 0,
    });
  }

  return {
    playerCount,
    pitCount,
    quanValue,
    pits,
    scores: Array.from({ length: playerCount }, () => 0),
    borrowed: Array.from({ length: playerCount }, () => 0),
    currentTurnIndex: 0,
    lastSteps: [],
    lastActorIndex: null,
    winnerIndex: null,
    isDraw: false,
    turnDeadline: now + OAQ_TURN_SECONDS * 1000,
    turnNumber: 1,
  };
}

function pitTotalValue(pit: OaqPit, quanValue: number): number {
  return pit.stones + pit.quanCount * quanValue;
}

function pitHasPieces(pit: OaqPit): boolean {
  return pit.stones > 0 || pit.quanCount > 0;
}

function stepPitIndex(current: number, dir: OaqDirection, pitCount: number): number {
  return dir === 'cw'
    ? (current + 1) % pitCount
    : (current - 1 + pitCount) % pitCount;
}

function checkAllQuanEmpty(pits: OaqPit[]): boolean {
  return pits.every((p) => !p.isQuan || !pitHasPieces(p));
}

function applyRebuyIfNeeded(
  pits: OaqPit[],
  scores: number[],
  borrowed: number[],
  playerIndex: number,
  steps: OaqSowStep[]
): void {
  const ownPits = pits.filter((p) => !p.isQuan && p.ownerIndex === playerIndex);
  const hasAnyStone = ownPits.some((p) => p.stones > 0);
  if (hasAnyStone) return;

  // Player has no civilian stones left -> place 1 stone into each of their 5 pits
  if (scores[playerIndex] >= 5) {
    scores[playerIndex] -= 5;
  } else {
    const deficit = 5 - scores[playerIndex];
    scores[playerIndex] = 0;
    borrowed[playerIndex] += deficit;
  }

  for (const p of ownPits) {
    p.stones = 1;
    steps.push({
      pitIndex: p.index,
      type: 'rebuy',
      stonesInPit: p.stones,
      quanInPit: p.quanCount,
      playerIndex,
    });
  }
}

export function getValidOaqPits(state: OaqState, playerIndex: number): number[] {
  return state.pits
    .filter((p) => !p.isQuan && p.ownerIndex === playerIndex && p.stones > 0)
    .map((p) => p.index);
}

export function applyOaqMove(
  state: OaqState,
  playerIndex: number,
  pitIndex: number,
  direction: OaqDirection,
  now = Date.now()
): { state: OaqState; error?: string } {
  if (state.winnerIndex !== null || state.isDraw) {
    return { state, error: 'Ván Ô ăn quan đã kết thúc.' };
  }
  if (playerIndex !== state.currentTurnIndex) {
    return { state, error: 'Chưa đến lượt của bạn.' };
  }
  const startPit = state.pits[pitIndex];
  if (!startPit || startPit.isQuan || startPit.ownerIndex !== playerIndex) {
    return { state, error: 'Ô này không thuộc quyền chọn của bạn.' };
  }
  if (startPit.stones <= 0) {
    return { state, error: 'Ô này không có sỏi để rải.' };
  }

  const pits = state.pits.map((p) => ({ ...p }));
  const scores = [...state.scores];
  const borrowed = [...state.borrowed];
  const steps: OaqSowStep[] = [];

  let cursor = pitIndex;
  let hand = pits[cursor].stones;
  pits[cursor].stones = 0;
  steps.push({
    pitIndex: cursor,
    type: 'pickup',
    stonesInPit: 0,
    quanInPit: pits[cursor].quanCount,
    playerIndex,
  });

  // Sowing loop with safety cap
  let safety = 0;
  while (hand > 0 && safety < 400) {
    safety++;
    while (hand > 0) {
      cursor = stepPitIndex(cursor, direction, state.pitCount);
      pits[cursor].stones += 1;
      hand -= 1;
      steps.push({
        pitIndex: cursor,
        type: 'drop',
        stonesInPit: pits[cursor].stones,
        quanInPit: pits[cursor].quanCount,
        playerIndex,
      });
    }

    // Check next pit after finishing hand
    const nextIdx = stepPitIndex(cursor, direction, state.pitCount);
    const nextPit = pits[nextIdx];

    if (!nextPit.isQuan && nextPit.stones > 0) {
      // Pick up and continue sowing
      cursor = nextIdx;
      hand = pits[cursor].stones;
      pits[cursor].stones = 0;
      steps.push({
        pitIndex: cursor,
        type: 'pickup',
        stonesInPit: 0,
        quanInPit: pits[cursor].quanCount,
        playerIndex,
      });
      continue;
    }

    if (nextPit.isQuan && pitHasPieces(nextPit)) {
      // Stopped by non-empty Quan pit -> turn ends
      break;
    }

    // Next pit is empty -> check consecutive capture chains [empty -> non-empty]
    let checkEmptyIdx = nextIdx;
    while (!pitHasPieces(pits[checkEmptyIdx])) {
      const targetIdx = stepPitIndex(checkEmptyIdx, direction, state.pitCount);
      const targetPit = pits[targetIdx];
      if (!pitHasPieces(targetPit)) {
        // Two consecutive empty pits -> turn ends
        break;
      }
      const gained = pitTotalValue(targetPit, state.quanValue);
      scores[playerIndex] += gained;
      targetPit.stones = 0;
      targetPit.quanCount = 0;
      steps.push({
        pitIndex: targetIdx,
        type: 'capture',
        stonesInPit: 0,
        quanInPit: 0,
        playerIndex,
        capturedPoints: gained,
      });
      checkEmptyIdx = stepPitIndex(targetIdx, direction, state.pitCount);
    }
    break;
  }

  // Check game over (all Quan pits are empty)
  if (checkAllQuanEmpty(pits)) {
    for (const p of pits) {
      if (!p.isQuan && p.ownerIndex !== null && p.stones > 0) {
        scores[p.ownerIndex] += p.stones;
        p.stones = 0;
      }
    }
    // Deduct borrowed stones
    const finalScores = scores.map((s, idx) => s - borrowed[idx]);
    const maxScore = Math.max(...finalScores);
    const winners = finalScores
      .map((s, idx) => ({ s, idx }))
      .filter((x) => x.s === maxScore);

    return {
      state: {
        ...state,
        pits,
        scores: finalScores,
        borrowed: Array.from({ length: state.playerCount }, () => 0),
        lastSteps: steps,
        lastActorIndex: playerIndex,
        winnerIndex: winners.length === 1 ? winners[0].idx : null,
        isDraw: winners.length > 1,
        turnNumber: state.turnNumber + 1,
      },
    };
  }

  // Advance turn and auto-rebuy 5 stones if next player has no civilian stones
  const nextTurnIndex = (state.currentTurnIndex + 1) % state.playerCount;
  applyRebuyIfNeeded(pits, scores, borrowed, nextTurnIndex, steps);

  return {
    state: {
      ...state,
      pits,
      scores,
      borrowed,
      currentTurnIndex: nextTurnIndex,
      lastSteps: steps,
      lastActorIndex: playerIndex,
      turnDeadline: now + OAQ_TURN_SECONDS * 1000,
      turnNumber: state.turnNumber + 1,
    },
  };
}

export function chooseOaqBotMove(
  state: OaqState,
  botIndex: number,
  difficulty: BotDifficulty,
  randomFn: () => number = Math.random
): { pitIndex: number; direction: OaqDirection } {
  const validPits = getValidOaqPits(state, botIndex);
  const moves: Array<{ pitIndex: number; direction: OaqDirection; score: number }> = [];

  for (const pitIndex of validPits) {
    for (const direction of ['cw', 'ccw'] as OaqDirection[]) {
      const sim = applyOaqMove(state, botIndex, pitIndex, direction);
      if (sim.error) continue;
      const netGain =
        (sim.state.scores[botIndex] - sim.state.borrowed[botIndex]) -
        (state.scores[botIndex] - state.borrowed[botIndex]);

      let evalScore = netGain;
      if (sim.state.winnerIndex === botIndex) evalScore += 1000;

      if (difficulty === 'hard' && sim.state.winnerIndex === null && !sim.state.isDraw) {
        // Subtract best opponent immediate gain (1-ply minimax)
        const nextOpp = sim.state.currentTurnIndex;
        const oppPits = getValidOaqPits(sim.state, nextOpp);
        let bestOppGain = 0;
        for (const op of oppPits) {
          for (const od of ['cw', 'ccw'] as OaqDirection[]) {
            const oppSim = applyOaqMove(sim.state, nextOpp, op, od);
            if (oppSim.error) continue;
            const oppGain =
              (oppSim.state.scores[nextOpp] - oppSim.state.borrowed[nextOpp]) -
              (sim.state.scores[nextOpp] - sim.state.borrowed[nextOpp]);
            if (oppGain > bestOppGain) bestOppGain = oppGain;
          }
        }
        evalScore -= bestOppGain * 0.85;
      }

      moves.push({ pitIndex, direction, score: evalScore });
    }
  }

  moves.sort((a, b) => b.score - a.score);
  if (moves.length === 0) {
    return { pitIndex: validPits[0] ?? 1, direction: 'cw' };
  }

  if (difficulty === 'easy') {
    return moves[Math.floor(randomFn() * moves.length)];
  }
  if (difficulty === 'medium' && moves.length > 1 && randomFn() < 0.25) {
    return moves[1];
  }
  return moves[0];
}
