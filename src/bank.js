// 돈·도구·가방·망원경·관측은 서버(wallet 표)가 판정합니다 (11월 30일, 조작 방지)
// 서버에 닿지 못하는 손님 모드에서만 같은 규칙으로 이 기기에서 계산합니다.
import { ITEMS, TOOL, BAG, SCOPES, DAILY_BONUS, FOODS, GEM_REWARD, priceFactor, todayKey, saleLines, capOf, kgOf } from './economy.js';

const MSG = {
  too_fast: '방금 판 양이 너무 많아요. 조금 뒤에 다시 와 주세요',
  too_heavy: '한 번에 들 수 있는 무게보다 많아요',
  no_money: '별사탕이 모자라요',
  locked: '아직 살 수 없어요',
  owned: '이미 가지고 있어요',
};
export const bankMessage = e => MSG[String(e?.message || e).replace(/^.*?(too_fast|too_heavy|no_money|locked|owned).*$/s, '$1')] || '처리하지 못했어요. 잠시 뒤 다시 해 주세요';

export class Bank {
  constructor(net) { this.net = net; this.online = false; this.factor = priceFactor(); this.soldKg = 0; this.busy = false; }

  // 서버 지갑 내용을 진행 상황에 반영
  apply(w, p) {
    p.money = w.money | 0; p.scope_level = w.scope_level | 0 || 1;
    p.inventory.tools = [...new Set(['hand', 'dustpan', ...(w.tools || [])])];
    if (!p.inventory.tools.includes(p.inventory.equip)) p.inventory.equip = 'dustpan';
    p.inventory.bag = w.bag || null;
    const o = p.milestones.obs ||= {};
    for (const [k, v] of Object.entries(w.observed || {})) o[k] = { at: v.at, km: v.km };
    this.factor = +w.factor || this.factor; this.soldKg = +(w.stats?.sold_kg || 0);
    this.bonusDay = w.bonus_day; this.riddleDays = w.riddle_days | 0; this.gemDay = w.gem_day || null;
    p.milestones.riddle_days = this.riddleDays;
    if (w.dolphin_at) p.milestones.dolphin_at = w.dolphin_at;
    if (w.ended_at) p.milestones.ended_at = w.ended_at;
  }
  async rpc(fn, args) {
    const { data, error } = await this.net.sb.rpc(fn, args || {});
    if (error) throw new Error(error.message);
    return data;
  }

  async load(p) {
    this.online = false;
    if (this.net.authed && this.net.sb) {
      try { this.apply(await this.rpc('p91_wallet'), p); this.online = true; return; }
      catch (e) { console.warn('[p91] 서버 지갑을 불러오지 못해 이 기기에서 계산합니다', e.message); }
    }
    this.factor = priceFactor(); this.soldKg = +(p.milestones.stats?.sold_kg || 0);
  }

  async daily(p) {
    if (this.online) { const r = await this.rpc('p91_daily'); this.apply(r.wallet, p); return r.bonus | 0; }
    const ms = p.milestones; if (ms.bonus_day === todayKey()) return 0;
    ms.bonus_day = todayKey(); p.money = (p.money | 0) + DAILY_BONUS; return DAILY_BONUS;
  }

  async sell(p) {
    const items = saleLines(p.inventory); if (!Object.keys(items).length) return null;
    let r;
    if (this.online) { r = await this.rpc('p91_sell', { items }); this.apply(r.wallet, p); }
    else {
      const lines = Object.entries(items).map(([k, n]) => ({ k, n }));
      const kg = kgOf(lines), pay = Math.round(lines.reduce((a, x) => a + ITEMS[x.k].v * x.n, 0) * this.factor);
      p.money = (p.money | 0) + pay; const S = p.milestones.stats ||= {}; S.sold_kg = +((S.sold_kg || 0) + kg).toFixed(2); this.soldKg = S.sold_kg;
      r = { pay, kg, n: lines.reduce((a, x) => a + x.n, 0) };
    }
    p.inventory.pouch = []; p.inventory.bagItems = [];
    return r;
  }

  async buy(p, kind, key) {
    if (this.online) { const r = await this.rpc('p91_buy', { kind, item: key }); this.apply(r.wallet, p); return r.price; }
    const inv = p.inventory, money = p.money | 0;
    let price;
    if (kind === 'tool') { if (!TOOL[key] || TOOL[key].base) throw new Error('bad'); if (inv.tools.includes(key)) throw new Error('owned'); price = TOOL[key].price; }
    else if (kind === 'bag') { const b = BAG[key]; if (!b) throw new Error('bad'); if ((p.scope_level | 0) < b.needLv) throw new Error('locked'); if (inv.bag && b.kg <= BAG[inv.bag].kg) throw new Error('owned'); price = b.price; }
    else if (kind === 'food') { const f = FOODS.find(x => x.key === key); if (!f) throw new Error('bad'); if (!p.milestones.obs?.mars) throw new Error('locked'); price = f.price; }
    else { const s = SCOPES.find(x => x.key === key); const prev = SCOPES.find(x => x.lv === (p.scope_level | 0)); if (!s || s.later || s.lv !== (p.scope_level | 0) + 1 || !p.milestones.obs?.[prev?.key]) throw new Error('locked'); price = s.price; }
    if (money < price) throw new Error('no_money');
    p.money = money - price;
    if (kind === 'tool') inv.tools.push(key); else if (kind === 'bag') inv.bag = key; else if (kind === 'scope') p.scope_level = (p.scope_level | 0) + 1;
    return price;
  }

  // 스핑크스 토끼 수수께끼: 정답은 서버만 압니다. 서버에 닿지 못하면 쉬어 갑니다.
  async riddle() { if (!this.online) return null; return this.rpc('p91_riddle'); }
  async riddleAnswer(p, answer) { const r = await this.rpc('p91_riddle_answer', { answer }); this.apply(r.wallet, p); return r; }
  // 남쪽 마을 숨은 보석 (하루 한 번)
  async gem(p) {
    if (this.online) { const r = await this.rpc('p91_gem'); this.apply(r.wallet, p); return r.reward | 0; }
    if (p.milestones.gem_day === todayKey()) return 0;
    p.milestones.gem_day = todayKey(); p.money = (p.money | 0) + GEM_REWARD; return GEM_REWARD;
  }
  gemFoundToday(p) { return this.online ? this.gemDay === todayKey() : p.milestones.gem_day === todayKey(); }

  // 우주 돌고래 만나기 (해왕성 관측 뒤)
  async dolphin(p) {
    if (this.online) { const r = await this.rpc('p91_dolphin'); this.apply(r.wallet, p); return; }
    if (!p.milestones.obs?.neptune) throw new Error('locked');
    p.milestones.dolphin_at ||= new Date().toISOString();
  }
  // 명왕성 엔딩 기록 (해왕성 + 우주 돌고래 + 청소도 100%)
  async ending(p) {
    if (this.online) { const r = await this.rpc('p91_ending'); this.apply(r.wallet, p); return; }
    p.milestones.ended_at ||= new Date().toISOString();
  }
  async observe(p, key, km) {
    if (this.online) { const r = await this.rpc('p91_observe', { item: key, km: Math.round(km) }); this.apply(r.wallet, p); return r.reward | 0; }
    const o = p.milestones.obs ||= {}; if (o[key]) return 0;
    const s = SCOPES.find(x => x.key === key); o[key] = { at: new Date().toISOString(), km: Math.round(km) };
    p.money = (p.money | 0) + (s.reward | 0); return s.reward | 0;
  }
}
export { capOf };
