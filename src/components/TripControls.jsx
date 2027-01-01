import TripNumber from './TripNumber.jsx'
import { t } from '../lib/i18n.jsx'
import { airports } from '../lib/flightEstimate.js'
import { defaults, groupPlan } from '../lib/tripBudget.js'
import quotes from '../data/ticketOffers2027.json'
import stays from '../data/stayOffers2027.json'

const limits = { maxKm: t('До, км в одну сторону'), maxFee: t('Взнос до, €'), maxTotal: t('Поездка до, €/чел.') }
const counts = ['people', 'groupSize', 'perRoom', 'flatCapacity']
const groupFields = { groupSize: t('Всего человек'), people: t('Мест в машине') }
const roomFields = { perRoom: t('Человек в номере'), room: t('Номер целиком, €/ночь') }
const flatFields = { flatCapacity: t('Человек в квартире'), flatRate: t('Квартира целиком, €/ночь') }
const rates = {
  consumption: t('Расход, л/100 км'), fuel: t('Топливо, €/л'),
  food: t('Еда, €/день'), extra: t('Прочие расходы, €'),
  ferry: t('Паром, €'),
}
const order = { date: t('Раньше'), latest: t('Позже'),
  km: t('Сначала ближе'), fee: t('Ниже взнос'), total: t('Дешевле поездка') }
const transport = { auto: t('Автовыбор'), car: t('Машина'), train: t('Поезд'), bus: t('Автобус'), plane: t('Самолёт') }
const airFields = {
  airfare: t('Перелёт туда и обратно, €'), parking: t('Парковка за сутки, €/авто'),
  toAirport: t('До аэропорта в одну сторону, €'), fromAirport: t('От аэропорта до места, €/чел. в одну сторону'),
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
  const s = params.get(key)?.replace(',', '.')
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
  const stayPicks = Object.fromEntries([...params].filter(([key]) => key.startsWith('stay.'))
    .map(([key, value]) => [key.slice(5), value]))
  const venue = {}
  for (const [key, value] of params) {
    if (!key.startsWith('venue.')) continue
    if (key.endsWith('.mode')) {
      if (['walk', 'car', 'transit'].includes(value)) venue[key] = value
    } else if (/\.(days|rounds|out|back|parking|fare)$/.test(key)) venue[key] = numeric(params, key)
  }
  const options = { start: date('start'), end: date('end'), settings: { quotes, stays, stayPicks, venue },
    sort: Object.hasOwn(order, params.get('sort')) ? params.get('sort') : '' }
  for (const key of Object.keys(limits)) options[key] = numeric(params, key)
  for (const [key, fallback] of Object.entries(defaults)) {
    const value = numeric(params, key)
    if (key === 'airfare' && value === '') continue
    options.settings[key] = value === '' ? fallback : Number(value)
  }
  options.settings.people = Math.max(1, Math.floor(options.settings.people))
  options.settings.lodging = params.get('lodging') === 'flat' ? 'flat' : 'room'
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
  for (const key of [...Object.keys(ticketFields), 'toAirport', 'fromAirport', 'groupSize', 'flatRate']) {
    const fare = numeric(params, key)
    if (fare !== '') options.settings[key] = Number(fare)
  }
  return options
}

