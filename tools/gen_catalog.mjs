// economy.js의 숫자를 서버 함수용 JSON으로 뽑습니다: node tools/gen_catalog.mjs > supabase/catalog.json
import { ITEMS, TOOLS, BAGS, SCOPES, DAILY_BONUS } from '../src/economy.js';
import { POUCH_KG } from '../src/config.js';
const c = {
  pouch: POUCH_KG, daily: DAILY_BONUS,
  items: Object.fromEntries(Object.entries(ITEMS).map(([k, d]) => [k, { kg: d.kg, v: d.v }])),
  tools: Object.fromEntries(TOOLS.filter(t => !t.base).map(t => [t.key, t.price])),
  bags: Object.fromEntries(BAGS.map(b => [b.key, { kg: b.kg, price: b.price, need: b.needLv }])),
  scopes: Object.fromEntries(SCOPES.filter(s => !s.later).map(s => [s.key, { lv: s.lv, price: s.price, reward: s.reward }])),
};
process.stdout.write(JSON.stringify(c));
