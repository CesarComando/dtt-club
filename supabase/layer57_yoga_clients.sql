-- =====================================================================
-- DTT Club — Слой 57: ученики тренера по йоге — карточка и посещения.
-- Выполнить ПОСЛЕ layer56_yoga_pin.sql. Скрипт идемпотентный.
--
-- • Это не ученики клуба: отдельная таблица, аккаунты им не создаются.
-- • Тренер видит только своих, главный тренер — всех.
-- • Посещение = запись yoga_bookings с отметкой attended; отдельного журнала нет.
-- • Гость, который записался сам, получает карточку, когда тренер отметил, что он пришёл.
-- =====================================================================

create table if not exists public.yoga_clients (
  id         bigint generated always as identity primary key,
  trainer_id uuid not null references public.yoga_trainers (profile_id) on delete cascade,
  name       text not null check (char_length(name) between 2 and 80),
  phone      text check (phone ~ '^[0-9]{8,15}$'),
  note       text check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  unique (trainer_id, phone)
);
comment on table public.yoga_clients is 'Карточки учеников йоги (слой 57). Диагнозы сюда не пишем.';

alter table public.yoga_bookings add column if not exists client_id bigint references public.yoga_clients (id) on delete cascade;
alter table public.yoga_bookings alter column phone drop not null; -- тренер может записать человека без телефона
create unique index if not exists yoga_bookings_client_key on public.yoga_bookings (client_id, class_id, class_date);

alter table public.yoga_clients enable row level security;
revoke all on public.yoga_clients from public, anon, authenticated;
grant select, delete on public.yoga_clients to authenticated;
grant insert (trainer_id, name, phone, note) on public.yoga_clients to authenticated;
grant update (name, phone, note) on public.yoga_clients to authenticated;
grant select (client_id) on public.yoga_bookings to authenticated;

drop policy if exists "yoga_clients: own or admin" on public.yoga_clients;
create policy "yoga_clients: own or admin" on public.yoga_clients
  for all to authenticated
  using ((select public.is_admin()) or (trainer_id = (select auth.uid()) and (select public.is_yoga_trainer())))
  with check ((select public.is_admin()) or (trainer_id = (select auth.uid()) and (select public.is_yoga_trainer())));

-- Карточка: привести имя и телефон к одному виду, не завести двух на один номер.
create or replace function public.yoga_client_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.name := left(trim(new.name), 80);
  new.note := nullif(left(trim(coalesce(new.note, '')), 1000), '');
  new.phone := nullif(regexp_replace(coalesce(new.phone, ''), '[^0-9]', '', 'g'), '');
  if new.phone like '00%' then new.phone := substr(new.phone, 3); end if;
  if length(new.phone) = 8 then new.phone := '371' || new.phone; end if;
  if char_length(coalesce(new.name, '')) < 2 then
    raise exception 'Укажите имя' using errcode = '22023';
  end if;
  if new.phone !~ '^[0-9]{8,15}$' then
    raise exception 'Проверьте номер телефона' using errcode = '22023';
  end if;
  -- Отвечаем только хозяину карточек: иначе посторонний мог бы проверять чужие номера.
  if (new.trainer_id = auth.uid() or public.is_admin()) and exists (
             select 1 from public.yoga_clients k
              where k.trainer_id = new.trainer_id and k.phone = new.phone and k.id is distinct from new.id) then
    raise exception 'Ученик с таким телефоном уже есть' using errcode = '22023';
  end if;
  return new;
end;
$$;
drop trigger if exists yoga_client_guard on public.yoga_clients;
create trigger yoga_client_guard before insert or update on public.yoga_clients
  for each row execute function public.yoga_client_guard();

-- Новая карточка подхватывает записи, которые человек сделал сам с того же номера.
create or replace function public.yoga_client_link()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Глубже первого уровня карточку создаёт сама запись (функция ниже) — она свяжется сама.
  if new.phone is not null and pg_trigger_depth() = 1 then
    update public.yoga_bookings b set client_id = new.id
      from public.yoga_classes c
     where c.id = b.class_id and c.trainer_id = new.trainer_id and b.phone = new.phone and b.client_id is null;
  end if;
  return null;
end;
$$;
drop trigger if exists yoga_client_link on public.yoga_clients;
create trigger yoga_client_link after insert on public.yoga_clients
  for each row execute function public.yoga_client_link();

