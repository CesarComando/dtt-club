import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabaseClient.js'
import { formatPrice } from '../lib/payments.js'
import { t, locale } from '../lib/i18n.jsx'

// Бюджет → «Аналитика»: кто сколько ходит, по годам (только главный тренер).
// Посещения = отметки в приложении (attendance) + отметки людей без аккаунта (member_visits).
// Деньги — только за занятия: форма, пожертвования и касса тренера сюда не входят.

const TZ = 'Europe/Riga'
const TRAINING_KINDS = ['membership', 'training', 'pack', 'individual']
const localDay = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ })
const at = (d) => new Date(`${d}T12:00:00`)
const monthName = (m) => at(`${m}-15`).toLocaleDateString(locale(), { month: 'long' })
const dayText = (d) => at(d).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })

// База отдаёт не больше 1000 строк за раз — забираем частями, чтобы счёт не обрезался.
async function fetchAll(query) {
  const size = 1000
  const rows = []
  for (let from = 0; ; from += size) {
    const { data, error } = await query().order('id').range(from, from + size - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < size) return rows
  }
}

async function loadEvents() {
  const [members, profiles, att, visits, bank, app] = await Promise.all([
    fetchAll(() => supabase.from('club_members').select('id, first_name, last_name, discipline, profile_id, cashbox_of')),
    fetchAll(() => supabase.from('profiles').select('id, first_name, last_name, discipline')),
    fetchAll(() => supabase.from('attendance').select('id, athlete_id, created_at, session:training_sessions(starts_at)')),
    fetchAll(() => supabase.from('member_visits').select('id, member_id, visited_on')),
    fetchAll(() => supabase.from('member_payments').select('id, member_id, paid_on, amount_cents, kind').eq('ledger', 'club').in('kind', TRAINING_KINDS)),
    fetchAll(() => supabase.from('payments').select('id, user_id, created_at, amount_cents, refunded_cents, product:payment_products(kind)').eq('status', 'paid')),
  ])
  const people = {}
  const byProfile = {}
  const person = (key, p) => {
    people[key] = { key, name: [p.first_name, p.last_name].filter(Boolean).join(' ') || t('без имени'), discipline: p.discipline }
  }
  members.forEach((m) => {
    if (m.cashbox_of) return
    person(`m${m.id}`, m)
    if (m.profile_id) byProfile[m.profile_id] = `m${m.id}`
  })
  profiles.forEach((p) => {
    if (!byProfile[p.id]) person((byProfile[p.id] = `p${p.id}`), p)
  })

  const came = att.map((a) => ({ key: byProfile[a.athlete_id], day: localDay(a.session?.starts_at ?? a.created_at) }))
  const seen = new Set(came.map((c) => `${c.key} ${c.day}`))
  visits.forEach((v) => {
    const c = { key: `m${v.member_id}`, day: v.visited_on }
    if (!seen.has(`${c.key} ${c.day}`)) came.push(c) // один день не считаем дважды
  })
  const paid = [
    ...bank.map((p) => ({ key: `m${p.member_id}`, day: p.paid_on, cents: p.amount_cents })),
    ...app
      .filter((p) => p.product?.kind !== 'support')
      .map((p) => ({ key: byProfile[p.user_id], day: localDay(p.created_at), cents: p.amount_cents - (p.refunded_cents ?? 0) })),
  ]
  const known = (x) => people[x.key]
  return { people, came: came.filter(known), paid: paid.filter(known) }
}

