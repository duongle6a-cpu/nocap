import type { DrawAction, DrawPoint, DrawState } from '../types.js';

export const DRAW_ROUND_SECONDS = 65;

export interface WordEntry {
  word: string;
  category: string;
  strokes?: Array<{ color: string; size: number; points: DrawPoint[] }>;
}

// Built-in procedural vector drawings for 1-player vs Bot (and rich word bank for multiplayer)
export const VECTOR_DRAW_WORD_BANK: WordEntry[] = [
  {
    word: 'Ngôi nhà',
    category: 'Đồ vật',
    strokes: [
      { color: '#1E293B', size: 6, points: [{ x: 0.25, y: 0.45 }, { x: 0.5, y: 0.2 }, { x: 0.75, y: 0.45 }, { x: 0.25, y: 0.45 }] },
      { color: '#E11D48', size: 6, points: [{ x: 0.3, y: 0.45 }, { x: 0.3, y: 0.8 }, { x: 0.7, y: 0.8 }, { x: 0.7, y: 0.45 }] },
      { color: '#D97706', size: 5, points: [{ x: 0.44, y: 0.8 }, { x: 0.44, y: 0.58 }, { x: 0.56, y: 0.58 }, { x: 0.56, y: 0.8 }] },
      { color: '#2563EB', size: 4, points: [{ x: 0.35, y: 0.55 }, { x: 0.41, y: 0.55 }, { x: 0.41, y: 0.62 }, { x: 0.35, y: 0.62 }, { x: 0.35, y: 0.55 }] },
    ],
  },
  {
    word: 'Mặt trời',
    category: 'Thiên nhiên',
    strokes: [
      {
        color: '#F59E0B',
        size: 7,
        points: Array.from({ length: 25 }, (_, i) => {
          const a = (i / 24) * Math.PI * 2;
          return { x: 0.5 + Math.cos(a) * 0.17, y: 0.5 + Math.sin(a) * 0.22 };
        }),
      },
      ...Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return {
          color: '#EA580C',
          size: 5,
          points: [
            { x: 0.5 + Math.cos(a) * 0.22, y: 0.5 + Math.sin(a) * 0.27 },
            { x: 0.5 + Math.cos(a) * 0.32, y: 0.5 + Math.sin(a) * 0.39 },
          ],
        };
      }),
    ],
  },
  {
    word: 'Con cá',
    category: 'Động vật',
    strokes: [
      { color: '#0284C7', size: 6, points: [{ x: 0.25, y: 0.5 }, { x: 0.42, y: 0.32 }, { x: 0.65, y: 0.35 }, { x: 0.72, y: 0.5 }, { x: 0.65, y: 0.65 }, { x: 0.42, y: 0.68 }, { x: 0.25, y: 0.5 }] },
      { color: '#0284C7', size: 6, points: [{ x: 0.72, y: 0.5 }, { x: 0.85, y: 0.35 }, { x: 0.85, y: 0.65 }, { x: 0.72, y: 0.5 }] },
      { color: '#1E293B', size: 6, points: [{ x: 0.36, y: 0.46 }, { x: 0.38, y: 0.46 }] },
      { color: '#38BDF8', size: 4, points: [{ x: 0.5, y: 0.33 }, { x: 0.56, y: 0.22 }, { x: 0.6, y: 0.34 }] },
    ],
  },
  {
    word: 'Cây thông',
    category: 'Thiên nhiên',
    strokes: [
      { color: '#78350F', size: 8, points: [{ x: 0.47, y: 0.72 }, { x: 0.47, y: 0.86 }, { x: 0.53, y: 0.86 }, { x: 0.53, y: 0.72 }] },
      { color: '#059669', size: 6, points: [{ x: 0.5, y: 0.16 }, { x: 0.36, y: 0.36 }, { x: 0.64, y: 0.36 }, { x: 0.5, y: 0.16 }] },
      { color: '#059669', size: 6, points: [{ x: 0.5, y: 0.28 }, { x: 0.3, y: 0.54 }, { x: 0.7, y: 0.54 }, { x: 0.5, y: 0.28 }] },
      { color: '#059669', size: 6, points: [{ x: 0.5, y: 0.42 }, { x: 0.24, y: 0.72 }, { x: 0.76, y: 0.72 }, { x: 0.5, y: 0.42 }] },
    ],
  },
  {
    word: 'Chiếc thuyền',
    category: 'Phương tiện',
    strokes: [
      { color: '#92400E', size: 6, points: [{ x: 0.22, y: 0.62 }, { x: 0.78, y: 0.62 }, { x: 0.68, y: 0.78 }, { x: 0.32, y: 0.78 }, { x: 0.22, y: 0.62 }] },
      { color: '#1E293B', size: 5, points: [{ x: 0.5, y: 0.62 }, { x: 0.5, y: 0.2 }] },
      { color: '#E11D48', size: 5, points: [{ x: 0.5, y: 0.22 }, { x: 0.72, y: 0.52 }, { x: 0.5, y: 0.55 }] },
      { color: '#0284C7', size: 4, points: [{ x: 0.15, y: 0.84 }, { x: 0.35, y: 0.8 }, { x: 0.55, y: 0.85 }, { x: 0.75, y: 0.8 }, { x: 0.88, y: 0.84 }] },
    ],
  },
  {
    word: 'Trái tim',
    category: 'Biểu tượng',
    strokes: [
      {
        color: '#E11D48',
        size: 7,
        points: [
          { x: 0.5, y: 0.35 },
          { x: 0.42, y: 0.23 },
          { x: 0.3, y: 0.24 },
          { x: 0.24, y: 0.38 },
          { x: 0.32, y: 0.56 },
          { x: 0.5, y: 0.78 },
          { x: 0.68, y: 0.56 },
          { x: 0.76, y: 0.38 },
          { x: 0.7, y: 0.24 },
          { x: 0.58, y: 0.23 },
          { x: 0.5, y: 0.35 },
        ],
      },
    ],
  },
  {
    word: 'Ly cà phê',
    category: 'Ẩm thực',
    strokes: [
      { color: '#78350F', size: 6, points: [{ x: 0.34, y: 0.42 }, { x: 0.38, y: 0.76 }, { x: 0.62, y: 0.76 }, { x: 0.66, y: 0.42 }, { x: 0.34, y: 0.42 }] },
      { color: '#78350F', size: 5, points: [{ x: 0.65, y: 0.48 }, { x: 0.74, y: 0.5 }, { x: 0.74, y: 0.64 }, { x: 0.63, y: 0.66 }] },
      { color: '#94A3B8', size: 4, points: [{ x: 0.43, y: 0.35 }, { x: 0.41, y: 0.27 }, { x: 0.45, y: 0.2 }] },
      { color: '#94A3B8', size: 4, points: [{ x: 0.55, y: 0.35 }, { x: 0.53, y: 0.27 }, { x: 0.57, y: 0.2 }] },
    ],
  },
  {
    word: 'Bông hoa',
    category: 'Thiên nhiên',
    strokes: [
      { color: '#059669', size: 6, points: [{ x: 0.5, y: 0.48 }, { x: 0.5, y: 0.85 }] },
      { color: '#059669', size: 5, points: [{ x: 0.5, y: 0.7 }, { x: 0.63, y: 0.62 }, { x: 0.55, y: 0.74 }] },
      { color: '#F59E0B', size: 8, points: [{ x: 0.5, y: 0.38 }, { x: 0.53, y: 0.42 }, { x: 0.5, y: 0.46 }, { x: 0.47, y: 0.42 }, { x: 0.5, y: 0.38 }] },
      { color: '#EC4899', size: 6, points: [{ x: 0.5, y: 0.34 }, { x: 0.44, y: 0.2 }, { x: 0.56, y: 0.2 }, { x: 0.5, y: 0.34 }] },
      { color: '#EC4899', size: 6, points: [{ x: 0.56, y: 0.42 }, { x: 0.68, y: 0.35 }, { x: 0.68, y: 0.49 }, { x: 0.56, y: 0.42 }] },
      { color: '#EC4899', size: 6, points: [{ x: 0.44, y: 0.42 }, { x: 0.32, y: 0.35 }, { x: 0.32, y: 0.49 }, { x: 0.44, y: 0.42 }] },
    ],
  },
  {
    word: 'Đồng hồ',
    category: 'Đồ vật',
    strokes: [
      {
        color: '#1E293B',
        size: 6,
        points: Array.from({ length: 25 }, (_, i) => {
          const a = (i / 24) * Math.PI * 2;
          return { x: 0.5 + Math.cos(a) * 0.22, y: 0.5 + Math.sin(a) * 0.28 };
        }),
      },
      { color: '#E11D48', size: 5, points: [{ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.3 }] },
      { color: '#1E293B', size: 5, points: [{ x: 0.5, y: 0.5 }, { x: 0.63, y: 0.5 }] },
    ],
  },
  {
    word: 'Quả táo',
    category: 'Ẩm thực',
    strokes: [
      { color: '#DC2626', size: 7, points: [{ x: 0.5, y: 0.34 }, { x: 0.36, y: 0.32 }, { x: 0.3, y: 0.5 }, { x: 0.38, y: 0.74 }, { x: 0.5, y: 0.72 }, { x: 0.62, y: 0.74 }, { x: 0.7, y: 0.5 }, { x: 0.64, y: 0.32 }, { x: 0.5, y: 0.34 }] },
      { color: '#78350F', size: 5, points: [{ x: 0.5, y: 0.34 }, { x: 0.53, y: 0.22 }] },
      { color: '#16A34A', size: 5, points: [{ x: 0.52, y: 0.26 }, { x: 0.64, y: 0.22 }, { x: 0.58, y: 0.3 }] },
    ],
  },
];

