import type { GameConfig, GameType, PlayerCount } from '../src/shared/types.js';

export interface QueueEntry {
  guestId: string;
  elo: number;
  pingMs: number;
  config: GameConfig;
  joinedAt: number;
}

export interface MatchGroup {
  gameType: GameType;
  targetPlayers: PlayerCount;
  entries: QueueEntry[];
  fillWithBots: boolean;
}

export class SmartMatchmaker {
  private queues = new Map<string, QueueEntry[]>();

  private keyFor(gameType: GameType, playerCount: PlayerCount): string {
    return `${gameType}:${playerCount}`;
  }

  public enqueue(entry: QueueEntry): void {
    this.remove(entry.guestId);
    const key = this.keyFor(entry.config.gameType, entry.config.playerCount);
    const list = this.queues.get(key) ?? [];
    list.push(entry);
    this.queues.set(key, list);
  }

  public remove(guestId: string): void {
    for (const [key, list] of this.queues.entries()) {
      const filtered = list.filter((e) => e.guestId !== guestId);
      if (filtered.length === 0) {
        this.queues.delete(key);
      } else if (filtered.length !== list.length) {
        this.queues.set(key, filtered);
      }
    }
  }

  public getEntry(guestId: string): QueueEntry | null {
    for (const list of this.queues.values()) {
      const found = list.find((e) => e.guestId === guestId);
      if (found) return found;
    }
    return null;
  }

  public getQueueCount(gameType: GameType, playerCount: PlayerCount): number {
    return this.queues.get(this.keyFor(gameType, playerCount))?.length ?? 0;
  }

  public allowedEloSpread(waitMs: number): number {
    const steps = Math.floor(waitMs / 5000);
    return 120 + steps * 80;
  }

  public findMatches(now = Date.now()): MatchGroup[] {
    const matched: MatchGroup[] = [];

    for (const [key, list] of this.queues.entries()) {
      if (list.length < 2) continue;

      const [gameTypeStr, countStr] = key.split(':');
      const gameType = gameTypeStr as GameType;
      const targetPlayers = Number(countStr) as PlayerCount;

      // Sort oldest-first so longest waiters have priority
      list.sort((a, b) => a.joinedAt - b.joinedAt);

      const usedIds = new Set<string>();

      for (let i = 0; i < list.length; i++) {
        const anchor = list[i];
        if (usedIds.has(anchor.guestId)) continue;

        const waitMs = now - anchor.joinedAt;
        const spread = this.allowedEloSpread(waitMs);

        // Find compatible candidates sorted by ELO closeness + ping closeness
        const compatible = list
          .filter((cand) => {
            if (cand.guestId === anchor.guestId || usedIds.has(cand.guestId)) return false;
            const candSpread = this.allowedEloSpread(now - cand.joinedAt);
            const effectiveSpread = Math.max(spread, candSpread);
            return Math.abs(cand.elo - anchor.elo) <= effectiveSpread;
          })
          .sort((a, b) => {
            const scoreA = Math.abs(a.elo - anchor.elo) + Math.abs(a.pingMs - anchor.pingMs) * 0.5;
            const scoreB = Math.abs(b.elo - anchor.elo) + Math.abs(b.pingMs - anchor.pingMs) * 0.5;
            return scoreA - scoreB;
          });

        if (compatible.length >= targetPlayers - 1) {
          const groupEntries = [anchor, ...compatible.slice(0, targetPlayers - 1)];
          for (const g of groupEntries) usedIds.add(g.guestId);
          matched.push({
            gameType,
            targetPlayers,
            entries: groupEntries,
            fillWithBots: false,
          });
        }
      }

      if (usedIds.size > 0) {
        const remaining = list.filter((e) => !usedIds.has(e.guestId));
        if (remaining.length === 0) this.queues.delete(key);
        else this.queues.set(key, remaining);
      }
    }

    return matched;
  }

  public getStatusSnapshot(now = Date.now()): Array<{
    entry: QueueEntry;
    waitingSeconds: number;
    eloRange: number;
    queuedPlayers: number;
    canAddBot: boolean;
  }> {
    const out: Array<{
      entry: QueueEntry;
      waitingSeconds: number;
      eloRange: number;
      queuedPlayers: number;
      canAddBot: boolean;
    }> = [];

    for (const list of this.queues.values()) {
      for (const entry of list) {
        const waitMs = Math.max(0, now - entry.joinedAt);
        const waitingSeconds = Math.floor(waitMs / 1000);
        out.push({
          entry,
          waitingSeconds,
          eloRange: this.allowedEloSpread(waitMs),
          queuedPlayers: list.length,
          canAddBot: waitingSeconds >= 15,
        });
      }
    }
    return out;
  }
}
