import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { selectSchedule } from '../src/lib/balticSchedule.js'
import { ticketOptions, ticketSearch } from '../src/lib/ticketOptions.js'
import { estimate } from '../src/lib/tripBudget.js'

const data = JSON.parse(readFileSync(new URL('../src/data/baltic2027.json', import.meta.url)))
const view = (group, options) => selectSchedule(data, { group, ...options })
const find = (group, id) => view(group).events.filter(e => e.id === id)
test('IDs and event/date/city keys are unique', () => {
  const rows = view('all').events
  assert.equal(new Set(rows.map(e => e.id)).size, rows.length)
  assert.equal(new Set(rows.map(e => [e.date, e.name, e.city].join('|'))).size, rows.length)
})
test('exact dates first, both sections chronological', () => {
  const keys = data.events.map(e => (e.date.length === 7 ? '1' : '0') + e.date)
  assert.deepEqual(keys, [...keys].sort())
})
test('BCS 8 is listed once in each applicable group', () => {
  for (const g of ['all', 'mat', 'ring', 'mma']) assert.equal(find(g, 'dtt-2').length, 1)
})
test('free and unknown fees stay distinct', () => {
  assert.equal(find('ring', 'dtt-2')[0].fee, '0 €')
  assert.equal(find('ring', 'ring-0')[0].fee, undefined)
})
test('exclusive MMA and boxing events are not grappling entries', () => {
  assert.equal(find('mat', 'dtt-5').length + find('mat', 'ring-0').length, 0)
})
test('an unknown programme does not imply a discipline', () => {
  for (const group of ['mat', 'ring', 'mma']) assert(view(group).events.every(e => e.sports.length))
})
test('K-1 includes WAKO and non-WAKO fights', () => {
  const k1 = view('ring', { sport: 'k1' }).events
  assert(k1.some(e => e.wako) && k1.some(e => !e.wako))
  assert(view('ring', { sport: 'wako' }).events.every(e => e.wako))
})
test('tournaments spanning two months appear in both', () => {
  for (const month of ['09', '10']) assert(view('ring', { month }).events.some(e => e.id === 'ring-29'))
})
test('open mats include regular weekly times and one-off dates', () => {
  const { events, mats } = view('mat', { format: 'mats' })
  assert.equal(events.length, 0)
  assert(mats.some(m => m.dates.length) && mats.some(m => m.weekly.length))
})
test('January visits do not repeat in February', () => {
  const { mats } = view('mat', { month: '02' })
  assert(mats.every(m => (m.weekly.length || m.monthlyDate) && !m.dates.length))
  assert(!mats.some(m => m.name === 'Estum Jiu-Jitsu'))
})
test('competitions filter removes camps, shows and open mats', () => {
  const { events, mats } = view('all', { format: 'competitions' })
  assert(events.every(e => !e.kind))
  assert.equal(mats.length, 0)
})
test('all external links use https', () => {
  for (const e of [...data.events, ...data.mats]) {
    for (const url of [e.url, e.registration, e.extra].filter(Boolean)) assert.equal(new URL(url).protocol, 'https:')
  }
})
test('Satori appears only on each last Saturday, at local time', () => {
  const dates = ['30.01', '27.02', '27.03', '24.04', '29.05', '26.06',
    '31.07', '28.08', '25.09', '30.10', '27.11', '25.12']
  for (const date of dates) {
    const { mats } = view('mat', { country: 'LV', sport: 'bjj', format: 'mats', month: date.slice(3) })
    const found = mats.filter(m => m.id === 'satori-dojo')
    assert.equal(found.length, 1)
    assert.equal(found[0].lastSaturday, '12:00–14:00')
    assert.equal(found[0].monthlyDate, date)
    assert.deepEqual(found[0].weekly, [])
  }
})
test('Riga sparring camp shows once under each format, never as a competition', () => {
  const match = format => view('ring', { format, sport: 'k1', country: 'LV', month: '01' })
    .events.filter(e => e.id === 'training-berserk-riga')
  for (const format of ['', 'camps', 'sparring']) {
    const events = match(format)
    assert.equal(events.length, 1)
    assert.equal(events[0].end, '2027-01-10')
    assert.equal(events[0].fee, undefined)
    assert.ok(readFileSync(new URL('../public/' + events[0].poster, import.meta.url)).length)
  }
  for (const format of ['competitions', 'seminars', 'mats']) assert.equal(match(format).length, 0)
})
test('country, month and sport combine for camps, seminars and sparring', () => {
  const camps = view('all', { format: 'camps' })
  assert(camps.events.every(e => e.kind === 'camp'))
  assert(!camps.mats.length)
  const poland = view('mma', { format: 'camps', country: 'PL', month: '01' })
  assert(poland.events.some(e => e.name === 'MMA Polska'))
  assert(poland.events.every(e => e.country === 'PL' && e.sports.includes('mma')))
  const february = view('mat', { format: 'camps', country: 'PL', sport: 'grappling', month: '02' })
  assert(february.events.some(e => e.id === 'training-piranha' && e.city === 'Władysławowo'))
  for (const month of ['01', '02']) {
    assert(view('ring', { sport: 'boxing', country: 'PL', month, format: 'camps' })
      .events.some(e => e.id === 'training-wyczyn'))
  }
  const seminar = view('mat', { country: 'LV', format: 'seminars', sport: 'grappling' })
  assert(seminar.events.some(e => e.id === 'training-shay-riga'))
  assert(!seminar.mats.length)
  const sparring = view('ring', { country: 'LT', format: 'sparring', sport: 'wako' })
  assert(sparring.events.some(e => e.id === 'training-winter-vilnius'))
  assert(!view('all', { format: 'sparring' }).mats.length)
})
test('Baltic and single-country filters include both events and mat schedules', () => {
  for (const country of ['baltic', 'LV', 'LT', 'EE']) {
    const { events, mats } = view('all', { country })
    const codes = country === 'baltic' ? ['LV', 'LT', 'EE'] : [country]
    assert(events.length && mats.length)
    assert([...events, ...mats].every(e => codes.includes(e.country)))
  }
  assert(!view('all', { country: 'PL' }).mats.length)
})
test('return drive is shared, lodging and meals are charged per traveller', () => {
  const q = { format: 'camps', country: 'PL', sport: 'grappling', month: '02' }
  const camp = settings => view('mat', { ...q, settings }).events.find(e => e.id === 'training-piranha')
  const { trip } = camp({ people: 4 })
  assert.equal(trip.days, 4)
  assert.equal(trip.nights, 3)
  assert.equal(trip.roundKm, 1580)
  assert.equal(Math.round(trip.road), 52)
  assert.equal(trip.food, 80)
  assert.equal(trip.room, 105)
  assert.equal(Math.round(trip.total), 237)
  assert.equal(trip.complete, false)
  assert.equal(camp({ people: 2 }).trip.road, 2 * trip.road)
  assert.equal(view('mat', { ...q, maxTotal: '5000' }).events.length, 0)
  assert.equal(view('mat', { ...q, maxFee: '0' }).events.length, 0)
  assert(view('all', { maxFee: '0' }).events.some(e => e.id === 'dtt-2'))
})
test('combined limits respect packages, currency and included expenses', () => {
  const q = { format: 'camps', sport: 'bjj', country: 'LT', start: '2027-01-30', end: '2027-02-01', maxKm: '302' }
  const full = view('mat', q).events[0].trip
  assert.equal(full.room + full.food, 0)
  assert.equal(full.fee, 225)
  assert.equal(Math.round(full.total), 245)
  const offer = view('mat', { ...q, maxTotal: '120', maxFee: '100' }).events[0].trip
  assert.equal(offer.days, 1)
  assert.equal(offer.fee, 100)
  assert.equal(offer.food, 0)
  assert.equal(view('mat', { ...q, maxKm: '301' }).events.length, 0)
  const mma = view('mma', { format: 'camps', country: 'PL', month: '02', maxFee: '430' }).events[0]
  assert.equal(Math.round(mma.trip.fee), 428)
  assert.equal(mma.trip.food + mma.trip.room, 0)
})
test('weekly and monthly mats respect dates, including single-day windows', () => {
  const day = n => view('mat', { format: 'mats', country: 'LV', start: n, end: n }).mats
  assert(day('2027-01-30').some(m => m.id === 'satori-dojo'))
  assert(!day('2027-01-23').some(m => m.id === 'satori-dojo'))
  assert(!day('2027-01-25').length)
  assert(!view('all', { start: '2027-05-08', end: '2027-05-07' }).events.length)
})
test('distance, fee and total sort low to high, unknown values last', () => {
  for (const sort of ['km', 'fee', 'total']) {
    const keys = view('all', { sort }).events.map(e => (sort === 'km' ? e.km :
      sort === 'fee' ? e.trip.fee : e.trip.complete ? e.trip.total : null) ?? Infinity)
    assert.deepEqual(keys, [...keys].sort((a, b) => a - b))
  }
})
test('long trips use a flight and both transfers, shorter ones retain their ground costs', () => {
  const camps = view('all', { format: 'camps' }).events
  const italy = camps.find(e => e.id === 'training-lignano')
  assert.equal(italy.trip.mode, 'plane')
  assert.equal(italy.trip.flight.departure, 'RIX')
  assert.equal(italy.trip.flight.arrival, 'VCE')
  assert.equal(italy.trip.flight.parking, 6)
  assert.equal(italy.trip.flight.transfer, 38)
  assert.equal(italy.trip.tickets, 15.18 + 6 + 200 + 38)
  assert.equal(italy.trip.road, 0)
  assert.equal(italy.plans[1].food + italy.plans[1].room, 0)
  const lahti = camps.find(e => e.id === 'training-globe-lahti')
  assert.equal(lahti.trip.roundKm, 1202)
  assert.equal(lahti.trip.tickets, 90)
  assert(camps.every(e => e.age === 'DTT 16+' && e.km > 0))
})
test('train and bus return fares do not divide by passengers or add fuel', () => {
  const trip = settings => view('all', { format: 'camps', country: 'LV', settings }).events[0].trip
  const train = trip({ transport: 'train', people: 2 })
  assert.equal(train.tickets, 19.8)
  assert.equal(train.road, 0)
  assert.equal(train.total, 149.8)
  const bus = trip({ transport: 'bus', busFare: 13.5, people: 4 })
  assert.equal(bus.tickets, 27)
  assert.equal(bus.total, 157)
  assert(!bus.complete)
  assert.equal(trip({ transport: 'bus' }).tickets, 26.76)
  assert.equal(trip({ transport: 'train', trainFare: 12.75 }).tickets, 25.5)
})
test('public transport changes trip limits and replaces long-haul allowance', () => {
  const limits = { format: 'seminars', maxTotal: '76', country: 'LV' }
  assert(view('all', { ...limits, settings: { transport: 'train' } }).events.length)
  assert(!view('all', { ...limits, settings: { transport: 'bus' } }).events.length)
  const overseas = view('mat', { format: 'camps', country: 'GB', settings: { transport: 'train', trainFare: 99 } })
  assert.equal(overseas.events[0].trip.tickets, 198)
  assert.equal(overseas.events[0].trip.road, 0)
})
test('shared airport access, parking and transfer count only once for a return trip', () => {
  const trip = settings => view('mat', { format: 'camps', country: 'PL', sport: 'grappling',
    month: '02', settings: { transport: 'plane', ...settings } }).events[0].trip
  const r = trip({ airport: 'VNO', people: 2, fuel: 2, consumption: 10, parking: 5, airfare: 120 })
  assert.equal(r.flight.arrival, 'GDN')
  assert.equal(r.flight.access, 36)
  assert.equal(r.flight.parking, 10)
  assert.equal(r.flight.transfer.toFixed(2), '23.60')
  assert.equal(r.tickets.toFixed(2), '189.60')
  assert.equal(r.total.toFixed(2), '374.60')
  assert.equal(r.complete, false)
  const ticket = trip({ airport: 'KUN', toAirport: 12, fromAirport: 0, airfare: 99 })
  assert.equal(ticket.flight.originKm, 197)
  assert.equal(ticket.flight.parking, 0)
  assert.equal(ticket.tickets, 123)
  assert.equal(ticket.road, 0)
})
test('camp coverage, estimates and total filter respect flight changes', () => {
  const camps = view('all', { format: 'camps' }).events
  assert(camps.filter(e => e.km > 600).every(e => e.trip.flight?.km > 0))
  const q = { format: 'camps', country: 'IT', maxTotal: '600',
    settings: { transport: 'plane', airfare: 80, toAirport: 10, fromAirport: 20 } }
  assert.equal(view('mat', q).events.length, 1)
  assert.equal(view('mat', { ...q, settings: { ...q.settings, airfare: 120 } }).events.length, 0)
  const riga = view('all', { format: 'camps', country: 'LV', settings: q.settings }).events[0].trip
  assert.equal(riga.mode, 'car')
  assert.equal(riga.flight, null)
})
test('a calendar entry can supply the arrival airport and transfer distance for a new city', () => {
  const row = { date: '2027-01-03', km: 1800, city: 'Test city', arrival: ['AMS', 'Amsterdam', 50], fee: '0 €' }
  const result = selectSchedule({ year: 2027, events: [row], mats: [] }, { group: 'all' })
  const trip = result.events[0].trip
  assert.equal(trip.mode, 'plane')
  assert.equal(trip.flight.transfer, 20)
})

