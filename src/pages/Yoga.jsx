import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CLUB } from '../data/club.js'
import { useAuth } from '../lib/AuthContext.jsx'
import { sessionTime } from '../lib/booking.js'
import { prettyPhone } from '../lib/coach.js'
import { friendlyError, isNetworkError } from '../lib/offline.js'
import { bookYoga, loadYogaSchedule, loadYogaTeam } from '../lib/yoga.js'
import { locale, t } from '../lib/i18n.jsx'
import YogaArt from '../components/YogaArt.jsx'

function BookForm({ session, onDone, onClose }) {
  const { profile } = useAuth()
  const [name, setName] = useState(() => [profile?.first_name, profile?.last_name].filter(Boolean).join(' '))
  const [phone, setPhone] = useState(profile?.phone ?? '')
  const [website, setWebsite] = useState('') // ловушка для ботов
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (!agree) return setError(t('Отметьте согласие на обработку данных'))
    setBusy(true)
    try {
      if (!website) await bookYoga(session, { name, phone })
      onDone()
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-4 rounded-2xl bg-panel p-4">
      <div>
        <label className="label" htmlFor="y-name">{t('Имя')}</label>
        <input id="y-name" className="input" required minLength={2} maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="y-phone">{t('Номер телефона')}</label>
        <input id="y-phone" className="input" required type="tel" autoComplete="tel" placeholder="2X XXX XXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={website} onChange={(e) => setWebsite(e.target.value)} />
      <label className="flex items-start gap-3 text-sm text-neutral-400">
        <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-accent" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span>
          {t('Согласен(на), чтобы имя и телефон видели тренер по йоге и руководитель клуба — для записи и связи (до 180 дней).')}{' '}
          <Link to="/privacy" className="text-accent underline">{t('Политика конфиденциальности')}</Link>
        </span>
      </label>
      {error && <p role="alert" className="text-sm font-semibold text-accent">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="btn-primary flex-1 disabled:opacity-60">{busy ? t('Записываем…') : t('Записаться')}</button>
        <button type="button" onClick={onClose} className="btn-outline">{t('Закрыть')}</button>
      </div>
    </form>
  )
}

const datePart = (date, opts) => new Date(`${date}T12:00:00Z`).toLocaleDateString(locale(), { ...opts, timeZone: 'UTC' })

// Раздел «Йога» — открыт всем, запись без регистрации.
export default function Yoga() {
  const [list, setList] = useState(null)
  const [team, setTeam] = useState([])
  const [open, setOpen] = useState(null) // ключ занятия с открытой формой
  const [booked, setBooked] = useState([])
  const [error, setError] = useState('')
  const key = (s) => `${s.class_id}|${s.class_date}`

  const load = useCallback(async () => {
    try {
      setError('')
      const [s, tm] = await Promise.all([loadYogaSchedule(), loadYogaTeam()])
      setList(s)
      setTeam(tm)
    } catch (e) {
      setList((old) => old ?? [])
      // Раздел в базе ещё не включён — просто «скоро»; нет сети — говорим честно.
      if (isNetworkError(e)) setError(friendlyError(e))
    }
  }, [])
  useEffect(() => {
    load()
  }, [load])

  return (
    <div className="mx-auto max-w-2xl space-y-10">
      <header>
        <YogaArt breathe className="-mx-4 -mt-6 h-56 w-[calc(100%+2rem)] sm:mx-0 sm:h-72 sm:w-full" />
        <div className="pt-2 text-center">
          <h1 className="text-6xl">{t('Йога')}</h1>
          <p className="mx-auto mt-3 max-w-xs text-lg text-neutral-300">{t('Время для себя: дыхание, мягкое движение, спокойствие.')}</p>
          <p className="mt-3 text-sm text-neutral-400">{CLUB.address}</p>
        </div>
      </header>

      <section className="space-y-5">
        <h2 className="text-3xl">{t('Ближайшие занятия')}</h2>
        {error && (
          <p className="card text-sm">
            {error}{' '}
            <button type="button" onClick={load} className="text-accent underline">{t('Обновить')}</button>
          </p>
        )}
        {!list && <p className="text-neutral-400">{t('Загружаем…')}</p>}
        {list?.length === 0 && !error && <p className="card text-neutral-300">{t('Расписание скоро появится.')}</p>}
        {list?.map((s) => {
          const k = key(s)
          const left = s.capacity - s.taken
          const mine = booked.includes(k)
          return (
            <article key={k} className={`grid grid-cols-[3.75rem_1fr] gap-x-4 border-t border-line pt-5 ${s.cancelled ? 'opacity-75' : ''}`}>
              <p className="text-center leading-tight text-accent">
                <span className="block text-4xl font-light">{datePart(s.class_date, { day: 'numeric' }).replace(/\D/g, '')}</span>
                <span className="block text-sm">{datePart(s.class_date, { month: 'short' })}</span>
              </p>
              <div className="min-w-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-neutral-300">{datePart(s.class_date, { weekday: 'long' })}, {sessionTime(s)}</p>
                  <h3 className="mt-0.5 break-words text-xl">{s.title}</h3>
                  <p className="mt-0.5 text-sm text-neutral-400">{[s.trainer_name, s.price_note].filter(Boolean).join(', ')}</p>
                </div>
                {!s.cancelled && !mine && open !== k && (
                  left > 0 ? (
                    <button type="button" onClick={() => setOpen(k)} className="btn-primary shrink-0">{t('Записаться')}</button>
                  ) : (
                    <span className="shrink-0 py-2 text-sm text-neutral-400">{t('Мест нет')}</span>
                  )
                )}
              </div>
              {s.description && <p className="mt-2 text-sm text-neutral-300">{s.description}</p>}
              {s.cancelled ? (
                <p className="mt-2 text-sm font-semibold">{t('Занятие отменено')}</p>
              ) : mine ? (
                <p role="status" className="mt-3 rounded-xl bg-panel px-4 py-3 text-sm font-semibold">
                  {t('Вы записаны. Ждём вас! Если планы изменятся — позвоните или напишите тренеру.')}
                </p>
              ) : (
                left > 0 && <p className="mt-2 text-sm text-neutral-400">{t('Свободно мест: {n}', { n: left })}</p>
              )}
              {open === k && (
                <BookForm
                  session={s}
                  onClose={() => setOpen(null)}
                  onDone={() => {
                    setBooked((b) => [...b, k])
                    setOpen(null)
                    load()
                  }}
                />
              )}
              </div>
            </article>
          )
        })}
      </section>

      {team.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-2xl">{t('Кто ведёт')}</h2>
          {team.map((p, i) => (
            <div key={i} className="card">
              <h3 className="text-xl">{p.display_name}</h3>
              {p.bio && <p className="mt-2 whitespace-pre-line text-neutral-300">{p.bio}</p>}
              {p.contact_phone && (
                <p className="mt-3">
                  <a href={`tel:+${p.contact_phone}`} className="text-accent underline">{prettyPhone(p.contact_phone)}</a>
                </p>
              )}
            </div>
          ))}
        </section>
      )}

      <section className="card">
        <h2 className="text-xl">{t('Перед первым занятием')}</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-neutral-300">
          <li>{t('Наденьте удобную одежду, занимаемся без обуви.')}</li>
          <li>{t('Возьмите воду и, если есть, свой коврик.')}</li>
          <li>{t('Если есть травма, беременность или болезнь — сначала спросите врача и предупредите тренера лично.')}</li>
        </ul>
      </section>

      <p className="text-center text-sm">
        <Link to="/yoga/trainer" className="inline-block py-3 text-neutral-400 underline">{t('Вход для тренера по йоге')}</Link>
      </p>
    </div>
  )
}
