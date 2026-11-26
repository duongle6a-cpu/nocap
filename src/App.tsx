import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { GameArena } from './components/GameArena.js';
import { LeaderboardModal } from './components/LeaderboardModal.js';
import { RulesModal } from './components/RulesModal.js';
import { TitleLobby } from './components/TitleLobby.js';
import { useArcadeSocket } from './hooks/useArcadeSocket.js';
import type { GameType } from './shared/types.js';
import { soundFx } from './utils/sound.js';

export default function App() {
  const {
    profile,
    connected,
    serverFullMessage,
    ccu,
    maxCcu,
    pingMs,
    clockOffsetMs,
    room,
    secretWord,
    queueState,
    toasts,
    dismissToast,
    loginAsGuest,
    subscribeDrawActions,
    joinQueue,
    leaveQueue,
    addBotFromQueue,
    createRoom,
    joinRoomByCode,
    leaveRoom,
    startRoom,
    voteRematch,
    sendGameAction,
    sendDrawBatch,
    sendDrawUndo,
    sendChat,
    resignMatch,
  } = useArcadeSocket();

  const [isDark, setIsDark] = useState(true);
  const [muted, setMuted] = useState(() => soundFx.isMuted());
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [rulesGame, setRulesGame] = useState<GameType | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [isDark]);

  const handleToggleMute = () => {
    const next = !muted;
    soundFx.setMuted(next);
    setMuted(next);
  };

  return (
    <div className="min-h-screen w-full">
      {serverFullMessage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="w-full max-w-md p-6 rounded-2xl bg-[#191B22] text-white border border-white/15 shadow-2xl text-center space-y-3">
            <h2 className="text-xl font-bold text-amber-400">Phòng chờ máy chủ đang đầy</h2>
            <p className="text-sm text-zinc-300">{serverFullMessage}</p>
            <div className="text-xs font-mono-tabular text-zinc-400">
              Kết nối hiện tại: {ccu}/{maxCcu}
            </div>
          </div>
        </div>
      )}

      {room && profile ? (
        <GameArena
          room={room}
          selfId={profile.guestId}
          secretWord={secretWord}
          pingMs={pingMs}
          clockOffsetMs={clockOffsetMs}
          isDark={isDark}
          muted={muted}
          onToggleTheme={() => setIsDark((d) => !d)}
          onToggleMute={handleToggleMute}
          onOpenRules={(g) => setRulesGame(g)}
          onLeaveRoom={leaveRoom}
          onStartRoom={startRoom}
          onVoteRematch={voteRematch}
          onResign={resignMatch}
          onGameAction={sendGameAction}
          subscribeDrawActions={subscribeDrawActions}
          onDrawBatch={sendDrawBatch}
          onDrawUndo={sendDrawUndo}
          onSendChat={sendChat}
        />
      ) : (
        <TitleLobby
          profile={profile}
          connected={connected}
          ccu={ccu}
          maxCcu={maxCcu}
          pingMs={pingMs}
          queueState={queueState}
          isDark={isDark}
          muted={muted}
          onToggleTheme={() => setIsDark((d) => !d)}
          onToggleMute={handleToggleMute}
          onLoginGuest={loginAsGuest}
          onOpenLeaderboard={() => setLeaderboardOpen(true)}
          onOpenRules={(g) => setRulesGame(g)}
          onJoinQueue={joinQueue}
          onLeaveQueue={leaveQueue}
          onAddBotFromQueue={addBotFromQueue}
          onCreateRoom={createRoom}
          onJoinRoomCode={joinRoomByCode}
        />
      )}

      <LeaderboardModal
        open={leaderboardOpen}
        onClose={() => setLeaderboardOpen(false)}
        currentGuestId={profile?.guestId}
      />

      <RulesModal gameType={rulesGame} onClose={() => setRulesGame(null)} />

      {/* Non-blocking Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-zinc-900 dark:bg-[#222530] text-white text-xs font-medium shadow-xl border border-white/10 animate-pop"
            >
              <span>{t.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="text-zinc-400 hover:text-white cursor-pointer"
                aria-label="Đóng thông báo"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
