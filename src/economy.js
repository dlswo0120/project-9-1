// 경제: 주울 것, 도구, 가방, 망원경, 보상
// 이 숫자는 서버 함수(supabase/economy.sql)에도 똑같이 들어갑니다. 바꿀 때는 tools/gen_catalog.mjs로 다시 만듭니다.
// 11월 30일 조정: 첫 단계가 너무 느리다는 의견으로 매입가를 약 3배로 올림 (주머니 3kg 한 번 ≈ 45 별사탕)
import { POUCH_KG } from './config.js';

// src: ground(바닥 쓰레기) · sky(하늘 쓰레기, 낚싯대) · mine(서쪽 광산, 곡괭이)
export const ITEMS = {
  paint:    { name: '페인트 조각',     icon: '🎨', kg: 0.08, v: 1.8,   src: 'ground', small: true,  color: 0xe8e2d2, w: 30 },
  bolt:     { name: '볼트·너트',       icon: '🔩', kg: 0.12, v: 3.6,   src: 'ground', small: true,  color: 0x9aa0a8, w: 28 },
  ice:      { name: '얼음 조각',       icon: '🧊', kg: 0.10, v: 2.7, src: 'ground', small: true,  color: 0xbfe6ff, w: 16 },
  sand:     { name: '달 모래 한 줌',   icon: '🫙', kg: 0.15, v: 1.8,   src: 'ground', small: true,  color: 0xb9b2a2, w: 16 },
  panel:    { name: '태양전지판 조각', icon: '🔆', kg: 0.6,  v: 16.2,   src: 'ground', small: false, color: 0x2b4fa8, w: 6 },
  antenna:  { name: '안테나',          icon: '📡', kg: 0.8,  v: 21.6,  src: 'ground', small: false, color: 0xd8d8d8, w: 4 },
  // 11월 30일 2단계 조정: 공짜 쓰레받기보다 낚싯대·광산이 더 벌도록 약 2.2배 (sim/fit.py)
  rbolt:    { name: '로켓 볼트 묶음',  icon: '🧷', kg: 0.5,  v: 25.2,  src: 'sky', w: 45 },
  wing:     { name: '위성 태양전지 날개', icon: '🛰️', kg: 1.2, v: 57.6, src: 'sky', w: 35 },
  cubesat:  { name: '고장 난 큐브샛',  icon: '📦', kg: 1.5,  v: 90,  src: 'sky', w: 20 },
  regolith: { name: '레골리스 덩어리', icon: '🪨', kg: 0.6,  v: 14.4,   src: 'mine', w: 60 },
  ilmenite: { name: '일메나이트(티타늄 광석)', icon: '⚫', kg: 1.0, v: 43.2, src: 'mine', w: 32 },
  he3:      { name: '헬륨-3 결정',     icon: '💠', kg: 0.3,  v: 108,  src: 'mine', w: 8 },
};

