import { t } from '../lib/i18n.jsx'
import { defaults } from '../lib/tripBudget.js'

const limits = { maxKm: t('До, км в одну сторону'), maxFee: t('Взнос до, €'), maxTotal: t('Вся поездка до, €') }
const rates = {
  people: t('Человек в машине'), consumption: t('Расход, л/100 км'), fuel: t('Топливо, €/л'),
  food: t('Еда, €/день'), room: t('Жильё, €/ночь'), extra: t('Прочие расходы, €'),
  ticket: t('Билеты и трансферы, €'), ferry: t('Паром, €'),
}
const order = { date: t('Раньше'), latest: t('Позже'),
  km: t('Сначала ближе'), fee: t('Ниже взнос'), total: t('Дешевле поездка') }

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
  const options = { start: date('start'), end: date('end'), settings: {},
    sort: Object.hasOwn(order, params.get('sort')) ? params.get('sort') : '' }
  for (const key of Object.keys(limits)) options[key] = numeric(params, key)
  for (const [key, fallback] of Object.entries(defaults)) {
    const value = numeric(params, key)
    options.settings[key] = value === '' ? fallback : Number(value)
  }
  options.settings.people = Math.max(1, Math.floor(options.settings.people))
  return options
}

export function TripControls({ options, change, year, params }) {
  const active = Object.keys(resetLimits).some(k => options[k])
  const fields = (entries, setting = false) => Object.entries(entries).map(([key, label]) =>
    <label key={key}>{label}
      <input type="number" inputMode={key === 'people' ? 'numeric' : 'decimal'} name={key}
        min={key === 'people' ? 1 : 0} step={key === 'people' ? 1 : 'any'}
        value={numeric(params, key)} placeholder={setting ? String(defaults[key]) : '—'}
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
      <summary>{t('Расчёт на человека')}</summary>
      <div className="bs-fields">{fields(rates, true)}</div>
      <p>{t('Туда и обратно из Даугавпилса. Расход на бензин делим на всех в машине. Свыше 1 500 км в одну сторону вместо бензина считаем билеты и трансферы. Для Лахти отдельно учитываем паром.')}</p>
      <p>{t('Оценка за дни мероприятия. Если питание и жильё не подтверждены, закладываем их в бюджет. Дополнительные ночи, платные дороги, страховку и парковку добавьте в прочие расходы. Цены билетов и жилья ориентировочные.')}</p>
      <p>{t('При нескольких тарифах расчёт за полную программу, если лимиты не требуют более короткого варианта. Цены от минимального тарифа. Допуск участников 16–17 лет уточните у организатора.')}</p>
      <p><a href="https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html" target="_blank" rel="noreferrer">ECB 30.12.2026</a> · 1 € ≈ 4.44 PLN / 6.01 BRL · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OSRM © OpenStreetMap</a></p>
      <button type="button" onClick={() => change(Object.fromEntries(Object.keys(rates).map(k => [k, ''])))}>{t('Вернуть исходные значения')}</button>
    </details>
  </div>
}

const euros = value => Math.round(value) + ' €'
export function TripTotal({ trip }) {
  if (trip.roundKm == null) return null
  return <span className="bs-estimate">{t('Поездка')} ≈ {euros(trip.total)}
    {trip.fee == null && ' + ' + t('взнос уточнить')}</span>
}

export function TripDetails({ row }) {
  const p = row.trip
  const included = t('Включено')
  const line = (name, value) => <div><span>{name}</span><b>{value}</b></div>
  return <div className="bs-costs">
    <b>{t('Расчёт на человека')} · {p.days} {t('дн.')}</b>
    {line(t('Взнос'), p.fee == null ? t('Уточнить') : euros(p.fee))}
    {p.passenger ? line(t('Билеты и трансферы') + ' ↔', euros(p.tickets)) :
      line(t('Топливо') + ' ↔' + (p.roundKm == null ? '' : ' ' + p.roundKm + ' ' + t('км')), p.roundKm == null ? t('Уточнить') : euros(p.road))}
    {row.ferryKm && line(t('Паром') + ' ↔', euros(p.tickets))}
    {line(p.board === 'half' ? t('Еда при полупансионе') : t('Еда'), p.meals ? included : euros(p.food))}
    {p.nights > 0 && line(t('Ночей') + ' · ' + p.nights, p.stay ? included : euros(p.room))}
    {p.extra > 0 && line(t('Прочие расходы'), euros(p.extra))}
    {line(p.complete ? t('Всего') : t('Учтённые расходы'), '≈ ' + euros(p.total))}
    {p.board === 'planned' && <small>{t('По программе с проживанием и питанием. Уточните, входят ли они во взнос.')}</small>}
    {row.plans.length > 1 && <small>{t('Варианты поездки')}</small>}
    {row.plans.length > 1 && row.plans.map(q =>
      <div key={q.fee}><span>{q.days} {t('дн.')} · {t('Взнос')} {euros(q.fee)}</span><b>≈ {euros(q.total)}</b></div>)}
  </div>
}
