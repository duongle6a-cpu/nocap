import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Flag,
  Moon,
  RotateCcw,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import { GAMES_META } from '../constants/games.js';
import type { DrawAction, GameType, PublicRoomState } from '../shared/types.js';
import { soundFx } from '../utils/sound.js';
import { AvatarBadge } from './AvatarBadge.js';
import { CaroGame } from './games/CaroGame.js';
import { ChessGame } from './games/ChessGame.js';
import { DrawGuessGame } from './games/DrawGuessGame.js';
import { OAnQuanGame } from './games/OAnQuanGame.js';
import { RpsGame } from './games/RpsGame.js';

interface GameArenaProps {
  room: PublicRoomState;
  selfId: string;
  secretWord: string | null;
  pingMs: number;
  clockOffsetMs: number;
  isDark: boolean;
  muted: boolean;
  onToggleTheme: () => void;
  onToggleMute: () => void;
  onOpenRules: (game: GameType) => void;
  onLeaveRoom: () => void;
  onStartRoom: () => void;
  onVoteRematch: () => void;
  onResign: () => void;
  onGameAction: (payload: Record<string, unknown>) => void;
  subscribeDrawActions: (cb: (actions: DrawAction[], resetAll?: boolean) => void) => () => void;
  onDrawBatch: (actions: DrawAction[]) => void;
  onDrawUndo: () => void;
  onSendChat: (text: string) => void;
}

