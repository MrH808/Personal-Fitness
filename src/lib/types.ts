export type TrackingType = 'weight_reps' | 'bodyweight_reps' | 'duration' | 'distance_duration'

export type MuscleName =
  | 'abdominals' | 'abductors' | 'adductors' | 'biceps' | 'calves' | 'chest' | 'forearms'
  | 'glutes' | 'hamstrings' | 'lats' | 'lower back' | 'middle back' | 'neck' | 'quadriceps'
  | 'shoulders' | 'traps' | 'triceps'

export const MUSCLES: MuscleName[] = [
  'chest', 'shoulders', 'triceps', 'biceps', 'forearms', 'lats', 'middle back', 'lower back',
  'traps', 'neck', 'abdominals', 'glutes', 'quadriceps', 'hamstrings', 'adductors', 'abductors', 'calves',
]

export interface Exercise {
  id: string
  name: string
  category: string
  equipment: string | null
  level: string
  force: string | null
  mechanic: string | null
  primaryMuscles: MuscleName[]
  secondaryMuscles: MuscleName[]
  instructions: string[]
  images: string[]
  tracking: TrackingType
  custom?: boolean
  /** not in the curated list: only shown with "Show all exercises" */
  hidden?: boolean
  originalName?: string
}

/** Every synced record carries these fields. */
export interface SyncMeta {
  id: string
  updatedAt: number
  deleted?: 0 | 1
  /** 1 = changed locally, not yet pushed. Never sent to the server. */
  dirty?: 0 | 1
}

export type SetType = 'normal' | 'warmup' | 'drop' | 'failure'

export interface SetEntry {
  uid: string
  type: SetType
  weight?: number // always kg
  reps?: number
  durationSec?: number
  distanceKm?: number
  rpe?: number
  done: boolean
}

export interface WorkoutExercise {
  uid: string
  exerciseId: string
  notes?: string
  supersetId?: string | null
  restSec: number
  sets: SetEntry[]
}

export interface Workout extends SyncMeta {
  name: string
  startedAt: number
  endedAt?: number
  /** 'active' while being logged, 'done' when finished */
  status: 'active' | 'done'
  /** when the workout was paused, if it is paused right now */
  pausedAt?: number
  /** total milliseconds spent paused */
  pausedMs?: number
  notes?: string
  routineId?: string
  exercises: WorkoutExercise[]
}

export interface Routine extends SyncMeta {
  name: string
  notes?: string
  exercises: WorkoutExercise[]
}

export interface CustomExercise extends SyncMeta, Omit<Exercise, 'id'> {}

export interface BodyEntry extends SyncMeta {
  date: number
  weightKg?: number
  bodyFatPct?: number
  waistCm?: number
  chestCm?: number
  armCm?: number
  thighCm?: number
  notes?: string
}

export interface Settings extends SyncMeta {
  unit: 'kg' | 'lbs'
  defaultRestSec: number
  /** workouts per week to aim for */
  weeklyGoal?: number
  bodyweightKg?: number
  /** alarm at the end of a rest, one of ALARM_SOUNDS */
  restSound?: string
}

export type SyncTable = 'workouts' | 'routines' | 'customExercises' | 'body' | 'settings'
export const SYNC_TABLES: SyncTable[] = ['workouts', 'routines', 'customExercises', 'body', 'settings']