const quotes = JSON.parse(readFileSync(new URL('../src/data/ticketOffers2027.json', import.meta.url)))
const now = Date.parse('2026-12-31T22:00:00+02:00')
const weekend = { id: 'test', country: 'LV', city: 'Rīga', date: '2027-01-08', end: '2027-01-10', km: 223, fee: '10 €' }
const leg = eur => ({ time: '10:00–13:00', line: 'Sample', url: 'https://www.vivi.lv/lv/', eur })
const mock = { ...weekend, checked: '2026-12-31T21:00:00+02:00', mix: true, offers: [
  { mode: 'train', out: leg(8.9), back: leg(8.9) },
  { mode: 'bus', out: leg(12), back: leg(7) },
] }
const settings = { quotes: { test: mock }, now, transport: 'train' }

test('weekly fare records match their actual event and use public ticket links', () => {
  for (const [id, q] of Object.entries(quotes)) {
    const row = data.events.find(e => e.id === id)
    assert(row && row.date === q.date && row.end === q.end && row.city === q.city && row.country === q.country, id)
    assert(Number.isFinite(Date.parse(q.checked)))
    for (const offer of q.offers) {
      const airport = offer.mode === 'plane' ? offer.from : 'RIX'
      const p = estimate(row, { quotes, now: Date.parse(q.checked), airport })
      const item = p.offers.find(t => t.mode === offer.mode && (t.mode !== 'plane' ||
        (t.from === offer.from && t.out.time === offer.out.time && t.back.time === offer.back.time)))
      assert(item && (item.out || item.back), id)
      if (!q.separate) assert(item.fare > 0)
      if (offer.mode === 'plane') {
        if (offer.bagKg != null) assert(item.bagReady, id)
        if (offer.bagEstimate) assert(!item.bagReady, id)
        if (new URL(offer.url).hostname === 'www.kayak.com') {
          assert.equal(new URL(offer.url).pathname, '/flights/' + offer.from + '-' + offer.to + '/' + row.date + '/' + (row.end || row.date))
        }
      }
      for (const url of [offer.out?.url, offer.back?.url, offer.url, offer.rateUrl, offer.bagUrl].filter(Boolean)) {
        const u = new URL(url)
        assert(u.protocol === 'https:' && !u.username && !u.password)
        assert(!/token|session|signature|affiliate/i.test(u.search))
      }
    }
  }
})
test('compares singles and counts the correct return journey once, including in price filters', () => {
  const p = estimate(weekend, settings)
  assert.deepEqual(p.offers.map(t => [t.mode, t.cost]), [['mix', 15.9], ['train', 17.8], ['bus', 19]])
  assert.equal(p.total, 157.8)
  const filtered = transport => selectSchedule({ year: 2027, events: [weekend], mats: [] },
    { group: 'all', settings: { ...settings, transport }, maxTotal: 158 }).events
  assert.equal(filtered('train').length, 1)
  assert.equal(filtered('bus').length, 0)
  assert.equal(estimate(weekend, { ...settings, trainFare: 0 }).tickets, 0)
  assert.equal(estimate(weekend, { ...settings, transport: 'bus', busFare: 15 }).tickets, 30)
})
test('expired, future, moved or partial-package quotes never override the estimate', () => {
  for (const row of [{ city: 'Other' }, { country: 'EE' }, { date: '2027-01-07' }, { end: '2027-01-11' }, { km: 0 }]) {
    assert.equal(estimate({ ...weekend, ...row }, settings).offers.length, 0)
  }
  for (const offset of [-1, 7]) {
    assert.equal(estimate(weekend, { ...settings, now: now + offset * 86400000 }).tickets, 19.8)
  }
  assert.equal(estimate(weekend, settings, { days: 2 }).offers.length, 0)
  assert.equal(ticketSearch({ ...weekend, date: '2027-01' }).length, 0)
  assert.equal(ticketSearch({ ...weekend, km: 0 }).length, 0)
})
test('one-way or incompatible fares stay separate and cannot win a return comparison', () => {
  const broken = { ...mock, offers: [{ mode: 'train', out: leg(7), back: { ...leg(6), url: 'javascript:bad' } }] }
  for (const snap of [broken, { ...mock, separate: true }]) {
    const items = ticketOptions(weekend, null, 3, { test: snap }, now)
    assert(items.length && items.every(q => q.cost === null && q.mode !== 'mix'))
  }
})
test('flight uses exact dates and airports, includes both transfers once and respects manual prices', () => {
  const row = { ...weekend, arrival: ['GDN', 'Gdańsk', 59] }
  const offer = { mode: 'plane', from: 'RIX', to: 'GDN', usd: 125, usdRate: 1.25, out: leg(), back: leg(),
    url: 'https://www.kayak.com/', rateUrl: 'https://www.ecb.europa.eu/' }
  const input = { ...settings, transport: 'plane', quotes: { test: { ...mock, offers: [offer] } } }
  const p = estimate(row, input)
  assert.equal(p.flight.airfare, 100)
  assert.equal(p.offers[0].cost, 143.28)
  assert.equal(p.tickets.toFixed(2), '143.28')
  const night = { ...offer, back: { ...offer.back, nextDay: true } }
  const next = { ...input, quotes: { test: { ...mock, offers: [night] } } }
  const late = estimate(row, next)
  assert.equal(late.flight.parkingDays, 4)
  assert.equal(late.tickets, 144.78)
  assert.equal(estimate(row, { ...next, toAirport: 10 }).flight.parking, 0)
  assert.equal(estimate(row, { ...input, airfare: 140 }).flight.airfare, 140)
  const vno = estimate(row, { ...input, airport: 'VNO' })
  assert.equal(vno.offers.length, 0)
  assert.equal(vno.flight.airfare, 200)
  assert.match(ticketSearch(row, vno.flight)[2][2], /VNO-GDN\/2027-01-08\/2027-01-10/)
})

