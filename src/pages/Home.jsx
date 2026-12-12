import { Link } from 'react-router-dom'
import { CLUB, TEAMS, FIRST_TRAINING_FREE } from '../data/club.js'
import TeamCard from '../components/TeamCard.jsx'
import HomeEvents from '../components/HomeEvents.jsx'
import { useAuth } from '../lib/AuthContext.jsx'
import { t } from '../lib/i18n.jsx'
import heroImg from '../assets/hero-fight.jpg'

const PIN = 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'
const COACH = 'M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10z'
const PHONE = 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z'
const ARROW = 'M5 12h14M13 6l6 6-6 6'
const Ico = ({ d }) => (
  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
)

export default function Home() {
  const { profile } = useAuth()
  // Вошедший ученик видит расписание своего направления (и другого — если включил в кабинете).
  // Гости и тренер видят обе команды.
  const ownOnly =
    profile && profile.role === 'athlete' && ['grappling', 'mma'].includes(profile.discipline) && !profile.cross_training
  const teams = ownOnly ? TEAMS.filter((t) => t.id === profile.discipline) : TEAMS
  return (
    <div className="space-y-10">
      {/* Hero: фото справа (на телефоне — сверху), красное свечение, кнопки */}
      <section className="relative isolate">
        <div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-24 -z-10 h-80 w-80 rounded-full bg-accent/20 blur-3xl" />
        {/* Телефон: фото баннером на всю ширину, плавно уходит в фон */}
        <div className="relative -mx-4 -mt-6 md:hidden">
          <img src={heroImg} alt="" width="936" height="540" className="h-56 w-full object-cover object-[60%_35%]" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/20 to-transparent" />
        </div>
        {/* Компьютер: фото справа за текстом */}
        <div aria-hidden="true" className="absolute inset-y-0 right-0 -z-10 hidden w-[58%] md:block">
          <img src={heroImg} alt="" className="h-full w-full object-cover object-center" />
          <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/40 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-transparent to-ink/70" />
        </div>

        <div className="relative -mt-10 border-l-4 border-accent pl-5 md:mt-0 md:py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-neutral-300">MMA · K1 · Grappling</p>
          <h1 className="mt-3 text-[2.1rem] leading-[0.95] sm:text-5xl md:text-7xl">
            {CLUB.name}
            <span className="block text-accent">& Grappling Team</span>
          </h1>
          <ul className="mt-5 flex flex-col gap-2 text-neutral-300 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-5">
            <li className="flex items-center gap-2">
              <Ico d={PIN} />
              {CLUB.address}
            </li>
            <li className="flex items-center gap-2">
              <Ico d={COACH} />
              {t('Тренер:')} {CLUB.coach}
            </li>
            <li>
              <a href={`tel:${CLUB.coachPhone.replace(/\s/g, '')}`} className="flex items-center gap-2 whitespace-nowrap text-white hover:text-accent">
                <Ico d={PHONE} />
                {CLUB.coachPhone}
              </a>
            </li>
          </ul>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link to="/register" className="btn-primary gap-3 !py-4 text-base shadow-[0_0_28px_-6px] shadow-accent/80">
              {FIRST_TRAINING_FREE ? t('Первая тренировка бесплатно') : t('Записаться')}
              {FIRST_TRAINING_FREE && (
                <span className="rounded-full bg-white px-2 py-0.5 font-sans text-[10px] font-bold tracking-wider text-accent">{t('Акция')}</span>
              )}
              <Ico d={ARROW} />
            </Link>
            <a href="#schedule" className="btn-outline !py-4 text-base bg-ink/60">{t('Расписание и цены')}</a>
          </div>
        </div>
      </section>

      <HomeEvents />

      {/* Команды: расписание + цены */}
      <section id="schedule" className="scroll-mt-24 space-y-4">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-2xl md:text-3xl">{t('Расписание и цены')}</h2>
          {FIRST_TRAINING_FREE && (
            <p className="hidden rounded-full border border-line bg-panel px-4 py-1.5 text-sm text-neutral-300 sm:block">
              {t('Первая тренировка —')} <span className="text-accent">{t('бесплатно')}</span>
            </p>
          )}
        </div>
        <div className={`grid gap-4 ${teams.length > 1 ? 'md:grid-cols-2' : ''}`}>
          {teams.map((t) => (
            <TeamCard key={t.id} team={t} />
          ))}
        </div>
      </section>
    </div>
  )
}
