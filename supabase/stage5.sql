-- 5단계(12월 2일): 해왕성까지 약 17시간·엔딩 20시간 안쪽으로 조정, 달빛 카지노(홀짝·슬롯머신). 운은 서버가 정합니다
create or replace function public.p91_catalog() returns jsonb language sql immutable set search_path = '' as $$
  select '{"pouch":3,"daily":100,"riddle":200,"gem":500,"tries":3,"casino":{"min":10,"max":300},"foods":{"milk":100,"juice":150},"items":{"paint":{"kg":0.08,"v":1},"bolt":{"kg":0.12,"v":2},"ice":{"kg":0.1,"v":1.5},"sand":{"kg":0.15,"v":1},"panel":{"kg":0.6,"v":9},"antenna":{"kg":0.8,"v":12},"rbolt":{"kg":0.5,"v":14},"wing":{"kg":1.2,"v":32},"cubesat":{"kg":1.5,"v":50},"regolith":{"kg":0.6,"v":8},"ilmenite":{"kg":1,"v":24},"he3":{"kg":0.3,"v":60}},"tools":{"vacuum":800,"rod":1500,"pick":2500},"bags":{"bagS":{"kg":8,"price":1000,"need":0},"bagM":{"kg":12,"price":2500,"need":4},"bagL":{"kg":16,"price":5000,"need":6},"bagXL":{"kg":22,"price":9000,"need":8}},"scopes":{"earth":{"lv":1,"price":0,"reward":150},"venus":{"lv":2,"price":900,"reward":250},"mars":{"lv":3,"price":1100,"reward":350},"mercury":{"lv":4,"price":1300,"reward":330},"sun":{"lv":5,"price":1800,"reward":450},"jupiter":{"lv":6,"price":3500,"reward":880},"saturn":{"lv":7,"price":5100,"reward":1280},"uranus":{"lv":8,"price":7000,"reward":1750},"neptune":{"lv":9,"price":8800,"reward":2200}}}'::jsonb
$$;

-- 명왕성 엔딩: 청소도 100% 기준을 1,500kg으로
create or replace function public.p91_ending() returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); w public.wallet;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  insert into public.wallet(user_id) values (uid) on conflict (user_id) do nothing;
  select * into w from public.wallet where user_id = uid for update;
  if not (w.observed ? 'neptune') or w.dolphin_at is null or coalesce((w.stats->>'sold_kg')::numeric, 0) < 1500 then raise exception 'locked'; end if;
  update public.wallet set ended_at = coalesce(ended_at, now()), end_count = end_count + 1, updated_at = now() where user_id = uid returning * into w;
  return jsonb_build_object('wallet', public.p91_view(w));
end $$;

-- 달빛 카지노 한 판. game: 'oddeven'(pick: odd/even) 또는 'slot'
create or replace function public.p91_casino(game text, bet integer, pick text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); w public.wallet; cat jsonb := public.p91_catalog(); pay integer := 0; res jsonb; n int; reels text[] := '{}'; r double precision; s text; i int; sevens int;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if bet is null or bet < (cat->'casino'->>'min')::int or bet > (cat->'casino'->>'max')::int then raise exception 'bad_bet'; end if;
  insert into public.wallet(user_id) values (uid) on conflict (user_id) do nothing;
  select * into w from public.wallet where user_id = uid for update;
  if w.money < bet then raise exception 'no_money'; end if;
  if game = 'oddeven' then
    if pick not in ('odd', 'even') then raise exception 'bad_pick'; end if;
    n := 1 + floor(random() * 20)::int;                       -- 운석 조각 1~20개
    if (n % 2 = 1) = (pick = 'odd') then pay := floor(bet * 1.9)::int; end if;
    res := jsonb_build_object('n', n);
  elsif game = 'slot' then
    for i in 1..3 loop                                        -- 7:4, 🪐:10, ⭐:18, 🌙:28, ☄️:40 (합 100)
      r := random() * 100;
      s := case when r < 4 then '7' when r < 14 then '🪐' when r < 32 then '⭐' when r < 60 then '🌙' else '☄️' end;
      reels := reels || s;
    end loop;
    sevens := (select count(*) from unnest(reels) x where x = '7');
    if reels[1] = reels[2] and reels[2] = reels[3] then
      pay := bet * case reels[1] when '7' then 200 when '🪐' then 50 when '⭐' then 20 when '🌙' then 8 else 5 end;
    elsif sevens = 2 then pay := bet * 10;
    elsif sevens = 1 then pay := bet * 2;
    end if;
    res := jsonb_build_object('reels', to_jsonb(reels));
  else raise exception 'bad_game'; end if;
  update public.wallet set money = money - bet + pay, updated_at = now(),
    stats = stats || jsonb_build_object(
      'casino_plays', coalesce((stats->>'casino_plays')::int, 0) + 1,
      'casino_won', coalesce((stats->>'casino_won')::int, 0) + greatest(pay - bet, 0),
      'casino_lost', coalesce((stats->>'casino_lost')::int, 0) + case when pay = 0 then bet else 0 end)
    where user_id = uid returning * into w;
  return jsonb_build_object('pay', pay, 'bet', bet, 'result', res, 'wallet', public.p91_view(w));
end $$;

revoke execute on function public.p91_casino(text, integer, text), public.p91_ending(), public.p91_catalog() from public, anon, authenticated;
grant execute on function public.p91_casino(text, integer, text), public.p91_ending() to authenticated;