-- Запись находит свою карточку по телефону; отметка «пришёл» создаёт её, если карточки нет.
create or replace function public.yoga_booking_link()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trainer uuid;
  v_client  bigint;
begin
  if new.client_id is not null or new.phone is null then
    return new;
  end if;
  select c.trainer_id into v_trainer from public.yoga_classes c where c.id = new.class_id;
  select k.id into v_client from public.yoga_clients k where k.trainer_id = v_trainer and k.phone = new.phone;
  if v_client is null and new.attended then
    insert into public.yoga_clients (trainer_id, name, phone) values (v_trainer, new.name, new.phone) returning id into v_client;
  end if;
  -- Один человек на одном занятии — одна запись в карточке.
  if v_client is not null and not exists (
    select 1 from public.yoga_bookings b
     where b.client_id = v_client and b.class_id = new.class_id and b.class_date = new.class_date and b.id <> new.id
  ) then
    new.client_id := v_client;
  end if;
  return new;
end;
$$;
drop trigger if exists yoga_booking_link on public.yoga_bookings;
create trigger yoga_booking_link before insert or update of attended on public.yoga_bookings
  for each row execute function public.yoga_booking_link();
update public.yoga_bookings set attended = true where attended and client_id is null;

-- Тренер сам записывает ученика. Занятие уже началось — сразу отмечаем, что пришёл.
-- Число мест не ограничивает: в зале решает тренер.
create or replace function public.yoga_add_visitor(p_class bigint, p_date date, p_client bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class  public.yoga_classes;
  v_client public.yoga_clients;
  v_today  date := (now() at time zone 'Europe/Riga')::date;
begin
  if not public.yoga_owns_class(p_class) then
    raise exception 'Можно менять только свои данные' using errcode = '42501';
  end if;
  select * into v_class from public.yoga_classes where id = p_class;
  select * into v_client from public.yoga_clients where id = p_client and trainer_id = v_class.trainer_id;
  if v_client.id is null then
    raise exception 'Ученик не найден';
  end if;
  if p_date is null or extract(isodow from p_date) <> v_class.weekday
     or p_date not between v_today - 31 and v_today + 13
     or exists (select 1 from public.yoga_skips where class_id = p_class and class_date = p_date) then
    raise exception 'Записаться на это занятие нельзя — обновите страницу';
  end if;
  if exists (select 1 from public.yoga_bookings b
              where b.class_id = p_class and b.class_date = p_date
                and (b.client_id = v_client.id or b.phone = v_client.phone)) then
    raise exception 'Этот ученик уже записан на занятие' using errcode = '22023';
  end if;
  insert into public.yoga_bookings (class_id, class_date, name, phone, client_id, attended)
  values (p_class, p_date, v_client.name, v_client.phone, v_client.id,
          (p_date + v_class.start_time) at time zone 'Europe/Riga' <= now());
end;
$$;

-- Сколько раз был и когда последний — для списка. Чужое отсекают права самих таблиц.
create or replace function public.yoga_client_stats()
returns table (client_id bigint, visits integer, last_visit date)
language sql
stable
security invoker
set search_path = ''
as $$
  select b.client_id, count(*)::integer, max(b.class_date)
    from public.yoga_bookings b where b.attended and b.client_id is not null group by b.client_id;
$$;

-- Самостоятельная запись гостя: как в слое 55, изменён только срок хранения.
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

  -- Без карточки запись живёт 180 дней; с карточкой — пока жива карточка.
  delete from public.yoga_bookings where class_date < current_date - 180 and client_id is null;
  -- Карточка, по которой два года никто не записывался, удаляется вместе с посещениями.
  delete from public.yoga_clients k
   where k.created_at < now() - interval '2 years'
     and not exists (select 1 from public.yoga_bookings b where b.client_id = k.id and b.class_date > current_date - 730);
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

revoke execute on function
  public.yoga_client_guard(), public.yoga_client_link(), public.yoga_booking_link(),
  public.yoga_add_visitor(bigint, date, bigint), public.yoga_client_stats()
from public, anon, authenticated;
grant execute on function public.yoga_add_visitor(bigint, date, bigint), public.yoga_client_stats() to authenticated;
