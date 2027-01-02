-- =====================================================================
-- DTT Club — Слой 61: помощник тренера (role = 'coach') вписывает тест и спарринги своим ребятам.
-- «Свои» — направление MMA / K1 или оба, не ушедшие и не дети: детскую группу ведёт главный тренер.
-- Тот же запрет на детей добавлен в кассу, абонементы и должников помощника (слои 47, 51, 52).
-- Ребёнок = в карточке указан родитель (как фильтр «Дети» в списке учеников).
-- Главный тренер по-прежнему видит и меняет всех, ученик видит только своё.
-- Выполнить после layer60. Скрипт идемпотентный, данные не меняет.
-- =====================================================================

-- Скрыт ли ученик от помощника тренера. Ищем по карточке или по аккаунту; аккаунт без карточки — по родителю в профиле.
create or replace function public.hidden_from_coach(p_member bigint, p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select m.parent_name is not null
       from public.club_members m
      where m.id = p_member or (p_member is null and m.profile_id = p_profile)
      limit 1),
    exists (select 1 from public.profiles p where p.id = p_profile and p.parent_id is not null));
$$;
revoke all on function public.hidden_from_coach(bigint, uuid) from public, anon, authenticated;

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
                and not public.hidden_from_coach(m.id, m.profile_id))));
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

-- Касса, абонементы и должники: в готовых функциях меняется одно условие —
--   «направление MMA / K1» → «направление MMA / K1 и не скрыт». Остальной текст функций не трогаем.
-- Если условие не нашлось ровно один раз — ошибка, и ничего не применяется.
do $$
declare
  r record;
  v_def text;
  v_old text;
begin
  for r in
    select * from (values
      ('public.coach_members()',                                          'coalesce(p.discipline, m.discipline)', 'm.id, m.profile_id'),
      ('public.coach_add_payment(bigint,integer,date,text,text,text)',    'coalesce(p.discipline, m.discipline)', 'm.id, m.profile_id'),
      ('public.membership_overview(boolean)',                             'pe.disc',       'pe.mid, pe.pid'),
      ('public.member_debtors()',                                         'm.discipline',  'm.id, m.profile_id'),
      ('public.payment_debtors()',                                        'pf.discipline', 'null, pf.id')
    ) as x(fn, col, args)
  loop
    v_def := pg_get_functiondef(r.fn::regprocedure);
    continue when position('hidden_from_coach' in v_def) > 0;  -- уже применено
    v_old := r.col || ' in (''mma'', ''both'')';
    if (length(v_def) - length(replace(v_def, v_old, ''))) <> length(v_old) then
      raise exception 'Слой 61: в % не найдено ожидаемое условие', r.fn;
    end if;
    execute replace(v_def, v_old, '(' || v_old || ' and not public.hidden_from_coach(' || r.args || '))');
  end loop;
end;
$$;
