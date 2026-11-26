import React from 'react';
import { BookOpen, X } from 'lucide-react';
import { GAMES_META } from '../constants/games.js';
import type { GameType } from '../shared/types.js';

interface RulesModalProps {
  gameType: GameType | null;
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ gameType, onClose }) => {
  if (!gameType) return null;
  const meta = GAMES_META[gameType];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label={`Luật chơi ${meta.name}`}
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#F7F5F0] dark:bg-[#191B22] border border-black/10 dark:border-white/10 shadow-2xl overflow-hidden animate-pop">
        <div className="flex items-center justify-between px-6 py-4 border-b border-black/8 dark:border-white/8">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5" style={{ color: meta.accentHex }} />
            <h2 className="text-lg font-bold">Luật chơi · {meta.name}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-3.5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          {meta.rulesSummary.map((rule, idx) => (
            <div key={idx} className="flex gap-3">
              <span className="font-mono-tabular text-xs font-semibold text-zinc-400 mt-0.5">
                0{idx + 1}
              </span>
              <p>{rule}</p>
            </div>
          ))}
        </div>
        <div className="px-6 py-4 border-t border-black/8 dark:border-white/8 flex justify-end">
          <button
            onClick={onClose}
            className={`px-5 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${meta.buttonClass}`}
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
};
