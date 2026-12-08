import { POUCH_KG } from './config.js';
import { ITEMS, TOOLS, TOOL, BAGS, BAG, kgOf, valueOf, capOf, loadOf, priceFactor } from './economy.js';

export function defaultInventory() { return { pouch: [], bag: null, bagItems: [], tools: ['hand', 'dustpan'], equip: 'dustpan' }; }
// 저장된 소지품 정리 (예전 형식·알 수 없는 값은 버림)
export function normInventory(inv) {
  const d = defaultInventory(); const v = inv && typeof inv === 'object' ? inv : {};
  const items = l => Array.isArray(l) ? l.filter(x => x && ITEMS[x.k] && x.n > 0).map(x => ({ k: x.k, n: Math.floor(x.n) })) : [];
  const tools = Array.isArray(v.tools) ? [...new Set(['hand', 'dustpan', ...v.tools.filter(k => TOOL[k] && !TOOL[k].later)])] : d.tools;
  return { pouch: items(v.pouch), bag: BAG[v.bag] ? v.bag : null, bagItems: items(v.bagItems), tools, equip: tools.includes(v.equip) ? v.equip : 'dustpan' };
}

function slots(list, n) {
  let h = '<div class="slots">';
  for (let i = 0; i < n; i++) { const it = list[i], d = it && ITEMS[it.k]; h += d ? `<div class="slot" title="${d.name}">${d.icon}<i>${it.n}</i></div>` : '<div class="slot empty"></div>'; }
  return h + '</div>';
}
function weightBar(used, cap) {
  const p = Math.min(100, used / cap * 100);
  return `<div class="wbar"><div class="bar"><i class="${p >= 80 ? 'low' : p >= 55 ? 'mid' : ''}" style="width:${p}%"></i></div><span>${used.toFixed(1)} / ${cap}kg</span></div>`;
}
function itemList(list) {
  if (!list.length) return '';
  const f = priceFactor();
  return '<div class="ilist">' + list.map(it => { const d = ITEMS[it.k]; return `<div><span>${d.icon} ${d.name} ×${it.n}</span><span class="dim">${(d.kg * it.n).toFixed(2)}kg · 약 ${Math.round(d.v * it.n * f)} 🍬</span></div>`; }).join('') + '</div>';
}

export function renderInventory(el, tab, inv, money, isTouch, clean = '') {
  const used = kgOf(inv.pouch), bag = BAG[inv.bag];
  let body = '';
  if (tab === 'pouch') {
    body = `<div class="ih">내 주머니 <span class="dim">기본 지급 · 쓰레기 보관</span></div>${weightBar(used, POUCH_KG)}${slots(inv.pouch, 6)}${itemList(inv.pouch)}
      <p class="dim">${inv.pouch.length ? `동쪽 마을 <b>달토끼 방앗간</b>에서 팔 수 있습니다. 오늘 매입가는 기본값의 ${Math.round(priceFactor() * 100)}%입니다.` : '아직 비어 있어요. 반짝이는 쓰레기에 다가가 주우면 여기에 담깁니다.'}</p>
      ${clean ? `<p class="dim">🌙 달 청소도 ${clean}</p>` : ''}<p class="dim">무게는 지구 기준입니다. 달에서는 6분의 1만큼만 무겁게 느껴집니다. 가득 차면 ${bag ? '가방에 담깁니다' : '더 주울 수 없으니 방앗간에서 파세요'}.</p>`;
  } else if (tab === 'bag') {
    body = bag ? `<div class="ih">${bag.name} <span class="dim">주머니가 차면 여기에 담깁니다 · 쓰레기·광물 모두</span></div>${weightBar(kgOf(inv.bagItems), bag.kg)}${slots(inv.bagItems, 6)}${itemList(inv.bagItems)}
        <p class="dim">주머니와 가방을 합쳐 ${capOf(inv)}kg까지 들 수 있습니다. 지금 ${loadOf(inv).toFixed(1)}kg.</p>`
      : `<div class="ih">내 가방</div><div class="locked">🔒 아직 가방이 없습니다</div>
         <p class="dim">동쪽 마을 <b>상점</b>에서 가방을 사면, 주머니(3kg)가 찼을 때 가방에 이어서 담깁니다.</p>
         ${BAGS.map(b => `<div class="tool off"><span class="ti">🎒</span><span><b>${b.name}</b><br><span class="dim">가방 ${b.kg}kg${b.needLv ? ` · 망원경 ${b.needLv}단계부터` : ''}</span></span><span class="pr">${b.price.toLocaleString()} 🍬</span></div>`).join('')}
         <p class="dim">큰 가방은 망원경 단계가 오를 때 상점에 열립니다.</p>`;
  } else {
    body = `<div class="ih">도구 <span class="dim">손에 든 도구로 줍습니다 · ${isTouch ? '도구 버튼' : 'Q 키'}로 바꾸기</span></div>${TOOLS.map(t => {
      const own = inv.tools.includes(t.key), on = inv.equip === t.key;
      const right = t.later ? `<span class="pr dim">${t.later}</span>` : own && t.passive ? '<span class="pr on">장착됨</span>' : own ? (on ? '<span class="pr on">손에 듦</span>' : `<button class="pr equip" data-k="${t.key}">들기</button>`) : `<span class="pr">🔒 ${t.price.toLocaleString()} 🍬</span>`;
      return `<div class="tool ${own ? '' : 'off'} ${on ? 'sel' : ''}"><span class="ti">${t.icon}</span><span><b>${t.name}</b><br><span class="dim">${t.desc}</span>${own && t.how ? `<div class="how">${t.how(isTouch)}</div>` : ''}</span>${right}</div>`; }).join('')}
      <p class="dim">도구는 동쪽 마을 <b>상점</b>에서 살 수 있습니다. 곡괭이는 서쪽 마을 광산에서 씁니다(청소기와 곡괭이가 있어야 입장).</p>`;
  }
  el.querySelector('#invMoney').textContent = `🍬 별사탕 ${money.toLocaleString()}`;
  el.querySelector('#invBody').innerHTML = body;
  el.querySelectorAll('.itab').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
}
export function pouchSummary(inv) { return `${loadOf(inv).toFixed(1)} / ${capOf(inv)}kg`; }
export { valueOf };
