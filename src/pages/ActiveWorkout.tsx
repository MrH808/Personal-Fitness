import { useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Modal } from '../components/Modal'
import { WorkoutEditor } from '../components/WorkoutEditor'
import { save } from '../lib/db'
import { useExercises } from '../lib/exercises'
import { useActiveWorkout, useSettings } from '../lib/hooks'
import { lastRestedExercise, restTimer } from '../lib/restTimer'
import { fmtClock, fmtVolume, workoutDuration, workoutVolume } from '../lib/stats'
import type { SetEntry, Workout } from '../lib/types'
import { currentExercise, discardWorkout, finishWorkout, previousSets, togglePause } from '../lib/workoutActions'

export default function ActiveWorkout() {
  const active = useActiveWorkout()
  const nav = useNavigate()
  const settings = useSettings()
  const { byId } = useExercises()
  const [prev, setPrev] = useState<Map<string, SetEntry[]>>()
  const [now, setNow] = useState(Date.now())
  const [confirm, setConfirm] = useState<null | 'finish' | 'discard'>(null)
  // keep a local copy so typing stays snappy; persist every change
  const [draft, setDraft] = useState<Workout | null>(null)

  useEffect(() => { previousSets().then(setPrev) }, [])
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  useEffect(() => { if (active && (!draft || draft.id !== active.id)) setDraft(active) }, [active, draft])

  // tapping the rest timer brings you here with a `focus`: scroll to the exercise you're on
  const focus = (useLocation().state as { focus?: number } | null)?.focus
  const ready = !!draft
  useEffect(() => {
    if (!focus || !draft) return
    const uid = currentExercise(draft, lastRestedExercise())?.uid
    const el = uid && document.getElementById(`we-${uid}`)
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    el.classList.remove('flash')
    void el.offsetWidth // restart the highlight when tapped again
    el.classList.add('flash')
  }, [focus, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  // keep the screen on while training, where supported
  useEffect(() => {
    let lock: { release: () => Promise<void> } | undefined
    const nav2 = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
    nav2.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {})
    return () => { lock?.release().catch(() => {}) }
  }, [])

  if (active === undefined) return null
  if (active === null && !draft) return <Navigate to="/" replace />
  if (!draft) return null

  const update = (w: Workout) => {
    setDraft(w)
    save('workouts', w)
  }
  const doneSets = draft.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0)

  const finish = async () => {
    restTimer.skip()
    const w = await finishWorkout(draft)
    setDraft(null)
    nav(`/history/${w.id}?done=1`, { replace: true })
  }
  const discard = async () => {
    restTimer.skip()
    await discardWorkout(draft)
    setDraft(null)
    nav('/', { replace: true })
  }

  return (
    <div>
      <div className="row between" style={{ position: 'sticky', top: 'var(--safe-top)', background: 'var(--bg)', zIndex: 5, padding: '6px 0 10px' }}>
        <button className="ghost" onClick={() => nav('/')}>⌄ Minimize</button>
        <div className="row">
          <button onClick={() => { if (!draft.pausedAt) restTimer.skip(); update(togglePause(draft)) }}>{draft.pausedAt ? '▶ Resume' : '❚❚ Pause'}</button>
          <button className="primary" onClick={() => setConfirm('finish')}>Finish</button>
        </div>
      </div>
      <input
        value={draft.name}
        onChange={(e) => update({ ...draft, name: e.target.value })}
        style={{ fontSize: '1.3rem', fontWeight: 700, background: 'transparent', border: 'none', padding: '4px 0' }}
      />
      <div className="grid3" style={{ marginTop: 8 }}>
        <div className="stat"><div className="v" style={draft.pausedAt ? { color: 'var(--warn)' } : undefined}>{fmtClock(workoutDuration(draft, now))}</div><div className="l">{draft.pausedAt ? 'Paused' : 'Duration'}</div></div>
        <div className="stat"><div className="v">{fmtVolume(workoutVolume(draft, byId, settings.bodyweightKg), settings)}</div><div className="l">Volume</div></div>
        <div className="stat"><div className="v">{doneSets}</div><div className="l">Sets done</div></div>
      </div>

      {draft.pausedAt && (
        <div className="card row between" style={{ marginTop: 10, borderColor: 'var(--warn)' }}>
          <span className="small">Workout paused. The timer is stopped.</span>
          <button className="primary" onClick={() => update(togglePause(draft))}>Resume</button>
        </div>
      )}
      {!draft.exercises.length && <div className="empty">Get started by adding an exercise.</div>}
      <WorkoutEditor mode="live" exercises={draft.exercises} previous={prev} onChange={(exercises) => update({ ...draft, exercises })} />

      <textarea style={{ marginTop: 14 }} placeholder="Workout notes" value={draft.notes ?? ''} onChange={(e) => update({ ...draft, notes: e.target.value })} />
      <button className="block danger" style={{ marginTop: 14 }} onClick={() => setConfirm('discard')}>Discard workout</button>

      {confirm && (
        <Modal small onClose={() => setConfirm(null)}>
          <div className="modal-body stack">
            {confirm === 'finish' ? (
              doneSets ? (
                <>
                  <strong>Finish workout?</strong>
                  <p className="muted small" style={{ margin: 0 }}>Sets you didn't tick as done will be left out.</p>
                  <button className="primary block" onClick={finish}>Finish and save</button>
                </>
              ) : (
                <>
                  <strong>No completed sets</strong>
                  <p className="muted small" style={{ margin: 0 }}>Tick at least one set as done to save this workout.</p>
                </>
              )
            ) : (
              <>
                <strong>Discard this workout?</strong>
                <p className="muted small" style={{ margin: 0 }}>Everything logged in it will be lost.</p>
                <button className="danger solid block" onClick={discard}>Discard</button>
              </>
            )}
            <button className="block ghost" onClick={() => setConfirm(null)}>Cancel</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
