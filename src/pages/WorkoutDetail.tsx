import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ExerciseThumb } from '../components/ExerciseImage'
import { Modal } from '../components/Modal'
import { MuscleHeatMap } from '../components/MuscleMap'
import { WorkoutEditor } from '../components/WorkoutEditor'
import { db, save } from '../lib/db'
import { useExercises } from '../lib/exercises'
import { useActiveWorkout, useSettings, useWorkouts } from '../lib/hooks'
import { countsForStats, describeSet, fmtDate, fmtDuration, fmtVolume, prsInWorkout, workoutDuration, workoutSets, workoutVolume } from '../lib/stats'
import type { MuscleName, Workout } from '../lib/types'
import { deleteWorkout, saveAsRoutine, startWorkout } from '../lib/workoutActions'

const toLocalInput = (t: number) => {
  const d = new Date(t)
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}

export default function WorkoutDetail() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const settings = useSettings()
  const { byId } = useExercises()
  const all = useWorkouts()
  const active = useActiveWorkout()
  const w = useLiveQuery(() => db.workouts.get(id!), [id])
  const [editing, setEditing] = useState<Workout | null>(null)
  const [dialog, setDialog] = useState<null | 'delete' | 'routine'>(null)
  const [routineName, setRoutineName] = useState('')
  const [toast, setToast] = useState('')
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(''), 2500); return () => clearTimeout(t) } }, [toast])

  const prs = useMemo(() => (w && all ? prsInWorkout(w, all) : []), [w, all])
  const muscleSets = useMemo(() => {
    const m: Partial<Record<MuscleName, number>> = {}
    for (const we of w?.exercises ?? []) {
      const ex = byId.get(we.exerciseId)
      const n = we.sets.filter(countsForStats).length
      ex?.primaryMuscles.forEach((x) => (m[x] = (m[x] ?? 0) + n))
      ex?.secondaryMuscles.forEach((x) => (m[x] = (m[x] ?? 0) + n * 0.5))
    }
    return m
  }, [w, byId])

  if (w === undefined) return null
  if (!w || w.deleted) return <div className="empty">Workout not found</div>

  if (editing) {
    const dur = Math.round(((editing.endedAt ?? editing.startedAt) - editing.startedAt) / 60000)
    return (
      <div>
        <div className="row between" style={{ marginBottom: 8 }}>
          <button className="ghost" onClick={() => setEditing(null)}>Cancel</button>
          <button className="primary" onClick={async () => { await save('workouts', editing); setEditing(null) }}>Save</button>
        </div>
        <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} style={{ fontSize: '1.2rem', fontWeight: 700 }} />
        <div className="grid2" style={{ marginTop: 8 }}>
          <label className="field"><span>Started</span>
            <input type="datetime-local" value={toLocalInput(editing.startedAt)} onChange={(e) => {
              const t = new Date(e.target.value).getTime()
              if (!isNaN(t)) setEditing({ ...editing, startedAt: t, endedAt: t + dur * 60000 })
            }} />
          </label>
          <label className="field"><span>Duration (min)</span>
            <input inputMode="numeric" value={dur} onChange={(e) => setEditing({ ...editing, endedAt: editing.startedAt + (parseInt(e.target.value) || 0) * 60000 })} />
          </label>
        </div>
        <WorkoutEditor mode="edit" exercises={editing.exercises} onChange={(exercises) => setEditing({ ...editing, exercises })} />
        <textarea style={{ marginTop: 12 }} placeholder="Notes" value={editing.notes ?? ''} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} />
      </div>
    )
  }

  return (
    <div>
      {toast && <div className="toast">{toast}</div>}
      <div className="row between" style={{ marginBottom: 8 }}>
        <button className="ghost" onClick={() => nav('/history')}>‹ History</button>
        <button onClick={() => setEditing(structuredClone(w))}>Edit</button>
      </div>
      {params.get('done') && (
        <div className="card center" style={{ marginBottom: 12, borderColor: 'var(--accent)' }}>
          <div style={{ fontSize: '1.6rem' }}>🎉</div>
          <strong>Workout complete!</strong>
          {prs.length > 0 && <div className="small muted">You set {prs.length} new record{prs.length === 1 ? '' : 's'}.</div>}
        </div>
      )}
      <h1 style={{ marginBottom: 4 }}>{w.name}</h1>
      <div className="muted small">{fmtDate(w.startedAt)} · {new Date(w.startedAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</div>
      <div className="grid3" style={{ marginTop: 12 }}>
        <div className="stat"><div className="v">{fmtDuration(workoutDuration(w))}</div><div className="l">Duration</div></div>
        <div className="stat"><div className="v">{fmtVolume(workoutVolume(w, byId, settings.bodyweightKg), settings)}</div><div className="l">Volume</div></div>
        <div className="stat"><div className="v">{workoutSets(w)}</div><div className="l">Sets</div></div>
      </div>
      {w.notes && <p className="muted">{w.notes}</p>}

      {prs.length > 0 && (
        <>
          <h2>Records</h2>
          <div className="card">
            {prs.map((p, i) => (
              <div key={i} className="row between small" style={{ padding: '3px 0' }}>
                <span>{byId.get(p.exerciseId)?.name}</span><span className="badge gold">🏆 {p.kind}</span>
              </div>
            ))}
          </div>
        </>
      )}

      <h2>Muscles worked</h2>
      <div className="card"><MuscleHeatMap values={muscleSets} /></div>

      <h2>Exercises</h2>
      <div className="list">
        {w.exercises.map((we) => {
          const ex = byId.get(we.exerciseId)
          let n = 0
          return (
            <div key={we.uid} className={`card${we.supersetId ? ' superset' : ''}`}>
              <div className="row tap" style={{ cursor: 'pointer' }} onClick={() => nav(`/exercises/${encodeURIComponent(we.exerciseId)}`)}>
                <ExerciseThumb ex={ex} />
                <strong className="grow">{ex?.name}</strong>
              </div>
              {we.notes && <div className="small muted" style={{ marginTop: 6 }}>{we.notes}</div>}
              <div style={{ marginTop: 8 }}>
                {we.sets.map((s) => (
                  <div key={s.uid} className="row small" style={{ padding: '3px 0' }}>
                    <span className={`set-num ${s.type}`} style={{ padding: 0 }}>{s.type === 'normal' ? ++n : s.type[0].toUpperCase()}</span>
                    <span>{describeSet(s, ex, settings)}</span>
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>

      <div className="stack" style={{ marginTop: 20 }}>
        <button className="block" disabled={!!active} onClick={async () => { await startWorkout({ name: w.name, from: w.exercises }); nav('/workout') }}>Repeat this workout</button>
        <button className="block" onClick={() => { setRoutineName(w.name); setDialog('routine') }}>Save as routine</button>
        <button className="block danger" onClick={() => setDialog('delete')}>Delete workout</button>
      </div>

      {dialog && (
        <Modal small onClose={() => setDialog(null)}>
          <div className="modal-body stack">
            {dialog === 'delete' ? (
              <>
                <strong>Delete this workout?</strong>
                <p className="small muted" style={{ margin: 0 }}>It will be removed from all your devices.</p>
                <button className="danger solid block" onClick={async () => { await deleteWorkout(w.id); nav('/history', { replace: true }) }}>Delete</button>
              </>
            ) : (
              <>
                <strong>Save as routine</strong>
                <input value={routineName} onChange={(e) => setRoutineName(e.target.value)} />
                <button className="primary block" onClick={async () => { await saveAsRoutine(routineName || w.name, w.exercises); setDialog(null); setToast('Routine saved') }}>Save</button>
              </>
            )}
            <button className="block ghost" onClick={() => setDialog(null)}>Cancel</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
