// A daily rate is charged once per car, even with multiple return trips.
const cents = v => Math.round(v * 100) / 100
export function venueTravel(row, offer, days, group, transport, input, plnRate) {
  const snapshot = input.stays?.[row.id]
  const source = snapshot?.city === row.city && snapshot.country === row.country &&
    snapshot.date === row.date && snapshot.end === row.end && row.address && snapshot.venue === row.address
    ? snapshot : null
  const route = source?.routes?.[offer?.slug]
  const prefix = 'venue.' + row.id + '.' + (offer?.slug ?? 'manual') + '.'
  const raw = field => input.venue?.[prefix + field] ?? ''
  const read = (field, fallback) => raw(field) === '' ? fallback : Number(raw(field))
  const mode = raw('mode') || (offer ? transport === 'car' ? 'car' : 'transit' : '')
  const visits = Math.min(days, Math.max(1, Math.floor(read('days', days))))
  const rounds = Math.max(1, Math.floor(read('rounds', 1)))
  const out = read('out', route?.out)
  const back = read('back', route?.back)
  const dailyKm = out == null || back == null ? null : (out + back) * rounds
  const tariff = source?.parkingPLN == null ? null : cents(source.parkingPLN / plnRate)
  const parking = read('parking', tariff)
  const fare = read('fare', source?.ticket)
  const car = mode === 'car'
  const transit = mode === 'transit'
  const fuel = car && dailyKm != null ? dailyKm * input.consumption / 100 * input.fuel * group.cars : 0
  const park = car ? (parking ?? 0) * group.cars : 0
  const daily = cents(fuel + park + (transit ? (fare ?? 0) * group.count * rounds * 2 : 0))
  const incomplete = car ? dailyKm == null || parking == null : transit && fare == null
  const known = car ? dailyKm != null || parking != null : !incomplete
  const total = cents(daily * visits)
  const url = route && 'https://www.google.com/maps/dir/?' + new URLSearchParams({
    api: 1, origin: [route.origin, row.city, row.country].join(', '),
    destination: [row.address, row.city, row.country].join(', '),
    travelmode: car ? 'driving' : transit ? 'transit' : 'walking',
  })
  return { prefix, mode, route, url, visits, rounds, out, back, dailyKm, parking, fare, daily, total,
    incomplete, known, fuel, park, ticketUrl: source?.ticketUrl, parkingUrl: source?.parkingUrl,
    parkingPLN: source?.parkingPLN, tariff, ticket: source?.ticket }
}
