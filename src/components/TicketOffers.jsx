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
    {first.manual ? ' · ' + t('Ваша цена') : ' · ' + range(first.quote)}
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

const range = q => day(q.depart) + ' ↔ ' + day(q.returnOn)
const checkedAt = q => t('Проверено') + ' ' + day(q.checked) + ' · ' + q.checked.slice(11, 16) + ' Rīga'
const tripCost = (p, value) => (p.fee ?? 0) + p.room + p.food + p.extra + p.venue.total / p.group.count + value

function FlightDates({ row, departure }) {
  const { dates, flight: f, manual } = departure
  if (!dates.length) return null
  const p = row.trip
  const base = dates.find(w => !w.extraDays)?.best
  return <details className="bs-flight-dates">
    <summary>{t('Сравнить даты вылета и возврата')}</summary>
    {dates.map(w => {
      const q = w.best
      const diff = !w.unknownStay && q?.bagReady && base?.bagReady ? q.adjusted - base.adjusted : null
      return <div key={w.search} className="bs-date-row">
        <div className="bs-offer-head">
          {link(q?.bagReady || q?.bagEstimate ? q.url : w.search, range(w))}
          <strong>{w.unknownStay ? t('Уточните цену жилья') : q ? '≈ ' + money(q.adjusted) : t('Найти рейс')}</strong>
        </div>
        {!w.extraDays ? <small>{t('В дни мероприятия')}</small> : <>
          <small>{t('Доп. ночей')} · {w.extraDays} × {w.unknownStay ? '—' : money(w.extraRoom / w.extraDays)} · {t('Еда')} +{money(w.extraFood)}
            {!q && f.drives && ' · ' + t('Парковка') + ' +' + money(w.extraParking)}</small>
          {diff != null && <small className={diff < 0 ? 'bs-ticket-hint' : ''}>
            {diff < 0 ? t('Экономия') : t('Доплата')} · {money(Math.abs(diff))}
          </small>}
        </>}
        {q ? <>
          <small>{t('Перелёт')} {money(q.fare)}
            {' · '}{q.bagReady ? link(q.bagUrl, t('Багаж') + ' ' + q.bagKg + ' ' + t('кг')) : t('Багаж уточнить')}</small>
          {f.drives && <small>{t('Парковка')} · {q.parkingDays} {t('дн.')} · {money(q.parking)}</small>}
          <Leg leg={q.out} name={t('Туда')} date={w.depart} />
          <Leg leg={q.back} name={t('Обратно')} date={w.returnOn} />
          {q.selfTransfer && <small className="bs-alert">{t('Самостоятельные пересадки. При опоздании может понадобиться новый билет.')}</small>}
          {!(p.unknownStay || w.unknownStay || p.lodging?.chosen) && <small>{t('Поездка')} ≈ {money(tripCost(p, q.adjusted))}
            {p.group.shared && ' · ' + t('На группу') + ' ≈ ' + money(p.group.count * tripCost(p,
              q.fare + f.access + f.transfer + q.parking + q.extraRoom + q.extraFood))}
            {p.fee == null && ' + ' + t('взнос уточнить')}</small>}
          <small>{checkedAt(q)}{q.usd && <> · ${q.usd} · {link(q.rateUrl, 'ECB')}</>}</small>
        </> : <small>{t('Нет цены на эти даты')}</small>}
      </div>
    })}
    {manual && <small>{t('Ваша цена действует только в дни мероприятия.')}</small>}
  </details>
}