export const MULTIPLAYER_WORD_BANK: WordEntry[] = [
  ...VECTOR_DRAW_WORD_BANK,
  { word: 'Con mèo', category: 'Động vật' },
  { word: 'Con chó', category: 'Động vật' },
  { word: 'Con voi', category: 'Động vật' },
  { word: 'Bánh mì', category: 'Ẩm thực' },
  { word: 'Phở bò', category: 'Ẩm thực' },
  { word: 'Quả chuối', category: 'Ẩm thực' },
  { word: 'Dưa hấu', category: 'Ẩm thực' },
  { word: 'Xe đạp', category: 'Phương tiện' },
  { word: 'Máy bay', category: 'Phương tiện' },
  { word: 'Ô tô', category: 'Phương tiện' },
  { word: 'Cầu vồng', category: 'Thiên nhiên' },
  { word: 'Ngọn núi', category: 'Thiên nhiên' },
  { word: 'Cánh diều', category: 'Hoạt động' },
  { word: 'Đá bóng', category: 'Hoạt động' },
  { word: 'Cây đàn', category: 'Âm nhạc' },
  { word: 'Quyển sách', category: 'Đồ vật' },
  { word: 'Cái ô', category: 'Đồ vật' },
  { word: 'Đèn lồng', category: 'Văn hóa' },
  { word: 'Nón lá', category: 'Văn hóa' },
  { word: 'Áo dài', category: 'Văn hóa' },
  { word: 'Chìa khóa', category: 'Đồ vật' },
  { word: 'Kính râm', category: 'Đồ vật' },
  { word: 'Kem ốc quế', category: 'Ẩm thực' },
  { word: 'Con bướm', category: 'Động vật' },
];

