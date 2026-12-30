export const groups = {
  all: [],
  mat: ['grappling', 'bjj', 'jj', 'sambo'],
  ring: ['boxing', 'kick', 'k1', 'kl'],
  mma: ['mma'],
}

// Index by calendar day, not midnight UTC. A missing day stays unknown.
export function selectSchedule(data, { group, sport = '', month = '', format = '' }) {
  const disciplines = groups[group]
  const events = format === 'mats' ? [] : data.events.filter(e => {
    if (group !== 'all' && !e.sports.some(s => disciplines.includes(s))) return false
    if (format === 'competitions' && e.kind) return false
    if (sport === 'wako' ? !e.wako : sport === 'kick'
      ? !e.sports.some(s => ['kick', 'k1', 'kl'].includes(s))
      : sport && !e.sports.includes(sport)) return false
    return !month || (e.date.slice(5, 7) <= month && (e.end || e.date).slice(5, 7) >= month)
  })
  // Weekly times are templates, never fabricate visits on individual dates.
  const includeMats = ['mat', 'all'].includes(group) && format !== 'competitions' && !sport
  const mats = includeMats ? data.mats.map(m => ({
    ...m,
    dates: (m.dates || []).filter(([day]) => !month || day.slice(3) === month),
  })).filter(m => m.weekly.length || m.dates.length) : []
  return { events, mats }
}
