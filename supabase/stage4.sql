-- 4단계(12월 1일): 북쪽 마을 우주 돌고래, 명왕성 엔딩 기록. 엔딩을 본 사람만 제목이 '별볼일'로 바뀜
alter table public.wallet add column if not exists dolphin_at timestamptz, add column if not exists ended_at timestamptz,
  add column if not exists end_count integer not null default 0;

create or replace function public.p91_view(w public.wallet) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('money', w.money, 'scope_level', w.scope_level, 'tools', to_jsonb(w.tools), 'bag', w.bag,
    'observed', w.observed, 'stats', w.stats, 'bonus_day', w.bonus_day, 'riddle_days', w.riddle_days, 'gem_day', w.gem_day,
    'dolphin_at', w.dolphin_at, 'ended_at', w.ended_at,
    'factor', public.p91_factor(public.p91_today()), 'day', public.p91_today())
$$;

-- 전망 언덕의 우주 돌고래 만나기: 해왕성을 관측해야 함
create or replace function public.p91_dolphin() returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); w public.wallet;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  insert into public.wallet(user_id) values (uid) on conflict (user_id) do nothing;
  select * into w from public.wallet where user_id = uid for update;
  if not (w.observed ? 'neptune') then raise exception 'locked'; end if;
  if w.dolphin_at is null then update public.wallet set dolphin_at = now(), updated_at = now() where user_id = uid returning * into w; end if;
  return jsonb_build_object('wallet', public.p91_view(w));
end $$;

-- 명왕성 엔딩: 해왕성 관측 + 우주 돌고래 + 판 쓰레기 2,000kg(청소도 100%). 처음 본 때는 남기고, 다시 보면 횟수만 셈
create or replace function public.p91_ending() returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); w public.wallet;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  insert into public.wallet(user_id) values (uid) on conflict (user_id) do nothing;
  select * into w from public.wallet where user_id = uid for update;
  if not (w.observed ? 'neptune') or w.dolphin_at is null or coalesce((w.stats->>'sold_kg')::numeric, 0) < 2000 then raise exception 'locked'; end if;
  update public.wallet set ended_at = coalesce(ended_at, now()), end_count = end_count + 1, updated_at = now() where user_id = uid returning * into w;
  return jsonb_build_object('wallet', public.p91_view(w));
end $$;

revoke execute on function public.p91_dolphin(), public.p91_ending(), public.p91_view(public.wallet) from public, anon, authenticated;
grant execute on function public.p91_dolphin(), public.p91_ending() to authenticated;
