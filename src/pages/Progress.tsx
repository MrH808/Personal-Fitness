import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Bars, TrendLine } from '../components/Charts'
import { MuscleHeatMap } from '../components/MuscleMap'
import { NumInput } from '../components/inputs'
import { db, remove, save, uid } from '../lib/db'
import { titleCase, useExercises } from '../lib/exercises'
import { useSettings, useWorkouts } from '../lib/hooks'
import {
  countsForStats, exerciseHistory, fmtDate, fmtDuration, fmtVolume, fmtWeight, fromDisplayWeight, recordsFor, toDisplayWeight,
  weekStart, weekStreak, workoutDuration, workoutVolume,
} from '../lib/stats'
import { MUSCLES, type BodyEntry, type MuscleName } from '../lib/types'

const RANGES = { '4w': 28, '12w': 84, '6m': 182, '1y': 365, all: 100000 } as const
type Range = keyof typeof RANGES
const short = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

export default function Progress() {
  const [tab, setTab] = useState<'overview' | 'muscles' | 'exercises' | 'body'>('overview')
  const [range, setRange] = useState<Range>('12w')
  return (
    <div>
      <h1>Progress</h1>
      <div className="tabs" style={{ marginBottom: 10 }}>
        {(['overview', 'muscles', 'exercises', 'body'] as const).map((t) => (
          <span key={t} className={`chip${tab === t ? ' on' : ''}`} style={{ cursor: 'pointer', padding: '6px 14px' }} onClick={() => setTab(t)}>{titleCase(t)}</span>
        ))}
      </div>
      {tab !== 'body' && (
        <div className="tabs" style={{ marginBottom: 12 }}>
          {(Object.keys(RANGES) as Range[]).map((r) => (
            <span key={r} className={`chip${range === r ? ' on' : ''}`} style={{ cursor: 'pointer' }} onClick={() => setRange(r)}>{r === 'all' ? 'All time' : r}</span>
          ))}
        </div>
      )}
      {tab === 'overview' && <Overview days={RANGES[range]} />}
      {tab === 'muscles' && <Muscles days={RANGES[range]} />}
      {tab === 'exercises' && <ExerciseProgress days={RANGES[range]} />}
      {tab === 'body' && <Body />}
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
      <div className="card"><h3>Workouts per week</h3><Bars data={weeklySeries(days, ws.map((w) => ({ at: w.startedAt, v: 1 })))} /></div>
      <div className="card"><h3>Volume per week ({settings.unit})</h3>
        <Bars fmt={(v) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(Math.round(v)))} data={weeklySeries(days, ws.map((w) => ({ at: w.startedAt, v: workoutVolume(w, byId, settings.bodyweightKg) / unitDiv })))} />
      </div>
      <div className="card"><h3>Training time per week (min)</h3><Bars data={weeklySeries(days, ws.map((w) => ({ at: w.startedAt, v: workoutDuration(w) / 60 })))} /></div>
      <div className="card">
        <h3>Recent personal records</h3>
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
        <h3>Muscle heat map</h3>
        <p className="small muted" style={{ marginTop: 0 }}>Sets per muscle. Primary muscles count a full set, secondary muscles half.</p>
        <MuscleHeatMap values={sets} />
      </div>
      <div className="card">
        <h3>Sets per muscle</h3>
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
      <div className="card"><h3>Estimated 1RM ({settings.unit})</h3>
        <TrendLine unit={settings.unit} data={hist.filter((h) => h.best1rm).map((h) => ({ label: short(h.at), value: toDisplayWeight(h.best1rm, settings)! }))} />
      </div>
      <div className="card"><h3>Heaviest weight ({settings.unit})</h3>
        <TrendLine unit={settings.unit} data={hist.map((h) => ({ label: short(h.at), value: toDisplayWeight(h.maxWeight, settings)! }))} />
      </div>
      <div className="card"><h3>Most-trained exercises</h3>
        {counts.slice(0, 10).map(([x, n]) => (
          <div key={x} className="row between small" style={{ padding: '3px 0' }}><span>{byId.get(x)?.name}</span><span className="muted">{n} sessions</span></div>
        ))}
      </div>
    </div>
  )
}

