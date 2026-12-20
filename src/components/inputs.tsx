import { useEffect, useState } from 'react'
import { fmtClock } from '../lib/stats'

export function NumInput({ value, onChange, placeholder, decimal = true }: {
  value: number | undefined; onChange: (v: number | undefined) => void; placeholder?: string; decimal?: boolean
}) {
  const [txt, setTxt] = useState(value == null ? '' : String(value))
  useEffect(() => {
    const parsed = txt === '' ? undefined : parseFloat(txt.replace(',', '.'))
    if (parsed !== value) setTxt(value == null ? '' : String(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <input
      inputMode={decimal ? 'decimal' : 'numeric'}
      placeholder={placeholder}
      value={txt}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const t = e.target.value.replace(decimal ? /[^0-9.,]/g : /[^0-9]/g, '')
        setTxt(t)
        const n = parseFloat(t.replace(',', '.'))
        onChange(t === '' || isNaN(n) ? undefined : n)
      }}
    />
  )
}

/** Accepts "90", "1:30" or "1:02:00". */
export function parseClock(t: string): number | undefined {
  if (!t.trim()) return undefined
  const parts = t.split(':').map((x) => parseInt(x, 10))
  if (parts.some(isNaN)) return undefined
  return parts.reduce((a, b) => a * 60 + b, 0)
}

export function TimeInput({ value, onChange, placeholder = 'm:ss' }: { value?: number; onChange: (v?: number) => void; placeholder?: string }) {
  const [txt, setTxt] = useState(value ? fmtClock(value) : '')
  useEffect(() => {
    if (parseClock(txt) !== value) setTxt(value ? fmtClock(value) : '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <input
      inputMode="numeric"
      placeholder={placeholder}
      value={txt}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const t = e.target.value.replace(/[^0-9:]/g, '')
        setTxt(t)
        onChange(parseClock(t))
      }}
    />
  )
}
