import { t } from '../lib/i18n.jsx'
import { ticketSearch } from '../lib/ticketOptions.js'

const labels = { train: t('Поезд'), bus: t('Автобус'), plane: t('Самолёт') }
const label = q => q.modes ? q.modes.map(id => labels[id]).join(' + ') : labels[q.mode]
const money = v => v.toFixed(2).replace('.', ',') + ' €'
const day = date => date.slice(8, 10) + '.' + date.slice(5, 7)
const link = (url, name) => <a href={url} target="_blank" rel="noreferrer">{name} ↗</a>

export function TicketHint({ trip }) {
  const best = trip.offers[0]
  if (!best) return null
  return <small className="bs-ticket-hint">
    {best.cost == null ? t('Есть цены в одну сторону') :
      label(best) + ' ↔ ' + (best.mode === 'plane' ? '≈ ' + money(best.cost) + ' ' + t('с трансферами') : money(best.cost))}
    {' · '}{t('Проверено')} {day(best.checked)}
  </small>
}

function Leg({ leg, name, date }) {
  if (!leg) return null
  return <div className={'bs-leg' + (leg.url ? ' bs-leg-ground' : '')}>
    <span>{name} {day(date)} · {leg.time}{leg.nextDay && ' (+1)'}</span>
    {leg.eur != null && <span>{money(leg.eur)}</span>}
    {leg.url ? link(leg.url, t('Купить') + ' · ' + leg.line) : <span>{leg.line}</span>}
  </div>
}

export function TicketOffers({ row }) {
  const { offers, flight, total, fares, mode, fee } = row.trip
  const links = ticketSearch(row, flight)
  if (!links.length) return null
  const end = row.end || row.date
  const checked = offers[0]?.checked
  const count = offers.filter(q => q.cost != null).length
  const search = links.filter(([id]) => !offers.some(q => q.mode === id && q.cost != null))
  return <section className="bs-ticket-offers">
    <b>{t('Билеты из Даугавпилса')} · {day(row.date)} ↔ {day(end)}</b>
    <small>{checked ? t('Проверено') + ' ' + day(checked) + '.' + checked.slice(0, 4) + ' · ' + checked.slice(11, 16) + ' Rīga' :
      t('Цены на эти даты пока не подтверждены.')}</small>
    {offers.map((q, i) => <div key={i} className="bs-offer" data-offer={q.mode}>
      <div className="bs-offer-head">
        <b>{label(q)}{q.from && ' · ' + q.from + ' ↔ ' + q.to}</b>
        {q.fare != null && <strong>{q.usd ? '$' + q.usd + ' ≈ ' : ''}{money(q.fare)}</strong>}
      </div>
      {!i && count > 1 && <small className="bs-ticket-hint">{t('Дешевле из проверенных вариантов')}</small>}
      <Leg leg={q.out} name={t('Туда')} date={row.date} />
      <Leg leg={q.back} name={t('Обратно')} date={end} />
      {q.mode === 'plane' && <>
        <div className="bs-ticket-links">{link(q.url, t('Найти рейс') + ' · KAYAK')}{q.usd && link(q.rateUrl, 'ECB')}</div>
        <small>{flight.drives ? t('С трансферами и парковкой') : t('с трансферами')} ≈ {money(q.cost)} · {t('Багаж уточнить')}</small>
        {q.back.nextDay && <small className="bs-alert">{t('Прилёт на следующий день. Еда и ночлег в пути не учтены.')}</small>}
        {q.selfTransfer && <small className="bs-alert">{t('Самостоятельные пересадки. При опоздании может понадобиться новый билет.')}</small>}
      </>}
      {q.cost != null && fares[mode] != null && <small>{t('Поездка')} ≈ {money(total - fares[mode] + q.cost)}
        {fee == null && ' + ' + t('взнос уточнить')}</small>}
    </div>)}
    {checked && <small className="bs-alert">{count ? t('Сверьте время с программой. Цена и наличие мест могут измениться.') :
      t('Рейсы показаны отдельно. Времени на мероприятие может не хватить.')}</small>}
    {search.length > 0 && <div className="bs-ticket-links">
      {search.map(([id, name, url]) => <span key={id}>{link(url, labels[id] + ' · ' + name)}</span>)}
    </div>}
    {(search.some(([id]) => id !== 'plane') || offers.some(q => q.out?.line.startsWith('Vivi'))) &&
      <small>{t('В формах перевозчиков выберите маршрут и даты. Возможны пересадки.')}</small>}
  </section>
}
