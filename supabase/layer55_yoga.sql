-- =====================================================================
-- DTT Club — Слой 55: раздел «Йога» и отдельный тренер по йоге (role = 'yoga').
-- Выполнить ПОСЛЕ layer54_club_goals.sql. Скрипт идемпотентный.
--
-- Йога живёт в своих таблицах yoga_* и с единоборствами не пересекается:
--   • тренер по йоге видит ТОЛЬКО свои занятия и записавшихся на них;
--   • это не ученик и не помощник: is_staff() / is_admin() / is_approved() для него false,
--     поэтому ученики, телефоны, посещения и деньги клуба ему закрыты самой базой;
--   • гость записывается без аккаунта (имя + телефон) через yoga_book();
--   • чужие имена и телефоны наружу не отдаются — только число занятых мест;
--   • занятие нельзя поставить на время тренировок клуба или другой йоги в этом зале.
-- Существующие таблицы и функции не меняются, кроме списка допустимых ролей.
-- =====================================================================

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('athlete', 'coach', 'admin', 'yoga'));

-- ---------- Таблицы ----------
create table if not exists public.yoga_trainers (
  profile_id    uuid primary key references public.profiles (id) on delete cascade,
  display_name  text not null check (char_length(display_name) between 2 and 80),
  bio           text check (char_length(bio) <= 1000),
  contact_phone text check (contact_phone ~ '^[0-9]{8,15}$'),
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);
comment on table public.yoga_trainers is 'Тренеры по йоге (слой 55). active = false — доступ закрыт.';

create table if not exists public.yoga_classes (
  id          bigint generated always as identity primary key,
  trainer_id  uuid not null references public.yoga_trainers (profile_id) on delete cascade,
  title       text not null check (char_length(title) between 2 and 80),
  description text check (char_length(description) <= 500),
  weekday     smallint not null check (weekday between 1 and 7),
  start_time  time not null,
  end_time    time not null,
  capacity    smallint not null check (capacity between 1 and 60),
  price_note  text check (char_length(price_note) <= 60),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  check (end_time > start_time)
);
create index if not exists yoga_classes_trainer_idx on public.yoga_classes (trainer_id);

-- Отменённые даты (занятие в расписании остаётся).
create table if not exists public.yoga_skips (
  class_id   bigint not null references public.yoga_classes (id) on delete cascade,
  class_date date not null,
  primary key (class_id, class_date)
);

create table if not exists public.yoga_bookings (
  id         bigint generated always as identity primary key,
  class_id   bigint not null references public.yoga_classes (id) on delete cascade,
  class_date date not null,
  name       text not null,
  phone      text not null,
  attended   boolean not null default false,
  ip         text,
  created_at timestamptz not null default now(),
  unique (class_id, class_date, phone)
);
comment on column public.yoga_bookings.ip is 'Только против спама; стирается через сутки. Тренеру не видно.';

-- ---------- Кто есть кто ----------
create or replace function public.is_yoga_trainer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.yoga_trainers y join public.profiles p on p.id = y.profile_id
     where y.profile_id = (select auth.uid()) and y.active and p.role = 'yoga'
  );
$$;

