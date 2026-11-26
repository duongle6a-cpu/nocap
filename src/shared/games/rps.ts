import type { BotDifficulty, RpsChoice, RpsState } from '../types.js';

export const RPS_TURN_SECONDS = 10;

export function createInitialRpsState(
  playerIds: string[],
  bestOf: 3 | 5 = 3,
  now = Date.now()
): RpsState {
  const scores: Record<string, number> = {};
  const currentChoices: Record<string, RpsChoice | null> = {};
  for (const id of playerIds) {
    scores[id] = 0;
    currentChoices[id] = null;
  }

  return {
    bestOf,
    targetWins: Math.ceil(bestOf / 2),
    round: 1,
    scores,
    currentChoices,
    lockedPlayerIds: [],
    history: [],
    phase: 'choosing',
    roundDeadline: now + RPS_TURN_SECONDS * 1000,
  };
}

export function doesBeat(a: RpsChoice, b: RpsChoice): boolean {
  return (
    (a === 'rock' && b === 'scissors') ||
    (a === 'scissors' && b === 'paper') ||
    (a === 'paper' && b === 'rock')
  );
}

export function isValidRpsChoice(value: unknown): value is RpsChoice {
  return value === 'rock' || value === 'paper' || value === 'scissors';
}

export function submitRpsChoice(
  state: RpsState,
  playerId: string,
  choice: RpsChoice
): { state: RpsState; allLocked: boolean; error?: string } {
  if (state.phase !== 'choosing') {
    return { state, allLocked: false, error: 'Lượt đấu hiện không cho phép chọn.' };
  }
  if (!(playerId in state.currentChoices)) {
    return { state, allLocked: false, error: 'Người chơi không thuộc ván này.' };
  }
  if (state.lockedPlayerIds.includes(playerId)) {
    return { state, allLocked: false, error: 'Bạn đã chốt lựa chọn lượt này.' };
  }

  const nextChoices = { ...state.currentChoices, [playerId]: choice };
  const nextLocked = [...state.lockedPlayerIds, playerId];
  const allLocked = Object.keys(nextChoices).every((id) => nextChoices[id] !== null);

  return {
    state: {
      ...state,
      currentChoices: nextChoices,
      lockedPlayerIds: nextLocked,
    },
    allLocked,
  };
}

export function resolveRpsRound(
  state: RpsState,
  playerIds: string[],
  randomFn: () => number = Math.random
): { state: RpsState; matchWinners: string[] | null } {
  const choicesPool: RpsChoice[] = ['rock', 'paper', 'scissors'];
  const finalizedChoices: Record<string, RpsChoice> = {};

  for (const id of playerIds) {
    const existing = state.currentChoices[id];
    finalizedChoices[id] =
      existing ?? choicesPool[Math.floor(randomFn() * choicesPool.length)];
  }

  const uniqueChoices = Array.from(new Set(Object.values(finalizedChoices)));
  const roundWinnerIds: string[] = [];
  let isDraw = false;

  if (uniqueChoices.length === 1 || uniqueChoices.length === 3) {
    // Either everyone picked same, or all 3 (rock, paper, scissors) appeared
    isDraw = true;
  } else if (uniqueChoices.length === 2) {
    const [c1, c2] = uniqueChoices;
    const winningChoice = doesBeat(c1, c2) ? c1 : c2;
    for (const id of playerIds) {
      if (finalizedChoices[id] === winningChoice) {
        roundWinnerIds.push(id);
      }
    }
  }

  const nextScores = { ...state.scores };
  for (const wId of roundWinnerIds) {
    nextScores[wId] = (nextScores[wId] ?? 0) + 1;
  }

  const nextHistory = [
    ...state.history,
    {
      round: state.round,
      choices: finalizedChoices,
      roundWinnerIds,
      isDraw,
    },
  ];

  // Check if anyone reached targetWins AND has a unique top score (tie-breaker if 2+ reach targetWins together in 3P)
  const maxScore = Math.max(...playerIds.map((id) => nextScores[id] ?? 0));
  const leaders = playerIds.filter((id) => (nextScores[id] ?? 0) === maxScore);
  const matchFinished = maxScore >= state.targetWins && leaders.length === 1;

  return {
    state: {
      ...state,
      scores: nextScores,
      currentChoices: finalizedChoices,
      lockedPlayerIds: playerIds,
      history: nextHistory,
      phase: matchFinished ? 'finished' : 'reveal',
    },
    matchWinners: matchFinished ? leaders : null,
  };
}

export function advanceRpsNextRound(state: RpsState, playerIds: string[], now = Date.now()): RpsState {
  if (state.phase === 'finished') return state;
  const resetChoices: Record<string, RpsChoice | null> = {};
  for (const id of playerIds) {
    resetChoices[id] = null;
  }
  return {
    ...state,
    round: state.round + 1,
    currentChoices: resetChoices,
    lockedPlayerIds: [],
    phase: 'choosing',
    roundDeadline: now + RPS_TURN_SECONDS * 1000,
  };
}

export function chooseRpsBotMove(
  state: RpsState,
  botId: string,
  opponentIds: string[],
  difficulty: BotDifficulty,
  randomFn: () => number = Math.random
): RpsChoice {
  const pool: RpsChoice[] = ['rock', 'paper', 'scissors'];
  const counterOf = (c: RpsChoice): RpsChoice =>
    c === 'rock' ? 'paper' : c === 'paper' ? 'scissors' : 'rock';

  if (difficulty === 'easy' || state.history.length === 0) {
    return pool[Math.floor(randomFn() * 3)];
  }

  const oppId = opponentIds.find((id) => id !== botId);
  if (!oppId) return pool[Math.floor(randomFn() * 3)];

  if (difficulty === 'medium') {
    const lastRound = state.history[state.history.length - 1];
    const oppLast = lastRound.choices[oppId];
    if (oppLast && randomFn() < 0.55) {
      return counterOf(oppLast);
    }
    return pool[Math.floor(randomFn() * 3)];
  }

  // Hard: frequency + transition pattern predictor
  const counts: Record<RpsChoice, number> = { rock: 0, paper: 0, scissors: 0 };
  for (const h of state.history) {
    const c = h.choices[oppId];
    if (c) counts[c]++;
  }
  let predicted: RpsChoice = 'rock';
  if (counts.paper > counts[predicted]) predicted = 'paper';
  if (counts.scissors > counts[predicted]) predicted = 'scissors';

  // Mix 70% counter-prediction, 30% surprise to avoid being exploitable
  if (randomFn() < 0.7) {
    return counterOf(predicted);
  }
  return pool[Math.floor(randomFn() * 3)];
}
