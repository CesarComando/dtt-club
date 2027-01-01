import { t } from '../lib/i18n.jsx'
import { airports } from '../lib/flightEstimate.js'
import { defaults } from '../lib/tripBudget.js'
import quotes from '../data/ticketOffers2027.json'

const limits = { maxKm: t('До, км в одну сторону'), maxFee: t('Взнос до, €'), maxTotal: t('Вся поездка до, €') }
const rates = {
  people: t('Человек в машине'), consumption: t('Расход, л/100 км'), fuel: t('Топливо, €/л'),
  food: t('Еда, €/день'), room: t('Жильё, €/ночь'), extra: t('Прочие расходы, €'),
  ferry: t('Паром, €'),
}
const order = { date: t('Раньше'), latest: t('Позже'),
  km: t('Сначала ближе'), fee: t('Ниже взнос'), total: t('Дешевле поездка') }
const transport = { auto: t('Автовыбор'), car: t('Машина'), train: t('Поезд'), bus: t('Автобус'), plane: t('Самолёт') }
const airFields = {
  airfare: t('Перелёт туда и обратно, €'), parking: t('Парковка за сутки, €/авто'),
  toAirport: t('До аэропорта в одну сторону, €'), fromAirport: t('До зала в одну сторону, €'),
}
const ticketFields = { trainFare: t('Поезд в одну сторону, €'), busFare: t('Автобус в одну сторону, €') }
const localFields = ['airfare', 'parking', 'toAirport']
const savedFields = Object.keys(airports).flatMap(code => localFields.map(key => key + code))

export function airportChange(params, current, next) {
  const updates = { airport: next }
  if (current !== next) {
    for (const key of localFields) {
      updates[key + current] = numeric(params, key)
      updates[key] = numeric(params, key + next)
      updates[key + next] = ''
    }
  }
  return updates
}

const numeric = (params, key) => {
  const s = params.get(key)
  if (!s || !/^\d+(\.\d*)?$/.test(s) || !Number.isFinite(Number(s))) return ''
  return s
}
export const resetLimits = { start: '', end: '', maxKm: '', maxFee: '', maxTotal: '', sort: '' }

export function readOptions(params, year) {
  const date = key => {
    const s = params.get(key) || ''
    return s.slice(0, 4) === String(year) && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
      new Date(s).toISOString().slice(0, 10) === s ? s : ''
  }
  const options = { start: date('start'), end: date('end'), settings: { quotes },
    sort: Object.hasOwn(order, params.get('sort')) ? params.get('sort') : '' }
  for (const key of Object.keys(limits)) options[key] = numeric(params, key)
  for (const [key, fallback] of Object.entries(defaults)) {
    const value = numeric(params, key)
    if (key === 'airfare' && value === '') continue
    options.settings[key] = value === '' ? fallback : Number(value)
  }
  options.settings.people = Math.max(1, Math.floor(options.settings.people))
  const mode = params.get('transport')
  options.settings.transport = Object.hasOwn(transport, mode) ? mode : 'auto'
  const airport = params.get('airport')
  options.settings.airport = Object.hasOwn(airports, airport) ? airport : 'RIX'
  options.settings.byAirport = {}
  for (const code of Object.keys(airports)) {
    const saved = {}
    for (const key of localFields) {
      const value = numeric(params, key + code)
      if (value !== '') saved[key] = Number(value)
    }
    options.settings.byAirport[code] = saved
  }
  for (const key of [...Object.keys(ticketFields), 'toAirport', 'fromAirport']) {
    const fare = numeric(params, key)
    if (fare !== '') options.settings[key] = Number(fare)
  }
  return options
}

