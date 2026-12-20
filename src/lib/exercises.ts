import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import type { Exercise, MuscleName, TrackingType } from './types'

export const IMAGE_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/'

interface RawExercise extends Omit<Exercise, 'tracking'> {}

function trackingFor(e: RawExercise): TrackingType {
  if (e.category === 'cardio') return 'distance_duration'
  if (e.category === 'stretching') return 'duration'
  if (e.equipment === 'body only' && e.force === 'static') return 'duration'
  if (e.equipment === 'body only') return 'bodyweight_reps'
  return 'weight_reps'
}

// A few common cardio activities the library lacks.
const EXTRA: Exercise[] = [
  ['Running (Outdoor)', 'running'],
  ['Cycling (Outdoor)', 'cycling'],
  ['Walking', 'walking'],
  ['Swimming', 'swimming'],
  ['Rowing Machine', 'rowing'],
].map(([name, key]) => ({
  id: `x_${key}`,
  name,
  category: 'cardio',
  equipment: null,
  level: 'beginner',
  force: null,
  mechanic: null,
  primaryMuscles: key === 'rowing' ? ['lats', 'quadriceps'] : key === 'swimming' ? ['lats', 'shoulders'] : ['quadriceps'],
  secondaryMuscles: key === 'rowing' ? ['biceps', 'hamstrings', 'glutes'] : ['hamstrings', 'calves', 'glutes'],
  instructions: [],
  images: [],
  tracking: 'distance_duration',
})) as Exercise[]

let cache: Exercise[] | null = null
let pending: Promise<Exercise[]> | null = null

export function loadLibrary(): Promise<Exercise[]> {
  if (cache) return Promise.resolve(cache)
  if (!pending) {
    pending = fetch(`${import.meta.env.BASE_URL}exercises.json`)
      .then((r) => r.json())
      .then((raw: RawExercise[]) => {
        cache = [...EXTRA, ...raw.map((e) => ({ ...e, tracking: trackingFor(e) }))]
        return cache
      })
  }
  return pending
}

/** Library + the user's custom exercises, as a map and a sorted list. */
export function useExercises() {
  const [lib, setLib] = useState<Exercise[] | null>(cache)
  useEffect(() => {
    if (!lib) loadLibrary().then(setLib)
  }, [lib])
  const custom = useLiveQuery(() => db.customExercises.filter((c) => !c.deleted).toArray(), [])
  return useMemo(() => {
    const list: Exercise[] = [
      ...(custom ?? []).map((c) => ({ ...c, custom: true }) as Exercise),
      ...(lib ?? []),
    ].sort((a, b) => a.name.localeCompare(b.name))
    const byId = new Map(list.map((e) => [e.id, e]))
    return { list, byId, loading: !lib }
  }, [lib, custom])
}

export const imageUrl = (path: string) => IMAGE_BASE + path

/** free-exercise-db muscle names -> react-body-highlighter muscle names */
export const MUSCLE_MAP: Record<MuscleName, string[]> = {
  abdominals: ['abs', 'obliques'],
  abductors: ['abductors'],
  adductors: ['adductor'],
  biceps: ['biceps'],
  calves: ['calves', 'left-soleus', 'right-soleus'],
  chest: ['chest'],
  forearms: ['forearm'],
  glutes: ['gluteal'],
  hamstrings: ['hamstring'],
  lats: ['upper-back'],
  'lower back': ['lower-back'],
  'middle back': ['upper-back'],
  neck: ['neck'],
  quadriceps: ['quadriceps'],
  shoulders: ['front-deltoids', 'back-deltoids'],
  traps: ['trapezius'],
  triceps: ['triceps'],
}

export const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase())
