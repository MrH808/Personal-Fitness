import { useMemo, useState } from 'react'
import { CardHead } from '../components/CardHead'
import { useNavigate } from 'react-router-dom'
import { Bars, TrendLine } from '../components/Charts'
import { MuscleHeatMap } from '../components/MuscleMap'
import { titleCase, useExercises } from '../lib/exercises'
import { useSettings, useWorkouts } from '../lib/hooks'
import {
  countsForStats, exerciseHistory, fmtDuration, fmtVolume, fmtWeight, prsInWorkout, recordsFor, toDisplayWeight,
  weekStart, weekStreak, workoutDuration, workoutSets, workoutVolume,
} from '../lib/stats'
import { MUSCLES, type MuscleName, type Workout } from '../lib/types'
import type { Exercise } from '../lib/types'

const RANGES = { '4w': 28, '12w': 84, '6m': 182, '1y': 365, all: 100000 } as const
type Range = keyof typeof RANGES
const short = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

export default function Progress() {
  const [tab, setTab] = useState<'week' | 'overview' | 'muscles' | 'exercises'>('week')
  const [range, setRange] = useState<Range>('12w')
  return (
    <div>
      <h1>Progress</h1>
      <div className="tabs" style={{ marginBottom: 10 }}>
        {(['week', 'overview', 'muscles', 'exercises'] as const).map((t) => (
          <span key={t} className={`chip${tab === t ? ' on' : ''}`} style={{ cursor: 'pointer', padding: '6px 14px' }} onClick={() => setTab(t)}>{titleCase(t)}</span>
        ))}
      </div>
      {tab !== 'week' && (
        <div className="tabs" style={{ marginBottom: 12 }}>
          {(Object.keys(RANGES) as Range[]).map((r) => (
            <span key={r} className={`chip${range === r ? ' on' : ''}`} style={{ cursor: 'pointer' }} onClick={() => setRange(r)}>{r === 'all' ? 'All time' : r}</span>
          ))}
        </div>
      )}
      {tab === 'overview' && <Overview days={RANGES[range]} />}
      {tab === 'muscles' && <Muscles days={RANGES[range]} />}
      {tab === 'exercises' && <ExerciseProgress days={RANGES[range]} />}
      {tab === 'week' && <WeekView />}
    </div>
  )
}

function useRangeWorkouts(days: number) {
  const all = useWorkouts()
  return useMemo(() => {
    const from = Date.now() - days * 86400000
    return (all ?? []).filter((w) => w.startedAt >= from)
  }, [all, days])
}

/** Monthly buckets for long ranges, so bars stay readable. */
function monthlySeries(values: { at: number; v: number }[], days: number) {
  const first = values.length ? Math.min(...values.map((x) => x.at)) : Date.now()
  const from = Math.max(first, Date.now() - days * 86400000)
  const d = new Date(from)
  const buckets: { y: number; m: number; v: number }[] = []
  for (let y = d.getFullYear(), m = d.getMonth(); new Date(y, m, 1).getTime() <= Date.now(); m === 11 ? (y++, (m = 0)) : m++) buckets.push({ y, m, v: 0 })
  for (const x of values) {
    const t = new Date(x.at)
    const b = buckets.find((b) => b.y === t.getFullYear() && b.m === t.getMonth())
    if (b) b.v += x.v
  }
  return buckets.map((b) => ({ label: new Date(b.y, b.m, 1).toLocaleDateString(undefined, { month: 'short', year: buckets.length > 12 ? '2-digit' : undefined }), value: Math.round(b.v * 10) / 10 }))
}

const periodSeries = (days: number, values: { at: number; v: number }[]) => (days > 182 ? monthlySeries(values, days) : weeklySeries(days, values))
const per = (days: number) => (days > 182 ? 'month' : 'week')

function weeklySeries(days: number, values: { at: number; v: number }[]) {
  const weeks = Math.min(Math.ceil(days / 7), 52)
  const first = values.length ? Math.min(...values.map((x) => x.at)) : Date.now()
  const n = days > 365 ? Math.min(52, Math.ceil((Date.now() - first) / (7 * 86400000)) + 1) : weeks
  const start = weekStart(Date.now()) - (n - 1) * 7 * 86400000
  const buckets = Array.from({ length: n }, (_, i) => ({ t: start + i * 7 * 86400000, v: 0 }))
  for (const x of values) {
    const i = Math.floor((weekStart(x.at) - start) / (7 * 86400000))
    if (i >= 0 && i < n) buckets[i].v += x.v
  }
  return buckets.map((b) => ({ label: short(b.t), value: Math.round(b.v * 10) / 10 }))
}