-- Занятие моё (или я главный тренер).
create or replace function public.yoga_owns_class(p_class bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin() or (public.is_yoga_trainer() and exists (
    select 1 from public.yoga_classes c where c.id = p_class and c.trainer_id = (select auth.uid())
  ));
$$;

-- ---------- Права ----------
alter table public.yoga_trainers enable row level security;
alter table public.yoga_classes  enable row level security;
alter table public.yoga_skips    enable row level security;
alter table public.yoga_bookings enable row level security;

revoke all on public.yoga_trainers, public.yoga_classes, public.yoga_skips, public.yoga_bookings from public, anon, authenticated;
grant select on public.yoga_trainers to authenticated;
grant select on public.yoga_classes to authenticated;
grant insert (trainer_id, title, description, weekday, start_time, end_time, capacity, price_note, active) on public.yoga_classes to authenticated;
grant update (title, description, weekday, start_time, end_time, capacity, price_note, active) on public.yoga_classes to authenticated;
grant select, insert, delete on public.yoga_skips to authenticated;
grant select (id, class_id, class_date, name, phone, attended, created_at), delete on public.yoga_bookings to authenticated;
grant update (attended) on public.yoga_bookings to authenticated;

drop policy if exists "yoga_trainers: own or admin" on public.yoga_trainers;
create policy "yoga_trainers: own or admin" on public.yoga_trainers
  for select to authenticated
  using (profile_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "yoga_classes: own or admin" on public.yoga_classes;
create policy "yoga_classes: own or admin" on public.yoga_classes
  for all to authenticated
  using ((select public.is_admin()) or (trainer_id = (select auth.uid()) and (select public.is_yoga_trainer())))
  with check ((select public.is_admin()) or (trainer_id = (select auth.uid()) and (select public.is_yoga_trainer())));

drop policy if exists "yoga_skips: own class or admin" on public.yoga_skips;
create policy "yoga_skips: own class or admin" on public.yoga_skips
  for all to authenticated
  using (public.yoga_owns_class(class_id))
  with check (public.yoga_owns_class(class_id));

drop policy if exists "yoga_bookings: own class or admin" on public.yoga_bookings;
create policy "yoga_bookings: own class or admin" on public.yoga_bookings
  for all to authenticated
  using (public.yoga_owns_class(class_id))
  with check (public.yoga_owns_class(class_id));

-- ---------- Проверка расписания ----------
create or replace function public.yoga_class_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_busy text;
begin
  -- Люди уже записались — нельзя молча поменять день/время или убрать занятие.
  if tg_op = 'UPDATE'
     and (new.weekday, new.start_time, new.active) is distinct from (old.weekday, old.start_time, old.active)
     and exists (
       select 1 from public.yoga_bookings b
        where b.class_id = old.id
          and (b.class_date + old.start_time) at time zone 'Europe/Riga' > now()
          and not exists (select 1 from public.yoga_skips s where s.class_id = b.class_id and s.class_date = b.class_date)
     ) then
    raise exception 'На это занятие уже записались. Сначала отмените ближайшие даты и предупредите людей';
  end if;

  if not new.active then
    return new;
  end if;

  -- Два одновременных сохранения не должны занять одно и то же время.
  perform pg_advisory_xact_lock(hashtext('yoga_hall'));

  select to_char(s.start_time, 'HH24:MI') || '–' || to_char(s.end_time, 'HH24:MI') into v_busy
    from public.training_slots s
   where s.active and s.venue_id = 'club' and s.weekday = new.weekday
     and s.start_time < new.end_time and s.end_time > new.start_time
   order by s.start_time limit 1;
  if v_busy is not null then
    raise exception 'В это время в зале тренировка клуба (%). Выберите другое время', v_busy;
  end if;

  select to_char(c.start_time, 'HH24:MI') || '–' || to_char(c.end_time, 'HH24:MI') into v_busy
    from public.yoga_classes c join public.yoga_trainers y on y.profile_id = c.trainer_id and y.active
   where c.active and c.weekday = new.weekday and c.id is distinct from new.id
     and c.start_time < new.end_time and c.end_time > new.start_time
   order by c.start_time limit 1;
  if v_busy is not null then
    raise exception 'В это время уже есть занятие йогой (%). Выберите другое время', v_busy;
  end if;
  return new;
end;
$$;
drop trigger if exists yoga_class_guard on public.yoga_classes;
create trigger yoga_class_guard before insert or update on public.yoga_classes
  for each row execute function public.yoga_class_guard();

-- ---------- Для гостей (без входа) ----------
create or replace function public.yoga_schedule()
returns table (class_id bigint, class_date date, title text, description text, starts_at timestamptz, ends_at timestamptz,
               capacity integer, taken integer, price_note text, trainer_name text, cancelled boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, d.day, c.title, c.description,
         (d.day + c.start_time) at time zone 'Europe/Riga',
         (d.day + c.end_time) at time zone 'Europe/Riga',
         c.capacity::integer,
         (select count(*)::integer from public.yoga_bookings b where b.class_id = c.id and b.class_date = d.day),
         c.price_note, y.display_name,
         exists (select 1 from public.yoga_skips s where s.class_id = c.id and s.class_date = d.day)
    from public.yoga_classes c
    join public.yoga_trainers y on y.profile_id = c.trainer_id and y.active
    cross join lateral (
      select (now() at time zone 'Europe/Riga')::date + n as day from generate_series(0, 13) n
    ) d
   where c.active
     and extract(isodow from d.day) = c.weekday
     and (d.day + c.start_time) at time zone 'Europe/Riga' > now()
   order by 5;
$$;

create or replace function public.yoga_team()
returns table (display_name text, bio text, contact_phone text)
language sql
stable
security definer
set search_path = ''
as $$
  select y.display_name, y.bio, y.contact_phone
    from public.yoga_trainers y where y.active order by y.created_at;
$$;

create or replace function public.yoga_book(p_class bigint, p_date date, p_name text, p_phone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone  text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_name   text := left(trim(coalesce(p_name, '')), 80);
  v_ip     text := nullif(trim(split_part(coalesce(
                nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for', ''), ',', 1)), '');
  v_class  public.yoga_classes;
  v_taken  integer;
begin
  if v_phone like '00%' then v_phone := substr(v_phone, 3); end if;
  if length(v_phone) = 8 then v_phone := '371' || v_phone; end if;
  if v_phone !~ '^[0-9]{8,15}$' then
    raise exception 'Проверьте номер телефона' using errcode = '22023';
  end if;
  if char_length(v_name) < 2 then
    raise exception 'Укажите имя' using errcode = '22023';
  end if;

  delete from public.yoga_bookings where class_date < current_date - 180;
  update public.yoga_bookings set ip = null where ip is not null and created_at < now() - interval '1 day';

  -- Блокируем занятие: последнее место не займут двое.
  select c.* into v_class
    from public.yoga_classes c join public.yoga_trainers y on y.profile_id = c.trainer_id and y.active
   where c.id = p_class and c.active
     for update of c;
  if v_class.id is null
     or p_date is null
     or extract(isodow from p_date) <> v_class.weekday
     or p_date > (now() at time zone 'Europe/Riga')::date + 13
     or (p_date + v_class.start_time) at time zone 'Europe/Riga' <= now() then
    raise exception 'Записаться на это занятие нельзя — обновите страницу';
  end if;
  if exists (select 1 from public.yoga_skips where class_id = p_class and class_date = p_date) then
    raise exception 'Это занятие отменено — выберите другое';
  end if;

  -- Уже записан — не дублируем
  if exists (select 1 from public.yoga_bookings where class_id = p_class and class_date = p_date and phone = v_phone) then
    return;
  end if;

  if v_ip is not null and (select count(*) from public.yoga_bookings
                            where ip = v_ip and created_at > now() - interval '1 hour') >= 6 then
    raise exception 'Слишком много записей с этого устройства — позвоните или напишите тренеру';
  end if;
  if (select count(*) from public.yoga_bookings where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'Сейчас слишком много записей — позвоните или напишите тренеру';
  end if;

  select count(*) into v_taken from public.yoga_bookings where class_id = p_class and class_date = p_date;
  if v_taken >= v_class.capacity then
    raise exception 'Свободных мест не осталось — выберите другое занятие';
  end if;

  insert into public.yoga_bookings (class_id, class_date, name, phone, ip)
  values (p_class, p_date, v_name, v_phone, v_ip);
end;
$$;

-- ---------- Тренер по йоге: рассказ о себе ----------
create or replace function public.yoga_save_profile(p_trainer uuid, p_name text, p_bio text, p_phone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), '');
begin
  if not (public.is_admin() or (public.is_yoga_trainer() and p_trainer = auth.uid())) then
    raise exception 'Можно менять только свои данные' using errcode = '42501';
  end if;
  if length(v_phone) = 8 then v_phone := '371' || v_phone; end if;
  if v_phone is not null and v_phone !~ '^[0-9]{8,15}$' then
    raise exception 'Проверьте номер телефона' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then
    raise exception 'Укажите имя' using errcode = '22023';
  end if;
  update public.yoga_trainers
     set display_name = left(trim(p_name), 80),
         bio = nullif(left(trim(coalesce(p_bio, '')), 1000), ''),
         contact_phone = v_phone
   where profile_id = p_trainer;
end;
$$;

-- ---------- Главный тренер: назначить / закрыть доступ ----------
create or replace function public.yoga_add_trainer(p_profile uuid, p_name text)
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
    raise exception 'Этот номер уже занят учеником клуба. Нужен другой номер телефона';
  end if;
  insert into public.yoga_trainers (profile_id, display_name)
  values (p_profile, left(trim(p_name), 80))
  on conflict (profile_id) do update set active = true, display_name = excluded.display_name;
end;
$$;

create or replace function public.yoga_set_trainer_active(p_trainer uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Назначает только главный тренер' using errcode = '42501';
  end if;
  update public.yoga_trainers set active = p_active where profile_id = p_trainer;
  if not found then
    raise exception 'Тренер не найден';
  end if;
end;
$$;

-- Supabase по умолчанию открывает новые функции всем — закрываем и выдаём поимённо.
revoke execute on function
  public.is_yoga_trainer(), public.yoga_owns_class(bigint), public.yoga_class_guard(),
  public.yoga_schedule(), public.yoga_team(), public.yoga_book(bigint, date, text, text),
  public.yoga_save_profile(uuid, text, text, text), public.yoga_add_trainer(uuid, text),
  public.yoga_set_trainer_active(uuid, boolean)
from public, anon, authenticated;
grant execute on function public.yoga_schedule(), public.yoga_team(), public.yoga_book(bigint, date, text, text) to anon, authenticated;
grant execute on function
  public.is_yoga_trainer(), public.yoga_owns_class(bigint), public.yoga_save_profile(uuid, text, text, text),
  public.yoga_add_trainer(uuid, text), public.yoga_set_trainer_active(uuid, boolean)
to authenticated;
