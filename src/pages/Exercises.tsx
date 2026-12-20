import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ExerciseThumb } from '../components/ExerciseImage'
import { EQUIPMENT, ExerciseFilters, useFilteredExercises } from '../components/ExercisePicker'
import { Modal } from '../components/Modal'
import { save, uid } from '../lib/db'
import { titleCase, useExercises } from '../lib/exercises'
import { MUSCLES, type CustomExercise, type MuscleName, type TrackingType } from '../lib/types'

export default function Exercises() {
  const { list, loading } = useExercises()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [muscle, setMuscle] = useState('')
  const [equipment, setEquipment] = useState('')
  const [limit, setLimit] = useState(60)
  const [creating, setCreating] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const filtered = useFilteredExercises(list, q, muscle, equipment, showAll)

  return (
    <div>
      <div className="row between">
        <h1>Exercises</h1>
        <button className="ghost" style={{ color: 'var(--accent2)' }} onClick={() => setCreating(true)}>+ Custom</button>
      </div>
      <ExerciseFilters {...{ q, setQ, muscle, setMuscle, equipment, setEquipment, showAll, setShowAll }} />
      <div className="small muted" style={{ margin: '10px 0 4px' }}>{loading ? 'Loading library…' : `${filtered.length} exercises`}</div>
      {filtered.slice(0, limit).map((e) => (
        <div key={e.id} className="ex-row" onClick={() => nav(`/exercises/${encodeURIComponent(e.id)}`)}>
          <ExerciseThumb ex={e} />
          <div className="grow">
            <div>{e.name} {e.custom && <span className="badge">Custom</span>}</div>
            <div className="small muted">{titleCase(e.primaryMuscles.join(', ') || e.category)}{e.equipment ? ` · ${titleCase(e.equipment)}` : ''}</div>
          </div>
        </div>
      ))}
      {filtered.length > limit && <button className="block" style={{ marginTop: 12 }} onClick={() => setLimit(limit + 100)}>Show more</button>}
      {creating && <CustomExerciseForm onClose={() => setCreating(false)} />}
    </div>
  )
}

function CustomExerciseForm({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('')
  const [tracking, setTracking] = useState<TrackingType>('weight_reps')
  const [equipment, setEquipment] = useState('barbell')
  const [primary, setPrimary] = useState<MuscleName[]>([])
  const [secondary, setSecondary] = useState<MuscleName[]>([])
  const toggle = (arr: MuscleName[], set: (a: MuscleName[]) => void, m: MuscleName) => set(arr.includes(m) ? arr.filter((x) => x !== m) : [...arr, m])
  const create = async () => {
    const c: CustomExercise = {
      id: `c_${uid()}`, name: name.trim(), category: tracking === 'distance_duration' ? 'cardio' : 'strength', equipment, level: 'beginner',
      force: null, mechanic: null, primaryMuscles: primary, secondaryMuscles: secondary, instructions: [], images: [], tracking, updatedAt: 0,
    }
    await save('customExercises', c)
    onClose()
  }
  return (
    <Modal onClose={onClose}>
      <div className="modal-head row between"><button className="ghost" onClick={onClose}>Cancel</button><strong>Custom exercise</strong><span style={{ width: 60 }} /></div>
      <div className="modal-body stack">
        <label className="field"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field"><span>Tracks</span>
          <select value={tracking} onChange={(e) => setTracking(e.target.value as TrackingType)}>
            <option value="weight_reps">Weight and reps</option>
            <option value="bodyweight_reps">Bodyweight reps (optional added weight)</option>
            <option value="duration">Time</option>
            <option value="distance_duration">Distance and time (cardio)</option>
          </select>
        </label>
        <label className="field"><span>Equipment</span>
          <select value={equipment} onChange={(e) => setEquipment(e.target.value)}>{EQUIPMENT.map((x) => <option key={x} value={x}>{titleCase(x)}</option>)}</select>
        </label>
        <div><div className="small muted" style={{ marginBottom: 6 }}>Primary muscles</div>
          <div className="row wrap">{MUSCLES.map((m) => <span key={m} className={`chip${primary.includes(m) ? ' on' : ''}`} onClick={() => toggle(primary, setPrimary, m)}>{titleCase(m)}</span>)}</div>
        </div>
        <div><div className="small muted" style={{ marginBottom: 6 }}>Secondary muscles</div>
          <div className="row wrap">{MUSCLES.map((m) => <span key={m} className={`chip${secondary.includes(m) ? ' on' : ''}`} onClick={() => toggle(secondary, setSecondary, m)}>{titleCase(m)}</span>)}</div>
        </div>
      </div>
      <div className="modal-foot"><button className="primary block" disabled={!name.trim()} onClick={create}>Create exercise</button></div>
    </Modal>
  )
}
