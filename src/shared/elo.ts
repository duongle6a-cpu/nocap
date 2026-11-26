import type { GameStats, GameType, RankTitle, RoomMode } from './types.js';

export const INITIAL_ELO = 1200;
export const ABANDON_PENALTY_ELO = 15;
export const ABANDON_PENALTY_REP = 5;

export function createEmptyStats(): GameStats {
  return {
    gamesPlayed: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    winStreak: 0,
    bestStreak: 0,
  };
}

export function createInitialEloMap(): Record<GameType, number> {
  return {
    rps: INITIAL_ELO,
    caro: INITIAL_ELO,
    oanquan: INITIAL_ELO,
    chess: INITIAL_ELO,
    draw: INITIAL_ELO,
  };
}

export function createInitialStatsMap(): Record<GameType, GameStats> {
  return {
    rps: createEmptyStats(),
    caro: createEmptyStats(),
    oanquan: createEmptyStats(),
    chess: createEmptyStats(),
    draw: createEmptyStats(),
  };
}

export function getRankTitle(elo: number): RankTitle {
  if (elo >= 1700) return 'Đại kiện tướng';
  if (elo >= 1500) return 'Kiện tướng';
  if (elo >= 1300) return 'Cao thủ';
  if (elo >= 1100) return 'Kỳ thủ';
  return 'Tân binh';
}

export function getKFactor(gamesPlayed: number, mode: RoomMode): number {
  if (mode === 'bot') return 0;
  const base = gamesPlayed < 10 ? 40 : gamesPlayed < 30 ? 32 : 24;
  return mode === 'custom' ? Math.round(base * 0.25) : base;
}

export interface EloParticipantInput {
  id: string;
  elo: number;
  gamesPlayed: number;
  rank: number; // 1 is best; tied players share same rank
}

export function calculateMultiplayerEloDeltas(
  participants: EloParticipantInput[],
  mode: RoomMode
): Record<string, number> {
  const deltas: Record<string, number> = {};
  for (const p of participants) {
    deltas[p.id] = 0;
  }

  if (mode === 'bot' || participants.length < 2) {
    return deltas;
  }

  const n = participants.length;
  for (let i = 0; i < n; i++) {
    const pA = participants[i];
    const k = getKFactor(pA.gamesPlayed, mode);
    let totalActual = 0;
    let totalExpected = 0;

    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const pB = participants[j];
      const expected = 1 / (1 + Math.pow(10, (pB.elo - pA.elo) / 400));
      let actual = 0.5;
      if (pA.rank < pB.rank) actual = 1;
      else if (pA.rank > pB.rank) actual = 0;

      totalActual += actual;
      totalExpected += expected;
    }

    const scale = n > 2 ? 1 / (n - 1) : 1;
    const rawDelta = Math.round(k * scale * (totalActual - totalExpected));
    deltas[pA.id] = rawDelta;
  }

  return deltas;
}

export function computeOverallElo(eloByGame: Record<GameType, number>): number {
  const values = Object.values(eloByGame);
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Math.round(sum / values.length);
}
