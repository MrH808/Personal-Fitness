import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { WorkoutEditor } from '../components/WorkoutEditor'
import { db, remove, save } from '../lib/db'
import type { Routine } from '../lib/types'

export default function RoutineEdit() {
  const { id } = useParams()
  const nav = useNavigate()
  const [r, setR] = useState<Routine | null | undefined>()
  useEffect(() => { db.routines.get(id!).then((x) => setR(x ?? null)) }, [id])
  if (r === undefined) return null
  if (r === null) return <div className="empty">Routine not found</div>

  const update = (n: Routine) => { setR(n); save('routines', n) }
  return (
    <div>
      <div className="row between" style={{ marginBottom: 8 }}>
        <button className="ghost" onClick={() => nav('/')}>‹ Back</button>
        <span className="small muted">Saved automatically</span>
      </div>
      <input value={r.name} onChange={(e) => update({ ...r, name: e.target.value })} style={{ fontSize: '1.3rem', fontWeight: 700 }} />
      <textarea style={{ marginTop: 8 }} placeholder="Routine notes" value={r.notes ?? ''} onChange={(e) => update({ ...r, notes: e.target.value })} />
      <p className="small muted">Set the target sets, weights and reps. They become the starting values when you start this routine.</p>
      <WorkoutEditor mode="template" exercises={r.exercises} onChange={(exercises) => update({ ...r, exercises })} />
      <button className="block danger" style={{ marginTop: 20 }} onClick={async () => { await remove('routines', r.id); nav('/') }}>Delete routine</button>
    </div>
  )
}
