-- =====================================================================
-- DTT Club — Слой 58: тренер по йоге видит только занятость зала, без тренировок клуба.
-- Выполнить ПОСЛЕ layer57_yoga_clients.sql. Скрипт идемпотентный.
-- Названия тренировок клуба база больше не отдаёт; экран показывает свободное время.
-- =====================================================================

create or replace function public.yoga_hall_schedule()
returns table (kind text, title text, starts_at timestamptz, ends_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Europe/Riga')::date;
begin
  if not (public.is_admin() or public.is_yoga_trainer()) then
    raise exception 'Только для тренеров' using errcode = '42501';
  end if;
  perform public.ensure_sessions(14);
  return query
  select 'club'::text, null::text, ts.starts_at, ts.ends_at
    from public.training_sessions ts
   where ts.venue_id = 'club' and not ts.cancelled
     and (ts.starts_at at time zone 'Europe/Riga')::date between v_today and v_today + 6
  union all
  select 'yoga'::text, c.title,
         (d.day + c.start_time) at time zone 'Europe/Riga', (d.day + c.end_time) at time zone 'Europe/Riga'
    from public.yoga_classes c
    join public.yoga_trainers y on y.profile_id = c.trainer_id and y.active
    cross join lateral (select v_today + n as day from generate_series(0, 6) n) d
   where c.active and extract(isodow from d.day) = c.weekday
     and not exists (select 1 from public.yoga_skips k where k.class_id = c.id and k.class_date = d.day)
   order by 3;
end;
$$;
