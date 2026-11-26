import React, { useEffect, useRef, useState } from 'react';
import type { CaroState, CaroSymbol, PublicRoomState } from '../../shared/types.js';
import { soundFx } from '../../utils/sound.js';
import { AvatarBadge } from '../AvatarBadge.js';

interface CaroGameProps {
  room: PublicRoomState;
  state: CaroState;
  selfId: string;
  clockOffsetMs: number;
  onAction: (payload: Record<string, unknown>) => void;
}

function SymbolMark({ symbol, sizeClass = 'w-4 h-4' }: { symbol: CaroSymbol; sizeClass?: string }) {
  if (symbol === 'X') {
    return (
      <svg viewBox="0 0 24 24" className={`${sizeClass} text-rose-600 dark:text-rose-400`} fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    );
  }
  if (symbol === 'O') {
    return (
      <svg viewBox="0 0 24 24" className={`${sizeClass} text-blue-600 dark:text-blue-400`} fill="none" stroke="currentColor" strokeWidth="3.2">
        <circle cx="12" cy="12" r="7" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={`${sizeClass} text-emerald-600 dark:text-emerald-400`} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round">
      <path d="M12 4.5l8 14H4l8-14z" />
    </svg>
  );
}

export const CaroGame: React.FC<CaroGameProps> = ({
  room,
  state,
  selfId,
  clockOffsetMs,
  onAction,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(30);
  const prevMoveCountRef = useRef(state.moveCount);

  const activePlayer = room.players[state.currentTurnIndex];
  const isSelfTurn = activePlayer?.id === selfId && !state.winnerId && !state.isDraw;
  const selfSymbol = state.symbols[selfId];

  useEffect(() => {
    const update = () => {
      const serverNow = Date.now() + clockOffsetMs;
      setSecondsLeft(Math.max(0, Math.ceil((state.turnDeadline - serverNow) / 1000)));
    };
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [state.turnDeadline, clockOffsetMs]);

  useEffect(() => {
    if (state.moveCount > prevMoveCountRef.current) {
      if (state.winnerId) soundFx.playWin();
      else soundFx.playStone();
    }
    prevMoveCountRef.current = state.moveCount;
  }, [state.moveCount, state.winnerId]);

  const winSet = new Set(state.winningLine.map((coord) => `${coord.r}:${coord.c}`));

  const handleCellClick = (r: number, c: number) => {
    if (!isSelfTurn || state.board[r][c] !== null) return;
    soundFx.playStone();
    onAction({ r, c });
  };

  return (
    <div className="w-full h-full flex flex-col lg:flex-row items-center justify-center gap-5">
      {/* Board Stage */}
      <div className="w-full max-w-[min(88vw,640px)] aspect-square p-2 sm:p-3 rounded-2xl bg-[#EFE6D5] dark:bg-[#1D1F27] border border-black/10 dark:border-white/10 shadow-xl flex flex-col">
        <div
          className="w-full h-full grid border border-black/15 dark:border-white/12 bg-[#FAF5EC] dark:bg-[#15171E]"
          style={{
            gridTemplateColumns: `repeat(${state.size}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${state.size}, minmax(0, 1fr))`,
          }}
        >
          {state.board.map((row, r) =>
            row.map((cell, c) => {
              const isLast = state.lastMove?.r === r && state.lastMove?.c === c;
              const isWin = winSet.has(`${r}:${c}`);
              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  disabled={!isSelfTurn || cell !== null}
                  onClick={() => handleCellClick(r, c)}
                  aria-label={`Ô hàng ${r + 1} cột ${c + 1}`}
                  className={`relative flex items-center justify-center border-[0.5px] border-black/12 dark:border-white/10 transition-colors duration-100 ${
                    isWin
                      ? 'bg-amber-400/35 dark:bg-amber-400/25'
                      : isLast
                      ? 'bg-rose-500/10 dark:bg-white/8'
                      : isSelfTurn && cell === null
                      ? 'hover:bg-black/5 dark:hover:bg-white/6 cursor-pointer'
                      : 'cursor-default'
                  }`}
                >
                  {cell && (
                    <span className="animate-stone-drop flex items-center justify-center w-[76%] h-[76%]">
                      <SymbolMark symbol={cell} sizeClass="w-full h-full" />
                    </span>
                  )}
                  {isLast && !isWin && (
                    <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-amber-500" />
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Compact Side Panel */}
      <div className="w-full lg:w-64 shrink-0 flex flex-col gap-3">
        <div className="p-4 rounded-2xl bg-white/85 dark:bg-[#1B1D25] border border-black/8 dark:border-white/8 space-y-3">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>
              Bàn {state.size}x{state.size} · {state.blockBothEnds ? 'Chặn 2 đầu' : 'Tự do'}
            </span>
            <span className="font-mono-tabular font-semibold text-sm text-zinc-900 dark:text-white">
              {state.winnerId || state.isDraw ? 'Kết thúc' : `${secondsLeft}s`}
            </span>
          </div>

          <div className="space-y-2">
            {room.players.map((p, idx) => {
              const sym = state.symbols[p.id];
              const isTurn = !state.winnerId && !state.isDraw && state.currentTurnIndex === idx;
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between gap-2.5 p-2.5 rounded-xl border transition-colors ${
                    isTurn
                      ? 'border-rose-500/60 bg-rose-500/8 dark:bg-rose-500/12'
                      : 'border-transparent bg-black/3 dark:bg-white/3'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <AvatarBadge avatarId={p.avatarId} color={p.avatarColor} size="sm" isBot={p.isBot} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">
                        {p.nickname} {p.id === selfId ? '(Bạn)' : ''}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {isTurn ? 'Đang đi...' : `ELO ${p.elo}`}
                      </div>
                    </div>
                  </div>
                  <div className="w-6 h-6 rounded-md bg-white dark:bg-[#121318] flex items-center justify-center shrink-0">
                    <SymbolMark symbol={sym} sizeClass="w-4 h-4" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="px-4 py-3 rounded-xl bg-white/70 dark:bg-[#1B1D25]/80 border border-black/6 dark:border-white/6 text-xs text-zinc-600 dark:text-zinc-400 flex items-center justify-between">
          <span>Quân của bạn</span>
          <span className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-white">
            {selfSymbol && <SymbolMark symbol={selfSymbol} sizeClass="w-4 h-4" />}
            {selfSymbol === 'T' ? 'Tam giác' : selfSymbol}
          </span>
        </div>
      </div>
    </div>
  );
};
