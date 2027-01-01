import { NavLink } from 'react-router-dom'
import { t } from '../lib/i18n.jsx'

export default function DashboardTabs() {
  const tab = ({ isActive }) => isActive ? 'btn-primary' : 'btn-outline'
  return (
    <nav className="grid grid-cols-2 gap-2 sm:flex" aria-label={t('Кабинет')}>
      <NavLink to="/dashboard" end className={tab}>{t('Обзор')}</NavLink>
      <NavLink to="/dashboard/diary" className={tab}>{t('Дневник')}</NavLink>
    </nav>
  )
}
