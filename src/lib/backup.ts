import { db } from './db'
import { describeSet } from './stats'
import { SYNC_TABLES, type Exercise, type Settings, type Workout } from './types'

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const stamp = () => new Date().toISOString().slice(0, 10)

export async function exportJSON() {
  const out: Record<string, unknown> = { app: 'liftlog', version: 1, exportedAt: new Date().toISOString() }
  for (const t of SYNC_TABLES) out[t] = await db.table(t).toArray()
  download(`liftlog-backup-${stamp()}.json`, JSON.stringify(out), 'application/json')
}

/** Merge a backup into the local data; newer versions win, so importing twice is harmless. */
export async function importJSON(file: File) {
  const data = JSON.parse(await file.text())
  if (data.app !== 'liftlog') throw new Error('This is not a Lift Log backup file.')
  let n = 0
  await db.transaction('rw', SYNC_TABLES.map((t) => db.table(t)), async () => {
    for (const t of SYNC_TABLES) {
      for (const rec of (data[t] ?? []) as { id: string; updatedAt: number }[]) {
        const cur = await db.table(t).get(rec.id)
        if (!cur || cur.updatedAt < rec.updatedAt) {
          await db.table(t).put({ ...rec, dirty: 1 })
          n++
        }
      }
    }
  })
  return n
}

const csvCell = (v: unknown) => {
  const s = v == null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export async function exportCSV(byId: Map<string, Exercise>, settings: Settings) {
  const ws = (await db.workouts.orderBy('startedAt').toArray()).filter((w: Workout) => w.status === 'done' && !w.deleted)
  const rows = [['date', 'workout', 'duration_min', 'exercise', 'set', 'set_type', 'weight_kg', 'reps', 'distance_km', 'duration_sec', 'summary', 'notes']]
  for (const w of ws)
    for (const we of w.exercises) {
      const ex = byId.get(we.exerciseId)
      we.sets.forEach((s, i) =>
        rows.push([
          new Date(w.startedAt).toISOString(), w.name, String(Math.round(((w.endedAt ?? w.startedAt) - w.startedAt) / 60000)),
          ex?.name ?? we.exerciseId, String(i + 1), s.type, String(s.weight ?? ''), String(s.reps ?? ''), String(s.distanceKm ?? ''),
          String(s.durationSec ?? ''), describeSet(s, ex, settings), we.notes ?? '',
        ]),
      )
    }
  download(`liftlog-workouts-${stamp()}.csv`, rows.map((r) => r.map(csvCell).join(',')).join('\n'), 'text/csv')
}
