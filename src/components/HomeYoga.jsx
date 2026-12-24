import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/AuthContext.jsx'
import { loadYogaSchedule } from '../lib/yoga.js'
import { t } from '../lib/i18n.jsx'
import YogaArt from './YogaArt.jsx'

// Главная: карточка «Йога». Гости видят её, когда в расписании есть занятия;
// главный тренер — всегда, чтобы подготовить раздел заранее.
export default function HomeYoga() {
  const { profile } = useAuth()
  const [open, setOpen] = useState(false)
  useEffect(() => {
    loadYogaSchedule().then((s) => setOpen(s.length > 0)).catch(() => {})
  }, [])
  const admin = profile?.role === 'admin'
  if (!open && !admin) return null
  return (
    <Link to="/yoga" className="yoga-card">
      <YogaArt className="h-36 w-full" />
      <div className="flex items-center justify-between gap-4 p-5">
        <div>
          <h2 className="text-2xl">{t('Йога')}</h2>
          <p className="mt-1 text-sm">{open ? t('Спокойные занятия в нашем зале. Расписание и запись.') : t('Пока видите только вы: в расписании нет занятий.')}</p>
        </div>
        <span className="shrink-0 rounded-full bg-[#0a6c77] px-5 py-3 text-sm font-semibold text-white">{t('Открыть')}</span>
      </div>
    </Link>
  )
}
