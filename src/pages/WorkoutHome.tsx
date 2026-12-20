import { useNavigate } from 'react-router-dom'
import { useExercises } from '../lib/exercises'
import { useActiveWorkout, useRoutines, useSettings, useWorkouts } from '../lib/hooks'
import { fmtDate, fmtDuration, fmtVolume, weekStart, weekStreak, workoutDuration, workoutVolume } from '../lib/stats'
import { createStarterRoutines, startWorkout } from '../lib/workoutActions'
import { save, uid } from '../lib/db'

export default function WorkoutHome() {
  const nav = useNavigate()
  const active = useActiveWorkout()
  const routines = useRoutines()
  const workouts = useWorkouts()
  const settings = useSettings()
  const { byId } = useExercises()
  const thisWeek = (workouts ?? []).filter((w) => w.startedAt >= weekStart(Date.now()))

  const start = async (opts?: Parameters<typeof startWorkout>[0]) => {
    if (active && opts) return nav('/workout')
    await startWorkout(opts)
    nav('/workout')
  }
  const newRoutine = async () => {
    const r = await save('routines', { id: uid(), name: 'New routine', exercises: [], updatedAt: 0 })
    nav(`/routines/${r.id}`)
  }

  return (
    <div>
      <h1>Workout</h1>
      <div className="grid3" style={{ marginBottom: 14 }}>
        <div className="stat"><div className="v">{thisWeek.length}</div><div className="l">This week</div></div>
        <div className="stat"><div className="v">{weekStreak(workouts ?? [])}</div><div className="l">Week streak</div></div>
        <div className="stat"><div className="v">{fmtVolume(thisWeek.reduce((a, w) => a + workoutVolume(w, byId, settings.bodyweightKg), 0), settings)}</div><div className="l">Volume this week</div></div>
      </div>

      {active ? (
        <button className="primary block" onClick={() => nav('/workout')}>Resume workout in progress</button>
      ) : (
        <button className="primary block" onClick={() => start()}>+ Start empty workout</button>
      )}

      <div className="row between">
        <h2>Routines</h2>
        <button className="ghost" style={{ color: 'var(--accent2)' }} onClick={newRoutine}>+ New routine</button>
      </div>
      {routines && !routines.length && (
        <div className="card center">
          <p className="muted" style={{ marginTop: 0 }}>No routines yet. Create your own, or add a starter Push / Pull / Legs / Full Body set you can edit.</p>
          <button onClick={() => createStarterRoutines()}>Add starter routines</button>
        </div>
      )}
      <div className="grid-auto">
        {routines?.map((r) => (
          <div key={r.id} className="card" style={{ marginBottom: 10 }}>
            <div className="row between">
              <h3 className="grow" onClick={() => nav(`/routines/${r.id}`)} style={{ cursor: 'pointer' }}>{r.name}</h3>
              <button className="icon-btn" onClick={() => nav(`/routines/${r.id}`)}>Edit</button>
            </div>
            <div className="small muted" style={{ minHeight: 36 }}>
              {r.exercises.map((e) => byId.get(e.exerciseId)?.name).filter(Boolean).join(', ') || 'No exercises'}
            </div>
            <button className="primary block" style={{ marginTop: 10 }} disabled={!!active} onClick={() => start({ name: r.name, from: r.exercises, routineId: r.id })}>
              Start routine
            </button>
          </div>
        ))}
      </div>

      {!!workouts?.length && (
        <>
          <h2>Last workout</h2>
          <div className="card tap" onClick={() => nav(`/history/${workouts[0].id}`)}>
            <div className="row between"><strong>{workouts[0].name}</strong><span className="small muted">{fmtDate(workouts[0].startedAt)}</span></div>
            <div className="small muted">{fmtDuration(workoutDuration(workouts[0]))} · {fmtVolume(workoutVolume(workouts[0], byId, settings.bodyweightKg), settings)} · {workouts[0].exercises.length} exercises</div>
          </div>
        </>
      )}
    </div>
  )
}
