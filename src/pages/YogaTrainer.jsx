import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../lib/AuthContext.jsx'
import { prettyPhone, waLink } from '../lib/coach.js'
import { friendlyError } from '../lib/offline.js'
import { WEEK_DAYS } from '../data/club.js'
import {
  addVisitor, byDates, cancelDate, createYogaTrainer, hm, loadClients, loadHall, loadVisits, loadYogaCabinet, removeBooking,
  removeClass, removeClient, restoreDate, saveClass, saveClient, saveYogaProfile, setAttended, setTrainerActive, setYogaPin, signInWithPin, today,
} from '../lib/yoga.js'
import { locale, t } from '../lib/i18n.jsx'
import PasswordInput from '../components/PasswordInput.jsx'

// Отдельный вход и кабинет тренера по йоге. Пускаем role = 'yoga' и главного тренера.
// Настоящая защита — в базе (слой 55): чужие строки она не отдаёт, что бы ни показывал экран.
export default function YogaTrainer() {
  const { user, profile, loading } = useAuth()
  // Ошибка живёт здесь: пока грузится профиль, форма входа исчезает и своё состояние теряет.
  const [error, setError] = useState('')
  if (loading || (user && !profile)) {
    return (
      <div className="py-16 text-center">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-line border-t-accent" />
      </div>
    )
  }
  if (user && ['yoga', 'admin'].includes(profile.role)) return <Cabinet key={user.id} me={profile} />
  return <LoginForm error={error} setError={setError} />
}

// Поле пин-кода: 6 цифр, цифровая клавиатура, «глаз».
function PinInput({ id, value, onChange, ...props }) {
  return (
    <PasswordInput id={id} required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} title={t('6 цифр')} value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))} {...props} />
  )
}

function LoginForm({ error, setError }) {
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await signInWithPin(pin)
    } catch (err) {
      setPin('')
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="text-3xl">{t('Кабинет тренера по йоге')}</h1>
      <p className="mt-2 text-sm text-neutral-400">{t('Введите пин-код. Его даёт руководитель клуба, потом код можно сменить в кабинете.')}</p>
      <form className="card mt-6 space-y-4" onSubmit={submit}>
        <div>
          <label className="label" htmlFor="yt-pin">{t('Пин-код')}</label>
          <PinInput id="yt-pin" autoFocus autoComplete="current-password" className="input text-center text-2xl tracking-[0.4em]" value={pin} onChange={setPin} />
        </div>
        {error && <p role="alert" className="text-sm font-semibold text-accent">{error}</p>}
        <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">{busy ? t('Входим…') : t('Войти')}</button>
      </form>
      <p className="mt-4 flex flex-col items-center text-sm">
        <Link to="/yoga" className="py-3 text-neutral-400 underline">{t('К расписанию йоги')}</Link>
        <Link to="/login?next=/yoga/trainer" className="py-3 text-neutral-400 underline">{t('Я главный тренер — войти по телефону')}</Link>
      </p>
    </div>
  )
}

