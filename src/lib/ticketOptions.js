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

export function ticketOptions(row, flight, days, quotes, now = Date.now()) {
  const snapshot = quotes?.[row.id]
  if (!snapshot || !row.city || row.km === 0 || !/^\d{4}-\d\d-\d\d$/.test(row.date) ||
      row.city !== snapshot.city || row.country !== snapshot.country || row.date !== snapshot.date ||
      row.end !== snapshot.end || !Array.isArray(snapshot.offers) ||
      days !== (Date.parse(row.end || row.date) - Date.parse(row.date)) / 86400000 + 1) return []
  const age = now - Date.parse(snapshot.checked)
  if (!(age >= 0 && age < week) || row.date <= localDay.format(now)) return []

  const items = []
  const { checked, separate } = snapshot
  for (const q of snapshot.offers) {
    if (q.mode === 'plane') {
      if (separate || !flight || flight.departure !== q.from || flight.arrival !== q.to ||
          !leg(q.out) || !leg(q.back) || !link(q.url)) continue
      const converted = positive(q.usd) && positive(q.usdRate) && link(q.rateUrl)
      const base = converted ? cents(q.usd / q.usdRate) : q.eur
      if (!positive(base) || (q.usd != null && !converted)) continue
      // The allowance and any extra charge cover every leg, including self-transfers.
      // A quote with the one-bag search filter alone does not establish a weight.
      const bagReady = !q.bagEstimate && Number.isFinite(q.bagKg) && q.bagKg >= 20 &&
        q.smallBag === true && link(q.bagUrl) && Number.isFinite(q.bagEur) && q.bagEur >= 0
      const fare = cents(base + (bagReady ? q.bagEur : 0))
      const parking = q.back.nextDay ? flight.parking * (days + 1) / days : flight.parking
      items.push({ ...q, checked, base, bagReady, fare, parking,
        cost: cents(fare + flight.access + parking + flight.transfer) })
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
        out: a.out, back: b.back, checked, fare, cost: fare })
    }
  }
  return items.sort((a, b) => (a.cost ?? Infinity) - (b.cost ?? Infinity))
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
    const dates = row.date + '/' + (row.end || row.date)
    links.push(['plane', code, 'https://www.kayak.com/flights/' + code + '/' + dates + '?sort=price_a&fs=bfc%3D1'])
  }
  return links
}
