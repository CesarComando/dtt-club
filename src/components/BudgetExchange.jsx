import { useState } from 'react'
import { t, locale } from '../lib/i18n.jsx'
import { formatPrice } from '../lib/payments.js'
import { actualsTSV, readPlan } from '../lib/budgetExchange.js'

export default function BudgetExchange({ year, rows }) {
  const [value, setValue] = useState('')
  const [status, setStatus] = useState('')
  const plan = readPlan(year, value)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(actualsTSV(year, rows))
      setStatus('ok')
    } catch {
      setStatus('error')
    }
  }
  return (
    <details className="card text-sm">
      <summary className="cursor-pointer font-medium">{t('План и факт в Excel')} · {year}</summary>
      <p className="my-2 text-xs text-neutral-300">{t('Вставьте суммы за 12 месяцев в «Факт», B7:E18. Данные в центах, без имён. Пустой месяц означает отсутствие записей.')}</p>
      <button type="button" className="min-h-10 rounded-md border border-line px-3 hover:border-accent" onClick={copy}>
        {t('Копировать факт за год')}
      </button>
      <div role="status" className="my-2 text-xs">
        {status === 'ok' && t('Скопировано. Вставьте в B7 как значения.')}
        {status === 'error' && t('Не удалось скопировать. Проверьте доступ к буферу обмена.')}
      </div>
      <label className="block text-xs text-neutral-300">
        {t('Для сравнения вставьте из «План» B7:D18 за выбранный год. План виден до смены периода или выхода.')}
        <textarea className="input mt-2 w-full" rows={2} value={value} onChange={e => setValue(e.target.value)} autoComplete="off" spellCheck={false} />
      </label>
      {value && !plan && <p role="alert" className="text-accent">{t('Проверьте год и 12 строк. Заполните хотя бы один месяц плана целиком.')}</p>}
      {plan && <div className="space-y-2">
        <p className="text-xs text-neutral-400">{t('Итог месяца в евро. Разница равна факту минус план. Неполные месяцы включают только внесённые операции.')}</p>
        {plan.map(p => {
          const row = rows.find(r => r.key === p.key)
          const planned = p.income - p.expense
          const actual = row ? row.income_bank + row.income_app - row.expenses : null
          return <div key={p.key} className="rounded-md bg-black/30 p-2">
            <strong>{new Date(p.key + '-15T12:00:00').toLocaleDateString(locale(), { month: 'long' })}</strong>
            {[[t('Итог по плану'), planned], [t('Факт'), actual], [t('Разница'), row ? actual - planned : null]].map(([label, amount]) =>
              <div key={label} className="flex flex-wrap justify-between gap-1">
                <span>{label}</span><span className={amount < 0 ? 'text-accent' : ''}>{amount == null ? '—' : formatPrice(amount)}</span>
              </div>)}
          </div>
        })}
      </div>}
    </details>
  )
}
