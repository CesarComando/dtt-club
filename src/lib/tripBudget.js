import { airports, flightEstimate } from './flightEstimate.js'
import { flightWindows, ticketOptions } from './ticketOptions.js'
import { venueTravel } from './venueTravel.js'
import { stayOptions } from './stayOptions.js'

// Planning rates, not payment quotes. ECB reference rates, 30 December 2026.
export const eurRates = { PLN: 4.4395, BRL: 6.0104, '€': 1 }
export const defaults = {
  people: 4, perRoom: 1, flatCapacity: 5, fuel: 1.65, consumption: 8, food: 20, room: 35, ferry: 90, extra: 0,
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

const riga = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Riga' })
export const rigaDay = (now = Date.now()) => riga.format(now)

export function feeEUR(row, option, now) {
  if (!option && row.feeSchedule) {
    const day = rigaDay(now)
    return row.feeSchedule.find(tier => day <= tier.until)?.eur ?? null
  }
  const currency = row.fee?.match(/(PLN|BRL|€)$/)?.[1]
  const price = option?.price ?? row.fee?.replace(/\s/g, '').match(/\d+(?:[.,]\d+)?/)?.[0]
  if (price == null || !eurRates[currency]) return null
  return Number(String(price).replace(',', '.')) / eurRates[currency]
}

const cents = v => Math.round(v * 100) / 100
const whole = value => Number.isSafeInteger(Math.floor(value)) && value >= 1 ? Math.floor(value) : 1

// Older links only specify occupants of one car. Preserve that group size if left blank.
export function groupPlan(input) {
  const seats = whole(input.people ?? defaults.people)
  const count = whole(input.groupSize ?? seats)
  const flat = input.lodging === 'flat'
  const capacity = whole(flat ? input.flatCapacity ?? defaults.flatCapacity : input.perRoom ?? defaults.perRoom)
  const rooms = Math.ceil(count / capacity)
  const cars = Math.ceil(count / seats)
  const rate = flat ? input.flatRate : input.room ?? defaults.room
  const nightly = rate == null ? null : rooms * rate
  return { count, rooms, cars, flat, nightly, shared: input.groupSize != null || capacity > 1 || flat }
}

// Keep the budget's selected airport independent of the comparison. A manual fare
// or access ticket belongs to that airport only, even when comparing the same dates.
function compareAirports(row, selected, days, input, settings) {
  const departures = Object.keys(airports).map(airport => {
    const active = selected.departure === airport
    const saved = active ? settings : input.byAirport?.[airport] ?? {}
    const route = active ? selected : flightEstimate(row, { ...input, airport, toAirport: saved.toAirport,
      airfare: saved.airfare ?? defaults.airfare, parking: saved.parking ?? defaults.parking }, days)
    const windows = flightWindows(row, route, days, input, input.now)
    const offers = ticketOptions(row, route, days, input.quotes, input.now, windows)
    const flights = offers.filter(q => q.mode === 'plane')
    const preferred = list => list.find(q => q.bagReady) ?? list.find(q => q.bagEstimate) ?? list[0]
    const quote = preferred(flights.filter(q => !q.unknownStay))
    const dates = windows.map(w => {
      const matches = flights.filter(q => q.depart === w.depart && q.returnOn === w.returnOn)
      return { ...w, best: preferred(matches) }
    })
    const manual = saved.airfare != null
    const flight = quote && !manual ? { ...route, airfare: quote.fare, total: quote.cost, parking: quote.parking,
      parkingDays: quote.parkingDays, dates: quote } : route
    const ready = manual || !!quote?.bagReady
    const price = manual ? cents(route.total) : quote?.adjusted ?? null
    return { active, flight, dates, offers, quote, manual, ready, price }
  })
  departures.sort((a, b) => Number(b.ready) - Number(a.ready) || (a.price ?? Infinity) - (b.price ?? Infinity))
  const [first, second] = departures
  if (second.ready && first.price < second.price) first.saving = cents(second.price - first.price)
  return departures
}

export function estimate(row, settings = {}, option) {
  const input = { ...defaults, ...settings }
  const group = groupPlan(input)
  input.room = group.nightly == null ? null : group.nightly / group.count
  input.carShare = group.cars / group.count
  const home = row.km === 0
  const days = option?.days ?? (row.end ? 1 + (Date.parse(row.end) - Date.parse(row.date)) / 86400000 : 1)
  const nights = home ? 0 : days - 1
  const board = option?.board ?? row.board
  const stay = ['full', 'half', 'bed', 'planned'].includes(board)
  const meals = ['full', 'meals', 'planned'].includes(board)
  const mealDays = home || meals ? 0 : days
  const food = mealDays * input.food * (board === 'half' ? 1 / 3 : 1)
  const roundKm = row.km == null ? null : (row.km - (row.ferryKm || 0)) * 2
  const car = roundKm == null ? null :
    roundKm * input.consumption / 100 * input.fuel * input.carShare
  const selected = flightEstimate(row, input, days)
  const departures = selected ? compareAirports(row, selected, days, input, settings) : []
  const active = departures.find(d => d.active)
  const flight = active?.flight ?? null
  const offers = active?.offers ?? ticketOptions(row, null, days, input.quotes, input.now)
  const quoted = id => offers.find(q => q.mode === id && q.fare != null)?.fare
  const mode = ['train', 'bus', 'car'].includes(input.transport) ? input.transport :
    flight && (input.transport === 'plane' || row.km > 1500) ? 'plane' : 'car'
  const ferry = row.ferryKm ? input.ferry : 0
  const ground = id => input[id + 'Fare'] == null && quoted(id) != null ? quoted(id) :
    publicFare(row, id, input[id + 'Fare'])
  const fares = { car: car == null ? null : car + ferry, plane: flight?.total ?? null,
    train: ground('train'), bus: ground('bus') }
  const road = mode === 'car' ? car : 0
  const tickets = mode === 'car' ? ferry : fares[mode]
  const fee = feeEUR(row, option, input.now)
  const estimatedFlight = mode === 'plane' && !active.manual && !active.quote
  const dates = mode === 'plane' ? flight.dates : null
  const lodging = stayOptions(row, days, stay, group.count, dates, input)
  const chosen = lodging?.chosen
  const commute = q => venueTravel(row, q, days, group, mode, input, eurRates.PLN)
  for (const w of lodging?.windows ?? []) {
    for (const q of w.offers) q.commute = commute(q)
  }
  const venue = chosen?.commute ?? commute()
  const unknownStay = !chosen && !stay && nights > 0 && group.nightly == null
  const room = chosen ? chosen.eur / group.count : stay ? 0 : nights * (input.room ?? 0)
  const extension = (chosen ? dates?.extraFood : dates?.extraStay) ?? 0
  // Multiply unrounded allocations, so three shares of a €100 room still total €100.
  const travel = mode === 'plane' ? flight.airfare + flight.access + flight.transfer + flight.parking : fares[mode] ?? 0
  const groupRoom = chosen?.eur ?? (group.nightly ?? 0) * ((stay ? 0 : nights) + (dates?.extraDays ?? 0))
  const groupTotal = cents(groupRoom + venue.total + group.count * ((fee ?? 0) + travel + food + input.extra +
    (mode === 'plane' ? flight.dates?.extraFood ?? 0 : 0)))
  const total = cents(groupTotal / group.count)
  return { days, nights, board, fee, road, tickets, mode, fares, flight, offers, departures, roundKm, food, room, stay, meals,
    extra: input.extra, extension, total, group, groupRoom, groupTotal, unknownStay, lodging,
    estimatedFlight, venue, complete: !venue.incomplete && !estimatedFlight && !unknownStay && fee != null && fares[mode] != null }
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
