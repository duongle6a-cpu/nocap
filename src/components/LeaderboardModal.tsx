import React, { useEffect, useState } from 'react';
import { Trophy, X, History } from 'lucide-react';
import { GAMES_META } from '../constants/games.js';
import type { GameType, LeaderboardEntry, MatchRecord } from '../shared/types.js';
import { AvatarBadge } from './AvatarBadge.js';

interface LeaderboardModalProps {
  open: boolean;
  onClose: () => void;
  currentGuestId?: string;
}

const FILTER_TABS: Array<{ id: GameType | 'all'; label: string }> = [
  { id: 'all', label: 'Tổng hợp' },
  { id: 'rps', label: 'Oẳn Tù Xì' },
  { id: 'caro', label: 'Cờ Caro' },
  { id: 'oanquan', label: 'Ô Ăn Quan' },
  { id: 'chess', label: 'Cờ Vua' },
  { id: 'draw', label: 'Vẽ & Đoán' },
];

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  open,
  onClose,
  currentGuestId,
}) => {
  const [selectedGame, setSelectedGame] = useState<GameType | 'all'>('all');
  const [viewMode, setViewMode] = useState<'ranking' | 'history'>('ranking');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [history, setHistory] = useState<MatchRecord[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);

    if (viewMode === 'ranking') {
      fetch(`/api/leaderboard?game=${selectedGame}`)
        .then((res) => res.json())
        .then((data: { entries: LeaderboardEntry[] }) => {
          if (!cancelled) setEntries(data.entries ?? []);
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else if (currentGuestId) {
      fetch(`/api/history/${currentGuestId}`)
        .then((res) => res.json())
        .then((data: { matches: MatchRecord[] }) => {
          if (!cancelled) setHistory(data.matches ?? []);
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      setLoading(false);
    }

    return () => {
      cancelled = true;
    };
  }, [open, selectedGame, viewMode, currentGuestId]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label="Bảng Vinh Danh"
    >
      <div className="w-full max-w-4xl max-h-[86vh] flex flex-col rounded-2xl bg-[#F7F5F0] dark:bg-[#191B22] border border-black/10 dark:border-white/10 shadow-2xl overflow-hidden animate-pop">
        <div className="flex items-center justify-between px-6 py-4 border-b border-black/8 dark:border-white/8">
          <div className="flex items-center gap-3">
            <Trophy className="w-5 h-5 text-amber-500" />
            <h2 className="text-xl font-bold tracking-tight">Bảng Vinh Danh & Lịch Sử</h2>
          </div>
          <div className="flex items-center gap-2">
            {currentGuestId && (
              <div className="flex items-center gap-1 p-1 rounded-lg bg-black/5 dark:bg-white/5">
                <button
                  onClick={() => setViewMode('ranking')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    viewMode === 'ranking'
                      ? 'bg-white dark:bg-[#252833] text-zinc-900 dark:text-white shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  Xếp hạng
                </button>
                <button
                  onClick={() => setViewMode('history')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                    viewMode === 'history'
                      ? 'bg-white dark:bg-[#252833] text-zinc-900 dark:text-white shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  Lịch sử của bạn
                </button>
              </div>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              aria-label="Đóng"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {viewMode === 'ranking' && (
          <div className="px-6 py-3 border-b border-black/8 dark:border-white/8 flex items-center gap-1.5 overflow-x-auto">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setSelectedGame(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  selectedGame === tab.id
                    ? 'bg-zinc-900 text-white dark:bg-amber-500 dark:text-zinc-950'
                    : 'bg-black/5 dark:bg-white/5 text-zinc-700 dark:text-zinc-300 hover:bg-black/10 dark:hover:bg-white/10'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="py-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
              Đang tải dữ liệu bảng xếp hạng...
            </div>
          ) : viewMode === 'ranking' ? (
            entries.length === 0 ? (
              <div className="py-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
                Chưa có kỳ thủ nào ghi danh. Hãy là người đầu tiên thi đấu xếp hạng!
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="text-xs font-medium text-zinc-500 dark:text-zinc-400 border-b border-black/8 dark:border-white/8">
                      <th className="py-2.5 pr-3">Hạng</th>
                      <th className="py-2.5 pr-4">Người chơi</th>
                      <th className="py-2.5 pr-4">Danh hiệu</th>
                      <th className="py-2.5 pr-4 text-right">ELO</th>
                      <th className="py-2.5 pr-4 text-right">Số trận</th>
                      <th className="py-2.5 pr-4 text-right">Thắng</th>
                      <th className="py-2.5 text-right">Chuỗi dài nhất</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/6 dark:divide-white/6 text-sm">
                    {entries.map((entry) => {
                      const isSelf = entry.guestId === currentGuestId;
                      return (
                        <tr
                          key={entry.guestId}
                          className={
                            isSelf
                              ? 'bg-amber-500/10 dark:bg-amber-500/10 font-medium'
                              : 'hover:bg-black/3 dark:hover:bg-white/3'
                          }
                        >
                          <td className="py-3 pr-3 font-mono-tabular text-zinc-500 dark:text-zinc-400">
                            #{entry.rank}
                          </td>
                          <td className="py-3 pr-4">
                            <div className="flex items-center gap-2.5">
                              <AvatarBadge
                                avatarId={entry.avatarId}
                                color={entry.avatarColor}
                                size="sm"
                              />
                              <span className="truncate max-w-[170px]">{entry.nickname}</span>
                            </div>
                          </td>
                          <td className="py-3 pr-4 text-xs text-zinc-600 dark:text-zinc-300">
                            {entry.title}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono-tabular font-semibold">
                            {entry.elo}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono-tabular text-zinc-600 dark:text-zinc-400">
                            {entry.gamesPlayed}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono-tabular text-zinc-600 dark:text-zinc-400">
                            {entry.winrate}%
                          </td>
                          <td className="py-3 text-right font-mono-tabular text-zinc-600 dark:text-zinc-400">
                            {entry.bestStreak}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : history.length === 0 ? (
            <div className="py-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
              Bạn chưa hoàn thành ván đấu nào.
            </div>
          ) : (
            <div className="space-y-2.5">
              {history.map((m) => {
                const selfPart = m.participants.find((p) => p.id === currentGuestId);
                const meta = GAMES_META[m.gameType];
                return (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white/70 dark:bg-[#222530] border border-black/6 dark:border-white/6"
                  >
                    <div>
                      <div className="font-semibold text-sm">{meta.name}</div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 mt-0.5">
                        <span>{m.mode === 'ranked' ? 'Đấu hạng' : m.mode === 'bot' ? 'Đấu máy' : 'Phòng riêng'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{m.reason}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          {new Date(m.timestamp).toLocaleTimeString('vi-VN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>
                    {selfPart && (
                      <div className="flex items-center gap-3 font-mono-tabular text-sm">
                        <span className={selfPart.rank === 1 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-zinc-500'}>
                          Hạng #{selfPart.rank}
                        </span>
                        {m.mode !== 'bot' && (
                          <span
                            className={
                              selfPart.eloDelta >= 0
                                ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                : 'text-rose-600 dark:text-rose-400 font-semibold'
                            }
                          >
                            {selfPart.eloDelta >= 0 ? `+${selfPart.eloDelta}` : selfPart.eloDelta} ELO
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
