import { t } from '../lib/i18n.jsx'
import TripNumber from './TripNumber.jsx'

const modes = { car: t('Машина'), transit: t('Городской транспорт'), walk: t('Пешком') }
const money = v => v.toFixed(2).replace('.', ',') + ' €'
const km = v => String(v).replace('.', ',') + ' ' + t('км')
const link = (url, name) => <a href={url} target="_blank" rel="noreferrer">{name} ↗</a>

export function RoutePreview({ trip: v }) {
  const r = v.route
  return <div className="bs-route">
    {r ? <>
      <small>{r.area ? t('Ориентир') + ' · ' : ''}{r.origin}</small>
      <small>{link(v.url, t('До зала'))} · {t('Пешком')} ≈ {km(r.walk)}
        {' · '}{t('Машина')} ≈ {km(r.out)} + {km(r.back)}</small>
    </> : <small>{t('Нет точного маршрута. Километры можно ввести вручную.')}</small>}
    {v.known && <small>{modes[v.mode]} · {t('На группу в день')} ≈ {money(v.daily)}
      {v.incomplete && ' + ' + (v.parking == null ? t('Парковка') : t('Топливо'))}</small>}
  </div>
}

export default function VenueTravel({ row, change, values }) {
  const { venue: v, group, days, lodging } = row.trip
  const prefix = v.prefix
  const setMode = mode => change({ [prefix + 'mode']: mode })
  const field = (key, label, fallback, count = false) => <label>{label}
    <TripNumber name={prefix + key} value={values[prefix + key] ?? ''} change={change}
      count={count} max={key === 'days' ? days : undefined} placeholder={String(fallback ?? '—')} />
  </label>
  return <div className="bs-venue" key={prefix}>
    <strong>{t('Жильё ↔ зал')}</strong>
    {v.mode ? <>
      <small>{lodging?.chosen?.name ?? t('Своё жильё')} ↔ {row.address || row.city}</small>
      <div className="bs-guest-count">
        {Object.entries(modes).map(([id, label]) => <button key={id} type="button"
          aria-pressed={v.mode === id} data-local={id} onClick={() => setMode(id)}>{label}</button>)}
      </div>
      {v.mode !== 'walk' && <div className="bs-fields">
        {field('days', t('Дней в зале'), days, true)}
        {field('rounds', t('Туда и обратно за день'), 1, true)}
        {v.mode === 'car' ? <>
          {field('out', t('До зала, км'), v.route?.out)}
          {field('back', t('Обратно, км'), v.route?.back)}
          {field('parking', t('Парковка у зала, €/день за авто'), v.tariff)}
        </> : field('fare', t('Билет, €/чел. в одну сторону'), v.ticket)}
      </div>}
      {v.mode === 'car' && <>
        <small>{t('Машин')} · {group.cars}{' · '}{t('Топливо')} ≈ {v.dailyKm == null ? t('Уточнить') : money(v.fuel)}
          {' · '}{t('Парковка')} · {v.parking == null ? t('Уточнить') : money(v.park)}</small>
        {v.parkingUrl && <small>{link(v.parkingUrl, t('Парковка'))} · {v.parkingPLN} PLN · {t('Сутки за авто. За короткий визит укажите свою сумму.')}</small>}
        {v.incomplete && <small className="bs-alert">{t('Укажите километры и парковку. Если бесплатно, введите 0.')}</small>}
      </>}
      {v.mode === 'transit' && <small>{v.ticketUrl && link(v.ticketUrl, t('Билет'))} {t('Проверьте маршрут и тариф. Считаем два билета за поездку туда и обратно.')}</small>}
      <div className="bs-venue-price" aria-live="polite">
        {v.incomplete && <small>{t('Учтённые расходы')} · {t('Уточните дорогу до зала')}</small>}
        {v.known && <>
          <small>{t('На группу в день')} ≈ {money(v.daily)} · {money(v.daily / group.count)} {t('на человека')}</small>
          <strong>{v.visits} {t('дн.')} ≈ {money(v.total)} · {money(v.total / group.count)} {t('на человека')}</strong>
        </>}
      </div>
      {!lodging?.chosen && <button type="button" onClick={() => setMode('')}>{t('Убрать из расчёта')}</button>}
    </> : <button type="button" onClick={() => setMode(row.trip.mode === 'car' ? 'car' : 'transit')}>{t('Рассчитать')}</button>}
  </div>
}
