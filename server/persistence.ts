import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  ABANDON_PENALTY_ELO,
  ABANDON_PENALTY_REP,
  calculateMultiplayerEloDeltas,
  computeOverallElo,
  createInitialEloMap,
  createInitialStatsMap,
  getRankTitle,
} from '../src/shared/elo.js';
import type {
  GameType,
  GuestProfile,
  LeaderboardEntry,
  MatchRecord,
  RoomMode,
} from '../src/shared/types.js';

interface DatabaseSchema {
  profiles: Record<string, GuestProfile>;
  matches: MatchRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'arcade_db.json');
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const VALID_AVATARS = ['fox', 'owl', 'tiger', 'crane', 'koi', 'turtle', 'phoenix', 'wolf'];
const VALID_COLORS = [
  '#E11D48',
  '#2563EB',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#0891B2',
  '#65A30D',
  '#DB2777',
];

class PersistenceStore {
  private db: DatabaseSchema = { profiles: {}, matches: [] };
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
        if (parsed && typeof parsed.profiles === 'object' && Array.isArray(parsed.matches)) {
          this.db = {
            profiles: parsed.profiles,
            matches: parsed.matches,
          };
        }
      } else {
        this.writeAtomic();
      }
    } catch {
      this.db = { profiles: {}, matches: [] };
    }
  }

  private scheduleSave(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.writeAtomic();
    }, 350);
  }

  private writeAtomic(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(this.db, null, 2), 'utf-8');
      fs.renameSync(tmpFile, DB_FILE);
    } catch {
      // Non-fatal in ephemeral read-only environments; in-memory state stays intact
    }
  }

  public flushNow(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.writeAtomic();
  }

  public signGuestToken(guestId: string): string {
    const hmac = crypto.createHmac('sha256', SESSION_SECRET).update(guestId).digest('hex');
    return `${guestId}.${hmac}`;
  }

  public verifyGuestToken(guestId: string, token: string): boolean {
    if (!guestId || !token || typeof token !== 'string') return false;
    const expected = this.signGuestToken(guestId);
    const bufA = Buffer.from(expected, 'utf-8');
    const bufB = Buffer.from(token, 'utf-8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  public createOrUpdateGuest(params: {
    guestId?: string;
    sessionToken?: string;
    nickname: string;
    avatarId?: string;
    avatarColor?: string;
  }): { profile: GuestProfile; sessionToken: string } {
    const cleanNick = params.nickname
      .trim()
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .slice(0, 20) || `Khách_${Math.floor(1000 + Math.random() * 9000)}`;

    const avatarId = VALID_AVATARS.includes(params.avatarId ?? '')
      ? (params.avatarId as string)
      : VALID_AVATARS[0];
    const avatarColor = VALID_COLORS.includes(params.avatarColor ?? '')
      ? (params.avatarColor as string)
      : VALID_COLORS[0];

    if (
      params.guestId &&
      params.sessionToken &&
      this.verifyGuestToken(params.guestId, params.sessionToken) &&
      this.db.profiles[params.guestId]
    ) {
      const existing = this.db.profiles[params.guestId];
      existing.nickname = cleanNick;
      existing.avatarId = avatarId;
      existing.avatarColor = avatarColor;
      existing.lastSeen = Date.now();
      this.scheduleSave();
      return {
        profile: existing,
        sessionToken: params.sessionToken,
      };
    }

    const guestId = `g_${crypto.randomBytes(8).toString('hex')}`;
    const now = Date.now();
    const eloByGame = createInitialEloMap();
    const profile: GuestProfile = {
      guestId,
      nickname: cleanNick,
      avatarId,
      avatarColor,
      overallElo: computeOverallElo(eloByGame),
      eloByGame,
      overallStats: {
        gamesPlayed: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        winStreak: 0,
        bestStreak: 0,
      },
      statsByGame: createInitialStatsMap(),
      reputation: 100,
      createdAt: now,
      lastSeen: now,
    };

    this.db.profiles[guestId] = profile;
    this.scheduleSave();
    return {
      profile,
      sessionToken: this.signGuestToken(guestId),
    };
  }

  public getProfile(guestId: string): GuestProfile | null {
    return this.db.profiles[guestId] ?? null;
  }

  public applyMatchOutcome(params: {
    gameType: GameType;
    mode: RoomMode;
    reason: string;
    participants: Array<{ id: string; nickname: string; isBot: boolean; rank: number }>;
  }): Record<string, { eloDelta: number; newElo: number }> {
    const humans = params.participants.filter((p) => !p.isBot && this.db.profiles[p.id]);
    const eloInput = humans.map((p) => {
      const prof = this.db.profiles[p.id];
      return {
        id: p.id,
        elo: prof.eloByGame[params.gameType],
        gamesPlayed: prof.statsByGame[params.gameType].gamesPlayed,
        rank: p.rank,
      };
    });

    const deltas = calculateMultiplayerEloDeltas(eloInput, params.mode);
    const resultMap: Record<string, { eloDelta: number; newElo: number }> = {};

    const minRank = Math.min(...params.participants.map((p) => p.rank));
    const maxRank = Math.max(...params.participants.map((p) => p.rank));
    const isFullTie = minRank === maxRank;

    const recordParticipants: MatchRecord['participants'] = [];

    for (const p of params.participants) {
      if (p.isBot) {
        resultMap[p.id] = { eloDelta: 0, newElo: 1200 };
        recordParticipants.push({
          id: p.id,
          nickname: p.nickname,
          isBot: true,
          rank: p.rank,
          eloBefore: 1200,
          eloAfter: 1200,
          eloDelta: 0,
        });
        continue;
      }

      const prof = this.db.profiles[p.id];
      if (!prof) {
        resultMap[p.id] = { eloDelta: 0, newElo: 1200 };
        continue;
      }

      const eloBefore = prof.eloByGame[params.gameType];
      const delta = deltas[p.id] ?? 0;
      const eloAfter = Math.max(400, eloBefore + delta);
      prof.eloByGame[params.gameType] = eloAfter;
      prof.overallElo = computeOverallElo(prof.eloByGame);
      prof.lastSeen = Date.now();

      // Update stats (Bot games still record practice win/loss counts unless desired, let's record ranked/custom stats in game stats and bot separately or overall)
      if (params.mode !== 'bot') {
        const gs = prof.statsByGame[params.gameType];
        const os = prof.overallStats;
        gs.gamesPlayed += 1;
        os.gamesPlayed += 1;

        if (isFullTie) {
          gs.draws += 1;
          os.draws += 1;
        } else if (p.rank === 1) {
          gs.wins += 1;
          os.wins += 1;
          gs.winStreak += 1;
          os.winStreak += 1;
          if (gs.winStreak > gs.bestStreak) gs.bestStreak = gs.winStreak;
          if (os.winStreak > os.bestStreak) os.bestStreak = os.winStreak;
        } else {
          gs.losses += 1;
          os.losses += 1;
          gs.winStreak = 0;
          os.winStreak = 0;
        }
      }

      resultMap[p.id] = { eloDelta: delta, newElo: eloAfter };
      recordParticipants.push({
        id: p.id,
        nickname: p.nickname,
        isBot: false,
        rank: p.rank,
        eloBefore,
        eloAfter,
        eloDelta: delta,
      });
    }

    this.db.matches.unshift({
      id: `m_${crypto.randomBytes(6).toString('hex')}`,
      gameType: params.gameType,
      mode: params.mode,
      playerCount: params.participants.length,
      timestamp: Date.now(),
      participants: recordParticipants,
      reason: params.reason,
    });
    if (this.db.matches.length > 500) {
      this.db.matches.length = 500;
    }

    this.scheduleSave();
    return resultMap;
  }

  public applyAbandonPenalty(guestId: string, gameType: GameType, mode: RoomMode): void {
    const prof = this.db.profiles[guestId];
    if (!prof || mode === 'bot') return;

    const penalty = mode === 'ranked' ? ABANDON_PENALTY_ELO : 5;
    prof.eloByGame[gameType] = Math.max(400, prof.eloByGame[gameType] - penalty);
    prof.overallElo = computeOverallElo(prof.eloByGame);
    prof.reputation = Math.max(0, prof.reputation - ABANDON_PENALTY_REP);
    this.scheduleSave();
  }

  public getLeaderboard(game: GameType | 'all' = 'all', limit = 50): LeaderboardEntry[] {
    const profiles = Object.values(this.db.profiles);
    const mapped = profiles.map((p) => {
      const elo = game === 'all' ? p.overallElo : p.eloByGame[game];
      const stats = game === 'all' ? p.overallStats : p.statsByGame[game];
      const winrate =
        stats.gamesPlayed > 0 ? Math.round((stats.wins / stats.gamesPlayed) * 100) : 0;
      return {
        guestId: p.guestId,
        nickname: p.nickname,
        avatarId: p.avatarId,
        avatarColor: p.avatarColor,
        elo,
        title: getRankTitle(elo),
        gamesPlayed: stats.gamesPlayed,
        wins: stats.wins,
        winrate,
        bestStreak: stats.bestStreak,
        reputation: p.reputation,
      };
    });

    mapped.sort((a, b) => {
      if (b.elo !== a.elo) return b.elo - a.elo;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return b.winrate - a.winrate;
    });

    return mapped.slice(0, limit).map((entry, idx) => ({
      rank: idx + 1,
      ...entry,
    }));
  }

  public getPlayerHistory(guestId: string, limit = 20): MatchRecord[] {
    return this.db.matches
      .filter((m) => m.participants.some((p) => p.id === guestId))
      .slice(0, limit);
  }
}

export const persistence = new PersistenceStore();
