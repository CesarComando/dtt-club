import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../lib/AuthContext.jsx'
import { signInWithPhone } from '../lib/auth.js'
import { changeMyPassword, resetMemberPassword } from '../lib/password.js'
import { prettyPhone, waLink } from '../lib/coach.js'
import { friendlyError } from '../lib/offline.js'
import { supabase } from '../lib/supabaseClient.js'
import { WEEK_DAYS } from '../data/club.js'
import {
  byDates, cancelDate, createYogaTrainer, hm, loadYogaCabinet, removeBooking, removeClass, restoreDate,
  saveClass, saveYogaProfile, setAttended, setTrainerActive, today,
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

function LoginForm({ error, setError }) {
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const user = await signInWithPhone(phone, password)
      const { data, error: roleError } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
      if (roleError || !['yoga', 'admin'].includes(data?.role)) {
        await supabase.auth.signOut()
        throw roleError ?? new Error(t('Этот вход — только для тренера по йоге.'))
      }
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="text-3xl">{t('Кабинет тренера по йоге')}</h1>
      <p className="mt-2 text-sm text-neutral-400">{t('Ваши занятия и записавшиеся на них. Логин и пароль даёт руководитель клуба.')}</p>
      <form className="card mt-6 space-y-4" onSubmit={submit}>
        <div>
          <label className="label" htmlFor="yt-phone">{t('Номер телефона')}</label>
          <input id="yt-phone" type="tel" className="input" required autoComplete="username" placeholder="2X XXX XXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="yt-pass">{t('Пароль')}</label>
          <PasswordInput id="yt-pass" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <p role="alert" className="text-sm font-semibold text-accent">{error}</p>}
        <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">{busy ? t('Входим…') : t('Войти')}</button>
      </form>
      <p className="mt-4 text-center text-sm">
        <Link to="/yoga" className="inline-block py-3 text-neutral-400 underline">{t('К расписанию йоги')}</Link>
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

  const load = useCallback(() => loadYogaCabinet().then(setData).catch((e) => setError(friendlyError(e))), [])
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
            {dates.upcoming.map((x) => <DateCard key={`${x.cls.id}|${x.date}`} x={x} run={run} busy={busy} />)}
          </section>

          <Classes classes={data.classes.filter((c) => c.active)} trainers={active} me={me} admin={admin} run={run} busy={busy} />

          {dates.past.length > 0 && (
            <details className="space-y-3">
              <summary className="cursor-pointer py-3 font-semibold">{t('Прошедшие за 30 дней · пришли: {n}', { n: came })}</summary>
              <div className="space-y-3">
                {dates.past.map((x) => <DateCard key={`${x.cls.id}|${x.date}`} x={x} run={run} busy={busy} />)}
              </div>
            </details>
          )}

          {mine && <About key={mine.profile_id} me={mine} run={run} busy={busy} />}
          {!admin && <Password />}
        </>
      )}
    </div>
  )
}

