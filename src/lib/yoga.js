// Йога (слой 55): свои таблицы yoga_*, отдельные от единоборств.
// Гость записывается без аккаунта; тренер по йоге видит только свои занятия — это проверяет база.
import { createClient } from '@supabase/supabase-js'
import { supabase, isSupabaseConfigured } from './supabaseClient.js'
import { t } from './i18n.jsx'

const must = ({ data, error }) => {
  if (error) throw error
  return data
}
const rpc = async (fn, args) => must(await supabase.rpc(fn, args))

/** Адрес из раздела йоги — включает светлое оформление. */
export const isYogaPath = (pathname) => pathname === '/yoga' || pathname.startsWith('/yoga/')

const iso = (d) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Riga' })
export const today = () => iso(new Date())
const daysFromNow = (n) => iso(new Date(Date.now() + n * 864e5))
export const hm = (time) => String(time).slice(0, 5)

// ---- Гости ----
export const loadYogaSchedule = async () => (isSupabaseConfigured ? rpc('yoga_schedule') : [])
export const loadYogaTeam = async () => (isSupabaseConfigured ? rpc('yoga_team') : [])
export const bookYoga = (s, { name, phone }) =>
  rpc('yoga_book', { p_class: s.class_id, p_date: s.class_date, p_name: name, p_phone: phone })

// ---- Кабинет ----
const BOOKING = 'id, class_id, class_date, name, phone, attended'

/** Всё для кабинета: тренеру база отдаёт только его строки, главному тренеру — все. */
export async function loadYogaCabinet() {
  const [trainers, classes, skips, bookings] = await Promise.all([
    supabase.from('yoga_trainers').select('*').order('created_at'),
    supabase.from('yoga_classes').select('*').order('weekday').order('start_time'),
    supabase.from('yoga_skips').select('*').gte('class_date', daysFromNow(-31)),
    supabase.from('yoga_bookings').select(BOOKING).gte('class_date', daysFromNow(-31)).order('created_at'),
  ])
  return { trainers: must(trainers), classes: must(classes), skips: must(skips), bookings: must(bookings) }
}

const weekdayOf = (date) => new Date(`${date}T12:00:00Z`).getUTCDay() || 7

/** Занятия по датам: ближайшие 14 дней и прошедшие за 30 дней (чтобы отметить тех, кто пришёл без записи). */
export function byDates({ classes, skips, bookings }) {
  const key = (id, date) => `${id}|${date}`
  const skipped = new Set(skips.map((s) => key(s.class_id, s.class_date)))
  const people = new Map()
  for (const b of bookings) {
    const k = key(b.class_id, b.class_date)
    people.set(k, [...(people.get(k) ?? []), b])
  }
  const all = []
  for (let n = -30; n < 14; n++) {
    const date = daysFromNow(n)
    for (const c of classes) {
      const list = people.get(key(c.id, date)) ?? []
      // Убранное из расписания и отменённое в прошлом показываем, только если туда кто-то записывался
      const planned = c.active && weekdayOf(date) === c.weekday
        && (n >= 0 || (date >= iso(new Date(c.created_at)) && !skipped.has(key(c.id, date))))
      if (!planned && !list.length) continue
      all.push({ cls: c, date, people: list, cancelled: skipped.has(key(c.id, date)) })
    }
  }
  all.sort((a, b) => a.date.localeCompare(b.date) || a.cls.start_time.localeCompare(b.cls.start_time))
  const now = today()
  return { upcoming: all.filter((x) => x.date >= now), past: all.filter((x) => x.date < now).reverse() }
}

// ---- Ученики (слой 57) ----
/** Карточки с числом посещений, по имени. */
export async function loadClients() {
  const [clients, stats] = await Promise.all([
    supabase.from('yoga_clients').select('*').order('name'),
    supabase.rpc('yoga_client_stats'),
  ])
  const by = new Map(must(stats).map((x) => [x.client_id, x]))
  return must(clients).map((c) => ({ ...c, visits: by.get(c.id)?.visits ?? 0, last_visit: by.get(c.id)?.last_visit ?? null }))
}
/** Последние 100 записей ученика: пришёл или нет. */
export const loadVisits = async (clientId) =>
  must(await supabase.from('yoga_bookings').select('id, class_id, class_date, attended').eq('client_id', clientId)
    .order('class_date', { ascending: false }).limit(100))
