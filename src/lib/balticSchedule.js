import { planRows, rigaDay } from './tripBudget.js'

export const groups = {
  all: [],
  mat: ['grappling', 'bjj', 'jj', 'sambo', 'wrestling', 'jiujitsu'],
  ring: ['boxing', 'kick', 'k1', 'kl', 'thai'],
  mma: ['mma'],
}

export const balticCountries = ['LV', 'LT', 'EE']
export const trainingFormats = { camps: 'camp', seminars: 'seminar', sparring: 'sparring' }

// Month is one-based. Work with calendar days only, even across DST changes.
export function lastSaturday(year, month) {
  const last = new Date(Date.UTC(year, Number(month), 0))
  const day = last.getUTCDate() - (last.getUTCDay() + 1) % 7
  return day + '.' + String(month).padStart(2, '0')
}

// Restrict regular slots to weekdays that actually occur inside the chosen window.
function matchMat(m, year, from, to, showDay) {
  const iso = day => year + '-' + day.slice(3) + '-' + day.slice(0, 2)
  const inside = day => iso(day) >= from && iso(day) <= to
  const dates = (m.dates || []).filter(([day]) => inside(day))
  const times = dates.map(([day]) => iso(day))
  const firstDay = new Date(from)
  const weekly = m.weekly.filter(([day]) => {
    const first = new Date(firstDay)
    first.setUTCDate(first.getUTCDate() + (day - first.getUTCDay() + 7) % 7)
    const firstDate = first.toISOString().slice(0, 10)
    if (firstDate > to) return false
    times.push(firstDate)
    return true
  })
  const monthlyDays = m.lastSaturday ? Array.from({ length: 12 }, (_, i) =>
    lastSaturday(year, i + 1)).filter(inside) : []
  times.push(...monthlyDays.map(iso))
  if (!times.length) return null
  return { ...m, weekly, dates, firstSlot: times.sort()[0],
    monthlyDate: showDay ? monthlyDays.join(', ') : '' }
}

export function selectSchedule(data, options) {
  const { group, sport = '', month = '', format = '', country = '', start = '', end = '' } = options
  const year = data.year
  const first = month ? year + '-' + month + '-01' : year + '-01-01'
  const last = month ? new Date(Date.UTC(year, +month, 0)).toISOString().slice(0, 10) : year + '-12-31'
  const today = rigaDay(options.settings?.now)
  const lower = (month || start || end) ? start : today
  const from = lower > first ? lower : first
  const to = end && end < last ? end : last
  if (from > to) return { events: [], mats: [] }
  const disciplines = groups[group]
  const inRegion = row => !country || (country === 'baltic'
    ? balticCountries.includes(row.country) : row.country === country)
  const kind = trainingFormats[format]
  const events = format === 'mats' ? [] : data.events.filter(e => {
    if (!inRegion(e)) return false
    if (kind && e.kind !== kind && !(kind === 'sparring' && e.sparring)) return false
    if (group !== 'all' && !e.sports.some(s => disciplines.includes(s))) return false
    if (format === 'competitions' && e.kind) return false
    if (sport === 'wako' ? !e.wako : sport === 'kick'
      ? !e.sports.some(s => ['kick', 'k1', 'kl'].includes(s))
      : sport && !e.sports.includes(sport)) return false
    if (e.date.length === 7) return !start && !end && e.date >= from.slice(0, 7) && e.date <= to.slice(0, 7)
    return e.date <= to && (e.end || e.date) >= from
  })
  const includeMats = ['mat', 'all'].includes(group) && (!format || format === 'mats')
  const mats = includeMats ? data.mats.filter(m =>
    inRegion(m) && (!sport || m.sports?.includes(sport))
  ).map(m => matchMat(m, year, from, to, month || start || end)).filter(Boolean) : []
  if (start || end || options.sort === 'date') mats.sort((a, b) => a.firstSlot.localeCompare(b.firstSlot))
  return { events: planRows(events, options), mats: planRows(mats, options) }
}