export const GameArena: React.FC<GameArenaProps> = ({
  room,
  selfId,
  secretWord,
  pingMs,
  clockOffsetMs,
  isDark,
  muted,
  onToggleTheme,
  onToggleMute,
  onOpenRules,
  onLeaveRoom,
  onStartRoom,
  onVoteRematch,
  onResign,
  onGameAction,
  subscribeDrawActions,
  onDrawBatch,
  onDrawUndo,
  onSendChat,
}) => {
  const [copied, setCopied] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const prevStatusRef = useRef(room.status);

  const meta = GAMES_META[room.config.gameType];
  const isHost = room.hostId === selfId;
  const maxPlayers = room.config.playerCount === 3 ? 3 : 2;
  const humanPlayers = room.players.filter((p) => !p.isBot && p.connected);
  const selfVotedRematch = room.rematchVotes.includes(selfId);

  useEffect(() => {
    if (prevStatusRef.current !== 'finished' && room.status === 'finished' && room.summary) {
      if (room.summary.winnerIds.includes(selfId)) {
        soundFx.playWin();
      } else {
        soundFx.playLose();
      }
    }
    prevStatusRef.current = room.status;
  }, [room.status, room.summary, selfId]);

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(room.roomCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const disconnectedPlayers = room.players.filter((p) => !p.isBot && !p.connected);

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#F7F5F0] dark:bg-[#121318] text-[#17181C] dark:text-[#F2F0EB]">
      {/* Compact Low-Occlusion Top HUD */}
      <header className="w-full px-4 sm:px-6 py-2.5 border-b border-black/8 dark:border-white/8 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (room.status === 'playing') setConfirmExitOpen(true);
              else onLeaveRoom();
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-black/5 dark:bg-white/6 hover:bg-black/10 dark:hover:bg-white/12 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Rời phòng</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: meta.accentHex }}
              aria-hidden="true"
            />
            <span className="font-display font-bold text-sm sm:text-base truncate">
              {meta.name}
            </span>
            <span className="hidden sm:inline text-xs text-zinc-500 dark:text-zinc-400">
              · {room.config.mode === 'ranked' ? 'Đấu Hạng' : room.config.mode === 'bot' ? 'Đấu Máy' : 'Phòng Riêng'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {room.config.mode === 'custom' && (
            <button
              type="button"
              onClick={handleCopyCode}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-black/5 dark:bg-white/6 text-xs font-mono-tabular font-semibold hover:bg-black/10 dark:hover:bg-white/12 transition-colors whitespace-nowrap cursor-pointer"
              title="Sao chép mã phòng"
            >
              <span>{room.roomCode}</span>
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5 opacity-60" />}
            </button>
          )}

          <div
            className={`hidden sm:flex items-center gap-1 text-xs font-mono-tabular px-2 py-1 ${
              pingMs > 180 ? 'text-amber-500' : 'text-zinc-500 dark:text-zinc-400'
            }`}
            title={pingMs > 180 ? 'Kết nối mạng hơi chậm' : 'Độ trễ ổn định'}
          >
            <Wifi className="w-3.5 h-3.5" />
            <span>{pingMs}ms</span>
          </div>

          {room.status === 'playing' && (
            <button
              type="button"
              onClick={onResign}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors whitespace-nowrap cursor-pointer"
              title="Xin thua"
            >
              <Flag className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Xin thua</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenRules(room.config.gameType)}
            className="p-2 rounded-lg hover:bg-black/6 dark:hover:bg-white/6 transition-colors cursor-pointer"
            aria-label="Luật chơi"
          >
            <BookOpen className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="p-2 rounded-lg hover:bg-black/6 dark:hover:bg-white/6 transition-colors cursor-pointer"
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-zinc-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="p-2 rounded-lg hover:bg-black/6 dark:hover:bg-white/6 transition-colors cursor-pointer"
            aria-label="Chuyển giao diện sáng tối"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Disconnect Grace Alert */}
      {disconnectedPlayers.length > 0 && room.status === 'playing' && (
        <div className="px-4 py-2 bg-amber-500/15 border-b border-amber-500/30 text-center text-xs font-medium text-amber-800 dark:text-amber-200">
          {disconnectedPlayers.map((p) => p.nickname).join(', ')} bị gián đoạn kết nối — hệ thống giữ chỗ trong 20 giây để khôi phục bàn đấu.
        </div>
      )}

      {/* Main Playfield (>80% viewport) */}
      <main className="flex-1 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
        {room.status === 'waiting' ? (
          <div className="w-full max-w-lg p-6 sm:p-8 rounded-3xl bg-white/90 dark:bg-[#191B22] border border-black/10 dark:border-white/10 shadow-xl space-y-6 animate-pop">
            <div className="text-center space-y-2">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Phòng chờ · {meta.name} ({maxPlayers} người)
              </div>
              <div className="flex items-center justify-center gap-3">
                <span className="font-mono-tabular text-3xl font-bold tracking-widest">
                  {room.roomCode}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="p-2 rounded-xl bg-black/5 dark:bg-white/6 hover:bg-black/10 dark:hover:bg-white/12 transition-colors cursor-pointer"
                  aria-label="Sao chép mã phòng"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Chia sẻ mã này để bạn bè tham gia, hoặc chủ phòng có thể bắt đầu ngay với Bot.
              </p>
            </div>

            <div className="space-y-2.5">
              {Array.from({ length: maxPlayers }).map((_, idx) => {
                const p = room.players[idx];
                return (
                  <div
                    key={idx}
                    className="flex items-center justify-between px-4 py-3 rounded-xl bg-black/4 dark:bg-[#121318] border border-black/6 dark:border-white/6"
                  >
                    {p ? (
                      <>
                        <div className="flex items-center gap-3">
                          <AvatarBadge avatarId={p.avatarId} color={p.avatarColor} isBot={p.isBot} />
                          <div>
                            <div className="text-sm font-semibold">
                              {p.nickname} {p.id === selfId ? '(Bạn)' : ''}
                            </div>
                            <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono-tabular">
                              ELO {p.elo} {p.id === room.hostId ? '· Chủ phòng' : ''}
                            </div>
                          </div>
                        </div>
                        <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          Sẵn sàng
                        </span>
                      </>
                    ) : (
                      <div className="text-xs text-zinc-400 py-1">
                        Vị trí #{idx + 1} · Đang chờ người chơi vào phòng...
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {isHost ? (
              <button
                type="button"
                onClick={onStartRoom}
                className={`w-full py-3 rounded-xl text-sm font-bold transition-colors cursor-pointer ${meta.buttonClass}`}
              >
                {room.players.length < maxPlayers
                  ? `Bắt đầu ngay (Điền thêm ${maxPlayers - room.players.length} Bot)`
                  : 'Bắt đầu trận đấu'}
              </button>
            ) : (
              <div className="text-center text-xs text-zinc-500 dark:text-zinc-400">
                Đang chờ chủ phòng bắt đầu trận đấu...
              </div>
            )}
          </div>
        ) : room.game?.kind === 'rps' ? (
          <RpsGame
            room={room}
            state={room.game.state}
            selfId={selfId}
            clockOffsetMs={clockOffsetMs}
            onAction={onGameAction}
          />
        ) : room.game?.kind === 'caro' ? (
          <CaroGame
            room={room}
            state={room.game.state}
            selfId={selfId}
            clockOffsetMs={clockOffsetMs}
            onAction={onGameAction}
          />
        ) : room.game?.kind === 'oanquan' ? (
          <OAnQuanGame
            room={room}
            state={room.game.state}
            selfId={selfId}
            clockOffsetMs={clockOffsetMs}
            onAction={onGameAction}
          />
        ) : room.game?.kind === 'chess' ? (
          <ChessGame
            room={room}
            state={room.game.state}
            selfId={selfId}
            clockOffsetMs={clockOffsetMs}
            onAction={onGameAction}
          />
        ) : room.game?.kind === 'draw' ? (
          <DrawGuessGame
            room={room}
            state={room.game.state}
            selfId={selfId}
            secretWord={secretWord}
            clockOffsetMs={clockOffsetMs}
            subscribeDrawActions={subscribeDrawActions}
            onDrawBatch={onDrawBatch}
            onDrawUndo={onDrawUndo}
            onSendChat={onSendChat}
          />
        ) : null}
      </main>

      {/* Match Summary / Victory Modal */}
      {room.status === 'finished' && room.summary && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/60"
          role="dialog"
          aria-modal="true"
          aria-label="Kết quả trận đấu"
        >
          <div className="w-full max-w-md p-6 rounded-3xl bg-[#F7F5F0] dark:bg-[#191B22] border border-black/10 dark:border-white/10 shadow-2xl space-y-5 animate-pop">
            <div className="text-center space-y-1.5">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center mx-auto">
                <Trophy className="w-6 h-6" />
              </div>
              <h2 className="text-2xl font-bold">
                {room.summary.winnerIds.includes(selfId)
                  ? room.summary.winnerIds.length > 1
                    ? 'Hòa trận!'
                    : 'Chiến thắng!'
                  : 'Kết thúc trận đấu'}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{room.summary.reason}</p>
            </div>

            <div className="space-y-2">
              {room.summary.rankings.map((r) => (
                <div
                  key={r.playerId}
                  className={`flex items-center justify-between px-4 py-3 rounded-xl border ${
                    r.playerId === selfId
                      ? 'border-amber-500/45 bg-amber-500/10'
                      : 'border-black/6 dark:border-white/6 bg-black/3 dark:bg-white/3'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold">
                      #{r.rank} · {r.nickname} {r.playerId === selfId ? '(Bạn)' : ''}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400">{r.scoreLabel}</div>
                  </div>
                  {room.config.mode !== 'bot' && (
                    <div className="text-right font-mono-tabular">
                      <div
                        className={`text-xs font-bold ${
                          r.eloDelta > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : r.eloDelta < 0
                            ? 'text-rose-500'
                            : 'text-zinc-400'
                        }`}
                      >
                        {r.eloDelta > 0 ? `+${r.eloDelta}` : r.eloDelta} ELO
                      </div>
                      <div className="text-[11px] text-zinc-500">{r.newElo}</div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="flex-1 py-2.5 rounded-xl bg-black/6 dark:bg-white/8 hover:bg-black/10 dark:hover:bg-white/14 text-sm font-semibold transition-colors cursor-pointer"
              >
                Về sảnh
              </button>
              <button
                type="button"
                disabled={selfVotedRematch}
                onClick={onVoteRematch}
                className={`flex-1 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 ${meta.buttonClass}`}
              >
                <RotateCcw className="w-4 h-4" />
                <span>
                  {humanPlayers.length > 1
                    ? `Chơi lại (${room.rematchVotes.length}/${humanPlayers.length})`
                    : 'Chơi lại'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Exit Modal (Never use window.confirm) */}
      {confirmExitOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm p-6 rounded-2xl bg-[#F7F5F0] dark:bg-[#191B22] border border-black/10 dark:border-white/10 shadow-2xl space-y-4 animate-pop">
            <h3 className="text-lg font-bold">Rời trận đấu đang diễn ra?</h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {room.config.mode === 'ranked'
                ? 'Thoát giữa trận Đấu Hạng sẽ bị xử thua và trừ điểm ELO/uy tín.'
                : 'Bạn sẽ thoát khỏi ván đấu hiện tại và quay về sảnh chính.'}
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmExitOpen(false)}
                className="px-4 py-2 rounded-xl text-sm font-medium bg-black/6 dark:bg-white/8 hover:bg-black/12 transition-colors cursor-pointer"
              >
                Ở lại
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmExitOpen(false);
                  onLeaveRoom();
                }}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-colors cursor-pointer"
              >
                Xác nhận rời
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
