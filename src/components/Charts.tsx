import { useId } from 'react'
import { Area, AreaChart, Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const AXIS = { stroke: 'transparent', tick: { fill: '#8d8d99', fontSize: 11 }, tickLine: false, axisLine: false }
const TIP = {
  contentStyle: { background: '#050507', border: '1px solid #2c2c35', borderRadius: 14, fontSize: 12, padding: '6px 10px' },
  labelStyle: { color: '#8d8d99' },
  itemStyle: { color: '#f4f4f6', fontWeight: 700 },
}
const ACCENT = '#a898ff'

export interface Point { label: string; value: number }

/** Single series, so no legend: the card title names it. Soft area under a lavender line. */
export function TrendLine({ data, unit = '', height = 200, fmt }: { data: Point[]; unit?: string; height?: number; fmt?: (v: number) => string }) {
  const id = useId().replace(/:/g, '')
  if (data.length < 2) return <div className="empty small">Log this a couple more times to see a trend.</div>
  const f = fmt ?? ((v: number) => `${Math.round(v * 10) / 10}${unit ? ' ' + unit : ''}`)
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 10, right: 6, bottom: 0, left: -14 }}>
        <defs>
          <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={ACCENT} stopOpacity={0.35} />
            <stop offset="100%" stopColor={ACCENT} stopOpacity={0} />
          </linearGradient>
        </defs>
        <XAxis dataKey="label" {...AXIS} minTickGap={24} />
        <YAxis {...AXIS} domain={['auto', 'auto']} tickFormatter={(v) => f(v).replace(` ${unit}`, '')} width={48} />
        <Tooltip {...TIP} formatter={(v) => [f(Number(v)), '']} separator="" cursor={{ stroke: '#8d8d99', strokeDasharray: '4 4' }} />
        <Area type="monotone" dataKey="value" stroke={ACCENT} strokeWidth={2.5} fill={`url(#g${id})`}
          dot={data.length > 30 ? false : { r: 4, fill: ACCENT, stroke: '#16161b', strokeWidth: 2 }} activeDot={{ r: 6, stroke: '#16161b', strokeWidth: 2 }} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

/**
 * Pill-shaped bars on a striped track. The latest bar (the current period) is solid lavender,
 * the rest are striped; a dashed line marks the average.
 */
export function Bars({ data, height = 190, fmt, highlightLast = true }: { data: Point[]; height?: number; fmt?: (v: number) => string; highlightLast?: boolean }) {
  const id = useId().replace(/:/g, '')
  const f = fmt ?? ((v: number) => String(Math.round(v * 10) / 10))
  const nonZero = data.filter((d) => d.value > 0)
  const avg = nonZero.length ? nonZero.reduce((a, d) => a + d.value, 0) / nonZero.length : 0
  const max = Math.max(1, ...data.map((d) => d.value))
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 14, right: 6, bottom: 0, left: -14 }} barCategoryGap="18%">
        <defs>
          <pattern id={`s${id}`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" fill="#1d1d24" />
            <rect width="3" height="8" fill="#2a2a33" />
          </pattern>
        </defs>
        <XAxis dataKey="label" {...AXIS} minTickGap={12} />
        <YAxis {...AXIS} allowDecimals={false} tickFormatter={f} width={52} domain={[0, max]} />
        <Tooltip {...TIP} formatter={(v) => [f(Number(v)), '']} separator="" cursor={false} />
        <Bar dataKey="value" radius={999} maxBarSize={30} background={{ fill: `url(#s${id})`, radius: 999 } as never}>
          {data.map((_, i) => (
            <Cell key={i} fill={highlightLast && i === data.length - 1 ? ACCENT : '#3a3a46'} />
          ))}
        </Bar>
        {avg > 0 && (
          <ReferenceLine y={avg} stroke="#f4f4f6" strokeOpacity={0.5} strokeDasharray="4 4"
            label={{ value: `avg ${f(avg)}`, position: 'insideTopLeft', fill: '#f4f4f6', fontSize: 10, fontWeight: 700 }} />
        )}
      </BarChart>
    </ResponsiveContainer>
  )
}
