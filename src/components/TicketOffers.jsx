import { airports } from '../lib/flightEstimate.js'
import { t } from '../lib/i18n.jsx'
import { ticketSearch } from '../lib/ticketOptions.js'

const labels = { train: t('Поезд'), bus: t('Автобус'), plane: t('Самолёт') }
const label = q => q.modes ? q.modes.map(id => labels[id]).join(' + ') : labels[q.mode]
const money = v => v.toFixed(2).replace('.', ',') + ' €'
const day = date => date.slice(8, 10) + '.' + date.slice(5, 7)
const link = (url, name) => <a href={url} target="_blank" rel="noreferrer">{name} ↗</a>

export function TicketHint({ trip }) {
  const first = trip.departures[0]
  if (first?.ready) return <small className="bs-ticket-hint">
    {first.saving ? t('Выгоднее с багажом') : t('С багажом 20 кг')} · {first.flight.departure} ↔ {first.flight.arrival} ≈ {money(first.price)}
    {first.manual ? ' · ' + t('Ваша цена') : ' · ' + day(first.quote.checked)}
  </small>
  const best = trip.offers.find(q => q.mode !== 'plane')
  if (!best) return null
  return <small className="bs-ticket-hint">
    {best.cost == null ? t('Есть цены в одну сторону') :
      label(best) + ' ↔ ' + money(best.cost)}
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

function AirportComparison({ row, chooseAirport }) {
  const { departures, mode } = row.trip
  if (!departures.length) return null
  return <div className="bs-airports">
    <strong>{t('Самолёт и дорога в обе стороны')}</strong>
    <small>{t('На человека с маленькой сумкой и одним чемоданом до 20 кг.')}</small>
    {departures.map(({ flight: f, active, ready, price, manual, quote: q, saving }) => {
      const code = f.departure
      const search = ticketSearch(row, f).find(([id]) => id === 'plane')
      const selected = active && mode === 'plane'
      const note = manual ? t('Ваша цена') : ready ? t('С багажом 20 кг') : q?.bagEstimate ?
        t('Один чемодан в оценке. Вес уточнить.') : q ? t('Доплата за багаж неизвестна.') : t('Нет цены на эти даты')
      return <div className="bs-departure" data-origin={code} key={code}>
        <div className="bs-offer-head">
          <b>{airports[code].name} · {code} ↔ {f.arrival}</b>
          <strong>{price == null ? '—' : '≈ ' + money(price)}</strong>
        </div>
        <small className={ready ? 'bs-ticket-hint' : q ? 'bs-alert' : ''}>{note}
          {saving && ' · ' + t('Экономия') + ' ' + money(saving)}
        </small>
        <small>{t('До аэропорта')} ↔ {money(f.access)}
          {f.drives && ' · ' + t('Парковка') + ' ' + money(f.parking)}</small>
        <small>{t('Перелёт')} {price == null ? '—' : money(f.airfare)} · {t('До зала')} ↔ {money(f.transfer)}</small>
        {!manual && q?.back.nextDay && <small className="bs-alert">{t('Прилёт на следующий день. Еда и ночлег в пути не учтены.')}</small>}
        <div className="bs-ticket-links">
          {link(search[2], t('Найти рейс'))}
          {price != null && <button type="button" aria-pressed={selected} onClick={() => chooseAirport(code)}>
            {selected ? '✓ ' + t('В расчёте') : t('Взять в расчёт')}
          </button>}
        </div>
      </div>
    })}
    {departures.some(d => d.price != null && !d.ready) &&
      <small>{t('Сравниваем только цены с подтверждённым весом и ваши тарифы. Наземные расходы примерные.')}</small>}
  </div>
}

export function TicketOffers({ row, chooseAirport }) {
  const { departures, total, fares, mode, fee } = row.trip
  const offers = [...row.trip.offers.filter(q => q.mode !== 'plane'),
    ...departures.flatMap(d => d.offers.filter(q => q.mode === 'plane'))]
  const links = ticketSearch(row, null)
  if (!links.length) return null
  const end = row.end || row.date
  const checked = offers[0]?.checked
  const count = offers.filter(q => q.mode !== 'plane' && q.cost != null).length
  const search = links.filter(([id]) => !offers.some(q => q.mode === id && q.cost != null))
  return <section className="bs-ticket-offers">
    <b>{t('Билеты из Даугавпилса')} · {day(row.date)} ↔ {day(end)}</b>
    <small>{checked ? t('Проверено') + ' ' + day(checked) + '.' + checked.slice(0, 4) + ' · ' + checked.slice(11, 16) + ' Rīga' :
      t('Цены на эти даты пока не подтверждены.')}</small>
    <AirportComparison row={row} chooseAirport={chooseAirport} />
    {offers.map((q, i) => <div key={i} className="bs-offer" data-offer={q.mode}>
      <div className="bs-offer-head">
        <b>{label(q)}{q.from && ' · ' + q.from + ' ↔ ' + q.to}</b>
        {q.fare != null && <strong>{q.usd ? '$' + q.usd + ' ≈ ' : ''}{money(q.base ?? q.fare)}</strong>}
      </div>
      {!i && q.mode !== 'plane' && count > 1 && <small className="bs-ticket-hint">{t('Дешевле из проверенных вариантов')}</small>}
      <Leg leg={q.out} name={t('Туда')} date={row.date} />
      <Leg leg={q.back} name={t('Обратно')} date={end} />
      {q.mode === 'plane' && <>
        <div className="bs-ticket-links">{link(q.url, t('Найти рейс') + ' · KAYAK')}{q.usd && link(q.rateUrl, 'ECB')}</div>
        {q.bagReady ? <small>{link(q.bagUrl, t('Багаж') + ' · ' + q.bagKg + ' ' + t('кг'))} · {q.bagEur ? '+' + money(q.bagEur) : t('Включено')}</small> :
          <small className="bs-alert">{q.bagEstimate ? t('Один чемодан в оценке. Вес уточнить.') : t('Доплата за багаж неизвестна.')}</small>}
        <small>{t('Самолёт с трансферами')} ≈ {money(q.cost)}</small>
        {q.back.nextDay && <small className="bs-alert">{t('Прилёт на следующий день. Еда и ночлег в пути не учтены.')}</small>}
        {q.selfTransfer && <small className="bs-alert">{t('Самостоятельные пересадки. При опоздании может понадобиться новый билет.')}</small>}
      </>}
      {q.cost != null && fares[mode] != null && <small>{t('Поездка')} ≈ {money(total - fares[mode] + q.cost)}
        {fee == null && ' + ' + t('взнос уточнить')}</small>}
    </div>)}
    {checked && <small className="bs-alert">{count || departures.length ? t('Сверьте время с программой. Цена и наличие мест могут измениться.') :
      t('Рейсы показаны отдельно. Времени на мероприятие может не хватить.')}</small>}
    {search.length > 0 && <div className="bs-ticket-links">
      {search.map(([id, name, url]) => <span key={id}>{link(url, labels[id] + ' · ' + name)}</span>)}
    </div>}
    {(search.some(([id]) => id !== 'plane') || offers.some(q => q.out?.line.startsWith('Vivi'))) &&
      <small>{t('В формах перевозчиков выберите маршрут и даты. Возможны пересадки.')}</small>}
  </section>
}
