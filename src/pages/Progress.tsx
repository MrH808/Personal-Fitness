import { useMemo, useState } from 'react'
import { CardHead } from '../components/CardHead'
import { useNavigate } from 'react-router-dom'
import { Bars, TrendLine } from '../components/Charts'
import { MuscleHeatMap } from '../components/MuscleMap'
import { titleCase, useExercises } from '../lib/exercises'
import { useSettings, useWorkouts } from '../lib/hooks'
import {
  addDays, countsForStats, dayStart, exerciseHistory, fmtDuration, fmtVolume, fmtWeight, prsInWorkout, recordsFor, toDisplayWeight,
  weekStart, weekStreak, workoutDuration, workoutSets, workoutVolume,
} from '../lib/stats'
import { MUSCLES, type MuscleName, type Workout } from '../lib/types'
import type { Exercise } from '../lib/types'

const RANGES = { '1w': 7, '4w': 28, '12w': 84, '6m': 182, '1y': 365, all: 100000 } as const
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
    const from = rangeStart(days)
    return (all ?? []).filter((w) => w.startedAt >= from)
  }, [all, days])
}

/** The week range is today plus the 6 days before it, as whole days; longer ranges just count back. */
const rangeStart = (days: number) => (days === 7 ? addDays(dayStart(Date.now()), -6) : Date.now() - days * 86400000)

