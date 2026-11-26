import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eraser, PaintBucket, PenLine, RotateCcw, Send, Trash2 } from 'lucide-react';
import type { DrawAction, DrawPoint, DrawState, PublicRoomState } from '../../shared/types.js';
import { soundFx } from '../../utils/sound.js';
import { AvatarBadge } from '../AvatarBadge.js';

interface DrawGuessGameProps {
  room: PublicRoomState;
  state: DrawState;
  selfId: string;
  secretWord: string | null;
  clockOffsetMs: number;
  subscribeDrawActions: (cb: (actions: DrawAction[], resetAll?: boolean) => void) => () => void;
  onDrawBatch: (actions: DrawAction[]) => void;
  onDrawUndo: () => void;
  onSendChat: (text: string) => void;
}

const CANVAS_W = 960;
const CANVAS_H = 600;

const PALETTE = [
  '#18181B',
  '#7C3AED',
  '#F43F5E',
  '#0284C7',
  '#059669',
  '#D97706',
  '#EC4899',
  '#4F46E5',
  '#78350F',
  '#FFFFFF',
];

const BRUSH_SIZES = [3, 6, 12, 20];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [24, 24, 27];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function floodFillCanvas(
  ctx: CanvasRenderingContext2D,
  normX: number,
  normY: number,
  fillColorHex: string
) {
  const startX = Math.max(0, Math.min(CANVAS_W - 1, Math.floor(normX * CANVAS_W)));
  const startY = Math.max(0, Math.min(CANVAS_H - 1, Math.floor(normY * CANVAS_H)));
  const img = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
  const data = img.data;
  const startIdx = (startY * CANVAS_W + startX) * 4;
  const targetR = data[startIdx];
  const targetG = data[startIdx + 1];
  const targetB = data[startIdx + 2];

  const [fillR, fillG, fillB] = hexToRgb(fillColorHex);
  if (
    Math.abs(targetR - fillR) < 8 &&
    Math.abs(targetG - fillG) < 8 &&
    Math.abs(targetB - fillB) < 8
  ) {
    return;
  }

  const visited = new Uint8Array(CANVAS_W * CANVAS_H);
  const queue = new Int32Array(CANVAS_W * CANVAS_H);
  let head = 0;
  let tail = 0;
  queue[tail++] = startY * CANVAS_W + startX;
  visited[startY * CANVAS_W + startX] = 1;

  const tol = 32;
  const matchesTarget = (pixelOffset: number) => {
    const i = pixelOffset * 4;
    return (
      Math.abs(data[i] - targetR) <= tol &&
      Math.abs(data[i + 1] - targetG) <= tol &&
      Math.abs(data[i + 2] - targetB) <= tol
    );
  };

  while (head < tail) {
    const p = queue[head++];
    const i = p * 4;
    data[i] = fillR;
    data[i + 1] = fillG;
    data[i + 2] = fillB;
    data[i + 3] = 255;

    const x = p % CANVAS_W;
    const y = (p / CANVAS_W) | 0;

    if (x > 0 && !visited[p - 1] && matchesTarget(p - 1)) {
      visited[p - 1] = 1;
      queue[tail++] = p - 1;
    }
    if (x < CANVAS_W - 1 && !visited[p + 1] && matchesTarget(p + 1)) {
      visited[p + 1] = 1;
      queue[tail++] = p + 1;
    }
    if (y > 0 && !visited[p - CANVAS_W] && matchesTarget(p - CANVAS_W)) {
      visited[p - CANVAS_W] = 1;
      queue[tail++] = p - CANVAS_W;
    }
    if (y < CANVAS_H - 1 && !visited[p + CANVAS_W] && matchesTarget(p + CANVAS_W)) {
      visited[p + CANVAS_W] = 1;
      queue[tail++] = p + CANVAS_W;
    }
  }

  ctx.putImageData(img, 0, 0);
}

