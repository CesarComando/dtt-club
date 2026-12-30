import { useSearchParams } from 'react-router-dom'
import { lang, locale, t } from '../lib/i18n.jsx'
import { groups, selectSchedule } from '../lib/balticSchedule.js'
import data from '../data/baltic2027.json'
import './BalticSchedule.css'

const labels = { all: t('Все виды'), mat: t('Борьба'), ring: t('Ударные'), mma: 'MMA' }
const titles = { ...labels, mat: t('Борьба и грэпплинг'), ring: t('Ударные виды') }
const sports = {
  grappling: t('Грэпплинг'), bjj: 'BJJ', jj: 'Ne-Waza', sambo: t('Боевое самбо'),
  boxing: t('Бокс'), kick: t('Кикбоксинг'), k1: 'K-1', kl: 'Kick Light', wako: 'WAKO', mma: 'MMA',
}
const status = {
  pending: t('Программа уточняется'), uncertain: t('Дата под вопросом'), plan: t('План'),
  domestic: t('Уточнить допуск'), team: t('Клубный матч'), stage: t('Даты этапа'),
  start: t('Старт'), check: t('Уточнить'), show: t('По приглашению'), camp: t('Сбор'),
}
const monthName = n => new Date(2027, n - 1, 1).toLocaleDateString(locale(), { month: 'long' })
const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
const weekday = date => date.toLocaleDateString(locale(), { weekday: 'short' })
const dayMonth = date => date.slice(8) + '.' + date.slice(5, 7)
const cost = row => row.fee || '—'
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
  return <div className="bs-links">
    {lang === 'ru' && row.info && <p>{row.info}</p>}
    <a href={row.url} target="_blank" rel="noreferrer">{t('Источник')} ↗</a>
    {row.registration && <a href={row.registration} target="_blank" rel="noreferrer">Smoothcomp ↗</a>}
    {row.extra && <a href={row.extra} target="_blank" rel="noreferrer">{t('Подробнее')} ↗</a>}
    {row.city && !row.city.includes('/') && <a href={'https://www.google.com/maps/dir/?api=1&origin=Daugavpils%2C+LV&destination=' + encodeURIComponent(destination) + '&travelmode=driving'} target="_blank" rel="noreferrer">{t('Маршрут')} ↗</a>}
  </div>
}

function Slots({ mat }) {
  return <>
    {mat.weekly.map(([day, time]) => <span key={day}>{weekday(new Date(2027, 0, 3 + day))} {time}</span>)}
    {mat.dates.map(([date, time]) => <span key={date}>{date} {time}</span>)}
  </>
}

function ScheduleTable({ rows, heading, openMat = false }) {
  const hint = openMat
    ? t('Время местное. Перед поездкой уточните расписание и гостевой взнос у клуба.')
    : t('Километры от Даугавпилса в одну сторону. Прочерк означает, что данных пока нет.')
  return (
    <section className="bs-list">
      <table aria-label={heading} className={openMat ? 'bs-mats' : ''}>
        <colgroup><col /><col /><col /><col /><col /></colgroup>
        <thead>
          <tr><th colSpan={5} className="bs-title">
            <span>Daugavpils Top Team · {t('Балтия')} 2027</span>
            <h2>{heading}</h2><p>{hint}</p>
          </th></tr>
          <tr className="bs-columns">
            <th>{openMat ? t('Время') : t('Дата и день')}</th><th>{openMat ? t('Зал и адрес') : t('Турнир и дисциплины')}</th>
            <th>{t('Город')}</th><th>{t('Дорога')}</th><th>{t('Взнос')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(e => {
            const tags = openMat ? join([e.address || t('Зал уточняется'), e.format]) :
              join([e.wako && 'WAKO', e.sports.map(s => sports[s]).join(' / '), e.age, status[e.kind],
                e.alternative ? t('Даты расходятся') : status[e.status], e.deadline && t('Срок заявки') + ' ' + e.deadline])
            const title = (lang === 'ru' && e.ru) || e.name
            return <tr key={e.id || e.name} data-key={e.id}>
              <td className="bs-date">{openMat ? <Slots mat={e} /> : <When event={e} />}</td>
              <td className="bs-name">
                <details>
                  <summary><b>{title}</b><small>{tags}</small></summary>
                  <SourceLinks row={e} />
                </details>
              </td>
              <td className="bs-city">{city(e)} <small>{e.country}</small></td>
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
  const group = Object.hasOwn(groups, params.get('group')) ? params.get('group') : 'all'
  const choices = group === 'all' ? Object.keys(sports) : [...groups[group], ...(group === 'ring' ? ['wako'] : [])]
  const month = months.includes(params.get('month')) ? params.get('month') : ''
  const allowMats = group === 'mat' || group === 'all'
  const format = params.get('format') === 'competitions' ? 'competitions' : allowMats && params.get('format') === 'mats' ? 'mats' : ''
  const sport = format !== 'mats' && choices.includes(params.get('sport')) ? params.get('sport') : ''
  const { events, mats } = selectSchedule(data, { group, sport, format, month })
  const change = updates => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(updates)) value ? next.set(key, value) : next.delete(key)
    setParams(next, { replace: true })
  }
  const title = join([titles[group], sport && group !== 'mma' && sports[sport], month && monthName(+month)])
  const tables = <>
    {events.length > 0 && <ScheduleTable rows={events} heading={title} />}
    {mats.length > 0 && <ScheduleTable rows={mats} openMat heading={join([t('Открытые ковры'), month && monthName(+month)])} />}
  </>
  return (
    <section className="bs">
      <h1 className="text-2xl">{t('Балтия')} 2027</h1>
      <div className="bs-switch" role="group" aria-label={t('Выбрать направление')}>
        {Object.entries(labels).map(([key, label]) =>
          <button key={key} type="button" aria-pressed={key === group} onClick={() => change({ group: key, sport: '', format: '' })}>{label}</button>)}
      </div>
      <div className="bs-filters">
        <select aria-label={t('Дисциплина')} value={sport} disabled={format === 'mats' || group === 'mma'} onChange={e => change({ sport: e.target.value })}>
          <option value="">{group === 'mma' ? 'MMA' : t('Все дисциплины')}</option>
          {choices.map(s => <option key={s} value={s}>{sports[s]}</option>)}
        </select>
        <select aria-label={t('Формат')} value={format} onChange={e => change({ format: e.target.value, sport: e.target.value === 'mats' ? '' : sport })}>
          <option value="">{t('Все форматы')}</option><option value="competitions">{t('Соревнования')}</option>
          {allowMats && <option value="mats">{t('Открытые ковры')}</option>}
        </select>
        <select aria-label={t('Месяц')} value={month} onChange={e => change({ month: e.target.value })}>
          <option value="">{t('Весь год')}</option>
          {months.map(n => <option key={n} value={n}>{monthName(+n)}</option>)}
        </select>
        <button type="button" disabled={!events.length && !mats.length} className="btn-outline" onClick={() => window.print()}>{t('Печать А4')}</button>
      </div>
      <p className="bs-total">{join([events.length && t('Соревнований и сборов') + ' ' + events.length,
        mats.length && t('Залов') + ' ' + mats.length, t('Сверено') + ' ' + data.checked.split('-').reverse().join('.')])}</p>
      {!events.length && !mats.length && <p role="status">{t('Нет событий по выбранным условиям.')}</p>}
      {tables}
    </section>
  )
}
