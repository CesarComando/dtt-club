import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { rigaDay } from '../lib/tripBudget.js'
import { useSearchParams } from 'react-router-dom'
import StayOffers from './StayOffers.jsx'
import { lang, locale, t } from '../lib/i18n.jsx'
import { groups, selectSchedule, balticCountries } from '../lib/balticSchedule.js'
import data from '../data/baltic2027.json'
import { TripControls, TripDetails, TripTotal, readOptions, resetLimits, airportChange } from './TripControls.jsx'
import { TicketHint, TicketOffers } from './TicketOffers.jsx'
import './BalticSchedule.css'

const labels = { all: t('Все виды'), mat: t('Борьба'), ring: t('Ударные'), mma: 'MMA' }
const titles = { ...labels, mat: t('Борьба и грэпплинг'), ring: t('Ударные виды') }
const sports = {
  grappling: t('Грэпплинг'), bjj: 'BJJ', jj: 'Ne-Waza', sambo: t('Боевое самбо'),
  boxing: t('Бокс'), kick: t('Кикбоксинг'), k1: 'K-1', kl: 'Kick Light', wako: 'WAKO', mma: 'MMA',
  wrestling: t('Спортивная борьба'), jiujitsu: t('Джиу-джитсу'), thai: t('Муай-тай'),
}
const formats = {
  '': t('Все форматы'), competitions: t('Соревнования'), sparring: t('Спарринги'),
  camps: t('Сборы'), seminars: t('Семинары'), mats: t('Открытые ковры'),
}
const regionNames = new Intl.DisplayNames([locale()], { type: 'region' })
const countryName = code => code === 'baltic' ? t('Балтия') : regionNames.of(code)
const countries = [...new Set([...data.events, ...data.mats].map(e => e.country).filter(Boolean))]
  .filter(code => !balticCountries.includes(code))
  .sort((a, b) => countryName(a).localeCompare(countryName(b), locale()))
const regions = ['baltic', ...balticCountries, ...countries]
const status = {
  pending: t('Программа уточняется'), uncertain: t('Дата под вопросом'), plan: t('План'),
  domestic: t('Уточнить допуск'), team: t('Клубный матч'), stage: t('Даты этапа'),
  start: t('Старт'), check: t('Уточнить'), show: t('По приглашению'), camp: t('Сбор'),
  seminar: t('Семинар'), sparring: t('Спарринги'), waitlist: t('Лист ожидания'),
  listing: t('По данным каталога'), late: t('Срок прошёл'),
}
const monthName = n => new Date(2027, n - 1, 1).toLocaleDateString(locale(), { month: 'long' })
const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
const weekday = date => date.toLocaleDateString(locale(), { weekday: 'short' })
const dayMonth = date => date.slice(8) + '.' + date.slice(5, 7)
const cost = row => {
  if (row.feeSchedule) return row.trip.fee == null ? t('Срок прошёл') : row.trip.fee + ' €'
  return row.fee ? (row.from ? t('от') + ' ' : '') + row.fee : '—'
}
const distance = row => row.km == null ? '—' : row.km === 0 ? t('Дома') : row.km + ' ' + t('км')
const city = row => (lang === 'ru' && row.cityRu) || row.city || t('Город уточняется')
const join = parts => parts.filter(Boolean).join(' · ')

function When({ event: e }) {
  if (e.date.length === 7) return <><b>{monthName(+e.date.slice(5))}</b><small>{t('Без точного дня')}</small></>
  const first = e.end?.slice(0, 7) === e.date.slice(0, 7) ? e.date.slice(8) : dayMonth(e.date)
  const dow = iso => weekday(new Date(iso + 'T12:00:00'))
  return <>
    <b>{first}{e.end && '–' + dayMonth(e.end)}</b>
    <small>{dow(e.date)}{e.end && '–' + dow(e.end)}</small>
    {e.alternative && <small className="bs-alert">{t('или')} {e.alternative}</small>}
  </>
}

function SourceLinks({ row }) {
  const destination = [row.address, row.city, row.country].filter(Boolean).join(', ')
  const info = lang === 'ru' ? row.info : lang === 'lv' ? row.infoLv : row.infoEn
  return <div className="bs-links">
    {info && <p>{info}</p>}
    {row.poster && <a href={row.poster} target="_blank" rel="noreferrer">{t('Афиша')} ↗</a>}
    <a href={row.url} target="_blank" rel="noreferrer">{row.lastSaturday ? t('Сайт зала') : t('Источник')} ↗</a>
    {row.registration && <a href={row.registration} target="_blank" rel="noreferrer">Smoothcomp ↗</a>}
    {row.extra && <a href={row.extra} target="_blank" rel="noreferrer">{t('Подробнее')} ↗</a>}
    {row.city && !row.city.includes('/') && <a href={'https://www.google.com/maps/dir/?api=1&origin=Daugavpils%2C+LV&destination=' + encodeURIComponent(destination) + '&travelmode=driving'} target="_blank" rel="noreferrer">{t('Маршрут')} ↗</a>}
  </div>
}