const dayText = (date) => {
  const s = new Date(`${date}T12:00:00Z`).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function Cabinet({ me }) {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const admin = me.role === 'admin'
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [cabinet, hall, clients] = await Promise.all([loadYogaCabinet(), loadHall().catch(() => null), loadClients().catch(() => null)])
      setData({ ...cabinet, hall, clients })
    } catch (e) {
      setError(friendlyError(e))
    }
  }, [])
  useEffect(() => {
    load()
  }, [load])

  // Любое действие: выполнить → перечитать с сервера. Возвращает true, если получилось.
  const run = async (fn) => {
    setError('')
    setBusy(true)
    try {
      await fn()
      await load()
      return true
    } catch (e) {
      setError(friendlyError(e))
      return false
    } finally {
      setBusy(false)
    }
  }

  const dates = useMemo(() => (data ? byDates(data) : null), [data])
  const mine = data?.trainers.find((x) => x.profile_id === me.id)
  const active = data?.trainers.filter((x) => x.active) ?? []
  const came = data?.bookings.filter((b) => b.attended).length ?? 0
  const closed = data && !admin && !mine?.active

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-neutral-400">{mine?.display_name ?? `${me.first_name} ${me.last_name}`}</p>
          <h1 className="text-3xl">{t('Кабинет йоги')}</h1>
        </div>
        {!admin && (
          <button type="button" className="btn-outline" onClick={async () => { await signOut(); navigate('/yoga') }}>{t('Выйти')}</button>
        )}
      </header>

      {error && <p role="alert" className="sticky top-2 z-30 rounded-2xl border border-accent bg-panel p-4 text-sm font-semibold text-accent md:top-20">{error}</p>}
      {!data && !error && <p className="text-neutral-400">{t('Загружаем…')}</p>}
      {closed && <p className="card">{t('Доступ закрыт. Свяжитесь с руководителем клуба.')}</p>}

      {data && !closed && (
        <>
          {admin && <Trainers list={data.trainers} run={run} busy={busy} />}

          <section className="space-y-3">
            <h2 className="text-2xl">{t('Ближайшие занятия')}</h2>
            {dates.upcoming.length === 0 && <p className="card text-neutral-300">{t('Пока пусто. Добавьте занятие ниже — оно сразу появится в расписании для гостей.')}</p>}
            {dates.upcoming.map((x) => <DateCard key={`${x.cls.id}|${x.date}`} x={x} clients={data.clients} run={run} busy={busy} />)}
          </section>

          {data.clients && <Clients list={data.clients} classes={data.classes} trainers={active} me={me} admin={admin} run={run} busy={busy} />}

          {data.hall && <Hall items={data.hall} />}

          <Classes classes={data.classes.filter((c) => c.active)} trainers={active} me={me} admin={admin} run={run} busy={busy} />

          {dates.past.length > 0 && (
            <details className="space-y-3">
              <summary className="cursor-pointer py-3 font-semibold">{t('Прошедшие за 30 дней · пришли: {n}', { n: came })}</summary>
              <div className="space-y-3">
                {dates.past.map((x) => <DateCard key={`${x.cls.id}|${x.date}`} x={x} clients={data.clients} run={run} busy={busy} />)}
              </div>
            </details>
          )}

          {mine && <About key={mine.profile_id} me={mine} run={run} busy={busy} />}
          {!admin && <Pin me={me} run={run} busy={busy} />}
        </>
      )}
    </div>
  )
}

// Одна дата: кто записан, отметка «пришёл», отмена даты.
function DateCard({ x, clients, run, busy }) {
  const { cls, date, people, cancelled } = x
  const started = date <= today()
  const time = `${hm(cls.start_time)}–${hm(cls.end_time)}`
  const hello = (p) =>
    cancelled
      ? t('Здравствуйте, {name}! Занятие йогой {date} в {time} отменено.', { name: p.name, date: dayText(date), time: hm(cls.start_time) })
      : t('Здравствуйте, {name}! Вы записаны на йогу: {date}, {time}.', { name: p.name, date: dayText(date), time: hm(cls.start_time) })

  const cancel = () => {
    const q = people.length
      ? t('Отменить занятие? Записано людей: {n}. Предупредите их — приложение само им не напишет.', { n: people.length })
      : t('Отменить занятие в этот день?')
    if (window.confirm(q)) run(() => cancelDate(cls.id, date))
  }

  return (
    <article className="card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-accent">{dayText(date)} · {time}</p>
          <h3 className="mt-1 break-words text-lg">{cls.title}</h3>
        </div>
        <p className="text-sm text-neutral-400">{cancelled ? t('Отменено') : t('{n} из {k}', { n: people.length, k: cls.capacity })}</p>
      </div>
      {people.length > 0 && (
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {people.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <div className="min-w-0 flex-[1_1_9rem]">
                <p className="break-words font-semibold">{p.name}</p>
                {p.phone && <a href={`tel:+${p.phone}`} className="text-sm text-neutral-400 underline">{prettyPhone(p.phone)}</a>}
              </div>
              {p.phone && <a href={waLink(p.phone, hello(p))} target="_blank" rel="noopener" className="py-2 text-sm text-accent underline">WhatsApp</a>}
              {/* Отметка — в день занятия и позже */}
              {started && !cancelled && (
                <button type="button" disabled={busy} aria-pressed={p.attended} onClick={() => run(() => setAttended(p.id, !p.attended))}
                  className={`min-h-11 rounded-full border px-4 text-sm ${p.attended ? 'border-accent bg-accent' : 'border-line text-neutral-300'}`}>
                  {p.attended ? t('✓ Отмечено') : t('Отметить')}
                </button>
              )}
              <button type="button" disabled={busy} aria-label={t('Убрать запись: {name}', { name: p.name })}
                onClick={() => window.confirm(t('Убрать запись: {name}?', { name: p.name })) && run(() => removeBooking(p.id))}
                className="h-11 w-8 text-xl text-neutral-500">×</button>
            </li>
          ))}
        </ul>
      )}
      {clients && !cancelled && <AddVisitor x={x} clients={clients.filter((c) => c.trainer_id === cls.trainer_id)} run={run} busy={busy} />}
      {date >= today() && (
        <button type="button" disabled={busy} onClick={cancelled ? () => run(() => restoreDate(cls.id, date)) : cancel} className="mt-2 py-2 text-sm text-neutral-400 underline">
          {cancelled ? t('Вернуть занятие') : t('Отменить эту дату')}
        </button>
      )}
    </article>
  )
}