function dailySeries(values: { at: number; v: number }[]) {
  const from = rangeStart(7)
  return Array.from({ length: 7 }, (_, i) => {
    const t = addDays(from, i)
    const v = values.filter((x) => x.at >= t && x.at < addDays(t, 1)).reduce((a, x) => a + x.v, 0)
    return { label: new Date(t).toLocaleDateString(undefined, { weekday: 'short' }), value: Math.round(v * 10) / 10 }
  })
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

const periodSeries = (days: number, values: { at: number; v: number }[]) => (days === 7 ? dailySeries(values) : days > 182 ? monthlySeries(values, days) : weeklySeries(days, values))
const per = (days: number) => (days === 7 ? 'day' : days > 182 ? 'month' : 'week')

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

interface StrengthChange { id: string; before: number; now: number; pct: number }

/**
 * Change in estimated 1RM on the most-trained lifts. Averages up to 3 sessions at each end so one
 * good or bad day doesn't decide it. A week is too short to hold both ends, so it's compared with the sessions before it.
 */
function strengthChanges(all: Workout[], ws: Workout[], byId: Map<string, Exercise>, from: number, days: number): StrengthChange[] {
  const mean = (l: { best1rm: number }[]) => l.reduce((a, h) => a + h.best1rm, 0) / l.length
  const ids = new Set(ws.flatMap((w) => w.exercises.map((e) => e.exerciseId)).filter((id) => byId.get(id)?.tracking === 'weight_reps'))
  const out: (StrengthChange & { n: number })[] = []
  for (const id of ids) {
    const hist = exerciseHistory(all, id).filter((h) => h.best1rm > 0)
    const inRange = hist.filter((h) => h.at >= from)
    const k = Math.min(3, Math.floor(inRange.length / 2))
    const first = days === 7 ? hist.filter((h) => h.at < from).slice(-3) : inRange.slice(0, k)
    const last = days === 7 ? inRange : inRange.slice(-k)
    if (!first.length || !last.length) continue
    const before = mean(first)
    const now = mean(last)
    out.push({ id, before, now, pct: (now / before - 1) * 100, n: days === 7 ? hist.length : inRange.length })
  }
  return out.sort((a, b) => b.n - a.n).slice(0, 6)
}

function Pct({ v }: { v: number }) {
  const r = Math.round(v * 10) / 10
  return <span className={`delta${r <= 0 ? ' down' : ''}`} style={{ whiteSpace: 'nowrap' }}>{r > 0 ? '+' : r < 0 ? '−' : ''}{Math.abs(r)}%</span>
}

const SPLIT: Record<string, MuscleName[]> = {
  Push: ['chest', 'shoulders', 'triceps'],
  Pull: ['lats', 'middle back', 'lower back', 'traps', 'biceps', 'forearms'],
  Legs: ['quadriceps', 'hamstrings', 'glutes', 'calves', 'abductors', 'adductors'],
  Core: ['abdominals'],
}

/** Share of sets per movement group, by each exercise's main muscle. */
function Split({ ws, byId }: { ws: Workout[]; byId: Map<string, Exercise> }) {
  const n: Record<string, number> = { Push: 0, Pull: 0, Legs: 0, Core: 0 }
  for (const w of ws)
    for (const we of w.exercises) {
      const ex = byId.get(we.exerciseId)
      const main = ex?.primaryMuscles[0]
      // rear-delt work (face pulls, reverse flyes) is pulling, even though it's a shoulder muscle
      const g = main === 'shoulders' && ex?.force === 'pull' ? 'Pull' : Object.keys(SPLIT).find((k) => main && SPLIT[k].includes(main))
      if (g) n[g] += we.sets.filter(countsForStats).length
    }
  const total = Object.values(n).reduce((a, b) => a + b, 0)
  if (!total) return <div className="small muted">No sets in this period yet.</div>
  return <>{Object.entries(n).map(([g, v]) => (
    <div key={g} className="row small" style={{ padding: '5px 0' }}>
      <span style={{ width: 44 }}>{g}</span>
      <div className="grow" style={{ background: 'var(--card2)', borderRadius: 4, height: 10 }}>
        <div style={{ width: `${(v / total) * 100}%`, background: 'var(--accent)', height: '100%', borderRadius: 4 }} />
      </div>
      <span style={{ width: 112, textAlign: 'right', whiteSpace: 'nowrap' }}>{Math.round((v / total) * 100)}% <span className="muted">({v} sets)</span></span>
    </div>
  ))}</>
}

function Overview({ days }: { days: number }) {
  const ws = useRangeWorkouts(days)
  const all = useWorkouts() ?? []
  const settings = useSettings()
  const { byId } = useExercises()
  const nav = useNavigate()
  const sum = (list: Workout[]) => ({
    n: list.length,
    vol: list.reduce((a, w) => a + workoutVolume(w, byId, settings.bodyweightKg), 0),
    time: list.reduce((a, w) => a + workoutDuration(w), 0),
  })
  const cur = sum(ws)
  // the same length of time just before; only compared when the log goes back that far
  const from = rangeStart(days)
  const prevFrom = days === 7 ? addDays(from, -7) : from - days * 86400000
  const canCompare = all.some((w) => w.startedAt < prevFrom)
  const prev = sum(all.filter((w) => w.startedAt >= prevFrom && w.startedAt < from))
  const versus = days === 7 ? 'previous 7 days' : `previous ${(Object.keys(RANGES) as Range[]).find((r) => RANGES[r] === days)}`
  const strength = useMemo(() => strengthChanges(all, ws, byId, from, days), [all, ws, byId, days]) // eslint-disable-line react-hooks/exhaustive-deps
  const avgStrength = strength.reduce((a, x) => a + x.pct, 0) / (strength.length || 1)
  const unitDiv = settings.unit === 'lbs' ? 0.45359237 : 1

  // recent PRs: per exercise, the session that holds the best est. 1RM, if it falls inside the range
  const recentPRs = useMemo(() => {
    const ids = new Set(ws.flatMap((w) => w.exercises.map((e) => e.exerciseId)))
    const out: { id: string; at: number; value: number }[] = []
    for (const id of ids) {
      const r = recordsFor(exerciseHistory(all, id))
      if (r.best1rm && r.best1rm.at >= rangeStart(days)) out.push({ id, at: r.best1rm.at, value: r.best1rm.value })
    }
    return out.sort((a, b) => b.at - a.at).slice(0, 8)
  }, [ws, all, days])

  return (
    <div className="stack">
      <div className="grid2">
        <div className="stat"><div className="v">{cur.n}</div><div className="l">Workouts</div>{canCompare && <Delta cur={cur.n} prev={prev.n} fmt={String} versus={versus} />}</div>
        <div className="stat"><div className="v">{weekStreak(all)} wk</div><div className="l">Current streak</div></div>
        <div className="stat"><div className="v">{fmtVolume(cur.vol, settings)}</div><div className="l">Total volume</div>{canCompare && <Delta cur={cur.vol} prev={prev.vol} fmt={(v) => fmtVolume(v, settings)} versus={versus} />}</div>
        <div className="stat"><div className="v">{fmtDuration(cur.time)}</div><div className="l">Time training</div>{canCompare && <Delta cur={cur.time} prev={prev.time} fmt={fmtDuration} versus={versus} />}</div>
      </div>
      <div className="card">
        <CardHead icon="trend" action={strength.length > 0 ? <Pct v={avgStrength} /> : undefined}>Strength change</CardHead>
        {!strength.length && <div className="small muted">Do the same weighted exercise a few times to see if you're getting stronger.</div>}
        {strength.map((x) => (
          <div key={x.id} className="row between small tap" style={{ padding: '6px 0', cursor: 'pointer' }} onClick={() => nav(`/exercises/${encodeURIComponent(x.id)}`)}>
            <span className="grow">{byId.get(x.id)?.name}</span>
            <span className="muted" style={{ marginRight: 8, whiteSpace: 'nowrap' }}>{Math.round(toDisplayWeight(x.before, settings)! * 10) / 10} → {Math.round(toDisplayWeight(x.now, settings)! * 10) / 10} {settings.unit}</span>
            <Pct v={x.pct} />
          </div>
        ))}
        {strength.length > 0 && <div className="tiny muted" style={{ marginTop: 8 }}>Estimated 1RM on your most-trained lifts, {days === 7 ? 'last 7 days compared with the sessions before' : 'first sessions of this period compared with the latest'}. Top right is the average.</div>}
      </div>
      <div className="card"><CardHead icon="body">Training split</CardHead><Split ws={ws} byId={byId} /></div>
      {days !== 7 && <div className="card"><CardHead icon="bars">Workouts per {per(days)}</CardHead><Bars data={periodSeries(days, ws.map((w) => ({ at: w.startedAt, v: 1 })))} /></div>}
      <div className="card"><CardHead icon="bars">Volume per {per(days)} ({settings.unit})</CardHead>
        <Bars fmt={(v) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(Math.round(v)))} data={periodSeries(days, ws.map((w) => ({ at: w.startedAt, v: workoutVolume(w, byId, settings.bodyweightKg) / unitDiv })))} />
      </div>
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
  const sets = useMemo(() => muscleSets(ws, byId), [ws, byId])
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
            <span style={{ width: 90, textAlign: 'right' }}>{Math.round(r.v)}{days > 7 && <span className="muted"> ({Math.round((r.v / weeks) * 10) / 10}/wk)</span>}</span>
          </div>
        ))}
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
  const full = useMemo(() => (id ? exerciseHistory(all, id) : []), [all, id])
  const hist = full.filter((h) => h.at >= rangeStart(days))
  if (!counts.length) return <div className="empty">{days === 7 ? 'No weighted exercises in the last 7 days.' : 'Log some weighted exercises to see strength progress.'}</div>
  const week = days === 7
  // a week often holds one session per exercise, so show numbers against the last session before it
  const before = full.filter((h) => h.at < rangeStart(days)).at(-1)
  const best = (k: 'best1rm' | 'maxWeight') => Math.max(0, ...hist.map((h) => h[k]))
  const showCharts = !week || hist.length > 1
  return (
    <div className="stack">
      <select value={id} onChange={(e) => setSel(e.target.value)}>
        {counts.map(([x, n]) => <option key={x} value={x}>{byId.get(x)?.name} ({n})</option>)}
      </select>
      {week && (
        <div className="grid2">
          {(['best1rm', 'maxWeight'] as const).map((k) => (
            <div key={k} className="stat">
              <div className="v">{best(k) ? `${Math.round(toDisplayWeight(best(k), settings)! * 10) / 10} ${settings.unit}` : '-'}</div>
              <div className="l">{k === 'best1rm' ? 'Best estimated 1RM' : 'Heaviest weight'}</div>
              {before && before[k] > 0 && best(k) > 0 && <Delta cur={best(k)} prev={before[k]} fmt={(v) => `${Math.round(toDisplayWeight(v, settings)! * 10) / 10} ${settings.unit}`} versus={short(before.at)} />}
            </div>
          ))}
        </div>
      )}
      {showCharts && <><div className="card"><CardHead icon="trend">Estimated 1RM ({settings.unit})</CardHead>
        <TrendLine unit={settings.unit} data={hist.filter((h) => h.best1rm).map((h) => ({ label: short(h.at), value: toDisplayWeight(h.best1rm, settings)! }))} />
      </div>
      <div className="card"><CardHead icon="trend">Heaviest weight ({settings.unit})</CardHead>
        <TrendLine unit={settings.unit} data={hist.map((h) => ({ label: short(h.at), value: toDisplayWeight(h.maxWeight, settings)! }))} />
      </div></>}
      <div className="card"><CardHead icon="dumbbell">Most-trained exercises</CardHead>
        {counts.slice(0, 10).map(([x, n]) => (
          <div key={x} className="row between small" style={{ padding: '3px 0' }}><span>{byId.get(x)?.name}</span><span className="muted">{n} {n === 1 ? 'session' : 'sessions'}</span></div>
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

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function Delta({ cur, prev, fmt, versus = 'last week' }: { cur: number; prev: number; fmt: (v: number) => string; versus?: string }) {
  if (!prev && !cur) return <div className="tiny muted">-</div>
  const d = cur - prev
  if (Math.abs(d) < 1e-9) return <div className="tiny muted">Same as {versus}</div>
  const up = d > 0
  return <div className="delta-row"><span className={`delta${up ? '' : ' down'}`}>{up ? '+' : '−'}{fmt(Math.abs(d))}</span> <span className="tiny muted">vs {versus}</span></div>
}

function WeekView() {
  const all = useWorkouts() ?? []
  const settings = useSettings()
  const { byId } = useExercises()
  const nav = useNavigate()
  const [offset, setOffset] = useState(0)
  const [day, setDay] = useState<number | null>(null) // null = whole week
  const s0 = addDays(weekStart(Date.now()), -7 * offset)
  const end = addDays(s0, 7)
  const between = (a: number, b: number) => all.filter((w) => w.startedAt >= a && w.startedAt < b)
  const weekWs = between(s0, end)
  const ws = (day === null ? weekWs : between(day, addDays(day, 1))).sort((a, b) => a.startedAt - b.startedAt)
  const prevWs = between(addDays(s0, -7), s0)
  const go = (o: number) => { setOffset(o); setDay(null) }
  const sum = (list: Workout[]) => ({
    n: list.length,
    time: list.reduce((a, w) => a + workoutDuration(w), 0),
    vol: list.reduce((a, w) => a + workoutVolume(w, byId, settings.bodyweightKg), 0),
    sets: list.reduce((a, w) => a + workoutSets(w), 0),
  })
  const cur = sum(ws)
  const prev = sum(prevWs)
  const prs = ws.reduce((a, w) => a + prsInWorkout(w, all).length, 0)
  const label = `${new Date(s0).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – ${new Date(addDays(end, -1)).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`
  const today = dayStart(Date.now())
  const weekName = offset === 0 ? 'This week' : offset === 1 ? 'Last week' : label
  const dayName = day === null ? '' : new Date(day).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="stack">
      <div className="row between card" style={{ padding: 8, borderRadius: 999 }}>
        <button className="round-btn" onClick={() => go(offset + 1)} aria-label="Previous week">‹</button>
        <button className="week-btn" onClick={() => setDay(null)} aria-pressed={day === null}>
          <strong>{weekName}</strong><div className="tiny muted">{day === null ? label : 'Tap to show the whole week'}</div>
        </button>
        <button className="round-btn" disabled={offset === 0} onClick={() => go(offset - 1)} aria-label="Next week">›</button>
      </div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        {DAYS.map((d, i) => {
          const t = addDays(s0, i)
          const has = weekWs.some((w) => dayStart(w.startedAt) === t)
          return (
            <button key={d} className={`day-btn${day === t ? ' sel' : ''}`} disabled={t > today} aria-pressed={day === t} onClick={() => setDay(day === t ? null : t)}>
              <div className="tiny muted">{d}</div>
              <div className={`day-dot${has ? ' on' : ''}${t === today ? ' today' : ''}`}>{new Date(t).getDate()}</div>
            </button>
          )
        })}
      </div>
      {day !== null && <h3 style={{ marginBottom: 0 }}>{dayName}</h3>}
      <div className="grid2">
        <div className="stat"><div className="v">{cur.n}</div><div className="l">Workouts</div>{day === null && <Delta cur={cur.n} prev={prev.n} fmt={(v) => String(v)} />}</div>
        <div className="stat"><div className="v">{fmtDuration(cur.time)}</div><div className="l">Time training</div>{day === null && <Delta cur={cur.time} prev={prev.time} fmt={fmtDuration} />}</div>
        <div className="stat"><div className="v">{fmtVolume(cur.vol, settings)}</div><div className="l">Volume</div>{day === null && <Delta cur={cur.vol} prev={prev.vol} fmt={(v) => fmtVolume(v, settings)} />}</div>
        <div className="stat"><div className="v">{cur.sets}</div><div className="l">Sets</div>{day === null && <Delta cur={cur.sets} prev={prev.sets} fmt={(v) => String(v)} />}</div>
      </div>
      {prs > 0 && <div className="card row between"><span>New personal records {day === null ? 'this week' : 'this day'}</span><span className="badge gold">🏆 {prs}</span></div>}
      <div className="card"><CardHead icon="body">Muscles trained {day === null ? 'this week' : 'this day'}</CardHead><MuscleHeatMap values={muscleSets(ws, byId)} /></div>
      <div className="card">
        <CardHead icon="calendar">Workouts</CardHead>
        {!ws.length && <div className="small muted">No workouts {day === null ? 'this week' : 'this day'}.</div>}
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
