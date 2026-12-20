import { useNavigate } from 'react-router-dom'
import { useExercises } from '../lib/exercises'
import { useSettings, useWorkouts } from '../lib/hooks'
import { countsForStats, describeSet, e1rm, fmtDate, fmtDuration, fmtVolume, workoutDuration, workoutVolume } from '../lib/stats'

export default function History() {
  const workouts = useWorkouts()
  const settings = useSettings()
  const { byId } = useExercises()
  const nav = useNavigate()
  if (!workouts) return null

  const groups = new Map<string, typeof workouts>()
  for (const w of workouts) {
    const k = new Date(w.startedAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    groups.set(k, [...(groups.get(k) ?? []), w])
  }

  return (
    <div>
      <h1>History</h1>
      {!workouts.length && <div className="empty">No workouts yet. Finished workouts show up here.</div>}
      {[...groups].map(([month, ws]) => (
        <div key={month}>
          <h2 className="muted" style={{ fontSize: '0.9rem' }}>{month} · {ws.length} workout{ws.length === 1 ? '' : 's'}</h2>
          <div className="list">
            {ws.map((w) => (
              <div key={w.id} className="card tap" onClick={() => nav(`/history/${w.id}`)}>
                <div className="row between"><strong>{w.name}</strong><span className="small muted">{fmtDate(w.startedAt)}</span></div>
                <div className="small muted" style={{ margin: '4px 0 8px' }}>
                  {fmtDuration(workoutDuration(w))} · {fmtVolume(workoutVolume(w, byId, settings.bodyweightKg), settings)}
                </div>
                {w.exercises.slice(0, 5).map((we) => {
                  const ex = byId.get(we.exerciseId)
                  const sets = we.sets.filter(countsForStats)
                  const best = [...sets].sort((a, b) => e1rm(b.weight, b.reps) - e1rm(a.weight, a.reps) || (b.distanceKm ?? 0) - (a.distanceKm ?? 0))[0]
                  return (
                    <div key={we.uid} className="row between small">
                      <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sets.length} × {ex?.name}</span>
                      <span className="muted">{best ? describeSet(best, ex, settings) : ''}</span>
                    </div>
                  )
                })}
                {w.exercises.length > 5 && <div className="small muted">+{w.exercises.length - 5} more</div>}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
