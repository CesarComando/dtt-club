// Quotes belong to an exact return journey. Never carry them across a move,
// a partial package, an airport change, or a missed weekly price refresh.
const week = 7 * 86400000
const positive = value => Number.isFinite(value) && value > 0
const cents = value => Math.round(value * 100) / 100
const link = url => /^https:\/\/[a-z\d.-]+\//i.test(url)
const leg = l => typeof l?.line === 'string' && l.line.length > 0 &&
  /^(?:[01]\d|2[0-3]):[0-5]\d–(?:[01]\d|2[0-3]):[0-5]\d$/.test(l.time)
const ground = l => leg(l) && positive(l.eur) && link(l.url)
const localDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Riga' })
const shift = (date, offset) => new Date(Date.parse(date) + offset * 86400000).toISOString().slice(0, 10)

export function flightWindows(row, flight, days, rates, now = Date.now()) {
  const end = row.end || row.date
  if (!flight || !/^\d{4}-\d\d-\d\d$/.test(row.date) ||
      days !== (Date.parse(end) - Date.parse(row.date)) / 86400000 + 1) return []
  const today = localDay.format(now)
  // These days are outside the package, even when it includes meals and accommodation.
  return [[0, 0], [1, 0], [0, 1], [1, 1]].map(([early, late]) => {
    const depart = shift(row.date, -early)
    const returnOn = shift(end, late)
    const extraDays = early + late
    const parkingDays = days + extraDays
    const extraParking = cents(flight.parking / days * extraDays)
    const unknownStay = extraDays > 0 && rates.room == null
    const extraRoom = (rates.room ?? 0) * extraDays
    const extraFood = cents(rates.food * extraDays)
    return { depart, returnOn, extraDays, extraRoom, extraFood, extraParking, parkingDays, unknownStay,
      search: flightSearch(flight, depart, returnOn) }
  }).filter(w => w.depart >= today)
}

export function ticketOptions(row, flight, days, quotes, now = Date.now(), windows = []) {
  const snapshot = quotes?.[row.id]
  if (!snapshot || !row.city || row.km === 0 || !/^\d{4}-\d\d-\d\d$/.test(row.date) ||
      row.city !== snapshot.city || row.country !== snapshot.country || row.date !== snapshot.date ||
      row.end !== snapshot.end || !Array.isArray(snapshot.offers) ||
      days !== (Date.parse(row.end || row.date) - Date.parse(row.date)) / 86400000 + 1) return []
  const today = localDay.format(now)
  if (row.date <= today) return []

  const items = []
  const { separate } = snapshot
  for (const q of snapshot.offers) {
    const checked = q.checked ?? snapshot.checked
    const age = now - Date.parse(checked)
    if (!(age >= 0 && age < week) || q.separate) continue
    if (q.mode === 'plane') {
      if (separate || !flight || flight.departure !== q.from || flight.arrival !== q.to ||
          !leg(q.out) || !leg(q.back) || !link(q.url)) continue
      const depart = q.out.date ?? row.date
      const returnOn = q.back.date ?? row.end ?? row.date
      if (depart <= today || q.out.nextDay) continue
      const dates = windows.find(w => w.depart === depart && w.returnOn === returnOn)
      const shifted = depart !== row.date || returnOn !== (row.end || row.date)
      if (shifted && !dates) continue
      if (q.url.startsWith('https://www.kayak.com/flights/') &&
          q.url.split('?')[0] !== flightSearch(flight, depart, returnOn).split('?')[0]) continue
      const converted = positive(q.usd) && positive(q.usdRate) && link(q.rateUrl)
      const base = converted ? cents(q.usd / q.usdRate) : q.eur
      if (!positive(base) || (q.usd != null && !converted)) continue
      // The allowance and any extra charge cover every leg, including self-transfers.
      // A quote with the one-bag search filter alone does not establish a weight.
      const bagReady = !q.bagEstimate && Number.isFinite(q.bagKg) && q.bagKg >= 20 &&
        q.smallBag === true && link(q.bagUrl) && Number.isFinite(q.bagEur) && q.bagEur >= 0
      const fare = cents(base + (bagReady ? q.bagEur : 0))
      const parkingDays = (dates?.parkingDays ?? days) + (q.back.nextDay ? 1 : 0)
      const parking = flight.parking / days * parkingDays
      const cost = cents(fare + flight.access + parking + flight.transfer)
      const extraStay = cents((dates?.extraRoom ?? 0) + (dates?.extraFood ?? 0))
      items.push({ ...q, ...dates, checked, base, bagReady, fare, parking, parkingDays,
        cost, extraStay, adjusted: cents(cost + extraStay) })
    } else if (['train', 'bus'].includes(q.mode)) {
      const out = ground(q.out) ? q.out : null
      const back = ground(q.back) ? q.back : null
      if (!out && !back) continue
      const fare = !separate && out && back ? cents(out.eur + back.eur) : null
      items.push({ mode: q.mode, out, back, checked, fare, cost: fare })
    }
  }
  // Combine independent, separately sold singles only where the editor verified compatibility.
  if (snapshot.mix && !separate) {
    const singles = items.filter(q => q.mode !== 'plane' && q.fare != null)
    const [a] = [...singles].sort((a, b) => a.out.eur - b.out.eur)
    const [b] = [...singles].sort((a, b) => a.back.eur - b.back.eur)
    if (a && a.mode !== b.mode) {
      const fare = cents(a.out.eur + b.back.eur)
      if (fare < Math.min(a.fare, b.fare)) items.push({ mode: 'mix', modes: [a.mode, b.mode],
        out: a.out, back: b.back, checked: Date.parse(a.checked) < Date.parse(b.checked) ? a.checked : b.checked, fare, cost: fare })
    }
  }
  return items.sort((a, b) => (a.adjusted ?? a.cost ?? Infinity) - (b.adjusted ?? b.cost ?? Infinity))
}

function flightSearch(flight, depart, returnOn) {
  const code = flight.departure + '-' + flight.arrival
  return 'https://www.kayak.com/flights/' + code + '/' + depart + '/' + returnOn + '?sort=price_a&fs=bfc%3D1'
}

export function ticketSearch(row, flight) {
  if (!row.city || row.city.includes('/') || row.km === 0 || row.date?.length !== 10) return []
  const train = { LV: ['Vivi', 'https://www.vivi.lv/lv/'], LT: ['LTG Link', 'https://ltglink.lt/en'],
    EE: ['Elron', 'https://elron.ee/en/'], PL: ['PKP', 'https://www.intercity.pl/en/'] }
  const bus = { LV: ['BezRindas', 'https://www.bezrindas.lv/lv/autobusu-biletes'],
    LT: ['Autobusų bilietai', 'https://www.autobusubilietai.lt/en'], EE: ['Tpilet', 'https://www.tpilet.ee/en/'] }
  const links = [
    ['train', ...(train[row.country] || ['Trainline', 'https://www.thetrainline.com/'])],
    ['bus', ...(bus[row.country] || ['FlixBus', 'https://www.flixbus.co.uk/'])],
  ]
  if (flight) {
    const code = flight.departure + '-' + flight.arrival
    links.push(['plane', code, flightSearch(flight, row.date, row.end || row.date)])
  }
  return links
}
