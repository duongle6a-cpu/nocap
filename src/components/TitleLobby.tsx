import React, { useState } from 'react';
import {
  BookOpen,
  Bot,
  DoorOpen,
  Moon,
  Play,
  Sun,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import {
  AVATAR_COLORS,
  AVATAR_OPTIONS,
  GAMES_META,
  TITLE_BACKDROP_ART,
} from '../constants/games.js';
import type { QueueState } from '../hooks/useArcadeSocket.js';
import { getRankTitle } from '../shared/elo.js';
import type {
  BotDifficulty,
  GameConfig,
  GameType,
  GuestProfile,
  PlayerCount,
} from '../shared/types.js';
import { AvatarBadge } from './AvatarBadge.js';

interface TitleLobbyProps {
  profile: GuestProfile | null;
  connected: boolean;
  ccu: number;
  maxCcu: number;
  pingMs: number;
  queueState: QueueState;
  isDark: boolean;
  muted: boolean;
  onToggleTheme: () => void;
  onToggleMute: () => void;
  onLoginGuest: (nick: string, avatarId: string, avatarColor: string) => Promise<boolean>;
  onOpenLeaderboard: () => void;
  onOpenRules: (game: GameType) => void;
  onJoinQueue: (config: GameConfig) => void;
  onLeaveQueue: () => void;
  onAddBotFromQueue: () => void;
  onCreateRoom: (config: GameConfig) => void;
  onJoinRoomCode: (code: string) => void;
}

const GAME_ORDER: GameType[] = ['rps', 'caro', 'oanquan', 'chess', 'draw'];

export const TitleLobby: React.FC<TitleLobbyProps> = ({
  profile,
  connected,
  ccu,
  maxCcu,
  pingMs,
  queueState,
  isDark,
  muted,
  onToggleTheme,
  onToggleMute,
  onLoginGuest,
  onOpenLeaderboard,
  onOpenRules,
  onJoinQueue,
  onLeaveQueue,
  onAddBotFromQueue,
  onCreateRoom,
  onJoinRoomCode,
}) => {
  const [nicknameInput, setNicknameInput] = useState(profile?.nickname ?? '');
  const [avatarId, setAvatarId] = useState(profile?.avatarId ?? 'fox');
  const [avatarColor, setAvatarColor] = useState(profile?.avatarColor ?? '#E11D48');
  const [editingProfile, setEditingProfile] = useState(!profile);
  const [submittingGuest, setSubmittingGuest] = useState(false);

  const [selectedGame, setSelectedGame] = useState<GameType>('oanquan');
  const [playerCount, setPlayerCount] = useState<PlayerCount>(2);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('medium');
  const [rpsBestOf, setRpsBestOf] = useState<3 | 5>(3);
  const [caroBlockEnds, setCaroBlockEnds] = useState(true);
  const [oaqQuanValue, setOaqQuanValue] = useState<5 | 10>(10);
  const [chessTimeSec, setChessTimeSec] = useState(180);
  const [roomCodeInput, setRoomCodeInput] = useState('');

  const activeMeta = GAMES_META[selectedGame];

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingGuest(true);
    const nick = nicknameInput.trim() || `KỳThủ_${Math.floor(100 + Math.random() * 899)}`;
    const ok = await onLoginGuest(nick, avatarId, avatarColor);
    setSubmittingGuest(false);
    if (ok) {
      setEditingProfile(false);
    }
  };

  const buildConfig = (mode: 'bot' | 'ranked' | 'custom'): GameConfig => ({
    gameType: selectedGame,
    playerCount: mode === 'bot' ? 1 : playerCount === 1 ? 2 : playerCount,
    mode,
    botDifficulty,
    rpsBestOf,
    caroBlockBothEnds: caroBlockEnds,
    oanquanQuanValue: oaqQuanValue,
    chessTimeSeconds: chessTimeSec,
    drawRoundSeconds: 65,
  });

  // 1. Instant Guest Onboarding Title Screen (if no profile yet or user clicked edit)
  if (!profile || editingProfile) {
    return (
      <div className="relative min-h-screen w-full flex items-center justify-center p-4 sm:p-8 bg-[#121318] text-[#F2F0EB] overflow-hidden">
        {/* Atmospheric Tabletop Key Art Backdrop */}
        <img
          src={TITLE_BACKDROP_ART}
          alt="Bàn cờ Kỳ Đài Arcade"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#121318] via-[#121318]/88 to-[#121318]/35" />

        <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Negative Space Title Lockup */}
          <div className="lg:col-span-6 space-y-6">
            <svg viewBox="0 0 360 72" className="w-72 sm:w-80 h-auto text-[#F2F0EB]" aria-label="Kỳ Đài Arcade">
              <rect x="2" y="10" width="48" height="48" rx="12" fill="#D97706" />
              <path d="M16 44V24l10-6 10 6v20H16zm6-6h8v-9l-4-2.5-4 2.5v9z" fill="#121318" />
              <text x="66" y="42" fill="currentColor" fontFamily="Bricolage Grotesque, sans-serif" fontWeight="700" fontSize="34" letterSpacing="-0.5">
                Kỳ Đài Arcade
              </text>
              <text x="66" y="61" fill="#A1A1AA" fontFamily="Plus Jakarta Sans, sans-serif" fontWeight="500" fontSize="13">
                5 Tựa Game Đối Kháng Thời Gian Thực
              </text>
            </svg>

            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-balance leading-tight">
              Vào bàn đấu trong 3 giây.
            </h1>
            <p className="text-sm sm:text-base text-zinc-300 max-w-md leading-relaxed">
              Oẳn Tù Xì, Cờ Caro, Ô Ăn Quan, Cờ Vua chuẩn FIDE và Vẽ & Đoán Chữ. Hỗ trợ đấu Bot AI, 2 người và 3 người đồng thời.
            </p>
            <div className="text-xs text-zinc-400 flex items-center gap-2 font-mono-tabular">
              <span>Tối đa 100 CCU</span>
              <span aria-hidden="true">·</span>
              <span>Xác thực Server</span>
              <span aria-hidden="true">·</span>
              <span>Tự khôi phục kết nối 20s</span>
            </div>
          </div>

          {/* Right Quick Guest Entry Card */}
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-6 p-6 sm:p-8 rounded-3xl bg-[#191B22]/95 border border-white/12 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">
                {profile ? 'Cập nhật hồ sơ khách' : 'Chọn danh tính Khách'}
              </h2>
              {profile && (
                <button
                  type="button"
                  onClick={() => setEditingProfile(false)}
                  className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                >
                  Hủy
                </button>
              )}
            </div>

            <div>
              <label htmlFor="guest-nick" className="block text-xs font-medium text-zinc-400 mb-1.5">
                Biệt danh thi đấu
              </label>
              <input
                id="guest-nick"
                type="text"
                maxLength={20}
                value={nicknameInput}
                onChange={(e) => setNicknameInput(e.target.value)}
                placeholder="Ví dụ: PhongVân, MinhKỳ..."
                className="w-full px-4 py-3 rounded-xl bg-[#121318] border border-white/12 text-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <div className="text-xs font-medium text-zinc-400 mb-2">Biểu tượng & Màu đại diện</div>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                {AVATAR_OPTIONS.map((av) => (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => setAvatarId(av.id)}
                    title={av.label}
                    className={`p-1.5 rounded-xl flex items-center justify-center border transition-transform cursor-pointer ${
                      avatarId === av.id
                        ? 'border-amber-400 scale-105 bg-white/8'
                        : 'border-white/8 hover:border-white/25'
                    }`}
                  >
                    <AvatarBadge avatarId={av.id} color={avatarColor} size="sm" />
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 mt-3">
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setAvatarColor(c)}
                    className={`w-6 h-6 rounded-full transition-transform cursor-pointer ${
                      avatarColor === c ? 'scale-120 ring-2 ring-white' : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={`Chọn màu ${c}`}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={submittingGuest}
              className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{submittingGuest ? 'Đang tạo phiên...' : 'Vào sảnh đấu ngay'}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  // 2. Main Arcade Lobby
  return (
    <div className="min-h-screen w-full flex flex-col bg-[#F7F5F0] dark:bg-[#121318] text-[#17181C] dark:text-[#F2F0EB]">
      {/* Clean 3-Zone Top Bar */}
      <header className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4 border-b border-black/8 dark:border-white/8">
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <div className="w-8 h-8 rounded-lg bg-amber-500 flex items-center justify-center text-zinc-950 font-display font-bold text-base">
            K
          </div>
          <span className="font-display font-bold text-lg tracking-tight">Kỳ Đài Arcade</span>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm text-zinc-600 dark:text-zinc-400">
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="hover:text-zinc-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-amber-500" />
            <span>Bảng Vinh Danh</span>
          </button>
          <span className="font-mono-tabular text-xs flex items-center gap-1.5 whitespace-nowrap">
            <Users className="w-3.5 h-3.5" />
            {ccu}/{maxCcu} trực tuyến
          </span>
          <span
            className={`font-mono-tabular text-xs flex items-center gap-1 whitespace-nowrap ${
              !connected ? 'text-rose-500' : pingMs > 180 ? 'text-amber-500' : ''
            }`}
          >
            <Wifi className="w-3.5 h-3.5" />
            {connected ? `${pingMs}ms` : 'Đang nối lại...'}
          </span>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="md:hidden p-2 rounded-lg hover:bg-black/6 dark:hover:bg-white/6 cursor-pointer"
            aria-label="Bảng vinh danh"
          >
            <Trophy className="w-4 h-4 text-amber-500" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="p-2 rounded-lg hover:bg-black/6 dark:hover:bg-white/6 cursor-pointer"
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-zinc-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            className="p-2 rounded-lg hover:bg-black/6 dark:hover:bg-white/6 cursor-pointer"
            aria-label="Chuyển giao diện"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setNicknameInput(profile.nickname);
              setAvatarId(profile.avatarId);
              setAvatarColor(profile.avatarColor);
              setEditingProfile(true);
            }}
            className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-xl bg-black/5 dark:bg-white/6 hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <AvatarBadge avatarId={profile.avatarId} color={profile.avatarColor} size="sm" />
            <div className="text-left leading-tight">
              <div className="text-xs font-semibold max-w-[100px] truncate">{profile.nickname}</div>
              <div className="text-[11px] font-mono-tabular text-zinc-500 dark:text-zinc-400">
                {profile.overallElo} · {getRankTitle(profile.overallElo)}
              </div>
            </div>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
        {/* Top Row: Selected Game Staging + Join Room Code */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Featured Game Configuration Console */}
          <div className="lg:col-span-8 rounded-3xl overflow-hidden bg-white dark:bg-[#191B22] border border-black/8 dark:border-white/8 shadow-lg grid grid-cols-1 md:grid-cols-12">
            <div className="md:col-span-5 relative min-h-[210px]">
              <img
                src={activeMeta.artwork}
                alt={activeMeta.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex flex-col justify-end p-5 text-white">
                <div className="text-xs text-white/80 font-mono-tabular">
                  ELO hiện tại: {profile.eloByGame[selectedGame]}
                </div>
                <h1 className="text-2xl font-bold tracking-tight mt-0.5">{activeMeta.name}</h1>
              </div>
            </div>

            <div className="md:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                    {activeMeta.subtitle}
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenRules(selectedGame)}
                    className="flex items-center gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:underline shrink-0 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Luật chơi
                  </button>
                </div>

                {/* Player Count Segmented Control */}
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Phạm vi người chơi
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-black/5 dark:bg-[#121318]">
                    {([
                      { count: 1 as PlayerCount, label: '1 Người vs Máy' },
                      { count: 2 as PlayerCount, label: '2 Người' },
                      { count: 3 as PlayerCount, label: '3 Người' },
                    ]).map((item) => (
                      <button
                        key={item.count}
                        type="button"
                        onClick={() => setPlayerCount(item.count)}
                        className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          playerCount === item.count
                            ? 'bg-white dark:bg-[#252833] text-zinc-900 dark:text-white shadow-xs'
                            : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Game-Specific Options or Bot Difficulty */}
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  {playerCount === 1 && (
                    <div className="flex items-center gap-2">
                      <span className="text-zinc-500 dark:text-zinc-400">Độ khó Bot:</span>
                      <div className="flex items-center gap-1 p-0.5 rounded-lg bg-black/5 dark:bg-[#121318]">
                        {(['easy', 'medium', 'hard'] as BotDifficulty[]).map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setBotDifficulty(d)}
                            className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                              botDifficulty === d
                                ? 'bg-white dark:bg-[#252833] shadow-xs'
                                : 'text-zinc-500'
                            }`}
                          >
                            {d === 'easy' ? 'Dễ' : d === 'medium' ? 'Vừa' : 'Khó'}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedGame === 'rps' && (
                    <div className="flex items-center gap-2">
                      <span className="text-zinc-500 dark:text-zinc-400">Thể thức:</span>
                      <button
                        type="button"
                        onClick={() => setRpsBestOf(3)}
                        className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                          rpsBestOf === 3 ? 'border-lime-500 bg-lime-500/15 font-semibold' : 'border-black/10 dark:border-white/10'
                        }`}
                      >
                        BO3
                      </button>
                      <button
                        type="button"
                        onClick={() => setRpsBestOf(5)}
                        className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                          rpsBestOf === 5 ? 'border-lime-500 bg-lime-500/15 font-semibold' : 'border-black/10 dark:border-white/10'
                        }`}
                      >
                        BO5
                      </button>
                    </div>
                  )}

                  {selectedGame === 'caro' && (
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={caroBlockEnds}
                        onChange={(e) => setCaroBlockEnds(e.target.checked)}
                        className="rounded accent-rose-600"
                      />
                      <span>Luật chặn 2 đầu</span>
                    </label>
                  )}

                  {selectedGame === 'oanquan' && (
                    <div className="flex items-center gap-2">
                      <span className="text-zinc-500 dark:text-zinc-400">Điểm Quan:</span>
                      <button
                        type="button"
                        onClick={() => setOaqQuanValue(10)}
                        className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                          oaqQuanValue === 10 ? 'border-emerald-500 bg-emerald-500/15 font-semibold' : 'border-black/10 dark:border-white/10'
                        }`}
                      >
                        10 sỏi
                      </button>
                      <button
                        type="button"
                        onClick={() => setOaqQuanValue(5)}
                        className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                          oaqQuanValue === 5 ? 'border-emerald-500 bg-emerald-500/15 font-semibold' : 'border-black/10 dark:border-white/10'
                        }`}
                      >
                        5 sỏi
                      </button>
                    </div>
                  )}

                  {selectedGame === 'chess' && (
                    <div className="flex items-center gap-2">
                      <span className="text-zinc-500 dark:text-zinc-400">Đồng hồ:</span>
                      {[180, 300].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setChessTimeSec(sec)}
                          className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                            chessTimeSec === sec ? 'border-amber-500 bg-amber-500/15 font-semibold' : 'border-black/10 dark:border-white/10'
                          }`}
                        >
                          {sec / 60} phút +2s
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                {playerCount === 1 ? (
                  <button
                    type="button"
                    disabled={!connected}
                    onClick={() => onCreateRoom(buildConfig('bot'))}
                    className={`flex-1 py-3 px-5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 ${activeMeta.buttonClass}`}
                  >
                    <Bot className="w-4 h-4" />
                    <span>Đấu với Máy ngay</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={!connected}
                      onClick={() => onJoinQueue(buildConfig('ranked'))}
                      className={`flex-1 py-3 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${activeMeta.buttonClass}`}
                    >
                      <Swords className="w-4 h-4" />
                      <span>Ghép Đấu Hạng ({playerCount}P)</span>
                    </button>
                    <button
                      type="button"
                      disabled={!connected}
                      onClick={() => onCreateRoom(buildConfig('custom'))}
                      className="py-3 px-4 rounded-xl text-sm font-semibold bg-black/6 dark:bg-white/8 hover:bg-black/12 dark:hover:bg-white/14 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      Tạo Phòng Riêng
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Join Private Room by 6-Char Code */}
          <div className="lg:col-span-4 p-6 rounded-3xl bg-white dark:bg-[#191B22] border border-black/8 dark:border-white/8 shadow-lg flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold">
                <DoorOpen className="w-4 h-4 text-amber-500" />
                <span>Vào phòng bằng mã 6 ký tự</span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Nhập mã phòng do bạn bè chia sẻ để vào bàn đấu riêng (không ảnh hưởng lớn đến điểm xếp hạng).
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (roomCodeInput.trim().length >= 4) {
                  onJoinRoomCode(roomCodeInput.trim().toUpperCase());
                }
              }}
              className="space-y-3"
            >
              <input
                type="text"
                maxLength={6}
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                placeholder="VD: K8M4P2"
                className="w-full px-4 py-3 rounded-xl bg-black/5 dark:bg-[#121318] border border-black/10 dark:border-white/10 font-mono-tabular text-center text-lg font-bold tracking-widest uppercase focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <button
                type="submit"
                disabled={!connected || roomCodeInput.trim().length < 4}
                className="w-full py-2.5 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-45 cursor-pointer"
              >
                Vào phòng ngay
              </button>
            </form>

            <div className="pt-2 border-t border-black/6 dark:border-white/6 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>Uy tín kỳ thủ</span>
              <span className="font-mono-tabular font-semibold">{profile.reputation}/100</span>
            </div>
          </div>
        </section>

        {/* 5-Game Selector Strip */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold tracking-tight">Chọn bộ môn thi đấu</h2>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              5 trò chơi thuần Việt & cổ điển
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {GAME_ORDER.map((gId) => {
              const g = GAMES_META[gId];
              const isSelected = selectedGame === gId;
              return (
                <button
                  key={gId}
                  type="button"
                  onClick={() => setSelectedGame(gId)}
                  className={`group text-left rounded-2xl overflow-hidden border transition-all duration-150 cursor-pointer ${
                    isSelected
                      ? 'bg-white dark:bg-[#1E212B] shadow-lg -translate-y-0.5'
                      : 'bg-white/75 dark:bg-[#191B22] border-black/8 dark:border-white/8 hover:-translate-y-0.5'
                  }`}
                  style={{
                    borderColor: isSelected ? g.accentHex : undefined,
                  }}
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-zinc-800">
                    <img
                      src={g.artwork}
                      alt={g.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-200"
                    />
                  </div>
                  <div className="p-4 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-base">{g.name}</span>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: g.accentHex }}
                        aria-hidden="true"
                      />
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono-tabular">
                      ELO {profile.eloByGame[gId]} · {profile.statsByGame[gId].wins} thắng
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </main>

      {/* Smart Matchmaking Queue Modal */}
      {queueState.active && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65"
          role="dialog"
          aria-modal="true"
          aria-label="Đang tìm trận đấu"
        >
          <div className="w-full max-w-sm p-6 rounded-3xl bg-[#F7F5F0] dark:bg-[#191B22] border border-black/10 dark:border-white/10 shadow-2xl text-center space-y-5 animate-pop">
            <div className="space-y-1">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Ghép trận thông minh · {activeMeta.name} ({playerCount} người)
              </div>
              <div className="font-mono-tabular text-4xl font-bold text-amber-500">
                {queueState.waitingSeconds}s
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-black/4 dark:bg-[#121318] text-xs space-y-1 text-zinc-600 dark:text-zinc-300">
              <div>
                Biên độ ELO hiện tại:{' '}
                <span className="font-mono-tabular font-semibold">±{queueState.eloRange}</span>
              </div>
              <div>
                Người đang trong hàng đợi:{' '}
                <span className="font-mono-tabular font-semibold">{queueState.queuedPlayers}</span>
              </div>
            </div>

            {queueState.canAddBot && (
              <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-500/30 space-y-2.5 animate-pop">
                <p className="text-xs text-amber-800 dark:text-amber-200">
                  Đã chờ hơn 15 giây. Bạn có muốn thêm Bot để vào bàn ngay không?
                </p>
                <button
                  type="button"
                  onClick={onAddBotFromQueue}
                  className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold transition-colors cursor-pointer"
                >
                  Thêm Bot để bắt đầu ngay
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onLeaveQueue}
              className="w-full py-2.5 rounded-xl bg-black/6 dark:bg-white/8 hover:bg-black/12 text-sm font-semibold transition-colors cursor-pointer"
            >
              Hủy tìm trận
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
