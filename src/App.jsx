import { lazy, Suspense, useLayoutEffect } from 'react'
import { Routes, Route, Navigate, Link, useLocation } from 'react-router-dom'
import OfflineBanner from './components/OfflineBanner.jsx'
import Navbar from './components/Navbar.jsx'
import AdminRoute from './components/AdminRoute.jsx'
import Home from './pages/Home.jsx'
import InstallApp from './components/InstallApp.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { t } from './lib/i18n.jsx'
import { isYogaPath } from './lib/yoga.js'
import Requisites from './components/Requisites.jsx'
// Страницы грузятся отдельно — первое открытие быстрее (главная не тянет код кабинета и CRM).
const Login = lazy(() => import('./pages/Login.jsx'))
const ResetPassword = lazy(() => import('./pages/ResetPassword.jsx'))
const Register = lazy(() => import('./pages/Register.jsx'))
const loadDashboard = () => import('./pages/Dashboard.jsx')
const Dashboard = lazy(loadDashboard)
const AskClub = lazy(() => import('./components/AskClub.jsx'))
const Tour = lazy(() => import('./components/Tour.jsx'))
// Кабинет — самая частая страница: подгружаем его заранее, когда браузер свободен.
if (typeof window !== 'undefined') (window.requestIdleCallback ?? ((cb) => setTimeout(cb, 1500)))(() => loadDashboard())
const Admin = lazy(() => import('./pages/Admin.jsx'))
const Privacy = lazy(() => import('./pages/Privacy.jsx'))
const Checkin = lazy(() => import('./pages/Checkin.jsx'))
const Invite = lazy(() => import('./pages/Invite.jsx'))
const Diary = lazy(() => import('./pages/Diary.jsx'))
const Shop = lazy(() => import('./pages/Shop.jsx'))
const AdminStudent = lazy(() => import('./pages/AdminStudent.jsx'))
const Gallery = lazy(() => import('./pages/Gallery.jsx'))
const Articles = lazy(() => import('./pages/Articles.jsx'))
const Article = lazy(() => import('./pages/Article.jsx'))
const ArticleEdit = lazy(() => import('./pages/ArticleEdit.jsx'))
const Trial = lazy(() => import('./pages/Trial.jsx'))
const Friends = lazy(() => import('./pages/Friends.jsx'))
const Chat = lazy(() => import('./pages/Chat.jsx'))
// Игры для ума из GRAPPLING WORLD (шахматы, шашки, судоку, реакция) — открыты всем, без входа.
const Games = lazy(() => import('./pages/Games.jsx'))
const Events = lazy(() => import('./pages/Events.jsx'))
const Yoga = lazy(() => import('./pages/Yoga.jsx'))
const YogaTrainer = lazy(() => import('./pages/YogaTrainer.jsx'))

export default function App() {
  const { pathname, search, hash } = useLocation()
  // Раздел йоги — белый с аква-тоном (index.css → .yoga), остальное приложение тёмное.
  const yoga = isYogaPath(pathname)
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('yoga', yoga)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', yoga ? '#ffffff' : '#0a0a0a')
  }, [yoga])
  return (
    <div className="min-h-dvh">
      <ErrorBoundary silent>
        <Navbar />
      </ErrorBoundary>
      <ErrorBoundary silent>
        <Suspense fallback={null}>
          {/* В йоге подсказки про единоборства не нужны */}
          {!yoga && <AskClub />}
          {!yoga && <Tour />}
        </Suspense>
      </ErrorBoundary>
      {/* pb-40 — место под нижний таб-бар и кнопку «Спросить» на мобильных */}
      <main className="mx-auto max-w-5xl px-4 pt-6 pb-40 md:pt-24 md:pb-12">
        <OfflineBanner />
        <InstallApp />
        {/* key={pathname}: после ошибки переход на другую страницу снова работает */}
        <ErrorBoundary key={pathname}>
        <Suspense
          fallback={
            <div className="py-16 text-center">
              <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-line border-t-accent" />
            </div>
          }
        >
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/reset" element={<ResetPassword />} />
          <Route path="/register" element={<Register />} />
          <Route path="/articles" element={<Articles />} />
          <Route path="/articles/new" element={<AdminRoute adminOnly><ArticleEdit /></AdminRoute>} />
          <Route path="/articles/:id" element={<Article />} />
          <Route path="/articles/:id/edit" element={<AdminRoute adminOnly><ArticleEdit /></AdminRoute>} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/dashboard/diary" element={<Diary />} />
          <Route path="/diary" element={<Navigate to={{ pathname: '/dashboard/diary', search, hash }} replace />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/gallery" element={<Gallery />} />
          <Route path="/friends" element={<Friends />} />
          <Route path="/chat/:id" element={<Chat />} />
          <Route path="/games" element={<Games />} />
          <Route path="/events" element={<Events />} />
          {/* Йога: раздел для гостей и отдельный вход тренера по йоге (слой 55) */}
          <Route path="/yoga" element={<Yoga />} />
          <Route path="/yoga/trainer" element={<YogaTrainer />} />
          <Route path="/privacy" element={<Privacy />} />
          {/* Заявка на бесплатную пробную тренировку — без входа (кнопка на сайте клуба) */}
          <Route path="/trial" element={<Trial />} />
          {/* QR-чекин: телефон ученика открывает ссылку из QR на экране тренера */}
          <Route path="/checkin/:token" element={<Checkin />} />
          {/* Постоянный QR на стене зала (слой 43): отметка самому, правила — как у «Я на тренировке» */}
          <Route path="/zal/:group" element={<Checkin />} />
          <Route path="/invite/:token" element={<Invite />} />
          {/* Скрытая панель тренера: нет ссылки в навигации, пускает только role = 'admin'. */}
          <Route path="/admin" element={<AdminRoute><Admin /></AdminRoute>} />
          <Route path="/admin/member/:id" element={<AdminRoute adminOnly><AdminStudent kind="member" /></AdminRoute>} />
          <Route path="/admin/athlete/:id" element={<AdminRoute adminOnly><AdminStudent kind="athlete" /></AdminRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
        </ErrorBoundary>
        <footer className="mt-12 flex flex-wrap justify-center gap-x-4 border-t border-line pt-4 text-center text-xs text-neutral-500">
          {/* Сайт клуба (3 языка, для Google) — в том же стиле; оттуда ведёт кнопка «Войти» сюда. */}
          <a href="https://daugavpilstopteam.lv" target="_blank" rel="noopener" className="inline-block py-3 hover:text-white">
            {t('Сайт клуба')} · daugavpilstopteam.lv
          </a>
          <Link to="/privacy" className="inline-block py-3 hover:text-white">{t('Политика конфиденциальности')}</Link>
          <Requisites />
        </footer>
      </main>
    </div>
  )
}
