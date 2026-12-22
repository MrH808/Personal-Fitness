import type { Exercise, SetEntry, Settings, Workout } from './types'

export const KG_PER_LB = 0.45359237

export const toDisplayWeight = (kg: number | undefined, s: Pick<Settings, 'unit'>) =>
  kg == null ? undefined : s.unit === 'lbs' ? Math.round((kg / KG_PER_LB) * 10) / 10 : Math.round(kg * 100) / 100
export const fromDisplayWeight = (v: number | undefined, s: Pick<Settings, 'unit'>) =>
  v == null || isNaN(v) ? undefined : s.unit === 'lbs' ? v * KG_PER_LB : v

export const fmtWeight = (kg: number | undefined, s: Pick<Settings, 'unit'>) =>
  kg == null ? '-' : `${toDisplayWeight(kg, s)} ${s.unit}`

export function fmtVolume(kg: number, s: Pick<Settings, 'unit'>) {
  const v = s.unit === 'lbs' ? kg / KG_PER_LB : kg
  return `${v >= 10000 ? (v / 1000).toFixed(1) + 'k' : Math.round(v).toLocaleString()} ${s.unit}`
}

export function fmtDuration(sec: number) {
  sec = Math.round(sec)
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h) return `${h}h ${m}m`
  if (m) return s ? `${m}m ${s}s` : `${m}m`
  return `${s}s`
}

