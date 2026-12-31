// Planning rates, not payment quotes. ECB reference rates, 30 December 2026.
export const eurRates = { PLN: 4.4395, BRL: 6.0104, '€': 1 }
export const defaults = {
  people: 4, fuel: 1.65, consumption: 8, food: 20, room: 35, ticket: 250, ferry: 90, extra: 0,
}

export function feeEUR(row, option) {
  const currency = row.fee?.match(/(PLN|BRL|€)$/)?.[1]
  const price = option?.price ?? row.fee?.replace(/\s/g, '').match(/\d+(?:[.,]\d+)?/)?.[0]
  if (price == null || !eurRates[currency]) return null
  return Number(String(price).replace(',', '.')) / eurRates[currency]
}

export function estimate(row, settings = {}, option) {
  const input = { ...defaults, ...settings }
  const home = row.km === 0
  const days = option?.days ?? (row.end ? 1 + (Date.parse(row.end) - Date.parse(row.date)) / 86400000 : 1)
  const nights = home ? 0 : days - 1
  const board = option?.board ?? row.board
  const stay = ['full', 'half', 'bed', 'planned'].includes(board)
  const meals = ['full', 'meals', 'planned'].includes(board)
  const mealDays = home || meals ? 0 : days
  const food = mealDays * input.food * (board === 'half' ? 1 / 3 : 1)
  const room = stay ? 0 : nights * input.room
  const passenger = row.km > 1500
  const roundKm = row.km == null ? null : (row.km - (row.ferryKm || 0)) * 2
  const road = passenger || roundKm == null ? 0 :
    roundKm * input.consumption / 100 * input.fuel / Math.max(1, Math.floor(input.people))
  const tickets = passenger ? input.ticket : row.ferryKm ? input.ferry : 0
  const fee = feeEUR(row, option)
  const total = (fee ?? 0) + road + tickets + food + room + input.extra
  return { days, nights, board, fee, road, tickets, passenger, roundKm, food, room, stay, meals,
    extra: input.extra, total, complete: fee != null && roundKm != null }
}

const within = (value, limit) => limit === '' || limit == null || (value != null && value <= Number(limit))
export function planRows(rows, { maxKm, maxFee, maxTotal, sort, settings } = {}) {
  const result = []
  for (const row of rows) {
    if (!within(row.km, maxKm)) continue
    const plans = (row.packages || [null]).map(option => estimate(row, settings, option))
    const eligible = plans.filter(p => within(p.fee, maxFee) && within(p.complete ? p.total : null, maxTotal))
    if (!eligible.length) continue
    if (sort === 'fee' || sort === 'total') eligible.sort((a, b) => a[sort] - b[sort])
    result.push({ ...row, trip: eligible[0], plans })
  }
  if (['km', 'fee', 'total'].includes(sort)) {
    const value = row => sort === 'km' ? row.km : sort === 'fee' ? row.trip.fee :
      row.trip.complete ? row.trip.total : null
    result.sort((a, b) => (value(a) ?? Infinity) - (value(b) ?? Infinity))
  } else if (sort === 'latest') {
    result.sort((a, b) => (b.date || b.firstSlot || '').localeCompare(a.date || a.firstSlot || ''))
  }
  return result
}
