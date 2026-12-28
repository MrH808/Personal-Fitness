import { useState } from 'react'
import { Link } from 'react-router-dom'
import { uid } from '../lib/db'
import { titleCase, useExercises } from '../lib/exercises'
import { useSettings } from '../lib/hooks'
import { restTimer } from '../lib/restTimer'
import { describeSet, fromDisplayWeight, toDisplayWeight } from '../lib/stats'
import type { Exercise, SetEntry, SetType, WorkoutExercise } from '../lib/types'
import { ExercisePicker } from './ExercisePicker'
import { ExerciseThumb } from './ExerciseImage'
import { IconCheck } from './Icons'
import { NumInput, TimeInput } from './inputs'
import { Modal } from './Modal'

export type EditorMode = 'live' | 'template' | 'edit'
const TYPES: SetType[] = ['normal', 'warmup', 'drop', 'failure']
const TYPE_LABEL: Record<SetType, string> = { normal: 'Normal set', warmup: 'Warm-up set (W)', drop: 'Drop set (D)', failure: 'Failure set (F)' }
const REST_OPTIONS = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300]

export const newSet = (from?: SetEntry): SetEntry => ({
  uid: uid(), type: from?.type === 'warmup' ? 'warmup' : 'normal', weight: from?.weight, reps: from?.reps,
  durationSec: from?.durationSec, distanceKm: from?.distanceKm, done: false,
})

export function newWorkoutExercise(exerciseId: string, restSec: number, prev?: SetEntry[]): WorkoutExercise {
  const sets = prev?.length ? prev.map((s) => newSet(s)) : [newSet(), newSet(), newSet()]
  return { uid: uid(), exerciseId, restSec, sets, supersetId: null }
}

interface Props {
  exercises: WorkoutExercise[]
  onChange: (exs: WorkoutExercise[]) => void
  mode: EditorMode
  /** last finished sets per exerciseId, for the "Previous" column */
  previous?: Map<string, SetEntry[]>
}

