// База отдаёт не больше 1000 строк за раз — забираем частями, чтобы счёт не обрезался.
// order — колонки, по которым строки однозначно упорядочены (ключ таблицы).
export async function fetchAll(query, order = ['id']) {
  const size = 1000
  const rows = []
  for (let from = 0; ; from += size) {
    let q = query()
    for (const c of order) q = q.order(c)
    const { data, error } = await q.range(from, from + size - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < size) return rows
  }
}
