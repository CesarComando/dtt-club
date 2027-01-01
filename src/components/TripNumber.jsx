import { useLayoutEffect, useRef, useState } from 'react'

// Keep typing independent of route transitions and recalculating the entire calendar.
export default function TripNumber({ name, value, placeholder, count, change, max }) {
  const [draft, setDraft] = useState(value)
  const timer = useRef()
  const pending = useRef(false)
  const latest = useRef(change)
  useLayoutEffect(() => { latest.current = change })
  useLayoutEffect(() => {
    if (!pending.current) setDraft(value)
  }, [value])
  useLayoutEffect(() => () => clearTimeout(timer.current), [])

  function commit(raw) {
    clearTimeout(timer.current)
    if (!pending.current) return
    pending.current = false
    const n = raw.replace(',', '.').replace(/^\./, '0.').replace(/\.$/, '')
    const next = count && n ? String(Math.min(max ?? Number.MAX_SAFE_INTEGER, Math.max(1, Number(n)))) : n
    setDraft(next)
    if (next !== value) latest.current({ [name]: next })
  }

  function edit(e) {
    const raw = e.target.value
    const pattern = count ? /^\d*$/ : /^\d*([.,]\d*)?$/
    if (!pattern.test(raw) || raw.length > 16) return
    setDraft(raw)
    pending.current = true
    clearTimeout(timer.current)
    if (!/[.,]$/.test(raw)) timer.current = setTimeout(() => commit(raw), 420)
  }
  return <input type="text" inputMode={count ? 'numeric' : 'decimal'} name={name}
    value={draft} placeholder={placeholder} onChange={edit} onBlur={e => commit(e.target.value)}
    onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
}
