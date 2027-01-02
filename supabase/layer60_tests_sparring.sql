-- =====================================================================
-- DTT Club — Слой 60: тест раз в месяц и счёт спаррингов.
--   • fitness_tests   — результаты теста: одна строка на человека в месяц;
--   • sparring_counts — сколько спаррингов провёл человек за день.
-- Вписывает и видит всех только главный тренер (is_admin). Ученик видит только свои строки:
-- по карточке клуба (club_members.profile_id = его аккаунт). Скрипт идемпотентный.
-- =====================================================================

create table if not exists public.fitness_tests (
  member_id  bigint   not null references public.club_members (id) on delete cascade,
  month      date     not null check (month = date_trunc('month', month)::date),
  pushups    smallint check (pushups between 0 and 2000),     -- отжимания
  dips       smallint check (dips between 0 and 2000),        -- брусья
  abs_minute smallint check (abs_minute between 0 and 300),   -- пресс за минуту
  squats     smallint check (squats between 0 and 5000),      -- приседания
  plank_sec  integer  check (plank_sec between 0 and 36000),  -- планка, секунды
  run3_sec   integer  check (run3_sec between 1 and 36000),   -- бег 3 км, секунды (меньше = лучше)
  run10_sec  integer  check (run10_sec between 1 and 36000),  -- бег 10 км, секунды (меньше = лучше)
  updated_at timestamptz not null default now(),
  primary key (member_id, month)
);
comment on table public.fitness_tests is 'Тест раз в месяц (слой 60). Пусто = упражнение не делал.';

create table if not exists public.sparring_counts (
  member_id  bigint   not null references public.club_members (id) on delete cascade,
  day        date     not null,
  amount     smallint not null check (amount between 1 and 100),
  updated_at timestamptz not null default now(),
  primary key (member_id, day)
);
comment on table public.sparring_counts is 'Сколько спаррингов провёл человек за день (слой 60).';

alter table public.fitness_tests   enable row level security;
alter table public.sparring_counts enable row level security;
revoke all on public.fitness_tests, public.sparring_counts from anon, authenticated;
grant select, insert, update, delete on public.fitness_tests, public.sparring_counts to authenticated;

drop policy if exists "tests: head coach" on public.fitness_tests;
create policy "tests: head coach" on public.fitness_tests
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "tests: own read" on public.fitness_tests;
create policy "tests: own read" on public.fitness_tests
  for select to authenticated
  using (member_id in (select m.id from public.club_members m where m.profile_id = (select auth.uid())));

drop policy if exists "sparring: head coach" on public.sparring_counts;
create policy "sparring: head coach" on public.sparring_counts
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "sparring: own read" on public.sparring_counts;
create policy "sparring: own read" on public.sparring_counts
  for select to authenticated
  using (member_id in (select m.id from public.club_members m where m.profile_id = (select auth.uid())));
