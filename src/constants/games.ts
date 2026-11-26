import type { GameType } from '../shared/types.js';

export interface GameMeta {
  id: GameType;
  name: string;
  subtitle: string;
  artwork: string;
  accentHex: string;
  secondaryHex: string;
  badgeClass: string;
  buttonClass: string;
  ringClass: string;
  rulesSummary: string[];
}

export const TITLE_BACKDROP_ART = '/src/assets/images/title_arcade_table_1795688063019.jpg';

export const GAMES_META: Record<GameType, GameMeta> = {
  rps: {
    id: 'rps',
    name: 'Oẳn Tù Xì',
    subtitle: 'Phản xạ 10 giây · BO3 / BO5 · Vòng tròn 3 người',
    artwork: '/src/assets/images/game_rps_art_1795688063539.jpg',
    accentHex: '#A3E635',
    secondaryHex: '#27272A',
    badgeClass: 'text-lime-700 dark:text-lime-400',
    buttonClass: 'bg-lime-500 hover:bg-lime-400 text-zinc-950',
    ringClass: 'focus-visible:ring-lime-500',
    rulesSummary: [
      'Đấu 1v1 hoặc vs Bot: Kéo thắng Bao, Bao thắng Búa, Búa thắng Kéo. Chọn trong 10 giây hoặc hệ thống tự bốc ngẫu nhiên.',
      'Chế độ BO3 (chạm 2 điểm thắng) hoặc BO5 (chạm 3 điểm thắng).',
      'Chế độ 3 người: Tất cả ra chiêu đồng thời. Nếu xuất hiện cả 3 loại hoặc cùng 1 loại thì hòa lượt. Nếu có đúng 2 loại, phe thắng mỗi người nhận +1 điểm.',
    ],
  },
  caro: {
    id: 'caro',
    name: 'Cờ Caro',
    subtitle: 'Bàn 15x15 & 19x19 · Luật chặn 2 đầu · 3 ký hiệu',
    artwork: '/src/assets/images/game_caro_art_1795688064828.jpg',
    accentHex: '#E11D48',
    secondaryHex: '#2563EB',
    badgeClass: 'text-rose-600 dark:text-rose-400',
    buttonClass: 'bg-rose-600 hover:bg-rose-500 text-white',
    ringClass: 'focus-visible:ring-rose-500',
    rulesSummary: [
      'Bàn cờ 15x15 cho 1vBot & 2 người (X và O); mở rộng lên 19x19 cho 3 người chơi (X, O và Δ).',
      'Xếp đủ 5 quân liên tiếp theo hàng ngang, dọc hoặc chéo để chiến thắng.',
      'Có thể bật/tắt luật Chặn 2 đầu (khi bật, đúng 5 quân bị đối thủ chặn cả 2 đầu sẽ chưa thắng; 6 quân trở lên luôn thắng).',
    ],
  },
  oanquan: {
    id: 'oanquan',
    name: 'Ô Ăn Quan',
    subtitle: '10 ô dân 2 ô quan · Rải sỏi liên hoàn · Bàn tam giác 3P',
    artwork: '/src/assets/images/game_oaq_art_1795688065214.jpg',
    accentHex: '#059669',
    secondaryHex: '#D97706',
    badgeClass: 'text-emerald-700 dark:text-emerald-400',
    buttonClass: 'bg-emerald-600 hover:bg-emerald-500 text-white',
    ringClass: 'focus-visible:ring-emerald-500',
    rulesSummary: [
      'Bàn 2 người gồm 10 ô dân (5 sỏi/ô) và 2 ô quan (mỗi quan trị giá 10 hoặc 5 điểm tùy chọn).',
      'Chọn 1 ô dân còn sỏi bên mình và hướng rải (Trái hoặc Phải). Rải hết tay, nếu ô kế tiếp là ô dân có sỏi thì bốc rải tiếp.',
      'Nếu ô kế tiếp trống và ô sau đó có sỏi/quan, bạn ăn trọn ô đó và có thể ăn liên hoàn nhiều ô. Khi bên mình hết dân, hệ thống tự rải lại 5 quân từ điểm tích lũy.',
      'Chế độ 3 người sử dụng bàn tam giác đối xứng 18 ô (mỗi người 5 ô dân + 3 ô quan xen kẽ). Trò chơi kết thúc khi tất cả ô quan đều cạn.',
    ],
  },
  chess: {
    id: 'chess',
    name: 'Cờ Vua',
    subtitle: 'Chuẩn FIDE · Alpha-Beta AI · Vua Ở Lại Bàn 3P',
    artwork: '/src/assets/images/game_chess_art_1795688065683.jpg',
    accentHex: '#D97706',
    secondaryHex: '#F5F5F4',
    badgeClass: 'text-amber-700 dark:text-amber-400',
    buttonClass: 'bg-amber-600 hover:bg-amber-500 text-white',
    ringClass: 'focus-visible:ring-amber-500',
    rulesSummary: [
      'Tuân thủ 100% luật cờ vua FIDE: Nhập thành, Bắt tốt qua đường (En Passant), Phong cấp quân Tốt, Chiếu hết và các trường hợp Hòa cờ.',
      'Đồng hồ cờ chuẩn với cộng thêm +2 giây mỗi nước đi hợp lệ.',
      'Chế độ 3 người (Vua Ở Lại Bàn): 2 kỳ thủ đấu trên bàn chuẩn FIDE, người thứ 3 giữ vai Người Thách Đấu. Người thắng giữ ngôi Vua (+1 điểm) và đấu tiếp với Người Thách Đấu; chạm 2 trận thắng Vua hoặc sau 3 hiệp sẽ phân hạng Nhất-Nhì-Ba.',
    ],
  },
  draw: {
    id: 'draw',
    name: 'Vẽ & Đoán Chữ',
    subtitle: 'Canvas chuẩn hóa · Gợi ý từng chữ · Bot tự vẽ',
    artwork: '/src/assets/images/game_draw_art_1795688066305.jpg',
    accentHex: '#7C3AED',
    secondaryHex: '#F43F5E',
    badgeClass: 'text-violet-700 dark:text-violet-400',
    buttonClass: 'bg-violet-600 hover:bg-violet-500 text-white',
    ringClass: 'focus-visible:ring-violet-500',
    rulesSummary: [
      'Chế độ 2–3 người: Luân phiên 1 người nhận từ khóa bí mật để vẽ, những người còn lại gõ đáp án trong khung chat.',
      'Hỗ trợ đoán tiếng Việt có dấu hoặc không dấu linh hoạt. Đoán càng nhanh càng nhận nhiều điểm, mở dần ký tự gợi ý theo thời gian.',
      'Chế độ 1 người vs Bot: Bot tự vẽ dần từng nét vector mẫu trên bảng, bạn cần đoán chính xác các từ khóa để đạt điểm cao.',
    ],
  },
};

export const AVATAR_OPTIONS = [
  { id: 'fox', label: 'Cáo' },
  { id: 'owl', label: 'Cú' },
  { id: 'tiger', label: 'Hổ' },
  { id: 'crane', label: 'Hạc' },
  { id: 'koi', label: 'Cá Chép' },
  { id: 'turtle', label: 'Rùa' },
  { id: 'phoenix', label: 'Phượng' },
  { id: 'wolf', label: 'Sói' },
] as const;

export const AVATAR_COLORS = [
  '#E11D48',
  '#2563EB',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#0891B2',
  '#65A30D',
  '#DB2777',
] as const;
