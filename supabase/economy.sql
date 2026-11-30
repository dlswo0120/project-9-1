-- Project 9+1 · 서버 판정 (11월 30일)
-- 돈·도구·가방·망원경·관측 기록은 wallet 표에 두고, 아래 함수로만 바꿀 수 있습니다.
-- 가격표(p91_catalog)는 src/economy.js에서 tools/gen_catalog.mjs로 만든 값입니다.

create table if not exists public.wallet (
  user_id uuid primary key references auth.users(id) on delete cascade,
  money integer not null default 0 check (money >= 0),
  scope_level smallint not null default 1,
  tools text[] not null default '{hand,dustpan}',
  bag text,
  observed jsonb not null default '{}'::jsonb,
  stats jsonb not null default '{}'::jsonb,
  bonus_day date,
  budget_kg numeric not null default 3,
  budget_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.wallet enable row level security;
drop policy if exists wallet_select_own on public.wallet;
create policy wallet_select_own on public.wallet for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.wallet from anon, authenticated;
grant select on public.wallet to authenticated;

create or replace function public.p91_catalog() returns jsonb language sql immutable set search_path = '' as $$
  select '{"pouch":3,"daily":100,"items":{"paint":{"kg":0.08,"v":1},"bolt":{"kg":0.12,"v":2},"ice":{"kg":0.1,"v":1.5},"sand":{"kg":0.15,"v":1},"panel":{"kg":0.6,"v":9},"antenna":{"kg":0.8,"v":12},"rbolt":{"kg":0.5,"v":14},"wing":{"kg":1.2,"v":32},"cubesat":{"kg":1.5,"v":50},"regolith":{"kg":0.6,"v":8},"ilmenite":{"kg":1,"v":24},"he3":{"kg":0.3,"v":60}},"tools":{"vacuum":800,"rod":1500,"pick":2500},"bags":{"bagS":{"kg":8,"price":1000,"need":0},"bagM":{"kg":12,"price":2500,"need":4},"bagL":{"kg":16,"price":5000,"need":6},"bagXL":{"kg":22,"price":9000,"need":8}},"scopes":{"earth":{"lv":1,"price":0,"reward":150},"venus":{"lv":2,"price":900,"reward":250},"mars":{"lv":3,"price":1100,"reward":350},"mercury":{"lv":4,"price":1300,"reward":330},"sun":{"lv":5,"price":1800,"reward":450},"jupiter":{"lv":6,"price":3500,"reward":880},"saturn":{"lv":7,"price":5100,"reward":1280},"uranus":{"lv":8,"price":7500,"reward":1880},"neptune":{"lv":9,"price":9600,"reward":2400}}}'::jsonb
$$;

-- 한국 날짜 기준 매입가 배율 0.85 ~ 1.15
create or replace function public.p91_factor(d date) returns numeric language sql immutable set search_path = '' as $$
  select round(0.85 + (abs(hashtext(d::text)) % 1000) / 1000.0 * 0.3, 2)
$$;
create or replace function public.p91_today() returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Seoul')::date
$$;

create or replace function public.p91_view(w public.wallet) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('money', w.money, 'scope_level', w.scope_level, 'tools', to_jsonb(w.tools), 'bag', w.bag,
    'observed', w.observed, 'stats', w.stats, 'bonus_day', w.bonus_day,
    'factor', public.p91_factor(public.p91_today()), 'day', public.p91_today())
$$;

-- 내 지갑 (없으면 만듦)
create or replace function public.p91_wallet() returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); w public.wallet;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  insert into public.wallet(user_id) values (uid) on conflict (user_id) do nothing;
  select * into w from public.wallet where user_id = uid;
  return public.p91_view(w);
end $$;

-- 매일 첫 방문 보너스
create or replace function public.p91_daily() returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); w public.wallet; amt int := (public.p91_catalog()->>'daily')::int; today date := public.p91_today();
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  insert into public.wallet(user_id) values (uid) on conflict (user_id) do nothing;
  select * into w from public.wallet where user_id = uid for update;
  if w.bonus_day is not distinct from today then return jsonb_build_object('bonus', 0, 'wallet', public.p91_view(w)); end if;
  update public.wallet set money = money + amt, bonus_day = today, updated_at = now(),
    stats = stats || jsonb_build_object('bonus', coalesce((stats->>'bonus')::int, 0) + amt)
    where user_id = uid returning * into w;
  return jsonb_build_object('bonus', amt, 'wallet', public.p91_view(w));
end $$;

