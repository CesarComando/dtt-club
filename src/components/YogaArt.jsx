// Рисунок раздела йоги: круги дыхания над водой и их отражение. Без картинок из сети.
// breathe — круги медленно «дышат» (index.css → .yoga-breath; при «меньше движения» стоят).
const RINGS = [
  [118, '#e4f6f5'],
  [86, '#c9eceb'],
  [56, '#a2dddd'],
  [28, '#6cc5c8'],
]

export default function YogaArt({ className = '', breathe = false }) {
  return (
    <svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" className={`${breathe ? 'yoga-breath' : ''} ${className}`} aria-hidden="true">
      <defs>
        <clipPath id="yoga-sky"><rect x="-200" y="-200" width="800" height="334" /></clipPath>
        <linearGradient id="yoga-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d3f0ef" />
          <stop offset="0.7" stopColor="#ffffff" />
        </linearGradient>
      </defs>
      <rect x="-200" y="-200" width="800" height="620" fill="#fff" />
      <g clipPath="url(#yoga-sky)">
        <g className="rings">{RINGS.map(([r, fill]) => <circle key={r} cx="200" cy="134" r={r} fill={fill} />)}</g>
      </g>
      <rect x="-200" y="134" width="800" height="86" fill="url(#yoga-water)" />
      <g className="rings" fill="none" stroke="#ffffff" strokeWidth="2.5">
        {RINGS.map(([r]) => <path key={r} d={`M${200 - r * 1.25} 134a${r * 1.25} ${r * 0.52} 0 0 0 ${r * 2.5} 0`} />)}
      </g>
    </svg>
  )
}