export function WorkoutEditor({ exercises, onChange, mode, previous }: Props) {
  const settings = useSettings()
  const { byId } = useExercises()
  const [picker, setPicker] = useState<null | { replace?: number }>(null)
  const [menu, setMenu] = useState<number | null>(null)

  const update = (i: number, we: WorkoutExercise) => onChange(exercises.map((x, j) => (j === i ? we : x)))
  const move = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= exercises.length) return
    const a = [...exercises]
    ;[a[i], a[j]] = [a[j], a[i]]
    onChange(a)
  }
  const addExercises = (ids: string[]) => {
    onChange([...exercises, ...ids.map((id) => newWorkoutExercise(id, settings.defaultRestSec, mode === 'template' ? undefined : previous?.get(id)))])
    setPicker(null)
  }
  const replaceExercise = (i: number, id: string) => {
    update(i, { ...exercises[i], exerciseId: id })
    setPicker(null)
  }
  const linkSuperset = (i: number) => {
    const a = exercises.map((x) => ({ ...x }))
    const next = a[i + 1]
    if (!next) return
    const id = a[i].supersetId || next.supersetId || uid()
    a[i].supersetId = id
    next.supersetId = id
    onChange(a)
  }
  const unlinkSuperset = (i: number) => {
    const a = exercises.map((x) => ({ ...x }))
    const id = a[i].supersetId
    a[i].supersetId = null
    // a group of one is no longer a superset
    const left = a.filter((x) => x.supersetId === id)
    if (left.length === 1) left[0].supersetId = null
    onChange(a)
  }

  const onSetDone = (i: number) => {
    const we = exercises[i]
    // in a superset, rest only after the last exercise of the group
    const nextIsSameSS = we.supersetId && exercises[i + 1]?.supersetId === we.supersetId
    if (!nextIsSameSS) restTimer.start(we.restSec, we.uid)
  }

  return (
    <div>
      {exercises.map((we, i) => {
        const ex = byId.get(we.exerciseId)
        const ss = we.supersetId
        const ssStart = ss && exercises[i - 1]?.supersetId !== ss
        return (
          <div key={we.uid} id={`we-${we.uid}`} className={`card${ss ? ' superset' : ''}`} style={{ marginTop: ss && !ssStart ? 4 : 12 }}>
            {ssStart && <div className="ss-label">SUPERSET</div>}
            <div className="row">
              <ExerciseThumb ex={ex} />
              <div className="grow">
                <Link to={`/exercises/${encodeURIComponent(we.exerciseId)}`} style={{ fontWeight: 600 }}>{ex?.name ?? 'Unknown exercise'}</Link>
                <div className="small muted">{titleCase(ex?.primaryMuscles.join(', ') ?? '')}</div>
              </div>
              <button className="icon-btn" aria-label="Exercise options" onClick={() => setMenu(i)}>⋯</button>
            </div>
            <input
              style={{ marginTop: 8, padding: '6px 10px', fontSize: '0.85rem' }}
              placeholder="Add notes"
              value={we.notes ?? ''}
              onChange={(e) => update(i, { ...we, notes: e.target.value })}
            />
            {mode !== 'edit' && (
              <div className="row small muted" style={{ marginTop: 6 }}>
                <span>Rest timer</span>
                <select
                  style={{ width: 'auto', padding: '4px 8px', fontSize: '0.85rem', color: 'var(--accent2)' }}
                  value={we.restSec}
                  onChange={(e) => update(i, { ...we, restSec: Number(e.target.value) })}
                >
                  {[...new Set([...REST_OPTIONS, we.restSec])].sort((a, b) => a - b).map((s) => (
                    <option key={s} value={s}>{s ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` : 'Off'}</option>
                  ))}
                </select>
              </div>
            )}
            <SetsTable
              we={we}
              ex={ex}
              mode={mode}
              unit={settings.unit}
              prev={previous?.get(we.exerciseId)}
              onChange={(n) => update(i, n)}
              onDone={() => onSetDone(i)}
            />
          </div>
        )
      })}

      <button className="primary block" style={{ marginTop: 14 }} onClick={() => setPicker({})}>+ Add exercise</button>

      {picker && (
        <ExercisePicker
          single={picker.replace != null}
          onClose={() => setPicker(null)}
          onPick={(ids) => (picker.replace != null ? replaceExercise(picker.replace, ids[0]) : addExercises(ids))}
        />
      )}

      {menu != null && exercises[menu] && (
        <Modal small onClose={() => setMenu(null)}>
          <div className="modal-body stack">
            <strong>{byId.get(exercises[menu].exerciseId)?.name}</strong>
            {exercises[menu].supersetId ? (
              <button className="block" onClick={() => { unlinkSuperset(menu); setMenu(null) }}>Remove from superset</button>
            ) : null}
            {menu < exercises.length - 1 && (
              <button className="block" onClick={() => { linkSuperset(menu); setMenu(null) }}>Superset with next exercise</button>
            )}
            <button className="block" onClick={() => { setPicker({ replace: menu }); setMenu(null) }}>Replace exercise</button>
            <div className="grid2">
              <button disabled={menu === 0} onClick={() => { move(menu, -1); setMenu(null) }}>Move up</button>
              <button disabled={menu === exercises.length - 1} onClick={() => { move(menu, 1); setMenu(null) }}>Move down</button>
            </div>
            <button className="block danger" onClick={() => { onChange(exercises.filter((_, j) => j !== menu)); setMenu(null) }}>Remove exercise</button>
            <button className="block ghost" onClick={() => setMenu(null)}>Cancel</button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function SetsTable({ we, ex, mode, unit, prev, onChange, onDone }: {
  we: WorkoutExercise; ex?: Exercise; mode: EditorMode; unit: 'kg' | 'lbs'; prev?: SetEntry[]
  onChange: (we: WorkoutExercise) => void; onDone: () => void
}) {
  const st = { unit }
  const tracking = ex?.tracking ?? 'weight_reps'
  const showDone = mode !== 'template'
  const setSet = (k: number, s: SetEntry) => onChange({ ...we, sets: we.sets.map((x, j) => (j === k ? s : x)) })
  let n = 0
  const label = (s: SetEntry) => (s.type === 'warmup' ? 'W' : s.type === 'drop' ? 'D' : s.type === 'failure' ? 'F' : String(++n))

  return (
    <>
      <table className="sets">
        <thead>
          <tr>
            <th>Set</th>
            <th>Previous</th>
            {tracking === 'weight_reps' && <><th>{unit}</th><th>Reps</th></>}
            {tracking === 'bodyweight_reps' && <><th>+{unit}</th><th>Reps</th></>}
            {tracking === 'duration' && <th>Time</th>}
            {tracking === 'distance_duration' && <><th>km</th><th>Time</th></>}
            {showDone && <th><IconCheck /></th>}
            <th />
          </tr>
        </thead>
        <tbody>
          {we.sets.map((s, k) => {
            const p = prev?.[k]
            return (
              <tr key={s.uid} className={showDone && s.done ? 'done' : ''}>
                <td>
                  <label className={`set-num ${s.type}`} style={{ position: 'relative', display: 'block' }} title="Set type">
                    {label(s)}
                    <select
                      aria-label="Set type"
                      value={s.type}
                      onChange={(e) => setSet(k, { ...s, type: e.target.value as SetType })}
                      style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', padding: 0 }}
                    >
                      {TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
                    </select>
                  </label>
                </td>
                <td className="prev" onClick={() => p && setSet(k, { ...s, weight: p.weight, reps: p.reps, durationSec: p.durationSec, distanceKm: p.distanceKm })}>
                  {p ? describeSet(p, ex, st).replace(' reps', '') : '-'}
                </td>
                {(tracking === 'weight_reps' || tracking === 'bodyweight_reps') && (
                  <>
                    <td><NumInput placeholder={p?.weight != null ? String(toDisplayWeight(p.weight, st)) : '0'} value={toDisplayWeight(s.weight, st)} onChange={(v) => setSet(k, { ...s, weight: fromDisplayWeight(v, st) })} /></td>
                    <td><NumInput decimal={false} placeholder={p?.reps != null ? String(p.reps) : '0'} value={s.reps} onChange={(v) => setSet(k, { ...s, reps: v })} /></td>
                  </>
                )}
                {tracking === 'distance_duration' && (
                  <td><NumInput placeholder={p?.distanceKm != null ? String(p.distanceKm) : '0'} value={s.distanceKm} onChange={(v) => setSet(k, { ...s, distanceKm: v })} /></td>
                )}
                {(tracking === 'duration' || tracking === 'distance_duration') && (
                  <td><TimeInput value={s.durationSec} onChange={(v) => setSet(k, { ...s, durationSec: v })} /></td>
                )}
                {showDone && (
                  <td>
                    <button
                      className={`check${s.done ? ' on' : ''}`}
                      aria-label="Complete set"
                      onClick={() => {
                        // completing an empty set uses the placeholder (previous) values, like Hevy
                        const filled = !s.done && p ? {
                          weight: s.weight ?? p.weight, reps: s.reps ?? p.reps,
                          durationSec: s.durationSec ?? p.durationSec, distanceKm: s.distanceKm ?? p.distanceKm,
                        } : {}
                        setSet(k, { ...s, ...filled, done: !s.done })
                        if (!s.done && mode === 'live') onDone()
                      }}
                    >
                      <IconCheck />
                    </button>
                  </td>
                )}
                <td>
                  <button className="icon-btn" style={{ padding: '4px 6px' }} aria-label="Delete set" onClick={() => onChange({ ...we, sets: we.sets.filter((_, j) => j !== k) })}>×</button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <button className="block" style={{ marginTop: 8, padding: 8 }} onClick={() => onChange({ ...we, sets: [...we.sets, newSet(we.sets[we.sets.length - 1])] })}>
        + Add set
      </button>
    </>
  )
}