export const TOOLS = [
  { key: 'hand', name: '맨손', icon: '✋', price: 0, base: true, desc: '가까운 쓰레기를 하나씩 줍습니다',
    how: (t) => `쓰레기 가까이 가서 ${t ? '<b>줍기</b> 버튼' : '<b>E</b>'}을 누르면 하나씩 줍습니다. 큰 쓰레기(태양전지판·안테나)도 주울 수 있습니다.` },
  { key: 'dustpan', name: '기본 쓰레받기', icon: '🧹', price: 0, base: true, desc: '주변의 작은 조각을 한 번에 쓸어 담습니다',
    how: (t) => `쓰레기 더미 옆에서 ${t ? '<b>줍기</b> 버튼' : '<b>E</b>'}을 누르면 반경 2.4m 안의 <b>작은 조각</b>(페인트·볼트·얼음·모래)을 한 번에 쓸어 담습니다. 큰 쓰레기는 하나씩 줍습니다.` },
  { key: 'vacuum', name: '무선청소기', icon: '🌀', price: 800, desc: '누르고 있는 동안 주변을 빨아들입니다',
    how: (t) => `${t ? '<b>줍기</b> 버튼' : '<b>E</b>'}을 <b>누르고 있는 동안</b> 반경 5m 안의 쓰레기를 모두 빨아들입니다. 걸으면서도 쓸 수 있습니다. 배터리가 닳으면 잠깐 쉬어야 하고, 쓰지 않는 동안 다시 찹니다.` },
  { key: 'rod', name: '낚싯대', icon: '🎣', price: 1500, desc: '하늘에 떠다니는 위성 쓰레기를 낚습니다',
    how: (t) => `하늘에 반짝이며 떠다니는 위성 쓰레기 아래(9m 안)에서 ${t ? '<b>낚기</b> 버튼' : '<b>E</b>'}을 누르면 줄을 던집니다. 움직이는 표시가 <b>초록 칸</b>에 들어왔을 때 다시 누르세요. 두 번 맞추면 끌어오고, 세 번 놓치면 멀리 날아갑니다.` },
  { key: 'pick', name: '곡괭이', icon: '⛏️', price: 2500, desc: '서쪽 마을 우주 광산에서 광물을 캡니다',
    how: (t) => `서쪽 마을 광맥(빛나는 결정이 박힌 바위) 앞에서 ${t ? '<b>캐기</b> 버튼' : '<b>E</b>'}을 여러 번 누르면 광물이 나옵니다. 캔 광맥은 1분 뒤 다시 자랍니다. 서쪽 마을은 <b>청소기와 곡괭이</b>가 있어야 들어갈 수 있습니다.` },
  { key: 'boost', name: '우주복 부스터', icon: '🚀', price: 2000, passive: true, desc: '등에 다는 작은 분사기. 걷기·달리기가 1.4배 빨라지고 점프가 조금 높아집니다',
    how: () => '사면 바로 우주복 등에 달립니다. 손에 들 필요가 없고 언제나 켜져 있어요. 움직일 때 등 뒤로 작은 불꽃이 나옵니다.' },

];
export const BOOST = 1.4;   // 부스터: 이동 속도 배수
export const TOOL = Object.fromEntries(TOOLS.map(t => [t.key, t]));

// 가방 (A안, 11월 30일 확정): 망원경 단계가 오를수록 큰 가방이 상점에 열림. 새 가방을 사면 바꿔 듦
export const BAGS = [
  { key: 'bagS', name: '가방 S', kg: 8, price: 1000, needLv: 0 },
  { key: 'bagM', name: '가방 M', kg: 12, price: 2500, needLv: 4 },
  { key: 'bagL', name: '가방 L', kg: 16, price: 5000, needLv: 6 },
  { key: 'bagXL', name: '가방 XL', kg: 22, price: 9000, needLv: 8 },
];
export const BAG = Object.fromEntries(BAGS.map(b => [b.key, b]));

