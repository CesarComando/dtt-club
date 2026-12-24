-- =====================================================================
-- DTT Club — Слой 56: вход тренера по йоге по пин-коду и общее расписание зала.
-- Выполнить ПОСЛЕ layer55_yoga.sql. Скрипт идемпотентный.
--
-- • Вход — только 6 цифр. Пин-код хранится как хеш (bcrypt), прочитать его нельзя никому.
-- • Пин-код проверяет база: 5 ошибок с одного адреса за 15 минут 40 ошибок со всех
--   за час или 150 за сутки — вход временно закрыт. Уже вошедшего тренера это не выбрасывает.
-- • Пин-код — не пароль аккаунта. Настоящий пароль длинный, случайный и меняется при каждом
--   входе, поэтому подобрать 6 цифр в обход этой проверки (через обычный вход) нельзя.
-- =====================================================================

create table if not exists public.yoga_pins (
  profile_id uuid primary key references public.yoga_trainers (profile_id) on delete cascade,
  pin_hash   text not null,
  updated_at timestamptz not null default now()
);
comment on table public.yoga_pins is 'Хеши пин-кодов тренеров по йоге (слой 56). Через приложение недоступна.';

create table if not exists public.yoga_pin_attempts (
  id         bigint generated always as identity primary key,
  ip         text,
  created_at timestamptz not null default now()
);
comment on table public.yoga_pin_attempts is 'Неверные пин-коды (слой 56): защита от подбора. Хранится сутки.';

-- Политик нет намеренно: таблицы доступны только функциям ниже.
alter table public.yoga_pins enable row level security;
alter table public.yoga_pin_attempts enable row level security;
revoke all on public.yoga_pins, public.yoga_pin_attempts from public, anon, authenticated;

-- Внутренняя: записать пин-код (права проверяет вызывающая функция).
create or replace function public.yoga_store_pin(p_trainer uuid, p_pin text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_pin is null or p_pin !~ '^[0-9]{6}$' then
    raise exception 'Пин-код — ровно 6 цифр' using errcode = '22023';
  end if;
  if p_pin ~ '^(.)\1{5}$' or p_pin in ('123456', '654321', '012345') then
    raise exception 'Этот пин-код слишком простой — придумайте другой' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('yoga_pin'));
  -- По пин-коду узнаём, кто входит, поэтому двух одинаковых быть не может.
  if exists (select 1 from public.yoga_pins k
              where k.profile_id <> p_trainer and k.pin_hash = extensions.crypt(p_pin, k.pin_hash)) then
    raise exception 'Этот пин-код не подходит — придумайте другой' using errcode = '22023';
  end if;
  insert into public.yoga_pins (profile_id, pin_hash)
  values (p_trainer, extensions.crypt(p_pin, extensions.gen_salt('bf', 10)))
  on conflict (profile_id) do update set pin_hash = excluded.pin_hash, updated_at = now();
end;
$$;