function AirportComparison({ row, chooseAirport }) {
  const { departures, mode } = row.trip
  if (!departures.length) return null
  return <div className="bs-airports">
    <strong>{t('Самолёт и дорога в обе стороны')}</strong>
    <small>{t('На человека с маленькой сумкой и одним чемоданом до 20 кг.')}</small>
    <small>{t('Суммы включают дорогу и расходы за дополнительные дни. Нажмите на даты для поиска билетов.')}</small>
    {departures.map(departure => {
      const { flight: f, active, ready, price, manual, quote: q, saving } = departure
      const code = f.departure
      const selectedDates = f.dates ?? departure.dates[0]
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
        {selectedDates && <small>{range(selectedDates)}{f.dates?.extraDays > 0 && ' · ' + t('Жильё и еда') + ' +' + money(f.dates.extraStay)}</small>}
        <small>{t('До аэропорта')} ↔ {money(f.access)}
          {f.drives && ' · ' + t('Парковка') + ' ' + money(f.parking)}</small>
        <small>{t('Перелёт')} {price == null ? '—' : money(f.airfare)} · {t('От аэропорта')} ↔ {money(f.transfer)}</small>
        {!manual && q?.back.nextDay && <small className="bs-alert">{t('Прилёт на следующий день. Еда и ночлег в пути не учтены.')}</small>}
        <div className="bs-ticket-links">
          {selectedDates && link(selectedDates.search, t('Найти рейс'))}
          {price != null && <button type="button" aria-pressed={selected} onClick={() => chooseAirport(code)}>
            {selected ? '✓ ' + t('В расчёте') : t('Взять в расчёт')}
          </button>}
        </div>
        <FlightDates row={row} departure={departure} />
      </div>
    })}
    {departures.some(d => d.price != null && !d.ready) &&
      <small>{t('Сравниваем только цены с подтверждённым весом и ваши тарифы. Наземные расходы примерные.')}</small>}
  </div>
}

export function TicketOffers({ row, chooseAirport }) {
  const { departures, fee } = row.trip
  const offers = [...row.trip.offers.filter(q => q.mode !== 'plane'),
    ...departures.flatMap(d => d.offers.filter(q => q.mode === 'plane' && !q.extraDays))]
  const links = ticketSearch(row, null)
  if (!links.length) return null
  const end = row.end || row.date
  const checked = offers.find(q => q.mode !== 'plane')?.checked
  const hasPrices = offers.length > 0 || departures.some(d => d.quote)
  const count = offers.filter(q => q.mode !== 'plane' && q.cost != null).length
  const search = links.filter(([id]) => !offers.some(q => q.mode === id && q.cost != null))
  return <section className="bs-ticket-offers">
    <b>{t('Билеты из Даугавпилса')} · {day(row.date)} ↔ {day(end)}</b>
    {checked && <small>{checkedAt({ checked })}</small>}
    {!hasPrices && <small>{t('Цены на эти даты пока не подтверждены.')}</small>}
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
        <small>{checkedAt(q)}</small>
        <div className="bs-ticket-links">{link(q.url, t('Найти рейс') + ' · KAYAK')}{q.usd && link(q.rateUrl, 'ECB')}</div>
        {q.bagReady ? <small>{link(q.bagUrl, t('Багаж') + ' · ' + q.bagKg + ' ' + t('кг'))} · {q.bagEur ? '+' + money(q.bagEur) : t('Включено')}</small> :
          <small className="bs-alert">{q.bagEstimate ? t('Один чемодан в оценке. Вес уточнить.') : t('Доплата за багаж неизвестна.')}</small>}
        <small>{t('Самолёт с трансферами')} ≈ {money(q.cost)}</small>
        {q.back.nextDay && <small className="bs-alert">{t('Прилёт на следующий день. Еда и ночлег в пути не учтены.')}</small>}
        {q.selfTransfer && <small className="bs-alert">{t('Самостоятельные пересадки. При опоздании может понадобиться новый билет.')}</small>}
      </>}
      {q.cost != null && !row.trip.unknownStay && !row.trip.lodging?.chosen && <small>{t('Поездка')} ≈ {money(tripCost(row.trip, q.cost))}
        {fee == null && ' + ' + t('взнос уточнить')}</small>}
    </div>)}
    {hasPrices && <small className="bs-alert">{count || departures.length ? t('Сверьте время с программой. Цена и наличие мест могут измениться.') :
      t('Рейсы показаны отдельно. Времени на мероприятие может не хватить.')}</small>}
    {search.length > 0 && <div className="bs-ticket-links">
      {search.map(([id, name, url]) => <span key={id}>{link(url, labels[id] + ' · ' + name)}</span>)}
    </div>}
    {(search.some(([id]) => id !== 'plane') || offers.some(q => q.out?.line.startsWith('Vivi'))) &&
      <small>{t('В формах перевозчиков выберите маршрут и даты. Возможны пересадки.')}</small>}
  </section>
}