function renderActionOnCanvas(ctx: CanvasRenderingContext2D, action: DrawAction) {
  if (action.type === 'clear') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    return;
  }

  if (action.type === 'fill') {
    floodFillCanvas(ctx, action.x, action.y, action.color);
    return;
  }

  if (action.type === 'stroke' && action.points.length > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = action.isEraser ? '#FFFFFF' : action.color;
    ctx.lineWidth = action.size * (CANVAS_W / 600);
    ctx.beginPath();

    const first = action.points[0];
    ctx.moveTo(first.x * CANVAS_W, first.y * CANVAS_H);
    if (action.points.length === 1) {
      ctx.lineTo(first.x * CANVAS_W + 0.01, first.y * CANVAS_H + 0.01);
    } else {
      for (let i = 1; i < action.points.length; i++) {
        ctx.lineTo(action.points[i].x * CANVAS_W, action.points[i].y * CANVAS_H);
      }
    }
    ctx.stroke();
    ctx.restore();
  }
}

export const DrawGuessGame: React.FC<DrawGuessGameProps> = ({
  room,
  state,
  selfId,
  secretWord,
  clockOffsetMs,
  subscribeDrawActions,
  onDrawBatch,
  onDrawUndo,
  onSendChat,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<'pen' | 'eraser' | 'fill'>('pen');
  const [color, setColor] = useState('#7C3AED');
  const [brushSize, setBrushSize] = useState(6);
  const [chatInput, setChatInput] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(65);

  const drawingRef = useRef(false);
  const activeStrokeIdRef = useRef<string>('');
  const lastPointRef = useRef<DrawPoint | null>(null);
  const pendingPointsRef = useRef<DrawPoint[]>([]);
  const batchBufferRef = useRef<DrawAction[]>([]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const prevGuessedLenRef = useRef(state.guessedPlayerIds.length);

  const isDrawer = state.drawerId === selfId && state.phase === 'drawing';
  const hasGuessed = state.guessedPlayerIds.includes(selfId);

  // Sync round timer
  useEffect(() => {
    const update = () => {
      const serverNow = Date.now() + clockOffsetMs;
      setSecondsLeft(Math.max(0, Math.ceil((state.roundDeadline - serverNow) / 1000)));
    };
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [state.roundDeadline, clockOffsetMs]);

  useEffect(() => {
    if (state.guessedPlayerIds.length > prevGuessedLenRef.current) {
      soundFx.playCorrect();
    }
    prevGuessedLenRef.current = state.guessedPlayerIds.length;
  }, [state.guessedPlayerIds.length]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [room.chat.length]);

  // Initial / reconnect full stroke replay
  const replayAll = useCallback((actions: DrawAction[]) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    for (const act of actions) {
      renderActionOnCanvas(ctx, act);
    }
  }, []);

  useEffect(() => {
    replayAll(state.strokes);
  }, [state.round, replayAll, state.strokes]);

  // Subscribe to real-time incoming stroke batches
  useEffect(() => {
    return subscribeDrawActions((actions, resetAll) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      if (resetAll) {
        replayAll(actions);
        return;
      }
      for (const act of actions) {
        renderActionOnCanvas(ctx, act);
      }
    });
  }, [subscribeDrawActions, replayAll]);

  // Flush batched drawing actions every 35ms for zero-lag network sync
  useEffect(() => {
    const interval = setInterval(() => {
      if (drawingRef.current && pendingPointsRef.current.length >= 2) {
        const pts = pendingPointsRef.current;
        const last = pts[pts.length - 1];
        batchBufferRef.current.push({
          type: 'stroke',
          id: activeStrokeIdRef.current,
          color,
          size: brushSize,
          isEraser: tool === 'eraser',
          points: [...pts],
        });
        pendingPointsRef.current = [last];
      }

      if (batchBufferRef.current.length > 0) {
        const toSend = batchBufferRef.current.splice(0, 40);
        onDrawBatch(toSend);
      }
    }, 35);
    return () => clearInterval(interval);
  }, [color, brushSize, tool, onDrawBatch]);

  const getNormCoords = (e: React.PointerEvent<HTMLCanvasElement>): DrawPoint => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawer) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormCoords(e);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    if (tool === 'fill') {
      const action: DrawAction = {
        type: 'fill',
        id: `f_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        color,
        x: pt.x,
        y: pt.y,
      };
      renderActionOnCanvas(ctx, action);
      onDrawBatch([action]);
      return;
    }

    drawingRef.current = true;
    activeStrokeIdRef.current = `s_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    lastPointRef.current = pt;
    pendingPointsRef.current = [pt];

    renderActionOnCanvas(ctx, {
      type: 'stroke',
      id: activeStrokeIdRef.current,
      color,
      size: brushSize,
      isEraser: tool === 'eraser',
      points: [pt],
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawer || !drawingRef.current || tool === 'fill') return;
    const pt = getNormCoords(e);
    const prev = lastPointRef.current;
    if (!prev) return;

    // Ignore micro-jitter < 0.002
    const dx = pt.x - prev.x;
    const dy = pt.y - prev.y;
    if (dx * dx + dy * dy < 0.000004) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      renderActionOnCanvas(ctx, {
        type: 'stroke',
        id: activeStrokeIdRef.current,
        color,
        size: brushSize,
        isEraser: tool === 'eraser',
        points: [prev, pt],
      });
    }

    lastPointRef.current = pt;
    pendingPointsRef.current.push(pt);
  };

  const finishStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (pendingPointsRef.current.length > 0) {
      batchBufferRef.current.push({
        type: 'stroke',
        id: activeStrokeIdRef.current,
        color,
        size: brushSize,
        isEraser: tool === 'eraser',
        points: [...pendingPointsRef.current],
      });
      pendingPointsRef.current = [];
    }
    lastPointRef.current = null;
  };

  const handleClearCanvas = () => {
    if (!isDrawer) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }
    onDrawBatch([{ type: 'clear', id: `c_${Date.now()}` }]);
  };

  const handleSubmitChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    onSendChat(trimmed);
    setChatInput('');
  };

  const shownWord =
    isDrawer && secretWord
      ? secretWord
      : state.phase === 'round_end'
      ? state.lastWord ?? state.maskedWord
      : state.maskedWord;

  return (
    <div className="w-full max-w-6xl mx-auto flex flex-col lg:flex-row items-stretch gap-4">
      {/* Left/Main Canvas Workspace */}
      <div className="flex-1 flex flex-col gap-3 min-w-0">
        {/* Word Prompt + Round Clock Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-white/85 dark:bg-[#1B1D25] border border-black/8 dark:border-white/8">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            Lượt {state.round}/{state.totalRounds} · Chủ đề:{' '}
            <span className="font-semibold text-violet-600 dark:text-violet-400">
              {state.category}
            </span>
          </div>

          <div className="text-center">
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {isDrawer
                ? 'Từ khóa của bạn'
                : state.phase === 'round_end'
                ? 'Đáp án lượt vừa rồi'
                : 'Đoán từ khóa'}
            </div>
            <div className="font-mono-tabular text-lg sm:text-xl font-bold tracking-widest text-zinc-900 dark:text-white">
              {shownWord}
            </div>
          </div>

          <div className="flex items-center gap-2 font-mono-tabular">
            <span
              className={`px-3 py-1 rounded-lg text-sm font-bold ${
                secondsLeft <= 10
                  ? 'bg-rose-500/20 text-rose-500'
                  : 'bg-violet-600 text-white'
              }`}
            >
              {secondsLeft}s
            </span>
          </div>
        </div>

        {/* Drawing Canvas */}
        <div className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden border-2 border-black/10 dark:border-white/10 bg-white shadow-xl">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            className={`w-full h-full touch-none block ${
              isDrawer ? 'cursor-crosshair' : 'cursor-default'
            }`}
          />

          {state.phase === 'round_end' && (
            <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
              <div className="px-6 py-4 rounded-2xl bg-[#191B22] text-white text-center shadow-2xl animate-pop">
                <div className="text-xs text-zinc-400">Hết lượt</div>
                <div className="text-xl font-bold text-violet-400 mt-1">
                  Đáp án: {state.lastWord}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Drawing Toolbar (Drawer Only) */}
        {isDrawer && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-white/85 dark:bg-[#1B1D25] border border-black/8 dark:border-white/8">
            <div className="flex items-center gap-1.5 flex-wrap">
              {PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => {
                    setColor(hex);
                    if (tool === 'eraser') setTool('pen');
                  }}
                  aria-label={`Màu ${hex}`}
                  className={`w-7 h-7 rounded-full border transition-transform ${
                    color === hex && tool !== 'eraser'
                      ? 'scale-115 ring-2 ring-violet-500 ring-offset-2 dark:ring-offset-[#1B1D25]'
                      : 'border-black/20 dark:border-white/20 hover:scale-105'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {BRUSH_SIZES.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setBrushSize(sz)}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors ${
                    brushSize === sz
                      ? 'border-violet-500 bg-violet-500/15'
                      : 'border-transparent hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                  aria-label={`Cỡ nét ${sz}`}
                >
                  <span
                    className="rounded-full bg-zinc-900 dark:bg-white"
                    style={{ width: Math.min(18, sz + 2), height: Math.min(18, sz + 2) }}
                  />
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTool('pen')}
                className={`p-2 rounded-lg transition-colors ${
                  tool === 'pen'
                    ? 'bg-violet-600 text-white'
                    : 'hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                title="Bút vẽ"
              >
                <PenLine className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setTool('fill')}
                className={`p-2 rounded-lg transition-colors ${
                  tool === 'fill'
                    ? 'bg-violet-600 text-white'
                    : 'hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                title="Đổ màu"
              >
                <PaintBucket className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setTool('eraser')}
                className={`p-2 rounded-lg transition-colors ${
                  tool === 'eraser'
                    ? 'bg-violet-600 text-white'
                    : 'hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                title="Tẩy"
              >
                <Eraser className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onDrawUndo}
                className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                title="Hoàn tác"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleClearCanvas}
                className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10 transition-colors"
                title="Xóa toàn bộ"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right Column: Players + Guessing Chat */}
      <div className="w-full lg:w-80 shrink-0 flex flex-col gap-3">
        <div className="p-3.5 rounded-2xl bg-white/85 dark:bg-[#1B1D25] border border-black/8 dark:border-white/8 space-y-2">
          {room.players.map((p) => {
            const score = state.scores[p.id] ?? 0;
            const drawingNow = p.id === state.drawerId;
            const guessed = state.guessedPlayerIds.includes(p.id);
            return (
              <div
                key={p.id}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl ${
                  drawingNow
                    ? 'bg-violet-500/12 border border-violet-500/40'
                    : guessed
                    ? 'bg-emerald-500/12 border border-emerald-500/35'
                    : 'bg-black/3 dark:bg-white/3'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AvatarBadge avatarId={p.avatarId} color={p.avatarColor} size="sm" isBot={p.isBot} />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">
                      {p.nickname} {p.id === selfId ? '(Bạn)' : ''}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {drawingNow ? 'Đang vẽ' : guessed ? 'Đã đoán đúng' : 'Đang đoán'}
                    </div>
                  </div>
                </div>
                <span className="font-mono-tabular text-sm font-bold">{score}</span>
              </div>
            );
          })}
        </div>

        <div className="flex-1 min-h-[240px] max-h-[420px] flex flex-col rounded-2xl bg-white/85 dark:bg-[#1B1D25] border border-black/8 dark:border-white/8 overflow-hidden">
          <div className="px-4 py-2.5 text-xs font-semibold border-b border-black/6 dark:border-white/6 text-zinc-500 dark:text-zinc-400">
            Khung đoán chữ & Trò chuyện
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
            {room.chat.map((c) => (
              <div
                key={c.id}
                className={`px-2.5 py-1.5 rounded-lg ${
                  c.isCorrectGuess
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                    : c.isCloseGuess
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 font-medium'
                    : c.isSystem
                    ? 'text-zinc-500 dark:text-zinc-400 italic'
                    : 'bg-black/4 dark:bg-white/4'
                }`}
              >
                {!c.isSystem && <span className="font-semibold mr-1.5">{c.senderName}:</span>}
                <span>{c.text}</span>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={handleSubmitChat}
            className="p-2.5 border-t border-black/6 dark:border-white/6 flex items-center gap-2"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              disabled={isDrawer || hasGuessed}
              placeholder={
                isDrawer
                  ? 'Bạn đang vẽ...'
                  : hasGuessed
                  ? 'Bạn đã đoán trúng!'
                  : 'Nhập đáp án (có dấu hoặc không)...'
              }
              className="flex-1 px-3 py-2 rounded-xl bg-black/5 dark:bg-[#121318] text-xs focus:outline-none focus:ring-2 focus:ring-violet-500 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={isDrawer || hasGuessed || !chatInput.trim()}
              className="p-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white disabled:opacity-40 transition-colors"
              aria-label="Gửi đáp án"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