function Slots({ mat }) {
  return <>
    {mat.lastSaturday && <span><b>{mat.monthlyDate || t('Последняя суббота месяца')}</b> {mat.lastSaturday}</span>}
    {mat.weekly.map(([day, time]) => <span key={day}>{weekday(new Date(2027, 0, 3 + day))} {time}</span>)}
    {mat.dates.map(([date, time]) => <span key={date}>{date} {time}</span>)}
  </>
}

function ScheduleTable({ rows, heading, openMat = false, chooseAirport, change, values }) {
  const hint = openMat
    ? t('Время местное. Перед поездкой уточните расписание и гостевой взнос у клуба.')
    : t('Километры от Даугавпилса в одну сторону. Прочерк означает, что данных пока нет.')
  return (
    <section className="bs-list">
      <table aria-label={heading} className={openMat ? 'bs-mats' : ''}>
        <colgroup><col /><col /><col /><col /><col /></colgroup>
        <thead>
          <tr><th colSpan={5} className="bs-title">
            <span>Daugavpils Top Team · {t('Европа')} {data.year}</span>
            <h2>{heading}</h2><p>{hint}</p>
          </th></tr>
          <tr className="bs-columns">
            <th>{openMat ? t('Время') : t('Дата и день')}</th><th>{openMat ? t('Зал и адрес') : t('Событие и дисциплины')}</th>
            <th>{t('Город')}</th><th>{t('Дорога')}</th><th>{t('Взнос')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(e => {
            const tags = openMat ? join([e.address || t('Зал уточняется'), e.format, e.monthlyDate && t('Последняя суббота месяца')]) :
              join([status[e.kind], e.sparring && status.sparring, e.time, e.wako && 'WAKO', e.sports.map(s => sports[s]).join(' / '), e.age,
                e.alternative ? t('Даты расходятся') : status[e.status], e.deadline && t('Срок заявки') + ' ' + e.deadline])
            const title = (lang === 'ru' && e.ru) || e.name
            return <tr key={e.id || e.name + e.city} data-key={e.id}>
              <td className="bs-date">{openMat ? <Slots mat={e} /> : <When event={e} />}</td>
              <td className="bs-name">
                <details>
                  <summary><b>{title}</b><small>{tags}</small><TripTotal trip={e.trip} /><TicketHint trip={e.trip} /></summary>
                  <SourceLinks row={e} />
                  {!openMat && <StayOffers row={e} change={change} values={values} />}
                  {!openMat && <TicketOffers row={e} chooseAirport={chooseAirport} />}
                  <TripDetails row={e} />
                </details>
              </td>
              <td className="bs-city">{city(e)} <small>{e.country && countryName(e.country)}</small></td>
              <td className="bs-km">{distance(e)}</td>
              <td className="bs-fee"><small>{t('Взнос')} </small>{cost(e)}</td>
            </tr>
          })}
        </tbody>
      </table>
    </section>
  )
}

