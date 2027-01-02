import { useEffect, useState } from 'react'
import { t } from '../lib/i18n.jsx'
import { EXERCISES, better, loadSparring, loadTests, monthTitle, show, sparringTotals } from '../lib/clubTests.js'

// Дневник → «Оценки» (слой 60): мои результаты теста и мои спарринги. База отдаёт ученику только его строки.
export default function MyResults() {
  const [data, setData] = useState(null)

  useEffect(() => {
    // Таблиц ещё нет или нет сети — блок просто не показываем, дневник работает дальше
    Promise.all([loadTests(), loadSparring()]).then(([tests, spar]) => setData({ tests, spar })).catch(() => {})
  }, [])

  if (!data) return null
  const [last, prev] = [...data.tests].sort((a, b) => (a.month < b.month ? 1 : -1))
  const total = sparringTotals(data.spar)

  return (
    <section className="card space-y-3">
      <h2 className="text-xl">{t('Мои результаты')}</h2>
      {last ? (
        <table className="w-full text-right text-sm tabular-nums">
          <thead className="text-xs text-neutral-400">
            <tr>
              <th className="pb-1 text-left font-normal">{t('Тест месяца')}</th>
              {prev && <th className="pb-1 pl-2 font-normal">{monthTitle(prev.month)}</th>}
              <th className="pb-1 pl-2 font-normal">{monthTitle(last.month)}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {EXERCISES.map((x) => {
              const diff = last[x.key] != null && prev?.[x.key] != null ? last[x.key] - prev[x.key] : 0
              return (
                <tr key={x.key}>
                  <td className="py-1.5 text-left text-neutral-300">{x.label}</td>
                  {prev && <td className="py-1.5 pl-2 text-neutral-400">{show(x, prev[x.key])}</td>}
                  <td className="py-1.5 pl-2 font-display text-lg">
                    {diff !== 0 && <span className={`mr-2 font-sans text-xs ${better(x, diff) ? 'text-emerald-400' : 'text-neutral-400'}`}>{diff > 0 ? '+' : '−'}{show(x, Math.abs(diff))}</span>}
                    {show(x, last[x.key])}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      ) : (
        <p className="text-sm text-neutral-400">{t('Результатов теста пока нет — тренер впишет их после теста.')}</p>
      )}
      <div className="grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
        {[[total.month, t('Спаррингов за месяц')], [total.year, t('За год')], [total.all, t('Всего')]].map(([v, l]) => (
          <div key={l}>
            <p className="font-display text-xl">{v}</p>
            <p className="text-[11px] uppercase tracking-wider text-neutral-400">{l}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