export function TripControls({ options, change, year, params }) {
  const { settings } = options
  const group = groupPlan(settings)
  const hint = { ...defaults, groupSize: settings.people, flatRate: '—' }
  const active = Object.keys(resetLimits).some(k => options[k])
  const fields = (entries, setting = false) => Object.entries(entries).map(([key, label]) =>
    <label key={key}>{label}
      <TripNumber name={key} count={counts.includes(key)} value={numeric(params, key)} change={change}
        placeholder={setting ? String(hint[key] ?? t('По маршруту')) : '—'} />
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
      <summary>{t('Расчёт поездки')} · {group.count} {t('чел.')} · {transport[options.settings.transport]}</summary>
      <div className="bs-modes" role="group" aria-label={t('Транспорт')}>
        {Object.entries(transport).map(([id, label]) => <button key={id} type="button" data-transport={id}
          aria-pressed={options.settings.transport === id} onClick={() => change({ transport: id })}>{label}</button>)}
      </div>
      <fieldset className="bs-air bs-group">
        <legend>{t('Группа и жильё')}</legend>
        <div className="bs-fields">
          {fields(groupFields, true)}
          <label>{t('Проживание')}
            <select name="lodging" value={settings.lodging} onChange={e => change({ lodging: e.target.value })}>
              <option value="room">{t('Номер')}</option>
              <option value="flat">{t('Квартира целиком')}</option>
            </select>
          </label>
          {fields(group.flat ? flatFields : roomFields, true)}
        </div>
        <p>{group.flat ? t('Квартир') : t('Номеров')} · {group.rooms}
          {['car', 'auto', 'plane'].includes(settings.transport) && !(settings.transport === 'plane' && settings.toAirport != null) &&
            ' · ' + t('Машин') + ' · ' + group.cars}</p>
        <p className="bs-group-price">{group.nightly == null ? t('Уточните цену жилья') :
          t('За ночь') + ' · ' + money(group.nightly) + ' · ' + money(group.nightly / group.count) + ' ' + t('на человека')}</p>
        {group.flat && <p>{t('Укажите согласованное с хозяином число гостей, включая тех, кто спит в спальниках.')}</p>}
        <p>{t('Включённые ночи не оплачиваются повторно. Взнос, билеты, еда и прочие расходы указаны на человека.')}</p>
      </fieldset>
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
        <p>{t('Парковку считаем до прилёта обратно. До города сборов закладываем 0,20 €/км, минимум 5 € в одну сторону. Если трансфер включён, укажите 0.')}</p>
        <p>{t('Цены билета с багажом, парковки и дороги до аэропорта сохраняются отдельно для каждого аэропорта и применяются ко всей подборке.')}</p>
      </fieldset>}
      <p>{t('Сначала учитываем вашу цену, затем тариф на даты поездки. Если цены нет, используем оценку.')}</p>
      <div className="bs-fields">{fields(rates, true)}{fields(ticketFields, true)}</div>
      <p>{t('Цена билета на поезд или автобус применяется ко всем поездкам в подборке и удваивается. Оставьте поле пустым для оценки по маршруту. Для поезда в Ригу, Вильнюс, Таллин и Валмиеру взяты примеры тарифов. Иначе считаем по расстоянию, поезд 0,09 €/км, автобус 0,06 €/км. Проверьте рейсы, пересадки и переправы.')}</p>
      <p><a href="https://www.1188.lv/satiksme/saraksti/daugavpils/riga/200007/200001" target="_blank" rel="noreferrer">1188 · Daugavpils–Rīga ↗</a> · <a href="https://www.vivi.lv/" target="_blank" rel="noreferrer">Vivi ↗</a></p>
      <p>{t('Автовыбор предлагает самолёт свыше 1 500 км. Вручную его можно выбрать и для других городов с указанным аэропортом. Для остальных остаётся машина. Топливо делим на всех в машине, для Лахти добавляем паром.')}</p>
      <p>{t('При переносе вылета накануне или возврата на день позже учитываем ночлег, питание и парковку. Цены ориентировочные.')}</p>
      <p>{t('При нескольких тарифах расчёт за полную программу, если лимиты не требуют более короткого варианта. Цены от минимального тарифа. Допуск участников 16–17 лет уточните у организатора.')}</p>
      <p><a href="https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html" target="_blank" rel="noreferrer">ECB 30.12.2026</a> · 1 € ≈ 4.44 PLN / 6.01 BRL · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OSRM © OpenStreetMap</a></p>
      <button type="button" onClick={() => change(Object.fromEntries(['transport', 'airport', 'lodging', 'room', 'flatRate',
        ...Object.keys(settings.venue), ...Object.keys(settings.stayPicks).map(id => 'stay.' + id), ...counts, ...savedFields, ...Object.keys(airFields),
        ...Object.keys(ticketFields), ...Object.keys(rates)].map(k => [k, ''])))}>{t('Вернуть исходные значения')}</button>
    </details>
  </div>
}

const euros = value => Math.round(value) + ' €'
const money = value => value.toFixed(2).replace('.', ',') + ' €'
export function TripTotal({ trip }) {
  if (trip.fares[trip.mode] == null) return null
  return <span className="bs-estimate">{t('Поездка')} ≈ {euros(trip.total)}
    {trip.group.shared && ' ' + t('на человека') + ' · ' + t('На группу') + ' ≈ ' + euros(trip.groupTotal)}
    {trip.venue.incomplete && ' · ' + t('Уточните дорогу до зала')}
    {trip.unknownStay && ' · ' + t('Уточните цену жилья')}
    {(['train', 'bus'].includes(trip.mode) || (trip.mode === 'car' && trip.offers.length > 0)) && ' · ' + transport[trip.mode]}
    {trip.mode === 'plane' && ' · ' + trip.flight.departure + ' ↔ ' + trip.flight.arrival}
    {trip.estimatedFlight ? ' · ' + t('Билет условно') + ' ' + euros(trip.flight.airfare) :
      trip.mode === 'plane' && !trip.departures.find(d => d.active)?.ready && ' · ' + t('Багаж уточнить')}
    {trip.fee == null && ' + ' + t('взнос уточнить')}</span>
}

