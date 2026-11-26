import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { OaqDirection, OaqPit, OaqState, PublicRoomState } from '../../shared/types.js';
import { soundFx } from '../../utils/sound.js';
import { AvatarBadge } from '../AvatarBadge.js';

interface OAnQuanGameProps {
  room: PublicRoomState;
  state: OaqState;
  selfId: string;
  clockOffsetMs: number;
  onAction: (payload: Record<string, unknown>) => void;
}

function PebbleCluster({ stones, quanCount }: { stones: number; quanCount: number }) {
  const capped = Math.min(stones, 14);
  return (
    <div className="flex flex-wrap items-center justify-center gap-0.5 max-w-[54px]">
      {quanCount > 0 && (
        <span
          className="w-4 h-4 rounded-full bg-gradient-to-br from-amber-500 to-orange-700 border border-amber-200/60 shadow-xs"
          title="Quân Quan"
        />
      )}
      {Array.from({ length: capped }).map((_, idx) => (
        <span
          key={idx}
          className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-700 border border-emerald-200/50 shadow-xs"
        />
      ))}
      {stones > 14 && (
        <span className="text-[10px] font-mono-tabular font-bold text-emerald-700 dark:text-emerald-300">
          +{stones - 14}
        </span>
      )}
    </div>
  );
}

