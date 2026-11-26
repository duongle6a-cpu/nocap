import React, { useEffect, useRef, useState } from 'react';
import type { PublicRoomState, RpsChoice, RpsState } from '../../shared/types.js';
import { soundFx } from '../../utils/sound.js';
import { AvatarBadge } from '../AvatarBadge.js';

interface RpsGameProps {
  room: PublicRoomState;
  state: RpsState;
  selfId: string;
  clockOffsetMs: number;
  onAction: (payload: Record<string, unknown>) => void;
}

const CHOICES: Array<{ id: RpsChoice; label: string }> = [
  { id: 'rock', label: 'Búa' },
  { id: 'paper', label: 'Bao' },
  { id: 'scissors', label: 'Kéo' },
];

function RpsGlyph({ choice, className = 'w-10 h-10' }: { choice: RpsChoice; className?: string }) {
  if (choice === 'rock') {
    return (
      <svg viewBox="0 0 36 36" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round">
        <path d="M10 26L6 18l5-8 10-3 8 6-2 11-9 5-8-3z" />
        <path d="M11 10l4 7 9-2" opacity="0.55" />
      </svg>
    );
  }
  if (choice === 'paper') {
    return (
      <svg viewBox="0 0 36 36" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round">
        <rect x="8" y="6" width="20" height="24" rx="3" />
        <path d="M13 13h10M13 18h10M13 23h6" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 36 36" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="25" r="4" />
      <circle cx="25" cy="25" r="4" />
      <path d="M13.5 21.5L24 7M22.5 21.5L12 7" />
    </svg>
  );
}

export const RpsGame: React.FC<RpsGameProps> = ({
  room,
  state,
  selfId,
  clockOffsetMs,
  onAction,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(10);
  const lastRoundRef = useRef(state.round);
  const lastPhaseRef = useRef(state.phase);

  useEffect(() => {
    const update = () => {
      const serverNow = Date.now() + clockOffsetMs;
      const left = Math.max(0, Math.ceil((state.roundDeadline - serverNow) / 1000));
      setSecondsLeft(left);
    };
    update();
    const timer = setInterval(update, 200);
    return () => clearInterval(timer);
  }, [state.roundDeadline, clockOffsetMs]);

  useEffect(() => {
    if (lastPhaseRef.current !== state.phase && state.phase === 'reveal') {
      const last = state.history[state.history.length - 1];
      if (last) {
        if (last.roundWinnerIds.includes(selfId)) soundFx.playCorrect();
        else if (!last.isDraw) soundFx.playLose();
        else soundFx.playMove();
      }
    }
    lastPhaseRef.current = state.phase;
    lastRoundRef.current = state.round;
  }, [state.phase, state.round, state.history, selfId]);

  const selfLocked = state.lockedPlayerIds.includes(selfId);
  const selfChoice = state.currentChoices[selfId];
  const lastRound = state.history[state.history.length - 1];

  const handlePick = (choice: RpsChoice) => {
    if (state.phase !== 'choosing' || selfLocked) return;
    soundFx.playMove();
    onAction({ choice });
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col items-center justify-center gap-6 py-2">
      {/* Match Progress & Clock */}
      <div className="w-full flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 rounded-2xl bg-white/80 dark:bg-[#1B1D25] border border-black/8 dark:border-white/8">
        <div className="flex items-center gap-3 text-sm">
          <span className="font-semibold">Hiệp {state.round}</span>
          <span aria-hidden="true" className="text-zinc-400">·</span>
          <span className="text-zinc-600 dark:text-zinc-400">
            BO{state.bestOf} (Chạm {state.targetWins} điểm)
          </span>
          {room.players.length === 3 && (
            <>
              <span aria-hidden="true" className="text-zinc-400">·</span>
              <span className="text-zinc-600 dark:text-zinc-400">Vòng tròn 3 người</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            {state.phase === 'choosing' ? 'Thời gian chọn' : 'Công bố kết quả'}
          </span>
          <span
            className={`font-mono-tabular text-lg font-bold ${
              secondsLeft <= 3 && state.phase === 'choosing'
                ? 'text-rose-500'
                : 'text-lime-600 dark:text-lime-400'
            }`}
          >
            {state.phase === 'choosing' ? `${secondsLeft}s` : '—'}
          </span>
        </div>
      </div>

      {/* Players Arena Row */}
      <div
        className={`w-full grid gap-4 ${
          room.players.length === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'
        }`}
      >
        {room.players.map((player) => {
          const score = state.scores[player.id] ?? 0;
          const hasLocked = state.lockedPlayerIds.includes(player.id);
          const revealedChoice =
            state.phase !== 'choosing' || player.id === selfId
              ? state.currentChoices[player.id]
              : null;
          const wonLastRound =
            state.phase !== 'choosing' && lastRound?.roundWinnerIds.includes(player.id);

          return (
            <div
              key={player.id}
              className={`p-5 rounded-2xl border transition-all duration-200 flex flex-col justify-between gap-4 ${
                wonLastRound
                  ? 'bg-lime-500/12 border-lime-500/50'
                  : 'bg-white/80 dark:bg-[#1B1D25] border-black/8 dark:border-white/8'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <AvatarBadge
                    avatarId={player.avatarId}
                    color={player.avatarColor}
                    isBot={player.isBot}
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-sm truncate">
                      {player.nickname} {player.id === selfId ? '(Bạn)' : ''}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono-tabular">
                      ELO {player.elo}
                    </div>
                  </div>
                </div>

                {/* Score Pips */}
                <div className="flex items-center gap-1.5">
                  {Array.from({ length: state.targetWins }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`w-3 h-3 rounded-full border transition-colors ${
                        idx < score
                          ? 'bg-lime-500 border-lime-500'
                          : 'border-zinc-300 dark:border-zinc-700'
                      }`}
                    />
                  ))}
                  <span className="ml-1 font-mono-tabular text-sm font-bold">{score}</span>
                </div>
              </div>

              {/* Revealed / Pending Choice Stage */}
              <div className="h-24 rounded-xl bg-black/4 dark:bg-[#121318] flex items-center justify-center">
                {revealedChoice ? (
                  <div className="flex flex-col items-center gap-1.5 animate-pop text-zinc-900 dark:text-lime-400">
                    <RpsGlyph choice={revealedChoice} className="w-10 h-10" />
                    <span className="text-xs font-semibold">
                      {CHOICES.find((c) => c.id === revealedChoice)?.label}
                    </span>
                  </div>
                ) : hasLocked ? (
                  <span className="text-xs font-medium text-lime-600 dark:text-lime-400">
                    Đã chốt lựa chọn
                  </span>
                ) : (
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    Đang suy nghĩ...
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Round Result Banner */}
      {state.phase === 'reveal' && lastRound && (
        <div className="text-sm font-semibold px-5 py-2.5 rounded-xl bg-zinc-900 text-lime-400 dark:bg-lime-500 dark:text-zinc-950 animate-pop">
          {lastRound.isDraw
            ? 'Hòa lượt! Chuẩn bị hiệp tiếp theo...'
            : `${lastRound.roundWinnerIds
                .map((id) => room.players.find((p) => p.id === id)?.nickname ?? '')
                .join(' & ')} thắng lượt này!`}
        </div>
      )}

      {/* Action Choice Cards */}
      <div className="w-full max-w-xl grid grid-cols-3 gap-3 sm:gap-4">
        {CHOICES.map((c) => {
          const isSelected = selfChoice === c.id;
          const disabled = state.phase !== 'choosing' || selfLocked;
          return (
            <button
              key={c.id}
              type="button"
              disabled={disabled}
              onClick={() => handlePick(c.id)}
              className={`group min-h-[112px] p-4 rounded-2xl border-2 flex flex-col items-center justify-center gap-2.5 transition-all duration-150 ${
                isSelected
                  ? 'border-lime-500 bg-lime-500 text-zinc-950 scale-[1.02] shadow-lg'
                  : disabled
                  ? 'border-black/6 dark:border-white/6 bg-white/50 dark:bg-[#1B1D25]/60 opacity-55 cursor-not-allowed'
                  : 'border-black/10 dark:border-white/10 bg-white dark:bg-[#1B1D25] hover:border-lime-500 hover:-translate-y-0.5 cursor-pointer'
              }`}
            >
              <RpsGlyph choice={c.id} className="w-9 h-9" />
              <span className="text-sm font-bold whitespace-nowrap">{c.label}</span>
            </button>
          );
        })}
      </div>

      {/* Compact History Strip */}
      {state.history.length > 0 && (
        <div className="w-full flex items-center gap-3 overflow-x-auto py-1 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="shrink-0 font-medium">Lịch sử:</span>
          {state.history.map((h) => (
            <span key={h.round} className="shrink-0 font-mono-tabular">
              V{h.round}:{' '}
              {h.isDraw
                ? 'Hòa'
                : h.roundWinnerIds
                    .map((id) => room.players.find((p) => p.id === id)?.nickname)
                    .join(', ')}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