export const fmtClock = (sec: number) => {
  sec = Math.max(0, Math.round(sec))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = String(sec % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

export const fmtDate = (t: number) =>
  new Date(t).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

/** Epley estimated one-rep max. Ignores sets above 12 reps where it gets unreliable. */
export function e1rm(weight?: number, reps?: number) {
  if (!weight || !reps || reps < 1) return 0
  if (reps === 1) return weight
  if (reps > 12) return 0
  return weight * (1 + reps / 30)
}

export const countsForStats = (s: SetEntry) => s.done && s.type !== 'warmup'

export function setVolume(s: SetEntry, ex: Exercise | undefined, bodyweightKg?: number) {
  if (!countsForStats(s) || !s.reps) return 0
  // Bodyweight moves (crunches, pull-ups...) only add volume for extra weight you add, like Hevy.
  void bodyweightKg
  if (ex?.tracking === 'bodyweight_reps') return (s.weight ?? 0) * s.reps
  return (s.weight ?? 0) * s.reps
}

export function workoutVolume(w: Workout, byId: Map<string, Exercise>, bw?: number) {
  let v = 0
  for (const we of w.exercises) for (const s of we.sets) v += setVolume(s, byId.get(we.exerciseId), bw)
  return v
}

export const workoutSets = (w: Workout) =>
  w.exercises.reduce((n, we) => n + we.sets.filter(countsForStats).length, 0)

/** Seconds trained, excluding paused time. */
export const workoutDuration = (w: Workout, now = Date.now()) => {
  const end = w.endedAt ?? now
  const paused = (w.pausedMs ?? 0) + (w.pausedAt && !w.endedAt ? now - w.pausedAt : 0)
  return Math.max(0, (end - w.startedAt - paused) / 1000)
}

export interface ExerciseRecords {
  heaviest?: { weight: number; reps: number; at: number }
  best1rm?: { value: number; at: number }
  bestSetVolume?: { value: number; at: number }
  mostReps?: { value: number; at: number }
  longestDistance?: { value: number; at: number }
  longestDuration?: { value: number; at: number }
  bestPace?: { secPerKm: number; at: number }
}

export interface ExerciseSession {
  workoutId: string
  at: number
  sets: SetEntry[]
  best1rm: number
  maxWeight: number
  volume: number
  totalReps: number
  distance: number
  duration: number
}

/** All finished sessions of one exercise, oldest first. */
export function exerciseHistory(workouts: Workout[], exerciseId: string, ex?: Exercise, bw?: number): ExerciseSession[] {
  const out: ExerciseSession[] = []
  for (const w of workouts) {
    if (w.status !== 'done' || w.deleted) continue
    const sets = w.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets).filter(countsForStats)
    if (!sets.length) continue
    out.push({
      workoutId: w.id,
      at: w.startedAt,
      sets,
      best1rm: Math.max(0, ...sets.map((s) => e1rm(s.weight, s.reps))),
      maxWeight: Math.max(0, ...sets.map((s) => s.weight ?? 0)),
      volume: sets.reduce((a, s) => a + setVolume(s, ex, bw), 0),
      totalReps: sets.reduce((a, s) => a + (s.reps ?? 0), 0),
      distance: sets.reduce((a, s) => a + (s.distanceKm ?? 0), 0),
      duration: sets.reduce((a, s) => a + (s.durationSec ?? 0), 0),
    })
  }
  return out.sort((a, b) => a.at - b.at)
}

export function recordsFor(history: ExerciseSession[]): ExerciseRecords {
  const r: ExerciseRecords = {}
  for (const h of history) {
    for (const s of h.sets) {
      if (s.weight && (!r.heaviest || s.weight > r.heaviest.weight)) r.heaviest = { weight: s.weight, reps: s.reps ?? 0, at: h.at }
      const one = e1rm(s.weight, s.reps)
      if (one && (!r.best1rm || one > r.best1rm.value)) r.best1rm = { value: one, at: h.at }
      const vol = (s.weight ?? 0) * (s.reps ?? 0)
      if (vol && (!r.bestSetVolume || vol > r.bestSetVolume.value)) r.bestSetVolume = { value: vol, at: h.at }
      if (s.reps && (!r.mostReps || s.reps > r.mostReps.value)) r.mostReps = { value: s.reps, at: h.at }
      if (s.distanceKm && (!r.longestDistance || s.distanceKm > r.longestDistance.value)) r.longestDistance = { value: s.distanceKm, at: h.at }
      if (s.durationSec && (!r.longestDuration || s.durationSec > r.longestDuration.value)) r.longestDuration = { value: s.durationSec, at: h.at }
      if (s.distanceKm && s.durationSec && s.distanceKm >= 0.4) {
        const pace = s.durationSec / s.distanceKm
        if (!r.bestPace || pace < r.bestPace.secPerKm) r.bestPace = { secPerKm: pace, at: h.at }
      }
    }
  }
  return r
}

/** Which records a set breaks compared with everything before it. */
export function prsInWorkout(w: Workout, all: Workout[]): { exerciseId: string; kind: string }[] {
  const prior = all.filter((x) => x.id !== w.id && x.status === 'done' && !x.deleted && x.startedAt < w.startedAt)
  const out: { exerciseId: string; kind: string }[] = []
  for (const we of w.exercises) {
    const before = recordsFor(exerciseHistory(prior, we.exerciseId))
    const now = recordsFor(exerciseHistory([{ ...w, status: 'done' }], we.exerciseId))
    if (now.heaviest && before.heaviest && now.heaviest.weight > before.heaviest.weight) out.push({ exerciseId: we.exerciseId, kind: 'Heaviest weight' })
    if (now.best1rm && before.best1rm && now.best1rm.value > before.best1rm.value + 0.01) out.push({ exerciseId: we.exerciseId, kind: 'Best est. 1RM' })
    if (now.longestDistance && before.longestDistance && now.longestDistance.value > before.longestDistance.value) out.push({ exerciseId: we.exerciseId, kind: 'Longest distance' })
    if (now.bestPace && before.bestPace && now.bestPace.secPerKm < before.bestPace.secPerKm) out.push({ exerciseId: we.exerciseId, kind: 'Best pace' })
  }
  return out
}

/** Midnight at the start of the day containing t. */
export const dayStart = (t: number) => new Date(t).setHours(0, 0, 0, 0)

/** Whole calendar days later (or earlier), so clock changes don't shift the day. */
export function addDays(t: number, n: number) {
  const d = new Date(t)
  return d.setDate(d.getDate() + n)
}

/** Monday 00:00 of the week containing t. */
export function weekStart(t: number) {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.getTime()
}

/** Consecutive weeks (ending this week or last week) with at least one workout. */
export function weekStreak(workouts: Workout[]) {
  const weeks = new Set(workouts.map((w) => weekStart(w.startedAt)))
  let cur = weekStart(Date.now())
  if (!weeks.has(cur)) cur = weekStart(cur - 3 * 86400000 - 4 * 86400000)
  let n = 0
  while (weeks.has(cur)) {
    n++
    cur = weekStart(cur - 7 * 86400000)
  }
  return n
}

export const fmtPace = (secPerKm: number) => `${fmtClock(secPerKm)} /km`

/** Summary line of a set for history views. */
export function describeSet(s: SetEntry, ex: Exercise | undefined, st: Pick<Settings, 'unit'>) {
  switch (ex?.tracking) {
    case 'distance_duration':
      return [s.distanceKm ? `${s.distanceKm} km` : '', s.durationSec ? fmtClock(s.durationSec) : ''].filter(Boolean).join(' in ')
    case 'duration':
      return s.durationSec ? fmtClock(s.durationSec) : '-'
    case 'bodyweight_reps':
      return `${s.weight ? `+${toDisplayWeight(s.weight, st)} ${st.unit} × ` : ''}${s.reps ?? 0} reps`
    default:
      return `${toDisplayWeight(s.weight ?? 0, st)} ${st.unit} × ${s.reps ?? 0}`
  }
}
