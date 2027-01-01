// Approximate one-way road distances in km, OSRM / OpenStreetMap, 31 Dec 2026.
// Airports are planning examples, not a claim that a route operates on the event dates.
export const airports = {
  RIX: { name: 'Rīga', km: 230 },
  VNO: { name: 'Vilnius', km: 180 },
  KUN: { name: 'Kaunas', km: 197 },
}

const arrivals = {
  'Amsterdam': ['AMS', 'Amsterdam', 22],
  'Wagrain': ['SZG', 'Salzburg', 69],
  'Wałcz': ['POZ', 'Poznań', 125],
  'Górki Wielkie': ['KRK', 'Kraków', 114],
  'České Budějovice': ['PRG', 'Praha', 169],
  'Szklarska Poręba': ['WRO', 'Wrocław', 132],
  'Leipzig': ['BER', 'Berlin', 194],
  'Nazaré': ['LIS', 'Lisboa', 118],
  'Zakopane': ['KRK', 'Kraków', 114],
  'Jastrowie': ['POZ', 'Poznań', 141],
  'Reims': ['CDG', 'Paris', 138],
  'Poronin': ['KRK', 'Kraków', 108],
  'Władysławowo': ['GDN', 'Gdańsk', 59],
  'Brno': ['VIE', 'Wien', 146],
  'Alicante': ['ALC', 'Alicante', 15],
  'Camp de Mar': ['PMI', 'Palma', 38],
  'Lignano Sabbiadoro': ['VCE', 'Venezia', 95],
  'Peniche': ['LIS', 'Lisboa', 97],
  'Empuriabrava': ['BCN', 'Barcelona', 168],
  'Hersonissos': ['HER', 'Heraklion', 23],
  'Kalamitsi': ['SKG', 'Thessaloniki', 146],
  'Heidelberg': ['FRA', 'Frankfurt', 82],
  'Split': ['SPU', 'Split', 24],
  'Siófok': ['BUD', 'Budapest', 136],
  'York': ['MAN', 'Manchester', 136],
  'Przedbórz': ['WAW', 'Warszawa', 180],
  'Lahti': ['HEL', 'Helsinki', 99],
}

export function flightEstimate(row, input, days) {
  // Calendar updates can add an airport for a new city without changing application code.
  const destination = row.arrival ?? arrivals[row.city]
  if (!Array.isArray(destination)) return null
  const [arrival, name, km] = destination
  if (!/^[A-Z]{3}$/.test(arrival) || !name || !Number.isFinite(km) || km < 0) return null
  const departure = Object.hasOwn(airports, input.airport) ? input.airport : 'RIX'
  const originKm = airports[departure].km
  const carShare = input.carShare ?? 1 / Math.max(1, Math.floor(input.people))
  // A quoted fare to the terminal replaces both fuel and airport parking.
  const drives = input.toAirport == null
  const access = drives ? 2 * originKm * input.consumption / 100 * input.fuel * carShare : 2 * input.toAirport
  const parking = drives ? days * input.parking * carShare : 0
  const transfer = 2 * (input.fromAirport ?? Math.max(5, km * 0.20))
  const airfare = input.airfare
  const total = access + parking + airfare + transfer
  return { departure, originKm, arrival, name, km, access, parking, drives, airfare, transfer, total }
}
