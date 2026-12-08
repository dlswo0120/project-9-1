// Project 9+1 설정
export const VERSION = '0.8.5';
export const SUPABASE_URL = 'https://lqedemhftafkgnlxnwzo.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_-6p7058wcdRv_iQw0pnh6Q_BYHOSEiG';

export const ROOM_MAX = 20;          // 채널당 최대 인원
export const ROOM_COUNT = 10;        // 채널 수 (20 x 10 = 200, 무료 동시 접속 한도)
export const MOON_RADIUS = 2500;     // 지평선 곡률용 (게임 단위)
export const PLAY_RADIUS = 160;      // 돌아다닐 수 있는 반경 (PLAY_CENTER 기준)
export const PLAY_CENTER = { x: -70, z: 0 };   // 네 마을 한가운데
// 네 마을: 지구가 보이는 쪽(-z)이 북쪽, +x가 동쪽. 착륙 광장 = 동쪽 마을
export const VILLAGES = [
  { key: 'east', name: '동쪽 마을', sub: '시작 마을 · 착륙 광장', x: 0, z: 0, r: 26, color: '#ffd27a', cond: '처음부터 들어갈 수 있습니다', open: true },
  { key: 'west', name: '서쪽 마을', sub: '우주 광산 · 카지노', x: -140, z: 0, r: 26, color: '#ff9f7a', cond: '청소기 + 곡괭이가 있으면 들어갈 수 있습니다' },
  { key: 'south', name: '남쪽 마을', sub: '우주 농장 · 숨은 보석', x: -70, z: 72, r: 26, color: '#9fe0a0', cond: '망원경 3단계(화성) 관측을 마치면 들어갈 수 있습니다' },
  { key: 'north', name: '북쪽 마을', sub: '천문대 · 위성 무덤', x: -70, z: -72, r: 26, color: '#9fc9ff', cond: '망원경 6단계(목성) 관측 + 동물 아바타 1개' },
];
export const POUCH_KG = 3;           // 기본 주머니 용량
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
