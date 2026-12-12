import { WEEK_DAYS } from '../data/club.js'
import { t } from '../lib/i18n.jsx'

// Сегодняшний день в формате 'Пн'…'Вс' (getDay(): 0 = воскресенье).
const TODAY = WEEK_DAYS[(new Date().getDay() + 6) % 7]

export default function TeamCard({ team }) {
  const { name, discipline, prices, classes } = team
  const activeDays = new Set(classes.flatMap((c) => c.days))

  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-accent/40 bg-gradient-to-b from-accent/10 via-panel to-panel shadow-[0_0_40px_-18px] shadow-accent/60">
      {/* Шапка */}
      <header className="border-b border-line p-5">
        <span className="inline-block rounded-full bg-accent px-3 py-1 text-xs font-semibold uppercase tracking-wider text-white">{discipline}</span>
        <h3 className="mt-3 text-2xl leading-tight md:text-3xl">{name}</h3>
      </header>

      {/* Дни недели, в которые есть тренировки */}
      <div className="grid grid-cols-7 gap-1.5 px-4 pt-5 sm:gap-2 sm:px-5">
        {WEEK_DAYS.map((d) => (
          <span
            key={d}
            className={`rounded-md border py-2 text-center text-[11px] font-semibold uppercase sm:text-xs ${
              d === TODAY
                ? 'border-accent bg-accent/15 text-white'
                : activeDays.has(d)
                  ? 'border-white/30 bg-white/5 text-white'
                  : 'border-line bg-ink/40 text-neutral-600'
            }`}
          >
            {d}
          </span>
        ))}
      </div>

      {/* Расписание */}
      <ul className="flex-1 divide-y divide-line px-4 py-2 sm:px-5">
        {classes.map((c, i) => {
          const isToday = c.days.includes(TODAY)
          return (
            <li key={i} className="flex items-center justify-between gap-3 py-4">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-lg font-semibold leading-tight">
                  {c.title}
                  {isToday && (
                    <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] uppercase tracking-wider">
                      {t('Сегодня')}
                    </span>
                  )}
                </p>
                <p className="mt-1 text-sm text-neutral-400">{c.days.join(' · ')}</p>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-md border border-line bg-ink/60 px-2.5 py-1.5 font-display text-base tabular-nums sm:px-3 sm:text-lg">{c.time}</span>
            </li>
          )
        })}
      </ul>

      {/* Цены */}
      <footer className="grid grid-cols-2 border-t border-line">
        <div className="p-5">
          <p className="label">{t('Абонемент')}</p>
          <p className="font-display text-4xl">
            {prices.monthly}€<span className="text-base text-neutral-400">{t('/мес')}</span>
          </p>
        </div>
        <div className="border-l border-line p-5">
          <p className="label">{t('Разовая')}</p>
          <p className="font-display text-4xl">{prices.single}€</p>
        </div>
      </footer>
    </article>
  )
}
