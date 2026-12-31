import { flightEstimate } from './flightEstimate.js'
import { ticketOptions } from './ticketOptions.js'

// Planning rates, not payment quotes. ECB reference rates, 30 December 2026.
export const eurRates = { PLN: 4.4395, BRL: 6.0104, '€': 1 }
export const defaults = {
  people: 4, fuel: 1.65, consumption: 8, food: 20, room: 35, ferry: 90, extra: 0,
  airfare: 200, parking: 6,
}

// Published single fares from Daugavpils are examples, not live ticket quotes.
const railFares = { 'Rīga': 9.9, Vilnius: 15.5, Tallinn: 38.9, Valmiera: 17.9 }

function publicFare(row, mode, override) {
  if (row.km === 0) return 0
  if (override != null) return override * 2
  const city = row.city?.split(',')[0]
  if (mode === 'train' && Object.hasOwn(railFares, city)) return railFares[city] * 2
  if (row.km == null) return null
  // Planning allowance when there is no quoted fare. Connections may be necessary.
  return Math.round(row.km * (mode === 'bus' ? 0.06 : 0.09) * 100) / 100 * 2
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
  const roundKm = row.km == null ? null : (row.km - (row.ferryKm || 0)) * 2
  const car = roundKm == null ? null :
    roundKm * input.consumption / 100 * input.fuel / Math.max(1, Math.floor(input.people))
  let flight = flightEstimate(row, input, days)
  const offers = ticketOptions(row, flight, days, input.quotes, input.now)
  const quoted = id => offers.find(q => q.mode === id && q.fare != null)?.fare
  const air = offers.find(q => q.mode === 'plane')
  if (air && settings.airfare == null) {
    flight = { ...flight, airfare: air.fare, total: air.cost, parking: air.parking,
      parkingDays: days + (air.back.nextDay ? 1 : 0) }
  }
  const mode = ['train', 'bus', 'car'].includes(input.transport) ? input.transport :
    flight && (input.transport === 'plane' || row.km > 1500) ? 'plane' : 'car'
  const ferry = row.ferryKm ? input.ferry : 0
  const ground = id => input[id + 'Fare'] == null && quoted(id) != null ? quoted(id) :
    publicFare(row, id, input[id + 'Fare'])
  const fares = { car: car == null ? null : car + ferry, plane: flight?.total ?? null,
    train: ground('train'), bus: ground('bus') }
  const road = mode === 'car' ? car : 0
  const tickets = mode === 'car' ? ferry : fares[mode]
  const fee = feeEUR(row, option)
  const total = (fee ?? 0) + (fares[mode] ?? 0) + food + room + input.extra
  return { days, nights, board, fee, road, tickets, mode, fares, flight, offers, roundKm, food, room, stay, meals,
    extra: input.extra, total, complete: fee != null && fares[mode] != null }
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