// 망원경: 이름은 가장 가까울 때 빛이 달까지 오는 시간(11월 28일). reward = 관측 미션 보상
export const SCOPES = [
  { lv: 1, key: 'earth', name: '지구', scope: '1.3광초 망원경', price: 0, reward: 150, mission: '한반도 찾기' },
  { lv: 2, key: 'venus', name: '금성', scope: '2.1광분 망원경', price: 900, reward: 250, mission: '금성의 모양 맞히기' },
  { lv: 3, key: 'mars', name: '화성', scope: '3.0광분 망원경', price: 1100, reward: 350, mission: '하얀 극관 찾기' },
  { lv: 4, key: 'mercury', name: '수성', scope: '4.3광분 망원경', price: 1300, reward: 330, mission: '태양 가까이 숨은 수성 찾기' },
  { lv: 5, key: 'sun', name: '태양', scope: '8.2광분 망원경', price: 1800, reward: 450, mission: '태양 필터를 끼고 흑점 세기' },
  { lv: 6, key: 'jupiter', name: '목성', scope: '33광분 망원경', price: 3500, reward: 880, mission: '갈릴레이 위성 4개 찾기' },
  { lv: 7, key: 'saturn', name: '토성', scope: '67광분 망원경', price: 5100, reward: 1280, mission: '고리 기울기 관찰' },
  { lv: 8, key: 'uranus', name: '천왕성', scope: '2.4광시 망원경', price: 7000, reward: 1750, mission: '옆으로 누운 행성 확인' },
  { lv: 9, key: 'neptune', name: '해왕성', scope: '4광시 망원경', price: 8800, reward: 2200, mission: '푸른 점 찾기' },
];
// 남쪽 마을 우주 농장 음식 (화성 관측 후)
export const FOODS = [
  { key: 'milk', name: '우주 우유', icon: '🥛', price: 100, desc: '체력 +50, 입가에 하얀 수염' },
  { key: 'juice', name: '당근 주스', icon: '🥕', price: 150, desc: '5분 동안 달릴 때 체력이 절반만 닳음' },
];
export const RIDDLE_REWARD = 200, GEM_REWARD = 500, RIDDLE_TRIES = 3;
export const DAILY_BONUS = 100;
export const CLEAN_GOAL_KG = 1000;   // 이만큼 팔면 청소도 100% (해왕성 즈음, 약 10시간. 12월 8일: 물건 값 1.8배와 함께 줄임)
// 달빛 카지노: 평균 환급률 약 95% — 광산과 청소가 '진짜 돈 버는 법'으로 남게
export const CASINO = {
  min: 10, max: 300,
  oddEven: 1.9,                                                      // 맞히면 건 돈의 1.9배 (환급 95%)
  reels: [['7', 4], ['🪐', 10], ['⭐', 18], ['🌙', 28], ['☄️', 40]],  // 칸마다 나올 비율(합 100)
  pay3: { '7': 200, '🪐': 50, '⭐': 20, '🌙': 8, '☄️': 5 }, two7: 10, one7: 2,   // 환급 약 94%, 당첨 약 21%
};

// 방앗간 매입가는 하루에 한 번 바뀝니다 (한국 날짜, 0.85 ~ 1.15배). 온라인이면 서버 값이 우선
export function todayKey(d = new Date()) { const k = new Date(d.getTime() + 9 * 3600e3); return k.toISOString().slice(0, 10); }
let serverFactor = null;                       // 서버가 알려 준 오늘 배율 (온라인일 때)
export function setFactor(f) { serverFactor = f; }
export function priceFactor(d = new Date()) {
  if (serverFactor && arguments.length === 0) return serverFactor;
  const s = todayKey(d); let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.round((0.85 + ((h >>> 0) % 1000) / 1000 * 0.3) * 100) / 100;
}

export const kgOf = list => list.reduce((s, it) => s + (ITEMS[it.k]?.kg || 0) * (it.n || 0), 0);
export const valueOf = list => list.reduce((s, it) => s + (ITEMS[it.k]?.v || 0) * (it.n || 0), 0);
export function capOf(inv) { return POUCH_KG + (BAG[inv.bag]?.kg || 0); }
export function loadOf(inv) { return kgOf(inv.pouch) + kgOf(inv.bagItems); }
function addTo(list, k) { const it = list.find(x => x.k === k); if (it) it.n++; else list.push({ k, n: 1 }); }
// 주머니 먼저, 넘치면 가방. 못 담으면 false
export function stash(inv, k) {
  const kg = ITEMS[k].kg;
  if (kgOf(inv.pouch) + kg <= POUCH_KG + 1e-6) { addTo(inv.pouch, k); return 'pouch'; }
  const bag = BAG[inv.bag];
  if (bag && kgOf(inv.bagItems) + kg <= bag.kg + 1e-6) { addTo(inv.bagItems, k); return 'bag'; }
  return false;
}
// 팔 목록 {k: n}
export function saleLines(inv) {
  const out = {};
  for (const it of [...inv.pouch, ...inv.bagItems]) out[it.k] = (out[it.k] || 0) + it.n;
  return out;
}
