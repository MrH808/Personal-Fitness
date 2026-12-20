import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const AXIS = { stroke: '#2d3036', tick: { fill: '#9aa0a8', fontSize: 11 }, tickLine: false }
const TIP = {
  contentStyle: { background: '#23262b', border: '1px solid #2d3036', borderRadius: 8, fontSize: 12 },
  labelStyle: { color: '#9aa0a8' },
  itemStyle: { color: '#f2f3f5' },
}

export interface Point { label: string; value: number }

/** Single series, so no legend: the card title names it. */
export function TrendLine({ data, unit = '', height = 200, fmt }: { data: Point[]; unit?: string; height?: number; fmt?: (v: number) => string }) {
  if (data.length < 2) return <div className="empty small">Log this a couple more times to see a trend.</div>
  const f = fmt ?? ((v: number) => `${Math.round(v * 10) / 10}${unit ? ' ' + unit : ''}`)
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
        <CartesianGrid stroke="#2d3036" strokeDasharray="0" vertical={false} />
        <XAxis dataKey="label" {...AXIS} minTickGap={24} />
        <YAxis {...AXIS} axisLine={false} domain={['auto', 'auto']} tickFormatter={(v) => f(v).replace(` ${unit}`, '')} width={48} />
        <Tooltip {...TIP} formatter={(v) => [f(Number(v)), '']} separator="" cursor={{ stroke: '#9aa0a8', strokeWidth: 1 }} />
        <Line type="monotone" dataKey="value" stroke="#3b82f6" strokeWidth={2} dot={{ r: 4, fill: '#3b82f6', stroke: '#1a1c20', strokeWidth: 2 }} activeDot={{ r: 6 }} />
      </LineChart>
    </ResponsiveContainer>
  )
}

export function Bars({ data, height = 180, fmt }: { data: Point[]; height?: number; fmt?: (v: number) => string }) {
  const f = fmt ?? ((v: number) => String(Math.round(v * 10) / 10))
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }} barCategoryGap={2}>
        <CartesianGrid stroke="#2d3036" vertical={false} />
        <XAxis dataKey="label" {...AXIS} minTickGap={16} />
        <YAxis {...AXIS} axisLine={false} allowDecimals={false} tickFormatter={f} width={48} />
        <Tooltip {...TIP} formatter={(v) => [f(Number(v)), '']} separator="" cursor={{ fill: '#ffffff0d' }} />
        <Bar dataKey="value" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  )
}
