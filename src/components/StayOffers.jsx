import VenueTravel, { RoutePreview } from './VenueTravel.jsx'
import { useState } from 'react'
import { t } from '../lib/i18n.jsx'

const money = v => v.toFixed(2).replace('.', ',') + ' €'
const day = v => v.slice(8, 10) + '.' + v.slice(5, 7)
const nights = w => day(w.start) + ' – ' + day(w.finish) + ' · ' + t('Ночей') + ' ' + w.nights
const external = (url, name) => <a href={url} target="_blank" rel="noreferrer">{name} ↗</a>

export default function StayOffers({ row, change, values }) {
  const { lodging, group, fee, total, groupTotal } = row.trip
  const venue = <VenueTravel row={row} change={change} values={values} />
  if (!lodging) return row.city && row.km !== 0 ? <section className="bs-stays">{venue}</section> : null
  const active = lodging.windows.find(w => w.active) ?? lodging.windows[0]
  return <section className="bs-stays" aria-label={t('Жильё')}>
    <div className="bs-offer-head">
      <strong>{t('Жильё')} · {row.city}</strong>
      <span>{group.count} {t('чел.')}</span>
    </div>
    <div className="bs-guest-count">
      <span>{t('Вся группа')}</span>
      {[3, 5, 10].map(n => <button key={n} type="button" aria-pressed={group.count === n}
        onClick={() => change({ groupSize: String(n) })}>{n}</button>)}
    </div>
    {lodging.included && <small>{t('Жильё в пакете. Поиск только на дополнительные ночи.')}</small>}
    <StayWindow key={active.booking} {...{ lodging, group, active, change }} id={row.id} />
    {venue}
    {lodging.chosen && <div className="bs-stay-total">
      <strong>✓ {lodging.chosen.name}</strong>
      <small>{row.trip.complete ? t('Поездка') : t('Учтённые расходы')} ≈ {money(total)} {t('на человека')} · {t('На группу')} ≈ {money(groupTotal)}
        {fee == null && ' + ' + t('взнос уточнить')}</small>
    </div>}
  </section>
}

function StayWindow({ lodging, group, active, change, id }) {
  const [picked, setPicked] = useState(active.booking)
  const w = lodging.windows.find(x => x.booking === picked) ?? active
  return <>
    <select aria-label={t('Даты проживания')} value={w.booking} onChange={e => setPicked(e.target.value)}>
      {lodging.windows.map(x => <option key={x.booking} value={x.booking}>
        {nights(x)}{x.active ? ' · ' + t('В расчёте') : ''}
      </option>)}
    </select>
    {!w.active && <small>{t('Просмотр других дат. Бюджет поездки не меняется.')}</small>}
    {w.offers.map(q => {
      const selected = lodging.chosen?.key === q.key
      const facts = [
        q.provider === 'Airbnb' || q.house ? t('Жильё целиком') : t('Номеров') + ' · ' + q.units,
        q.beds && t('Кроватей') + ' · ' + q.beds, q.singles && t('Односпальные'),
        q.doubles && t('Двуспальные'), q.sharedBath && t('Общая ванная'), q.breakfast && t('Завтрак включён'),
      ]
      return <div key={q.key} className="bs-stay" data-stay={q.provider}>
        <div className="bs-offer-head">
          <b>{q.name}</b>
          <strong>{money(q.eur)}</strong>
        </div>
        <div className="bs-share">{money(q.eur / group.count)} {t('на человека')} · {t('За весь срок')}</div>
        <small>{facts.filter(Boolean).join(' · ')}</small>
        {q.beds < group.count && <small className="bs-alert">{t('Кроватей меньше, чем гостей.')}</small>}
        <small>{q.provider === 'Booking.com' ? t('Налоги и сборы включены') : t('Итог Airbnb. Проверьте местные сборы.')}
          {' · '}{t('Проверено')} {day(q.checked)} · {q.checked.slice(11, 16)} Rīga</small>
        <RoutePreview trip={q.commute} />
        <div className="bs-ticket-links">
          {external(q.url, q.provider)}
          {w.active && <button type="button" aria-pressed={selected}
            onClick={() => change({ ['stay.' + id]: selected ? '' : q.key })}>
            {selected ? t('Убрать из расчёта') : t('Взять в расчёт')}
          </button>}
        </div>
      </div>
    })}
    {w.offers.length === 0 && <small>{t('Нет свежих цен на эти даты и состав группы. Откройте поиск.')}</small>}
    <div className="bs-stay-search">
      <span>{t('Поиск')}</span> {external(w.booking, 'Booking.com')} {external(w.airbnb, 'Airbnb')}
    </div>
    <small>{t('Поиск на взрослых. Перед бронированием сверьте гостей, кровати, доплаты и отмену.')}</small>
  </>
}