const compareRow = { ...weekend, arrival: ['GDN', 'Gdańsk', 59] }
const quotedAir = (from, eur, extra) => ({
  mode: 'plane', from, to: 'GDN', eur, out: leg(), back: leg(), url: 'https://www.kayak.com/',
  smallBag: true, bagKg: 20, bagEur: 0, bagUrl: 'https://www.lot.com/', ...extra,
})
const compareFlights = (offers, options) => estimate(compareRow, {
  ...settings, transport: 'plane', quotes: { test: { ...mock, offers } }, ...options,
})
test('compares RIX, VNO and KUN with the same bag and both transfers, not just the ticket', () => {
  const sources = [quotedAir('RIX', 100), quotedAir('VNO', 102, { bagKg: 23 }), quotedAir('KUN', 82, { bagEur: 30 })]
  const p = compareFlights(sources)
  assert.deepEqual(p.departures.map(d => d.flight.departure), ['VNO', 'RIX', 'KUN'])
  assert.deepEqual(p.departures.map(d => d.price), [141.98, 143.28, 153.1])
  assert.equal(p.departures[0].saving, 1.3)
  assert.equal(p.tickets, 143.28)
  const k = compareFlights(sources, { airport: 'KUN' })
  assert.equal(k.tickets, 153.1)
  assert.equal(k.flight.airfare, 112)
  assert.equal(k.departures[2].flight.transfer, 23.6)
  assert.equal(k.departures[2].flight.parking, 4.5)
})
test('no saving for missing, low-weight, unverified or equal fares', () => {
  for (const extra of [{ smallBag: false }, { bagKg: 10 }, { bagEur: undefined }, { bagEstimate: true },
    { bagUrl: 'javascript:bad' }]) {
    const p = compareFlights([quotedAir('RIX', 10, extra), quotedAir('VNO', 102)])
    assert.equal(p.departures[0].flight.departure, 'VNO')
    assert.equal(p.departures[1].ready, false)
    assert.equal(p.departures[2].price, null)
    assert(p.departures.every(d => !d.saving))
  }
  const p = compareFlights([quotedAir('RIX', 100), quotedAir('VNO', 103.3)])
  assert(p.departures.every(d => !d.saving))
})
test('airport overrides are independent and an overnight return only adds parking to that option', () => {
  const airportFares = [quotedAir('VNO', 160, { back: { ...leg(), nextDay: true } }), quotedAir('KUN', 180)]
  const p = compareFlights(airportFares, { airfare: 140, toAirport: 10, parking: 60,
    byAirport: { KUN: { parking: 8, airfare: 150 } } })
  const at = code => p.departures.find(d => d.flight.departure === code)
  assert.equal(at('RIX').price, 183.6)
  assert.equal(at('VNO').flight.parking, 6)
  assert.equal(at('KUN').flight.parking, 6)
  assert.equal(at('KUN').price, 192.6)
  assert.equal(at('RIX').flight.parking, 0)
  assert.equal(at('RIX').manual, true)
  assert.equal(at('VNO').manual, false)
  assert(p.departures.every(d => ticketSearch(compareRow, d.flight)[2][2].includes('fs=bfc%3D1')))
})
