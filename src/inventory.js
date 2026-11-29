import { POUCH_KG } from './config.js';

// 도구 목록 (가격은 구성안 4장 초안)
export const TOOLS = [
  { key: 'hand', name: '맨손', icon: '✋', desc: '하나씩 줍기', price: 0, base: true },
  { key: 'dustpan', name: '기본 쓰레받기', icon: '🧹', desc: '범위 안 작은 조각을 한 번에', price: 0, base: true },
  { key: 'vacuum', name: '무선청소기', icon: '🌀', desc: '누르고 있으면 빨아들임', price: 800 },
  { key: 'rod', name: '낚싯대', icon: '🎣', desc: '하늘에 떠다니는 쓰레기 낚기', price: 1500 },
  { key: 'pick', name: '곡괭이', icon: '⛏️', desc: '우주 광산에서 광물 캐기', price: 2500 },
];
export const BAGS = [
  { key: 'bagS', name: '광물 가방 S', kg: 8, price: 1000 },
  { key: 'bagL', name: '광물 가방 L', kg: 15, price: 3000 },
];

export function defaultInventory() { return { pouch: [], bag: null, bagItems: [], tools: ['hand', 'dustpan'] }; }
export function normInventory(inv) {
  const d = defaultInventory(); const v = inv && typeof inv === 'object' ? inv : {};
  return { pouch: Array.isArray(v.pouch) ? v.pouch : d.pouch, bag: BAGS.some(b => b.key === v.bag) ? v.bag : null,
    bagItems: Array.isArray(v.bagItems) ? v.bagItems : d.bagItems, tools: Array.isArray(v.tools) && v.tools.length ? v.tools : d.tools };
}
const kgOf = list => list.reduce((s, it) => s + (+it.kg || 0) * (it.n || 1), 0);

function slots(list, n) {
  let h = '<div class="slots">';
  for (let i = 0; i < n; i++) { const it = list[i]; h += it ? `<div class="slot" title="${it.name}">${it.icon || '◆'}<i>${it.n || 1}</i></div>` : '<div class="slot empty"></div>'; }
  return h + '</div>';
}
function weightBar(used, cap) {
  const p = Math.min(100, used / cap * 100);
  return `<div class="wbar"><div class="bar"><i class="${p >= 80 ? 'low' : p >= 55 ? 'mid' : ''}" style="width:${p}%"></i></div><span>${used.toFixed(1)} / ${cap}kg</span></div>`;
}

export function renderInventory(el, tab, inv, money) {
  const used = kgOf(inv.pouch), bag = BAGS.find(b => b.key === inv.bag);
  let body = '';
  if (tab === 'pouch') {
    body = `<div class="ih">내 주머니 <span class="dim">기본 지급 · 쓰레기 보관</span></div>${weightBar(used, POUCH_KG)}${slots(inv.pouch, 12)}
      <p class="dim">${inv.pouch.length ? '달토끼 방앗간에서 팔 수 있습니다.' : '아직 비어 있어요. 달에 굴러다니는 쓰레기를 주우면 여기에 담깁니다. (1단계에서 열림)'}</p>
      <p class="dim">무게는 지구 기준입니다. 달에서는 6분의 1만큼만 무겁게 느껴집니다. 80%를 넘으면 걸음이 조금 느려집니다.</p>`;
  } else if (tab === 'bag') {
    body = bag ? `<div class="ih">${bag.name} <span class="dim">광물 보관</span></div>${weightBar(kgOf(inv.bagItems), bag.kg)}${slots(inv.bagItems, 16)}`
      : `<div class="ih">내 가방 <span class="dim">광물 보관</span></div><div class="locked">🔒 아직 가방이 없습니다</div>
         <p class="dim">상점에서 광물 가방을 사면 열립니다. 광물은 서쪽 마을 우주 광산에서 캘 수 있습니다.</p>
         ${BAGS.map(b => `<div class="tool off"><span class="ti">🎒</span><span><b>${b.name}</b><br><span class="dim">${b.kg}kg까지</span></span><span class="pr">${b.price.toLocaleString()} 🍬</span></div>`).join('')}`;
  } else {
    body = `<div class="ih">도구</div>${TOOLS.map(t => { const own = inv.tools.includes(t.key);
      return `<div class="tool ${own ? '' : 'off'}"><span class="ti">${t.icon}</span><span><b>${t.name}</b><br><span class="dim">${t.desc}</span></span><span class="pr">${own ? '보유' : '🔒 ' + t.price.toLocaleString() + ' 🍬'}</span></div>`; }).join('')}
      <p class="dim">도구는 동쪽 마을 상점에서 살 수 있습니다. (1단계에서 열림)</p>`;
  }
  el.querySelector('#invMoney').textContent = `🍬 별사탕 ${money.toLocaleString()}`;
  el.querySelector('#invBody').innerHTML = body;
  el.querySelectorAll('.itab').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
  return { used, cap: POUCH_KG };
}
export function pouchSummary(inv) { return `${kgOf(inv.pouch).toFixed(1)} / ${POUCH_KG}kg`; }