-- Сменить пин-код: тренер — себе, главный тренер — любому тренеру по йоге.
create or replace function public.yoga_set_pin(p_trainer uuid, p_pin text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (public.is_admin() or (public.is_yoga_trainer() and p_trainer = auth.uid())) then
    raise exception 'Можно менять только свои данные' using errcode = '42501';
  end if;
  if not exists (select 1 from public.yoga_trainers where profile_id = p_trainer) then
    raise exception 'Тренер не найден';
  end if;
  perform public.yoga_store_pin(p_trainer, p_pin);
  -- Код сменили (телефон потерян, код подсмотрели) — закрываем все входы, кроме текущего.
  delete from auth.sessions
   where user_id = p_trainer
     and id::text is distinct from nullif(current_setting('request.jwt.claims', true), '')::json ->> 'session_id';
end;
$$;

-- Вход: верный код → одноразовые данные для входа, неверный → пустой ответ.
-- На неверный код нельзя отвечать ошибкой: она отменила бы запись о попытке.
create or replace function public.yoga_pin_login(p_pin text)
returns table (login text, secret text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_headers json := nullif(current_setting('request.headers', true), '')::json;
  -- cf-connecting-ip ставит сеть, посетитель его не подделает; x-forwarded-for — запасной.
  v_ip      text := coalesce(nullif(v_headers ->> 'cf-connecting-ip', ''),
                             nullif(trim(split_part(v_headers ->> 'x-forwarded-for', ',', 1)), ''));
  v_trainer uuid;
begin
  -- По одному: пачка одновременных запросов не обойдёт счётчик.
  perform pg_advisory_xact_lock(hashtext('yoga_pin'));
  delete from public.yoga_pin_attempts where created_at < now() - interval '1 day';
  if (v_ip is not null and (select count(*) from public.yoga_pin_attempts a
                             where a.ip = v_ip and a.created_at > now() - interval '15 minutes') >= 5)
     or (select count(*) from public.yoga_pin_attempts a where a.created_at > now() - interval '1 hour') >= 40
     or (select count(*) from public.yoga_pin_attempts) >= 150 then
    raise exception 'Слишком много неверных попыток. Попробуйте через 15 минут или позже';
  end if;

  if p_pin ~ '^[0-9]{6}$' then
    select k.profile_id into v_trainer
      from public.yoga_pins k
      join public.yoga_trainers y on y.profile_id = k.profile_id and y.active
      join public.profiles p on p.id = k.profile_id and p.role = 'yoga'
     where k.pin_hash = extensions.crypt(p_pin, k.pin_hash);
  end if;
  if v_trainer is null then
    insert into public.yoga_pin_attempts (ip) values (v_ip);
    return;
  end if;

  secret := encode(extensions.gen_random_bytes(24), 'hex');
  update auth.users u
     set encrypted_password = extensions.crypt(secret, extensions.gen_salt('bf', 10)), updated_at = now()
   where u.id = v_trainer
  returning u.email into login;
  return next;
end;
$$;

-- Назначение тренера теперь сразу с пин-кодом (замена функции из слоя 55).
drop function if exists public.yoga_add_trainer(uuid, text);
create or replace function public.yoga_add_trainer(p_profile uuid, p_name text, p_pin text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Назначает только главный тренер' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then
    raise exception 'Укажите имя' using errcode = '22023';
  end if;
  -- Только новый, ничем не связанный аккаунт: ученика клуба в тренеры йоги не превращаем.
  update public.profiles p set role = 'yoga'
   where p.id = p_profile and p.approved_at is null and p.parent_id is null
     and p.role in ('athlete', 'yoga')
     and not exists (select 1 from public.club_members m where m.profile_id = p.id)
     and not exists (select 1 from public.attendance a where a.athlete_id = p.id)
     and not exists (select 1 from public.profiles k where k.parent_id = p.id);
  if not found then
    raise exception 'Это аккаунт ученика клуба — тренером по йоге его сделать нельзя';
  end if;
  insert into public.yoga_trainers (profile_id, display_name)
  values (p_profile, left(trim(p_name), 80))
  on conflict (profile_id) do update set active = true, display_name = excluded.display_name;
  perform public.yoga_store_pin(p_profile, p_pin);
end;
$$;

-- Что идёт в зале ближайшие 7 дней: тренировки клуба и йога вместе.
-- Только название и время — без имён и числа записавшихся на тренировки клуба.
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
  select 'club'::text, s.title, ts.starts_at, ts.ends_at
    from public.training_sessions ts
    join public.training_slots s on s.id = ts.slot_id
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

revoke execute on function
  public.yoga_store_pin(uuid, text), public.yoga_set_pin(uuid, text), public.yoga_pin_login(text),
  public.yoga_add_trainer(uuid, text, text), public.yoga_hall_schedule()
from public, anon, authenticated;
grant execute on function public.yoga_pin_login(text) to anon, authenticated;
grant execute on function
  public.yoga_set_pin(uuid, text), public.yoga_add_trainer(uuid, text, text), public.yoga_hall_schedule()
to authenticated;