export async function saveClient(f) {
  const row = { name: f.name.trim(), phone: f.phone, note: f.note }
  const q = f.id
    ? supabase.from('yoga_clients').update(row).eq('id', f.id)
    : supabase.from('yoga_clients').insert({ ...row, trainer_id: f.trainer_id })
  return must(await q.select().single())
}
export const removeClient = async (id) => must(await supabase.from('yoga_clients').delete().eq('id', id))
export const addVisitor = (classId, date, clientId) =>
  rpc('yoga_add_visitor', { p_class: classId, p_date: date, p_client: clientId })

export const setAttended = async (id, attended) =>
  must(await supabase.from('yoga_bookings').update({ attended }).eq('id', id))
export const removeBooking = async (id) => must(await supabase.from('yoga_bookings').delete().eq('id', id))
export const cancelDate = async (classId, date) =>
  must(await supabase.from('yoga_skips').insert({ class_id: classId, class_date: date }))
export const restoreDate = async (classId, date) =>
  must(await supabase.from('yoga_skips').delete().eq('class_id', classId).eq('class_date', date))

export async function saveClass(f) {
  const row = {
    title: f.title.trim(),
    description: f.description.trim() || null,
    weekday: Number(f.weekday),
    start_time: f.start_time,
    end_time: f.end_time,
    capacity: Number(f.capacity),
    price_note: f.price_note.trim() || null,
  }
  if (row.end_time <= row.start_time) throw new Error(t('Конец занятия должен быть позже начала'))
  return must(
    f.id
      ? await supabase.from('yoga_classes').update(row).eq('id', f.id)
      : await supabase.from('yoga_classes').insert({ ...row, trainer_id: f.trainer_id }),
  )
}
export const removeClass = async (id) => must(await supabase.from('yoga_classes').update({ active: false }).eq('id', id))

export const saveYogaProfile = (id, f) =>
  rpc('yoga_save_profile', { p_trainer: id, p_name: f.display_name, p_bio: f.bio, p_phone: f.contact_phone })
export const setTrainerActive = (id, active) => rpc('yoga_set_trainer_active', { p_trainer: id, p_active: active })

// ---- Пин-код (слой 56) ----
/** Вход по пин-коду: код проверяет база и выдаёт одноразовые данные для входа. */
export async function signInWithPin(pin) {
  if (!isSupabaseConfigured) throw new Error(t('Supabase не настроен — заполните .env'))
  const row = (await rpc('yoga_pin_login', { p_pin: pin }))?.[0]
  if (!row) throw new Error(t('Неверный пин-код'))
  must(await supabase.auth.signInWithPassword({ email: row.login, password: row.secret }))
}
export const setYogaPin = (trainerId, pin) => rpc('yoga_set_pin', { p_trainer: trainerId, p_pin: pin })
/** Когда зал занят в ближайшие 7 дней (клуб — без названий). */
export const loadHall = () => rpc('yoga_hall_schedule')

let unfinished = null // аккаунт создан, а назначить не вышло (например, пин-код слишком простой)

/**
 * Главный тренер создаёт кабинет тренеру по йоге: имя + пин-код, телефон не нужен.
 * Аккаунт создаётся во временном клиенте, поэтому сам главный тренер остаётся в своём.
 */
export async function createYogaTrainer({ name, pin }) {
  if (!unfinished) {
    const tmp = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'dtt-yoga-tmp' },
    })
    const [first, ...rest] = name.trim().split(/\s+/)
    const { user } = must(
      await tmp.auth.signUp({
        email: `yoga-${crypto.randomUUID()}@dtt.local`,
        password: crypto.randomUUID() + crypto.randomUUID().slice(0, 20),
        options: { data: { first_name: first, last_name: rest.join(' ') } },
      }),
    )
    unfinished = user.id
    await tmp.auth.signOut({ scope: 'local' }).catch(() => {})
  }
  await rpc('yoga_add_trainer', { p_profile: unfinished, p_name: name, p_pin: pin })
  unfinished = null
}
