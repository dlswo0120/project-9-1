-- 7단계(12월 8일): 엔딩까지 약 10시간으로 단축. 모든 물건 판매 값 1.8배, 청소 목표 1,500kg → 1,000kg
create or replace function public.p91_catalog() returns jsonb language sql immutable set search_path = '' as $$
  select '{"pouch":3,"daily":100,"riddle":200,"gem":500,"tries":3,"casino":{"min":10,"max":300},"foods":{"milk":100,"juice":150},"items":{"paint":{"kg":0.08,"v":1.8},"bolt":{"kg":0.12,"v":3.6},"ice":{"kg":0.1,"v":2.7},"sand":{"kg":0.15,"v":1.8},"panel":{"kg":0.6,"v":16.2},"antenna":{"kg":0.8,"v":21.6},"rbolt":{"kg":0.5,"v":25.2},"wing":{"kg":1.2,"v":57.6},"cubesat":{"kg":1.5,"v":90},"regolith":{"kg":0.6,"v":14.4},"ilmenite":{"kg":1,"v":43.2},"he3":{"kg":0.3,"v":108}},"tools":{"vacuum":800,"rod":1500,"pick":2500,"boost":2000},"bags":{"bagS":{"kg":8,"price":1000,"need":0},"bagM":{"kg":12,"price":2500,"need":4},"bagL":{"kg":16,"price":5000,"need":6},"bagXL":{"kg":22,"price":9000,"need":8}},"scopes":{"earth":{"lv":1,"price":0,"reward":150},"venus":{"lv":2,"price":900,"reward":250},"mars":{"lv":3,"price":1100,"reward":350},"mercury":{"lv":4,"price":1300,"reward":330},"sun":{"lv":5,"price":1800,"reward":450},"jupiter":{"lv":6,"price":3500,"reward":880},"saturn":{"lv":7,"price":5100,"reward":1280},"uranus":{"lv":8,"price":7000,"reward":1750},"neptune":{"lv":9,"price":8800,"reward":2200}}}'::jsonb
$$;
revoke execute on function public.p91_catalog() from public, anon, authenticated;

create or replace function public.p91_ending() returns jsonb language plpgsql security definer set search_path to '' as $function$
declare uid uuid := auth.uid(); w public.wallet;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  insert into public.wallet(user_id) values (uid) on conflict (user_id) do nothing;
  select * into w from public.wallet where user_id = uid for update;
  if not (w.observed ? 'neptune') or w.dolphin_at is null or coalesce((w.stats->>'sold_kg')::numeric, 0) < 1000 then raise exception 'locked'; end if;
  update public.wallet set ended_at = coalesce(ended_at, now()), end_count = end_count + 1, updated_at = now() where user_id = uid returning * into w;
  return jsonb_build_object('wallet', public.p91_view(w));
end $function$;
