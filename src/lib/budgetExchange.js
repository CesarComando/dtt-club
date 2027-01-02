// Integer cents and YYYYMM avoid locale-specific dates and decimal separators.
const periods = year => Array.from({ length: 12 }, (_, i) => year + String(i + 1).padStart(2, '0'))

export function actualsTSV(year, rows) {
  return periods(year).map(id => {
    const row = rows.find(r => r.key === id.slice(0, 4) + '-' + id.slice(4))
    const amounts = row ? [row.income_bank, row.income_app, row.expenses] : ['', '', '']
    if (row && !amounts.every(Number.isSafeInteger)) throw new Error('Invalid budget totals')
    return [id, ...amounts].join('\t')
  }).join('\n')
}

export function readPlan(year, value) {
  const lines = value.replace(/\r/g, '').replace(/\n+$/, '').split('\n')
  if (lines.length !== 12) return null
  const result = []
  for (const [i, id] of periods(year).entries()) {
    const [key, income, expense, ...rest] = lines[i].split('\t')
    if (id !== key || rest.length) return null
    if (!income && !expense) continue
    if (![income, expense].every(v => /^\d+$/.test(v) && Number.isSafeInteger(Number(v)))) return null
    result.push({ key: id.slice(0, 4) + '-' + id.slice(4), income: Number(income), expense: Number(expense) })
  }
  return result.length ? result : null
}