// Одна дата: кто записан, отметка «пришёл», отмена даты.
function DateCard({ x, run, busy }) {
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
                <a href={`tel:+${p.phone}`} className="text-sm text-neutral-400 underline">{prettyPhone(p.phone)}</a>
              </div>
              <a href={waLink(p.phone, hello(p))} target="_blank" rel="noopener" className="py-2 text-sm text-accent underline">WhatsApp</a>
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
      {date >= today() && (
        <button type="button" disabled={busy} onClick={cancelled ? () => run(() => restoreDate(cls.id, date)) : cancel} className="mt-2 py-2 text-sm text-neutral-400 underline">
          {cancelled ? t('Вернуть занятие') : t('Отменить эту дату')}
        </button>
      )}
    </article>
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

function Password() {
  const [value, setValue] = useState('')
  const [msg, setMsg] = useState('')
  const submit = async (e) => {
    e.preventDefault()
    setMsg('')
    try {
      await changeMyPassword(value)
      setValue('')
      setMsg(t('Пароль изменён'))
    } catch (err) {
      setMsg(friendlyError(err))
    }
  }
  return (
    <form className="card space-y-4" onSubmit={submit}>
      <h2 className="text-2xl">{t('Сменить пароль')}</h2>
      <div>
        <label className="label" htmlFor="yp-new">{t('Новый пароль (минимум 8 символов)')}</label>
        <PasswordInput id="yp-new" required minLength={8} autoComplete="new-password" value={value} onChange={(e) => setValue(e.target.value)} />
      </div>
      <button type="submit" className="btn-outline w-full">{t('Сменить пароль')}</button>
      {msg && <p role="status" className="text-sm font-semibold">{msg}</p>}
    </form>
  )
}

// Только главный тренер: дать или закрыть доступ.
function Trainers({ list, run, busy }) {
  const EMPTY = { name: '', phone: '', password: '' }
  const [form, setForm] = useState(null)
  const [note, setNote] = useState('')
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const submit = async (e) => {
    e.preventDefault()
    if (await run(() => createYogaTrainer(form))) {
      setNote(t('Готово. Передайте тренеру номер {phone} и пароль, который вы придумали. Вход: раздел «Йога» → «Вход для тренера по йоге».', { phone: form.phone }))
      setForm(null)
    }
  }
  const reset = (x) =>
    window.confirm(t('Выдать новый пароль: {name}? Старый перестанет работать.', { name: x.display_name })) &&
    run(async () => setNote(t('Новый пароль для {name}: {password}', { name: x.display_name, password: await resetMemberPassword(x.profile_id) })))

  return (
    <section className="space-y-3">
      <h2 className="text-2xl">{t('Тренеры по йоге')}</h2>
      {list.map((x) => (
        <div key={x.profile_id} className="card flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 break-words font-semibold">
            {x.display_name} {!x.active && <span className="font-normal text-neutral-400">· {t('доступ закрыт')}</span>}
          </p>
          <div className="flex gap-4 text-sm">
            <button type="button" disabled={busy} className="py-2 text-accent underline" onClick={() => reset(x)}>{t('Новый пароль')}</button>
            <button type="button" disabled={busy} className="py-2 text-neutral-400 underline"
              onClick={() => (!x.active || window.confirm(t('Закрыть доступ: {name}? Занятия пропадут из расписания.', { name: x.display_name }))) && run(() => setTrainerActive(x.profile_id, !x.active))}>
              {x.active ? t('Закрыть доступ') : t('Вернуть доступ')}
            </button>
          </div>
        </div>
      ))}
      {note && <p role="status" className="card text-sm font-semibold">{note}</p>}
      {!form ? (
        <button type="button" onClick={() => { setNote(''); setForm(EMPTY) }} className="btn-outline w-full">{t('Добавить тренера по йоге')}</button>
      ) : (
        <form onSubmit={submit} className="card space-y-4" autoComplete="off">
          <div>
            <label className="label" htmlFor="yn-name">{t('Имя и фамилия')}</label>
            <input id="yn-name" className="input" required minLength={2} maxLength={80} value={form.name} onChange={set('name')} />
          </div>
          <div>
            <label className="label" htmlFor="yn-phone">{t('Телефон — это логин')}</label>
            <input id="yn-phone" type="tel" className="input" required placeholder="2X XXX XXX" value={form.phone} onChange={set('phone')} />
          </div>
          <div>
            <label className="label" htmlFor="yn-pass">{t('Пароль для первого входа (минимум 8 символов)')}</label>
            <PasswordInput id="yn-pass" required minLength={8} autoComplete="new-password" value={form.password} onChange={set('password')} />
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="btn-primary flex-1 disabled:opacity-60">{t('Дать доступ')}</button>
            <button type="button" onClick={() => setForm(null)} className="btn-outline">{t('Отмена')}</button>
          </div>
        </form>
      )}
    </section>
  )
}