export function TripDetails({ row }) {
  const p = row.trip
  const f = p.flight
  const included = t('Включено')
  const fare = value => value == null ? t('Уточнить') : money(value)
  const group = p.group
  const chosen = p.lodging?.chosen
  const line = (name, value) => <div><span>{name}</span><b>{value}</b></div>
  return <div className="bs-costs">
    <b>{t('Расчёт на человека')} · {p.days + (p.mode === 'plane' ? f.dates?.extraDays ?? 0 : 0)} {t('дн.')}</b>
    {line(t('Взнос'), p.fee == null ? row.feeSchedule ? t('Срок прошёл') : t('Уточнить') :
      (row.from || (!row.packages && !row.feeSchedule && /[–/]/.test(row.fee)) ? t('от') + ' ' : '') + euros(p.fee))}
    {p.mode === 'plane' ? <>
      <small>{t('Туда и обратно')} · {airports[f.departure].name} ↔ {f.name}</small>
      {line('Daugavpils ↔ ' + f.departure + ' · 2 × ' + f.originKm + ' ' + t('км'), fare(f.access))}
      {f.drives && line(t('Парковка') + ' · ' + (f.parkingDays ?? p.days) + ' ' + t('дн.'), fare(f.parking))}
      {line(t('Самолёт') + ' · ' + f.departure + ' ↔ ' + f.arrival, fare(f.airfare))}
      {p.estimatedFlight ? <small className="bs-alert">{t('Билет условно')} {euros(f.airfare)}</small> :
        !p.departures.find(d => d.active)?.ready && <small className="bs-alert">{t('Багаж уточнить')}</small>}
      {line(f.arrival + ' ↔ ' + row.city + ' · 2 × ' + f.km + ' ' + t('км'), fare(f.transfer))}
      {f.dates?.extraDays > 0 && <>
        <small>{f.dates.depart} ↔ {f.dates.returnOn}</small>
        {!chosen && line(t('Доп. ночей') + ' · ' + f.dates.extraDays, fare(f.dates.extraRoom))}
        {line(t('Еда за дополнительные дни'), fare(f.dates.extraFood))}
      </>}
    </> : p.mode === 'car' ? line(t('Топливо') + ' ↔' + (p.roundKm == null ? '' : ' ' + p.roundKm + ' ' + t('км')), fare(p.road)) :
      line(transport[p.mode] + ' ↔', fare(p.tickets))}
    {p.mode === 'car' && row.ferryKm && line(t('Паром') + ' ↔', fare(p.tickets))}
    {line(p.board === 'half' ? t('Еда при полупансионе') : t('Еда'), p.meals ? included : euros(p.food))}
    {chosen ? line(chosen.name, fare(p.room)) :
      p.nights > 0 && line(t('Ночей') + ' · ' + p.nights, p.stay ? included : fare(p.unknownStay ? null : p.room))}
    {p.venue.mode && line(t('Жильё ↔ зал') + ' · ' + p.venue.visits + ' ' + t('дн.'),
      p.venue.known ? fare(p.venue.total / group.count) : t('Уточнить'))}
    {p.venue.incomplete && <small className="bs-alert">{t('Уточните дорогу до зала')}</small>}
    {p.extra > 0 && line(t('Прочие расходы'), euros(p.extra))}
    {line(p.complete ? t('Всего') : t('Учтённые расходы'), '≈ ' + fare(p.total))}
    <aside className="bs-group-total">
      <b>{t('На группу')} · {group.count} {t('чел.')}</b>
      {p.roundKm !== 0 && (p.mode === 'car' || (p.mode === 'plane' && f.drives)) &&
        line(t('Машин') + ' · ' + group.cars, fare(group.count * (p.mode === 'car' ? p.road : f.access + f.parking)))}
      {p.venue.mode && line(t('Жильё ↔ зал'), fare(p.venue.known ? p.venue.total : null))}
      {(p.groupRoom > 0 || p.unknownStay) && line(chosen ? chosen.name : (group.flat ? t('Квартир') : t('Номеров')) + ' · ' + group.rooms,
        fare(p.unknownStay ? null : p.groupRoom))}
      {line(p.complete ? t('Всего') : t('Учтённые расходы'), '≈ ' + fare(p.groupTotal))}
      {p.fee == null && <small>{t('Взнос')} · {t('Уточнить')}</small>}
      {p.unknownStay && <small className="bs-alert">{t('Уточните цену жилья')}</small>}
      {group.count > 1 && p.mode !== 'car' && <small>{t('Билет рассчитан по цене на одного. Проверьте наличие мест на всю группу.')}</small>}
    </aside>
    {row.km > 0 && <>
      <small>{t('Дорога туда и обратно · ориентир')}</small>
      {['car', 'train', 'bus'].map(id => <div key={id}>
        <span>{transport[id]}{id === p.mode && ' ✓'}</span><b>≈ {fare(p.fares[id])}</b>
      </div>)}
      {f && line((!f.dates && !p.departures.find(d => d.active)?.manual ? t('Билет условно') + ' ' + euros(f.airfare) + ' · ' : '') +
        (f.dates?.extraDays ? t('Перелёт с дорогой и доп. днями') : t('Самолёт с трансферами')) +
        (p.mode === 'plane' ? ' ✓' : ''), '≈ ' + fare(f.total + (f.dates?.extraStay ?? 0)))}
      <small>{t('Наличие рейсов и пересадки нужно проверить.')}</small>
    </>}
    {p.board === 'planned' && <small>{t('По программе с проживанием и питанием. Уточните, входят ли они во взнос.')}</small>}
    {row.plans.length > 1 && <small>{t('Варианты поездки')}</small>}
    {row.plans.length > 1 && row.plans.map(q =>
      <div key={q.fee}><span>{q.days} {t('дн.')} · {t('Взнос')} {euros(q.fee)}</span><b>≈ {euros(q.total)}</b></div>)}
  </div>
}
