-- =====================================================================
-- DTT Club — Слой 61: помощник тренера (role = 'coach') вписывает тест и спарринги своим ребятам.
-- «Свои» — направление MMA / K1 или оба, не ушедшие и не дети: детскую группу ведёт главный тренер.
-- Ребёнок = указан родитель (как фильтр «Дети» в списке учеников). Исключение — club_members.coach_sees:
--   null — решает правило выше, true — помощник видит (ребёнок ходит к нему), false — не видит.
-- Главный тренер по-прежнему видит и меняет всех, ученик видит только своё.
-- Выполнить после layer60. Скрипт идемпотентный, данные не меняет.
-- =====================================================================

alter table public.club_members add column if not exists coach_sees boolean;
comment on column public.club_members.coach_sees is 'Тест и спарринги: видит ли помощник тренера (слой 61). null = да, если не ребёнок.';

-- Может ли вошедший тренер вести этого человека
create or replace function public.can_test_member(p_member bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_staff() and exists (
    select 1 from public.club_members m
      left join public.profiles p on p.id = m.profile_id
     where m.id = p_member and m.cashbox_of is null and m.status <> 'left'
       and (public.is_admin()
            or (coalesce(p.discipline, m.discipline) in ('mma', 'both')
                and coalesce(m.coach_sees, m.parent_name is null))));
$$;
revoke all on function public.can_test_member(bigint) from public, anon;
grant execute on function public.can_test_member(bigint) to authenticated;

-- Список для экрана: кого можно вписывать и кто был в зале в этот день
create or replace function public.test_people(p_day date)
returns table (id bigint, first_name text, last_name text, came boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then raise exception 'Только для тренера' using errcode = '42501'; end if;
  return query
  select m.id, m.first_name, m.last_name,
         exists (select 1 from public.member_visits v where v.member_id = m.id and v.visited_on = p_day)
         or exists (select 1 from public.attendance a
                      left join public.training_sessions s on s.id = a.session_id
                     where a.athlete_id = m.profile_id
                       and (coalesce(s.starts_at, a.created_at) at time zone 'Europe/Riga')::date = p_day)
    from public.club_members m
   where public.can_test_member(m.id)
   order by m.first_name, m.last_name;
end;
$$;
revoke all on function public.test_people(date) from public, anon;
grant execute on function public.test_people(date) to authenticated;

drop policy if exists "tests: coach own group" on public.fitness_tests;
create policy "tests: coach own group" on public.fitness_tests
  for all to authenticated using (public.can_test_member(member_id)) with check (public.can_test_member(member_id));
drop policy if exists "sparring: coach own group" on public.sparring_counts;
create policy "sparring: coach own group" on public.sparring_counts
  for all to authenticated using (public.can_test_member(member_id)) with check (public.can_test_member(member_id));
