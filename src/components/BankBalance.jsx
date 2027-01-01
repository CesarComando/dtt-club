import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient.js'
import { formatPrice } from '../lib/payments.js'
import { t, locale } from '../lib/i18n.jsx'

// «На счёте» (слой 59): остаток вписывает главный тренер. Это снимок на дату — в доходы и расходы не входит.
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Riga' })
const dayText = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' }).replace(' г.', '')
const tableMissing = (e) => /club_balances|42P01|PGRST205/.test(`${e?.code} ${e?.message}`)

export default function BankBalance() {
  const [rows, setRows] = useState(null)
  const [hidden, setHidden] = useState(false) // таблицы ещё нет — блок не показываем
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const { data, error: e } = await supabase
      .from('club_balances').select('noted_on, amount_cents').order('noted_on', { ascending: false }).limit(6)
    if (!e) setRows(data)
    else if (tableMissing(e)) setHidden(true)
    else setError(e.message)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const save = async (ev) => {
    ev.preventDefault()
    const text = amount.replace(/[\s€]/g, '').replace(',', '.')
    const cents = Math.round(Number(text) * 100)
    if (!text || !Number.isFinite(cents)) return setError(t('Введите сумму'))
    setBusy(true)
    setError('')
    const { error: e } = await supabase
      .from('club_balances').upsert({ noted_on: today(), amount_cents: cents, updated_at: new Date().toISOString() })
    setBusy(false)
    if (e) return setError(e.message)
    setAmount('')
    load()
  }

  if (hidden || (!rows && !error)) return null
  const [last, ...older] = rows ?? []

  return (
    <section className="card space-y-3">
      <div>
        <h2 className="text-xl">{t('На счёте')}</h2>
        {last ? (
          <>
            <p className="font-display text-3xl">{formatPrice(last.amount_cents)}</p>
            <p className="text-xs text-neutral-500">{t('на {date}', { date: dayText(last.noted_on) })}</p>
          </>
        ) : (
          <p className="text-sm text-neutral-400">{t('Впишите, сколько сейчас на счёте.')}</p>
        )}
      </div>
      {older.length > 0 && (
        <ul className="divide-y divide-line border-t border-line text-sm">
          {older.map((r) => (
            <li key={r.noted_on} className="flex justify-between gap-3 py-1.5">
              <span className="text-neutral-400">{dayText(r.noted_on)}</span>
              <span className="font-display">{formatPrice(r.amount_cents)}</span>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={save} className="flex gap-2">
        <input aria-label={t('Сколько на счёте сейчас, €')} placeholder={t('Сколько на счёте сейчас, €')} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="input min-w-0 flex-1" />
        <button type="submit" disabled={busy} className="btn-primary shrink-0 disabled:opacity-60">{busy ? t('Сохраняем…') : t('Сохранить')}</button>
      </form>
      {error && <p className="text-sm text-accent">{error}</p>}
    </section>
  )
}
