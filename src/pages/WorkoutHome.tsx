import { useNavigate } from 'react-router-dom'
import { CardHead } from '../components/CardHead'
import { IconArrow } from '../components/Icons'
import { useExercises } from '../lib/exercises'
import { useActiveWorkout, useRoutines, useSettings, useWorkouts } from '../lib/hooks'
import { fmtDate, fmtDuration, fmtVolume, weekStart, weekStreak, workoutDuration, workoutVolume } from '../lib/stats'
import { createStarterRoutines, startWorkout } from '../lib/workoutActions'
import { save, uid } from '../lib/db'

const DAY = 86400000
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Late night session?' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export default function WorkoutHome() {
  const nav = useNavigate()
  const active = useActiveWorkout()
  const routines = useRoutines()
  const workouts = useWorkouts()
  const settings = useSettings()
  const { byId } = useExercises()
  const ws0 = weekStart(Date.now())
  const thisWeek = (workouts ?? []).filter((w) => w.startedAt >= ws0)
  const goal = settings.weeklyGoal ?? 3
  const vol = thisWeek.reduce((a, w) => a + workoutVolume(w, byId, settings.bodyweightKg), 0)
  const time = thisWeek.reduce((a, w) => a + workoutDuration(w), 0)
  const today = new Date(); today.setHours(0, 0, 0, 0)
  // 20 stripes filled in proportion to the weekly goal
  const filled = Math.round(Math.min(1, thisWeek.length / goal) * 20)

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
      <div className="eyebrow">{greeting()}</div>
      <h1 className="hero-title">{active ? 'Workout in progress' : thisWeek.length >= goal ? 'Goal smashed this week' : 'Crush your next session'}</h1>

      <div className="card">
        <CardHead icon="flame" tone="accent" action={<button className="round-btn" aria-label="Weekly stats" onClick={() => nav('/progress')}><IconArrow /></button>}>
          Weekly goal
        </CardHead>
        <div className="row between small muted" style={{ marginBottom: 8 }}>
          <span>{thisWeek.length >= goal ? 'Done! Anything extra is a bonus.' : `Aim for ${goal} workouts this week`}</span>
          <span>{weekStreak(workouts ?? [])} wk streak</span>
        </div>
        <div className="stripe-meter" aria-hidden>
          {Array.from({ length: 20 }, (_, i) => <span key={i} className={i < filled ? 'on' : ''} />)}
        </div>
        <div className="row between" style={{ marginTop: 14, alignItems: 'flex-end' }}>
          <div className="big-num">{thisWeek.length}<small>/ {goal} workouts</small></div>
        </div>
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 16 }}>
          {DAYS.map((d, i) => {
            const day = ws0 + i * DAY
            const has = thisWeek.some((w) => w.startedAt >= day && w.startedAt < day + DAY)
            return (
              <div key={i} className="center" style={{ flex: 1 }}>
                <div className="tiny muted">{d}</div>
                <div className={`day-dot${has ? ' on' : ''}${day === today.getTime() ? ' today' : ''}`}>{new Date(day).getDate()}</div>
              </div>
            )
          })}
        </div>
        <div className="pill-stats" style={{ marginTop: 16 }}>
          <span>⏱ {fmtDuration(time)}</span>
          <span>🏋 {fmtVolume(vol, settings)}</span>
          <span>✓ {thisWeek.reduce((a, w) => a + w.exercises.length, 0)} exercises</span>
        </div>
      </div>

      <div style={{ marginTop: 14 }}>
        {active ? (
          <button className="primary block big" onClick={() => nav('/workout')}>Resume workout in progress</button>
        ) : (
          <button className="primary block big" onClick={() => start()}>+ Start empty workout</button>
        )}
      </div>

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
        {routines?.map((r, i) => (
          <div key={r.id} className="card" style={{ marginBottom: 12 }}>
            <CardHead icon="dumbbell" tone={i % 2 ? 'sun' : undefined} action={<button className="ghost small" onClick={() => nav(`/routines/${r.id}`)}>Edit</button>}>
              <span style={{ cursor: 'pointer' }} onClick={() => nav(`/routines/${r.id}`)}>{r.name}</span>
            </CardHead>
            <div className="small muted" style={{ minHeight: 40 }}>
              {r.exercises.map((e) => byId.get(e.exerciseId)?.name).filter(Boolean).join(' · ') || 'No exercises'}
            </div>
            <button className="dark-pill block" style={{ marginTop: 12 }} disabled={!!active} onClick={() => start({ name: r.name, from: r.exercises, routineId: r.id })}>
              Start routine
            </button>
          </div>
        ))}
      </div>

      {!!workouts?.length && (
        <>
          <h2>Last workout</h2>
          <div className="card tap" onClick={() => nav(`/history/${workouts[0].id}`)}>
            <CardHead icon="calendar" action={<span className="small muted">{fmtDate(workouts[0].startedAt)}</span>}>{workouts[0].name}</CardHead>
            <div className="pill-stats">
              <span>⏱ {fmtDuration(workoutDuration(workouts[0]))}</span>
              <span>🏋 {fmtVolume(workoutVolume(workouts[0], byId, settings.bodyweightKg), settings)}</span>
              <span>{workouts[0].exercises.length} exercises</span>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