// Записать на дату своего ученика или нового человека: новый сразу получает карточку.
function AddVisitor({ x, clients, run, busy }) {
  const [form, setForm] = useState(null) // { client, name, phone }; client: id или 'new'
  const id = `yv-${x.cls.id}-${x.date}`
  if (!form) {
    return (
      <button type="button" className="mr-5 mt-2 py-2 text-sm text-accent underline"
        onClick={() => setForm({ client: clients.length ? '' : 'new', name: '', phone: '' })}>{t('Записать ученика')}</button>
    )
  }
  const submit = async (e) => {
    e.preventDefault()
    const ok = await run(async () => {
      let clientId = form.client
      if (clientId === 'new') {
        clientId = (await saveClient({ name: form.name, phone: form.phone, note: '', trainer_id: x.cls.trainer_id })).id
        // Карточка уже есть: если запись не пройдёт, повтор не должен завести вторую
        setForm((f) => ({ ...f, client: clientId }))
      }
      await addVisitor(x.cls.id, x.date, Number(clientId))
    })
    if (ok) setForm(null)
  }
  return (
    <form onSubmit={submit} className="mt-4 space-y-3">
      <div>
        <label className="label" htmlFor={id}>{t('Кого записать')}</label>
        <select id={id} className="input" required value={form.client} onChange={(e) => setForm((f) => ({ ...f, client: e.target.value }))}>
          <option value="" disabled>{t('Выберите')}</option>
          <option value="new">{t('Новый ученик')}</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      {form.client === 'new' && <PersonFields id={id} form={form} setForm={setForm} />}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="btn-primary flex-1 disabled:opacity-60">{t('Записать')}</button>
        <button type="button" onClick={() => setForm(null)} className="btn-outline">{t('Отмена')}</button>
      </div>
    </form>
  )
}

function PersonFields({ id, form, setForm }) {
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  return (
    <>
      <div>
        <label className="label" htmlFor={`${id}-name`}>{t('Имя')}</label>
        <input id={`${id}-name`} autoFocus className="input" required minLength={2} maxLength={80} value={form.name} onChange={set('name')} />
      </div>
      <div>
        <label className="label" htmlFor={`${id}-phone`}>{t('Телефон (необязательно)')}</label>
        <input id={`${id}-phone`} type="tel" className="input" value={form.phone} onChange={set('phone')} />
      </div>
    </>
  )
}

const shortDate = (date) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