-- 방앗간 판매: 가격은 서버가 계산. 한 번에 들 수 있는 무게, 그리고 시간당 모을 수 있는 무게(초당 0.2kg)를 넘으면 거절
create or replace function public.p91_sell(items jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); w public.wallet; cat jsonb := public.p91_catalog(); r record;
  n int; kg numeric := 0; val numeric := 0; cnt int := 0; cap numeric; budget numeric; pay int; f numeric := public.p91_factor(public.p91_today());
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if jsonb_typeof(items) <> 'object' then raise exception 'bad_items'; end if;
  insert into public.wallet(user_id) values (uid) on conflict (user_id) do nothing;
  select * into w from public.wallet where user_id = uid for update;
  for r in select key, value from jsonb_each(items) loop
    if not (cat->'items' ? r.key) or jsonb_typeof(r.value) <> 'number' then raise exception 'bad_item %', r.key; end if;
    n := (r.value)::text::int;
    if n < 1 or n > 2000 then raise exception 'bad_count'; end if;
    kg := kg + n * (cat->'items'->r.key->>'kg')::numeric;
    val := val + n * (cat->'items'->r.key->>'v')::numeric;
    cnt := cnt + n;
  end loop;
  if cnt = 0 then raise exception 'empty'; end if;
  cap := (cat->>'pouch')::numeric + coalesce((cat->'bags'->w.bag->>'kg')::numeric, 0);
  if kg > cap + 0.05 then raise exception 'too_heavy'; end if;
  budget := least(cap, w.budget_kg + 0.2 * extract(epoch from (now() - w.budget_at)));
  if kg > budget + 0.05 then raise exception 'too_fast'; end if;
  pay := round(val * f);
  update public.wallet set money = money + pay, budget_kg = greatest(0, budget - kg), budget_at = now(), updated_at = now(),
    stats = stats || jsonb_build_object('earned', coalesce((stats->>'earned')::int, 0) + pay,
      'sold_n', coalesce((stats->>'sold_n')::int, 0) + cnt, 'sold_kg', round(coalesce((stats->>'sold_kg')::numeric, 0) + kg, 2))
    where user_id = uid returning * into w;
  return jsonb_build_object('pay', pay, 'kg', round(kg, 2), 'n', cnt, 'wallet', public.p91_view(w));
end $$;

-- 상점 구매: tool / bag / scope
create or replace function public.p91_buy(kind text, item text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); w public.wallet; cat jsonb := public.p91_catalog(); price int; prev text;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  insert into public.wallet(user_id) values (uid) on conflict (user_id) do nothing;
  select * into w from public.wallet where user_id = uid for update;
  if kind = 'tool' then
    if not (cat->'tools' ? item) then raise exception 'bad_item'; end if;
    if item = any(w.tools) then raise exception 'owned'; end if;
    price := (cat->'tools'->>item)::int;
  elsif kind = 'bag' then
    if not (cat->'bags' ? item) then raise exception 'bad_item'; end if;
    if w.scope_level < (cat->'bags'->item->>'need')::int then raise exception 'locked'; end if;
    if w.bag is not null and (cat->'bags'->item->>'kg')::numeric <= coalesce((cat->'bags'->w.bag->>'kg')::numeric, 0) then raise exception 'owned'; end if;
    price := (cat->'bags'->item->>'price')::int;
  elsif kind = 'scope' then
    if not (cat->'scopes' ? item) then raise exception 'bad_item'; end if;
    if (cat->'scopes'->item->>'lv')::int <> w.scope_level + 1 then raise exception 'locked'; end if;
    select key into prev from jsonb_each(cat->'scopes') where (value->>'lv')::int = w.scope_level;
    if prev is null or not (w.observed ? prev) then raise exception 'locked'; end if;
    price := (cat->'scopes'->item->>'price')::int;
  else raise exception 'bad_kind'; end if;
  if w.money < price then raise exception 'no_money'; end if;
  update public.wallet set money = money - price, updated_at = now(),
    tools = case when kind = 'tool' then array_append(tools, item) else tools end,
    bag = case when kind = 'bag' then item else bag end,
    scope_level = case when kind = 'scope' then scope_level + 1 else scope_level end,
    stats = stats || jsonb_build_object('spent', coalesce((stats->>'spent')::int, 0) + price)
    where user_id = uid returning * into w;
  return jsonb_build_object('price', price, 'wallet', public.p91_view(w));
end $$;

-- 관측 완료 기록 + 보상 (가진 망원경 단계까지만, 한 번만)
create or replace function public.p91_observe(item text, km numeric default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); w public.wallet; cat jsonb := public.p91_catalog(); reward int;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if not (cat->'scopes' ? item) then raise exception 'bad_item'; end if;
  insert into public.wallet(user_id) values (uid) on conflict (user_id) do nothing;
  select * into w from public.wallet where user_id = uid for update;
  if (cat->'scopes'->item->>'lv')::int > w.scope_level then raise exception 'locked'; end if;
  if w.observed ? item then return jsonb_build_object('reward', 0, 'wallet', public.p91_view(w)); end if;
  reward := (cat->'scopes'->item->>'reward')::int;
  update public.wallet set money = money + reward, updated_at = now(),
    observed = observed || jsonb_build_object(item, jsonb_build_object('at', now(), 'km', round(km))),
    stats = stats || jsonb_build_object('rewards', coalesce((stats->>'rewards')::int, 0) + reward)
    where user_id = uid returning * into w;
  return jsonb_build_object('reward', reward, 'wallet', public.p91_view(w));
end $$;

revoke execute on function public.p91_wallet(), public.p91_daily(), public.p91_sell(jsonb), public.p91_buy(text, text), public.p91_observe(text, numeric),
  public.p91_view(public.wallet), public.p91_catalog(), public.p91_factor(date), public.p91_today() from public, anon, authenticated;
grant execute on function public.p91_wallet(), public.p91_daily(), public.p91_sell(jsonb), public.p91_buy(text, text), public.p91_observe(text, numeric) to authenticated;
