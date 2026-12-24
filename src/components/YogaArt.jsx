// Рисунок раздела йоги: солнце над мягкими холмами. Только цвета темы, без картинок из сети.
export default function YogaArt({ className = '' }) {
  return (
    <svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden="true">
      <rect width="400" height="220" fill="#f1e4d1" />
      <circle cx="285" cy="104" r="84" fill="#f3d9bd" opacity=".55" />
      <circle cx="285" cy="104" r="60" fill="#efcba8" opacity=".6" />
      <circle cx="285" cy="104" r="37" fill="#e6b48c" />
      <path d="M0 150c60-34 112-30 170-6s120 26 230-22v98H0z" fill="#e5d0b3" />
      <path d="M0 178c74-26 130-10 196 2s130 4 204-22v62H0z" fill="#d6ba98" />
      <path d="M0 204c90-20 150-4 220 0s120-6 180-16v32H0z" fill="#c4a17d" />
    </svg>
  )
}