// Ученики: список, внутри — карточка с посещениями.
function Clients({ list, classes, trainers, me, admin, run, busy }) {
  const [form, setForm] = useState(null)
  const [open, setOpen] = useState(null)
  const [q, setQ] = useState('')
  const digits = q.replace(/\D/g, '')
  const found = list.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()) || (digits && c.phone?.includes(digits)))
  const submit = async (e) => {
    e.preventDefault()
    if (await run(() => saveClient(form))) setForm(null)
  }

  return (
    <section className="space-y-3">
      <h2 className="text-2xl">{t('Ученики')}</h2>
      {list.length === 0 && <p className="card text-neutral-300">{t('Добавьте ученика сами или отметьте на занятии того, кто записался, — карточка появится сама.')}</p>}
      {list.length > 5 && (
        <input type="search" className="input" aria-label={t('Поиск по имени или телефону…')} placeholder={t('Поиск по имени или телефону…')} value={q} onChange={(e) => setQ(e.target.value)} />
      )}
      {list.length > 0 && (
        <ul className="divide-y divide-line border-y border-line">
          {found.map((c) => (
            <li key={c.id}>
              <button type="button" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}
                className="flex min-h-14 w-full items-center justify-between gap-3 py-2 text-left">
                <span className="min-w-0 break-words font-semibold">{c.name}</span>
                <span className="shrink-0 text-right text-sm text-neutral-400">
                  {t('посещений: {n}', { n: c.visits })}
                  {c.last_visit && <span className="block">{shortDate(c.last_visit)}</span>}
                </span>
              </button>
              {open === c.id && (
                <ClientCard key={`${c.visits}|${c.last_visit}`} c={c} classes={classes} busy={busy}
                  onEdit={() => setForm({ id: c.id, name: c.name, phone: c.phone ? prettyPhone(c.phone) : '', note: c.note ?? '' })}
                  onRemove={() => window.confirm(t('Удалить карточку: {name}? Удалятся и все посещения.', { name: c.name })) && run(() => removeClient(c.id))} />
              )}
            </li>
          ))}
          {found.length === 0 && <li className="py-3 text-sm text-neutral-400">{t('Никого не нашли')}</li>}
        </ul>
      )}

      {!form && trainers.length > 0 && (
        <button type="button" onClick={() => setForm({ name: '', phone: '', note: '', trainer_id: admin ? trainers[0].profile_id : me.id })} className="btn-outline w-full">{t('Добавить ученика')}</button>
      )}
      {form && (
        <form key={form.id ?? 'new'} onSubmit={submit} className="card space-y-4">
          <h3 className="text-xl">{form.id ? t('Изменить карточку') : t('Новый ученик')}</h3>
          {admin && !form.id && trainers.length > 1 && (
            <div>
              <label className="label" htmlFor="yk-tr">{t('Тренер')}</label>
              <select id="yk-tr" className="input" value={form.trainer_id} onChange={(e) => setForm((f) => ({ ...f, trainer_id: e.target.value }))}>
                {trainers.map((x) => <option key={x.profile_id} value={x.profile_id}>{x.display_name}</option>)}
              </select>
            </div>
          )}
          <PersonFields id="yk" form={form} setForm={setForm} />
          <div>
            <label className="label" htmlFor="yk-note">{t('Заметка')}</label>
            <textarea id="yk-note" className="input" rows={3} maxLength={1000} value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} placeholder={t('опыт, цель, пожелания')} />
            <p className="mt-1 text-sm text-neutral-400">{t('Добавляйте человека с его согласия. Диагнозы не записывайте.')}</p>
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="btn-primary flex-1 disabled:opacity-60">{t('Сохранить')}</button>
            <button type="button" onClick={() => setForm(null)} className="btn-outline">{t('Отмена')}</button>
          </div>
        </form>
      )}
    </section>
  )
}

