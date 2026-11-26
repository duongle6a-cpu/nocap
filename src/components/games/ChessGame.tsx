import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Move, type PieceSymbol } from 'chess.js';
import { Crown } from 'lucide-react';
import type { ChessState, PublicRoomState } from '../../shared/types.js';
import { soundFx } from '../../utils/sound.js';
import { AvatarBadge } from '../AvatarBadge.js';

interface ChessGameProps {
  room: PublicRoomState;
  state: ChessState;
  selfId: string;
  clockOffsetMs: number;
  onAction: (payload: Record<string, unknown>) => void;
}

const UNICODE_PIECES: Record<'w' | 'b', Record<PieceSymbol, string>> = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec < 10 ? '0' : ''}${sec}`;
}

export const ChessGame: React.FC<ChessGameProps> = ({
  room,
  state,
  selfId,
  clockOffsetMs,
  onAction,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string } | null>(
    null
  );
  const [displayClocks, setDisplayClocks] = useState<Record<string, number>>(state.clocksMs);
  const prevMoveLenRef = useRef(state.moveHistory.length);

  const chess = useMemo(() => new Chess(state.fen), [state.fen]);
  const activeTurn = chess.turn();
  const activePlayerId = activeTurn === 'w' ? state.whiteId : state.blackId;
  const selfIsBlack = selfId === state.blackId;
  const isSelfTurn =
    selfId === activePlayerId &&
    state.winnerId === null &&
    !state.isCheckmate &&
    !state.isDraw &&
    !state.boutPauseUntil;

  useEffect(() => {
    setSelectedSquare(null);
    setPendingPromotion(null);
  }, [state.fen]);

  useEffect(() => {
    if (state.moveHistory.length > prevMoveLenRef.current) {
      if (state.inCheck) soundFx.playCheck();
      else soundFx.playMove();
    }
    prevMoveLenRef.current = state.moveHistory.length;
  }, [state.moveHistory.length, state.inCheck]);

  useEffect(() => {
    const update = () => {
      if (state.winnerId !== null || state.boutPauseUntil) {
        setDisplayClocks(state.clocksMs);
        return;
      }
      const serverNow = Date.now() + clockOffsetMs;
      const elapsed = Math.max(0, serverNow - state.lastTickAt);
      setDisplayClocks({
        ...state.clocksMs,
        [activePlayerId]: Math.max(0, (state.clocksMs[activePlayerId] ?? 0) - elapsed),
      });
    };
    update();
    const timer = setInterval(update, 200);
    return () => clearInterval(timer);
  }, [state.clocksMs, state.lastTickAt, activePlayerId, state.winnerId, state.boutPauseUntil, clockOffsetMs]);

  const legalMovesFromSelected = useMemo(() => {
    if (!selectedSquare || !isSelfTurn) return [];
    return chess.moves({ square: selectedSquare as Move['from'], verbose: true });
  }, [chess, selectedSquare, isSelfTurn]);

  const targetSquareMap = useMemo(() => {
    const map = new Map<string, Move[]>();
    for (const m of legalMovesFromSelected) {
      const list = map.get(m.to) ?? [];
      list.push(m);
      map.set(m.to, list);
    }
    return map;
  }, [legalMovesFromSelected]);

  const boardMatrix = chess.board();
  const displayRanks = selfIsBlack ? [...RANKS].reverse() : RANKS;
  const displayFiles = selfIsBlack ? [...FILES].reverse() : FILES;

  const handleSquareClick = (square: string) => {
    if (!isSelfTurn) return;

    if (selectedSquare && targetSquareMap.has(square)) {
      const moves = targetSquareMap.get(square) ?? [];
      const needsPromotion = moves.some((m) => m.promotion);
      if (needsPromotion) {
        setPendingPromotion({ from: selectedSquare, to: square });
        return;
      }
      onAction({ from: selectedSquare, to: square });
      setSelectedSquare(null);
      return;
    }

    const piece = chess.get(square as Move['from']);
    if (piece && piece.color === activeTurn) {
      setSelectedSquare((prev) => (prev === square ? null : square));
    } else {
      setSelectedSquare(null);
    }
  };

  const whitePlayer = room.players.find((p) => p.id === state.whiteId);
  const blackPlayer = room.players.find((p) => p.id === state.blackId);
  const challengerPlayer = state.challengerId
    ? room.players.find((p) => p.id === state.challengerId)
    : null;

  const topPlayer = selfIsBlack ? whitePlayer : blackPlayer;
  const bottomPlayer = selfIsBlack ? blackPlayer : whitePlayer;

  const renderPlayerBar = (
    p: typeof whitePlayer,
    colorSide: 'w' | 'b',
    captured: string[]
  ) => {
    if (!p) return null;
    const isTurn = activePlayerId === p.id && state.winnerId === null && !state.boutPauseUntil;
    const clock = displayClocks[p.id] ?? 0;

    return (
      <div
        className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border transition-colors ${
          isTurn
            ? 'border-amber-500 bg-amber-500/12'
            : 'border-black/8 dark:border-white/8 bg-white/85 dark:bg-[#1B1D25]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <AvatarBadge avatarId={p.avatarId} color={p.avatarColor} size="sm" isBot={p.isBot} />
          <div className="min-w-0">
            <div className="text-xs font-semibold flex items-center gap-1.5 truncate">
              <span>{colorSide === 'w' ? 'Trắng' : 'Đen'}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">
                {p.nickname} {p.id === selfId ? '(Bạn)' : ''}
              </span>
              {state.isTrioRotation && (
                <span className="text-[11px] font-mono-tabular text-amber-600 dark:text-amber-400 ml-1">
                  ({state.kingWins[p.id] ?? 0}/{state.targetKingWins} Vua)
                </span>
              )}
            </div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
              {captured.map((cap, i) => (
                <span key={i} className="text-sm leading-none">
                  {UNICODE_PIECES[colorSide === 'w' ? 'b' : 'w'][cap as PieceSymbol]}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div
          className={`px-3 py-1 rounded-lg font-mono-tabular text-base font-bold ${
            clock <= 15000
              ? 'bg-rose-500/20 text-rose-500'
              : isTurn
              ? 'bg-amber-500 text-zinc-950'
              : 'bg-black/6 dark:bg-white/6'
          }`}
        >
          {formatClock(clock)}
        </div>
      </div>
    );
  };

  return (
    <div className="w-full flex flex-col lg:flex-row items-center justify-center gap-5">
      {/* Main Chessboard Column */}
      <div className="w-full max-w-[min(92vw,540px)] flex flex-col gap-2.5">
        {renderPlayerBar(
          topPlayer,
          selfIsBlack ? 'w' : 'b',
          selfIsBlack ? state.capturedByWhite : state.capturedByBlack
        )}

        <div className="relative w-full aspect-square p-2 rounded-2xl bg-[#2B241D] dark:bg-[#1B1D25] border border-black/15 dark:border-white/10 shadow-2xl">
          <div className="w-full h-full grid grid-cols-8 grid-rows-8 rounded-lg overflow-hidden">
            {displayRanks.map((rank) =>
              displayFiles.map((file) => {
                const square = `${file}${rank}`;
                const rIdx = 8 - Number(rank);
                const fIdx = FILES.indexOf(file);
                const isLight = (rIdx + fIdx) % 2 === 0;
                const piece = boardMatrix[rIdx][fIdx];
                const isSelected = selectedSquare === square;
                const isLegalTarget = targetSquareMap.has(square);
                const isLastMove =
                  state.lastMove?.from === square || state.lastMove?.to === square;
                const isCheckedKing =
                  state.inCheck && piece?.type === 'k' && piece.color === activeTurn;

                return (
                  <button
                    key={square}
                    type="button"
                    onClick={() => handleSquareClick(square)}
                    aria-label={`Ô ${square}`}
                    className={`relative flex items-center justify-center select-none transition-colors duration-100 ${
                      isCheckedKing
                        ? 'bg-rose-500/75'
                        : isSelected
                        ? 'bg-amber-400/70'
                        : isLastMove
                        ? isLight
                          ? 'bg-[#E9D89C]'
                          : 'bg-[#9E8848]'
                        : isLight
                        ? 'bg-[#EEE4D0]'
                        : 'bg-[#7A614B]'
                    }`}
                  >
                    {piece && (
                      <span
                        className={`text-[clamp(1.6rem,4.5vw,2.7rem)] leading-none ${
                          piece.color === 'w'
                            ? 'text-[#FFFFFF] drop-shadow-[0_1.5px_2px_rgba(0,0,0,0.85)]'
                            : 'text-[#18181B] drop-shadow-[0_1px_1px_rgba(255,255,255,0.28)]'
                        }`}
                      >
                        {UNICODE_PIECES[piece.color][piece.type]}
                      </span>
                    )}
                    {isLegalTarget && !piece && (
                      <span className="absolute w-3 h-3 rounded-full bg-zinc-900/35" />
                    )}
                    {isLegalTarget && piece && (
                      <span className="absolute inset-1 rounded-full border-[3px] border-amber-500/80 pointer-events-none" />
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Promotion Modal */}
          {pendingPromotion && (
            <div className="absolute inset-0 bg-black/60 flex items-center justify-center rounded-2xl z-20">
              <div className="p-5 rounded-2xl bg-[#F7F5F0] dark:bg-[#191B22] border border-white/15 shadow-2xl space-y-3 animate-pop">
                <div className="text-sm font-bold text-center">Chọn quân phong cấp</div>
                <div className="flex items-center gap-2.5">
                  {(['q', 'r', 'b', 'n'] as const).map((promo) => (
                    <button
                      key={promo}
                      type="button"
                      onClick={() => {
                        onAction({
                          from: pendingPromotion.from,
                          to: pendingPromotion.to,
                          promotion: promo,
                        });
                        setPendingPromotion(null);
                      }}
                      className="w-14 h-14 rounded-xl bg-amber-500/15 hover:bg-amber-500/30 border border-amber-500/40 text-3xl flex items-center justify-center cursor-pointer"
                    >
                      {UNICODE_PIECES[activeTurn][promo]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Trio Bout Pause Overlay */}
          {state.boutPauseUntil && (
            <div className="absolute inset-0 bg-black/55 flex items-center justify-center rounded-2xl z-20">
              <div className="px-6 py-4 rounded-2xl bg-[#191B22] text-white text-center border border-amber-500/40 animate-pop">
                <div className="text-sm font-bold text-amber-400">Đang xoay vòng Vua Ở Lại Bàn</div>
                <div className="text-xs text-zinc-300 mt-1">{state.drawReason ?? 'Chuẩn bị hiệp mới...'}</div>
              </div>
            </div>
          )}
        </div>

        {renderPlayerBar(
          bottomPlayer,
          selfIsBlack ? 'b' : 'w',
          selfIsBlack ? state.capturedByBlack : state.capturedByWhite
        )}
      </div>

      {/* Right Side Info: Trio Challenger + Move Notation */}
      <div className="w-full lg:w-68 shrink-0 flex flex-col gap-3">
        {state.isTrioRotation && challengerPlayer && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-400">
              <Crown className="w-4 h-4" />
              Chế độ 3 người · Vua Ở Lại Bàn
            </div>
            <div className="flex items-center gap-2.5 pt-1">
              <AvatarBadge
                avatarId={challengerPlayer.avatarId}
                color={challengerPlayer.avatarColor}
                size="sm"
              />
              <div className="text-xs">
                <div className="font-semibold">
                  Thách đấu chờ: {challengerPlayer.nickname}{' '}
                  {challengerPlayer.id === selfId ? '(Bạn)' : ''}
                </div>
                <div className="text-zinc-500 dark:text-zinc-400 font-mono-tabular">
                  Thắng Vua: {state.kingWins[challengerPlayer.id] ?? 0}/{state.targetKingWins} · Hiệp {state.boutsPlayed + 1}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="p-4 rounded-2xl bg-white/85 dark:bg-[#1B1D25] border border-black/8 dark:border-white/8 flex flex-col h-56 lg:h-80">
          <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 pb-2 border-b border-black/6 dark:border-white/6">
            Biên bản nước đi ({state.moveHistory.length})
          </div>
          <div className="flex-1 overflow-y-auto pt-2 font-mono-tabular text-xs space-y-1">
            {state.moveHistory.length === 0 ? (
              <div className="text-zinc-400 py-4 text-center">Chưa có nước đi</div>
            ) : (
              Array.from({ length: Math.ceil(state.moveHistory.length / 2) }).map((_, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1 py-0.5">
                  <span className="col-span-2 text-zinc-400">{idx + 1}.</span>
                  <span className="col-span-5 font-medium">{state.moveHistory[idx * 2]}</span>
                  <span className="col-span-5 font-medium text-zinc-600 dark:text-zinc-300">
                    {state.moveHistory[idx * 2 + 1] ?? ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
