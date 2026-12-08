-- 8단계(12월 8일): 엔딩까지 약 4.5~5시간. 망원경·가방·도구·부스터·음식 가격과 관측 보상 1/3, 청소 목표 1,000kg → 400kg
create or replace function public.p91_catalog() returns jsonb language sql immutable set search_path = '' as $$
  select '{"pouch":3,"daily":100,"riddle":200,"gem":500,"tries":3,"casino":{"min":10,"max":300},"foods":{"milk":30,"juice":50},"items":{"paint":{"kg":0.08,"v":1.8},"bolt":{"kg":0.12,"v":3.6},"ice":{"kg":0.1,"v":2.7},"sand":{"kg":0.15,"v":1.8},"panel":{"kg":0.6,"v":16.2},"antenna":{"kg":0.8,"v":21.6},"rbolt":{"kg":0.5,"v":25.2},"wing":{"kg":1.2,"v":57.6},"cubesat":{"kg":1.5,"v":90},"regolith":{"kg":0.6,"v":14.4},"ilmenite":{"kg":1,"v":43.2},"he3":{"kg":0.3,"v":108}},"tools":{"vacuum":270,"rod":500,"pick":830,"boost":670},"bags":{"bagS":{"kg":8,"price":330,"need":0},"bagM":{"kg":12,"price":830,"need":4},"bagL":{"kg":16,"price":1670,"need":6},"bagXL":{"kg":22,"price":3000,"need":8}},"scopes":{"earth":{"lv":1,"price":0,"reward":50},"venus":{"lv":2,"price":300,"reward":80},"mars":{"lv":3,"price":370,"reward":120},"mercury":{"lv":4,"price":430,"reward":110},"sun":{"lv":5,"price":600,"reward":150},"jupiter":{"lv":6,"price":1170,"reward":290},"saturn":{"lv":7,"price":1700,"reward":430},"uranus":{"lv":8,"price":2330,"reward":580},"neptune":{"lv":9,"price":2930,"reward":730}}}'::jsonb
$$;
revoke execute on function public.p91_catalog() from public, anon, authenticated;

create or replace function public.p91_ending() returns jsonb language plpgsql security definer set search_path to '' as $function$
declare uid uuid := auth.uid(); w public.wallet;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  insert into public.wallet(user_id) values (uid) on conflict (user_id) do nothing;
  select * into w from public.wallet where user_id = uid for update;
  if not (w.observed ? 'neptune') or w.dolphin_at is null or coalesce((w.stats->>'sold_kg')::numeric, 0) < 400 then raise exception 'locked'; end if;
  update public.wallet set ended_at = coalesce(ended_at, now()), end_count = end_count + 1, updated_at = now() where user_id = uid returning * into w;
  return jsonb_build_object('wallet', public.p91_view(w));
end $function$;
