import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../lib/AuthContext.jsx'
import { loadCatalog, loadMyBilling, formatPrice, formatDay } from '../lib/payments.js'
import { loadUpcoming, sessionDay, sessionTime } from '../lib/booking.js'
import { t, tData } from '../lib/i18n.jsx'

// Кнопка «Спросить» (справа внизу, над таб-баром) и окно «Частые вопросы».
// Без ИИ: готовые ответы. Абонемент, ближайшие тренировки и цены берутся из приложения
// (те же данные, что в Кабинете), остальное — постоянные тексты на трёх языках.
// Поменять текст ответа: правка здесь + перевод в src/i18n/lv|en/qa.js.
const PHONE = '+371 27 167 013'

const STATIC = [
  [t('Первая тренировка платная?'), t('Первая тренировка — бесплатно. Перед ней подписываются правила клуба, за ребёнка — родитель.')],
  [t('Как записаться на тренировку?'), t('Кабинет → «Запись на тренировки»: нажмите «Записаться» у нужного дня. Передумали — там же «Отменить».')],
  [t('Как оплатить?'), t('Кабинет → «Оплата»: абонемент или разовая тренировка картой. Платите переводом на счёт — тренер внесёт оплату сам, и вы увидите, до какого числа абонемент.')],
  [t('Абонемент действует в другой секции?'), t('Нет, абонемент действует только в своей секции. В другой секции — разовая оплата.')],
  [t('Что взять на тренировку?'), t('Удобную спортивную одежду, воду и полотенце. Для грэпплинга кимоно не нужно (no-gi). Про защиту для MMA спросите тренера. В зале есть раздевалки и душ.')],
  [t('С какого возраста можно?'), t('Взрослые группы — 18–45 лет, детская группа — 5–8 класс. Новичкам в MMA — группа «новички» (пн, ср, пт 17:00).')],
  [t('Обязательны ли спарринги?'), t('Нет, спарринги добровольные. Если участвуете — контроль обязателен.')],
  [t('Есть индивидуальные тренировки?'), t('Да: индивидуальная тренировка 1,5–2 часа — 25 €. Договориться — с тренером в WhatsApp.')],
  [t('Травма или плохое самочувствие'), t('Обратитесь к врачу и обязательно предупредите тренера до тренировки.')],
  [t('Как связаться с тренером?'), t('Телефон и WhatsApp: {phone}. Сайт daugavpilstopteam.lv.', { phone: PHONE })],
]

// Ответы из данных приложения (только свои данные ученика).
async function myMembership(userId) {
  const o = (await loadMyBilling(userId))?.overview
  if (!o?.valid_until) return t('Данных об абонементе пока нет. Оплата — в Кабинете → «Оплата». Платили переводом — тренер скоро внесёт.')
  const today = new Date().toISOString().slice(0, 10)
  return o.valid_until >= today
    ? t('Ваш абонемент действует до {date}.', { date: formatDay(o.valid_until) })
    : t('Ваш абонемент закончился {date}. Продлить — Кабинет → «Оплата».', { date: formatDay(o.valid_until) })
}

async function nextTrainings() {
  const list = (await loadUpcoming(7)) ?? []
  if (!list.length) return t('На ближайшие 7 дней тренировок в расписании нет.')
  const lines = list.slice(0, 10).map((s) =>
    `• ${sessionDay(s.starts_at)} · ${sessionTime(s)} · ${tData(s.title)}${s.cancelled ? ` · ${t('Тренировка отменена')}` : ''}`)
  return `${lines.join('\n')}\n\n${t('Записаться — Кабинет → «Запись на тренировки».')}`
}

async function prices() {
  const list = ((await loadCatalog()) ?? []).filter((p) => p.kind === 'membership' || p.kind === 'single')
  if (!list.length) return t('Цены уточните у тренера: {phone}.', { phone: PHONE })
  const lines = list.map((p) =>
    `• ${tData(p.title)}: ${formatPrice(p.amount_cents, p.currency)}${p.billing_interval === 'month' ? ` ${t('в месяц')}` : ''}`)
  return `${lines.join('\n')}\n\n${t('Индивидуальная тренировка 1,5–2 часа — 25 €. Первая тренировка — бесплатно.')}`
}

export default function AskClub() {
  const { user, profile } = useAuth()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState(null) // { q, a }

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  // Только для вошедших; в панели тренера и на экране отметки кнопка не нужна.
  if (!user || profile?.role === 'yoga' || pathname.startsWith('/admin') || pathname.startsWith('/checkin') || pathname.startsWith('/chat/')) return null

  const LIVE = [
    [t('До какого числа мой абонемент?'), () => myMembership(user.id)],
    [t('Когда ближайшие тренировки?'), nextTrainings],
    [t('Сколько стоит абонемент?'), prices],
  ]

  const show = async (q, answer) => {
    if (typeof answer === 'string') return setPicked({ q, a: answer })
    setPicked({ q, a: t('Загрузка…') })
    try {
      setPicked({ q, a: await answer() })
    } catch {
      setPicked({ q, a: t('Не получилось загрузить. Проверьте интернет или посмотрите в Кабинете.') })
    }
  }

  const close = () => {
    setOpen(false)
    setPicked(null)
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-24 right-3 z-40 flex items-center gap-2 rounded-full bg-accent p-3.5 font-display sm:right-4 sm:px-4 sm:py-3 text-sm uppercase tracking-wider text-white shadow-lg shadow-black/60 hover:bg-accent/90 md:bottom-6"
          aria-label={t('Частые вопросы')}
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
          </svg>
          {/* На телефоне — только значок: кнопка не закрывает «Записаться», «Оплатить» и т.п. */}
          <span className="hidden sm:inline">{t('Спросить')}</span>
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 md:items-center" onClick={close}>
          <div
            role="dialog"
            aria-label={t('Частые вопросы')}
            className="flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-xl border border-line bg-ink md:max-h-[70vh] md:rounded-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div className="border-l-4 border-accent pl-3">
                <p className="font-display text-lg uppercase tracking-wider">{t('Частые вопросы')}</p>
                <p className="text-xs text-neutral-500">{t('Нет нужного ответа — напишите тренеру в WhatsApp: {phone}', { phone: PHONE })}</p>
              </div>
              <button type="button" onClick={close} className="p-2 text-neutral-400 hover:text-white" aria-label={t('Закрыть')}>✕</button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {picked ? (
                <div className="space-y-3">
                  <p className="font-display uppercase tracking-wider text-neutral-200">{picked.q}</p>
                  <p className="whitespace-pre-wrap rounded-lg border border-line bg-white/5 px-3 py-2 text-sm text-neutral-100">{picked.a}</p>
                  <button type="button" onClick={() => setPicked(null)} className="text-sm text-accent hover:underline">
                    ← {t('Все вопросы')}
                  </button>
                </div>
              ) : (
                <ul className="space-y-2">
                  {[...LIVE, ...STATIC].map(([q, a]) => (
                    <li key={q}>
                      <button type="button" onClick={() => show(q, a)}
                        className="w-full rounded-lg border border-line px-3 py-2.5 text-left text-sm text-neutral-200 hover:border-accent">
                        {q}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
