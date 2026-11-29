// Project 9+1 설정
export const VERSION = '0.1.2 (0단계, 그래픽 개선)';
export const SUPABASE_URL = 'https://lqedemhftafkgnlxnwzo.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_-6p7058wcdRv_iQw0pnh6Q_BYHOSEiG';

export const ROOM_MAX = 20;          // 채널당 최대 인원
export const ROOM_COUNT = 10;        // 채널 수 (20 x 10 = 200, 무료 동시 접속 한도)
export const MOON_RADIUS = 2500;     // 지평선 곡률용 (게임 단위)
export const PLAY_RADIUS = 140;      // 돌아다닐 수 있는 반경
export const GRAVITY = 1.62;         // 달 중력 (m/s^2)
export const WALK = 3.0, RUN = 5.6;  // 이동 속도 (m/s)
export const JUMP_V = 3.2;           // 점프 초속 (약 3m 높이, 4초 체공)
export const EARTH_SCALE = 4.5;      // 실제 겉보기 크기(약 2도)보다 키움
export const SUIT_COLORS = ['#f4f4f0', '#ffd27a', '#9fd3ff', '#ffb3c7', '#b8f0b0'];
export const SIGNALS = [
  { key: 'help', label: '살려주세요', emoji: '😱' },
  { key: 'here', label: '저 여기 있어요', emoji: '🙋' },
  { key: 'go', label: '가세요', emoji: '👈' },
  { key: 'seat', label: '자리요', emoji: '👇' },
  { key: 'hello', label: '안녕하세요', emoji: '👋' },
];
