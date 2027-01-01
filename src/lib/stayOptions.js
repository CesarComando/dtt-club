const day = 86400000
const riga = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Riga' })
const english = new Intl.DisplayNames(['en'], { type: 'region' })
const offset = (date, n) => new Date(Date.parse(date) + n * day).toISOString().slice(0, 10)

function links(row, start, end, guests, offer) {
  const hotel = 'https://www.booking.com/'
  const air = 'https://www.airbnb.com/'
  const target = row.city + ', ' + english.of(row.country)
  const booking = new URLSearchParams({ checkin: start, checkout: end, group_adults: guests,
    group_children: 0, no_rooms: offer?.units ?? 1, selected_currency: 'EUR' })
  if (offer?.provider === 'Booking.com') {
    return hotel + 'hotel/' + row.country.toLowerCase() + '/' + offer.slug + '.ru.html?' + booking
  }
  if (offer?.provider === 'Airbnb') {
    return air + 'rooms/' + offer.slug + '?' + new URLSearchParams({ adults: guests,
      check_in: start, check_out: end, currency: 'EUR' })
  }
  const place = encodeURIComponent(target.replace(', ', '--').replaceAll(' ', '-'))
  return {
    booking: hotel + 'searchresults.html?ss=' + encodeURIComponent(target) + '&' + booking + '&order=price',
    airbnb: air + 's/' + place + '/homes?' + new URLSearchParams({ checkin: start, checkout: end,
      adults: guests, currency: 'EUR', 'room_types[]': 'Entire home/apt' }),
  }
}

function validOffer(q, guests, start, end, snapshot, now) {
  const age = now - Date.parse(q?.checked)
  return age >= 0 && age < 7 * day && q.guests === guests &&
    (q.in ?? snapshot.date) === start && (q.out ?? snapshot.end ?? snapshot.date) === end &&
    Number.isFinite(q.eur) && q.eur > 0 && Number.isInteger(q.units) && q.units > 0 &&
    typeof q.name === 'string' && q.name.trim() && typeof q.slug === 'string' &&
    ((q.provider === 'Booking.com' && /^[a-z0-9-]+$/.test(q.slug)) ||
      (q.provider === 'Airbnb' && /^\d+$/.test(q.slug) && q.units === 1))
}

export function stayOptions(row, days, included, guests, dates, settings = {}) {
  const end = row.end || row.date
  if (!row.id || !row.city || row.city.includes('/') || !/^[A-Z]{2}$/.test(row.country) ||
      row.km === 0 || !/^\d{4}-\d\d-\d\d$/.test(row.date) ||
      days !== (Date.parse(end) - Date.parse(row.date)) / day + 1) return null
  const now = settings.now ?? Date.now()
  const today = riga.format(now)
  const snapshot = settings.stays?.[row.id]
  const records = snapshot?.date === row.date && snapshot.end === row.end && snapshot.city === row.city &&
    snapshot.country === row.country && Array.isArray(snapshot.offers) ? snapshot.offers : []
  const from = dates?.depart ?? row.date
  const to = dates?.returnOn ?? end
  // A package covers the nights between start and end. Only search outside it.
  const ranges = included ? [[-1, 0], [0, 1]] : [[0, 0], [-1, 0], [0, 1], [-1, 1]]
  const windows = []
  for (const [early, late] of ranges) {
    const start = offset(included && late ? end : row.date, early)
    const finish = offset(included && early ? row.date : end, late)
    if (start < today || start >= finish) continue
    const offers = records.filter(q => validOffer(q, guests, start, finish, snapshot, now))
      .map(q => ({ ...q, url: links(row, start, finish, guests, q),
        key: [guests, start, finish, q.provider, q.slug, q.units, q.eur].join('_') }))
      .sort((a, b) => a.eur - b.eur)
    windows.push({ start, finish, nights: (Date.parse(finish) - Date.parse(start)) / day,
      active: !included && from === start && to === finish, offers, ...links(row, start, finish, guests) })
  }
  if (!windows.length) return null
  const chosen = windows.find(w => w.active)?.offers.find(q => q.key === settings.stayPicks?.[row.id])
  return { windows, chosen, included }
}
