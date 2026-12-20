import { useMemo, useState } from 'react'
import { titleCase, useExercises } from '../lib/exercises'
import { MUSCLES, type Exercise } from '../lib/types'
import { ExerciseThumb } from './ExerciseImage'
import { Modal } from './Modal'

export const EQUIPMENT = ['barbell', 'dumbbell', 'cable', 'machine', 'body only', 'kettlebells', 'bands', 'e-z curl bar', 'medicine ball', 'exercise ball', 'foam roll', 'other']

export function useFilteredExercises(list: Exercise[], q: string, muscle: string, equipment: string) {
  return useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    return list.filter(
      (e) =>
        words.every((w) => e.name.toLowerCase().includes(w)) &&
        (!muscle || e.primaryMuscles.includes(muscle as never) || (muscle === 'cardio' && e.category === 'cardio')) &&
        (!equipment || e.equipment === equipment),
    )
  }, [list, q, muscle, equipment])
}

export function ExerciseFilters(p: {
  q: string; setQ: (s: string) => void; muscle: string; setMuscle: (s: string) => void; equipment: string; setEquipment: (s: string) => void
}) {
  return (
    <div className="stack">
      <input placeholder="Search exercises" value={p.q} onChange={(e) => p.setQ(e.target.value)} />
      <div className="grid2">
        <select value={p.muscle} onChange={(e) => p.setMuscle(e.target.value)}>
          <option value="">All muscles</option>
          <option value="cardio">Cardio</option>
          {MUSCLES.map((m) => <option key={m} value={m}>{titleCase(m)}</option>)}
        </select>
        <select value={p.equipment} onChange={(e) => p.setEquipment(e.target.value)}>
          <option value="">All equipment</option>
          {EQUIPMENT.map((m) => <option key={m} value={m}>{titleCase(m)}</option>)}
        </select>
      </div>
    </div>
  )
}

export function ExercisePicker({ onPick, onClose, single }: { onPick: (ids: string[]) => void; onClose: () => void; single?: boolean }) {
  const { list } = useExercises()
  const [q, setQ] = useState('')
  const [muscle, setMuscle] = useState('')
  const [equipment, setEquipment] = useState('')
  const [sel, setSel] = useState<string[]>([])
  const filtered = useFilteredExercises(list, q, muscle, equipment)
  const toggle = (id: string) => {
    if (single) return onPick([id])
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  }
  return (
    <Modal onClose={onClose}>
      <div className="modal-head">
        <div className="row between" style={{ marginBottom: 10 }}>
          <button className="ghost" onClick={onClose}>Cancel</button>
          <strong>{single ? 'Replace exercise' : 'Add exercises'}</strong>
          <span style={{ width: 70 }} />
        </div>
        <ExerciseFilters {...{ q, setQ, muscle, setMuscle, equipment, setEquipment }} />
      </div>
      <div className="modal-body" style={{ paddingTop: 0 }}>
        {filtered.slice(0, 300).map((e) => (
          <div key={e.id} className="ex-row" onClick={() => toggle(e.id)}>
            <ExerciseThumb ex={e} />
            <div className="grow">
              <div>{e.name}</div>
              <div className="small muted">{titleCase(e.primaryMuscles.join(', ') || e.category)}{e.equipment ? ` · ${titleCase(e.equipment)}` : ''}</div>
            </div>
            {!single && <div className={`selected-tick${sel.includes(e.id) ? ' on' : ''}`} />}
          </div>
        ))}
        {filtered.length > 300 && <div className="empty small">Showing 300 of {filtered.length}. Refine your search.</div>}
        {!filtered.length && <div className="empty">No exercises found</div>}
      </div>
      {!single && (
        <div className="modal-foot">
          <button className="primary block" disabled={!sel.length} onClick={() => onPick(sel)}>
            Add {sel.length || ''} exercise{sel.length === 1 ? '' : 's'}
          </button>
        </div>
      )}
    </Modal>
  )
}
