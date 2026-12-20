import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Workout } from '../lib/types'
import { useExercises } from '../lib/exercises'
import { useSettings, useWorkouts } from '../lib/hooks'
import { countsForStats, describeSet, e1rm, fmtDate, fmtDuration, fmtVolume, workoutDuration, workoutVolume } from '../lib/stats'

export default function History() {
  const workouts = useWorkouts()
  const settings = useSettings()
  const { byId } = useExercises()
  const nav = useNavigate()
  const [day, setDay] = useState<number | null>(null)
  if (!workouts) return null

  const shown = day == null ? workouts : workouts.filter((w) => w.startedAt >= day && w.startedAt < day + 86400000)
  const groups = new Map<string, typeof workouts>()
  for (const w of shown) {
    const k = new Date(w.startedAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    groups.set(k, [...(groups.get(k) ?? []), w])
  }

  return (
    <div>
      <h1>History</h1>
      <Calendar workouts={workouts} selected={day} onSelect={setDay} />
      {day != null && (
        <div className="row between" style={{ marginTop: 10 }}>
          <span className="small">{new Date(day).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          <button className="ghost small" style={{ color: 'var(--accent2)' }} onClick={() => setDay(null)}>Show all</button>
        </div>
      )}
      {day != null && !shown.length && <div className="empty">No workout on this day.</div>}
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

function Calendar({ workouts, selected, onSelect }: { workouts: Workout[]; selected: number | null; onSelect: (d: number | null) => void }) {
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const y = month.getFullYear()
  const m = month.getMonth()
  const first = (new Date(y, m, 1).getDay() + 6) % 7 // Monday-based
  const days = new Date(y, m + 1, 0).getDate()
  const counts = new Map<number, number>()
  for (const w of workouts) {
    const d = new Date(w.startedAt)
    if (d.getFullYear() === y && d.getMonth() === m) counts.set(d.getDate(), (counts.get(d.getDate()) ?? 0) + 1)
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0)
  const today = new Date()
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)]
  return (
    <div className="card">
      <div className="row between" style={{ marginBottom: 8 }}>
        <button className="round-btn" aria-label="Previous month" onClick={() => setMonth(new Date(y, m - 1, 1))}>‹</button>
        <div className="center">
          <strong>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong>
          <div className="tiny muted">{total} workout{total === 1 ? '' : 's'}</div>
        </div>
        <button className="round-btn" aria-label="Next month" onClick={() => setMonth(new Date(y, m + 1, 1))}>›</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, textAlign: 'center' }}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <div key={i} className="tiny muted">{d}</div>)}
        {cells.map((d, i) => {
          if (d == null) return <div key={i} />
          const t = new Date(y, m, d).getTime()
          const n = counts.get(d) ?? 0
          const isToday = today.getFullYear() === y && today.getMonth() === m && today.getDate() === d
          const isSel = selected === t
          return (
            <button
              key={i}
              onClick={() => onSelect(isSel ? null : t)}
              style={{
                padding: 0, height: 40, width: 40, margin: '0 auto', borderRadius: '50%', fontSize: '0.85rem',
                background: n ? 'var(--accent)' : 'transparent', color: n ? 'var(--accent-ink)' : 'var(--text)',
                border: isSel ? '2px solid var(--text)' : isToday ? '2px solid var(--muted)' : '1px solid transparent',
              }}
            >
              {d}
            </button>
          )
        })}
      </div>
    </div>
  )
}