export default function PeopleStats() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [picked, setPicked] = useState(null)
  const [group, setGroup] = useState('all')

  useEffect(() => {
    loadEvents().then(setData, (e) => setError(e.message))
  }, [])

  const thisYear = localDay(new Date()).slice(0, 4)
  const years = useMemo(
    () => [...new Set([thisYear, ...(data ? [...data.came, ...data.paid] : []).map((x) => x.day.slice(0, 4))])].sort().reverse(),
    [data, thisYear],
  )
  // Сначала — последний год, где уже есть посещения (1 января новый год ещё пустой).
  const year = picked ?? years.find((y) => data?.came.some((c) => c.day.startsWith(y))) ?? thisYear

  const view = useMemo(() => {
    if (!data) return null
    const rows = {}
    const row = (key) => (rows[key] ??= { ...data.people[key], visits: 0, months: {}, last: '', cents: 0 })
    const inGroup = (key) => group === 'all' || [group, 'both'].includes(data.people[key].discipline)
    const fits = (x) => x.day.startsWith(year) && inGroup(x.key)
    data.came.filter(fits).forEach((c) => {
      const r = row(c.key)
      r.visits += 1
      r.months[c.day.slice(0, 7)] = (r.months[c.day.slice(0, 7)] ?? 0) + 1
      if (c.day > r.last) r.last = c.day
    })
    data.paid.filter(fits).forEach((p) => (row(p.key).cents += p.cents))
    const all = Object.values(rows)
    const came = all.filter((r) => r.visits).sort((x, y) => y.visits - x.visits || x.name.localeCompare(y.name))
    const noMarks = all.filter((r) => !r.visits && r.cents > 0).sort((x, y) => y.cents - x.cents)
    const total = came.reduce((s, r) => s + r.visits, 0)
    const first = data.came.reduce((m, c) => (!m || c.day < m ? c.day : m), '')
    return { came, noMarks, total, first }
  }, [data, year, group])

  if (error) return <p className="rounded-md border border-accent p-3 text-sm text-accent">{error}</p>
  if (!view) return <p className="card text-neutral-400">{t('Считаем…')}</p>

  const chip = (on) => `min-h-10 rounded-md border px-3 py-1.5 text-sm ${on ? 'border-accent bg-accent/10 text-white' : 'border-line text-neutral-400 hover:text-white'}`

  return (
    <section className="card space-y-3">
      <h2 className="text-xl">{t('Кто сколько ходит')}</h2>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('Год')}>
        {years.map((y) => (
          <button key={y} type="button" aria-pressed={year === y} onClick={() => setPicked(y)} className={chip(year === y)}>{y}</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('Направление')}>
        {[['all', t('Все')], ['grappling', 'Grappling'], ['mma', 'MMA / K1']].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={group === id} onClick={() => setGroup(id)} className={chip(group === id)}>{label}</button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          [view.total, t('Посещений')],
          [view.came.length, t('Человек')],
          [view.came.length ? (view.total / view.came.length).toLocaleString(locale(), { maximumFractionDigits: 1 }) : '—', t('В среднем на человека')],
        ].map(([v, l]) => (
          <div key={l} className="rounded-md border border-line px-1 py-2">
            <p className="font-display text-xl">{v}</p>
            <p className="text-[11px] uppercase tracking-wider text-neutral-400">{l}</p>
          </div>
        ))}
      </div>
      {view.first.startsWith(year) && view.first.slice(5) > '01-31' && (
        <p className="text-xs text-neutral-500">
          {t('Посещения отмечаются с {date}. Раньше отметок не было — за те месяцы видны только оплаты.', {
            date: at(view.first).toLocaleDateString(locale(), { day: 'numeric', month: 'long' }),
          })}
        </p>
      )}

      {view.came.length === 0 ? (
        <p className="text-sm text-neutral-400">{t('За {year} посещений пока нет.', { year })}</p>
      ) : (
        <>
          <p className="text-xs text-neutral-500">{t('Нажмите на человека — посещения по месяцам и сколько заплатил за занятия.')}</p>
          <ol className="divide-y divide-line">
            {view.came.map((r, i) => (
              <li key={`${year}${r.key}`}>
                <details>
                  <summary className="cursor-pointer list-none py-2 text-sm">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate"><span className="text-neutral-500">{i + 1}.</span> {r.name}</span>
                      <span className="shrink-0 font-display text-lg">{r.visits}</span>
                    </span>
                    <span className="mt-1 block h-2 rounded-full bg-line">
                      <span className="block h-2 rounded-full bg-neutral-400" style={{ width: `${Math.max(2, (r.visits / view.came[0].visits) * 100)}%` }} />
                    </span>
                  </summary>
                  <div className="space-y-1 pb-3 pl-5 text-xs text-neutral-400">
                    {Object.entries(r.months).sort().map(([m, n]) => (
                      <p key={m} className="flex justify-between gap-3"><span>{monthName(m)}</span><span>{n}</span></p>
                    ))}
                    <p className="flex justify-between gap-3"><span>{t('Был последний раз')}</span><span>{dayText(r.last)}</span></p>
                    <p className="flex justify-between gap-3"><span>{t('Заплатил за занятия в {year}', { year })}</span><span>{formatPrice(r.cents)}</span></p>
                  </div>
                </details>
              </li>
            ))}
          </ol>
        </>
      )}

      {view.noMarks.length > 0 && (
        <details key={year} className="border-t border-line pt-3 text-sm">
          <summary className="cursor-pointer text-neutral-300">{t('Платили, но посещений не отмечено ({n})', { n: view.noMarks.length })}</summary>
          <ul className="mt-2 divide-y divide-line">
            {view.noMarks.map((r) => (
              <li key={r.key} className="flex justify-between gap-3 py-1.5">
                <span className="min-w-0 truncate">{r.name}</span>
                <span className="shrink-0 text-neutral-400">{formatPrice(r.cents)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