function ClientCard({ c, classes, busy, onEdit, onRemove }) {
  const [visits, setVisits] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    loadVisits(c.id).then((v) => alive && setVisits(v)).catch((e) => alive && setError(friendlyError(e)))
    return () => { alive = false }
  }, [c.id])

  return (
    <div className="card mb-3 space-y-3">
      {c.phone && (
        <p className="flex flex-wrap gap-x-5">
          <a href={`tel:+${c.phone}`} className="py-2 underline">{prettyPhone(c.phone)}</a>
          <a href={waLink(c.phone, '')} target="_blank" rel="noopener" className="py-2 text-accent underline">WhatsApp</a>
        </p>
      )}
      {c.note && <p className="whitespace-pre-line break-words text-neutral-300">{c.note}</p>}
      <div>
        <h3 className="text-lg">{t('Посещения')}</h3>
        {error && <p role="alert" className="text-sm font-semibold text-accent">{error}</p>}
        {!visits && !error && <p className="text-sm text-neutral-400">{t('Загружаем…')}</p>}
        {visits?.length === 0 && <p className="text-sm text-neutral-400">{t('Пока нет. Запишите ученика в карточке занятия выше.')}</p>}
        {visits?.length > 0 && (
          <ul className="mt-1 space-y-1 text-sm">
            {visits.map((v) => (
              <li key={v.id} className="flex gap-3">
                <span className="w-28 shrink-0 tabular-nums">{shortDate(v.class_date)}</span>
                <span className="min-w-0 flex-1 break-words">{classes.find((x) => x.id === v.class_id)?.title}</span>
                <span className={v.attended ? 'font-semibold text-accent' : 'text-neutral-400'}>
                  {v.attended ? t('был(а)') : v.class_date >= today() ? t('записан(а)') : t('не отмечено')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="flex gap-5 text-sm">
        <button type="button" className="py-2 text-accent underline" onClick={onEdit}>{t('Изменить')}</button>
        <button type="button" disabled={busy} className="py-2 text-neutral-400 underline" onClick={onRemove}>{t('Удалить карточку')}</button>
      </p>
    </div>
  )
}

const NEW = { id: null, title: '', description: '', weekday: 1, start_time: '10:00', end_time: '11:00', capacity: 10, price_note: '' }

function Classes({ classes, trainers, me, admin, run, busy }) {
  const [form, setForm] = useState(null)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const start = () => setForm({ ...NEW, trainer_id: admin ? trainers[0]?.profile_id : me.id })
  const edit = (c) => setForm({ ...c, start_time: hm(c.start_time), end_time: hm(c.end_time), description: c.description ?? '', price_note: c.price_note ?? '' })
  const submit = async (e) => {
    e.preventDefault()
    if (await run(() => saveClass(form))) setForm(null)
  }

  return (
    <section className="space-y-3">
      <h2 className="text-2xl">{t('Расписание по неделям')}</h2>
      {classes.map((c) => (
        <div key={c.id} className="card flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="break-words text-lg">{c.title}</h3>
            <p className="text-sm text-neutral-400">
              {WEEK_DAYS[c.weekday - 1]} {hm(c.start_time)}–{hm(c.end_time)} · {t('мест: {n}', { n: c.capacity })}
              {c.price_note && ` · ${c.price_note}`}
              {admin && ` · ${trainers.find((x) => x.profile_id === c.trainer_id)?.display_name ?? t('доступ закрыт')}`}
            </p>
          </div>
          <div className="flex gap-4 text-sm">
            <button type="button" className="py-2 text-accent underline" onClick={() => edit(c)}>{t('Изменить')}</button>
            <button type="button" disabled={busy} className="py-2 text-neutral-400 underline"
              onClick={() => window.confirm(t('Убрать «{title}» из расписания?', { title: c.title })) && run(() => removeClass(c.id))}>{t('Убрать')}</button>
          </div>
        </div>
      ))}

      {!form && (trainers.length > 0 ? (
        <button type="button" onClick={start} className="btn-primary w-full">{t('Добавить занятие')}</button>
      ) : (
        <p className="card text-sm text-neutral-300">{t('Сначала добавьте тренера — занятия привязаны к нему.')}</p>
      ))}

      {form && (
        <form onSubmit={submit} className="card space-y-4">
          <h3 className="text-xl">{form.id ? t('Изменить занятие') : t('Новое занятие')}</h3>
          {admin && !form.id && (
            <div>
              <label className="label" htmlFor="yc-tr">{t('Тренер')}</label>
              <select id="yc-tr" className="input" value={form.trainer_id} onChange={set('trainer_id')}>
                {trainers.map((x) => <option key={x.profile_id} value={x.profile_id}>{x.display_name}</option>)}
              </select>
            </div>
          )}
          <div>
            <label className="label" htmlFor="yc-title">{t('Название')}</label>
            <input id="yc-title" className="input" required minLength={2} maxLength={80} value={form.title} onChange={set('title')} placeholder={t('напр. Мягкая йога')} />
          </div>
          <div>
            <label className="label" htmlFor="yc-day">{t('День недели')}</label>
            <select id="yc-day" className="input" value={form.weekday} onChange={set('weekday')}>
              {WEEK_DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="yc-from">{t('Начало')}</label>
              <input id="yc-from" type="time" className="input" required value={form.start_time} onChange={set('start_time')} />
            </div>
            <div>
              <label className="label" htmlFor="yc-to">{t('Конец')}</label>
              <input id="yc-to" type="time" className="input" required value={form.end_time} onChange={set('end_time')} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="yc-cap">{t('Мест')}</label>
              <input id="yc-cap" type="number" inputMode="numeric" min={1} max={60} className="input" required value={form.capacity} onChange={set('capacity')} />
            </div>
            <div>
              <label className="label" htmlFor="yc-price">{t('Цена')}</label>
              <input id="yc-price" className="input" maxLength={60} value={form.price_note} onChange={set('price_note')} placeholder={t('необязательно')} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="yc-desc">{t('Описание')}</label>
            <textarea id="yc-desc" className="input" rows={3} maxLength={500} value={form.description} onChange={set('description')} />
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="btn-primary flex-1 disabled:opacity-60">{t('Сохранить')}</button>
            <button type="button" onClick={() => setForm(null)} className="btn-outline">{t('Отмена')}</button>
          </div>
        </form>
      )}
    </section>
  )
}

function About({ me, run, busy }) {
  const [f, setF] = useState({ display_name: me.display_name, bio: me.bio ?? '', contact_phone: me.contact_phone ? prettyPhone(me.contact_phone) : '' })
  const [saved, setSaved] = useState(false)
  const set = (k) => (e) => {
    setSaved(false)
    setF((x) => ({ ...x, [k]: e.target.value }))
  }
  return (
    <form className="card space-y-4" onSubmit={async (e) => { e.preventDefault(); setSaved(await run(() => saveYogaProfile(me.profile_id, f))) }}>
      <h2 className="text-2xl">{t('О себе')}</h2>
      <p className="text-sm text-neutral-400">{t('Это видят гости в разделе «Йога».')}</p>
      <div>
        <label className="label" htmlFor="ya-name">{t('Имя')}</label>
        <input id="ya-name" className="input" required minLength={2} maxLength={80} value={f.display_name} onChange={set('display_name')} />
      </div>
      <div>
        <label className="label" htmlFor="ya-bio">{t('Опыт и направление')}</label>
        <textarea id="ya-bio" className="input" rows={4} maxLength={1000} value={f.bio} onChange={set('bio')} />
      </div>
      <div>
        <label className="label" htmlFor="ya-phone">{t('Телефон для гостей (необязательно)')}</label>
        <input id="ya-phone" type="tel" className="input" value={f.contact_phone} onChange={set('contact_phone')} />
      </div>
      <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">{t('Сохранить')}</button>
      {saved && <p role="status" className="text-sm font-semibold">{t('Сохранено')}</p>}
    </form>
  )
}

function Pin({ me, run, busy }) {
  const [value, setValue] = useState('')
  const [saved, setSaved] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    setSaved(false)
    if (await run(() => setYogaPin(me.id, value))) {
      setValue('')
      setSaved(true)
    }
  }
  return (
    <form className="card space-y-4" onSubmit={submit}>
      <h2 className="text-2xl">{t('Сменить пин-код')}</h2>
      <div>
        <label className="label" htmlFor="yp-new">{t('Новый пин-код, 6 цифр')}</label>
        <PinInput id="yp-new" autoComplete="new-password" value={value} onChange={setValue} />
      </div>
      <button type="submit" disabled={busy} className="btn-outline w-full">{t('Сменить пин-код')}</button>
      {saved && <p role="status" className="text-sm font-semibold">{t('Пин-код изменён. Входите теперь с новым.')}</p>}
    </form>
  )
}

const rigaDay = (iso) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Riga' })

const rigaTime = (ms) => new Date(ms).toLocaleTimeString('lv-LV', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Riga' })
const HOUR = 36e5

/** Свободные окна дня от часа и длиннее: [с, до], null — край дня. */
function freeWindows(busy) {
  const free = []
  let from = null
  for (const [start, end] of busy) {
    if (from === null || start - from >= HOUR) free.push([from, start])
    from = Math.max(from ?? 0, end)
  }
  free.push([from, null])
  return free.filter(([, to]) => to === null || to > Date.now())
}

// Свободное время зала на 7 дней. Что именно идёт в клубе, тренеру по йоге не показываем.
function Hall({ items }) {
  const days = [...Array(7)].map((_, n) => rigaDay(Date.now() + n * 864e5))
  const text = ([from, to]) => {
    if (from === null) return to === null ? t('весь день') : t('до {time}', { time: rigaTime(to) })
    return to === null ? t('после {time}', { time: rigaTime(from) }) : `${rigaTime(from)}–${rigaTime(to)}`
  }
  return (
    <section>
      <h2 className="text-2xl">{t('Свободное время в зале')}</h2>
      <p className="mt-1 text-sm text-neutral-400">{t('Ближайшие 7 дней. Окна короче часа не показаны.')}</p>
      <ul className="mt-4">
        {days.map((day) => {
          const busy = items.filter((x) => rigaDay(x.starts_at) === day)
            .map((x) => [Date.parse(x.starts_at), Date.parse(x.ends_at)]).sort((a, b) => a[0] - b[0])
          return (
            <li key={day} className="border-t border-line py-3 sm:grid sm:grid-cols-[13rem_1fr] sm:gap-4">
              <p className="font-semibold">{dayText(day)}</p>
              <p className="mt-1 flex flex-wrap gap-x-6 tabular-nums text-accent sm:mt-0">
                {freeWindows(busy).map((w) => <span key={text(w)}>{text(w)}</span>)}
              </p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

// Только главный тренер: дать или закрыть доступ.
function Trainers({ list, run, busy }) {
  const [form, setForm] = useState(null) // { id?, name, pin }: id есть — меняем пин-код
  const [note, setNote] = useState('')
  const submit = async (e) => {
    e.preventDefault()
    if (await run(() => (form.id ? setYogaPin(form.id, form.pin) : createYogaTrainer(form)))) {
      setNote(t('Готово. Передайте тренеру пин-код. Вход: раздел «Йога» → «Вход для тренера по йоге».'))
      setForm(null)
    }
  }
  const open = (f) => {
    setNote('')
    setForm(f)
  }

  return (
    <section className="space-y-3">
      <h2 className="text-2xl">{t('Тренеры по йоге')}</h2>
      {list.map((x) => (
        <div key={x.profile_id} className="card flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 break-words font-semibold">
            {x.display_name} {!x.active && <span className="font-normal text-neutral-400">· {t('доступ закрыт')}</span>}
          </p>
          <div className="flex gap-4 text-sm">
            <button type="button" disabled={busy} className="py-2 text-accent underline" onClick={() => open({ id: x.profile_id, name: x.display_name, pin: '' })}>{t('Новый пин-код')}</button>
            <button type="button" disabled={busy} className="py-2 text-neutral-400 underline"
              onClick={() => (!x.active || window.confirm(t('Закрыть доступ: {name}? Занятия пропадут из расписания.', { name: x.display_name }))) && run(() => setTrainerActive(x.profile_id, !x.active))}>
              {x.active ? t('Закрыть доступ') : t('Вернуть доступ')}
            </button>
          </div>
        </div>
      ))}
      {note && <p role="status" className="card text-sm font-semibold">{note}</p>}
      {!form ? (
        <button type="button" onClick={() => open({ name: '', pin: '' })} className="btn-outline w-full">{t('Добавить тренера по йоге')}</button>
      ) : (
        <form onSubmit={submit} className="card space-y-4" autoComplete="off">
          {form.id ? (
            <p className="font-semibold">{form.name}</p>
          ) : (
            <div>
              <label className="label" htmlFor="yn-name">{t('Имя и фамилия')}</label>
              <input id="yn-name" className="input" required minLength={2} maxLength={80} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </div>
          )}
          <div>
            <label className="label" htmlFor="yn-pin">{form.id ? t('Новый пин-код, 6 цифр') : t('Пин-код для входа, 6 цифр')}</label>
            <PinInput id="yn-pin" autoComplete="new-password" value={form.pin} onChange={(pin) => setForm((f) => ({ ...f, pin }))} />
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="btn-primary flex-1 disabled:opacity-60">{form.id ? t('Сохранить') : t('Дать доступ')}</button>
            <button type="button" onClick={() => setForm(null)} className="btn-outline">{t('Отмена')}</button>
          </div>
        </form>
      )}
    </section>
  )
}
