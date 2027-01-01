-- =====================================================================
-- DTT Club — Слой 59: остаток на счёте клуба (только главный тренер, role = 'admin').
-- Тренер сам вписывает, сколько сейчас денег на счёте, — видно в «Бюджет → Аналитика».
-- Это просто снимок на дату: в доходы и расходы остаток НЕ входит и ничего в них не меняет.
-- Сами суммы сюда НЕ кладём (репозиторий может быть публичным). Скрипт идемпотентный.
-- =====================================================================

create table if not exists public.club_balances (
  noted_on     date        primary key default (now() at time zone 'Europe/Riga')::date, -- один остаток на день
  amount_cents integer     not null,          -- может быть и минус (овердрафт)
  updated_at   timestamptz not null default now()
);
comment on table public.club_balances is 'Остаток на счёте клуба по датам (слой 59). Вписывает главный тренер.';

alter table public.club_balances enable row level security;
revoke all on public.club_balances from anon, authenticated;
grant select, insert, update, delete on public.club_balances to authenticated;

drop policy if exists "balances: head coach only" on public.club_balances;
create policy "balances: head coach only" on public.club_balances
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