export default function BalticSchedule() {
  const [params, setParams] = useSearchParams()
  const current = useRef(params)
  useLayoutEffect(() => { current.current = params }, [params])
  const [, setDay] = useState(() => rigaDay())
  useEffect(() => {
    const check = () => setDay(rigaDay())
    const timer = setInterval(check, 30000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  const group = Object.hasOwn(groups, params.get('group')) ? params.get('group') : 'all'
  const month = months.includes(params.get('month')) ? params.get('month') : ''
  const country = regions.includes(params.get('country')) ? params.get('country') : ''
  const format = Object.hasOwn(formats, params.get('format')) ? params.get('format') : ''
  const choices = format === 'mats' ? ['bjj', 'grappling'] : group === 'all'
    ? Object.keys(sports) : [...groups[group], ...(group === 'ring' ? ['wako'] : [])]
  const sport = choices.includes(params.get('sport')) ? params.get('sport') : ''
  const options = readOptions(params, data.year)
  const { events, mats } = selectSchedule(data, { group, sport, format, month, country, ...options })
  const change = updates => {
    const next = new URLSearchParams(current.current)
    for (const [key, value] of Object.entries(updates)) value ? next.set(key, value) : next.delete(key)
    current.current = next
    setParams(next, { replace: true })
  }
  const location = country && countryName(country)
  const filters = [location, sport && group !== 'mma' && sports[sport], month && monthName(+month),
    (options.start || options.end) && [dayMonth(options.start || '2027-01-01'), dayMonth(options.end || '2027-12-31')].join('–'),
    options.maxKm && '≤ ' + options.maxKm + ' ' + t('км'),
    options.maxFee && t('Взнос') + ' ≤ ' + options.maxFee + ' €',
    options.maxTotal && t('Поездка') + ' ≤ ' + options.maxTotal + ' €']
  const title = join([format && formats[format], (!format || group !== 'all') && titles[group], ...filters])
  const chooseAirport = code => change({ ...airportChange(params, options.settings.airport, code), transport: 'plane' })
  const tables = <>
    {events.length > 0 && <ScheduleTable rows={events} values={options.settings.venue} heading={title} chooseAirport={chooseAirport} change={change} />}
    {mats.length > 0 && <ScheduleTable rows={mats} openMat heading={join([t('Открытые ковры'), ...filters])} />}
  </>
  return (
    <section className="bs">
      <h1 className="text-2xl">{t('Мероприятия')} · {t('Европа')} {data.year}</h1>
      <div className="bs-switch" role="group" aria-label={t('Выбрать направление')}>
        {Object.entries(labels).map(([key, label]) =>
          <button key={key} type="button" aria-pressed={key === group} onClick={() => change({
            group: key, sport: '', format: format === 'mats' && ['mma', 'ring'].includes(key) ? '' : format,
          })}>{label}</button>)}
      </div>
      <div className="bs-formats" role="group" aria-label={t('Формат')}>
        {Object.entries(formats).map(([key, label]) =>
          <button key={key} type="button" data-format={key} aria-pressed={format === key} onClick={() => change({
            format: key, group: key === 'mats' && ['mma', 'ring'].includes(group) ? 'all' : group,
            sport: key === 'mats' && !['bjj', 'grappling'].includes(sport) ? '' : sport,
          })}>{label}</button>)}
      </div>
      <div className="bs-filters">
        <select aria-label={t('Страна')} value={country} onChange={e => change({ country: e.target.value })}>
          <option value="">{t('Все страны')}</option>
          {regions.map(code => <option key={code} value={code}>{countryName(code)}</option>)}
        </select>
        <select aria-label={t('Дисциплина')} value={sport} disabled={group === 'mma'} onChange={e => change({ sport: e.target.value })}>
          <option value="">{group === 'mma' ? 'MMA' : t('Все дисциплины')}</option>
          {choices.map(s => <option key={s} value={s}>{sports[s]}</option>)}
        </select>
        <select aria-label={t('Месяц')} value={month} onChange={e => change({ month: e.target.value, start: '', end: '' })}>
          <option value="">{t('Предстоящие')}</option>
          {months.map(n => <option key={n} value={n}>{monthName(+n)}</option>)}
        </select>
        <button type="button" disabled={!events.length && !mats.length} className="btn-outline" onClick={() => window.print()}>{t('Печать А4')}</button>
      </div>
      {!month && !options.start && !options.end && <p className="bs-note">{t('Чтобы увидеть прошедшие события, выберите месяц или даты.')}</p>}
      <TripControls options={options} change={change} params={params} year={data.year} />
      {format === 'camps' && <p className="bs-note">{t('Подборка DTT для 16+. Допуск до 18 лет уточняйте у организатора.')}</p>}
      {options.start && options.end && options.start > options.end &&
        <p role="alert">{t('Конечная дата раньше начальной.')}</p>}
      <div className="bs-total">
        <span aria-live="polite">{join([events.length && t('Событий') + ' ' + events.length,
          mats.length && t('Залов') + ' ' + mats.length, t('Обновлено') + ' ' + data.checked.split('-').reverse().join('.')])}</span>
        {(group !== 'all' || format || country || sport || month || Object.keys(resetLimits).some(k => options[k])) &&
          <button type="button" onClick={() => change({ group: '', format: '', sport: '', month: '', country: '', ...resetLimits })}>{t('Сбросить')}</button>}
      </div>
      {!events.length && !mats.length && <p role="status">{t('Нет событий по выбранным условиям.')}</p>}
      {tables}
    </section>
  )
}
