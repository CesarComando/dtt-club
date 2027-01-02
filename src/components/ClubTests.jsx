import { useCallback, useEffect, useMemo, useState } from 'react'
import { t } from '../lib/i18n.jsx'
import {
  EXERCISES, loadPeople, loadSparring, loadTests, localDay, monthTitle, parse, saveSparring, saveTest, show,
  sparringTotals, tableMissing, thisMonth,
} from '../lib/clubTests.js'

// Тренерская → «Статистика» (слой 60): тест раз в месяц и спарринги. Помощник тренера видит только свою группу (слой 61).
export default function ClubTests() {
  const [view, setView] = useState('test')
  const [people, setPeople] = useState(null)
  const [tests, setTests] = useState([])
  const [spar, setSpar] = useState([])
  const [error, setError] = useState('')
  const [hidden, setHidden] = useState(false) // таблиц ещё нет — блок не показываем

  const reload = useCallback(async () => {
    const [x, s] = await Promise.all([loadTests(), loadSparring()])
    setTests(x)
    setSpar(s)
  }, [])

  useEffect(() => {
    Promise.all([loadPeople(localDay()), reload()])
      .then(([p]) => setPeople(p))
      .catch((e) => (tableMissing(e) ? setHidden(true) : setError(e.message)))
  }, [reload])

  if (hidden) return null
  if (error) return <p className="rounded-md border border-accent p-3 text-sm text-accent">{error}</p>
  if (!people) return <p className="card text-neutral-400">{t('Загружаем…')}</p>

  return (
    <section className="card space-y-4">
      <div className="grid grid-cols-2 gap-2" role="tablist" aria-label={t('Тест или спарринги')}>
        {[['test', t('Тест месяца')], ['sparring', t('Спарринги')]].map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={view === id}
            onClick={() => setView(id)}
            className={`min-h-10 rounded-md border px-2 py-2 font-display text-sm uppercase tracking-wider ${view === id ? 'border-accent bg-accent/10 text-white' : 'border-line text-neutral-400 hover:text-white'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {/* Обе части остаются на странице: переключение не теряет несохранённое */}
      <div hidden={view !== 'test'}><MonthTest people={people} tests={tests} reload={reload} /></div>
      <div hidden={view !== 'sparring'}><Sparring people={people} rows={spar} reload={reload} /></div>
    </section>
  )
}

const lastMonths = (n) => {
  const [y, m] = thisMonth().split('-').map(Number)
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(y, m - 1 - i, 1)).toISOString().slice(0, 10))
}
const matches = (p, q) => p.name.toLowerCase().includes(q.trim().toLowerCase())

function MonthTest({ people, tests, reload }) {
  const [month, setMonth] = useState(thisMonth())
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(null)
  const done = useMemo(() => new Map(tests.filter((r) => r.month === month).map((r) => [r.member_id, r])), [tests, month])

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <label htmlFor="test-month" className="text-sm text-neutral-400">{t('Месяц')}</label>
        <select id="test-month" value={month} onChange={(e) => { setMonth(e.target.value); setOpen(null) }} className="input w-auto">
          {lastMonths(12).map((m) => <option key={m} value={m}>{monthTitle(m)}</option>)}
        </select>
      </div>
      <p className="text-xs text-neutral-500">{t('Нажмите на человека и впишите результаты. Что не делал — оставьте пустым.')} {t('Записано: {n}', { n: done.size })}</p>
      <input type="search" aria-label={t('Поиск…')} placeholder={t('Поиск…')} value={query} onChange={(e) => setQuery(e.target.value)} className="input" />
      <ul className="divide-y divide-line">
        {people.filter((p) => matches(p, query)).map((p) => (
          <li key={p.id}>
            <button type="button" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)} className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left text-sm hover:text-accent">
              <span className="min-w-0 truncate">{p.name}</span>
              <span className={`shrink-0 text-xs ${done.has(p.id) ? 'text-emerald-400' : 'text-neutral-500'}`}>{done.has(p.id) ? t('✓ записано') : t('вписать')}</span>
            </button>
            {open === p.id && (
              <TestForm
                key={`${p.id}${month}`}
                memberId={p.id}
                month={month}
                row={done.get(p.id)}
                prev={tests.filter((r) => r.member_id === p.id && r.month < month).sort((a, b) => (a.month < b.month ? 1 : -1))[0]}
                onSaved={async () => { await reload(); setOpen(null) }}
              />
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function TestForm({ memberId, month, row, prev, onSaved }) {
  const [form, setForm] = useState(() => Object.fromEntries(EXERCISES.map((x) => [x.key, row?.[x.key] == null ? '' : show(x, row[x.key])])))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = async (e) => {
    e.preventDefault()
    const values = Object.fromEntries(EXERCISES.map((x) => [x.key, parse(x, form[x.key])]))
    const bad = EXERCISES.find((x) => Number.isNaN(values[x.key]))
    if (bad) return setError(t('Проверьте поле «{name}»', { name: bad.label }))
    setBusy(true)
    setError('')
    try {
      await saveTest(memberId, month, values)
      await onSaved()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="space-y-2 pb-4">
      {EXERCISES.map((x) => (
        <label key={x.key} className="flex items-center justify-between gap-3 text-sm">
          <span className="min-w-0">
            {x.label}
            {prev?.[x.key] != null && <span className="block text-xs text-neutral-500">{t('было {v} · {month}', { v: show(x, prev[x.key]), month: monthTitle(prev.month) })}</span>}
          </span>
          <input inputMode={x.time ? 'text' : 'numeric'} placeholder={x.run ? '15:30' : x.time ? '1:30' : '0'} value={form[x.key]} onChange={(e) => setForm({ ...form, [x.key]: e.target.value })} className="input !w-24 shrink-0 !py-2 text-center" />
        </label>
      ))}
      {error && <p className="text-sm text-accent">{error}</p>}
      <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">{busy ? t('Сохраняем…') : t('Сохранить')}</button>
    </form>
  )
}

function Sparring({ people, rows, reload }) {
  const [day, setDay] = useState(localDay())
  const [came, setCame] = useState(new Set())
  const [edit, setEdit] = useState({}) // несохранённые: { member_id: число }
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    setCame(new Set())
    loadPeople(day).then((list) => live && setCame(new Set(list.filter((p) => p.came).map((p) => p.id)))).catch((e) => live && setError(e.message))
    return () => { live = false }
  }, [day])

  const saved = useMemo(() => Object.fromEntries(rows.filter((r) => r.day === day).map((r) => [r.member_id, r.amount])), [rows, day])
  const value = (id) => edit[id] ?? saved[id] ?? 0
  const changed = Object.fromEntries(Object.entries(edit).filter(([id, n]) => n !== (saved[id] ?? 0)))
  const dirty = Object.keys(changed).length > 0
  const set = (id, n) => {
    setMsg('')
    setEdit({ ...edit, [id]: Math.max(0, Math.min(100, n)) })
  }
  const pickDay = (d) => {
    if (!d || (dirty && !window.confirm(t('Спарринги за этот день не сохранены. Перейти без сохранения?')))) return
    setEdit({})
    setMsg('')
    setError('')
    setDay(d)
  }
  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await saveSparring(day, changed)
      await reload()
      setEdit({})
      setMsg(t('Сохранено'))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  // Кто был в этот день — сверху; остальные — по поиску или ниже
  const list = people.filter((p) => matches(p, query))
  const here = list.filter((p) => came.has(p.id) || saved[p.id])
  const rest = list.filter((p) => !here.includes(p))
  const totals = useMemo(
    () => people
      .map((p) => ({ ...p, ...sparringTotals(rows.filter((r) => r.member_id === p.id), day) }))
      .filter((p) => p.all)
      .sort((a, b) => b.year - a.year || b.all - a.all || a.name.localeCompare(b.name)),
    [people, rows, day],
  )

  const Row = (p) => (
    <li key={p.id} className="flex items-center justify-between gap-3 py-1.5 text-sm">
      <span className="min-w-0 truncate">{p.name}</span>
      <span className="flex shrink-0 items-center gap-1">
        <button type="button" disabled={busy || !value(p.id)} onClick={() => set(p.id, value(p.id) - 1)} aria-label={t('{name}: меньше', { name: p.name })} className="h-10 w-10 rounded-md border border-line text-lg hover:border-white disabled:opacity-30">−</button>
        <span className={`w-9 text-center font-display text-lg tabular-nums ${p.id in changed ? 'text-accent' : ''}`}>{value(p.id)}</span>
        <button type="button" disabled={busy} onClick={() => set(p.id, value(p.id) + 1)} aria-label={t('{name}: больше', { name: p.name })} className="h-10 w-10 rounded-md border border-line text-lg hover:border-white disabled:opacity-30">+</button>
      </span>
    </li>
  )

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <label htmlFor="spar-day" className="text-sm text-neutral-400">{t('Дата')}</label>
        <input id="spar-day" type="date" max={localDay()} value={day} onChange={(e) => pickDay(e.target.value)} className="input w-auto" />
      </div>
      <p className="text-xs text-neutral-500">{t('Сколько спаррингов провёл каждый за этот день. Сначала — кто отмечен в зале.')}</p>
      <input type="search" aria-label={t('Поиск…')} placeholder={t('Поиск…')} value={query} onChange={(e) => setQuery(e.target.value)} className="input" />
      {here.length > 0 ? <ul className="divide-y divide-line">{here.map(Row)}</ul> : !query && <p className="text-sm text-neutral-400">{t('В этот день никто не отмечен.')}</p>}
      {rest.length > 0 && (
        <details open={Boolean(query) || undefined} className="text-sm">
          <summary className="cursor-pointer text-neutral-300">{t('Остальные ({n})', { n: rest.length })}</summary>
          <ul className="mt-2 divide-y divide-line">{rest.map(Row)}</ul>
        </details>
      )}
      {error && <p className="text-sm text-accent">{error}</p>}
      {msg && !dirty && <p role="status" className="text-sm text-emerald-400">{msg}</p>}
      <button type="button" onClick={save} disabled={busy || !dirty} className="btn-primary w-full disabled:opacity-60">{busy ? t('Сохраняем…') : t('Сохранить')}</button>

      {totals.length > 0 && (
        <div className="border-t border-line pt-3">
          <h3 className="text-lg">{t('Итого спаррингов')}</h3>
          <table className="w-full table-fixed text-right text-sm tabular-nums">
            <thead className="text-[11px] uppercase tracking-wider text-neutral-400">
              <tr>
                <th className="w-1/2 py-1 text-left font-normal">{t('Имя')}</th>
                <th className="font-normal">{t('Месяц')}</th>
                <th className="font-normal">{day.slice(0, 4)}</th>
                <th className="font-normal">{t('Всего')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {totals.map((p) => (
                <tr key={p.id}><td className="truncate py-1.5 text-left">{p.name}</td><td>{p.month}</td><td>{p.year}</td><td>{p.all}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