function Overview({ days }: { days: number }) {
  const ws = useRangeWorkouts(days)
  const all = useWorkouts() ?? []
  const settings = useSettings()
  const { byId } = useExercises()
  const nav = useNavigate()
  const vol = ws.reduce((a, w) => a + workoutVolume(w, byId, settings.bodyweightKg), 0)
  const time = ws.reduce((a, w) => a + workoutDuration(w), 0)
  const unitDiv = settings.unit === 'lbs' ? 0.45359237 : 1

  // recent PRs: per exercise, the session that holds the best est. 1RM, if it falls inside the range
  const recentPRs = useMemo(() => {
    const ids = new Set(ws.flatMap((w) => w.exercises.map((e) => e.exerciseId)))
    const out: { id: string; at: number; value: number }[] = []
    for (const id of ids) {
      const r = recordsFor(exerciseHistory(all, id))
      if (r.best1rm && r.best1rm.at >= Date.now() - days * 86400000) out.push({ id, at: r.best1rm.at, value: r.best1rm.value })
    }
    return out.sort((a, b) => b.at - a.at).slice(0, 8)
  }, [ws, all, days])

  return (
    <div className="stack">
      <div className="grid2">
        <div className="stat"><div className="v">{ws.length}</div><div className="l">Workouts</div></div>
        <div className="stat"><div className="v">{weekStreak(all)} wk</div><div className="l">Current streak</div></div>
        <div className="stat"><div className="v">{fmtVolume(vol, settings)}</div><div className="l">Total volume</div></div>
        <div className="stat"><div className="v">{fmtDuration(time)}</div><div className="l">Time training</div></div>
      </div>
      <div className="card"><CardHead icon="bars">Workouts per {per(days)}</CardHead><Bars data={periodSeries(days, ws.map((w) => ({ at: w.startedAt, v: 1 })))} /></div>
      <div className="card"><CardHead icon="bars">Volume per {per(days)} ({settings.unit})</CardHead>
        <Bars fmt={(v) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(Math.round(v)))} data={periodSeries(days, ws.map((w) => ({ at: w.startedAt, v: workoutVolume(w, byId, settings.bodyweightKg) / unitDiv })))} />
      </div>
      <div className="card"><CardHead icon="clock">Training time per {per(days)} ({days > 182 ? 'hours' : 'min'})</CardHead><Bars data={periodSeries(days, ws.map((w) => ({ at: w.startedAt, v: workoutDuration(w) / (days > 182 ? 3600 : 60) })))} /></div>
      <div className="card">
        <CardHead icon="trophy">Recent personal records</CardHead>
        {!recentPRs.length && <div className="small muted">No new records in this period yet.</div>}
        {recentPRs.map((p) => (
          <div key={p.id} className="row between small tap" style={{ padding: '6px 0', cursor: 'pointer' }} onClick={() => nav(`/exercises/${encodeURIComponent(p.id)}`)}>
            <span className="grow">{byId.get(p.id)?.name}</span>
            <span className="muted" style={{ marginRight: 8 }}>{short(p.at)}</span>
            <span className="badge gold">e1RM {fmtWeight(p.value, settings)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function Muscles({ days }: { days: number }) {
  const ws = useRangeWorkouts(days)
  const { byId } = useExercises()
  const sets = useMemo(() => {
    const m: Partial<Record<MuscleName, number>> = {}
    for (const w of ws)
      for (const we of w.exercises) {
        const ex = byId.get(we.exerciseId)
        const n = we.sets.filter(countsForStats).length
        ex?.primaryMuscles.forEach((x) => (m[x] = (m[x] ?? 0) + n))
        ex?.secondaryMuscles.forEach((x) => (m[x] = (m[x] ?? 0) + n * 0.5))
      }
    return m
  }, [ws, byId])
  const weeks = Math.max(1, Math.min(days, (Date.now() - Math.min(Date.now(), ...ws.map((w) => w.startedAt))) / 86400000 + 1) / 7)
  const rows = MUSCLES.map((m) => ({ m, v: sets[m] ?? 0 })).sort((a, b) => b.v - a.v)
  const max = Math.max(1, ...rows.map((r) => r.v))
  return (
    <div className="stack">
      <div className="card">
        <CardHead icon="body">Muscle heat map</CardHead>
        <p className="small muted" style={{ marginTop: 0 }}>Sets per muscle. Primary muscles count a full set, secondary muscles half.</p>
        <MuscleHeatMap values={sets} />
      </div>
      <div className="card">
        <CardHead icon="body">Sets per muscle</CardHead>
        {rows.map((r) => (
          <div key={r.m} className="row small" style={{ padding: '4px 0' }}>
            <span style={{ width: 96 }}>{titleCase(r.m)}</span>
            <div className="grow" style={{ background: 'var(--card2)', borderRadius: 4, height: 10 }}>
              <div style={{ width: `${(r.v / max) * 100}%`, background: 'var(--accent)', height: '100%', borderRadius: 4 }} />
            </div>
            <span style={{ width: 90, textAlign: 'right' }}>{Math.round(r.v)} <span className="muted">({Math.round((r.v / weeks) * 10) / 10}/wk)</span></span>
          </div>
        ))}
        <p className="tiny muted">Rough guide: about 10 to 20 hard sets per muscle per week suits most people building muscle.</p>
      </div>
    </div>
  )
}

function ExerciseProgress({ days }: { days: number }) {
  const all = useWorkouts() ?? []
  const ws = useRangeWorkouts(days)
  const settings = useSettings()
  const { byId } = useExercises()
  const counts = useMemo(() => {
    const c = new Map<string, number>()
    for (const w of ws) for (const we of w.exercises) if (byId.get(we.exerciseId)?.tracking === 'weight_reps') c.set(we.exerciseId, (c.get(we.exerciseId) ?? 0) + 1)
    return [...c].sort((a, b) => b[1] - a[1])
  }, [ws, byId])
  const [sel, setSel] = useState('')
  const id = sel || counts[0]?.[0]
  const hist = useMemo(() => (id ? exerciseHistory(all, id).filter((h) => h.at >= Date.now() - days * 86400000) : []), [all, id, days])
  if (!counts.length) return <div className="empty">Log some weighted exercises to see strength progress.</div>
  return (
    <div className="stack">
      <select value={id} onChange={(e) => setSel(e.target.value)}>
        {counts.map(([x, n]) => <option key={x} value={x}>{byId.get(x)?.name} ({n})</option>)}
      </select>
      <div className="card"><CardHead icon="trend">Estimated 1RM ({settings.unit})</CardHead>
        <TrendLine unit={settings.unit} data={hist.filter((h) => h.best1rm).map((h) => ({ label: short(h.at), value: toDisplayWeight(h.best1rm, settings)! }))} />
      </div>
      <div className="card"><CardHead icon="trend">Heaviest weight ({settings.unit})</CardHead>
        <TrendLine unit={settings.unit} data={hist.map((h) => ({ label: short(h.at), value: toDisplayWeight(h.maxWeight, settings)! }))} />
      </div>
      <div className="card"><CardHead icon="dumbbell">Most-trained exercises</CardHead>
        {counts.slice(0, 10).map(([x, n]) => (
          <div key={x} className="row between small" style={{ padding: '3px 0' }}><span>{byId.get(x)?.name}</span><span className="muted">{n} sessions</span></div>
        ))}
      </div>
    </div>
  )
}


function muscleSets(ws: Workout[], byId: Map<string, Exercise>) {
  const m: Partial<Record<MuscleName, number>> = {}
  for (const w of ws)
    for (const we of w.exercises) {
      const ex = byId.get(we.exerciseId)
      const n = we.sets.filter(countsForStats).length
      ex?.primaryMuscles.forEach((x) => (m[x] = (m[x] ?? 0) + n))
      ex?.secondaryMuscles.forEach((x) => (m[x] = (m[x] ?? 0) + n * 0.5))
    }
  return m
}

const DAY = 86400000
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function Delta({ cur, prev, fmt }: { cur: number; prev: number; fmt: (v: number) => string }) {
  if (!prev && !cur) return <div className="tiny muted">-</div>
  const d = cur - prev
  if (Math.abs(d) < 1e-9) return <div className="tiny muted">Same as last week</div>
  const up = d > 0
  return <div style={{ marginTop: 6 }}><span className={`delta${up ? '' : ' down'}`}>{up ? '+' : '−'}{fmt(Math.abs(d))}</span> <span className="tiny muted">vs last week</span></div>
}

function WeekView() {
  const all = useWorkouts() ?? []
  const settings = useSettings()
  const { byId } = useExercises()
  const nav = useNavigate()
  const [offset, setOffset] = useState(0)
  const s0 = weekStart(weekStart(Date.now()) - offset * 7 * DAY + DAY)
  const end = s0 + 7 * DAY
  const ws = all.filter((w) => w.startedAt >= s0 && w.startedAt < end).sort((a, b) => a.startedAt - b.startedAt)
  const prevWs = all.filter((w) => w.startedAt >= s0 - 7 * DAY && w.startedAt < s0)
  const sum = (list: Workout[]) => ({
    n: list.length,
    time: list.reduce((a, w) => a + workoutDuration(w), 0),
    vol: list.reduce((a, w) => a + workoutVolume(w, byId, settings.bodyweightKg), 0),
    sets: list.reduce((a, w) => a + workoutSets(w), 0),
  })
  const cur = sum(ws)
  const prev = sum(prevWs)
  const prs = ws.reduce((a, w) => a + prsInWorkout(w, all).length, 0)
  const label = `${new Date(s0).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – ${new Date(end - DAY).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`
  const today = new Date(); today.setHours(0, 0, 0, 0)

  return (
    <div className="stack">
      <div className="row between card" style={{ padding: 8, borderRadius: 999 }}>
        <button className="round-btn" onClick={() => setOffset(offset + 1)} aria-label="Previous week">‹</button>
        <div className="center"><strong>{offset === 0 ? 'This week' : offset === 1 ? 'Last week' : label}</strong><div className="tiny muted">{label}</div></div>
        <button className="round-btn" disabled={offset === 0} onClick={() => setOffset(offset - 1)} aria-label="Next week">›</button>
      </div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        {DAYS.map((d, i) => {
          const day = s0 + i * DAY
          const has = ws.some((w) => w.startedAt >= day && w.startedAt < day + DAY)
          const isToday = day === today.getTime()
          return (
            <div key={d} className="center" style={{ flex: 1 }}>
              <div className="tiny muted">{d}</div>
              <div className={`day-dot${has ? ' on' : ''}${isToday ? ' today' : ''}`}>{new Date(day).getDate()}</div>
            </div>
          )
        })}
      </div>
      <div className="grid2">
        <div className="stat"><div className="v">{cur.n}</div><div className="l">Workouts</div><Delta cur={cur.n} prev={prev.n} fmt={(v) => String(v)} /></div>
        <div className="stat"><div className="v">{fmtDuration(cur.time)}</div><div className="l">Time training</div><Delta cur={cur.time} prev={prev.time} fmt={fmtDuration} /></div>
        <div className="stat"><div className="v">{fmtVolume(cur.vol, settings)}</div><div className="l">Volume</div><Delta cur={cur.vol} prev={prev.vol} fmt={(v) => fmtVolume(v, settings)} /></div>
        <div className="stat"><div className="v">{cur.sets}</div><div className="l">Sets</div><Delta cur={cur.sets} prev={prev.sets} fmt={(v) => String(v)} /></div>
      </div>
      {prs > 0 && <div className="card row between"><span>New personal records this week</span><span className="badge gold">🏆 {prs}</span></div>}
      <div className="card"><CardHead icon="body">Muscles trained this week</CardHead><MuscleHeatMap values={muscleSets(ws, byId)} /></div>
      <div className="card">
        <CardHead icon="calendar">Workouts</CardHead>
        {!ws.length && <div className="small muted">No workouts this week.</div>}
        {ws.map((w) => (
          <div key={w.id} className="row between small tap" style={{ padding: '6px 0', cursor: 'pointer', borderBottom: '1px solid var(--line)' }} onClick={() => nav(`/history/${w.id}`)}>
            <span className="muted" style={{ width: 40 }}>{DAYS[(new Date(w.startedAt).getDay() + 6) % 7]}</span>
            <span className="grow">{w.name}</span>
            <span className="muted">{fmtDuration(workoutDuration(w))} · {fmtVolume(workoutVolume(w, byId, settings.bodyweightKg), settings)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
