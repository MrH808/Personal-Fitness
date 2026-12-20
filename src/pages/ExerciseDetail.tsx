import { useMemo, useState } from 'react'
import { CardHead } from '../components/CardHead'
import { useNavigate, useParams } from 'react-router-dom'
import { Bars, TrendLine } from '../components/Charts'
import { ExerciseDemo } from '../components/ExerciseImage'
import { MuscleMap } from '../components/MuscleMap'
import { remove } from '../lib/db'
import { titleCase, useExercises } from '../lib/exercises'
import { useSettings, useWorkouts } from '../lib/hooks'
import { describeSet, exerciseHistory, fmtClock, fmtDate, fmtPace, fmtWeight, recordsFor, toDisplayWeight } from '../lib/stats'

const short = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

export default function ExerciseDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const { byId, loading } = useExercises()
  const settings = useSettings()
  const workouts = useWorkouts()
  const [tab, setTab] = useState<'summary' | 'howto' | 'history'>('summary')
  const ex = byId.get(decodeURIComponent(id!))
  const hist = useMemo(() => (ex && workouts ? exerciseHistory(workouts, ex.id, ex, settings.bodyweightKg) : []), [ex, workouts, settings.bodyweightKg])
  const rec = useMemo(() => recordsFor(hist), [hist])

  if (!ex) return loading ? null : <div className="empty">Exercise not found</div>
  const cardio = ex.tracking === 'distance_duration'
  const timed = ex.tracking === 'duration'
  const st = settings

  return (
    <div>
      <button className="ghost" onClick={() => nav(-1)} style={{ marginBottom: 6 }}>‹ Back</button>
      <h1 style={{ marginBottom: 4 }}>{ex.name}</h1>
      <div className="small muted" style={{ marginBottom: 12 }}>
        {[ex.equipment, ex.level, ex.mechanic, ex.category].filter(Boolean).map((x) => titleCase(x!)).join(' · ')}
      </div>
      <div className="tabs" style={{ marginBottom: 12 }}>
        {(['summary', 'howto', 'history'] as const).map((t) => (
          <span key={t} className={`chip${tab === t ? ' on' : ''}`} style={{ cursor: 'pointer', padding: '6px 14px' }} onClick={() => setTab(t)}>
            {t === 'howto' ? 'How to' : titleCase(t)}
          </span>
        ))}
      </div>

      {tab === 'summary' && (
        <div className="stack">
          <ExerciseDemo ex={ex} />
          <div className="card">
            <CardHead icon="body">Muscles</CardHead>
            <MuscleMap primary={ex.primaryMuscles} secondary={ex.secondaryMuscles} />
            <div className="small" style={{ marginTop: 8 }}>
              <div><span className="muted">Primary: </span>{titleCase(ex.primaryMuscles.join(', ') || '-')}</div>
              {!!ex.secondaryMuscles.length && <div><span className="muted">Secondary: </span>{titleCase(ex.secondaryMuscles.join(', '))}</div>}
            </div>
          </div>

          {hist.length > 0 && (
            <div className="card">
              <CardHead icon="trophy">Personal records</CardHead>
              <div className="grid2">
                {rec.heaviest && <div className="stat"><div className="v">{fmtWeight(rec.heaviest.weight, st)}</div><div className="l">Heaviest weight</div></div>}
                {rec.best1rm && <div className="stat"><div className="v">{fmtWeight(rec.best1rm.value, st)}</div><div className="l">Best est. 1RM</div></div>}
                {rec.bestSetVolume && <div className="stat"><div className="v">{fmtWeight(rec.bestSetVolume.value, st)}</div><div className="l">Best set volume</div></div>}
                {rec.mostReps && <div className="stat"><div className="v">{rec.mostReps.value}</div><div className="l">Most reps</div></div>}
                {rec.longestDistance && <div className="stat"><div className="v">{rec.longestDistance.value} km</div><div className="l">Longest distance</div></div>}
                {rec.bestPace && <div className="stat"><div className="v">{fmtPace(rec.bestPace.secPerKm)}</div><div className="l">Best pace</div></div>}
                {rec.longestDuration && <div className="stat"><div className="v">{fmtClock(rec.longestDuration.value)}</div><div className="l">Longest time</div></div>}
              </div>
            </div>
          )}

          {hist.length > 0 && !cardio && !timed && ex.tracking === 'weight_reps' && (
            <>
              <div className="card"><CardHead icon="trend">Estimated 1RM</CardHead>
                <TrendLine unit={st.unit} data={hist.filter((h) => h.best1rm).map((h) => ({ label: short(h.at), value: toDisplayWeight(h.best1rm, st)! }))} />
              </div>
              <div className="card"><CardHead icon="trend">Heaviest weight per session</CardHead>
                <TrendLine unit={st.unit} data={hist.map((h) => ({ label: short(h.at), value: toDisplayWeight(h.maxWeight, st)! }))} />
              </div>
              <div className="card"><CardHead icon="bars">Session volume ({st.unit})</CardHead>
                <Bars data={hist.slice(-20).map((h) => ({ label: short(h.at), value: toDisplayWeight(h.volume, st)! }))} />
              </div>
            </>
          )}
          {hist.length > 0 && ex.tracking === 'bodyweight_reps' && (
            <div className="card"><CardHead icon="bars">Total reps per session</CardHead>
              <Bars data={hist.slice(-20).map((h) => ({ label: short(h.at), value: h.totalReps }))} />
            </div>
          )}
          {hist.length > 0 && cardio && (
            <>
              <div className="card"><CardHead icon="bars">Distance per session (km)</CardHead>
                <Bars data={hist.slice(-20).map((h) => ({ label: short(h.at), value: h.distance }))} />
              </div>
              <div className="card"><CardHead icon="trend">Average pace (lower is faster)</CardHead>
                <TrendLine fmt={(v) => fmtClock(v)} data={hist.filter((h) => h.distance && h.duration).map((h) => ({ label: short(h.at), value: h.duration / h.distance }))} />
              </div>
            </>
          )}
          {hist.length > 0 && timed && (
            <div className="card"><CardHead icon="clock">Longest hold per session</CardHead>
              <TrendLine fmt={(v) => fmtClock(v)} data={hist.map((h) => ({ label: short(h.at), value: Math.max(...h.sets.map((s) => s.durationSec ?? 0)) }))} />
            </div>
          )}
          {!hist.length && <div className="card muted small center">You haven't logged this exercise yet. Records and progress charts appear here once you do.</div>}
        </div>
      )}

      {tab === 'howto' && (
        <div className="stack">
          <ExerciseDemo ex={ex} />
          {ex.instructions.length ? (
            <ol style={{ paddingLeft: 20, lineHeight: 1.5 }}>
              {ex.instructions.map((s, i) => <li key={i} style={{ marginBottom: 10 }}>{s}</li>)}
            </ol>
          ) : <div className="empty">No instructions for this exercise.</div>}
          <MuscleMap primary={ex.primaryMuscles} secondary={ex.secondaryMuscles} />
        </div>
      )}

      {tab === 'history' && (
        <div className="list">
          {!hist.length && <div className="empty">No history yet.</div>}
          {[...hist].reverse().map((h) => (
            <div key={h.workoutId + h.at} className="card tap" onClick={() => nav(`/history/${h.workoutId}`)}>
              <div className="small muted" style={{ marginBottom: 6 }}>{fmtDate(h.at)}</div>
              {h.sets.map((s, i) => <div key={i} className="small">{i + 1}. {describeSet(s, ex, st)}</div>)}
            </div>
          ))}
        </div>
      )}

      {ex.custom && (
        <button className="block danger" style={{ marginTop: 20 }} onClick={async () => { await remove('customExercises', ex.id); nav('/exercises') }}>Delete custom exercise</button>
      )}
      {!ex.custom && ex.images.length > 0 && (
        <p className="tiny muted center" style={{ marginTop: 20 }}>Exercise images and instructions from free-exercise-db (public domain).</p>
      )}
    </div>
  )
}
