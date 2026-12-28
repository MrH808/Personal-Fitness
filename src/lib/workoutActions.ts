import { db, getSettings, remove, save, uid } from './db'
import type { Routine, SetEntry, Workout, WorkoutExercise } from './types'
import { newSet } from '../components/WorkoutEditor'

/** Last finished sets per exercise, for the Previous column. */
export async function previousSets(): Promise<Map<string, SetEntry[]>> {
  const done = (await db.workouts.orderBy('startedAt').reverse().toArray()).filter((w) => w.status === 'done' && !w.deleted)
  const m = new Map<string, SetEntry[]>()
  for (const w of done)
    for (const we of w.exercises)
      if (!m.has(we.exerciseId) && we.sets.length) m.set(we.exerciseId, we.sets)
  return m
}

function freshExercises(exs: WorkoutExercise[]): WorkoutExercise[] {
  const ssMap = new Map<string, string>()
  return exs.map((we) => ({
    ...we,
    uid: uid(),
    supersetId: we.supersetId ? (ssMap.get(we.supersetId) ?? (ssMap.set(we.supersetId, uid()), ssMap.get(we.supersetId)!)) : null,
    sets: we.sets.map((s) => ({ ...newSet(s), type: s.type })),
  }))
}

export async function startWorkout(opts: { name?: string; from?: WorkoutExercise[]; routineId?: string } = {}) {
  const existing = await db.workouts.where('status').equals('active').filter((w) => !w.deleted).first()
  if (existing) return existing
  const hour = new Date().getHours()
  const w: Workout = {
    id: uid(),
    name: opts.name ?? (hour < 12 ? 'Morning workout' : hour < 17 ? 'Afternoon workout' : 'Evening workout'),
    startedAt: Date.now(),
    status: 'active',
    routineId: opts.routineId,
    exercises: opts.from ? freshExercises(opts.from) : [],
    updatedAt: 0,
  }
  return save('workouts', w)
}

export async function finishWorkout(w: Workout) {
  const exercises = w.exercises
    .map((we) => ({ ...we, sets: we.sets.filter((s) => s.done) }))
    .filter((we) => we.sets.length)
  const now = Date.now()
  const pausedMs = (w.pausedMs ?? 0) + (w.pausedAt ? now - w.pausedAt : 0)
  return save('workouts', { ...w, exercises, status: 'done', endedAt: now, pausedAt: undefined, pausedMs })
}

export function togglePause(w: Workout): Workout {
  const now = Date.now()
  return w.pausedAt
    ? { ...w, pausedAt: undefined, pausedMs: (w.pausedMs ?? 0) + (now - w.pausedAt) }
    : { ...w, pausedAt: now }
}

export async function discardWorkout(w: Workout) {
  await db.workouts.delete(w.id) // never synced, so a hard delete is fine
}

export async function saveAsRoutine(name: string, exs: WorkoutExercise[]) {
  const r: Routine = {
    id: uid(),
    name,
    exercises: freshExercises(exs).map((we) => ({ ...we, sets: we.sets.map((s) => ({ ...s, done: false })) })),
    updatedAt: 0,
  }
  return save('routines', r)
}

export const deleteWorkout = (id: string) => remove('workouts', id)

const S = (weight?: number, reps?: number) => ({ weight, reps })
const ex = (exerciseId: string, sets: number, reps: number, restSec = 90): WorkoutExercise => ({
  uid: uid(), exerciseId, restSec, supersetId: null,
  sets: Array.from({ length: sets }, () => ({ ...newSet(), ...S(undefined, reps) })),
})

export async function createStarterRoutines() {
  const s = await getSettings()
  void s
  const routines: [string, WorkoutExercise[]][] = [
    ['Push', [ex('Barbell_Bench_Press_-_Medium_Grip', 4, 8, 150), ex('Dumbbell_Shoulder_Press', 3, 10, 120), ex('Incline_Dumbbell_Press', 3, 10), ex('Side_Lateral_Raise', 3, 15, 60), ex('Triceps_Pushdown', 3, 12, 60)]],
    ['Pull', [ex('Barbell_Deadlift', 3, 5, 180), ex('Pullups', 3, 8, 120), ex('Bent_Over_Barbell_Row', 3, 10), ex('Face_Pull', 3, 15, 60), ex('Dumbbell_Bicep_Curl', 3, 12, 60), ex('Hammer_Curls', 2, 12, 60)]],
    ['Legs', [ex('Barbell_Squat', 4, 6, 180), ex('Romanian_Deadlift', 3, 10, 120), ex('Leg_Press', 3, 12), ex('Lying_Leg_Curls', 3, 12, 60), ex('Standing_Calf_Raises', 4, 15, 60), ex('Plank', 3, 0, 60)]],
    ['Full Body', [ex('Barbell_Squat', 3, 8, 150), ex('Barbell_Bench_Press_-_Medium_Grip', 3, 8, 150), ex('Wide-Grip_Lat_Pulldown', 3, 10), ex('Barbell_Hip_Thrust', 3, 10), ex('Seated_Cable_Rows', 3, 12)]],
  ]
  // Plank is timed: replace reps with a 45s hold
  for (const [, exs] of routines) for (const we of exs) if (we.exerciseId === 'Plank') we.sets = we.sets.map((x) => ({ ...x, reps: undefined, durationSec: 45 }))
  for (const [name, exs] of routines) await save('routines', { id: uid(), name, exercises: exs, updatedAt: 0 } as Routine)
}

/**
 * The exercise to continue with: the one you last rested on (or last ticked a set of) while it has
 * sets left, otherwise the next one that does.
 */
export function currentExercise(w: Workout, restedOn?: string) {
  const open = (e: Workout['exercises'][number]) => e.sets.some((s) => !s.done)
  let i = w.exercises.findIndex((e) => e.uid === restedOn)
  if (i < 0) i = w.exercises.findLastIndex((e) => e.sets.some((s) => s.done))
  if (i < 0) return w.exercises[0]
  // a superset goes round: its first exercise with sets left comes next
  const ss = w.exercises[i].supersetId
  return (ss ? w.exercises.find((e) => e.supersetId === ss && open(e)) : undefined)
    ?? w.exercises.slice(i).find(open) ?? w.exercises.find(open) ?? w.exercises[i]
}
