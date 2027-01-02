// Слой 60: тест раз в месяц и счёт спаррингов. Вписывает главный тренер, ученик видит только своё (RLS).
import { supabase } from './supabaseClient.js'
import { fetchAll } from './fetchAll.js'
import { t, locale } from './i18n.jsx'

export const EXERCISES = [
  { key: 'pushups', label: t('Отжимания'), max: 2000 },
  { key: 'dips', label: t('Брусья'), max: 2000 },
  { key: 'abs_minute', label: t('Пресс за минуту'), max: 300 },
  { key: 'squats', label: t('Приседания'), max: 5000 },
  { key: 'plank_sec', label: t('Планка (мин:сек)'), time: true, max: 36000 },
  { key: 'run3_sec', label: t('Бег 3 км (мин:сек)'), time: true, run: true, max: 36000 },
  { key: 'run10_sec', label: t('Бег 10 км (мин:сек)'), time: true, run: true, max: 36000 },
]
/** Стало лучше? В беге лучше меньшее время, в остальном — большее число. */
export const better = (ex, diff) => (ex.run ? diff < 0 : diff > 0)

const TZ = 'Europe/Riga'
export const localDay = (d = new Date()) => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ })
export const thisMonth = () => `${localDay().slice(0, 7)}-01`
export const monthTitle = (m) => {
  const s = new Date(`${m.slice(0, 7)}-15T12:00:00`).toLocaleDateString(locale(), { month: 'long', year: 'numeric' }).replace(' г.', '')
  return s.charAt(0).toUpperCase() + s.slice(1)
}
export const tableMissing = (e) => /fitness_tests|sparring_counts|42P01|PGRST205/.test(`${e?.code} ${e?.message}`)

/** 95 → «1:35» для планки и бега, остальное — число. */
export const show = (ex, v) => (v == null ? '—' : ex.time ? `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}` : String(v))

/** Текст из поля → число (или null — пусто). Время: «1:30» или «1:05:00»;
 * без двоеточия: планка — секунды («90»), бег — минуты («15»). Ошибка → NaN. */
export function parse(ex, text) {
  const s = String(text ?? '').trim()
  if (!s) return null
  const time = ex.time && /^(?:(\d{1,2})[:.,](?=[0-5]\d[:.,]))?(\d{1,3})[:.,]([0-5]\d)$/.exec(s)
  const n = time
    ? Number(time[1] ?? 0) * 3600 + Number(time[2]) * 60 + Number(time[3])
    : /^\d+$/.test(s) ? Number(s) * (ex.run ? 60 : 1) : NaN
  return n <= ex.max && (n > 0 || !ex.run) ? n : NaN
}

export const loadTests = () => fetchAll(() => supabase.from('fitness_tests').select('*'), ['member_id', 'month'])
export const loadSparring = () => fetchAll(() => supabase.from('sparring_counts').select('member_id, day, amount'), ['member_id', 'day'])

const must = ({ error }) => {
  if (error) throw error
}

/** Пустые поля у всех упражнений — результат удаляется. */
export async function saveTest(memberId, month, values) {
  const table = supabase.from('fitness_tests')
  if (Object.values(values).every((v) => v == null)) must(await table.delete().eq('member_id', memberId).eq('month', month))
  else must(await table.upsert({ member_id: memberId, month, ...values, updated_at: new Date().toISOString() }))
}

/** counts: { [member_id]: число } — только изменённые; 0 убирает запись. */
export async function saveSparring(day, counts) {
  const entries = Object.entries(counts).map(([id, amount]) => ({ member_id: Number(id), amount }))
  const keep = entries.filter((e) => e.amount > 0).map((e) => ({ ...e, day, updated_at: new Date().toISOString() }))
  const drop = entries.filter((e) => !e.amount).map((e) => e.member_id)
  if (keep.length) must(await supabase.from('sparring_counts').upsert(keep))
  if (drop.length) must(await supabase.from('sparring_counts').delete().eq('day', day).in('member_id', drop))
}

/** Суммы спаррингов: месяц и год даты day, и за всё время. */
export function sparringTotals(rows, day = localDay()) {
  const sum = (prefix) => rows.reduce((s, r) => s + (r.day.startsWith(prefix) ? r.amount : 0), 0)
  return { month: sum(day.slice(0, 7)), year: sum(day.slice(0, 4)), all: sum('') }
}

/** Люди клуба (кроме ушедших и служебной кассы). */
export async function loadPeople() {
  const rows = await fetchAll(() =>
    supabase.from('club_members').select('id, first_name, last_name, profile_id').neq('status', 'left').is('cashbox_of', null))
  return rows
    .map((m) => ({ id: m.id, profileId: m.profile_id, name: [m.first_name, m.last_name].filter(Boolean).join(' ') || t('без имени') }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** Кто отмечен в зале в этот день: Set из id карточек. */
export async function loadCame(day, people) {
  const from = new Date(new Date(`${day}T00:00:00Z`).getTime() - 864e5).toISOString()
  const [att, vis] = await Promise.all([
    fetchAll(() => supabase.from('attendance').select('id, athlete_id, created_at, session:training_sessions(starts_at)').gte('created_at', from)),
    supabase.from('member_visits').select('member_id').eq('visited_on', day),
  ])
  must(vis)
  const profiles = new Set(att.filter((a) => localDay(a.session?.starts_at ?? a.created_at) === day).map((a) => a.athlete_id))
  const ids = new Set(vis.data.map((v) => v.member_id))
  return new Set(people.filter((p) => ids.has(p.id) || profiles.has(p.profileId)).map((p) => p.id))
}