export function normalizeVietnamese(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

export function evaluateGuess(
  guessText: string,
  secretWord: string
): 'exact' | 'close' | 'miss' {
  const normGuess = normalizeVietnamese(guessText);
  const normSecret = normalizeVietnamese(secretWord);
  if (!normGuess || !normSecret) return 'miss';
  if (normGuess === normSecret) return 'exact';

  if (normSecret.length >= 4 && levenshteinDistance(normGuess, normSecret) <= 2) {
    return 'close';
  }
  return 'miss';
}

export function buildMaskedWord(secretWord: string, revealedIndices: number[]): string {
  return Array.from(secretWord)
    .map((ch, idx) => {
      if (ch === ' ') return '  ';
      if (revealedIndices.includes(idx)) return ch;
      return '_';
    })
    .join(' ');
}

export function pickWordEntry(
  isBotDrawing: boolean,
  usedWords: string[] = [],
  randomFn: () => number = Math.random
): WordEntry {
  const bank = isBotDrawing ? VECTOR_DRAW_WORD_BANK : MULTIPLAYER_WORD_BANK;
  const unused = bank.filter((w) => !usedWords.includes(w.word));
  const pool = unused.length > 0 ? unused : bank;
  return pool[Math.floor(randomFn() * pool.length)];
}

export function createInitialDrawState(
  playerIds: string[],
  botId: string | null,
  roundSeconds = DRAW_ROUND_SECONDS,
  now = Date.now(),
  randomFn: () => number = Math.random
): DrawState {
  const isBotDrawing = botId !== null;
  const drawerOrder = isBotDrawing
    ? [botId]
    : [...playerIds];
  const totalRounds = isBotDrawing ? 5 : Math.max(playerIds.length * 2, 4);
  const drawerId = drawerOrder[0];
  const entry = pickWordEntry(isBotDrawing, [], randomFn);

  const scores: Record<string, number> = {};
  for (const id of playerIds) {
    scores[id] = 0;
  }

  return {
    round: 1,
    totalRounds,
    drawerId,
    drawerOrder,
    maskedWord: buildMaskedWord(entry.word, []),
    wordLength: entry.word.replace(/\s+/g, '').length,
    category: entry.category,
    revealedIndices: [],
    roundDeadline: now + roundSeconds * 1000,
    scores,
    guessedPlayerIds: [],
    strokes: [],
    phase: 'drawing',
    isBotDrawing,
    secretWord: entry.word,
  };
}

export function sanitizeDrawStateForPlayer(state: DrawState, viewerId: string): DrawState {
  const isDrawer = viewerId === state.drawerId;
  const alreadyGuessed = state.guessedPlayerIds.includes(viewerId);
  const showSecret = isDrawer || alreadyGuessed || state.phase !== 'drawing';

  const { secretWord, ...rest } = state;
  return {
    ...rest,
    secretWord: showSecret ? secretWord : undefined,
  };
}

export function revealNextHintIndex(state: DrawState, randomFn: () => number = Math.random): DrawState {
  const word = state.secretWord;
  if (!word) return state;

  const candidateIndices: number[] = [];
  Array.from(word).forEach((ch, idx) => {
    if (ch !== ' ' && !state.revealedIndices.includes(idx)) {
      candidateIndices.push(idx);
    }
  });

  // Never reveal more than half the letters
  const letterCount = Array.from(word).filter((ch) => ch !== ' ').length;
  if (candidateIndices.length === 0 || state.revealedIndices.length >= Math.floor(letterCount / 2)) {
    return state;
  }

  const pick = candidateIndices[Math.floor(randomFn() * candidateIndices.length)];
  const nextRevealed = [...state.revealedIndices, pick];
  return {
    ...state,
    revealedIndices: nextRevealed,
    maskedWord: buildMaskedWord(word, nextRevealed),
  };
}

export function appendDrawActions(
  currentStrokes: DrawAction[],
  incoming: DrawAction[]
): DrawAction[] {
  const next = [...currentStrokes];
  for (const action of incoming) {
    if (action.type === 'clear') {
      next.length = 0;
    } else {
      next.push(action);
    }
  }
  // Cap action buffer to protect memory
  if (next.length > 1500) {
    return next.slice(next.length - 1500);
  }
  return next;
}