export function TripControls({ options, change, year, params }) {
  const { settings } = options
  const active = Object.keys(resetLimits).some(k => options[k])
  const fields = (entries, setting = false) => Object.entries(entries).map(([key, label]) =>
    <label key={key}>{label}
      <input type="number" inputMode={key === 'people' ? 'numeric' : 'decimal'} name={key}
        min={key === 'people' ? 1 : 0} step={key === 'people' ? 1 : 'any'}
        value={numeric(params, key)} placeholder={setting ? String(defaults[key] ?? t('По маршруту')) : '—'}
        onChange={e => change({ [key]: e.target.value })} />
    </label>)
  return <div className="bs-planning">
    <details>
      <summary>{t('Даты, расстояние и цена')}{active && ' •'}</summary>
      <div className="bs-fields">
        {['start', 'end'].map(key => <label key={key}>{key === 'start' ? t('С даты') : t('По дату')}
          <input name={key} type="date" min={year+'-01-01'} max={year+'-12-31'} value={options[key]}
            onChange={e => change({ [key]: e.target.value, month: '' })} />
        </label>)}
        {fields(limits)}
        <label>{t('Сортировка')}
          <select name="sort" value={options.sort || 'date'} onChange={e => change({ sort: e.target.value })}>
            {Object.entries(order).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select>
        </label>
      </div>
      <p>{t('Лимиты исключают неизвестные суммы и расстояния. Фильтр по датам исключает события без точного дня.')}</p>
      {active && <button type="button" onClick={() => change(resetLimits)}>{t('Снять ограничения')}</button>}
    </details>
    <details>
      <summary>{t('Расчёт на человека')} · {transport[options.settings.transport]}</summary>
      <div className="bs-modes" role="group" aria-label={t('Транспорт')}>
        {Object.entries(transport).map(([id, label]) => <button key={id} type="button" data-transport={id}
          aria-pressed={options.settings.transport === id} onClick={() => change({ transport: id })}>{label}</button>)}
      </div>
      {['auto', 'plane'].includes(settings.transport) && <fieldset className="bs-air">
        <legend>{t('Авиапоездка')}</legend>
        <div className="bs-fields">
          <label>{t('Аэропорт вылета')}
            <select name="airport" value={settings.airport} onChange={e => change(airportChange(params, settings.airport, e.target.value))}>
              {Object.entries(airports).map(([code, a]) =>
                <option key={code} value={code}>{code} · {a.name}</option>)}
            </select>
          </label>
          {fields(airFields, true)}
        </div>
        <p>{t('Из Даугавпилса')} · {airports[settings.airport].km} {t('км')} · {settings.toAirport == null
          ? t('Машина и парковка на всех') : t('Своя цена до аэропорта, без парковки')}</p>
        <p>{t('Укажите авиабилет сразу в обе стороны с багажом. Для наземных участков введите цену на человека в одну сторону. Обратный путь учтём автоматически.')}</p>
        <p>{t('По умолчанию до вылета считаем топливо и парковку за дни события. После прилёта — 0,20 €/км до города сборов, минимум 5 € за каждую сторону. Если трансфер включён, укажите 0.')}</p>
        <p>{t('Цены билета с багажом, парковки и дороги до аэропорта сохраняются отдельно для каждого аэропорта и применяются ко всей подборке.')}</p>
      </fieldset>}
      <p>{t('Сначала учитываем вашу цену, затем тариф на даты поездки. Если цены нет, используем оценку.')}</p>
      <div className="bs-fields">{fields(rates, true)}{fields(ticketFields, true)}</div>
      <p>{t('Цена билета на поезд или автобус применяется ко всем поездкам в подборке и удваивается. Оставьте поле пустым для оценки по маршруту. Для поезда в Ригу, Вильнюс, Таллин и Валмиеру взяты примеры тарифов. Иначе считаем по расстоянию, поезд 0,09 €/км, автобус 0,06 €/км. Проверьте рейсы, пересадки и переправы.')}</p>
      <p><a href="https://www.1188.lv/satiksme/saraksti/daugavpils/riga/200007/200001" target="_blank" rel="noreferrer">1188 · Daugavpils–Rīga ↗</a> · <a href="https://www.vivi.lv/" target="_blank" rel="noreferrer">Vivi ↗</a></p>
      <p>{t('Автовыбор предлагает самолёт свыше 1 500 км. Вручную его можно выбрать и для других городов с указанным аэропортом. Для остальных остаётся машина. Топливо делим на всех в машине, для Лахти добавляем паром.')}</p>
      <p>{t('Оценка за дни мероприятия. Если питание и жильё не подтверждены, закладываем их в бюджет. Дополнительные ночи, платные дороги, страховку и прочую парковку добавьте в прочие расходы. Цены билетов и жилья ориентировочные.')}</p>
      <p>{t('При нескольких тарифах расчёт за полную программу, если лимиты не требуют более короткого варианта. Цены от минимального тарифа. Допуск участников 16–17 лет уточните у организатора.')}</p>
      <p><a href="https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html" target="_blank" rel="noreferrer">ECB 30.12.2026</a> · 1 € ≈ 4.44 PLN / 6.01 BRL · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OSRM © OpenStreetMap</a></p>
      <button type="button" onClick={() => change(Object.fromEntries(['transport', 'airport', ...savedFields, ...Object.keys(airFields), ...Object.keys(ticketFields), ...Object.keys(rates)].map(k => [k, ''])))}>{t('Вернуть исходные значения')}</button>
    </details>
  </div>
}

const euros = value => Math.round(value) + ' €'
export function TripTotal({ trip }) {
  if (trip.fares[trip.mode] == null) return null
  return <span className="bs-estimate">{t('Поездка')} ≈ {euros(trip.total)}
    {(['train', 'bus'].includes(trip.mode) || (trip.mode === 'car' && trip.offers.length > 0)) && ' · ' + transport[trip.mode]}
    {trip.mode === 'plane' && ' · ' + trip.flight.departure + ' ↔ ' + trip.flight.arrival}
    {trip.mode === 'plane' && !trip.departures.find(d => d.active)?.ready && ' · ' + t('Багаж уточнить')}
    {trip.fee == null && ' + ' + t('взнос уточнить')}</span>
}

export function TripDetails({ row }) {
  const p = row.trip
  const f = p.flight
  const included = t('Включено')
  const fare = value => value == null ? t('Уточнить') : value.toFixed(2).replace('.', ',') + ' €'
  const line = (name, value) => <div><span>{name}</span><b>{value}</b></div>
  return <div className="bs-costs">
    <b>{t('Расчёт на человека')} · {p.days} {t('дн.')}</b>
    {line(t('Взнос'), p.fee == null ? t('Уточнить') : euros(p.fee))}
    {p.mode === 'plane' ? <>
      <small>{t('Туда и обратно')} · {airports[f.departure].name} ↔ {f.name}</small>
      {line('Daugavpils ↔ ' + f.departure + ' · 2 × ' + f.originKm + ' ' + t('км'), fare(f.access))}
      {f.drives && line(t('Парковка') + ' · ' + (f.parkingDays ?? p.days) + ' ' + t('дн.'), fare(f.parking))}
      {line(t('Самолёт') + ' · ' + f.departure + ' ↔ ' + f.arrival, fare(f.airfare))}
      {!p.departures.find(d => d.active)?.ready && <small className="bs-alert">{t('Багаж уточнить')}</small>}
      {line(f.arrival + ' ↔ ' + row.city + ' · 2 × ' + f.km + ' ' + t('км'), fare(f.transfer))}
    </> : p.mode === 'car' ? line(t('Топливо') + ' ↔' + (p.roundKm == null ? '' : ' ' + p.roundKm + ' ' + t('км')), fare(p.road)) :
      line(transport[p.mode] + ' ↔', fare(p.tickets))}
    {p.mode === 'car' && row.ferryKm && line(t('Паром') + ' ↔', fare(p.tickets))}
    {line(p.board === 'half' ? t('Еда при полупансионе') : t('Еда'), p.meals ? included : euros(p.food))}
    {p.nights > 0 && line(t('Ночей') + ' · ' + p.nights, p.stay ? included : euros(p.room))}
    {p.extra > 0 && line(t('Прочие расходы'), euros(p.extra))}
    {line(p.complete ? t('Всего') : t('Учтённые расходы'), '≈ ' + euros(p.total))}
    {row.km > 0 && <>
      <small>{t('Дорога туда и обратно · ориентир')}</small>
      {['car', 'train', 'bus'].map(id => <div key={id}>
        <span>{transport[id]}{id === p.mode && ' ✓'}</span><b>≈ {fare(p.fares[id])}</b>
      </div>)}
      {f && line(t('Самолёт с трансферами') + (p.mode === 'plane' ? ' ✓' : ''), '≈ ' + fare(f.total))}
      <small>{t('Наличие рейсов и пересадки нужно проверить.')}</small>
    </>}
    {p.board === 'planned' && <small>{t('По программе с проживанием и питанием. Уточните, входят ли они во взнос.')}</small>}
    {row.plans.length > 1 && <small>{t('Варианты поездки')}</small>}
    {row.plans.length > 1 && row.plans.map(q =>
      <div key={q.fee}><span>{q.days} {t('дн.')} · {t('Взнос')} {euros(q.fee)}</span><b>≈ {euros(q.total)}</b></div>)}
  </div>
}