function Body() {
  const settings = useSettings()
  const entries = useLiveQuery(async () => (await db.body.orderBy('date').toArray()).filter((b) => !b.deleted), []) ?? []
  const [draft, setDraft] = useState<Partial<BodyEntry>>({})
  const add = async () => {
    const e: BodyEntry = { id: uid(), date: Date.now(), updatedAt: 0, ...draft, weightKg: draft.weightKg }
    await save('body', e)
    if (e.weightKg) await save('settings', { ...settings, bodyweightKg: e.weightKg })
    setDraft({})
  }
  const withWeight = entries.filter((e) => e.weightKg)
  return (
    <div className="stack">
      <div className="card stack">
        <h3>Log measurements</h3>
        <div className="grid2">
          <label className="field"><span>Body weight ({settings.unit})</span>
            <NumInput value={toDisplayWeight(draft.weightKg, settings)} onChange={(v) => setDraft({ ...draft, weightKg: fromDisplayWeight(v, settings) })} />
          </label>
          <label className="field"><span>Body fat %</span><NumInput value={draft.bodyFatPct} onChange={(v) => setDraft({ ...draft, bodyFatPct: v })} /></label>
          <label className="field"><span>Waist (cm)</span><NumInput value={draft.waistCm} onChange={(v) => setDraft({ ...draft, waistCm: v })} /></label>
          <label className="field"><span>Chest (cm)</span><NumInput value={draft.chestCm} onChange={(v) => setDraft({ ...draft, chestCm: v })} /></label>
          <label className="field"><span>Arm (cm)</span><NumInput value={draft.armCm} onChange={(v) => setDraft({ ...draft, armCm: v })} /></label>
          <label className="field"><span>Thigh (cm)</span><NumInput value={draft.thighCm} onChange={(v) => setDraft({ ...draft, thighCm: v })} /></label>
        </div>
        <button className="primary block" disabled={!Object.values(draft).some((v) => v != null)} onClick={add}>Save entry</button>
      </div>
      <div className="card"><h3>Body weight ({settings.unit})</h3>
        <TrendLine unit={settings.unit} data={withWeight.map((e) => ({ label: short(e.date), value: toDisplayWeight(e.weightKg, settings)! }))} />
      </div>
      {entries.some((e) => e.bodyFatPct) && (
        <div className="card"><h3>Body fat (%)</h3>
          <TrendLine unit="%" data={entries.filter((e) => e.bodyFatPct).map((e) => ({ label: short(e.date), value: e.bodyFatPct! }))} />
        </div>
      )}
      {entries.some((e) => e.waistCm) && (
        <div className="card"><h3>Waist (cm)</h3>
          <TrendLine unit="cm" data={entries.filter((e) => e.waistCm).map((e) => ({ label: short(e.date), value: e.waistCm! }))} />
        </div>
      )}
      <div className="card">
        <h3>Entries</h3>
        {!entries.length && <div className="small muted">No entries yet.</div>}
        {[...entries].reverse().map((e) => (
          <div key={e.id} className="row between small" style={{ padding: '5px 0', borderBottom: '1px solid var(--line)' }}>
            <span className="muted" style={{ width: 110 }}>{fmtDate(e.date).replace(/^\w+, /, '')}</span>
            <span className="grow">
              {[e.weightKg && fmtWeight(e.weightKg, settings), e.bodyFatPct && `${e.bodyFatPct}% bf`, e.waistCm && `waist ${e.waistCm}`, e.chestCm && `chest ${e.chestCm}`, e.armCm && `arm ${e.armCm}`, e.thighCm && `thigh ${e.thighCm}`].filter(Boolean).join(' · ')}
            </span>
            <button className="icon-btn" aria-label="Delete entry" onClick={() => remove('body', e.id)}>×</button>
          </div>
        ))}
      </div>
    </div>
  )
}