export const OAnQuanGame: React.FC<OAnQuanGameProps> = ({
  room,
  state,
  selfId,
  clockOffsetMs,
  onAction,
}) => {
  const [selectedPit, setSelectedPit] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(35);
  const [animStepIdx, setAnimStepIdx] = useState<number | null>(null);
  const [animPitOverrides, setAnimPitOverrides] = useState<Record<number, { stones: number; quan: number }>>({});
  const lastTurnNumRef = useRef(state.turnNumber);

  const selfPlayer = room.players.find((p) => p.id === selfId);
  const selfSeat = selfPlayer?.seatIndex ?? 0;
  const isSelfTurn =
    state.currentTurnIndex === selfSeat && state.winnerIndex === null && !state.isDraw;

  useEffect(() => {
    const update = () => {
      const serverNow = Date.now() + clockOffsetMs;
      setSecondsLeft(Math.max(0, Math.ceil((state.turnDeadline - serverNow) / 1000)));
    };
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [state.turnDeadline, clockOffsetMs]);

  // Step-by-step sowing animation playback whenever a move completes
  useEffect(() => {
    if (state.turnNumber === lastTurnNumRef.current) return;
    lastTurnNumRef.current = state.turnNumber;
    setSelectedPit(null);

    if (state.lastSteps.length === 0) return;

    const steps = state.lastSteps;
    let idx = 0;
    setAnimStepIdx(0);
    const interval = setInterval(() => {
      const step = steps[idx];
      if (!step) {
        clearInterval(interval);
        setAnimStepIdx(null);
        setAnimPitOverrides({});
        return;
      }

      if (step.type === 'capture') soundFx.playCapture();
      else if (step.type === 'drop') soundFx.playStone();
      else soundFx.playMove();

      setAnimStepIdx(step.pitIndex);
      setAnimPitOverrides((prev) => ({
        ...prev,
        [step.pitIndex]: { stones: step.stonesInPit, quan: step.quanInPit },
      }));

      idx += 1;
      if (idx >= steps.length) {
        clearInterval(interval);
        setTimeout(() => {
          setAnimStepIdx(null);
          setAnimPitOverrides({});
        }, 260);
      }
    }, Math.min(130, Math.max(55, Math.floor(1400 / steps.length))));

    return () => clearInterval(interval);
  }, [state.turnNumber, state.lastSteps]);

  const handleChooseDirection = (direction: OaqDirection) => {
    if (!isSelfTurn || selectedPit === null) return;
    onAction({ pitIndex: selectedPit, direction });
    setSelectedPit(null);
  };

  const getDisplayPit = (pit: OaqPit): { stones: number; quanCount: number } => {
    const ov = animPitOverrides[pit.index];
    if (ov) return { stones: ov.stones, quanCount: ov.quan };
    return { stones: pit.stones, quanCount: pit.quanCount };
  };

  // Layout pits for 2P vs 3P
  const twoPlayerLayout = useMemo(() => {
    if (state.playerCount !== 2) return null;
    if (selfSeat === 1) {
      return {
        leftQuan: state.pits[6],
        rightQuan: state.pits[0],
        topRow: [state.pits[5], state.pits[4], state.pits[3], state.pits[2], state.pits[1]],
        bottomRow: [state.pits[7], state.pits[8], state.pits[9], state.pits[10], state.pits[11]],
      };
    }
    return {
      leftQuan: state.pits[0],
      rightQuan: state.pits[6],
      topRow: [state.pits[11], state.pits[10], state.pits[9], state.pits[8], state.pits[7]],
      bottomRow: [state.pits[1], state.pits[2], state.pits[3], state.pits[4], state.pits[5]],
    };
  }, [state.playerCount, state.pits, selfSeat]);

  const renderPitButton = (pit: OaqPit, clickable: boolean) => {
    const { stones, quanCount } = getDisplayPit(pit);
    const isSelected = selectedPit === pit.index;
    const isAnimActive = animStepIdx === pit.index;

    return (
      <button
        key={pit.index}
        type="button"
        disabled={!clickable || stones <= 0}
        onClick={() => {
          if (!clickable || stones <= 0) return;
          soundFx.playMove();
          setSelectedPit((prev) => (prev === pit.index ? null : pit.index));
        }}
        className={`relative flex flex-col items-center justify-center rounded-xl p-2 transition-all duration-150 ${
          pit.isQuan ? 'min-h-[120px] sm:min-h-[156px]' : 'min-h-[82px] sm:min-h-[96px]'
        } ${
          isAnimActive
            ? 'ring-2 ring-amber-400 bg-amber-500/20 scale-[1.03]'
            : isSelected
            ? 'ring-2 ring-emerald-500 bg-emerald-500/20'
            : clickable && stones > 0
            ? 'bg-[#DCC7A1] dark:bg-[#27221B] hover:bg-[#D2B98B] dark:hover:bg-[#312A21] cursor-pointer'
            : 'bg-[#E3D2B4]/80 dark:bg-[#201C17] cursor-default'
        } border border-amber-900/20 dark:border-amber-200/10`}
      >
        <PebbleCluster stones={stones} quanCount={quanCount} />
        <span className="mt-1.5 font-mono-tabular text-xs font-bold text-amber-950 dark:text-amber-200">
          {pit.isQuan
            ? `${quanCount > 0 ? `Quan (${state.quanValue})` : ''}${stones > 0 ? ` + ${stones}` : ''}` || '0'
            : stones}
        </span>
      </button>
    );
  };

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col items-center justify-center gap-5">
      {/* Player Scoreboard Bar */}
      <div className="w-full flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {room.players.map((p) => {
            const isTurn =
              state.winnerIndex === null && !state.isDraw && state.currentTurnIndex === p.seatIndex;
            const score = state.scores[p.seatIndex] ?? 0;
            const debt = state.borrowed[p.seatIndex] ?? 0;
            return (
              <div
                key={p.id}
                className={`flex items-center gap-3 px-4 py-2.5 rounded-xl border transition-colors ${
                  isTurn
                    ? 'border-emerald-500 bg-emerald-500/12'
                    : 'border-black/8 dark:border-white/8 bg-white/80 dark:bg-[#1B1D25]'
                }`}
              >
                <AvatarBadge avatarId={p.avatarId} color={p.avatarColor} size="sm" isBot={p.isBot} />
                <div>
                  <div className="text-xs font-semibold">
                    {p.nickname} {p.id === selfId ? '(Bạn)' : ''}
                  </div>
                  <div className="text-xs font-mono-tabular text-emerald-700 dark:text-emerald-400 font-bold">
                    {score} điểm {debt > 0 ? `(Nợ ${debt})` : ''}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-3 px-4 py-2 rounded-xl bg-white/80 dark:bg-[#1B1D25] border border-black/8 dark:border-white/8 text-xs">
          <span className="text-zinc-500 dark:text-zinc-400">
            {isSelfTurn ? 'Lượt của bạn' : `Lượt ${room.players[state.currentTurnIndex]?.nickname ?? ''}`}
          </span>
          <span aria-hidden="true" className="text-zinc-400">·</span>
          <span className="font-mono-tabular font-bold text-sm">{secondsLeft}s</span>
        </div>
      </div>

      {/* Board Surface */}
      {state.playerCount === 2 && twoPlayerLayout ? (
        <div className="w-full max-w-3xl p-4 sm:p-6 rounded-3xl bg-[#B88954] dark:bg-[#3A2B1D] border-2 border-[#8B5E34] dark:border-[#5C442E] shadow-2xl">
          <div className="grid grid-cols-7 gap-2 sm:gap-3 items-stretch">
            {/* Left Quan */}
            <div className="col-span-1 flex">
              <div className="w-full flex flex-col justify-center">
                {renderPitButton(twoPlayerLayout.leftQuan, false)}
              </div>
            </div>

            {/* Center 5x2 Civilian Pits */}
            <div className="col-span-5 grid grid-cols-5 gap-2 sm:gap-3">
              {twoPlayerLayout.topRow.map((pit) => renderPitButton(pit, false))}
              {twoPlayerLayout.bottomRow.map((pit) =>
                renderPitButton(pit, isSelfTurn && pit.ownerIndex === selfSeat)
              )}
            </div>

            {/* Right Quan */}
            <div className="col-span-1 flex">
              <div className="w-full flex flex-col justify-center">
                {renderPitButton(twoPlayerLayout.rightQuan, false)}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* 3-Player Triangular Ring Board (18 Pits) */
        <div className="w-full max-w-3xl p-4 sm:p-6 rounded-3xl bg-[#B88954] dark:bg-[#3A2B1D] border-2 border-[#8B5E34] dark:border-[#5C442E] shadow-2xl space-y-4">
          <div className="text-center text-xs font-medium text-amber-950 dark:text-amber-200/80">
            Bàn Tam Giác 18 Ô · Mỗi kỳ thủ 5 ô dân & 3 ô Quan xen kẽ theo chiều kim đồng hồ
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[0, 1, 2].map((sideIdx) => {
              const rotatedSeat = (selfSeat + sideIdx) % 3;
              const quanPit = state.pits[rotatedSeat * 6];
              const sidePits = state.pits.slice(rotatedSeat * 6 + 1, rotatedSeat * 6 + 6);
              const owner = room.players.find((p) => p.seatIndex === rotatedSeat);
              const isOwnSide = rotatedSeat === selfSeat;

              return (
                <div
                  key={rotatedSeat}
                  className={`p-3 rounded-2xl border ${
                    state.currentTurnIndex === rotatedSeat
                      ? 'border-emerald-400 bg-black/12'
                      : 'border-black/15 bg-black/6'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-amber-950 dark:text-amber-100 mb-2">
                    <span>
                      {owner?.nickname ?? `Cửa ${rotatedSeat + 1}`} {isOwnSide ? '(Bạn)' : ''}
                    </span>
                    <span className="font-mono-tabular">
                      Quan #{rotatedSeat + 1}: {quanPit.quanCount > 0 ? `${state.quanValue}đ` : 'Trống'}
                      {quanPit.stones > 0 ? ` +${quanPit.stones}` : ''}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {sidePits.map((pit) => {
                      const { stones } = getDisplayPit(pit);
                      const isSel = selectedPit === pit.index;
                      const isAnim = animStepIdx === pit.index;
                      const clickable = isSelfTurn && isOwnSide && stones > 0;
                      return (
                        <button
                          key={pit.index}
                          type="button"
                          disabled={!clickable}
                          onClick={() => {
                            if (!clickable) return;
                            soundFx.playMove();
                            setSelectedPit((prev) => (prev === pit.index ? null : pit.index));
                          }}
                          className={`min-h-[54px] rounded-lg flex flex-col items-center justify-center p-1 transition-all ${
                            isAnim
                              ? 'ring-2 ring-amber-300 bg-amber-500/30'
                              : isSel
                              ? 'ring-2 ring-emerald-400 bg-emerald-500/30'
                              : clickable
                              ? 'bg-[#E6D5B8] dark:bg-[#27221B] hover:bg-[#D7BE94] cursor-pointer'
                              : 'bg-[#E6D5B8]/70 dark:bg-[#201C17] cursor-default'
                          }`}
                        >
                          <span className="font-mono-tabular text-sm font-bold text-amber-950 dark:text-amber-100">
                            {stones}
                          </span>
                          <span className="text-[10px] text-amber-900/70 dark:text-amber-300/60">
                            sỏi
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Direction Selector Controls */}
      <div className="min-h-[52px] flex items-center justify-center">
        {isSelfTurn ? (
          selectedPit !== null ? (
            <div className="flex items-center gap-3 animate-pop">
              <button
                type="button"
                onClick={() => handleChooseDirection('ccw')}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold shadow-md transition-colors whitespace-nowrap cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Rải Trái
              </button>
              <button
                type="button"
                onClick={() => handleChooseDirection('cw')}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold shadow-md transition-colors whitespace-nowrap cursor-pointer"
              >
                Rải Phải
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Chọn một ô dân có sỏi ở hàng dưới của bạn, sau đó chọn hướng rải Trái hoặc Phải.
            </p>
          )
        ) : (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Đang chờ {room.players[state.currentTurnIndex]?.nickname} thực hiện nước đi...
          </p>
        )}
      </div>
    </div>
  );
};
